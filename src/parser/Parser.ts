import type { ParseExtract, RefinerMap, Token, TokenMap } from "#parser";
import type Stage from "#parser/Stage";

// The loop every parser shares: hand each token to the refiner for its type, then end the stage.
export default abstract class Parser<TToken extends Token, TStage extends Stage<TExtract>, TExtract extends ParseExtract> {
  protected abstract readonly refiners: RefinerMap<TToken, TStage>;
  protected readonly stage;
  protected readonly tokens;

  protected constructor(tokens: readonly TToken[], stage: TStage) {
    this.tokens = tokens;
    this.stage = stage;
  }

  protected execute(): TExtract {
    for(const token of this.tokens)
      this.refine(token);

    return this.stage.end();
  }

  // Each subclass implements this as `this.dispatch(token.type, token)`. It can't live here:
  // while TToken is still generic, TypeScript can't prove `token` fits the refiner for
  // `token.type`. In the subclass TToken is a concrete union, and the proof goes through.
  protected abstract refine(token: TToken): void;

  // Looks up the refiner for `type` and hands it the token. Because `type` and `token` share
  // TType, TypeScript can prove they match, with no cast.
  protected dispatch<TType extends keyof TokenMap<TToken>>(type: TType, token: TokenMap<TToken>[TType]) {
    this.refiners[type](this.stage, token);
  }
}
