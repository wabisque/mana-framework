// A component's lifecycle hooks (R14), gathered while its setup() runs.
export interface LifecycleHooks {
  mounted: (() => void)[];
  unmounted: (() => void)[];
}

// The hooks of the component whose setup() is running, if any.
let CURRENT: LifecycleHooks | null = null;

// Runs `callback` (a component's setup()) with `hooks` as where onMounted() and onUnmounted() add to; null
// for code that has no lifecycle of its own (a store's setup, even when a component's setup builds it).
export function collectHooks<TResult>(hooks: LifecycleHooks | null, callback: () => TResult): TResult {
  const previous = CURRENT;

  CURRENT = hooks;

  try {
    return callback();
  } finally {
    CURRENT = previous;
  }
}

// Runs `callback` once the component's DOM is in the page: to measure it, focus something, or start
// something that needs stopping (with onUnmounted()). Inner components' hooks run before outer ones'.
export function onMounted(callback: () => void) {
  if(!CURRENT)
    return void console.warn("[mana] onMounted() only works in a component's setup().");

  CURRENT.mounted.push(callback);
}

// Runs `callback` when the component goes, after its DOM has been taken out and its effects stopped: to
// stop timers, close connections, or undo anything else onMounted() started.
export function onUnmounted(callback: () => void) {
  if(!CURRENT)
    return void console.warn("[mana] onUnmounted() only works in a component's setup().");

  CURRENT.unmounted.push(callback);
}
