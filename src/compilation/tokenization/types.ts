export type LexMode = 'DEFAULT' | 'EXPRESSION' | 'PARAMETER_NAME' | 'PARAMETER_VALUE' | 'TAG';

export interface LexExecutionOptions {
  mode: LexMode;
  fetch(index: number): LexStrategy | null;
  switch(mode: LexMode): void;
}

export interface LexExecutionResult {
  next: number;
  token: LexToken;
}

export interface LexStrategy {
  readonly priority: number;
  execute(source: string, index: number, options: LexExecutionOptions): LexExecutionResult | null;
  matches(source: string, index: number, options: LexExecutionOptions): boolean;
}

export type LexTokenType = 'EXPRESSION' | 'EXPRESSION_CAP' | 'EXPRESSION_TAB' | 'PARAMETER_ASSIGNMENT' | 'PARAMETER_NAME' | 'TAG' | 'TAG_CAP' | 'TAG_SLASHED_CAP' | 'TAG_SLASHED_TAB' | 'SPACE' | 'TAG_TAB' | 'TAG_VALUE' | 'TEXT' | 'VOID_PARAMETER_VALUE' | 'VOID_TAG';

export interface LexToken {
  type: LexTokenType;
  value: string;
  source: string;
}
