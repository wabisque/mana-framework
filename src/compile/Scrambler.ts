import { parse as parseScript, type Pattern } from 'acorn';

import type { ScriptExtract, ScriptTransformer } from '#compile';
import type { ComponentDefinitionStyle } from '#entity';
import { Lexer, type ParseFragmentNode, Parser, ParseScriptNode, ParseStyleNode } from '#render';

export default class Scrambler {
  private _output?: string;
  private readonly _source: string;
  private readonly _scriptTransformer: ScriptTransformer;

  constructor(source: string, scriptTransformer: ScriptTransformer) {
    this._source = source;
    this._scriptTransformer = scriptTransformer;
  }

  execute() {
    if (this._output == null) {
      const tokens = new Lexer(this._source).execute();
      const nodes = new Parser(tokens).execute();
      const scriptNode = nodes.find(node => node.type == 'SCRIPT');

      if (!scriptNode)
        throw new Error('Script not found!');

      const fragmentNode = nodes.find(node => node.type == 'FRAGMENT');
      const styleNode = nodes.find(node => node.type == 'STYLE');

      console.log('[SCRAMBLER (fragmentNode)]:', fragmentNode);

      const script = this._extractScript(scriptNode);
      const template = fragmentNode ? this._extractTemplate(fragmentNode) : null;
      const style = styleNode ? this._extractStyle(styleNode) : null;

      console.log('[SCRAMBLER (template)]:', template);
      console.log('[SCRAMBLER (style)]:', style);

      this._output = '';

      if (script.imports.length) {
        for (const line of script.imports)
          this._output += `${line}\n`;

        this._output += '\n';
      }


      this._output += 'export default {\n';
      this._output += '  setup() {\n';

      for (const line of script.statements)
        this._output += `    ${line.split(/\n|\r|\n\r/g).join('\n    ')}\n`;

      this._output += '    return {';

      if (script.outputs.length) {
        this._output += '\n';

        for (const item of script.outputs)
          this._output += `      ${item},\n`;

        this._output += '    ';
      }

      this._output += '};\n';
      this._output += '  },\n';

      if (template != null)
        this._output += `  template: ${JSON.stringify(template)},\n`;

      if (script.components.length) {
        this._output += '  components: {\n';

        for (const item of script.components)
          this._output += `    ${item},\n`;

        this._output += '  },\n';
      }

      if (style) {
        this._output += '  style: {\n';
        this._output += `    source: ${JSON.stringify(style.source)},\n`;

        if (style.isScoped)
          this._output += '    isScoped: true,\n';

        this._output += '  },\n';
      }

      this._output += '};\n';
    }

    return this._output;
  }

  private _collectDeclaredOutput(pattern: Pattern, bucket: string[]): void {
    switch (pattern.type) {
      case 'Identifier':
        bucket.push(pattern.name);
        break;
      case 'ObjectPattern':
        for (const property of pattern.properties)
          this._collectDeclaredOutput(property.type == 'RestElement' ? property.argument : property.value, bucket);

        break;
      case 'ArrayPattern':
        for (const element of pattern.elements) {
          if (element)
            this._collectDeclaredOutput(element.type == 'RestElement' ? element.argument : element, bucket);
        }

        break;
      case 'AssignmentPattern':
        this._collectDeclaredOutput(pattern.left, bucket);
        break;
    }
  }

  private _extractScript(scriptNode: ParseScriptNode): ScriptExtract {
    const extract: ScriptExtract = {
      components: [],
      imports: [],
      outputs: [],
      statements: [],
    };
    const source = this._scriptTransformer(scriptNode.content.source, { mode: 'MODULE', target: 'TYPESCRIPT' });
    const program = parseScript(source, { ecmaVersion: 'latest', sourceType: 'module' });

    for (const statement of program.body) {
      const line = source.slice(statement.start, statement.end);

      switch (statement.type) {
        case 'ClassDeclaration':
        case 'FunctionDeclaration':
          extract.statements.push(line);

          if (statement.id)
            extract.outputs.push(statement.id.name);

          break;
        case 'ImportDeclaration':
          extract.imports.push(line);

          if ((statement.source.value as string)?.endsWith('.mana')) {
            const specifier = statement.specifiers.find((specifier: any) => specifier.type == 'ImportDefaultSpecifier');

            if (specifier) {
              extract.outputs.push(specifier.local.name);
              extract.components.push(specifier.local.name);
            }
          }

          break;
        case 'VariableDeclaration':
          extract.statements.push(line);

          for (const declaration of statement.declarations)
            this._collectDeclaredOutput(declaration.id, extract.outputs);

          break;
        default:
          extract.statements.push(line);
      }
    }

    return extract;
  }

  private _extractStyle(styleNode: ParseStyleNode): ComponentDefinitionStyle {
    return {
      source: styleNode.content.source,
      isScoped: styleNode.parameters.some(parameter => parameter.type == 'PLAIN' && parameter.name == 'scoped'),
    };
  }

  private _extractTemplate(fragmentNode: ParseFragmentNode): string {
    let result = '';

    for (const childNode of fragmentNode.children) {
      for (const token of childNode.source) {
        switch (token.type) {
          case 'EXPRESSION':
            result += this._source.slice(token.start, token.code.start)
              + this._scriptTransformer(token.code.source, { mode: 'EXPRESSION', target: 'TYPESCRIPT' })
              + this._source.slice(token.code.end, token.end);
            break;
          case 'PARAMETER_CUSTOM_DIRECTIVE':
          case 'PARAMETER_DIRECTIVE':
            if (token.argument && typeof token.argument != 'string') {
              result += this._source.slice(token.start, token.argument.start)
                + this._scriptTransformer(token.argument.source, { mode: 'EXPRESSION', target: 'TYPESCRIPT' })
                + this._source.slice(token.argument.end, token.end);
            } else
              result += token.source;

            break;
          case 'PARAMETER_VALUE':
            if (typeof token.value != 'string') {
              result += this._source.slice(token.start, token.value.start)
                + this._scriptTransformer(token.value.source, { mode: 'EXPRESSION', target: 'TYPESCRIPT' })
                + this._source.slice(token.value.end, token.end);
            } else
              result += token.source;

            break;
          default:
            result += token.source;
        }
      }
    }

    return result;
  }
}
