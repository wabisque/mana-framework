import type {
  Component,
  ComponentBindings,
  ComponentProps,
  SetupContext,
} from "#!";
import { createComponentRegistry } from "#internal/component";
import type { LifecycleHooks } from "#internal/lifecycle";
import { collectHooks } from "#internal/lifecycle";
import { isReservedAttribute, normaliseDirectiveSegment } from "#internal/directive";
import { inject } from "#internal/injection";
import { checkProp, propDefault, resolveProp } from "#internal/prop";
import { reactive } from "#internal/reactive";
import { isRef } from "#internal/reactivity";
import { batch, currentScope, untrack, within } from "#internal/tracking";
import type {
  ScriptIdentifier,
  ScriptNode,
  TemplateAttribute,
  TemplateBindDirective,
  TemplateModelDirective,
  TemplateNode,
  TemplateParameter,
  TemplateSlotDirective,
} from "#parser";
import { Effect, Scope, Signal } from "#reactivity";
import type {
  ComponentEntityOptions,
  ComponentListener,
  ComponentSnapshot,
  ComponentUsage,
  InheritedParameters,
  KeepAliveKeptTree,
  RenderScope,
  SlotContent,
  SlotMap,
} from "#renderer";
import Environment from "#renderer/Environment";
import Evaluator from "#renderer/Evaluator";
import KeepAliveCache from "#renderer/KeepAliveCache";
import Renderer from "#renderer/Renderer";
import TagEntity from "#renderer/TagEntity";

