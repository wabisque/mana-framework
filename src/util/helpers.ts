export function stringify(value: any): string {
  if (typeof value == 'string')
    return value;

  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

export function toCamelCase(string: string): string {
  return string.replace(/[-](.)/g, (_, $1) => $1.toUpperCase());
}

export function toKebabCase(string: string): string {
  return string
    .replace(/^[A-Z]/g, $0 => $0.toLowerCase())
    .replace(/[A-Z]/g, $0 => `-${$0.toLowerCase()}`);
}

export function unescapeHTMLEntities(string: string): string {
  const match = string.match(/^(\s*)(.+)(\s*)$/);

  if (!match)
    return string;

  const i = document.createElement('i');

  i.innerHTML = match[2];

  return match[1] + i.textContent + match[3];
}
