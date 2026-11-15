import { applyAttribute } from "#internal/attribute";
import { CONTROL_VALUE_NAMES, setControlValue } from "#internal/control";
import { isMember } from "#internal/core";
import type { AttributeMerger, DirectiveDefinition } from "#internal/directive";
import {
  attributeMerger,
  DIRECTIVE_DEFINITIONS,
  isReservedAttribute,
  normaliseDirectiveSegment,
} from "#internal/directive";
import { isSvgTag, SVG_NAMESPACE } from "#internal/element";
import { safely } from "#internal/evaluation";
import { templateRefName } from "#internal/template-ref";
import { batch, untrack } from "#internal/tracking";
import { DEVELOPMENT } from "#mode";
import type { TemplateBindDirective, TemplateModelDirective, TemplateOnDirective } from "#parser";
import { Effect } from "#reactivity";
import type {
  AttributeSource,
  InheritedParameters,
  RenderScope,
  TagUsage,
  UnmountOptions,
} from "#renderer";
import Evaluator from "#renderer/Evaluator";
import Renderer from "#renderer/Renderer";
import TagEntity from "#renderer/TagEntity";
import type TemplateRefs from "#renderer/TemplateRefs";

export default class ElementEntity extends TagEntity {
  private readonly effects: Effect[];
  private listeners: AbortController | null;
  private readonly observers: MutationObserver[];
  private readonly ref: { name: string; refs: TemplateRefs; list: boolean } | null;
  private readonly root;

  // The element is complete before it's mounted: its attributes first (plain ones set, bound ones with
  // an effect each, which runs at once) and its listeners, then its children, and m-model last, once a
  // select has its options and a bound `:type` has been applied. A `<select>` builds its options before
  // its attributes, so a bound `:value` finds its option, as in Vue, which sets props after children. At a component's root, it also takes
  // what the component's tag passes on (C10), evaluated where that tag was written.
  // Inside an `<svg>` (and for `<svg>` itself), the element and its children are SVG elements, created
  // in the SVG namespace under their name as written (R13); `<foreignObject>`'s children are HTML again.
  // It carries its component's mark for scoped styles, and at a component's root the marks of the
  // component whose tag that is (F3); its children carry only their component's.
  constructor(name: string, scope: RenderScope, usage: TagUsage, inherited: readonly InheritedParameters[] = []) {
    super();

    const svg = isSvgTag(name, scope.svg === true);
    const inside = svg && name != "foreignObject";

    this.root = svg
      ? document.createElementNS(SVG_NAMESPACE, name)
      : document.createElement(name);
    this.effects = [];
    this.listeners = null;
    this.observers = [];

    for(const mark of [...scope.marks ?? [], ...scope.rootMarks ?? []])
      this.root.setAttribute(mark, "");

    const groups = [{ parameters: usage.parameters, scope }, ...inherited];
    const select = !svg && name == "select";

    if(!select)
      this.attributes(groups);

    // m-if is handled by the chain around the element (R6). Every listener counts: the element's own,
    // and those a component's tag passes on.
    for(const group of groups) {
      for(const parameter of group.parameters) {
        if(parameter.type == "directive" && !parameter.isCustom && parameter.name == "on")
          this.listen(parameter, group.scope, group.omit);
      }
    }

    this.children = Renderer.exec(usage.children, inside == (scope.svg === true) && !scope.rootMarks?.length
      ? scope
      : { ...scope, svg: inside, rootMarks: [] });

    for(const child of this.children)
      child.mount(this.root);

    if(select)
      this.attributes(groups);

    for(const parameter of usage.parameters) {
      if(parameter.type == "directive" && !parameter.isCustom && parameter.name == "model")
        this.model(parameter, scope);
    }

    // `ref="name"` on its own tag gives the element to the template's component (C17), once it's complete.
    const marked = templateRefName(usage.parameters, name);

    this.ref = marked != null && scope.refs ? { name: marked, refs: scope.refs, list: scope.loop === true } : null;
    this.ref?.refs.attach(this.ref.name, this.root, this.ref.list);
  }

  mount(parent: ParentNode, anchor: Node | null = null) {
    parent.insertBefore(this.root, anchor);
  }

  override first() {
    return this.root;
  }

  override owns(node: Node) {
    return this.root.contains(node);
  }

