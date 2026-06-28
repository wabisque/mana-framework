export function stringify(value: any): string {
  if (typeof value == 'string')
    return value;

  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

export function stringToCamelCase(string: string): string {
  return string.replace(/-([a-z])/, ($0, $1) => $1.toUpperCase());
}

export function stringToKebabCase(string: string): string {
  return string
    .replace(/(?:^|(?<=[^A-Za-z\d]))[A-Z]/, $0 => $0.toLowerCase())
    .replace(/([A-Za-z\d])([A-Z])/g, (_, $1: string, $2: string) => `${$1}-${$2}`.toLowerCase());
}

export function unescapeHTMLEntities(string: string): string {
  const match = string.match(/^(\s*)(.+)(\s*)$/);

  if (!match)
    return string;

  const i = document.createElement('i');

  i.innerHTML = match[2];

  return match[1] + i.textContent + match[3];
}
