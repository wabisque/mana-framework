import type { Effect } from '#reactivity';

export const RUN = Symbol('Runs an effect\'s callback');

let _pinned: Effect | null;

export function pin(effect: Effect): void {
  if (_pinned)
    throw new Error('Cannot pin effect. There\'s already a pinned one.')

  _pinned = effect;
}

export function pinned(): Effect | null {
  return _pinned;
}

export function unpin(effect: Effect): void {
  if (effect != _pinned)
    throw new Error('Cannot unpin effect. It was never pinned.');

  _pinned = null;
}