  // What the element's listeners are removed with, made for the first of them: most elements have none,
  // and an AbortController for each would cost every element that's built and taken out (N5).
  private signal() {
    this.listeners ??= new AbortController();

    return this.listeners.signal;
  }

  // Taking an element out takes everything inside it out too, so the element leaves the page first, in
  // one go (unless an element around it has already), and what's inside is told it's off the page.
  override unmount(options: UnmountOptions = {}) {
    if(!options.detached)
      this.root.remove();

    super.unmount({ detached: true });
  }

  // Once taken out, the element is done: its bindings stop, its listeners are removed at once, and a ref
  // that held it lets it go.
  protected override release() {
    // With a reason given, the browser needn't build an AbortError to give it, and nothing reads it.
    this.listeners?.abort(null);
    this.ref?.refs.detach(this.ref.name, this.root, this.ref.list);

    for(const observer of this.observers)
      observer.disconnect();

    for(const effect of this.effects)
      effect.dispose();
  }

  // Plain attributes and `:name` bindings, gathered by name from every group: the element's own tag first,
  // then what each component it's the root of passes on. For most attributes the last source wins, so a
  // component's tag overrides what its template wrote, as in Vue. Where m-bind's definition merges an
  // attribute (`class`, `style`), every source counts, in that order.
  private attributes(groups: readonly InheritedParameters[]) {
    // `m-bind="object"` and `:[name]` mean the names themselves can change; see spread().
    if(groups.some(({ parameters }) => parameters.some(parameter => parameter.type == "directive" && !parameter.isCustom && parameter.name == "bind" && parameter.argument == null))) {
      this.spread(groups);

      return;
    }

    const sources = new Map<string, AttributeSource[]>();
    const add = (name: string, source: AttributeSource) => sources.set(name, [...sources.get(name) ?? [], source]);

    for(const { parameters, scope } of groups) {
      for(const parameter of parameters) {
        // `key` and `ref` belong to the framework (an m-for row's key, a template ref), not to the element.
        if(isReservedAttribute(parameter.type == "attribute" ? parameter.key : parameter.name == "bind" ? parameter.argument ?? "" : ""))
          continue;

        if(parameter.type == "attribute")
          add(parameter.key, { kind: "written", value: parameter.value ?? "" });
        else if(!parameter.isCustom && parameter.name == "bind" && parameter.argument != null)
          add(parameter.argument, { kind: "bound", directive: parameter, scope });
      }
    }

    const definition: DirectiveDefinition = DIRECTIVE_DEFINITIONS.bind;

    for(const [name, list] of sources) {
      const merge = attributeMerger(definition, name);
      const last = list.at(-1);

      if(merge)
        this.merge(list, merge);
      else if(last?.kind == "written")
        this.apply(name, last.value, true);
      else if(last)
        this.bind(name, last.directive, last.scope);
    }
  }

