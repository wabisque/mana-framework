import type { Component } from "#!";
import { injectionKey } from "#internal/injection";
import type { KeepAliveRules, KeepAliveKeptTree, KeepAliveKeptView } from "#renderer";

// The components a <KeepAlive> keeps (C14), by definition, least recently shown first. The `<Component :is>`
// directly inside the <KeepAlive> puts the ones it leaves here instead of destroying them, and takes them
// back when it shows them again. The one showing is never in the cache.
export default class KeepAliveCache {
  static readonly tree = injectionKey<KeepAliveKeptTree | null>("kept tree");

  private readonly entries;
  private rules: KeepAliveRules;

  constructor() {
    this.entries = new Map<Component, KeepAliveKeptView>();
    this.rules = { include: null, exclude: null, max: Infinity };
  }

  // Drops every page kept, for good: their entities are unmounted (their onUnmounted() hooks run) and
  // their scopes disposed.
  clear() {
    for(const kept of this.entries.values())
      KeepAliveCache.destroy(kept);

    this.entries.clear();
  }

  // Puts a page away, as the most recently shown; the least recently shown beyond `max` are dropped.
  keep(component: Component, kept: KeepAliveKeptView) {
    this.entries.set(component, kept);
    this.trim();
  }

  // Whether a component is kept: `include` accepts it (or there's none) and `exclude` doesn't.
  keeps(component: Component) {
    const { include, exclude } = this.rules;

    return (include?.(component) ?? true) && !(exclude?.(component) ?? false);
  }

  // New rules: pages they no longer keep are dropped, and so are any beyond the new `max`.
  setRules(rules: KeepAliveRules) {
    this.rules = rules;

    for(const [component, kept] of [...this.entries]) {
      if(!this.keeps(component)) {
        this.entries.delete(component);
        KeepAliveCache.destroy(kept);
      }
    }

    this.trim();
  }

  // Takes a kept page out of the cache to show it again, or gives null when it isn't kept.
  take(component: Component) {
    const kept = this.entries.get(component);

    this.entries.delete(component);

    return kept ?? null;
  }

  private static destroy({ children, view }: KeepAliveKeptView) {
    for(const child of children)
      child.unmount();

    view.dispose();
  }

  // `max` counts the page showing, which isn't in the cache.
  private trim() {
    for(const [component, kept] of this.entries) {
      if(this.entries.size <= this.rules.max - 1)
        break;

      this.entries.delete(component);
      KeepAliveCache.destroy(kept);
    }
  }
}