// One use of a component: the instance R1 describes. It runs the definition's setup() once and renders
// its template in a render scope of its own, so the template sees *its* bindings and components.
export default class ComponentEntity extends TagEntity {
  // The instance's props (C2). Each declared prop is a signal behind a getter, so reading one is
  // tracked and nothing can assign to it. Its value comes from the tag: a plain attribute gives text, and
  // `:prop` is an effect that evaluates the expression where the tag was written, so it stays live.
  // A prop the tag doesn't pass takes its default. Problems are warnings, as in Vue.
  // `m-model="target"` fills the `modelValue` prop (`m-model:title` fills `title`) and links it (C4): it
  // reads the target like `:prop` does, and writing it, from the child's template or setup(), writes
  // the target in the parent. That's the only prop that can be written.
  // At another component's root, what that component passes on can fill props too (C10); it wins over
  // the tag's own, as later groups do.
  private static props(definition: Component, groups: readonly InheritedParameters[]): ComponentProps {
    const props: Record<string, unknown> = {};
    const passed = new Map<string, { parameter: TemplateAttribute | TemplateBindDirective | TemplateModelDirective; environment: Environment; order: number }>();
    const spreads: { node: ScriptNode; environment: Environment; context: string; order: number; name: ScriptNode | null }[] = [];
    let order = 0;

    for(const { parameters, scope: { environment } } of groups) {
      for(const parameter of parameters) {
        const name = ComponentEntity.propName(parameter);

        order++;

        // `m-bind="object"` can fill any prop its object has a key for, unless a later parameter does. A
        // dynamic `:[name]` can fill the prop it names, only if nothing else does.
        if(parameter.type == "directive" && !parameter.isCustom && parameter.name == "bind" && parameter.argument == null)
          spreads.push({ node: parameter.value.node, environment, context: parameter.source.trim(), order, name: parameter.dynamic?.node ?? null });

        if(parameter.type == "directive" && !parameter.isCustom && parameter.name == "model" && parameter.dynamic) {
          console.warn(`[mana] ${parameter.source.trim()}: m-model with a dynamic argument isn't supported (at ${parameter.start}).`);
          continue;
        }

        if(parameter.type == "directive" && !parameter.isCustom && parameter.name == "model" && name != null && !Object.hasOwn(definition.props ?? {}, name))
          console.warn(`[mana] ${parameter.source.trim()} needs the component to declare a "${name}" prop (at ${parameter.start}).`);

        if(name != null && (parameter.type == "attribute" || (!parameter.isCustom && (parameter.name == "bind" || parameter.name == "model"))))
          passed.set(name, { parameter, environment, order });
      }
    }

    for(const [name, prop] of Object.entries(definition.props ?? {})) {
      const source = passed.get(name) ?? null;
      const signal = new Signal<unknown>(undefined);
      let fallback: { value: unknown } | null = null;

      // The default is worked out once per instance, the first time it's needed.
      const settle = (value: unknown, given: boolean) => {
        const resolved = resolveProp(prop, value, given, () => (fallback ??= { value: propDefault(prop) }).value);
        const problem = checkProp(name, prop, resolved);

        if(problem)
          console.warn(`[mana] ${problem}`);

        signal.value = resolved;
      };

      // In the order written, the last parameter that gives the prop a value wins: its own, or a spread's key.
      const spreading = spreads.filter(spread => spread.name == null && spread.order > (source?.order ?? 0));
      const fallbacks = spreads.filter(spread => spread.name != null);

      if(source?.parameter.type == "directive" || spreading.length || fallbacks.length) {
        new Effect(() => {
          let value: unknown = undefined;
          let given = source != null;

          if(source?.parameter.type == "directive")
            value = Evaluator.attempt(source.parameter.value.node, source.environment, source.parameter.source.trim());
          else if(source)
            value = source.parameter.value ?? "";

          for(const spread of spreading) {
            const object = Evaluator.attempt(spread.node, spread.environment, spread.context);

            for(const [key, item] of typeof object == "object" && object != null ? Object.entries(object) : []) {
              if(normaliseDirectiveSegment(key) == name) {
                value = item;
                given = true;
              }
            }
          }

          for(const { context, environment, name: key, node } of fallbacks) {
            if(!given && key && normaliseDirectiveSegment(String(Evaluator.attempt(key, environment, context))) == name) {
              value = Evaluator.attempt(node, environment, context);
              given = true;
            }
          }

          settle(value, given);
        });
      } else
        settle(source ? source.parameter.value ?? "" : undefined, source != null);

      if(source?.parameter.type == "directive" && source.parameter.name == "model") {
        const { environment, parameter: { value } } = source;

        Object.defineProperty(props, name, {
          enumerable: true,
          get: () => signal.value,
          set: (next: unknown) => batch(() => untrack(() => Evaluator.assign(value.node, environment, () => next))),
        });
      } else if(prop.model) {
        // A two-way prop the tag didn't link keeps its own value, as Vue's defineModel() does.
        Object.defineProperty(props, name, {
          enumerable: true,
          get: () => signal.value,
          set: (next: unknown) => {
            signal.value = next;
          },
        });
      } else
        Object.defineProperty(props, name, {
          enumerable: true,
          get: () => signal.value,
        });
    }

    return Object.freeze(props);
  }

  // The prop a parameter would fill: `placeholder-text` and `:placeholder-text` fill `placeholderText`,
  // and m-model fills `modelValue` (or its argument). Anything else fills none.
  private static propName(parameter: TemplateParameter) {
    if(parameter.type == "attribute")
      return isReservedAttribute(parameter.key) ? null : normaliseDirectiveSegment(parameter.key);

    if(parameter.isCustom)
      return null;

    if(parameter.name == "bind")
      return parameter.argument == null || isReservedAttribute(parameter.argument) ? null : normaliseDirectiveSegment(parameter.argument);

    if(parameter.name == "model")
      return normaliseDirectiveSegment(parameter.argument ?? "modelValue");

    return null;
  }

