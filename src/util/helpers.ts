export function stringify(value: any) {
  if (typeof value == 'string')
    return value;

  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

export function stringToKebabCase(string: string) {
  return string
    .replace(/^[A-Z]/, $0 => $0.toLowerCase())
    .replace(/([a-z\d])([A-Z])/g, (_, $1: string, $2: string) => `${$1}-${$2.toLowerCase()}`);
}
