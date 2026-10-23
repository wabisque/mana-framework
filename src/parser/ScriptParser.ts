import type {
  ScriptExtract,
  ScriptRefinerMap,
  ScriptToken,
} from "#parser";
import Parser from "#parser/Parser";
import ScriptLexer from "#parser/ScriptLexer";
import ScriptStage from "#parser/ScriptStage";

export default class ScriptParser extends Parser<ScriptToken, ScriptStage, ScriptExtract> {
  private static readonly refiners: ScriptRefinerMap = {
    close_brace(stage, token) {
      stage.close(token);
    },
    colon(stage, token) {
      stage.colon(token);
    },
    comma(stage, token) {
      stage.comma(token);
    },
    identifier(stage, token) {
      stage.operand(token);
    },
    keyword(_, token) {
      throw new Error(`"${token.name}" is a reserved word and can't be used here (at ${token.start}).`);
    },
    open_brace(stage, token) {
      stage.open(token);
    },
    string(stage, token) {
      stage.operand(token);
    },
    terminator(stage, token) {
      stage.terminate(token);
    },
  };

  // Parses one script value starting at `start`, stopping at `terminator` if one is given.
  static exec(source: string, start = 0, terminator: string | null = null) {
    return new ScriptParser(source, start, terminator).execute();
  }

  protected readonly refiners;

  private constructor(source: string, start: number, terminator: string | null) {
    super(ScriptLexer.exec(source, start, terminator), new ScriptStage(source, start));

    this.refiners = ScriptParser.refiners;
  }

  protected refine(token: ScriptToken) {
    this.dispatch(token.type, token);
  }
}