  // What the component passes on, as one object (`$attrs` in the template, `attrs` in setup), kept current
  // by an effect: plain attributes, bound ones, a spread's keys (props left out), and listeners as
  // `onClick`-style functions that run the handler where it was written.
  private static attrs(groups: readonly InheritedParameters[]) {
    const attrs = reactive<Record<string, unknown>>({});
    const callers = new Map<TemplateParameter, (...args: unknown[]) => void>();

    new Effect(() => {
      const next = new Map<string, unknown>();

      for(const { parameters, scope: { environment }, omit } of groups) {
        for(const parameter of parameters) {
          if(parameter.type == "attribute") {
            next.set(parameter.key, parameter.value ?? "");
            continue;
          }

          if(parameter.isCustom)
            continue;

          const context = parameter.source.trim();

          if(parameter.name == "bind") {
            const value = Evaluator.attempt(parameter.value.node, environment, context);
            const name = parameter.dynamic ? Evaluator.attempt(parameter.dynamic.node, environment, context) : null;

            if(name != null) {
              if(!next.has(String(name)) && !omit?.has(normaliseDirectiveSegment(String(name))))
                next.set(String(name), value);
            } else if(parameter.argument != null)
              next.set(parameter.argument, value);
            else if(typeof value == "object" && value != null) {
              for(const [key, item] of Object.entries(value)) {
                if(!omit?.has(normaliseDirectiveSegment(key)))
                  next.set(key, item);
              }
            }
          } else if(parameter.name == "on" && (parameter.argument != null || parameter.dynamic) && parameter.value) {
            const { value } = parameter;
            const event = normaliseDirectiveSegment(parameter.argument ?? String(parameter.dynamic ? Evaluator.attempt(parameter.dynamic.node, environment, context) : ""));

            if(omit?.has(event))
              continue;
            const caller = callers.get(parameter) ?? ((...args: unknown[]) => Evaluator.handle(value.node, args, environment, context));

            callers.set(parameter, caller);
            next.set(`on${event.charAt(0).toUpperCase()}${event.slice(1)}`, caller);
          }
        }
      }

      untrack(() => {
        for(const key of Object.keys(attrs)) {
          if(!next.has(key))
            delete attrs[key];
        }

        for(const [key, value] of next)
          attrs[key] = value;
      });
    });

    return attrs;
  }

  // The events a component declares, as listeners on its tag name them: `@item-picked` listens to
  // `itemPicked`, and emit("item-picked") reaches it too.
  private static events(definition: Component) {
    return new Set((definition.emits ?? []).map(event => normaliseDirectiveSegment(event)));
  }

  // The listeners on the tag (and what an outer component passes on) for the events the component declares
  // (C3). Only `.once` applies to a component's events; the other modifiers are about DOM events.
  private static listeners(definition: Component, groups: readonly InheritedParameters[]): ComponentListener[] {
    const events = ComponentEntity.events(definition);
    const listeners: ComponentListener[] = [];

    for(const { parameters, scope } of groups) {
      for(const parameter of parameters) {
        if(parameter.type != "directive" || parameter.isCustom || parameter.name != "on")
          continue;

        // `@[event]` is matched when the component emits; an event it doesn't declare reaches the root too.
        const event = parameter.argument == null ? "" : normaliseDirectiveSegment(parameter.argument);

        if(!parameter.dynamic && !events.has(event))
          continue;

        const other = Object.keys(parameter.modifiers).filter(modifier => modifier != "once");

        if(other.length)
          console.warn(`[mana] ${parameter.source.trim()}: only .once applies to a component's events, not .${other.join(", .")} (at ${parameter.start}).`);

        listeners.push({ event, dynamic: parameter.dynamic?.node ?? null, directive: parameter, scope, once: Object.hasOwn(parameter.modifiers, "once") });
      }
    }

    return listeners;
  }

