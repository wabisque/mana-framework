import { ParseToken } from "#!";

export default class Renderer {
  private readonly context: Record<string, any>;
  private done: boolean;
  private readonly target: string;
  private readonly tokens: ParseToken[];

  constructor(target: string, tokens: ParseToken[], data: Record<string, any> = {}) {
    this.target = target;
    this.tokens = tokens;
    this.context = data;

    this.done = false;
  }

  mount() {
    if (!this.done) {
      const element = document.querySelector(this.target);

      if (!(element instanceof HTMLElement))
        throw new Error(`Target selector "${this.target}" did not match any elements.`);

      for (const token of this.tokens)
        this.append(token, element);

      this.done = true;
    }
  }

  private append(token: ParseToken, parent: HTMLElement) {
    switch (token.type) {
      case 'ELEMENT':
        break;
      case 'EXPRESSION':
        break;
      case 'TEXT':
        parent.appendChild(document.createTextNode(token.value));
        break;
    }
  }
}
