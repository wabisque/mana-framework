import { ComponentOptions, ParseAttribute, ParseBindingAttribute, ParseElementToken, ParseEventAttribute, ParseExpressionToken, ParseStaticAttribute, ParseTextToken, ParseToken } from '#!';
import { Computed, Effect } from '#reactivity';
import { toCamelCase } from '#util';
import Component from './Component';

export default class Renderer<TContext extends Object = any> {
  private readonly context: TContext;
  private globalRegistry: Record<string, ComponentOptions>;
  private localRegistry: Record<string, ComponentOptions>;
  private nodes?: Node[];
  private readonly tokens: ParseToken[];

  constructor(tokens: ParseToken[], context: TContext, localRegistry: Record<string, ComponentOptions>, globalRegistry: Record<string, ComponentOptions>) {
    this.tokens = tokens;
    this.context = context;
    this.localRegistry = localRegistry;
    this.globalRegistry = globalRegistry;
  }

  render(): Node[] {
    if (!this.nodes) {
      const fragment = document.createDocumentFragment();

      for (const token of this.tokens)
        this.append(token, fragment);

      this.nodes = [...fragment.childNodes];
    }

    return this.nodes;
  }

  private append(token: ParseToken, parent: ParentNode): void {
    switch (token.type) {
      case 'ELEMENT':
        this.appendElement(token, parent);
        break;
      case 'EXPRESSION':
        this.appendExpression(token, parent);
        break;
      case 'TEXT':
        this.appendText(token, parent);
        break;
    }
  }

  private appendComponent(token: ParseElementToken, parent: ParentNode, options: ComponentOptions): void {
    new Component(options).mount(parent, {
      props: this.props(token.attributes),
      registry: this.globalRegistry,
    });
  }

  private appendElement(token: ParseElementToken, parent: ParentNode): void {
    const options = this.localRegistry[token.tag] ?? this.globalRegistry[token.tag];

    if (options)
      return this.appendComponent(token, parent, options);

    const element = document.createElement(token.tag);

    for (const attribute of token.attributes)
      this.attribute(attribute, element);

    for (const child of token.children)
      this.append(child, element);

    parent.appendChild(element);
  }

  private appendExpression(token: ParseExpressionToken, parent: ParentNode): void {
    const text = document.createTextNode('');

    const keys = Object.keys(this.context);
    const getter = new Function(...keys, `return ${token.value}`);

    new Effect(() => {
      const value = getter(...keys.map(key => this.context[key as keyof typeof this.context]));

      text.textContent = value === undefined ? '' : String(value);
    });

    parent.appendChild(text);
  }

  private appendText(token: ParseTextToken, parent: ParentNode): void {
    parent.appendChild(document.createTextNode(token.value));
  }

  private attribute(attribute: ParseAttribute, element: HTMLElement): void {
    switch (attribute.type) {
      case 'BINDING':
        this.attributeBinding(attribute, element);
        break;
      case 'EVENT':
        this.attributeEvent(attribute, element);
        break;
      case 'STATIC':
        this.attributeStatic(attribute, element);
        break;
    }
  }

  private attributeBinding(attribute: ParseBindingAttribute, element: HTMLElement): void {
    const keys = Object.keys(this.context);
    const getter = new Function(...keys, `return ${attribute.value}`);

    new Effect(() => {
      const value = getter(...keys.map(key => this.context[key as keyof typeof this.context]));

      if (value == null)
        element.removeAttribute(attribute.name);
      else
        element.setAttribute(attribute.name, String(value));
    });
  }

  private attributeEvent(attribute: ParseEventAttribute, element: HTMLElement): void {
    const keys = Object.keys(this.context);
    const getter = new Function(...keys, `return ${attribute.value}`);

    element.addEventListener(
      attribute.name,
      getter(...keys.map(key => this.context[key as keyof typeof this.context])),
    );
  }

  private attributeStatic(attribute: ParseStaticAttribute, element: HTMLElement): void {
    element.setAttribute(attribute.name, attribute.value);
  }

  private props(attributes: ParseAttribute[]): { readonly [key: string]: any; } {
    const props: { readonly [key: string]: any; } = {};

    for (const attribute of attributes) {
      if (attribute.type === 'STATIC') {
        Object.defineProperty(props, toCamelCase(attribute.name), {
          configurable: false,
          enumerable: true,
          value: attribute.value,
          writable: false,
        });
      } else if (attribute.type === 'BINDING') {
        const keys = Object.keys(this.context);
        const getter = new Function(...keys, `return ${attribute.value}`);
        const computed = new Computed(() => getter(...keys.map(key => this.context[key as keyof typeof this.context])));

        Object.defineProperty(props, toCamelCase(attribute.name), {
          configurable: false,
          enumerable: true,
          get: () => computed.value,
        });
      }
    }

    return props;
  }
}
