import type {
  ScriptBody,
  ScriptExtract,
  ScriptIteration,
  ScriptNode,
  ScriptParseOptions,
  ScriptRefinerMap,
  ScriptSyntax,
  ScriptToken,
  ScriptValue,
} from "#parser";
import ParseError from "#parser/ParseError";
import Parser from "#parser/Parser";
import ScriptLexer from "#parser/ScriptLexer";
import ScriptStage from "#parser/ScriptStage";

export default class ScriptParser extends Parser<ScriptToken, ScriptStage, ScriptExtract<ScriptValue>> {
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
    regex(stage, token) {
      stage.regex(token);
    },
    semicolon(stage, token) {
      stage.semicolon(token);
    },
    spread(stage, token) {
      stage.spread(token);
    },
    string(stage, token) {
      stage.operand(token);
    },
    template(stage, token) {
      stage.template(token);
    },
    terminator(stage, token) {
      stage.terminate(token);
    },
  };

  // Parses one script value starting at `start`, stopping at `terminator` if one is given.
  // By default the value is one expression. With `syntax: "body"` it's that expression if the code is
  // one, and function-body statements (a ScriptBody) otherwise.
  static exec(source: string, options?: ScriptParseOptions & { syntax?: "expression" }): ScriptExtract;
  static exec(source: string, options: ScriptParseOptions & { syntax: "body" }): ScriptExtract<ScriptBody | ScriptNode>;
  static exec(source: string, options: ScriptParseOptions & { syntax: "iteration" }): ScriptExtract<ScriptIteration>;
  static exec(source: string, options: ScriptParseOptions): ScriptExtract<ScriptValue>;
  static exec(source: string, options: ScriptParseOptions = {}) {
    try {
      return new ScriptParser(source, options.start ?? 0, options.terminator ?? null, options.syntax ?? "expression", options.deferThis ?? false).execute();
    } catch(error) {
      // A mistake says where it is in the source, as a line and column.
      if(error instanceof ParseError)
        error.locate(source);

      throw error;
    }
  }

  protected readonly refiners;

  private constructor(source: string, start: number, terminator: string | null, syntax: ScriptSyntax, deferThis: boolean) {
    super(ScriptLexer.exec(source, { start, terminator }), new ScriptStage(source, start, syntax, deferThis));

    this.refiners = ScriptParser.refiners;
  }

  // An `if` whose consequent is finished waits for the next token, to see whether it's an `else`.
  protected refine(token: ScriptToken) {
    this.stage.anticipate(token);
    this.dispatch(token.type, token);
  }
}
