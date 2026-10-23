// Returns a capture group the pattern always fills when it matches.
// If it's somehow missing, that's a bug in the pattern, so it throws instead of handing back undefined.
export function regexGroup(match: RegExpMatchArray, index: number): string;
export function regexGroup(match: RegExpMatchArray, name: string): string;
export function regexGroup(match: RegExpMatchArray, indexOrName: number | string): string {
  const value = typeof indexOrName == 'number'
    ? match[indexOrName]
    : match.groups?.[indexOrName];

  if(value === undefined)
    throw new Error(`Capture group ${indexOrName} is missing from "${match[0]}".`);

  return value;
}
