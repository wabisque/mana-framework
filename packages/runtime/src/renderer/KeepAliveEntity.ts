import type { TemplateArtefact } from "@mana-js/parser";
import { isHTMLWhitespace } from "@mana-js/parser/internal/html";
import { Effect } from "@mana-js/reactivity";
import { untrack } from "@mana-js/reactivity/internal/tracking";
import { DEVELOPMENT } from "@mana-js/shared/mode";
import { findAttributeParameter, readAttributeParameter } from "#internal/attribute";
import { keepAliveMax, keepAliveTest } from "#internal/keep-alive";
import type { InheritedParameters, RenderScope } from "#renderer";
import ArtefactEntity from "#renderer/ArtefactEntity";
import DynamicEntity from "#renderer/DynamicEntity";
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

  private readonly cache;
  private readonly effect;

  constructor(node: TemplateArtefact, scope: RenderScope, inherited: readonly InheritedParameters[] = []) {
    super();

    this.cache = new KeepAliveCache();

    const include = findAttributeParameter(node, "include");
    const exclude = findAttributeParameter(node, "exclude");
    const max = findAttributeParameter(node, "max");

    // The effect only reads the three; dropping components is untracked.
    this.effect = new Effect(() => {
      const rules = {
        include: keepAliveTest(readAttributeParameter(include, scope), "include"),
        exclude: keepAliveTest(readAttributeParameter(exclude, scope), "exclude"),
        max: keepAliveMax(readAttributeParameter(max, scope)),
      };

      untrack(() => this.cache.setRules(rules));
    });

    const children = node.children.filter(child => child.type != "comment" && (child.type != "text" || !isHTMLWhitespace(child.content)));
    const [child] = children;

    if(children.length == 1 && child?.type == "artefact" && child.startTag.name == "component") {
      this.children = [new DynamicEntity(child, scope, { cache: this.cache, inherited })];

      return;
    }

    if(DEVELOPMENT)
      console.warn(`[mana] <KeepAlive> at ${node.startTag.start} keeps the components of a single <Component :is> directly inside it; it has something else, so it keeps nothing.`);

    this.children = Renderer.exec(node.children, scope);
  }

  // Once the `<Component :is>` is out (and has dropped what it kept), the rules stop being followed.
  protected override release() {
    this.effect.dispose();
  }
}
