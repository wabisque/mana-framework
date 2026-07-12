import type { Environment } from '#engine';
import Lexer from '#rendering/Lexer';
import Parser from '#rendering/Parser';

export default class Renderer {
  private readonly _environment: Environment;
  private readonly _target: ParentNode;
  private readonly _template: string;

  constructor(template: string, environment: Environment, target: ParentNode) {
    this._template = template;
    this._environment = environment;
    this._target = target;
  }

  execute(): void {
    const tokens = new Lexer(this._template, this._environment).execute();
    const nodes = new Parser(tokens).execute();
  }
}
