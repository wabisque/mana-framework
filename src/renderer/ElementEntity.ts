import { applyAttribute } from "#internal/attribute";
import type { AttributeMerger, DirectiveDefinition } from "#internal/directive";
import { attributeMerger, DEFINITIONS } from "#internal/directive";
import { batch, untrack } from "#internal/tracking";
import type { ScriptBody, ScriptNode, TemplateBindDirective, TemplateModelDirective, TemplateOnDirective } from "#parser";
import { Effect } from "#reactivity";
import type { AttributeSource, InheritedParameters, RenderScope, TagUsage } from "#renderer";
import Entity from "#renderer/Entity";
import Evaluator from "#renderer/Evaluator";
import Renderer from "#renderer/Renderer";

export default class ElementEntity extends Entity {
  // Runs a handler for one event: untracked (it isn't a binding), and inside batch(), so everything it
  // writes updates the page once, after it's done. A failure is reported rather than thrown, including
  // a promise the handler returns that rejects later (`async submit()`).
  private static handle(node: ScriptBody | ScriptNode, event: Event, scope: RenderScope, context: string) {
    const { handler }: DirectiveDefinition = DEFINITIONS.on;

    try {
      const result = batch(() => untrack(() => {
        if(!handler)
          return undefined;

        // `submit` or `() => open()` names the handler: it's called with the event.
        if(node.type != "body" && handler.calls.includes(node.type))
          return Evaluator.invoke(node, scope.environment, () => [event]);

        // Anything else is a statement, with the event in scope as `$event`.
        return Evaluator.exec(node, scope.environment.extend(new Map([[handler.event, event]])));
      }));

      if(result instanceof Promise)
        result.catch((error: unknown) => console.error(`[mana] ${context} failed:`, error));
    } catch(error) {
      console.error(`[mana] Couldn't run ${context}:`, error);
    }
  }

  private readonly children;
  private readonly effects: Effect[];
  private readonly listeners;
  private readonly root;

  // The element is complete before it's mounted: its attributes first (plain ones set, bound ones with
  // an effect each, which runs at once) and its listeners, then its children, and m-model last, once a
  // select has its options and a bound `:type` has been applied. At a component's root, it also takes
  // what the component's tag passes on (C10), evaluated where that tag was written.
  constructor(name: string, scope: RenderScope, usage: TagUsage, inherited: readonly InheritedParameters[] = []) {
    super();

    this.root = document.createElement(name);
    this.effects = [];
    this.listeners = new AbortController();

    const groups = [{ parameters: usage.parameters, scope }, ...inherited];

    this.attributes(groups);

    // m-if is handled by the chain around the element (R6). Every listener counts: the element's own,
    // and those a component's tag passes on.
    for(const group of groups) {
      for(const parameter of group.parameters) {
        if(parameter.type == "directive" && !parameter.isCustom && parameter.name == "on")
          this.listen(parameter, group.scope);
      }
    }

    this.children = Renderer.exec(usage.children, scope);

    for(const child of this.children)
      child.mount(this.root);

    for(const parameter of usage.parameters) {
      if(parameter.type == "directive" && !parameter.isCustom && parameter.name == "model")
        this.model(parameter, scope);
    }
  }

  mount(parent: ParentNode, anchor: Node | null = null) {
    parent.insertBefore(this.root, anchor);
  }

  // Once taken out, the element is done: its bindings stop and its listeners are removed at once.
  unmount() {
    for(const child of this.children)
      child.unmount();

    this.root.remove();
    this.listeners.abort();

    for(const effect of this.effects)
      effect.dispose();
  }

  // Plain attributes and `:name` bindings, gathered by name from every group: the element's own tag first,
  // then what each component it's the root of passes on. For most attributes the last source wins, so a
  // component's tag overrides what its template wrote, as in Vue. Where m-bind's definition merges an
  // attribute (`class`, `style`), every source counts, in that order.
  private attributes(groups: readonly InheritedParameters[]) {
    const sources = new Map<string, AttributeSource[]>();
    const add = (name: string, source: AttributeSource) => sources.set(name, [...sources.get(name) ?? [], source]);

    for(const { parameters, scope } of groups) {
      for(const parameter of parameters) {
        if(parameter.type == "attribute")
          add(parameter.key, { kind: "written", value: parameter.value ?? "" });
        else if(!parameter.isCustom && parameter.name == "bind") {
          // m-bind="object" (no name) spreads the object's keys as attributes; not yet.
          if(parameter.argument == null)
            console.warn(`[mana] ${parameter.source.trim()}: spreading an object with m-bind isn't supported yet (at ${parameter.start}).`);
          else
            add(parameter.argument, { kind: "bound", directive: parameter, scope });
        }
      }
    }

    const definition: DirectiveDefinition = DEFINITIONS.bind;

    for(const [name, list] of sources) {
      const merge = attributeMerger(definition, name);
      const last = list.at(-1);

      if(merge)
        this.merge(name, list, merge);
      else if(last?.kind == "written")
        this.root.setAttribute(name, last.value);
      else if(last)
        this.bind(name, last.directive, last.scope);
    }
  }

