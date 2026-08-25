import { Lexer, Parser } from '#render';

export default class Scrambler {
  private _output?: string;
  private readonly _source: string;

  constructor(source: string) {
    this._source = source;
  }

  execute() {
    if (this._output == null) {
      const tokens = new Lexer(this._source).execute();
      const nodes = new Parser(tokens).execute();
      const script = nodes.find(node => node.type == 'SCRIPT');

      if (!script)
        throw new Error('Script not found!');

      const template = nodes.find(node => node.type == 'FRAGMENT');
      const style = nodes.find(node => node.type == 'STYLE');

      console.log('[BUNDLED_META]:', { script, template, style });
    }

    return this._output;
  }
}
