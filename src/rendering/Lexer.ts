import type { DirectiveModifiers, Environment } from '#engine';
import { extractCode } from '#internal/code';
import {
  getAttributeConfiguration,
  getDirectiveConfiguration,
  getDirectiveNameFromSymbol,
  getDirectiveSymbols,
  getElementConfiguration,
  getEventConfiguration,
} from '#internal/render';
import type { LexExtract, LexMode, LexToken } from '#rendering';
import { stringIsCamelCase, stringToKebabCase, unescapeHTMLEntities } from '#util';

export default class Lexer {
  private readonly _environment: Environment;
  private readonly _template: string;

  private _index: number;
  private _mode: LexMode;
  private _tokens?: LexToken[];

  constructor(template: string, environment: Environment) {
    this._template = template;
    this._environment = environment;

    this._index = 0;
    this._mode = 'DEFAULT';
  }

  execute(): LexToken[] {
    if (!this._tokens) {
      this._tokens = [];

      do {
        const { tokens, index, mode = this._mode } = this._extract();

        this._tokens.push(...tokens);

        this._index = index;
        this._mode = mode;
      } while (this._index < this._template.length);

      if (this._mode != 'DEFAULT')
        throw new Error(`Unexpected end of template.`);
    }

    return this._tokens;
  }

  private _extract(): LexExtract {
    const args = [this._template, this._index, this._mode, this._environment] as const;

    for (const extractor of Lexer._EXTRACTORS) {
      const extract = extractor.call(Lexer, ...args);

      if (extract)
        return extract;
    }

    throw new Error(`Lexer error at ${this._index}: '${this._template[this._index] ?? ''}'.`);
  }


  // ----- //


  private static readonly _EXTRACTORS = [
    this._extractComment,
    this._extractTagTab,
    this._extractTag,
    this._extractTagCap,
    this._extractParameterName,
    this._extractParameterValue,
    this._extractExpression,
    this._extractText,
  ] as const;

  private static _extractComment(template: string, index: number, mode: LexMode): LexExtract | null {
    if (mode != 'DEFAULT')
      return null;

    const tokens: LexToken[] = [];
    const slice = template.slice(index);
    const match = slice.match(/^<!--[\s\S]*?(?:-->|$)/);

    if (!match)
      return null;

    if (!match[0].endsWith('-->'))
      throw new Error('Unexpected end of comment.');

    tokens.push({
      type: 'COMMENT',
      content: match[0].replace(/(^<!--)|(-->$)/g, ''),
      source: match[0],
      start: index,
      end: index + match[0].length,
    });

    return {
      tokens,
      index: tokens.at(-1)!.end,
    };
  }

  private static _extractExpression(template: string, index: number, mode: LexMode): LexExtract | null {
    if (mode != 'DEFAULT')
      return null;

    const tokens: LexToken[] = [];
    const slice = template.slice(index);
    const match = slice.match(/^\{\{\s*/);

    if (!match)
      return null;

    const code = extractCode(template, index + match[0].length, /^\s*\}\}/);

    if (code.cap == null)
      throw new Error('Unexpected end of expression.');

    if (!code.value)
      throw new Error('Invalid expression.');

    tokens.push({
      type: 'EXPRESSION',
      code,
      source: match[0] + code.source + code.cap,
      start: index,
      end: code.end + code.cap.length,
    });

    return {
      tokens,
      index: tokens.at(-1)!.end,
    };
  }

