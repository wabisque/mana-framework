import type {
  ScriptBody,
  ScriptExtract,
  ScriptNode,
  ScriptRefinerMap,
  ScriptSyntax,
  ScriptToken,
} from "#parser";
import Parser from "#parser/Parser";
import ScriptLexer from "#parser/ScriptLexer";
import ScriptStage from "#parser/ScriptStage";

export default class ScriptParser extends Parser<ScriptToken, ScriptStage, ScriptExtract<ScriptBody | ScriptNode>> {
  private static readonly refiners: ScriptRefinerMap = {
    arrow(stage, token) {
      stage.arrow(token);
    },
    closeBrace(stage, token) {
      stage.close(token);
    },
    closeBracket(stage, token) {
      stage.closeBracket(token);
    },
    closeParenthesis(stage, token) {
      stage.closeParenthesis(token);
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
    number(stage, token) {
      stage.number(token);
    },
    openBrace(stage, token) {
      stage.open(token);
    },
    openBracket(stage, token) {
      stage.openBracket(token);
    },
    openParenthesis(stage, token) {
      stage.openParenthesis(token);
    },
    operator(stage, token) {
      stage.operator(token);
    },
    optionalChain(stage, token) {
      stage.optionalChain(token);
    },
    question(stage, token) {
      stage.question(token);
    },
    semicolon(stage, token) {
      stage.semicolon(token);
    },
    string(stage, token) {
      stage.operand(token);
    },
    terminator(stage, token) {
      stage.terminate(token);
    },
  };

  // Parses one script value starting at `start`, stopping at `terminator` if one is given.
  // By default the value is one expression. With `syntax: "body"` it's that expression if the code is
  // one, and function-body statements (a ScriptBody) otherwise.
  static exec(source: string, start?: number, terminator?: string | null, syntax?: "expression"): ScriptExtract;
  static exec(source: string, start: number, terminator: string | null, syntax: "body"): ScriptExtract<ScriptBody | ScriptNode>;
  static exec(source: string, start: number, terminator: string | null, syntax: ScriptSyntax): ScriptExtract<ScriptBody | ScriptNode>;
  static exec(source: string, start = 0, terminator: string | null = null, syntax: ScriptSyntax = "expression") {
    return new ScriptParser(source, start, terminator, syntax).execute();
  }

  protected readonly refiners;

  private constructor(source: string, start: number, terminator: string | null, syntax: ScriptSyntax) {
    super(ScriptLexer.exec(source, start, terminator), new ScriptStage(source, start, syntax));

    this.refiners = ScriptParser.refiners;
  }

  // An `if` whose consequent is finished waits for the next token, to see whether it's an `else`.
  protected refine(token: ScriptToken) {
    this.stage.anticipate(token);
    this.dispatch(token.type, token);
  }
}
