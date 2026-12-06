// The positions of a longest run of values that only ever increase, reading left to right (not necessarily
// next to each other): for [4, 1, 2, 9, 3], the positions of 1, 2 and 3. An m-for list leaves its rows
// at these positions where they are, since they're already in order among themselves, and moves the
// rest (N5). One pass, each value placed with a binary search among the runs found so far.
export function longestIncreasingRun(values: readonly number[]) {
  // ends[length - 1]: the position of the smallest value a run of that length has ended with so far.
  const ends: number[] = [];
  // before[position]: the position before it in the run it ends, or -1 at a run's start.
  const before: number[] = [];

  values.forEach((value, position) => {
    let low = 0;
    let high = ends.length;

    while(low < high) {
      const middle = (low + high) >> 1;

      if((values[ends[middle] ?? 0] ?? 0) < value)
        low = middle + 1;
      else
        high = middle;
    }

    before[position] = low > 0 ? ends[low - 1] ?? -1 : -1;
    ends[low] = position;
  });

  const run = new Set<number>();

  for(let position = ends.at(-1) ?? -1; position >= 0; position = before[position] ?? -1)
    run.add(position);

  return run;
}