  // With `m-bind="object"` or a dynamic `:[name]` among the sources, attributes can come and go, so one effect works them all
  // out, in the order written: plain and bound attributes as attributes() does, and each key of a spread
  // object (except the keys a group omits: a component's props). The last value for a name wins, and
  // merged attributes (`class`, `style`) add up, as in Vue: each gets its values, in order, through its
  // merger, which lives as long as the element. A key like `onClick` holding a function is a listener
  // (that's how `$attrs` passes a component's listeners on). Names that drop out are removed.
  private spread(groups: readonly InheritedParameters[]) {
    const definition: DirectiveDefinition = DIRECTIVE_DEFINITIONS.bind;
    const listen = this.dynamicListeners();
    const patches = new Map<string, (values: readonly unknown[]) => void>();
    let applied = new Set<string>();

    this.effects.push(new Effect(() => {
      const values = new Map<string, unknown>();
      const merged = new Map<string, { merge: AttributeMerger; values: unknown[] }>();
      const handlers = new Map<string, unknown>();
      const fallbacks: { name: unknown; value: unknown; omit: ReadonlySet<string> | undefined }[] = [];
      const set = (name: string, value: unknown) => {
        const merge = attributeMerger(definition, name);

        if(isReservedAttribute(name))
          return;

        if(merge)
          merged.set(name, { merge, values: [...merged.get(name)?.values ?? [], value] });
        else
          values.set(name, value);
      };

      for(const { parameters, scope: { environment }, omit } of groups) {
        for(const parameter of parameters) {
          if(parameter.type == "attribute") {
            set(parameter.key, parameter.value ?? "");
            continue;
          }

          if(parameter.isCustom || parameter.name != "bind")
            continue;

          const context = parameter.source.trim();
          const value = Evaluator.attempt(parameter.value.node, environment, context);

          if(parameter.dynamic) {
            fallbacks.push({ name: Evaluator.attempt(parameter.dynamic.node, environment, context), value, omit });
            continue;
          }

          if(parameter.argument != null) {
            set(parameter.argument, value);
            continue;
          }

          if(typeof value != "object" || value == null) {
            if(DEVELOPMENT && value != null)
              console.warn(`[mana] ${context} needs an object to spread, not ${typeof value} (at ${parameter.start}).`);

            continue;
          }

          for(const [key, item] of Object.entries(value)) {
            if(omit?.has(normaliseDirectiveSegment(key)))
              continue;

            if(/^on[A-Z]/.test(key) && typeof item == "function")
              handlers.set(key.slice(2).replace(/(?<=.)[A-Z]/g, letter => `-${letter}`).toLowerCase(), item);
            else
              set(key, item);
          }
        }
      }

      // Dynamic arguments (`:[name]`) are fallbacks: they only set a name nothing else did, though merged
      // attributes still add up. null or undefined as the name sets nothing.
      for(const { name, value, omit } of fallbacks) {
        const key = name == null ? null : String(name);

        if(key != null && !omit?.has(normaliseDirectiveSegment(key)) && (attributeMerger(definition, key) || !values.has(key)))
          set(key, value);
      }

      untrack(() => {
        for(const [name, value] of values)
          this.apply(name, value);

        for(const name of applied) {
          if(!values.has(name))
            this.apply(name, null);
        }

        for(const [name, patch] of patches) {
          if(!merged.has(name))
            patch([]);
        }

        for(const [name, { merge, values: list }] of merged) {
          const patch = patches.get(name) ?? merge(this.root);

          patches.set(name, patch);
          patch(list);
        }

        applied = new Set(values.keys());
        listen(handlers);
      });
    }));
  }

  // Listeners given as functions, whose events can change (`m-on="{ … }"`, `onClick` in a spread). The
  // function it returns swaps the current set for a new one, removing and adding only what changed.
  private dynamicListeners() {
    const current = new Map<string, { handler: unknown; listener: (event: Event) => void }>();

    return (handlers: ReadonlyMap<string, unknown>) => {
      for(const [event, entry] of current) {
        if(handlers.get(event) !== entry.handler) {
          this.root.removeEventListener(event, entry.listener);
          current.delete(event);
        }
      }

      for(const [event, handler] of handlers) {
        if(current.has(event))
          continue;

        if(typeof handler != "function") {
          if(DEVELOPMENT)
            console.warn(`[mana] The listener for "${event}" isn't a function.`);

          continue;
        }

        const listener = (value: Event) => safely(`the "${event}" listener`, () => Reflect.apply(handler, undefined, [value]));

        this.root.addEventListener(event, listener, { signal: this.signal() });
        current.set(event, { handler, listener });
      }
    };
  }

  // Puts an attribute's value on the element. `value`, `true-value` and `false-value` are also kept as they
  // are for m-model (R8), so a checkbox, radio or option can stand for a number or an object; true-value
  // and false-value are only for m-model, so they don't show on the element.
  // A written value stays an attribute, as written.
  private apply(name: string, value: unknown, written = false) {
    if(isMember(CONTROL_VALUE_NAMES, name))
      setControlValue(this.root, name, value);

    if(name == "true-value" || name == "false-value")
      return;

    if(written)
      this.root.setAttribute(name, String(value));
    else
      applyAttribute(this.root, name, value);
  }

  // `:name="value"`: an effect keeps the attribute in step with the value.
  private bind(name: string, directive: TemplateBindDirective, scope: RenderScope) {
    const context = directive.source.trim();

    this.effects.push(new Effect(() => {
      this.apply(name, Evaluator.attempt(directive.value.node, scope.environment, context));
    }));
  }

  // An attribute every source adds to (`class`, `style`): written values and bound ones, given to its
  // merger in order. With a binding among them, an effect keeps it in step.
  private merge(sources: readonly AttributeSource[], merge: AttributeMerger) {
    const patch = merge(this.root);
    const apply = () => patch(sources.map(source => source.kind == "written"
      ? source.value
      : Evaluator.attempt(source.directive.value.node, source.scope.environment, source.directive.source.trim())));

    if(sources.some(source => source.kind == "bound"))
      this.effects.push(new Effect(apply));
    else
      apply();
  }

