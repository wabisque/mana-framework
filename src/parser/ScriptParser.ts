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
    dot(stage, token) {
      stage.member(token);
    },
    identifier(stage, token) {
      stage.operand(token);
    },
    keyword(stage, token) {
      stage.keyword(token);
    },
    open_brace(stage, token) {
      stage.open(token);
    },
    operator(stage, token) {
      stage.operator(token);
    },
    question(stage, token) {
      stage.question(token);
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
