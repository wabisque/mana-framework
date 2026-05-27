import type { EntityToken, Token, Tokenizer, TokenizerEntityContext, TokenizerExpressionContext, TokenizerPeek } from '#!';
import { FiniteAutomaton, type FiniteAutomatonTransition } from '@ighx/util';

export default class Parser {
  private static readonly TOKENIZERS = ([
    // ENTITY PARSER
    (() => {
      const BRACE_ENDS = {
        ')': '(',
        ']': '[',
        '}': '{',
      } as const;

      const TRANSITIONS = {
        TAB: (context, char = '') => {
          if (char == '<') {
            context.tab += char;
            context.index++;

            return 'TAB_TAG_START';
          }

          context.cancelled = true;

          return 'END';
        },
        TAB_TAG_START: (context, char = '') => {
          if (/[A-Za-z]/.test(char)) {
            context.tab += char;
            context.tag += char;
            context.index++;

            return 'TAB_TAG';
          }

          context.cancelled = true;

          return 'END';
        },
        TAB_TAG: (context, char = '') => {
          context.tab += char;
          context.index++;

          if (char == '>')
            return 'BODY';

          if (char == '/')
            return 'TAB_CLOSE';

          if (/[A-Za-z\d_-]/.test(char)) {
            context.tag += char;

            return;
          }

          if (/\s/.test(char))
            return 'TAB_TAG_END';

          context.cancelled = true;

          return 'END';
        },
        TAB_TAG_END: (context, char = '') => {
          context.tab += char;
          context.index++;

          if (/\s/.test(char))
            return;

          if (char == '>')
            return 'BODY';

          if (char == '/')
            return 'TAB_CLOSE';

          if (/[^'"`=({)}]/.test(char)) {
            context.attributeName = char;

            return 'ATTRIBUTE_NAME';
          }

          if (char)
            return 'VOID_ATTRIBUTE';

          context.cancelled = true;

          return 'END';
        },
        TAB_CLOSE: (context, char = '') => {
          context.tab += char;

          if (char != '>')
            context.cancelled = true;

          return 'END';
        },
        ATTRIBUTE_NAME: (context, char = '') => {
          if (!char) {
            context.cancelled = true;

            return 'END';
          }

          context.tab += char;
          context.index++;

          if (!context.braces) {
            if (/\s/.test(char))
              return 'ATTRIBUTE_NAME_END';

            if (char == '=')
              return 'ATTRIBUTE_PRE_VALUE';

            if (char == '[') {
              context.braces += char;

              return;
            }

            if (/['"`({)}]/.test(char)) {
              context.attributeName = '';

              return 'VOID_ATTRIBUTE';
            }

            context.attributeName += char;

            return;
          }

          context.attributeName += char;

          const brace = context.braces.at(-1) ?? '';
          const general = /[([{]/.test(brace) || !brace;

          if (general) {
            if (/[([{'"`]/.test(char))
              context.braces += char;
            else if (BRACE_ENDS[char as keyof typeof BRACE_ENDS] == brace)
              context.braces = context.braces.slice(0, -1);

            return;
          }

          switch (char) {
            case '\'':
            case '"':
            case '`':
              context.braces = char == brace ? context.braces.slice(0, -1) : context.braces;

              return;
            case '\\':
              return 'ATTRIBUTE_NAME_ESCAPE';
            case '$':
              return brace == '`' ? 'ATTRIBUTE_NAME_INTERPOLATE' : null;
          }
        },
        ATTRIBUTE_NAME_ESCAPE: (context, char = '') => {
          if (!char) {
            context.cancelled = true;

            return 'END';
          }

          context.tab += char;
          context.attributeName += char;
          context.index++;

          return 'ATTRIBUTE_NAME';
        },
        ATTRIBUTE_NAME_INTERPOLATE: (context, char = '') => {
          if (!char) {
            context.cancelled = true;

            return 'END';
          }

          context.tab += char;
          context.attributeName += char;
          context.index++;
          context.braces += char == '{' ? char : '';

          return char == '\\' ? 'ATTRIBUTE_NAME_ESCAPE' : 'ATTRIBUTE_NAME';
        },
        VOID_ATTRIBUTE: (context, char = '') => {
          if (!char) {
            context.cancelled = true;

            return 'END';
          }

          context.tab += char;
          context.index++;

          if (char == '>')
            return 'BODY';

          if (char == '/')
            return 'TAB_CLOSE';

          if (/\s/.test(char))
            return 'TAB_TAG_END';
        },
        ATTRIBUTE_NAME_END: (context, char = '') => {
          if (!char) {
            context.cancelled = true;

            return 'END';
          }

          context.tab += char;
          context.index++;

          if (/\s/.test(char))
            return;

          if (char == '=')
            return 'ATTRIBUTE_PRE_VALUE';

          if (!(context.attributeName in context.attributes))
            context.attributes[context.attributeName] = '';

          context.attributeName = '';

          if (char == '>')
            return 'BODY';

          if (char == '/')
            return 'TAB_CLOSE';

          if (/[^'"`({)}]/.test(char)) {
            context.attributeName += char;

            return 'ATTRIBUTE_NAME';
          }

          return 'VOID_ATTRIBUTE';
        },
        ATTRIBUTE_PRE_VALUE: (context, char = '') => {
          if (!char) {
            context.cancelled = true;

            return 'END';
          }

          context.tab += char;
          context.index++;

          if (char == '"')
            return 'ATTRIBUTE_VALUE';

          if (/\s/.test(char))
            return;

          if (/[^'`=({)}]/.test(char)) {
            if (!(context.attributeName in context.attributes))
              context.attributes[context.attributeName] = '';

            context.attributeName = char;

            return 'ATTRIBUTE_NAME';
          }

          return 'VOID_ATTRIBUTE';
        },
        ATTRIBUTE_VALUE: (context, char = '') => {
          if (!char) {
            context.cancelled = true;

            return 'END';
          }

          context.tab += char;
          context.index++;

          if (!context.braces && char == '"') {
            if (!(context.attributeName in context.attributes))
              context.attributes[context.attributeName] = context.attributeValue;

            context.attributeName = '';
            context.attributeValue = '';

            return 'TAB_TAG_END';
          }

          context.attributeValue += char;

          const brace = context.braces.at(-1) ?? '';
          const general = /[([{]/.test(brace) || !brace;

          if (general) {
            if (/[([{'"`]/.test(char))
              context.braces += char;
            else if (BRACE_ENDS[char as keyof typeof BRACE_ENDS] == brace)
              context.braces = context.braces.slice(0, -1);

            return;
          }

          switch (char) {
            case '\'':
            case '"':
            case '`':
              context.braces = char == brace ? context.braces.slice(0, -1) : context.braces;

              return;
            case '\\':
              return 'ATTRIBUTE_VALUE_ESCAPE';
            case '$':
              return brace == '`' ? 'ATTRIBUTE_VALUE_INTERPOLATE' : null;
            default:
              return;
          }
        },
        ATTRIBUTE_VALUE_ESCAPE: (context, char = '') => {
          if (!char) {
            context.cancelled = true;

            return 'END';
          }

          context.tab += char;
          context.attributeValue += char;
          context.index++;

          return 'ATTRIBUTE_VALUE';
        },
        ATTRIBUTE_VALUE_INTERPOLATE: (context, char = '') => {
          if (!char) {
            context.cancelled = true;

            return 'END';
          }

          context.tab += char;
          context.attributeValue += char;
          context.index++;
          context.braces += char == '{' ? char : '';

          return char == '\\' ? 'ATTRIBUTE_VALUE_ESCAPE' : 'ATTRIBUTE_VALUE';
        },
        BODY: (context, char = '') => {
          if (!char)
            return 'END';

          const regexp = new RegExp(`^</${RegExp.escape(context.tag)}[^>]*>`);
          const result = context.peek(context.source, context.index, { bail: regexp });

          if (result) {
            const [tokens, offset] = result;

            context.children.push(...tokens);
            context.index = offset + 1;
          }

          const match = context.source.slice(context.index).match(regexp);

          if (match) {
            context.cap = match[0];
            context.index += match[0].length - 1;

            return 'END';
          }

          context.index++;
        },
      } satisfies { readonly [key: string]: FiniteAutomatonTransition<TokenizerEntityContext, string> };

      return (source, start, peek) => {
        const automaton = new FiniteAutomaton<TokenizerEntityContext, string>(
          {
            source,
            attributeName: '',
            attributeValue: '',
            tab: '',
            tag: '',
            cap: '',
            braces: '',
            index: start,
            children: [],
            attributes: {},
            cancelled: false,
            peek,
          },
          TRANSITIONS,
          'TAB',
          ['END'],
        );

        while (!automaton.done && automaton.context.index < source.length)
          automaton.next(source[automaton.context.index]);

        if (!automaton.context.cancelled) {
          const token: EntityToken = {
            type: 'ENTITY',
            tag: automaton.context.tag,
            attributes: [],
            directives: [],
            children: automaton.context.children,
          };

          for (const name in automaton.context.attributes) {
            const value = automaton.context.attributes[name];

            if (/^(v-bind)?:[A-Za-z][A-Za-z\d]*(-[A-Za-z\d]+)*$/.test(name)) {
              token.directives.push({
                type: 'BIND',
                name: name.replace(/^(v-bind)?:/g, ''),
                value: value.trim(),
              });
            } else if (/^(v-on:|@)[A-Za-z][A-Za-z\d]*(-[A-Za-z\d]+)*$/.test(name)) {
              token.directives.push({
                type: 'EVENT',
                name: name.replace(/^(v-on:|@)/g, ''),
                value: value.trim(),
                modifiers: [],
              });
            } else
              token.attributes.push({ name, value });
          }

          return [[token], automaton.context.index];
        }

        return null;
      };
    })(),
    // EXPRESSION PARSER
    (() => {
      const BRACE_ENDS = {
        ')': '(',
        ']': '[',
        '}': '{',
      } as const;

      const TRANSITIONS = {
        TAB: (context, char = '') => {
          if (char) {
            const tab = '{{';

            context.tab += char;
            context.index++;

            if (context.tab == tab)
              return 'BODY';

            if (tab.includes(context.tab))
              return;
          }

          context.cancelled = true;

          return 'END';
        },
        BODY: (context, char = '') => {
          if (!char) {
            context.cancelled = true;

            return 'END';
          }

          context.index++;

          if (!context.braces && char == '}') {
            if (!context.buffer.trim()) {
              context.cancelled = true;

              return 'END';
            }

            context.cap += char;

            return 'CAP';
          }

          context.buffer += char;

          const brace = context.braces.at(-1) ?? '';
          const general = /[([{]/.test(brace) || !brace;

          if (general) {
            if (/[([{'"`]/.test(char))
              context.braces += char;
            else if (BRACE_ENDS[char as keyof typeof BRACE_ENDS] == brace)
              context.braces = context.braces.slice(0, -1);

            return;
          }

          switch (char) {
            case '\'':
            case '"':
            case '`':
              context.braces = char == brace ? context.braces.slice(0, -1) : context.braces;

              return;
            case '\\':
              return 'ESCAPE';
            case '$':
              return brace == '`' ? 'INTERPOLATE' : null;
            default:
              return;
          }
        },
        ESCAPE: (context, char = '') => {
          if (!char) {
            context.cancelled = true;

            return 'END';
          }

          context.buffer += char;
          context.index++;

          return 'BODY';
        },
        INTERPOLATE: (context, char = '') => {
          if (!char) {
            context.cancelled = true;

            return 'END';
          }

          context.buffer += char;
          context.index++;
          context.braces += char == '{' ? char : '';

          return char == '\\' ? 'ESCAPE' : 'BODY';
        },
        CAP: (context, char = '') => {
          if (char) {
            context.cap += char;

            if (context.cap == '}}')
              return 'END';
          }

          context.cancelled = true;

          return 'END';
        },
      } satisfies { readonly [key: string]: FiniteAutomatonTransition<TokenizerExpressionContext, string> };

      return (source, start) => {
        const automaton = new FiniteAutomaton<TokenizerExpressionContext, string>(
          {
            buffer: '',
            tab: '',
            cap: '',
            braces: '',
            index: start,
            cancelled: false,
          },
          TRANSITIONS,
          'TAB',
          ['END'],
        );

        if (automaton.run(source.slice(start)) && !automaton.context.cancelled) {
          return [
            [{
              type: 'EXPRESSION',
              value: automaton.context.buffer.trim(),
            }],
            automaton.context.index,
          ];
        }

        return null;
      };
    })(),
    // PLAIN TOKENIZER
    (source, start, peek, bail) => {
      const tokens: Token[] = [];

      let buffer = '';
      let index = start;
      let char = source[index];

      do {
        const result = peek(source, index, { pure: true });

        if (result) {
          const [otherTokens, offset] = result;

          if (buffer)
            tokens.push({ type: 'PLAIN', value: buffer });

          tokens.push(...otherTokens);

          return [tokens, offset];
        }

        if (bail?.test(source.slice(index)))
          break;

        buffer += char;
      } while (char = source[++index]);

      if (buffer) {
        tokens.push({ type: 'PLAIN', value: buffer });

        return [tokens, index - 1];
      }

      return null;
    },
  ] satisfies Tokenizer[]);

  private generalPeek?: TokenizerPeek;
  private readonly peekCache: WeakMap<Tokenizer, TokenizerPeek>;
  private readonly source: string;
  private tokens?: Token[];

  constructor(source: string) {
    this.source = source;

    this.peekCache = new WeakMap;
  }

  parse(index: number = 0): Token[] {
    if (!this.tokens) {
      this.tokens = [];

      do {
        const result = this.peek()(this.source, index);


        if (result) {
          const [otherTokens, offset] = result;

          this.tokens.push(...otherTokens);

          index = offset;
        }
      } while (++index < this.source.length);
    }

    return this.tokens;
  }

  private peek(target: Tokenizer | null = null): TokenizerPeek {
    if (target && this.peekCache.has(target))
      return this.peekCache.get(target)!;

    if (!target && this.generalPeek)
      return this.generalPeek;

    const result = ((source, start, options = {}) => {
      let { pure = true, bail } = options;

      for (const tokenizer of (this.constructor as typeof Parser).TOKENIZERS) {
        if (pure && tokenizer == target)
          continue;

        const result = tokenizer(source, start, this.peek(tokenizer), bail);

        if (result)
          return result;
      }

      return null;
    }) satisfies TokenizerPeek;

    if (target)
      this.peekCache.set(target, result);
    else
      this.generalPeek = result;

    return result;
  }
}
