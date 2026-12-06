import type { ComponentSlots, SetupContext } from "#core";

// The context of the setup() running now, for what a `<script setup>` reaches without setup()'s second
// argument (F11): useAttrs() and useSlots(). Null outside one.
let CONTEXT: SetupContext | null = null;

// Runs `run`, a component's setup(), with `context` as the one running.
export function withSetupContext<T>(context: SetupContext, run: () => T): T {
  const outer = CONTEXT;

  CONTEXT = context;

  try {
    return run();
  } finally {
    CONTEXT = outer;
  }
}

// What the component's tag passes on (C10), as setup()'s `attrs` is, and `$attrs` in its template.
export function useAttrs(): Readonly<Record<string, unknown>> {
  return running("useAttrs").attrs;
}

// Which slots the component's tag gave content for (C9), as setup()'s `slots` is, and `$slots`.
export function useSlots(): ComponentSlots {
  return running("useSlots").slots;
}

function running(name: string) {
  if(!CONTEXT)
    throw new Error(`[mana] ${name}() only works in setup() or <script setup>.`);

  return CONTEXT;
}
