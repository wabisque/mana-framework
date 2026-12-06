import ServerNode from "#server/ServerNode";
import ServerText from "#server/ServerText";
import ServerStyle from "#server/ServerStyle";
import { BOOLEAN_ATTRIBUTES } from "#internal/attribute";
import { VOID_HTML_TAGS } from "@mana-js/parser/internal/element";
import { isMember } from "@mana-js/shared";

// An element of the tree renderToString() renders into: attributes, classes and an inline style, and the form controls' state (`value`, `checked`, `selected`) as the attributes the browser would write for them. It has
// no events: it listens to nothing, as nothing happens to it.
export default class ServerElement extends ServerNode {
  readonly tagName: string;
  readonly attributes = new Map<string, string>();
  readonly style = new ServerStyle();
  readonly classList: { add(...names: string[]): void; remove(...names: string[]): void; readonly length: number };

  constructor(tagName: string) {
    super();

    this.tagName = tagName;

    const names = () => (this.attributes.get("class") ?? "").split(/\s+/).filter(Boolean);
    const write = (list: string[]) => list.length ? this.attributes.set("class", list.join(" ")) : this.attributes.delete("class");

    this.classList = {
      add: (...added) => write([...new Set([...names(), ...added])]),
      remove: (...removed) => write(names().filter(name => !removed.includes(name))),
      get length() {
        return names().length;
      },
    };
  }

  override get textContent() {
    return this.childNodes.map(node => node.textContent).join("");
  }

  override set textContent(text: string) {
    for(const child of [...this.childNodes])
      child.remove();

    if(text)
      this.appendChild(new ServerText(text));
  }

  override isElement() {
    return true;
  }

  getAttribute(name: string) {
    return this.attributes.get(name) ?? null;
  }

  hasAttribute(name: string) {
    return this.attributes.has(name);
  }

  setAttribute(name: string, value: string) {
    this.attributes.set(name, String(value));
  }

  removeAttribute(name: string) {
    this.attributes.delete(name);
  }

  addEventListener() {}

  removeEventListener() {}

  get options(): ServerElement[] {
    return this.childNodes.flatMap(node => node instanceof ServerElement ? node.tagName == "option" ? [node] : node.options : []);
  }

  get selectedIndex() {
    return this.options.findIndex(option => option.selected);
  }

  set selectedIndex(index: number) {
    this.options.forEach((option, position) => void (option.selected = position == index));
  }

  // `type`, as an input's: what it says, text unless it does; a select's and a textarea's are their own.
  get type() {
    return this.tagName == "select" ? "select-one" : this.tagName == "textarea" ? "textarea" : this.attributes.get("type")?.toLowerCase() ?? "text";
  }

  get open() {
    return this.attributes.has("open");
  }

  // `value`: an input's attribute; a textarea's text; an option's own, or its text; a select's, its selected option's.
  get value(): string {
    if(this.tagName == "textarea")
      return this.textContent;

    if(this.tagName == "select")
      return (this.options.find(option => option.selected) ?? this.options[0])?.value ?? "";

    if(this.tagName == "option")
      return this.attributes.get("value") ?? this.textContent;

    return this.attributes.get("value") ?? "";
  }

  set value(value: string) {
    if(this.tagName == "textarea")
      this.textContent = value;
    else if(this.tagName == "select")
      this.options.forEach(option => void (option.selected = option.value == value));
    else
      this.attributes.set("value", value);
  }

  get checked() {
    return this.attributes.has("checked");
  }

  set checked(on: boolean) {
    this.flag("checked", on);
  }

  get selected() {
    return this.attributes.has("selected");
  }

  set selected(on: boolean) {
    this.flag("selected", on);
  }

  get indeterminate() {
    return false;
  }

  set indeterminate(_on: boolean) {}

  get muted() {
    return this.attributes.has("muted");
  }

  set muted(on: boolean) {
    this.flag("muted", on);
  }

  private flag(name: string, on: boolean) {
    if(on)
      this.attributes.set(name, "");
    else
      this.attributes.delete(name);
  }

  // `<a href="…">…</a>`: the attributes in the order they were set (with the inline style, written last, from what's been set on it), the children, and no end tag for a void element. A textarea's text begins
  // with a newline when it does, since the browser drops the first.
  toHTML() {
    const attributes = new Map(this.attributes);

    if(this.style.length)
      attributes.set("style", this.style.cssText);

    const written = [...attributes].map(([name, value]) => value === "" && isMember(BOOLEAN_ATTRIBUTES, name) ? ` ${name}` : ` ${name}="${value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;")}"`).join("");

    if(isMember(VOID_HTML_TAGS, this.tagName))
      return `<${this.tagName}${written}>`;

    // The browser drops a textarea's first line break, so one that's there is written twice (a regular expression, as the production builds are checked to be minified by their line count, which a literal line break would add to).
    const inner = this.childNodes.map(node => node.toHTML()).join("");
    const body = this.tagName == "textarea" ? inner.replace(/^(\n)/, "$1$1") : inner;

    return `<${this.tagName}${written}>${body}</${this.tagName}>`;
  }
}