  // What the component passes on to its root (C10): every parameter that isn't a declared prop, in each
  // group, plain attributes, `:name` bindings, spreads and `@event` listeners alike, except listeners for
  // events the component emits (C3). A spread loses its keys for props on the way (`omit`). m-model
  // always belongs to the component, and custom directives aren't passed on yet.
  private static passOn(definition: Component, groups: readonly InheritedParameters[]): InheritedParameters[] {
    const declared = definition.props ?? {};
    const omit = new Set([...Object.keys(declared), ...ComponentEntity.events(definition)]);
    const events = ComponentEntity.events(definition);

    return groups
      .map(({ parameters, scope }) => ({
        parameters: parameters.filter(parameter => {
          if(parameter.type == "directive" && (parameter.isCustom || parameter.name == "model"))
            return false;

          // `key` belongs to the framework (an m-for row's key).
          if(isReservedAttribute(parameter.type == "attribute" ? parameter.key : parameter.name == "bind" ? parameter.argument ?? "" : ""))
            return false;

          if(parameter.type == "directive" && parameter.name != "bind" && parameter.name != "on")
            return false;

          if(parameter.type == "directive" && parameter.name == "on")
            return parameter.argument == null || !events.has(normaliseDirectiveSegment(parameter.argument));

          const name = ComponentEntity.propName(parameter);

          return name == null || !Object.hasOwn(declared, name);
        }),
        scope,
        omit,
      }))
      .filter(group => group.parameters.length);
  }

  // The content the tag gives each slot (C9): a `<Template #name>` child gives that slot its children, and
  // everything else (whitespace and comments aside) is the default slot's. `m-slot="props"` on the tag
  // itself names the default slot's props. Nothing is built yet: content is built where its `<Slot>`
  // stands, in the scope it was written in.
  private static slots(usage: ComponentUsage | null, scope: RenderScope | null): SlotMap {
    const slots = new Map<string, SlotContent>();

    if(!scope || !usage?.children)
      return slots;

    const directive = (parameters: readonly TemplateParameter[]) => parameters
      .find((parameter): parameter is TemplateSlotDirective => parameter.type == "directive" && !parameter.isCustom && parameter.name == "slot");
    const loose: TemplateNode[] = [];
    const props: ScriptIdentifier | null = directive(usage.parameters ?? [])?.value?.node ?? null;

    for(const node of usage.children) {
      const slot = node.type == "artefact" ? directive(node.parameters) : undefined;

      if(node.type != "artefact" || !slot) {
        loose.push(node);
        continue;
      }

      // `#[name]`: worked out once, where the tag was written.
      const name = slot.dynamic
        ? String(Evaluator.attempt(slot.dynamic.node, scope.environment, slot.source.trim()) ?? "default")
        : slot.argument ?? "default";

      if(slots.has(name))
        console.warn(`[mana] The "${name}" slot is given content twice; the last <Template> wins (at ${slot.start}).`);

      slots.set(name, { nodes: node.children, scope, props: slot.value?.node ?? null });
    }

    if(!loose.some(node => node.type != "comment" && (node.type != "text" || node.content.trim())))
      return slots;

    if(slots.has("default")) {
      console.warn(`[mana] <${usage.startTag?.tagName}> has a <Template #default>, so the content outside it is ignored.`);

      return slots;
    }

    slots.set("default", { nodes: loose, scope, props });

    return slots;
  }

  // The console's views of an instance, bound both ways. Each is a proxy over a plain copy that an effect
  // keeps up to date, so the console shows the current values (refs unwrapped), and writing a key writes
  // the instance (`state.email = "…"` updates the page). A binding that isn't a ref can't be written
  // (nothing would notice), and props belong to the parent, except one m-model links (C4).
  private static views(bindings: ComponentBindings, props: ComponentProps): Pick<ComponentSnapshot, "props" | "state"> {
    const state: Record<string, unknown> = {};
    const shown: Record<string, unknown> = {};

    new Effect(() => {
      for(const [key, value] of Object.entries(bindings))
        state[key] = isRef(value) ? value.value : value;

      for(const key of Object.keys(props))
        shown[key] = props[key];
    });

    return {
      state: new Proxy(state, {
        set(_target, key, next) {
          const binding = typeof key == "string" && Object.hasOwn(bindings, key) ? bindings[key] : undefined;

          if(binding instanceof Signal)
            binding.value = next;
          else
            console.warn(`[mana] "${String(key)}" isn't a ref, so changing it wouldn't update the page.`);

          return true;
        },
      }),
      props: new Proxy(shown, {
        set(_target, key, next) {
          if(!Reflect.set(props, key, next))
            console.warn(`[mana] "${String(key)}" is a prop: the parent decides it.`);

          return true;
        },
      }),
    };
  }

