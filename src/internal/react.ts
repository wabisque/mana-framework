import { type Effect } from '#react';

export const EFFECT_TRIGGER: symbol = Symbol('Reference to the trigger method of effects');

export const REACTIVE_PROXY_DISPOSE: symbol = Symbol('Reference to the dispose function of reactive proxies');
export const REACTIVE_PROXY_EFFECTS: symbol = Symbol('Reference to the effects record of reactive proxies');
export const REACTIVE_PROXY_TARGET: symbol = Symbol('Reference to target of reactive proxies');

let _pinnedEffect: Effect | null = null;

export function pinEffect(effect: Effect): void {
  _pinnedEffect = effect;
}

export function pinnedEffect(): Effect | null {
  return _pinnedEffect;
}

export function unpinEffect(): void {
  _pinnedEffect = null;
}
