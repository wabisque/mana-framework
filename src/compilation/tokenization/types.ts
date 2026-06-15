export type LexMode = 'DEFAULT' | 'EXPRESSION' | 'TAG' | 'TAG_ATTRIBUTE' | 'TAG_VALUE';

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

export type LexTokenType = 'EXPRESSION' | 'EXPRESSION_CAP' | 'EXPRESSION_TAB' | 'TAG' | 'TAG_ASSIGN' | 'TAG_ATTRIBUTE' | 'TAG_CAP' | 'TAG_SLASHED_CAP' | 'TAG_SLASHED_TAB' | 'TAG_SPACE' | 'TAG_TAB' | 'TAG_VALUE' | 'TEXT' | 'VOID_TAG' | 'VOID_TAG_VALUE';

export interface LexToken {
  type: LexTokenType;
  value: string;
  source: string;
}
