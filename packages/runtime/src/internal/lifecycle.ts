import { DEVELOPMENT } from "@mana-js/shared/mode";

// A component's lifecycle hooks (R14), gathered while its setup() runs. `activated` and `deactivated` only
// run for a component inside a page <KeepAlive> keeps (C14).
export interface LifecycleHooks {
  activated: (() => void)[];
  deactivated: (() => void)[];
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
  if(!CURRENT) {
    if(DEVELOPMENT)
      console.warn("[mana] onMounted() only works in a component's setup().");

    return;
  }

  CURRENT.mounted.push(callback);
}

// Runs `callback` each time a page <KeepAlive> keeps (C14) is shown — when it's first mounted and whenever
// it comes back — for this component and every one inside it: to refresh what may have changed while it
// was away. Inner components' hooks run before outer ones'. Outside a <KeepAlive>, it never runs.
export function onActivated(callback: () => void) {
  if(!CURRENT) {
    if(DEVELOPMENT)
      console.warn("[mana] onActivated() only works in a component's setup().");

    return;
  }

  CURRENT.activated.push(callback);
}

// Runs `callback` each time a page <KeepAlive> keeps is put away (its DOM taken out, its state kept), and
// when it goes while showing: to pause what needn't run while it's hidden.
export function onDeactivated(callback: () => void) {
  if(!CURRENT) {
    if(DEVELOPMENT)
      console.warn("[mana] onDeactivated() only works in a component's setup().");

    return;
  }

  CURRENT.deactivated.push(callback);
}

// Runs `callback` when the component goes, after its DOM has been taken out and its effects stopped: to
// stop timers, close connections, or undo anything else onMounted() started.
export function onUnmounted(callback: () => void) {
  if(!CURRENT) {
    if(DEVELOPMENT)
      console.warn("[mana] onUnmounted() only works in a component's setup().");

    return;
  }

  CURRENT.unmounted.push(callback);
}
