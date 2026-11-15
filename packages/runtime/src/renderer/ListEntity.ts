import type { ScriptNode, ScriptPattern, TemplateTag } from "@mana-js/parser";
import { forParts } from "@mana-js/parser/internal/directive";
import { patternNames } from "@mana-js/parser/internal/script";
import { Computed, Effect, Scope } from "@mana-js/reactivity";
import { untrack } from "@mana-js/reactivity/internal/tracking";
import { DEVELOPMENT } from "@mana-js/shared/mode";
import { iterationEntries } from "#internal/evaluation";
import { longestIncreasingRun } from "#internal/list";
import type { ForRow, InheritedParameters, RenderScope, UnmountOptions } from "#renderer";
import Entity from "#renderer/Entity";
import type Environment from "#renderer/Environment";
import Evaluator from "#renderer/Evaluator";
import Renderer from "#renderer/Renderer";

// `m-for="item in list"` (R7): the tag once per item, each row with its aliases as local names. An empty
// comment is the anchor: rows go in before it, so the list keeps its place among its siblings.
export default class ListEntity extends Entity {

  private readonly anchor;
  private readonly effect;
  private rows: ForRow[];

  // The effect reads the list (all of it, so any change to a reactive array, Map or Set reaches it) and
  // brings the rows in line, untracked. Rows are matched by key: `:key`, or the index without one.
  constructor(node: TemplateTag, scope: RenderScope, inherited: readonly InheritedParameters[]) {
    super();

    const { directive, key } = forParts(node);
    const { aliases, iterable } = directive.value.node;
    const context = directive.source.trim();

    this.anchor = document.createComment("m-for");
    this.rows = [];
    this.effect = new Effect(() => {
      let entries: unknown[][] = [];

      try {
        entries = iterationEntries(Evaluator.attempt(iterable, scope.environment, context));
      } catch(error) {
        console.error(`[mana] Couldn't evaluate ${context}:`, error);
      }

      untrack(() => this.update(node, scope, inherited, aliases, key, entries, context));
    });
  }

  override get entities() {
    return this.rows.map(row => row.entity);
  }

  mount(parent: ParentNode, anchor: Node | null = null) {
    parent.insertBefore(this.anchor, anchor);

    for(const row of this.rows)
      row.entity.mount(parent, this.anchor);
  }

  // Its entities come before its anchor, which is its first node when it has none on the page.
  override first() {
    return super.first() ?? this.anchor;
  }

  override owns(node: Node) {
    return node == this.anchor;
  }

  unmount(options: UnmountOptions = {}) {
    this.effect.dispose();

    for(const row of this.rows)
      this.remove(row, options);

    this.rows = [];

    if(!options.detached)
      this.anchor.remove();
  }

  private remove(row: ForRow, options: UnmountOptions = {}) {
    row.entity.unmount(options);
    row.scope.dispose();
  }

  // Brings the rows in line with the list. A row whose key is still there, with the same alias values,
  // is kept as it is (its DOM, its state, its effects); anything else is built fresh, in a scope of its
  // own, and rows no longer there are removed. Then, if the list is on the page, the rows are put in
  // order before the anchor, moving as few as it takes.
  private update(node: TemplateTag, scope: RenderScope, inherited: readonly InheritedParameters[], aliases: readonly ScriptPattern[], key: ScriptNode | string | null, entries: readonly unknown[][], context: string) {
    // The rows there were, by key. Two rows can share a key for a moment (a swap done in two steps, which
    // warns), so each key has a queue: every old row is either taken up again or removed, never left on the
    // page.
    const previous = new Map<unknown, ForRow[]>();

    for(const row of this.rows)
      previous.set(row.key, [...previous.get(row.key) ?? [], row]);

    const rows: ForRow[] = [];
    // Keys seen so far, to warn about one used twice: only while developing.
    const seen = new Set<unknown>();

    entries.forEach((entry, index) => {
      // Only the values that have an alias count: a row without an index alias survives a reorder. An alias
      // may be a pattern (R16); one that can't take its value is reported, and the row gets no names.
      const values = entry.slice(0, aliases.length);
      let locals = new Map<string, unknown>();

      try {
        locals = Evaluator.locals(aliases, values, scope.environment);
      } catch(error) {
        console.error(`[mana] Couldn't evaluate ${context}:`, error);
      }

      const environment = scope.environment.extend(locals);
      const id = key == null
        ? index
        : typeof key == "string" ? key : Evaluator.attempt(key, environment, `:key="${key.source}"`);

      if(DEVELOPMENT) {
        if(seen.has(id))
          console.warn(`[mana] Two rows of ${node.startTag.tagName} have the key ${String(id)}; keys must be unique (at ${node.start}).`);

        seen.add(id);
      }

      const existing = previous.get(id)?.[0];

      if(existing && existing.values.length == values.length && existing.values.every((value, position) => Object.is(value, values[position]))) {
        previous.get(id)?.shift();
        rows.push(existing);

        return;
      }

      const owner = new Scope();

      rows.push({
        key: id,
        values,
        scope: owner,
        entity: owner.run(() => Renderer.row(node, { ...scope, environment: this.rowEnvironment(scope, aliases, values, environment), loop: true }, inherited)),
      });
    });

    const parent = this.anchor.parentNode;
    const order = new Map(this.rows.map((row, index) => [row, index]));
    const start = parent && !rows.length ? this.rows.map(row => row.entity.first()).find(node => node?.parentNode == parent) : null;

    // Every row going, on the page: their nodes leave together, a range from the first row's first node to
    // the anchor, and the rows are told they're off the page already (N5).
    if(start) {
      const range = document.createRange();

      range.setStartBefore(start);
      range.setEndBefore(this.anchor);
      range.deleteContents();

      for(const row of this.rows)
        this.remove(row, { detached: true });
    } else {
      for(const row of [...previous.values()].flat())
        this.remove(row);
    }

    this.rows = rows;

    // Kept rows still in the order they had among themselves stay where they are; new rows, and kept rows
    // out of that order, go in before the row after them, from the last row back (N5). So a swap moves two
    // rows, not every row.
    if(parent) {
      const kept = rows.filter(row => order.has(row));
      const run = longestIncreasingRun(kept.map(row => order.get(row) ?? 0));
      const staying = new Set(kept.filter((_, position) => run.has(position)));
      let next: Node = this.anchor;

      for(const row of rows.toReversed()) {
        if(!staying.has(row))
          row.entity.mount(parent, next);

        next = row.entity.first() ?? next;
      }
    }

    // New rows' components are mounted now, on a page that's showing (kept rows have nothing left to run).
    if(this.anchor.isConnected) {
      for(const row of rows)
        row.entity.settle();
    }
  }

  // What a new row renders with. With plain names, the values they were given. With a pattern among the
  // aliases (R16), the names are taken afresh whenever what they read changes, through a computed value
  // the row's scope owns: a kept row's `{ name }` follows `row.name`, as `row.name` itself would.
  private rowEnvironment(scope: RenderScope, aliases: readonly ScriptPattern[], values: readonly unknown[], environment: Environment) {
    if(aliases.every(alias => alias.type == "identifier"))
      return environment;

    return scope.environment.derive({
      names: new Set(aliases.flatMap(patternNames).map(name => name.name)),
      values: new Computed(() => Evaluator.locals(aliases, values, scope.environment)),
    });
  }
}
