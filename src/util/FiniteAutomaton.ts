import type { FiniteAutomatonTransition } from '#!';

export default class FiniteAutomaton<TContext extends Object = any, TInput = any, TTransitions extends Record<string, FiniteAutomatonTransition<TContext, TInput>> = Record<string, FiniteAutomatonTransition<TContext, TInput>>> {
  private readonly exits: string[];
  private iContext: TContext;
  private iDone: boolean;
  private previousState: string | null;
  private state: string;
  private readonly transitions: TTransitions;

  get context(): TContext {
    return this.iContext;
  }

  get done(): boolean {
    return this.iDone;
  }

  constructor(context: TContext, transitions: TTransitions, state: keyof TTransitions extends string ? keyof TTransitions : never, exits: string[]) {
    if (!exits.length)
      throw new TypeError(`FiniteAutomaton() requires at least one exit.`)

    this.iContext = context;
    this.transitions = transitions;
    this.state = state;
    this.exits = exits;

    this.previousState = null;
    this.iDone = false;
  }

  reset(context: TContext, state: keyof TTransitions extends string ? keyof TTransitions : never): void {
    this.iContext = context;
    this.state = state;
    this.previousState = null;
    this.iDone = false;
  }

  run(sequence: Iterable<TInput> | TInput[]): boolean {
    for (const input of sequence) {
      if (this.next(input))
        return true;
    }

    return this.iDone || this.next();
  }

  next(input?: TInput): boolean {
    if (this.iDone)
      return this.iDone;

    const state = this.transitions[this.state]?.(this.iContext, input, this.previousState);

    this.previousState = this.state;
    this.state = state ?? this.state;

    return (this.iDone = this.exits.includes(this.state));
  }
}
