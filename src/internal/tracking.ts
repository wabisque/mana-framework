import type {
  Disposable,
  Effect,
  ReactiveObserver,
  ReactiveSource,
  Scope,
} from "#reactivity";

// How many times one flush may run effects before it's treated as an infinite loop.
const RUN_LIMIT = 10_000;

const QUEUE = new Set<Effect>();

// How many effects have been made: each one's `id` is its place in that order.
let CREATED = 0;
let DEPTH = 0;
let FLUSHING = false;
let OBSERVER: ReactiveObserver | null = null;
let SCOPE: Scope | null = null;

// Groups writes: effects they affect wait until the outermost batch ends, then each runs once.
// Every write is its own batch, so outside batch() effects run as soon as the write returns.
export function batch<TResult>(callback: () => TResult): TResult {
  DEPTH++;

  try {
    return callback();
  } finally {
    DEPTH--;

    if(DEPTH == 0)
      flush();
  }
}

// Whether anything the observer read has changed since it read it. Computed sources are brought up
// to date first, so a computed value that recalculated to the same result doesn't count.
export function changed(target: ReactiveObserver) {
  for(const [source, version] of target.sources) {
    source.refresh();

    if(source.version != version)
      return true;
  }

  return false;
}

export function currentScope() {
  return SCOPE;
}

// Records that the current observer (if any) read `source`, at the version it has now.
export function track(source: ReactiveSource) {
  if(!OBSERVER || OBSERVER.sources.has(source))
    return;

  OBSERVER.sources.set(source, source.version);
  source.observers.add(OBSERVER);
}

// Queues an effect to run when the current batch ends.
export function enqueue(effect: Effect) {
  QUEUE.add(effect);
}

export function dequeue(effect: Effect) {
  QUEUE.delete(effect);
}

// The id for an effect being made: its place in the order effects are made, which a flush runs them in.
export function nextEffectId() {
  return ++CREATED;
}

// Runs `callback` with `target` as the observer, so everything it reads is tracked for `target`.
export function observe<TResult>(target: ReactiveObserver | null, callback: () => TResult): TResult {
  const previous = OBSERVER;

  OBSERVER = target;

  try {
    return callback();
  } finally {
    OBSERVER = previous;
  }
}

// Registers something with the current scope, so disposing the scope disposes it. Returns that scope,
// so the item can leave it again when it's disposed on its own.
export function own(item: Disposable) {
  SCOPE?.adopt(item);

  return SCOPE;
}

// Runs `callback` with `target` as the current scope.
export function within<TResult>(target: Scope | null, callback: () => TResult): TResult {
  const previous = SCOPE;

  SCOPE = target;

  try {
    return callback();
  } finally {
    SCOPE = previous;
  }
}

// Reads without tracking: nothing `callback` reads becomes a dependency of the current observer.
export function untrack<TResult>(callback: () => TResult): TResult {
  return observe(null, callback);
}

// Forgets everything the observer read, before it reads again (or for good, when it's disposed).
export function unsubscribe(target: ReactiveObserver) {
  for(const source of target.sources.keys())
    source.observers.delete(target);

  target.sources.clear();
}

// The queued effect made first. Effects made during another's run (a list's rows, an m-if's branch)
// come after it, so the outer one runs first: a row its list is about to remove is disposed before it
// could run on the list's new items.
function earliest() {
  let first: Effect | undefined;

  for(const effect of QUEUE) {
    if(!first || effect.id < first.id)
      first = effect;
  }

  return first;
}

// Runs queued effects, earliest made first, until none are left. An effect that writes something it
// reads queues itself again and runs again in the same flush. A flush already in progress picks up new
// effects itself.
function flush() {
  if(FLUSHING)
    return;

  FLUSHING = true;

  try {
    for(let runs = 0; QUEUE.size; runs++) {
      if(runs >= RUN_LIMIT) {
        QUEUE.clear();

        throw new Error(`Effects kept triggering each other; stopped after ${RUN_LIMIT} runs.`);
      }

      const effect = earliest();

      if(!effect)
        break;

      QUEUE.delete(effect);
      effect.update();
    }
  } finally {
    FLUSHING = false;
  }
}
