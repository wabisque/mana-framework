import { Node, Refiner, Token } from "#parser";
import Lexer from "#parser/Lexer";
import Stage from "#parser/Stage";

export default class Parser {
  private static readonly cache = new Map<string, Parser>();
  
  private static readonly refiners: Readonly<{ [K in Token["type"]]: Refiner<Extract<Token, { type: K }>> }> = {
    attribute(stage, token, index) {
      stage.parameter({
        type: "attribute",
        key: token.key,
        value: token.value,
        source: [token],
        start: index,
        end: index + 1,
      });
    },
    comment(stage, token, index) {
      stage.append({
        type: "comment",
        content: token.content,
        source: [token],
        start: index,
        end: index + 1,
      });
    },
    endTag(stage, token) {
      stage.close(token);
    },
    tagCap(stage, token) {
      stage.cap(token);
    },
    startTag(stage, token, index) {
      stage.open(token, index);
    },
    text(stage, token, index) {
      stage.append({
        type: "text",
        content: token.content,
        source: [token],
        start: index,
        end: index + 1,
      });
    },
  };

  private nodes?: Node[];
  private readonly stage!: Stage;
  private readonly tokens!: Token[];

  constructor(source: string) {
    if(Parser.cache.has(source))
      return Parser.cache.get(source)!;

    this.stage = new Stage;
    this.tokens = new Lexer(source).execute();

    Parser.cache.set(source, this);
  }

  execute() {
    if(!this.nodes) {
      for(let index = 0; index < this.tokens.length; index++) {
        const token = this.tokens[index];

        (Parser.refiners[token.type] as Refiner<Token>)(this.stage, token, index);
      }
    
      this.nodes = this.stage.end();

      console.log("[NODES]:", this.nodes);
    }

    return this.nodes;
  }
}
