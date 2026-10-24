import type { Component, ComponentBindings, ComponentProps } from "#!";
import { createComponentRegistry } from "#internal/component";
import { normaliseDirectiveSegment } from "#internal/directive";
import { checkProp, propDefault, resolveProp } from "#internal/prop";
import { batch, untrack } from "#internal/tracking";
import type { TemplateAttribute, TemplateBindDirective, TemplateModelDirective, TemplateParameter } from "#parser";
import { Effect, Scope, Signal } from "#reactivity";
import type { ComponentUsage, InheritedParameters, RenderScope } from "#renderer";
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
      return normaliseDirectiveSegment(parameter.key);

    if(parameter.isCustom)
      return null;

    if(parameter.name == "bind")
      return parameter.argument == null ? null : normaliseDirectiveSegment(parameter.argument);

    if(parameter.name == "model")
      return normaliseDirectiveSegment(parameter.argument ?? "modelValue");

    return null;
  }

  // What the component passes on to its root (C10): every parameter that isn't a declared prop, in each
  // group, plain attributes, `:name` bindings and `@event` listeners alike (events a component emits wait
  // for C3). m-model always belongs to the component, and custom directives aren't passed on yet.
  private static passOn(definition: Component, groups: readonly InheritedParameters[]): InheritedParameters[] {
    if(definition.inheritAttrs === false)
      return [];

    const declared = definition.props ?? {};

    return groups
      .map(({ parameters, scope }) => ({
        parameters: parameters.filter(parameter => {
          if(parameter.type == "directive" && (parameter.isCustom || parameter.name == "model"))
            return false;

          if(parameter.type == "directive" && parameter.name != "bind" && parameter.name != "on")
            return false;

          const name = ComponentEntity.propName(parameter);

          return name == null || !Object.hasOwn(declared, name);
        }),
        scope,
      }))
      .filter(group => group.parameters.length);
  }

  // Runs setup(). TypeScript already requires an object, but a plain-JavaScript component could return
  // anything, so this checks at runtime too.
  private static setup(component: Component, props: ComponentProps): ComponentBindings {
    const bindings = component.setup?.(props) ?? {};

    if(typeof bindings != "object" || bindings == null)
      throw new Error("setup() must return an object of bindings.");

    return bindings;
  }

  readonly usage;

  private readonly children: Entity[];
  private readonly scope: Scope;

  // The template is the definition's, unless the usage brings one: the root passes its mount
  // target's HTML that way, so mount() never writes onto the developer's definition (R2). The root has
  // no parent, so no environment to evaluate `:prop` bindings in; it has no tag to carry them either.
  // At another component's root, `inherited` is what that component passes on (C10).
  constructor(definition: Component, scope: Pick<RenderScope, "globals"> | RenderScope, usage: ComponentUsage | null = null, inherited: readonly InheritedParameters[] = []) {
    super();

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
    const props = untrack(() => this.scope.run(() => ComponentEntity.props(definition, groups)));

    this.children = untrack(() => this.scope.run(() => Renderer.root(template ?? "", {
      components: createComponentRegistry(definition.components),
      environment: new Environment(ComponentEntity.setup(definition, props), props),
      globals: scope.globals,
    }, ComponentEntity.passOn(definition, groups), usage?.startTag?.tagName ?? "the root component")));
  }

  mount(parent: ParentNode, anchor: Node | null = null) {
    for(const child of this.children)
      child.mount(parent, anchor);
  }

  // Takes the DOM out and disposes the scope, which stops every effect the instance owns (R9), the
  // effects keeping its props live included.
  unmount() {
    for(const child of this.children)
      child.unmount();

    this.scope.dispose();
  }
}
