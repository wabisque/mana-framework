import type { ScriptNode } from "@mana-js/parser";
import type { DirectiveModifierName, MergedAttribute } from "@mana-js/parser/internal/directive";
import { mergeClass, mergeStyle } from "#internal/attribute";
import type { FormControl } from "#internal/control";
import { formControl, toNumber, trim } from "#internal/control";
import {
  eventButton,
  eventExactly,
  eventHolding,
  eventKey,
  eventNamedKey,
  isOwnEvent,
  preventDefault,
  stopPropagation,
} from "#internal/event";

// What a modifier does. m-on's are listener options (`.once`) or guards that run before the handler
// (`.prevent`). A modifier with neither only has to be allowed.
export interface DirectiveModifier {
  // Passed to addEventListener as the option of that name.
  option?: "capture" | "once" | "passive";
  // Runs before the handler, in the order the modifiers are written; false stops the handler. It's given
  // the modifiers written, for `.exact`.
  guard?: (event: Event, modifiers: readonly string[]) => boolean;
  // The event a text control listens to instead of `input` (m-model's `.lazy`).
  event?: string;
  // Turns the text a control gives into the model's value, in the order written (m-model's `.trim`).
  transform?: (value: string) => unknown;
}

// A value whose node type is in `calls` names the handler (`@submit="submit"`, `@click="() => open()"`):
// it's called with the event. Anything else runs as a statement (`@click="open = !open"`), with the
// event in scope under the name `event` gives (`$event`).
export interface DirectiveHandler {
  calls: readonly ScriptNode["type"][];
  event: string;
}

// Puts an attribute every source adds to (`class`, `style`) on one element. It's made once per element;
// the function it returns is given every source's value, in order, whenever one of them changes, and
// changes only what differs from its last call, so what anything else put on the element stays.
export type AttributeMerger = (element: Element & ElementCSSInlineStyle) => (values: readonly unknown[]) => void;

// What the table below must hold: each directive's modifiers and merged attributes are exactly the names
// DIRECTIVE_DEFINITIONS lists, so the two tables can't drift apart.
interface DirectiveBehaviours {
  bind: {
    merges: Readonly<Record<MergedAttribute, AttributeMerger>>;
  };
  model: {
    modifiers: Readonly<Record<DirectiveModifierName<"model">, DirectiveModifier>>;
    // How an element's value is read and written, and which event says it changed (R8, C15).
    control: (element: Element) => FormControl | null;
  };
  on: {
    modifiers: Readonly<Record<DirectiveModifierName<"on">, DirectiveModifier>>;
    // What a kebab-case modifier the table doesn't list does: guards for the key it names (C8).
    anyModifier: (name: string) => DirectiveModifier | null;
    handler: DirectiveHandler;
  };
}

// What the built-in directives do when they run: the renderer's half of each directive, beside the
// parser's half, how it's written, in DIRECTIVE_DEFINITIONS (M1). Only those that do something of their
// own are here.
export const DIRECTIVE_BEHAVIOURS = {
  bind: {
    merges: {
      class: mergeClass,
      style: mergeStyle,
    },
  },
  model: {
    modifiers: {
      lazy: { event: "change" },
      number: { transform: toNumber },
      trim: { transform: trim },
    },
    control: formControl,
  },
  on: {
    modifiers: {
      capture: { option: "capture" },
      once: { option: "once" },
      passive: { option: "passive" },
      prevent: { guard: preventDefault },
      self: { guard: isOwnEvent },
      stop: { guard: stopPropagation },
      // Keys (C8).
      delete: { guard: eventKey("Delete", "Backspace") },
      down: { guard: eventKey("ArrowDown") },
      enter: { guard: eventKey("Enter") },
      esc: { guard: eventKey("Escape") },
      space: { guard: eventKey(" ") },
      tab: { guard: eventKey("Tab") },
      up: { guard: eventKey("ArrowUp") },
      // System keys, and mouse buttons (the arrow keys too, for `.left` and `.right`).
      alt: { guard: eventHolding("alt") },
      ctrl: { guard: eventHolding("ctrl") },
      meta: { guard: eventHolding("meta") },
      shift: { guard: eventHolding("shift") },
      exact: { guard: eventExactly },
      left: { guard: eventButton(0, "ArrowLeft") },
      middle: { guard: eventButton(1, null) },
      right: { guard: eventButton(2, "ArrowRight") },
    },
    anyModifier: eventNamedKey,
    handler: {
      calls: ["arrowFunction", "function", "identifier", "member"],
      event: "$event",
    },
  },
} satisfies DirectiveBehaviours;

// How m-bind combines an attribute's written and bound values, if it does. Own keys only, so an attribute
// called "constructor" doesn't find Object.prototype's.
export function attributeMerger(name: string): AttributeMerger | null {
  return ownEntry(DIRECTIVE_BEHAVIOURS.bind.merges, name);
}

// What one of m-on's modifiers does: one of its own, or a key named in kebab-case.
export function eventModifier(name: string): DirectiveModifier | null {
  return ownEntry(DIRECTIVE_BEHAVIOURS.on.modifiers, name) ?? DIRECTIVE_BEHAVIOURS.on.anyModifier(name);
}

// What one of m-model's modifiers does.
export function modelModifier(name: string): DirectiveModifier | null {
  return ownEntry(DIRECTIVE_BEHAVIOURS.model.modifiers, name);
}

// An entry of one of the tables by name, by its own keys only.
function ownEntry<TEntry>(table: Readonly<Record<string, TEntry>>, name: string): TEntry | null {
  return Object.hasOwn(table, name) ? table[name] ?? null : null;
}
