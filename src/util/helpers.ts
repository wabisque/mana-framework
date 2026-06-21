export function stringify(value: any): string {
  if (typeof value == 'string')
    return value;

  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

export function stringToKebabCase(string: string): string {
  return string
    .replace(/(?:^|(?<=[^A-Za-z\d]))[A-Z]/, $0 => $0.toLowerCase())
    .replace(/([A-Za-z\d])([A-Z])/g, (_, $1: string, $2: string) => `${$1}-${$2}`.toLowerCase());
}
