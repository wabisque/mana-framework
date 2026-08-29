import type { Effect } from '#!';

export const RUN_EFFECT = Symbol('__run__');

const effects: Effect[] = [];

export function pinnedEffect() {
  return effects.at(0) ?? null;
}

export function pinEffect(effect: Effect) {
  if (effects.includes(effect))
    throw new Error('Recursive effect encountered!');

  effects.unshift(effect);
}

export function unpinEffect(effect: Effect) {
  if (effects[0] !== effect)
    throw new Error('Unpinned effect encountered!');

  effects.shift();
}
