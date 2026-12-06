// An element's inline style, as the entities use `element.style`: declarations by property, in the order they were set. Unlike a browser's, it checks no value: `normaliseStyle()` is given what the template wrote.
export default class ServerStyle {
  private readonly declarations = new Map<string, { value: string; priority: string }>();

  get length() {
    return this.declarations.size;
  }

  item(index: number) {
    return [...this.declarations.keys()][index] ?? "";
  }

  getPropertyValue(property: string) {
    return this.declarations.get(property)?.value ?? "";
  }

  getPropertyPriority(property: string) {
    return this.declarations.get(property)?.priority ?? "";
  }

  setProperty(property: string, value: string, priority = "") {
    this.declarations.set(property, { value, priority });
  }

  removeProperty(property: string) {
    this.declarations.delete(property);
  }

  set cssText(text: string) {
    this.declarations.clear();

    for(const declaration of text.split(";")) {
      const colon = declaration.indexOf(":");

      if(colon < 1)
        continue;

      const important = /\s*!important\s*$/i;
      const value = declaration.slice(colon + 1).trim();

      this.setProperty(declaration.slice(0, colon).trim().toLowerCase(), value.replace(important, ""), important.test(value) ? "important" : "");
    }
  }

  get cssText() {
    return [...this.declarations].map(([property, { value, priority }]) => `${property}: ${value}${priority ? " !important" : ""};`).join(" ");
  }
}
