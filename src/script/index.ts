export { default as ScriptLexer } from "#script/ScriptLexer";

export type ScriptExpression = ScriptIdentifier;

export interface ScriptIdentifier {
  type: "identifier";
  name: string;
  // source: string;
  // start: string;
  // end: string;
}
