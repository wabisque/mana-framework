// What the package exposes for working with templates and template expressions.
export type {
  BuiltinDirective,
  DirectiveAlias,
  DirectiveCriterion,
  DirectiveDefinition,
  DirectiveHost,
  DirectiveHosts,
  DirectiveName,
} from "#internal/directive";
export {
  assertDirectiveHost,
  conformsToDirective,
  directiveDynamicRegex,
  directiveEndRegex,
  directiveStandardRegex,
  directiveSyntax,
  isDirectiveAlias,
  isDirectiveName,
  resolveDirectiveAlias,
} from "#internal/directive";
export { isHTMLTag, isVoidHTMLTag, normaliseTag } from "#internal/element";
export { regexGroup } from "#internal/regex";
export type {
  ScriptAssignmentOperator,
  ScriptBinaryOperator,
  ScriptOperatorKind,
  ScriptOperatorOf,
  ScriptOperatorSymbol,
  ScriptPrefixOperator,
  ScriptPunctuatorSymbol,
} from "#internal/script";
export {
  CONDITIONAL_PRECEDENCE,
  isScriptKeyword,
  isScriptOperator,
  isScriptOperatorSymbol,
  isScriptPunctuator,
  isScriptValueKeyword,
  matchScriptOperator,
  opensArrowParameters,
  resolveScriptPunctuator,
  resolveScriptValueKeyword,
  scriptOperatorPrecedence,
} from "#internal/script";
