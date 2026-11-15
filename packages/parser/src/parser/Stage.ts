import type { ParseExtract } from "#parser";

// Where a parser builds its result. The stage takes refined tokens one by one; end() checks that
// nothing is left open and returns the result. Once ended, a stage takes nothing more.
export default abstract class Stage<TExtract extends ParseExtract> {
  private ended;

  constructor() {
    this.ended = false;
  }

  end(): TExtract {
    this.guard("end");

    const result = this.conclude();

    this.ended = true;

    return result;
  }

  // Checks nothing is left unfinished and builds the result. Called once, by end().
  protected abstract conclude(): TExtract;

  // Every method that changes the stage calls this first.
  protected guard(action: string) {
    if(this.ended)
      throw new Error(`Cannot ${action} an ended stage.`);
  }
}
