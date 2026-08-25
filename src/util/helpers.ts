export function stringIsCamelCase(value: string): boolean {
  return /^[a-z$][A-Za-z\d$]*$/.test(value);
}

export function stringIsKebabCase(value: string): boolean {
  return /^[a-z$][a-z\d$]*(?:-[a-z\d$]+)*$/.test(value);
}

export function stringIsPascalCase(value: string): boolean {
  return /^[A-Z$][A-Za-z\d$]*$/.test(value);
}

export function stringify(value: any): string {
  if (typeof value == 'string')
    return value;

  try {
    if (value !== undefined)
      return JSON.stringify(value);
  } catch { }

  return String(value);
}

export function stringToCamelCase(value: string): string {
  return value.replace(/[-](.)/g, (_, $1) => $1.toUpperCase());
}

export function stringToKebabCase(value: string): string {
  return value
    .replace(/^[A-Z]/g, $0 => $0.toLowerCase())
    .replace(/[A-Z]/g, $0 => `-${$0.toLowerCase()}`);
}

export function stringToPascalCase(value: string): string {
  return value.replace(/(?:^|-)(.)/g, (_, $1) => $1.toUpperCase());
}

function unescapeHTMLEntities(value: string): string {
  const match = value.match(/^(\s*)(.+)(\s*)$/);

  if (!match)
    return value;

  const i = document.createElement('i');

  i.innerHTML = match[2];

  return match[1] + i.textContent + match[3];
}
