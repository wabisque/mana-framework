import { KEBAB_NAME_REGEX } from "@mana-js/parser/internal/directive";

// m-on's guards (`.self`, `.prevent`, `.stop`): each runs before the handler; false stops it.
export function isOwnEvent(event: Event) {
  return event.target == event.currentTarget;
}

export function preventDefault(event: Event) {
  event.preventDefault();

  return true;
}

export function stopPropagation(event: Event) {
  event.stopPropagation();

  return true;
}

// The system keys `.ctrl`, `.alt`, `.shift` and `.meta` stand for, by the event property that says
// whether each is held.
const SYSTEM_KEYS = {
  alt: "altKey",
  ctrl: "ctrlKey",
  meta: "metaKey",
  shift: "shiftKey",
} as const;

// Key modifiers (C8): the listener only runs for a key event whose key is one of these. `KeyboardEvent.key`
// is compared, so the layout's own keys count.
export function eventKey(...names: readonly string[]) {
  return (event: Event) => {
    const pressed: unknown = Reflect.get(event, "key");

    return typeof pressed == "string" && names.includes(pressed);
  };
}

// `.ctrl`, `.alt`, `.shift`, `.meta`: the system key must be held, for key and mouse events alike.
export function eventHolding(name: keyof typeof SYSTEM_KEYS) {
  return (event: Event) => Reflect.get(event, SYSTEM_KEYS[name]) === true;
}

// `.exact`: no system key may be held other than those the modifiers name (`@click.ctrl.exact`).
export function eventExactly(event: Event, modifiers: readonly string[]) {
  return Object
    .entries(SYSTEM_KEYS)
    .every(([name, property]) => modifiers.includes(name) || Reflect.get(event, property) !== true);
}

// `.left`, `.middle`, `.right`: a mouse button for mouse events (0, 1, 2), and for `.left` and `.right`
// the arrow key for key events, as in Vue.
export function eventButton(index: number, arrow: string | null) {
  return (event: Event) => {
    const pressed: unknown = Reflect.get(event, "key");

    return typeof pressed == "string"
      ? pressed == arrow
      : Reflect.get(event, "button") === index;
  };
}

// Any other modifier names a key in kebab-case: `.page-down` runs for PageDown, `.f2` for F2.
export function eventNamedKey(name: string) {
  if(!KEBAB_NAME_REGEX.test(name))
    return null;

  return {
    guard(event: Event) {
      const pressed: unknown = Reflect.get(event, "key");

      return typeof pressed == "string"
        && pressed.replace(/(?<=[a-z\d])[A-Z]/g, letter => `-${letter}`).toLowerCase() == name;
    },
  };
}