  private static _extractParameterName(template: string, index: number, mode: LexMode, environment: Environment): LexExtract | null {
    if (mode != 'PARAMETERS')
      return null;

    const tokens: LexToken[] = [];
    const slice = template.slice(index);
    const symbols = getDirectiveSymbols().join('');
    let expressive = false;
    let valued = false;
    let match = slice.match(
      new RegExp(`^\\s*(?:m-(?<name>[a-z$][a-z\\d$]*(?:-[a-z\\d$]+)*):|(?<symbol>[${symbols}]))\\[`),
    );

    if (match) {
      const name = match.groups!.name ?? getDirectiveNameFromSymbol(match.groups!.symbol);
      const code = extractCode(template, index + match[0].length, /^\s*\]/);

      if (code.cap == null)
        throw new Error('Unexpected end of parameter argument.');

      if (!code.value)
        throw new Error('Invalid parameter argument.');

      const start = index;
      const modifiers: DirectiveModifiers = {};
      const [modSource = '', mods = '', assigned] = template.slice(index = code.end + code.cap.length).match(/^(\.[^.\s=/>]*)*\s*([=]?)\s*/) ?? [];

      mods.split('.')
        .filter(Boolean)
        .forEach(mod => modifiers[unescapeHTMLEntities(mod)] = true);

      const directive = environment.directive(name);
      const config = getDirectiveConfiguration(name);

      if (!directive && !config)
        throw new Error(`Invalid directive name: '${name}'.`);

      tokens.push({
        type: directive ? 'PARAMETER_CUSTOM_DIRECTIVE' : 'PARAMETER_DIRECTIVE',
        name,
        argument: code,
        modifiers,
        assigned: !!assigned,
        definition: directive ?? config,
        source: template.slice(start, index += modSource.length),
        start,
        end: index,
      } as LexToken);

      expressive = true;
      valued = !!assigned;
    } else {
      match = slice.match(/^\s*([^\s=/>]+)\s*([=]?)\s*/);

      if (!match)
        return null;

      if (/['"`<]/.test(match[1]))
        throw new Error('Invalid parameter name.');

      const assigned = valued = !!match[2];
      const dynamicMatch = match[1].match(
        new RegExp(
          `^(?:m-(?<name>[A-Za-z_$][A-Za-z\\d_$]*(?:-[A-Za-z\\d_$]+)*)(?::(?<argument>[a-z$][a-z\\d$]*(?:-[a-z\\d$]+)*|[A-Za-z_$][A-Za-z\\d_$]*))?)|(?:(?<symbol>[${symbols
          }])(?<argument>[a-z$][a-z\\d$]*(?:-[a-z\\d$]+)*|[A-Za-z_$][A-Za-z\\d_$]*))(?<mods>(?:\\.[^.\\s=/>]*)*)`,
        ),
      );

      if (dynamicMatch) {
        const name = dynamicMatch.groups!.name ?? getDirectiveNameFromSymbol(dynamicMatch.groups!.symbol)!;

        const directive = environment.directive(name);
        const config = getDirectiveConfiguration(name);

        if (!directive && !config)
          throw new Error(`Invalid directive name: '${name}'.`);

        const type = directive ? 'PARAMETER_CUSTOM_DIRECTIVE' : 'PARAMETER_DIRECTIVE';
        const argument = dynamicMatch.groups!.argument
          ? ((type == 'PARAMETER_DIRECTIVE' && stringIsCamelCase(dynamicMatch.groups!.argument))
            ? stringToKebabCase(dynamicMatch.groups!.argument) : dynamicMatch.groups!.argument) : null;
        const modifiers = Object.fromEntries(
          (dynamicMatch.groups!.mods ?? '')
            .split('.')
            .filter(Boolean)
            .map(mod => [unescapeHTMLEntities(mod), true])
        );

        tokens.push({
          type,
          name,
          argument,
          modifiers,
          assigned,
          definition: directive ?? config,
          ...directive && (name == 'bind' || name == 'on') && argument
            ? { configuration: name == 'bind' ? getAttributeConfiguration(argument) : getEventConfiguration(argument) }
            : {},
          source: match[0],
          start: index,
          end: index + match[0].length,
        } as LexToken);

        expressive = true;
      } else {
        const name = stringIsCamelCase(match[1]) ? stringToKebabCase(match[1]) : match[1].toLowerCase();

        tokens.push({
          type: 'PARAMETER_NAME',
          name,
          assigned,
          configuration: getAttributeConfiguration(name),
          source: match[0],
          start: index,
          end: index + match[0].length,
        });
      }
    }

    return {
      tokens,
      index: tokens.at(-1)!.end,
      mode: valued ? (expressive ? 'PARAMETER_EXPRESSION' : 'PARAMETER_VALUE') : 'PARAMETERS',
    };
  }

  private static _extractParameterValue(template: string, index: number, mode: LexMode): LexExtract | null {
    if (mode != 'PARAMETER_EXPRESSION' && mode != 'PARAMETER_VALUE')
      return null;

    const tokens: LexToken[] = [];
    const start = index;
    const slice = template.slice(index);
    let match = slice.match(/^\s*(['"`])/);

    if (match) {
      index += match[0].length;

      if (mode == 'PARAMETER_EXPRESSION') {
        const code = extractCode(template, index, new RegExp(`^\\s*[${match[1]}]`));

        if (code.cap == null)
          throw new Error('Unexpected end of parameter expression.');

        if (!code.value)
          throw new Error('Invalid parameter expression.');

        tokens.push({
          type: 'PARAMETER_VALUE',
          value: code,
          source: match[0] + code.source + code.cap,
          start,
          end: code.end + code.cap.length,
        });
      } else {
        const value = template.slice(index).match(new RegExp(`^([^${match[1]}]*)[${match[1]}]`));

        if (!value)
          throw new Error('Unexpected end of parameter value.');

        if (/['"`<]/.test(value[1]))
          throw new Error('Invalid parameter value.');

        tokens.push({
          type: 'PARAMETER_VALUE',
          value: unescapeHTMLEntities(value[1]),
          source: match[0] + value[0],
          start,
          end: index + value[0].length,
        });
      }
    } else {
      const value = extractCode(template, index, /^[\s/>]/);

      if (value.cap == null)
        throw new Error('Unexpected end of parameter value.');

      if (!value.value || mode == 'PARAMETER_VALUE' && /['"`<]/.test(value.value))
        throw new Error('Invalid parameter value.');

      tokens.push({
        type: 'PARAMETER_VALUE',
        value: mode == 'PARAMETER_EXPRESSION' ? value : unescapeHTMLEntities(value.value),
        source: value.source + value.cap,
        start,
        end: value.end,
      });
    }

    return {
      tokens,
      index: tokens.at(-1)!.end,
      mode: 'PARAMETERS',
    };
  }

  private static _extractTag(template: string, index: number, mode: LexMode, environment: Environment): LexExtract | null {
    if (mode != 'CLOSING_TAG' && mode != 'OPENING_TAG')
      return null;

    const tokens: LexToken[] = [];
    const slice = template.slice(index);
    const match = slice.match(/^([a-z][a-z\d]*(?:-[a-z\d]+)*|[A-Z][A-Za-z\d]*)(\s*)/);

    if (!match)
      return null;

    const tag = stringToKebabCase(match[1]);
    const component = environment.component(tag);
    const spaced = match[2].length > 0;

    tokens.push({
      type: component ? 'COMPONENT_TAG' : 'ELEMENT_TAG',
      tag,
      ...component
        ? { definition: component }
        : { configuration: getElementConfiguration(tag) },
      source: match[0],
      start: index,
      end: index + match[0].length,
    } as LexToken);

    return {
      tokens,
      index: tokens.at(-1)!.end,
      mode: mode == 'OPENING_TAG' && spaced ? 'PARAMETERS' : `${mode}GED`,
    };
  }

  private static _extractTagCap(template: string, index: number, mode: LexMode): LexExtract | null {
    if (mode != 'CLOSING_TAGGED' && mode != 'OPENING_TAGGED' && mode != 'PARAMETERS')
      return null;

    const tokens: LexToken[] = [];
    const slice = template.slice(index);
    const match = slice.match(/^\s*(\/?>)/);

    if (!match)
      return null;

    const slashed = match[1].length > 1;

    if (mode == 'CLOSING_TAGGED' && slashed)
      throw new Error('Unexpected character \'/\'.');

    tokens.push({
      type: 'TAG_CAP',
      slashed,
      source: match[0],
      start: index,
      end: index + match[0].length,
    });

    return {
      tokens,
      index: tokens.at(-1)!.end,
      mode: 'DEFAULT',
    };
  }

  private static _extractTagTab(template: string, index: number, mode: LexMode): LexExtract | null {
    if (mode != 'DEFAULT')
      return null;

    const tokens: LexToken[] = [];
    const slice = template.slice(index);
    const match = slice.match(/^<\/?/);

    if (!match)
      return null;

    const slashed = match[0].length > 1;

    tokens.push({
      type: 'TAG_TAB',
      slashed,
      source: match[0],
      start: index,
      end: index + match[0].length,
    });

    return {
      tokens,
      index: tokens.at(-1)!.end,
      mode: slashed ? 'CLOSING_TAG' : 'OPENING_TAG',
    };
  }

  private static _extractText(template: string, index: number, mode: LexMode, environment: Environment): LexExtract | null {
    if (mode != 'DEFAULT')
      return null;

    const tokens: LexToken[] = [];
    const start = index;
    let next: LexExtract | null = null;
    let buffer = '';

    main: do {
      for (const extractor of this._EXTRACTORS) {
        if (extractor == this._extractText)
          continue;

        next = extractor.call(this, template, index, mode, environment);

        if (next)
          break main;
      }

      buffer += template[index] ?? '';
    } while (index++ < template.length);

    if (buffer) {
      tokens.push({
        type: 'TEXT',
        content: buffer,
        source: buffer,
        start,
        end: index,
      });
    }

    if (next) {
      tokens.push(...next.tokens);

      index = next.index;
      mode = next.mode ?? mode;
    }

    return {
      tokens,
      index,
      mode,
    };
  }
}
