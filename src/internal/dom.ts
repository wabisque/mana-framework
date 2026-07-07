export function isValidTagName(tagName: string): boolean {
  return /^[a-z][a-z\d]*(-[a-z\d]+)*|[A-Z][A-Za-z\d]*$/.test(tagName);
}