  // `:name="value"`: an effect keeps the attribute in step with the value.
  private bind(name: string, directive: TemplateBindDirective, scope: RenderScope) {
    const context = directive.source.trim();

    this.effects.push(new Effect(() => {
      applyAttribute(this.root, name, Evaluator.attempt(directive.value.node, scope.environment, context));
    }));
  }

  // An attribute every source adds to (`class`, `style`): written values and bound ones, combined in order.
  // With a binding among them, an effect keeps it in step.
  private merge(name: string, sources: readonly AttributeSource[], merge: AttributeMerger) {
    const apply = () => {
      let result: string | null = "";

      for(const source of sources) {
        const value = source.kind == "written"
          ? source.value
          : Evaluator.attempt(source.directive.value.node, source.scope.environment, source.directive.source.trim());

        result = merge(result ?? "", value);
      }

      applyAttribute(this.root, name, result);
    };

    if(sources.some(source => source.kind == "bound"))
      this.effects.push(new Effect(apply));
    else
      apply();
  }

  // `@name="handler"`: a listener for the event. What each modifier does comes from m-on's definition:
  // options go to addEventListener, and guards run first, in the order written. A value is optional, so
  // `@submit.prevent` alone only prevents.
  private listen(directive: TemplateOnDirective, scope: RenderScope) {
    const { argument, modifiers, value } = directive;
    const context = directive.source.trim();

    // m-on="{ click: open }" (no name) would listen to several events; not yet.
    if(argument == null) {
      console.warn(`[mana] ${context}: listening with an object isn't supported yet (at ${directive.start}).`);

      return;
    }

    const definition: DirectiveDefinition = DEFINITIONS.on;
    const options: AddEventListenerOptions = { signal: this.listeners.signal };
    const guards: ((event: Event) => boolean)[] = [];

    for(const name of Object.keys(modifiers)) {
      const modifier = definition.modifiers[name];

      if(modifier?.option)
        options[modifier.option] = true;

      if(modifier?.guard)
        guards.push(modifier.guard);
    }

    this.root.addEventListener(argument, event => {
      if(guards.every(guard => guard(event)) && value)
        ElementEntity.handle(value.node, event, scope, context);
    }, options);
  }

  // `m-model="target"` (R8): an effect shows the target's value in the control, and the control's event
  // writes the new value back. How each kind of control does that (text, checkbox, radio, select) comes
  // from m-model's definition, worked out again each time, since a bound `:type` can change the kind.
  // Its modifiers come from there too: `.lazy` swaps `input` for `change`, `.trim` and `.number`
  // transform the text. While an input method is composing (Japanese, Chinese…), typing waits until
  // it's done, as in Vue.
  private model(directive: TemplateModelDirective, scope: RenderScope) {
    const { modifiers, value } = directive;
    const { environment } = scope;
    const context = directive.source.trim();
    const definition: DirectiveDefinition = DEFINITIONS.model;
    const control = () => definition.control?.(this.root) ?? null;
    const transforms: ((text: string) => unknown)[] = [];
    let event = "input";
    let composing = false;

    for(const name of Object.keys(modifiers)) {
      const modifier = definition.modifiers[name];

      if(modifier?.event)
        event = modifier.event;

      if(modifier?.transform)
        transforms.push(modifier.transform);
    }

    // The control's text through each transform, in the order written; arrays (a multiple select) item by item.
    const transform = (input: unknown): unknown => Array.isArray(input)
      ? input.map(transform)
      : typeof input == "string"
        ? transforms.reduce<unknown>((result, step) => typeof result == "string" ? step(result) : result, input)
        : input;

    this.effects.push(new Effect(() => {
      const target = Evaluator.attempt(value.node, environment, context);

      control()?.write(target);
    }));

    const update = (type: string) => {
      const current = control();

      if(!current || composing || type != (current.textual && current.event == "input" ? event : current.event))
        return;

      try {
        batch(() => untrack(() => {
          const next = current.read(Evaluator.exec(value.node, environment));

          Evaluator.assign(value.node, environment, () => current.textual ? transform(next) : next);
        }));
      } catch(error) {
        console.error(`[mana] Couldn't update ${context}:`, error);
      }
    };
    const options = { signal: this.listeners.signal };

    this.root.addEventListener("input", () => update("input"), options);
    this.root.addEventListener("change", () => update("change"), options);
    this.root.addEventListener("compositionstart", () => composing = true, options);
    this.root.addEventListener("compositionend", () => {
      composing = false;
      update("input");
    }, options);
  }
}