  // `@name="handler"`: a listener for the event. What each modifier does comes from m-on's definition:
  // options go to addEventListener, and guards run first, in the order written. A value is optional, so
  // `@submit.prevent` alone only prevents.
  // `@[event]` listens to an event worked out by an expression, moving the listener when it changes;
  // an event the component it passes through declares (`omit`) is that component's, not the element's.
  private listen(directive: TemplateOnDirective, scope: RenderScope, omit?: ReadonlySet<string>) {
    const { argument, dynamic, modifiers, value } = directive;
    const context = directive.source.trim();

    // `m-on="{ click: open, keyup: check }"`: an object of listeners, kept in step as it changes. As in
    // Vue, modifiers don't apply to it.
    if(argument == null && !dynamic) {
      if(DEVELOPMENT && Object.keys(modifiers).length)
        console.warn(`[mana] ${context}: modifiers don't apply to m-on with an object (at ${directive.start}).`);

      const listen = this.dynamicListeners();

      this.effects.push(new Effect(() => {
        const object = value ? Evaluator.attempt(value.node, scope.environment, context) : null;
        const handlers = new Map(typeof object == "object" && object != null ? Object.entries(object) : []);

        untrack(() => listen(handlers));
      }));

      return;
    }

    const definition: DirectiveDefinition = DIRECTIVE_DEFINITIONS.on;
    const options: AddEventListenerOptions = { signal: this.signal() };
    const guards: ((event: Event, modifiers: readonly string[]) => boolean)[] = [];
    const names = Object.keys(modifiers);

    for(const name of names) {
      const modifier = definition.modifiers[name] ?? definition.anyModifier?.(name);

      if(modifier?.option)
        options[modifier.option] = true;

      if(modifier?.guard)
        guards.push(modifier.guard);
    }

    const run = (event: Event) => {
      if(guards.every(guard => guard(event, names)) && value)
        Evaluator.handle(value.node, [event], scope.environment, context);
    };

    if(dynamic) {
      let current: string | null = null;

      this.effects.push(new Effect(() => {
        const name = Evaluator.attempt(dynamic.node, scope.environment, context);
        const next = name == null || omit?.has(normaliseDirectiveSegment(String(name))) ? null : String(name);

        if(next == current)
          return;

        untrack(() => {
          if(current)
            this.root.removeEventListener(current, run, { capture: options.capture ?? false });

          if(next)
            this.root.addEventListener(next, run, options);
        });

        current = next;
      }));

      return;
    }

    if(argument != null)
      this.root.addEventListener(argument, run, options);
  }

  // `m-model="target"` (R8): an effect shows the target's value in the control, and the control's event
  // writes the new value back. How each kind of control does that (text, checkbox, radio, select, and a
  // <dialog>'s being open, C15) comes from m-model's definition, worked out again each time, since a bound `:type` can change the kind.
  // Its modifiers come from there too: `.lazy` swaps `input` for `change`, `.trim` and `.number`
  // transform the text. While an input method is composing (Japanese, Chinese…), typing waits until
  // it's done, as in Vue.
  private model(directive: TemplateModelDirective, scope: RenderScope) {
    const { modifiers, value } = directive;
    const { environment } = scope;
    const context = directive.source.trim();
    const definition: DirectiveDefinition = DIRECTIVE_DEFINITIONS.model;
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

    // A select's options can change after its value was shown (an m-for over them, R7); the value is
    // shown again once they have.
    if(this.root instanceof HTMLSelectElement) {
      const observer = new MutationObserver(() => control()?.write(untrack(() => Evaluator.attempt(value.node, environment, context))));

      observer.observe(this.root, { childList: true, subtree: true });
      this.observers.push(observer);
    }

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
    const options = { signal: this.signal() };

    this.root.addEventListener("input", () => update("input"), options);
    this.root.addEventListener("change", () => update("change"), options);
    this.root.addEventListener("close", () => update("close"), options);
    this.root.addEventListener("compositionstart", () => composing = true, options);
    this.root.addEventListener("compositionend", () => {
      composing = false;
      update("input");
    }, options);
  }
}
