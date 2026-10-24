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
