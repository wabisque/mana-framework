// The base helpers every part of Mana uses: sets of names whose members TypeScript knows, and a check
// that a switch handles every case. They depend on nothing, so any module can take them (M2's `shared`).

// Set.has() that narrows: after a true answer, `value` is one of the set's members, so a switch over it
// checks its cases. Viewing the set as a ReadonlySet<string> isn't a cast — has() is a method, and
// TypeScript compares method parameters loosely.
export function isMember<T extends string>(set: ReadonlySet<T>, value: string): value is T {
  // A set of T is a set of strings, so it can be read as one: has() then takes any string.
  const members: ReadonlySet<string> = set;

  return members.has(value);
}

// A read-only set that keeps its members' literal types: setOf(["a", "b"]) is a ReadonlySet<"a" | "b">,
// not a ReadonlySet<string>, so isMember() can narrow to its members.
export function setOf<const T extends string>(members: readonly T[]): ReadonlySet<T> {
  return new Set(members);
}

// Marks a branch that can't be reached. Passing anything but `never` is a compile error,
// so a switch over a union fails to build when a new member isn't handled.
export function unreachable(value: never): never {
  throw new Error(`Unhandled value: ${JSON.stringify(value)}`);
}
