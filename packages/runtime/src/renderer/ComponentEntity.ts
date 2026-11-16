import { normaliseDirectiveSegment } from "@mana-js/parser/internal/directive";
import { Scope } from "@mana-js/reactivity";
import { currentScope, untrack, within } from "@mana-js/reactivity/internal/tracking";
import { DEVELOPMENT } from "@mana-js/shared/mode";
import type { Component, ComponentBindings, ComponentProps } from "#core";
import {
  bindingComponents,
  componentAttrs,
  componentEvents,
  componentListeners,
  componentSlots,
  createComponentRegistry,
  passedOn,
  publicInstance,
  runSetup,
} from "#internal/component";
import { componentViews } from "#internal/debug";
import { inject } from "#internal/injection";
import type { LifecycleHooks } from "#internal/lifecycle";
import { collectHooks } from "#internal/lifecycle";
import { componentProps } from "#internal/prop";
import { collectTemplateRefs, templateRefName } from "#internal/template-ref";
import type {
  ComponentEntityOptions,
  ComponentListener,
  ComponentSnapshot,
  KeepAliveKeptTree,
  RenderScope,
} from "#renderer";
import Environment from "#renderer/Environment";
import Evaluator from "#renderer/Evaluator";
import KeepAliveCache from "#renderer/KeepAliveCache";
import Renderer from "#renderer/Renderer";
import TagEntity from "#renderer/TagEntity";
import TemplateRefs from "#renderer/TemplateRefs";

// One use of a component: the instance R1 describes. It runs the definition's setup() once and renders
// its template in a render scope of its own, so the template sees *its* bindings and components.
export default class ComponentEntity extends TagEntity {

  readonly name;
  readonly usage;

  private readonly bindings: ComponentBindings;
  private readonly hooks: LifecycleHooks;
  private readonly listeners: ComponentListener[];
  private readonly props: ComponentProps;
  private readonly ref: { name: string; refs: TemplateRefs; list: boolean; instance: object } | null;
  private readonly refs: TemplateRefs;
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

    if(DEVELOPMENT && template == null)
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
    this.props = untrack(() => this.scope.run(() => componentProps(definition, groups)));
    this.name = definition.name ?? usage?.startTag?.tagName ?? "Root";

    const tag = usage?.startTag?.tagName ?? "the root component";
    const events = componentEvents(definition);

    this.listeners = componentListeners(definition, groups);

    // emit() runs the tag's listeners for the event, in the order they were written, each in its own scope
    // with what was emitted. An event the component doesn't declare still reaches them, with a warning.
    const emit = (event: string, ...args: unknown[]) => {
      const name = normaliseDirectiveSegment(event);

      if(DEVELOPMENT && !events.has(name))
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

    // Which slots have content, for `slots` in setup() and `$slots` in the template. It's written inside the
    // tag, so it isn't at any template's root (F3).
    const slots = componentSlots(usage, "environment" in scope ? { ...scope, rootMarks: [] } : null);
    const given = Object.freeze(Object.fromEntries([...slots.keys()].map(name => [name, true])));

    // What passes on to the root, unless the component sets `inheritAttrs: false`; `$attrs` has it either way.
    const passed = passedOn(definition, groups);
    const attrs = untrack(() => this.scope.run(() => componentAttrs(passed)));

    // What `ref="name"` in its template fills (C17), and what a ref on its own tag sees: what setup()
    // passes to expose(), or everything it returns.
    const exposed: { bindings: Readonly<Record<string, unknown>> | null } = { bindings: null };
    const expose = (bindings: Readonly<Record<string, unknown>>) => void (exposed.bindings = bindings);

    this.refs = new TemplateRefs(this.name);
    this.hooks = { activated: [], deactivated: [], mounted: [], unmounted: [] };
    this.bindings = untrack(() => this.scope.run(() => collectHooks(this.hooks, () => collectTemplateRefs(this.refs, () => runSetup(definition, this.props, { attrs, emit, expose, slots: given })))));
    this.refs.adopt(this.bindings);
    this.children = untrack(() => this.scope.run(() => Renderer.root(template ?? "", {
      components: createComponentRegistry({ ...bindingComponents(this.bindings), ...definition.components }),
      environment: new Environment(this.bindings, {
        props: this.props,
        locals: new Map<string, unknown>([["$attrs", attrs], ["$emit", emit], ["$slots", given]]),
      }),
      globals: scope.globals,
      refs: this.refs,
      slots,
      // A component used inside an <svg> renders SVG (R13).
      svg: "environment" in scope && scope.svg === true,
      // Its elements carry its mark, and its root elements the marks of the template its tag is in, with
      // those that template's root carries when the tag is at it: a page under <RouterView> gets its
      // layout's (F3). Whatever its inheritAttrs, and however many roots it has.
      marks: definition.mark ? [definition.mark] : [],
      rootMarks: "environment" in scope ? [...scope.marks ?? [], ...scope.rootMarks ?? []] : [],
    }, definition.inheritAttrs === false ? [] : passed, tag)));

    // `ref="name"` on its tag gives its public instance to the component whose template the tag is in.
    const parent = "environment" in scope ? scope : null;
    const marked = usage?.parameters && parent ? templateRefName(usage.parameters, tag) : null;

    this.ref = marked != null && parent?.refs
      ? { name: marked, refs: parent.refs, list: parent.loop === true, instance: publicInstance(exposed.bindings ?? this.bindings, tag) }
      : null;
    this.ref?.refs.attach(this.ref.name, this.ref.instance, this.ref.list);
  }

  // What the console tools show (`__MANA__`). `state` and `props` are made once per instance, the first
  // time they're asked for; see views().
  inspect(): Omit<ComponentSnapshot, "children"> {
    // Only the console tools ask, and they only exist while developing (N4); in production this is all
    // that's left, so what follows, and what it uses, can be dropped.
    if(!DEVELOPMENT)
      throw new Error("[mana] The console tools only exist in development.");

    this.views ??= this.scope.run(() => componentViews(this.bindings, this.props));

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

  // Once its DOM is out, a ref that held it lets it go and the scope is disposed, which stops every effect the instance owns (R9), the
  // effects keeping its props live included. Its listeners go too, so a late emit() reaches nobody. Then
  // its onUnmounted() hooks run (inner components' have run already), outside any scope.
  protected override release() {
    this.ref?.refs.detach(this.ref.name, this.ref.instance, this.ref.list);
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
