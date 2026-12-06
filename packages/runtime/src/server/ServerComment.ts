import ServerNode from "#server/ServerNode";

// A comment. The anchors Mana keeps for `m-if` and `m-for` are written out, as the browser has them, so a page the server rendered is the page the browser would build.
export default class ServerComment extends ServerNode {
  data: string;

  constructor(data: string) {
    super();

    this.data = data;
  }

  override get textContent() {
    return "";
  }

  override set textContent(text: string) {
    this.data = text;
  }

  toHTML() {
    return `<!--${this.data.replace(/--+>?/g, "-")}-->`;
  }
}
