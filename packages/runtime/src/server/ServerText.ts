import ServerNode from "#server/ServerNode";

// Text, escaped as it's written out.
export default class ServerText extends ServerNode {
  data: string;

  constructor(data: string) {
    super();

    this.data = data;
  }

  override get textContent() {
    return this.data;
  }

  override set textContent(text: string) {
    this.data = text;
  }

  toHTML() {
    return this.data.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }
}
