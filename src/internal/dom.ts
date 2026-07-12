
export function isValidDirective(directive: string): boolean {
  return /[A-Za-z_$][A-Za-z\d_$]*(?:-[A-Za-z\d_$]+)*/.test(directive);
}

export function isValidTag(tag: string): boolean {
  return /^[a-z][a-z\d]*(-[a-z\d]+)*|[A-Z][A-Za-z\d]*$/.test(tag);
}
