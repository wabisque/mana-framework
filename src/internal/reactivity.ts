import { type Effect } from '#reactivity';

export const REACTIVE_EFFECTS: symbol = Symbol('Reference to the effects of a reactive object.');

export const REACTIVE_TARGET: symbol = Symbol('Reference to the target of a reactive object.');

export const TRIGGER_EFFECT: symbol = Symbol('Caller for the listener of an effect.');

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
