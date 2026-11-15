import { setOf } from "#internal/shared";

// How m-model talks to a form control (R8): the event that says the user changed it, how the model's
// value is shown, and how the new value is read back. `read` gets the model's current value, because a
// checkbox bound to an array adds or removes its own value rather than replacing the array. A <dialog>
// counts as a control too (C15): whether it's open.
export interface FormControl {
  event: "change" | "close" | "input";
  // Whether m-model's text modifiers (`.trim`, `.number`, `.lazy`) apply.
  textual: boolean;
  read(current: unknown): unknown;
  write(value: unknown): void;
}

// The values m-model compares and writes for checkboxes, radios and options: what `:value`, `:true-value`
// and `:false-value` were bound to, kept as they are rather than as text.
const CONTROL_VALUES = new WeakMap<Element, Map<string, unknown>>();

export const CONTROL_VALUE_NAMES = setOf([
  "false-value",
  "true-value",
  "value",
]);

// A checkbox is a boolean (or its `:true-value` and `:false-value`), or, bound to an array or a Set,
// membership of its own value in it.
function checkboxControl(element: HTMLInputElement): FormControl {
  return {
    event: "change",
    textual: false,
    read(current) {
      const { checked } = element;
      const value = controlValue(element, "value", element.value);

      if(Array.isArray(current)) {
        return checked
          ? (current.some(item => looseEqual(item, value))
            ? current : [...current, value])
          : current.filter(item => !looseEqual(item, value));
      }

      if(current instanceof Set) {
        const next = new Set<unknown>([...current].filter(item => !looseEqual(item, value)));

        if(checked)
          next.add(value);

        return next;
      }

      return checked
        ? controlValue(element, "true-value", true)
        : controlValue(element, "false-value", false);
    },
    write(value) {
      const own = controlValue(element, "value", element.value);

      if(Array.isArray(value) || value instanceof Set)
        element.checked = [...value].some(item => looseEqual(item, own));
      else {
        element.checked = CONTROL_VALUES.get(element)?.has("true-value")
          ? looseEqual(value, controlValue(element, "true-value", true))
          : Boolean(value);
      }
    },
  };
}

// The dialogs whose `closedby` m-model fills in, in a browser that doesn't support it, and whether each
// should be open: a dialog that isn't in the page yet opens once it is.
const DIALOGS_FILLED = new WeakSet<HTMLDialogElement>();
const DIALOGS_WANTED = new WeakMap<HTMLDialogElement, boolean>();

// A <dialog> (C15) is open or not. True opens it as a modal (showModal()): above everything else, the page
// behind it inert, focus moved into it, and given back when it closes. False closes it. When the browser
// closes it — Escape, a `<form method="dialog">` — the model becomes false. How it may be dismissed is the
// standard `closedby` attribute: "any" (Escape or a click on the backdrop), "closerequest" (Escape, a
// modal's default) or "none" (neither: it must be answered); see fillClosedBy().
function dialogControl(element: HTMLDialogElement): FormControl {
  fillClosedBy(element);

  return {
    event: "close",
    textual: false,
    read: () => element.open,
    write(value) {
      const open = Boolean(value);

      DIALOGS_WANTED.set(element, open);

      if(open == element.open)
        return;

      if(!open)
        return element.close();

      if(element.isConnected)
        return element.showModal();

      // Not in the page yet (the model was shown while its template was being built): once it is, which
      // is before the next microtask for a template mounted as soon as it's built.
      queueMicrotask(() => {
        if(DIALOGS_WANTED.get(element) && element.isConnected && !element.open)
          element.showModal();
      });
    },
  };
}

// `closedby` where the browser doesn't support it (Safari, so far): "none" stops Escape closing the dialog
// (its cancel event is prevented), and "any" closes it on a click on the backdrop (a click on the dialog
// itself that lands outside its box). Read on each event, so a bound `:closedby` can change. Where the
// browser supports it, it does all this itself, and nothing is added.
function fillClosedBy(element: HTMLDialogElement) {
  if("closedBy" in HTMLDialogElement.prototype || DIALOGS_FILLED.has(element))
    return;

  DIALOGS_FILLED.add(element);

  const closedBy = () => element.getAttribute("closedby")?.trim().toLowerCase();

  element.addEventListener("cancel", event => {
    if(closedBy() == "none")
      event.preventDefault();
  });

  element.addEventListener("click", event => {
    if(closedBy() != "any" || event.target != element)
      return;

    const box = element.getBoundingClientRect();

    if(event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom)
      element.close();
  });
}