  // Runs setup(). TypeScript already requires an object, but a plain-JavaScript component could return
  // anything, so this checks at runtime too.
  private static setup(component: Component, props: ComponentProps, context: SetupContext): ComponentBindings {
    const bindings = component.setup?.(props, context) ?? {};

    if(typeof bindings != "object" || bindings == null)
      throw new Error("setup() must return an object of bindings.");

    return bindings;
  }

  readonly name;
  readonly usage;

  private readonly bindings: ComponentBindings;
  private readonly hooks: LifecycleHooks;
  private readonly listeners: ComponentListener[];
  private readonly props: ComponentProps;
  private readonly scope: Scope;
  private settled: boolean;
  private readonly tree: KeepAliveKeptTree | null;
  private views: Pick<ComponentSnapshot, "props" | "state"> | null;

  // The template is the definition's, unless the usage brings one: the root passes its mount
  // target's HTML that way, so mount() never writes onto the developer's definition (R2). The root has
  // no parent, so no environment to evaluate `:prop` bindings in; it has no tag to carry them either.
  // At another component's root, `inherited` is what that component passes on (C10).
  constructor(definition: Component, scope: Pick<RenderScope, "globals"> | RenderScope, options: ComponentEntityOptions = {}) {
    super();

    const { inherited = [], usage = null } = options;

    const template = usage?.template ?? definition.template;

    if(template == null)
      console.warn("[mana] A component has no template; it renders nothing.");

    this.usage = usage;
    this.views = null;
    this.settled = false;

    // The `<Component :is>` keeping the page this component is in, if a <KeepAlive> keeps it (C14).
    this.tree = currentScope() ? inject(KeepAliveCache.tree, null) : null;

    // Everything the props, setup() and the template's entities create (effects, computed values, child
    // components' scopes) belongs to this scope; a scope created inside another belongs to it too.
    this.scope = new Scope();

    // Building is untracked: if this component is created inside an effect (an m-if branch), what its
    // props and setup() read mustn't become that effect's dependencies.
    const groups = "environment" in scope && usage?.parameters
      ? [{ parameters: usage.parameters, scope }, ...inherited]
      : [...inherited];
    this.props = untrack(() => this.scope.run(() => ComponentEntity.props(definition, groups)));
    this.name = definition.name ?? usage?.startTag?.tagName ?? "Root";

    const tag = usage?.startTag?.tagName ?? "the root component";
    const events = ComponentEntity.events(definition);

    this.listeners = ComponentEntity.listeners(definition, groups);

    // emit() runs the tag's listeners for the event, in the order they were written, each in its own scope
    // with what was emitted. An event the component doesn't declare still reaches them, with a warning.
    const emit = (event: string, ...args: unknown[]) => {
      const name = normaliseDirectiveSegment(event);

      if(!events.has(name))
        console.warn(`[mana] <${tag}> emitted "${event}", which isn't in its emits (C3).`);

      for(const listener of [...this.listeners]) {
        const target = listener.dynamic
          ? normaliseDirectiveSegment(String(Evaluator.attempt(listener.dynamic, listener.scope.environment, listener.directive.source.trim())))
          : listener.event;

        if(target != name)
          continue;

        if(listener.once)
          this.listeners.splice(this.listeners.indexOf(listener), 1);

        const { directive, scope: { environment } } = listener;

        if(directive.value)
          Evaluator.handle(directive.value.node, args, environment, directive.source.trim());
      }
    };

    // Which slots have content, for `slots` in setup() and `$slots` in the template.
    const slots = ComponentEntity.slots(usage, "environment" in scope ? scope : null);
    const given = Object.freeze(Object.fromEntries([...slots.keys()].map(name => [name, true])));

    // What passes on to the root, unless the component sets `inheritAttrs: false`; `$attrs` has it either way.
    const passed = ComponentEntity.passOn(definition, groups);
    const attrs = untrack(() => this.scope.run(() => ComponentEntity.attrs(passed)));

    this.hooks = { activated: [], deactivated: [], mounted: [], unmounted: [] };
    this.bindings = untrack(() => this.scope.run(() => collectHooks(this.hooks, () => ComponentEntity.setup(definition, this.props, { attrs, emit, slots: given }))));
    this.children = untrack(() => this.scope.run(() => Renderer.root(template ?? "", {
      components: createComponentRegistry(definition.components),
      environment: new Environment(this.bindings, {
        props: this.props,
        locals: new Map<string, unknown>([["$attrs", attrs], ["$emit", emit], ["$slots", given]]),
      }),
      globals: scope.globals,
      slots,
      // A component used inside an <svg> renders SVG (R13).
      svg: "environment" in scope && scope.svg === true,
    }, definition.inheritAttrs === false ? [] : passed, tag)));
  }

