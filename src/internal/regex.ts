export function regexGroup(match: RegExpMatchArray, index: number): string {
  const value = match[index];

  if(value === undefined)
    throw new Error(`Capture group ${index} is missing from "${match[0]}".`);

  return value;
}
