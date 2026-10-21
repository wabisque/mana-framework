import type {
  ScriptExtract,
  ScriptNode,
  ScriptStageMode,
  ScriptTerminator,
} from "#parser";

export default class ScriptStage {
  private extract?: ScriptExtract | null;
  private mode: ScriptStageMode;
  private readonly operands: ScriptNode[];
  private readonly source;
  private readonly start;
  private terminator: ScriptTerminator | null;

  constructor(source: string, start: number) {
    this.mode = "operand";
    this.operands = [];
    this.source = source;
    this.start = start;
    this.terminator = null;
  }

  end() {
    if(!this.extract) {
      if(this.mode == "operand")
        throw new Error(`Expected an expression at ${this.source.length}.`);

      const node = this.operands[0];

      if(!node)
        throw new Error(`Expected an expression at ${this.terminator?.start ?? this.source.length}.`);

      const end = this.terminator?.end ?? node?.end;

      this.extract = {
        node,
        terminator: this.terminator,
        source: this.source.slice(this.start, end),
        start: this.start,
        end,
      };
    }

    return this.extract;
  }

  operand(node: ScriptNode) {
    if(this.extract || this.terminator)
      throw new Error("Cannot add to an ended stage.");

    if(this.mode != "operand")
      throw new Error(`Unexpected "${node.source}" at ${node.start}.`);

    this.operands.push(node);
    
    this.mode = "operator";
  }

  terminate(token: ScriptTerminator) {
    if(this.extract || this.terminator)
      throw new Error("Cannot add to an ended stage.");

    if(this.mode == "operand")
      throw new Error(`Expected an expression at ${token.start}.`);

    this.terminator = token;
  }
}
