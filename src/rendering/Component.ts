import { Lexer, Parser } from '#compilation';
import { Signal } from '#reactivity';
import Fragment from './Fragment.ts';
import Renderer from './Renderer.ts';
import type { ComponentDefinition, Entity } from './types.ts';

export default class Component implements Entity {
  private static readonly CONTEXT_PROXY_HANDLER = {
    has: (target, key) => Object.hasOwn(target, key),
    get: (target, key) => {
      if (typeof key == 'string')
        return target[key] instanceof Signal ? target[key].value : target[key];
    },
    set: (target, key, value) => {
      if (typeof key == 'string') {
        if (target[key] instanceof Signal)
          target[key].value = value;
        else if (typeof target[key] != 'function')
          target[key] = value;
      }

      return true;
    },
  } satisfies ProxyHandler<Record<string, unknown>>;

  private readonly definition: ComponentDefinition;
  private root: Entity | null;

  constructor(definition: ComponentDefinition) {
    this.definition = definition;

    this.root = null;
  }

  mount(parent: ParentNode): void {
    this.create();
    this.root!.mount(parent);
  }

  unmount(): void {
    this.root?.unmount();
    this.root = null;
  }

  private create(): void {
    if (!this.root) {
      const context = new Proxy(this.definition.setup(), Component.CONTEXT_PROXY_HANDLER);
      const tokens = new Lexer(this.definition.template ?? '').tokenize();
      const nodes = new Parser(tokens).parse();
      const children = new Renderer(nodes, context).render();

      this.root = new Fragment(children);
    }
  }
}