  // What the console tools show (`__MANA__`). `state` and `props` are made once per instance, the first
  // time they're asked for; see views().
  inspect(): Omit<ComponentSnapshot, "children"> {
    this.views ??= this.scope.run(() => ComponentEntity.views(this.bindings, this.props));

    return {
      name: this.name,
      ...this.views,
      bindings: this.bindings,
    };
  }

  mount(parent: ParentNode, anchor: Node | null = null) {
    for(const child of this.children)
      child.mount(parent, anchor);
  }

  // Inner components first (super), then this one's onMounted() hooks, once each. They run in the
  // component's scope, so an effect a hook creates is the component's, and untracked. A component built
  // inside a kept page that's showing hears it's shown right after (C14); the page itself, and what's
  // in it when it's shown, hear it from the `<Component :is>` keeping it.
  override settle() {
    super.settle();

    for(const hook of this.hooks.mounted.splice(0))
      this.scope.run(() => untrack(() => this.call("onMounted", hook)));

    if(!this.settled) {
      this.settled = true;

      if(this.tree?.active)
        this.run("onActivated", this.hooks.activated);
    }
  }

  // Inner components first, then this one's onActivated() or onDeactivated() hooks (C14), every time, in
  // the component's scope and untracked, like onMounted().
  override activate() {
    super.activate();
    this.run("onActivated", this.hooks.activated);
  }

  override deactivate() {
    super.deactivate();
    this.run("onDeactivated", this.hooks.deactivated);
  }

  // Once its DOM is out, the scope is disposed, which stops every effect the instance owns (R9), the
  // effects keeping its props live included. Its listeners go too, so a late emit() reaches nobody. Then
  // its onUnmounted() hooks run (inner components' have run already), outside any scope.
  protected override release() {
    this.scope.dispose();
    this.listeners.length = 0;

    for(const hook of this.hooks.unmounted.splice(0))
      within(null, () => untrack(() => this.call("onUnmounted", hook)));
  }

  private run(kind: string, hooks: readonly (() => void)[]) {
    for(const hook of hooks)
      this.scope.run(() => untrack(() => this.call(kind, hook)));
  }

  // Runs a lifecycle hook; what it throws is reported, so the other hooks still run.
  private call(kind: string, hook: () => void) {
    try {
      hook();
    } catch(error) {
      console.error(`[mana] An ${kind}() hook of <${this.name}> threw.`, error);
    }
  }
}
