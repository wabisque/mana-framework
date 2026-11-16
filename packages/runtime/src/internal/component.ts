import type {
  ScriptIdentifier,
  TemplateNode,
  TemplateParameter,
  TemplateSlotDirective,
} from "@mana-js/parser";
import { isReservedAttribute, normaliseDirectiveSegment } from "@mana-js/parser/internal/directive";
import { isHTMLTag, isSvgTag, normaliseTag } from "@mana-js/parser/internal/element";
import { isHTMLWhitespace } from "@mana-js/parser/internal/html";
import { Effect, Signal } from "@mana-js/reactivity";
import { reactive } from "@mana-js/reactivity/internal/reactive";
import { isRef } from "@mana-js/reactivity/internal/reactivity";
import { untrack } from "@mana-js/reactivity/internal/tracking";
import { DEVELOPMENT } from "@mana-js/shared/mode";
import type { Component, ComponentBindings, ComponentProps, SetupContext } from "#core";
import { propName } from "#internal/prop";
import { withSetupContext } from "#internal/setup-context";
import type {
  ComponentListener,
  ComponentUsage,
  InheritedParameters,
  RenderScope,
  SlotContent,
  SlotMap,
} from "#renderer";
import { Evaluator } from "#renderer";

// A registry keyed by normalised name, so `<TextField>` and `<text-field>` both find "TextField".
export type ComponentRegistry = ReadonlyMap<string, Component>;

export function createComponentRegistry(components: Readonly<Record<string, Component>> = {}): ComponentRegistry {
  return new Map(
    Object
      .entries(components)
      .map(([name, definition]) => [normaliseTag(name), definition] as const),
  );
}

// The components among a component's bindings (F11): a value named as a component is (`Picker`, which
// `<Picker>` and `<picker>` find) that can be one, as what `<script setup>` imports is. Its local
// components are looked up before these, and the app-wide ones after.
export function bindingComponents(bindings: ComponentBindings) {
  const components: Record<string, Component> = {};

  for(const [name, value] of Object.entries(bindings)) {
    if(/^[A-Z]/.test(name) && !isRef(value) && isComponentDefinition(value))
      components[name] = value;
  }

  return components;
}

// Local components first, then app-wide ones.
export function resolveComponent(scope: RenderScope, name: string) {
  return scope.components.get(name) ?? scope.globals.get(name) ?? null;
}

// Whether a value can be used as a component definition: any plain object, since every field of one is
// optional. For `<Component :is>`, where the value comes from a template expression.
export function isComponentDefinition(value: unknown): value is Component {
  return typeof value == "object" && value != null && !Array.isArray(value);
}

// What the component passes on, as one object (`$attrs` in the template, `attrs` in setup), kept current
// by an effect: plain attributes, bound ones, a spread's keys (props left out), and listeners as
// `onClick`-style functions that run the handler where it was written.
export function componentAttrs(groups: readonly InheritedParameters[]) {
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
export function componentEvents(definition: Component) {
  return new Set((definition.emits ?? []).map(event => normaliseDirectiveSegment(event)));
}

// The listeners on the tag (and what an outer component passes on) for the events the component declares
// (C3). Only `.once` applies to a component's events; the other modifiers are about DOM events.
export function componentListeners(definition: Component, groups: readonly InheritedParameters[]): ComponentListener[] {
  const events = componentEvents(definition);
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

      if(DEVELOPMENT && other.length)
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
export function passedOn(definition: Component, groups: readonly InheritedParameters[]): InheritedParameters[] {
  const declared = definition.props ?? {};
  const omit = new Set([...Object.keys(declared), ...componentEvents(definition)]);
  const events = componentEvents(definition);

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

        const name = propName(parameter);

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
export function componentSlots(usage: ComponentUsage | null, scope: RenderScope | null): SlotMap {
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

    if(DEVELOPMENT && slots.has(name))
      console.warn(`[mana] The "${name}" slot is given content twice; the last <Template> wins (at ${slot.start}).`);

    slots.set(name, { nodes: node.children, scope, props: slot.value?.node ?? null });
  }

  if(!loose.some(node => node.type != "comment" && (node.type != "text" || !isHTMLWhitespace(node.content))))
    return slots;

  if(slots.has("default")) {
    if(DEVELOPMENT)
      console.warn(`[mana] <${usage.startTag?.tagName}> has a <Template #default>, so the content outside it is ignored.`);

    return slots;
  }

  slots.set("default", { nodes: loose, scope, props });

  return slots;
}

// Runs setup(). TypeScript already requires an object, but a plain-JavaScript component could return
// anything, so this checks at runtime too.
export function runSetup(component: Component, props: ComponentProps, context: SetupContext): ComponentBindings {
  const bindings = withSetupContext(context, () => component.setup?.(props, context)) ?? {};

  if(typeof bindings != "object" || bindings == null)
    throw new Error("setup() must return an object of bindings.");

  return bindings;
}

// What `is` names, decided the way a tag's kind is (C1): an HTML tag's name is that element
// ("button"), any other name is a component, looked up locally and then app-wide ("TextField" or
// "text-field"), and a definition is used as it is. A name nothing is registered under is built as an
// element, with a warning; null and undefined render nothing.
export function resolveDynamicTarget(value: unknown, scope: RenderScope): Component | string | null {
  if(value == null)
    return null;

  if(typeof value == "string") {
    if(isHTMLTag(value) || isSvgTag(value, scope.svg === true))
      return value;

    const definition = resolveComponent(scope, normaliseTag(value));

    if(DEVELOPMENT && !definition)
      console.warn(`[mana] <Component is="${value}">: no component is registered as "${value}"; rendering it as an element.`);

    return definition ?? value;
  }

  if(isComponentDefinition(value))
    return value;

  if(DEVELOPMENT)
    console.warn(`[mana] <Component :is> needs a component or a name, not ${typeof value}.`);

  return null;
}

// What a ref on a component's tag holds (C17): its public instance. Everything setup() returned, or only
// what it passed to expose(), by name, with refs unwrapped as in the template; setting a ref's name sets
// the ref, and setting anything else warns. Its names are fixed once setup() has run.
export function publicInstance(bindings: Readonly<Record<string, unknown>>, tag: string) {
  const instance = {};

  for(const key of Object.keys(bindings)) {
    Object.defineProperty(instance, key, {
      enumerable: true,
      get: () => {
        const value = bindings[key];

        return isRef(value) ? value.value : value;
      },
      set: (next: unknown) => {
        const value = bindings[key];

        if(value instanceof Signal)
          value.value = next;
        else if(DEVELOPMENT)
          console.warn(`[mana] "${key}" of <${tag}> isn't a ref, so it can't be set from outside.`);
      },
    });
  }

  return instance;
}

