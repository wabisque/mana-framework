// A node of the tree renderToString() renders into (M14): what the renderer's entities need of a DOM node — a parent, siblings, being put in and taken out — and nothing of a browser. A text, a comment, an element and a
// fragment are each a subclass.
export default abstract class ServerNode {
  parentNode: ServerNode | null = null;
  readonly childNodes: ServerNode[] = [];

  // A page is never connected here: nothing is mounted, so nothing settles and no onMounted() runs.
  get isConnected() {
    return false;
  }

  get children(): ServerNode[] {
    return this.childNodes.filter(node => node.isElement());
  }

  get textContent(): string {
    return this.childNodes.map(node => node.textContent).join("");
  }

  set textContent(_text: string) {
    for(const child of [...this.childNodes])
      child.remove();
  }

  isElement(): boolean {
    return false;
  }

  contains(node: ServerNode | null): boolean {
    for(let current = node; current; current = current.parentNode) {
      if(current === this)
        return true;
    }

    return false;
  }

  insertBefore(node: ServerNode, anchor: ServerNode | null = null) {
    node.remove();

    const index = anchor ? this.childNodes.indexOf(anchor) : -1;

    node.parentNode = this;

    if(index == -1)
      this.childNodes.push(node);
    else
      this.childNodes.splice(index, 0, node);

    return node;
  }

  appendChild(node: ServerNode) {
    return this.insertBefore(node, null);
  }

  append(...nodes: ServerNode[]) {
    for(const node of nodes)
      this.insertBefore(node, null);
  }

  remove() {
    const list = this.parentNode?.childNodes;

    if(list) {
      const index = list.indexOf(this);

      if(index != -1)
        list.splice(index, 1);
    }

    this.parentNode = null;
  }

  // The HTML this node is: see serialise().
  abstract toHTML(): string;
}
