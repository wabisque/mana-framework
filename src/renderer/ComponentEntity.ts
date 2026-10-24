import type {
  Component,
  ComponentBindings,
  ComponentProps,
  SetupContext,
} from "#!";
import { createComponentRegistry } from "#internal/component";
import { isReservedAttribute, normaliseDirectiveSegment } from "#internal/directive";
import { checkProp, propDefault, resolveProp } from "#internal/prop";
import { isRef } from "#internal/reactivity";
import { batch, untrack } from "#internal/tracking";
import type {
  ScriptIdentifier,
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
  RenderScope,
  SlotContent,
  SlotMap,
} from "#renderer";
import Entity from "#renderer/Entity";
import Environment from "#renderer/Environment";
import Evaluator from "#renderer/Evaluator";
import Renderer from "#renderer/Renderer";

// One use of a component: the instance R1 describes. It runs the definition's setup() once and renders
// its template in a render scope of its own, so the template sees *its* bindings and components.
export default class ComponentEntity extends Entity {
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
    const passed = new Map<string, { parameter: TemplateAttribute | TemplateBindDirective | TemplateModelDirective; environment: Environment }>();

    for(const { parameters, scope: { environment } } of groups) {
      for(const parameter of parameters) {
        const name = ComponentEntity.propName(parameter);

        if(parameter.type == "directive" && !parameter.isCustom && parameter.name == "model" && name != null && !Object.hasOwn(definition.props ?? {}, name))
          console.warn(`[mana] ${parameter.source.trim()} needs the component to declare a "${name}" prop (at ${parameter.start}).`);

        if(name != null && (parameter.type == "attribute" || (!parameter.isCustom && (parameter.name == "bind" || parameter.name == "model"))))
          passed.set(name, { parameter, environment });
      }
    }

    for(const [name, prop] of Object.entries(definition.props ?? {})) {
      const source = passed.get(name) ?? null;
      const signal = new Signal<unknown>(undefined);
      let fallback: { value: unknown } | null = null;

      // The default is worked out once per instance, the first time it's needed.
      const settle = (value: unknown) => {
        const resolved = resolveProp(prop, value, source != null, () => (fallback ??= { value: propDefault(prop) }).value);
        const problem = checkProp(name, prop, resolved);

        if(problem)
          console.warn(`[mana] ${problem}`);

        signal.value = resolved;
      };

      if(source?.parameter.type == "directive") {
        const { environment, parameter: { source: written, value } } = source;
        const context = written.trim();

        new Effect(() => settle(Evaluator.attempt(value.node, environment, context)));
      } else
        settle(source ? source.parameter.value ?? "" : undefined);

      if(source?.parameter.type == "directive" && source.parameter.name == "model") {
        const { environment, parameter: { value } } = source;

        Object.defineProperty(props, name, {
          enumerable: true,
          get: () => signal.value,
          set: (next: unknown) => batch(() => untrack(() => Evaluator.assign(value.node, environment, () => next))),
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
        if(parameter.type != "directive" || parameter.isCustom || parameter.name != "on" || parameter.argument == null)
          continue;

        const event = normaliseDirectiveSegment(parameter.argument);

        if(!events.has(event))
          continue;

        const other = Object.keys(parameter.modifiers).filter(modifier => modifier != "once");

        if(other.length)
          console.warn(`[mana] ${parameter.source.trim()}: only .once applies to a component's events, not .${other.join(", .")} (at ${parameter.start}).`);

        listeners.push({ event, directive: parameter, scope, once: Object.hasOwn(parameter.modifiers, "once") });
      }
    }

    return listeners;
  }

  // What the component passes on to its root (C10): every parameter that isn't a declared prop, in each
  // group, plain attributes, `:name` bindings and `@event` listeners alike, except listeners for events
  // the component emits (C3). m-model always belongs to the component, and custom directives aren't
  // passed on yet.
  private static passOn(definition: Component, groups: readonly InheritedParameters[]): InheritedParameters[] {
    if(definition.inheritAttrs === false)
      return [];

    const declared = definition.props ?? {};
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
      }))
      .filter(group => group.parameters.length);
  }

  // The content the tag gives each slot (C9): a `<template #name>` child gives that slot its children, and
  // everything else (whitespace and comments aside) is the default slot's. `m-slot="props"` on the tag
  // itself names the default slot's props. Nothing is built yet: content is built where its `<slot>`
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

      const name = slot.argument ?? "default";

      if(slots.has(name))
        console.warn(`[mana] The "${name}" slot is given content twice; the last <template> wins (at ${slot.start}).`);

      slots.set(name, { nodes: node.children, scope, props: slot.value?.node ?? null });
    }

    if(!loose.some(node => node.type != "comment" && (node.type != "text" || node.content.trim())))
      return slots;

    if(slots.has("default")) {
      console.warn(`[mana] <${usage.startTag?.tagName}> has a <template #default>, so the content outside it is ignored.`);

      return slots;
    }

    slots.set("default", { nodes: loose, scope, props });

    return slots;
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
  private readonly children: Entity[];
  private readonly listeners: ComponentListener[];
  private readonly props: ComponentProps;
  private readonly scope: Scope;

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
        if(listener.event != name)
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

    this.bindings = untrack(() => this.scope.run(() => ComponentEntity.setup(definition, this.props, { emit, slots: given })));
    this.children = untrack(() => this.scope.run(() => Renderer.root(template ?? "", {
      components: createComponentRegistry(definition.components),
      environment: new Environment(this.bindings, {
        props: this.props,
        locals: new Map<string, unknown>([["$emit", emit], ["$slots", given]]),
      }),
      globals: scope.globals,
      slots,
    }, ComponentEntity.passOn(definition, groups), tag)));
  }

  override get entities() {
    return this.children;
  }

  // What the console tools show (`__MANA__`). `state` and `props` are live views onto the instance: each
  // key reads the current value (refs unwrapped, without tracking), and writing a key writes the
  // instance, so `state.email = "…"` updates the page. A binding that isn't a ref can't be written
  // (nothing would notice), and props belong to the parent, except one m-model links (C4).
  inspect(): Omit<ComponentSnapshot, "children"> {
    const state: Record<string, unknown> = {};
    const props: Record<string, unknown> = {};

    for(const [key, value] of Object.entries(this.bindings)) {
      Object.defineProperty(state, key, {
        enumerable: true,
        get: () => untrack(() => isRef(value) ? value.value : value),
        set: (next: unknown) => {
          if(value instanceof Signal)
            value.value = next;
          else
            console.warn(`[mana] "${key}" isn't a ref, so changing it wouldn't update the page.`);
        },
      });
    }

    for(const key of Object.keys(this.props)) {
      Object.defineProperty(props, key, {
        enumerable: true,
        get: () => untrack(() => this.props[key]),
        set: (next: unknown) => {
          if(!Reflect.set(this.props, key, next))
            console.warn(`[mana] "${key}" is a prop: the parent decides it.`);
        },
      });
    }

    return {
      name: this.name,
      props,
      state,
      bindings: this.bindings,
    };
  }

  mount(parent: ParentNode, anchor: Node | null = null) {
    for(const child of this.children)
      child.mount(parent, anchor);
  }

  // Takes the DOM out and disposes the scope, which stops every effect the instance owns (R9), the
  // effects keeping its props live included. Its listeners go too, so a late emit() reaches nobody.
  unmount() {
    for(const child of this.children)
      child.unmount();

    this.scope.dispose();
    this.listeners.length = 0;
  }
}
