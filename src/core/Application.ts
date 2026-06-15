import {
  Component,
  ComponentRegistry,
  EntityOptions,
  ComponentDefinition,
  Directive,
  DirectiveOptions,
  DirectiveCallback
} from '#rendering';
import { toKebabCase } from '#util';
import Environment from './Environment.ts';

export default class Application {
  private readonly components: ComponentRegistry;
  private readonly definition: ComponentDefinition;
  private readonly directives: Directive[];
  private root?: Component;

  constructor(options: ComponentDefinition) {
    this.definition = options;

    this.components = {};
    this.directives = [
      new Directive({
        name: 'bind',
        symbol: ':',
        mode: 'BINDING',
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
        mode: 'EVENT',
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
      new Directive({
        name: 'model',
        mode: 'MODEL',
        callback(document, context) {
          if (!context.value)
            throw new SyntaxError('Invalid expression.');

          document.model(context.argument ?? 'model-value', context.value);
        },
      }),
    ];
  }

  component(name: string, definition: ComponentDefinition): this {
    this.components[toKebabCase(name)] = definition;

    return this;
  }

  directive(name: string, callback: DirectiveCallback<'BINDING'>): this;
  directive(name: string, options: Omit<DirectiveOptions, 'name' | 'symbol'>): this;
  directive(name: string, callbackOrOptions: DirectiveCallback<'BINDING'> | Omit<DirectiveOptions, 'name' | 'symbol'>): this {
    let options = {
      ...typeof callbackOrOptions == 'function' ? {
        callback: callbackOrOptions,
        mode: 'BINDING',
      } : callbackOrOptions,
      name,
      symbol: undefined,
    };

    this.directives.push(new Directive(options));

    return this;
  }

  mount(target: string): void {
    if (this.root)
      return;

    const targetEl = document.querySelector(target);

    if (!targetEl)
      throw new Error('Target element not found.');

    const definition = {
      ...this.definition,
      template: this.definition.template || targetEl.innerHTML,
    };
    const options = {
      attributes: {},
      environment: new Environment(
        {
          components: this.components,
          directives: this.directives,
        },
      ),
      target: targetEl,
    } satisfies EntityOptions;

    targetEl.replaceChildren();

    this.root = new Component(definition, options);
    this.root.mount();

    console.log(this.root);
  }
}
