import { type Effect } from '#reactivity';

export const TRIGGER_EFFECT: symbol = Symbol('Calls the listener on an effect.');

const droppedEffects: WeakSet<Effect> = new WeakSet;
let pinnedEffect: Effect | null = null;

export function drop(effect: Effect): void {
  droppedEffects.add(effect);
}

export function dropped(effect: Effect): boolean {
  return droppedEffects.has(effect);
}

export function pin(effect: Effect): void {
  droppedEffects.delete(effect);

  pinnedEffect = effect;
}

export function pinned(): Effect | null {
  return pinnedEffect && !dropped(pinnedEffect)
    ? pinnedEffect
    : null;
}

export function unpin(): void {
  pinnedEffect = null;
}
