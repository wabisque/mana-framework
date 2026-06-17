import {
  Component,
  ComponentRegistry,
  EntityOptions,
  ComponentDefinition,
  Directive,
  DirectiveOptions,
  DirectiveCallback
} from '#rendering';
import { isValidIdentifier, toKebabCase } from '#util';
import Environment from './Environment.ts';

export default class Application {
  private readonly _components: ComponentRegistry;
  private readonly _definition: ComponentDefinition;
  private readonly _directives: Directive[];
  private _root?: Component;

  constructor(options: ComponentDefinition) {
    this._definition = options;

    this._components = {};
    this._directives = [
      new Directive({
        name: 'bind',
        symbol: ':',
        callback(document,
          context) {
          if (!context.value)
            throw new SyntaxError('Invalid expression.');

          if (context.argument)
            document.attr(context.argument, context.value);
        },
      }),
      new Directive({
        name: 'on',
        symbol: '@',
        raw: true,
        callback(document, context) {
          if (!context.value && !(context.argument && Object.keys(context.modifiers).length))
            throw new SyntaxError('Invalid expression.');

          if (context.argument) {
            document.event(context.argument, function (this: any, event: Event) {
              if (context.modifiers.stop)
                event.stopPropagation();

              if (context.modifiers.prevent)
                event.preventDefault();

              if (context.modifiers.self && event.target != event.currentTarget)
                return;

              return context.value?.call(this, event);
            });
          }
        },
      }),
      // new Directive({
      //   name: 'model',
      //   callback(document, context) {
      //     if (!context.value)
      //       throw new SyntaxError('Invalid expression.');

      //     document.model(context.argument ?? 'model-value', context.value);
      //   },
      // }),
    ];
  }

  component(name: string, definition: ComponentDefinition): this {
    this._components[toKebabCase(name)] = definition;

    return this;
  }

  directive(name: string, callback: DirectiveCallback): this;
  directive(name: string, options: Omit<DirectiveOptions, 'name' | 'symbol'>): this;
  directive(name: string, callbackOrOptions: DirectiveCallback | Omit<DirectiveOptions, 'name' | 'symbol'>): this {
    let options = {
      ...typeof callbackOrOptions == 'function' ? {
        callback: callbackOrOptions,
        mode: 'BINDING',
      } : callbackOrOptions,
      name,
      symbol: undefined,
    };

    this._directives.push(new Directive(options));

    return this;
  }

  mount(target: Element | string): void {
    if (this._root)
      return;

    if (typeof target == 'string') {
      const el = document.querySelector(target);

      if (!el)
        throw new Error('Target element not found.');

      target = el;
    }

    const definition = {
      ...this._definition,
      template: this._definition.template ?? target.innerHTML,
    };
    const options = {
      environment: new Environment(
        {
          components: this._components,
          directives: this._directives,
        },
      ),
      target,
    } satisfies EntityOptions;

    target.replaceChildren();

    this._root = new Component(definition, options);
    this._root.mount();

    console.log(this._root);
  }
}
