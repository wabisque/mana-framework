export { default as Scrambler } from '#compile/Scrambler';

export interface ScriptExtract {
  components: string[];
  imports: string[];
  outputs: string[];
  statements: string[];
}

export type ScriptTransformer = (source: string, options: ScriptTransformOptions) => string;

export type ScriptTransformMode = 'EXPRESSION' | 'MODULE';

export interface ScriptTransformOptions {
  mode: ScriptTransformMode;
  target: ScriptTransformTarget;
}

export type ScriptTransformTarget = 'TYPESCRIPT';
