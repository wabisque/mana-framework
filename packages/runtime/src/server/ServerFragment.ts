import ServerNode from "#server/ServerNode";

// A fragment: its children, with no tag of its own.
export default class ServerFragment extends ServerNode {
  toHTML() {
    return this.childNodes.map(node => node.toHTML()).join("");
  }
}
