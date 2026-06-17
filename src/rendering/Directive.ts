import { Getter } from '#!';
import { type Environment } from '#core';
import { CONTEXT_PROXY_SYMBOL } from '#internal/rendering';
import { type Document } from '#rendering/entity';
import { isFunctionExpression, isValidAccessor, isValidIdentifier, isValidPropName, toKebabCase } from '#util';
import { DirectiveCallback, DirectiveOptions, DirectiveSymbol } from './types.ts';

type ExecutionMode = 'ARGUMENT' | 'MODIFIERS' | 'START';

export default class Directive {
  readonly name: string;
  readonly symbol: DirectiveSymbol | null;

  private readonly _callback: DirectiveCallback;
  private readonly _raw: boolean;
  private readonly _regexp: RegExp;

  constructor(options: DirectiveOptions) {
    options.name = toKebabCase(options.name);

    if (!isValidPropName(options.name))
      throw new TypeError(`"${options.name}" is not a valid directive name.`);

    this.name = options.name;
    this.symbol = options.symbol ?? null;
    this._callback = options.callback;
    this._raw = options.raw ?? false;

    this._regexp = new RegExp(`^m-${RegExp.escape(this.name)}(?=[:.]|$)${this.symbol ? `|${RegExp.escape(this.symbol)}` : ''}`);
  }

  execute(environment: Environment, document: Document, key: string, value: string): void {
    const source = key.replace(`m-${this.name}`, '');
    const modifiers: Record<string, true> = {};
    let argument: string | undefined = undefined;

    let mode: ExecutionMode = 'START';
    let index = 0;

    let buffer = '';

    do {
      const slice = source.slice(index++);

      switch (mode) {
        case 'START':
          if (slice.startsWith(':') || this.symbol && slice.startsWith(this.symbol)) {
            mode = 'ARGUMENT';
            index += slice.startsWith(':') ? 0 : this.symbol!.length - 1;
          } else if (slice.startsWith('.'))
            mode = 'MODIFIERS';

          break;
        case 'ARGUMENT':
        case 'MODIFIERS':
          if (slice.startsWith('.')) {
            if (!buffer) {
              if (mode == 'ARGUMENT')
                throw new SyntaxError('Missing argument.');
            } else if (mode == 'ARGUMENT')
              argument = buffer;
            else
              modifiers[buffer] = true;

            mode = 'MODIFIERS';
            buffer = '';
          } else
            buffer += slice[0];
      }
    } while (index < source.length);

    if (buffer) {
      if (mode == 'ARGUMENT')
        argument = buffer;
      else if (mode == 'MODIFIERS')
        modifiers[buffer] = true;
    }

    // if (value) {
    //   switch (this._mode) {
    //     case 'BINDING':
    //       contextValue = new Function(`with (this) return (${value});`).bind(environment.context);
    //       break;
    //     case 'EVENT':
    //       contextValue = isValidIdentifier(value) && typeof environment.context[CONTEXT_PROXY_SYMBOL][value] == 'function' ? environment.context[value]
    //         : new Function(`with (this) return ${isFunctionExpression(value) ? `(${value});`
    //           : `function($event) { ${value} };`}`).apply(environment.context);
    //       break;
    //     case 'MODEL':
    //       contextValue = isValidAccessor(value) ? {
    //         set: Function('value', `with (this) (${value} = value);`).bind(environment.context),
    //       } as DirectiveContextValue<TMode> : null;
    //       break;
    //   }
    // }

    return this._callback(document, {
      argument,
      value: value && !this._raw
        ? new Function(`with (this) return (${value});`).bind(environment.context)
        : value,
      modifiers,
    })
  }

  matches(key: string): boolean {
    return this._regexp.test(key);
  }
}
