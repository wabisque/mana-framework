import { Lexer, Parser } from '#compilation';
import { Signal } from '#reactivity';
import { proxify } from '#util';
import Fragment from './Fragment.ts';
import type { ComponentDefinition, Entity, EntityContext, EntityProxiedContext } from './types.ts';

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
    apply: target => target,
  } satisfies ProxyHandler<EntityContext>;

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
      const context = proxify(this.definition.setup());
      const tokens = new Lexer(this.definition.template ?? '').tokenize();
      const children = new Parser(tokens).parse();

      this.root = new Fragment({ children, context });
    }
  }
}
