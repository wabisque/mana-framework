import { type Effect } from '#react';

export const EFFECT_TRIGGER = Symbol('Reference to the trigger method of effects');

export const REACTIVE_PROXY_DISPOSE = Symbol('Reference to the dispose function of reactive proxies');
export const REACTIVE_PROXY_EFFECTS = Symbol('Reference to the effects record of reactive proxies');
export const REACTIVE_PROXY_TARGET = Symbol('Reference to target of reactive proxies');

let _pinnedEffect: Effect | null = null;

export function pinEffect(effect: Effect) {
  _pinnedEffect = effect;
}

export function pinnedEffect() {
  return _pinnedEffect;
}

export function unpinEffect() {
  _pinnedEffect = null;
}
