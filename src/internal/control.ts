// How m-model talks to a form control (R8): the event that says the user changed it, how the model's
// value is shown, and how the new value is read back. `read` gets the model's current value, because a
// checkbox bound to an array adds or removes its own value rather than replacing the array.
export interface FormControl {
  event: "change" | "input";
  // Whether m-model's text modifiers (`.trim`, `.number`, `.lazy`) apply.
  textual: boolean;
  read(current: unknown): unknown;
  write(value: unknown): void;
}

// The control for an element, worked out each time it's used: a bound `:type` can turn a text input into
// a checkbox (or a password field into a text one, as TextField's toggle does).
export function formControl(element: Element): FormControl | null {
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

// A checkbox is a boolean, or, bound to an array or a Set, membership of its own value in it.
function checkboxControl(element: HTMLInputElement): FormControl {
  return {
    event: "change",
    textual: false,
    read(current) {
      const { checked, value } = element;

      if(Array.isArray(current)) {
        return checked
          ? (current.includes(value) ? current : [...current, value])
          : current.filter(item => item !== value);
      }

      if(current instanceof Set) {
        const next = new Set(current);

        if(checked)
          next.add(value);
        else
          next.delete(value);

        return next;
      }

      return checked;
    },
    write(value) {
      element.checked = Array.isArray(value)
        ? value.includes(element.value)
        : (value instanceof Set
          ? value.has(element.value) : Boolean(value));
    },
  };
}

// A radio button is checked when the model equals its value.
function radioControl(element: HTMLInputElement): FormControl {
  return {
    event: "change",
    textual: false,
    read: () => element.value,
    write(value) {
      element.checked = value != null && String(value) == element.value;
    },
  };
}

// A select gives the chosen option's value, or, with `multiple`, an array of them.
function selectControl(element: HTMLSelectElement): FormControl {
  return {
    event: "change",
    textual: true,
    read: () => element.multiple
      ? Array.from(element.selectedOptions, option => option.value)
      : element.value,
    write(value) {
      if(!element.multiple) {
        element.value = value == null ? "" : String(value);

        return;
      }

      for(const option of element.options)
        option.selected = Array.isArray(value)
          ? value.map(String).includes(option.value)
          : value instanceof Set && value.has(option.value);
    },
  };
}
