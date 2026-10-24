import { applyAttribute } from "#internal/attribute";
import { unreachable } from "#internal/core";
import type { DirectiveDefinition } from "#internal/directive";
import { attributeMerger, DEFINITIONS } from "#internal/directive";
import { batch, untrack } from "#internal/tracking";
import type { ScriptBody, ScriptNode, TemplateBindDirective, TemplateOnDirective } from "#parser";
import { Effect } from "#reactivity";
import type { RenderScope, TagUsage } from "#renderer";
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
          return Evaluator.invoke(node, [event], scope.environment);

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

  // The element is complete before it's mounted: its static attributes first, then one effect per bound
  // attribute (each runs at once), then its children.
  constructor(name: string, scope: RenderScope, usage: TagUsage) {
    super();

    this.root = document.createElement(name);
    this.effects = [];
    this.listeners = new AbortController();

    // What each plain attribute was written as, for the bindings that merge with it (`class`, `style`).
    const written = new Map<string, string>();

    for(const parameter of usage.parameters) {
      switch(parameter.type) {
        case "attribute":
          written.set(parameter.key, parameter.value ?? "");

          this.root.setAttribute(parameter.key, parameter.value ?? "");
          break;
        case "directive":
          break;
        default:
          unreachable(parameter);
      }
    }

    // m-if is handled by the chain around the element (R6); m-model arrives with R8.
    for(const parameter of usage.parameters) {
      if(parameter.type != "directive" || parameter.isCustom)
        continue;

      if(parameter.name == "bind")
        this.bind(parameter, scope, written);
      else if(parameter.name == "on")
        this.listen(parameter, scope);
    }

    this.children = Renderer.exec(usage.children, scope);
  }

  mount(parent: ParentNode, anchor: Node | null = null) {
    for(const child of this.children)
      child.mount(this.root);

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

  // `:name="value"`: an effect keeps the attribute in step with the value. Where m-bind's definition
  // has a merger for the attribute (`class`, `style`), the written value and the bound one are combined.
  private bind(directive: TemplateBindDirective, scope: RenderScope, written: ReadonlyMap<string, string>) {
    const { argument, value } = directive;
    const context = directive.source.trim();

    // m-bind="object" (no name) spreads the object's keys as attributes; not yet.
    if(argument == null) {
      console.warn(`[mana] ${context}: spreading an object with m-bind isn't supported yet (at ${directive.start}).`);

      return;
    }

    const definition: DirectiveDefinition = DEFINITIONS.bind;
    const merge = attributeMerger(definition, argument);

    this.effects.push(new Effect(() => {
      const result = Evaluator.attempt(value.node, scope.environment, context);

      applyAttribute(this.root, argument, merge ? merge(written.get(argument) ?? "", result) : result);
    }));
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
}
