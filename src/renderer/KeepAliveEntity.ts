import type { Component } from "#!";
import { untrack } from "#internal/tracking";
import type {
  TemplateArtefact,
  TemplateAttribute,
  TemplateBindDirective,
} from "#parser";
import { Effect } from "#reactivity";
import type { InheritedParameters, RenderScope } from "#renderer";
import ArtefactEntity from "#renderer/ArtefactEntity";
import DynamicEntity from "#renderer/DynamicEntity";
import Evaluator from "#renderer/Evaluator";
import KeepAliveCache from "#renderer/KeepAliveCache";
import Renderer from "#renderer/Renderer";

// `<KeepAlive>`: keeps the components that the `<Component :is>` directly inside it leaves (C14), instead
// of destroying them: their DOM is put away and their state kept, and they come back as they were when `is`
// names them again. A kept component keeps running while it's away; onActivated() and onDeactivated() tell
// it (and every component inside it) when it's shown and put away.
//   <KeepAlive include="Ledger, Journal" :max="3"><Component :is="tab" /></KeepAlive>
// - `include` and `exclude` pick the components by name — a comma-separated list or an array of names — or
//   by a test, a function given the component. Without `include`, every component is kept (one with no
//   name too); one `exclude` names or accepts never is.
// - `max` is how many it keeps at most, the one showing included; past that, the least recently shown is
//   dropped (unmounted).
// All three can be bound; components the new values don't keep are dropped at once.
// It only reaches a `<Component :is>` written directly inside it, its only child, never one inside
// another component. <RouterView> keeps pages this way, through its own `keep-alive` prop. It has no
// element of its own; what its component passes on (C10) goes to the `<Component :is>`.
export default class KeepAliveEntity extends ArtefactEntity {
  // The parameter that sets `name`, written or bound.
  private static parameter(node: TemplateArtefact, name: string) {
    return node.parameters.find((parameter): parameter is TemplateAttribute | TemplateBindDirective => parameter.type == "attribute"
      ? parameter.key == name
      : !parameter.isCustom && parameter.name == "bind" && parameter.argument == name);
  }

  private static read(parameter: TemplateAttribute | TemplateBindDirective | undefined, scope: RenderScope) {
    if(!parameter)
      return undefined;

    return parameter.type == "attribute"
      ? parameter.value ?? ""
      : Evaluator.attempt(parameter.value.node, scope.environment, parameter.source.trim());
  }

  // A test for `include` or `exclude`: a function as it is, or names ("A, B", or an array of strings)
  // matched against the component's name. Nothing gives no test; anything else warns and gives none.
  private static test(value: unknown, label: string): ((component: Component) => boolean) | null {
    if(value == null)
      return null;

    if(typeof value == "function")
      return component => Boolean(value(component));

    const names = typeof value == "string"
      ? value.split(",").map(name => name.trim()).filter(Boolean)
      : Array.isArray(value) && value.every((name): name is string => typeof name == "string") ? value : null;

    if(names)
      return component => component.name != null && names.includes(component.name);

    console.warn(`[mana] <KeepAlive ${label}> takes component names ("A, B", or an array of strings) or a function.`);

    return null;
  }

  private static max(value: unknown) {
    if(value == null || value === "")
      return Infinity;

    const max = Number(value);

    if(Number.isInteger(max) && max > 0)
      return max;

    console.warn(`[mana] <KeepAlive max="${String(value)}"> takes a whole number above 0; it keeps every component instead.`);

    return Infinity;
  }

  private readonly cache;
  private readonly effect;

  constructor(node: TemplateArtefact, scope: RenderScope, inherited: readonly InheritedParameters[] = []) {
    super();

    this.cache = new KeepAliveCache();

    const include = KeepAliveEntity.parameter(node, "include");
    const exclude = KeepAliveEntity.parameter(node, "exclude");
    const max = KeepAliveEntity.parameter(node, "max");

    // The effect only reads the three; dropping components is untracked.
    this.effect = new Effect(() => {
      const rules = {
        include: KeepAliveEntity.test(KeepAliveEntity.read(include, scope), "include"),
        exclude: KeepAliveEntity.test(KeepAliveEntity.read(exclude, scope), "exclude"),
        max: KeepAliveEntity.max(KeepAliveEntity.read(max, scope)),
      };

      untrack(() => this.cache.setRules(rules));
    });

    const children = node.children.filter(child => child.type != "comment" && (child.type != "text" || child.content.trim()));
    const [child] = children;

    if(children.length == 1 && child?.type == "artefact" && child.startTag.name == "component") {
      this.children = [new DynamicEntity(child, scope, { cache: this.cache, inherited })];

      return;
    }

    console.warn(`[mana] <KeepAlive> at ${node.startTag.start} keeps the components of a single <Component :is> directly inside it; it has something else, so it keeps nothing.`);
    this.children = Renderer.exec(node.children, scope);
  }

  // Once the `<Component :is>` is out (and has dropped what it kept), the rules stop being followed.
  protected override release() {
    this.effect.dispose();
  }
}