// What a control's `:value`, `:true-value` or `:false-value` was bound to, or the fallback.
function controlValue(element: Element, name: string, fallback: unknown) {
  const values = CONTROL_VALUES.get(element);

  return values?.has(name) ? values.get(name) : fallback;
}

// A radio button is checked when the model equals its value.
function radioControl(element: HTMLInputElement): FormControl {
  return {
    event: "change",
    textual: false,
    read() {
      return controlValue(element, "value", element.value);
    },
    write(value) {
      element.checked = value != null
        && looseEqual(value, controlValue(element, "value", element.value));
    },
  };
}

// A select gives the chosen option's value, or, with `multiple`, an array of them. An option's value is
// what its `:value` was bound to, so it can be a number or an object, not only text.
function selectControl(element: HTMLSelectElement): FormControl {
  const valueOf = (option: HTMLOptionElement) => controlValue(option, "value", option.value);

  return {
    event: "change",
    textual: true,
    read() {
      const [chosen] = element.selectedOptions;

      if(element.multiple)
        return Array.from(element.selectedOptions, valueOf);

      return chosen ? valueOf(chosen) : "";
    },
    write(value) {
      if(!element.multiple) {
        const match = Array.from(element.options).find(option => looseEqual(valueOf(option), value));

        if(match)
          match.selected = true;
        else
          element.selectedIndex = -1;

        return;
      }

      for(const option of element.options) {
        option.selected = (Array.isArray(value) || value instanceof Set)
          && [...value].some(item => looseEqual(item, valueOf(option)));
      }
    },
  };
}

// Text inputs and textareas. The value is only written when it differs, so typing doesn't move the caret.
function textControl(element: HTMLInputElement | HTMLTextAreaElement): FormControl {
  return {
    event: "input",
    textual: true,
    read: () => element.value,
    write(value) {
      const text = value == null ? "" : String(value);

      if(element.value != text)
        element.value = text;
    },
  };
}

export function setControlValue(element: Element, name: string, value: unknown) {
  let values = CONTROL_VALUES.get(element);

  if(!values) {
    values = new Map();

    CONTROL_VALUES.set(element, values);
  }

  values.set(name, value);
}

// Whether two values count as the same for m-model, as in Vue: identical, the same dates, arrays or plain
// objects with equal contents, or primitives with the same text (`1` and `"1"`).
export function looseEqual(a: unknown, b: unknown): boolean {
  if(Object.is(a, b))
    return true;

  const objects = [a, b].filter(value => typeof value == "object" && value != null).length;

  if(objects == 1)
    return false;

  if(objects == 0)
    return String(a) === String(b);

  if(a instanceof Date && b instanceof Date)
    return a.getTime() == b.getTime();

  if(Array.isArray(a) || Array.isArray(b)) {
    return Array.isArray(a)
      && Array.isArray(b)
      && a.length == b.length
      && a.every((item, index) => looseEqual(item, b[index]));
  }

  if(typeof a != "object" || a == null || typeof b != "object" || b == null)
    return false;

  const keys = Object.keys(a);

  return keys.length == Object.keys(b).length
    && keys.every(key => Object.hasOwn(b, key)
      && looseEqual(Reflect.get(a, key), Reflect.get(b, key)));
}

// The control for an element, worked out each time it's used: a bound `:type` can turn a text input into
// a checkbox (or a password field into a text one, as TextField's toggle does).
export function formControl(element: Element): FormControl | null {
  if(element instanceof HTMLDialogElement)
    return dialogControl(element);

  if(element instanceof HTMLSelectElement)
    return selectControl(element);

  if(element instanceof HTMLTextAreaElement)
    return textControl(element);

  if(element instanceof HTMLInputElement) {
    switch(element.type) {
      case "checkbox":
        return checkboxControl(element);
      case "radio":
        return radioControl(element);
      default:
        return textControl(element);
    }
  }

  return null;
}

// `.number`: a string that reads as a number becomes one; anything else stays as it is, as in Vue.
export function toNumber(value: string): unknown {
  const number = Number.parseFloat(value);

  return Number.isNaN(number) ? value : number;
}

export function trim(value: string): unknown {
  return value.trim();
}
