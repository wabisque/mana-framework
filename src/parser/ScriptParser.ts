import {
  type ScriptExtract,
  type ScriptRefinerMap,
  type ScriptToken,
  type ScriptTokenMap,
} from "#parser";
import ScriptLexer from "#parser/ScriptLexer";
import ScriptStage from "#parser/ScriptStage";

export default class ScriptParser {    
  private static readonly refiners: ScriptRefinerMap = {
    identifier(stage, token) {
      stage.operand(token);
    },
    keyword(_, token) {
      throw new Error(`"${token.name}" is a reserved word and can't be used here (at ${token.start}).`);
    },
    terminator(stage, token) {
      stage.terminate(token);
    }
  };

  private extract?: ScriptExtract;
  private readonly stage: ScriptStage;
  private readonly tokens: ScriptToken[];

  constructor(source: string, start = 0, terminator: string | null = null) {
    this.stage = new ScriptStage(source, start);
    this.tokens = new ScriptLexer(source, start, terminator)
      .execute();
  }

  private static refine<TTokenType extends keyof ScriptTokenMap>(type: TTokenType, stage: ScriptStage, token: ScriptTokenMap[TTokenType]) {
    ScriptParser.refiners[type](stage, token);
  }

  execute() {
    if(!this.extract) {
      for(const token of this.tokens)
        ScriptParser.refine(token.type, this.stage, token);

      this.extract = this.stage.end();
    }

    return this.extract;
  }
}
