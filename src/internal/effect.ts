import type { Effect } from '#reactivity';

export const RUN = Symbol('Runs an effect\'s callback');

let pinned: Effect[] = [];

export function pinEffect(effect: Effect): void {
  pinned.unshift(effect);
}

export function pinnedEffect(): Effect | null {
  return pinned[0] ?? null;
}

export function unpinEffect(effect: Effect): void {
  if (pinned[0] != effect)
    throw new Error('Cannot unpin effect. It is not actively pinned.');

  pinned.shift();
}
