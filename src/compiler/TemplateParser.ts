import { FiniteAutomaton, type FiniteAutomatonTransition } from '@ighx/util';
import type { TemplateContext, TemplateElementToken, TemplateTokenAttribute, TemplateExpressionToken, TemplateToken } from '#!';

export default class TemplateParser {
  private static readonly BRACE_ENDS = {
    ')': '(',
    ']': '[',
    '}': '{',
  } as const;

  private static readonly TRANSITIONS = {
    TEXT: ((context, char = '') => {
      if (!char) {
        context.mode = 'TEXT';

        this.converge(context);

        return 'END';
      }

      if (char == '{') {
        this.converge(context);

        context.mode = 'EXPRESSION';
        context.body = char;

        return 'EXPRESSION_START';
      }

      context.body += char;
    }) as FiniteAutomatonTransition<TemplateContext, string>,
    EXPRESSION_START: ((context, char = '') => {
      if (!char) {
        context.mode = 'TEXT';

        this.converge(context);

        return 'END';
      }

      context.body += char;

      if (char == '{')
        return 'EXPRESSION';

      context.mode = 'TEXT';

      return 'TEXT';
    }) as FiniteAutomatonTransition<TemplateContext, string>,
    EXPRESSION: ((context, char = '') => {
      if (!char) {
        context.mode = 'TEXT';

        this.converge(context);

        return 'END';
      }

      if (!context.braces && char == '}') {
        context.body += char;

        return 'EXPRESSION_CAP';
      }

      const brace = context.braces.at(-1) ?? '';
      const general = /[([{]/.test(brace);

      context.body += char;

      if (general) {
        if (/[([{'"`]/.test(char))
          context.braces += char;
        else if (this.BRACE_ENDS[char as keyof typeof this.BRACE_ENDS] == brace)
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
          return 'EXPRESSION_ESCAPE';
        case '$':
          return brace == '`' ? 'EXPRESSION_INTERPOLATION' : null;
        default:
          return;
      }
    }) as FiniteAutomatonTransition<TemplateContext, string>,
    EXPRESSION_ESCAPE: ((context, char = '') => {
      if (!char) {
        context.mode = 'TEXT';

        this.converge(context);

        return 'END';
      }

      context.body += char;

      return 'EXPRESSION';
    }) as FiniteAutomatonTransition<TemplateContext, string>,
    EXPRESSION_INTERPOLATION: ((context, char = '') => {
      if (!char) {
        context.mode = 'TEXT';

        this.converge(context);

        return 'END';
      }

      context.body += char;
      context.braces += char == '{' ? char : '';

      return char == '\\' ? 'EXPRESSION_ESCAPE' : 'EXPRESSION';
    }) as FiniteAutomatonTransition<TemplateContext, string>,
    EXPRESSION_CAP: ((context, char = '') => {
      if (!char) {
        context.mode = 'TEXT';

        this.converge(context);

        return 'END';
      }

      context.body += char;

      if (char == '}')
        this.converge(context);

      context.mode = 'TEXT';

      return 'TEXT';
    }) as FiniteAutomatonTransition<TemplateContext, string>,
  } as const;

  private static converge(context: TemplateContext): void {
    const content = context.body.trim();

    if (content) {
      const last = context.tokens.at(-1);

      if (context.mode == 'TEXT' && last?.type == 'TEXT')
        last!.value += content;
      else {
        const token: Record<string, any> = {
          type: context.mode,
          value: context.mode == 'EXPRESSION' ? content.slice(2, -2).trim() : content,
        };

        if (context.mode == 'EXPRESSION')
          token.source = content;

        context.tokens.push(token as TemplateToken);
      }

      context.body = '';
    }
  }

  private static createContext(): TemplateContext {
    return {
      mode: 'TEXT',
      body: '',
      braces: '',
      tokens: [],
    };
  }

  private source: string;
  private tokens?: TemplateToken[];

  constructor(source: string) {
    this.source = source;
  }

  parse(): TemplateToken[] {
    if (!this.tokens) {
      this.tokens = [];

      const template = document.createElement('template');
      template.innerHTML = this.source;

      for (const node of template.content.childNodes)
        this.extract(node);
    }

    return this.tokens;
  }

  private attribute(name: string, value: string | null): TemplateTokenAttribute {
    if (/^(m-bind(:|$)|:)/.test(name)) {
      return {
        type: 'BINDING',
        source: name,
        name: name.replace(/^(m-bind(:|$)|:)/g, '') || null,
        value,
        general: name == 'm-bind',
      };
    }

    return {
      type: 'STATIC',
      name,
      value,
    };
  }

  private extract(node: Node, target: TemplateToken[] = this.tokens!): void {
    switch (node.nodeType) {
      case Node.TEXT_NODE:
        this.extractTextNode(node as Text, target);
        break;
      case Node.ELEMENT_NODE:
        this.extractElementNode(node as HTMLElement, target);
        break;
    }
  }

  private extractElementNode(element: HTMLElement, target: TemplateToken[]): void {
    const token: TemplateElementToken = {
      type: 'ELEMENT',
      tag: element.localName,
      attributes: element.getAttributeNames().map(name => this.attribute(name, element.getAttribute(name))),
      children: [],
    };

    for (const node of element.childNodes)
      this.extract(node, token.children);

    target.push(token);
  }

  private extractTextNode(text: Text, target: TemplateToken[]): void {
    const content = text.textContent;

    if (content) {
      const ctor = this.constructor as typeof TemplateParser;
      const automaton = new FiniteAutomaton(
        ctor.createContext(),
        ctor.TRANSITIONS,
        'TEXT',
        ['END'],
      );

      if (automaton.run(content))
        target.push(...automaton.context.tokens);
    }
  }
}
