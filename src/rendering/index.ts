import type { Setter } from '#!';
import type {
  ComponentDefinition,
  DirectiveDefinition,
  DirectiveModifiers,
  DocumentAspects,
  DocumentAttribute,
  DocumentAttributeEntry,
  DocumentEvent,
  DocumentEventEntry,
  DocumentModel,
  DocumentModelEntry,
} from '#engine';

export { default as Lexer } from '#rendering/Lexer';
export { default as Parser } from '#rendering/Parser';
export { default as Renderer } from '#rendering/Renderer';

export interface AttributeConfiguration {
  presence?: boolean;
  combinator?: AttributeConfigurationCombinator;
  injector?: AttributeConfigurationInjector;
}

export type AttributeConfigurationCombinator = (...attributes: DocumentAttribute[] | DocumentModel[]) => DocumentAttributeEntry | DocumentModelEntry | null;

export type AttributeConfigurationInjector = (target: HTMLElement, attribute: string, value: any) => void;

export interface CodeExtract {
  value: string;
  rawValue: string;
  cap: string | null;
  isAccessor: boolean;
  isFunction: boolean;
  source: string;
  start: number;
  end: number;
}

export interface DirectiveConfiguration {
  symbol?: string;
  control?: DirectiveConfigurationControl;
  validator?: DirectiveValidator;
}

export type DirectiveConfigurationControl = 'ITERATION' | 'SELECTION';

export type DirectiveValidator = (scope: DirectiveValidatorScope, argument: string | null, value: CodeExtract | null) => boolean;

export type DirectiveValidatorScope = 'COMPONENT' | 'ELEMENT';

export interface ElementConfiguration {
  sealed?: boolean;
  model?: ElementConfigurationModel;
}

export interface ElementConfigurationModel {
  action: ElementConfigurationModelAction;
  effect: ElementConfigurationModelEffect;
}

export type ElementConfigurationModelEffect = (element: HTMLElement, value: any, aspects: DocumentAspects) => void;

export type ElementConfigurationModelAction = (event: Event, element: HTMLElement, setter: Setter<any>, modifiers: DirectiveModifiers) => void;

export interface EventConfiguration {
  combinator?: EventConfigurationCombinator;
}

export type EventConfigurationCombinator = (...values: DocumentEvent[]) => DocumentEventEntry | null;

export interface IterationExtract {
  iterator: string;
  iterable: string;
}

export interface LexCommentToken {
  type: 'COMMENT',
  content: string;
  source: string;
  start: number;
  end: number;
}

export interface LexComponentTagToken {
  type: 'COMPONENT_TAG';
  tag: string;
  definition: ComponentDefinition<any>;
  spaced: boolean;
  source: string;
  start: number;
  end: number;
}

export interface LexElementTagToken {
  type: 'ELEMENT_TAG';
  tag: string;
  configuration: ElementConfiguration;
  spaced: boolean;
  source: string;
  start: number;
  end: number;
}

export interface LexExtract {
  tokens: LexToken[];
  index: number;
  mode?: LexMode;
}

export interface LexExpressionToken {
  type: 'EXPRESSION';
  code: CodeExtract;
  source: string;
  start: number;
  end: number;
}

export type LexMode = 'CLOSING_TAG' | 'CLOSING_TAGGED' | 'DEFAULT' | 'OPENING_TAG' | 'OPENING_TAGGED' | 'PARAMETER_EXPRESSION' | 'PARAMETER_VALUE' | 'PARAMETERS';

export interface LexParameterBindDirectiveToken {
  type: 'PARAMETER_DIRECTIVE';
  name: 'bind';
  argument: string | CodeExtract | null;
  modifiers: DirectiveModifiers;
  assigned: boolean;
  definition: DirectiveConfiguration;
  configuration?: AttributeConfiguration;
  source: string;
  start: number;
  end: number;
}

export interface LexParameterCustomDirectiveToken {
  type: 'PARAMETER_CUSTOM_DIRECTIVE';
  name: string;
  argument: string | CodeExtract | null;
  modifiers: DirectiveModifiers;
  assigned: boolean;
  definition: DirectiveDefinition;
  source: string;
  start: number;
  end: number;
}

export type LexParameterDirectiveToken = LexParameterBindDirectiveToken | LexParameterGenericDirectiveToken | LexParameterOnDirectiveToken;

export interface LexParameterGenericDirectiveToken {
  type: 'PARAMETER_DIRECTIVE';
  name: string;
  argument: string | CodeExtract | null;
  modifiers: DirectiveModifiers;
  assigned: boolean;
  definition: DirectiveConfiguration;
  source: string;
  start: number;
  end: number;
}

export interface LexParameterNameToken {
  type: 'PARAMETER_NAME';
  name: string;
  assigned: boolean;
  configuration: AttributeConfiguration;
  source: string;
  start: number;
  end: number;
}

export interface LexParameterOnDirectiveToken {
  type: 'PARAMETER_DIRECTIVE';
  name: 'on';
  argument: string | CodeExtract | null;
  modifiers: DirectiveModifiers;
  assigned: boolean;
  definition: DirectiveConfiguration;
  configuration?: EventConfiguration;
  source: string;
  start: number;
  end: number;
}

export interface LexParameterValueToken {
  type: 'PARAMETER_VALUE';
  value: string | CodeExtract;
  source: string;
  start: number;
  end: number;
}

export interface LexTagCapToken {
  type: 'TAG_CAP';
  slashed: boolean;
  source: string;
  start: number;
  end: number;
}

export interface LexTagTabToken {
  type: 'TAG_TAB';
  slashed: boolean;
  source: string;
  start: number;
  end: number;
}

export interface LexTextToken {
  type: 'TEXT';
  content: string;
  source: string;
  start: number;
  end: number;
}

export type LexToken = LexCommentToken | LexComponentTagToken | LexElementTagToken | LexExpressionToken | LexParameterCustomDirectiveToken | LexParameterDirectiveToken | LexParameterNameToken | LexParameterValueToken | LexTagCapToken | LexTagTabToken | LexTextToken;

export interface ParseCommentNode {
  type: 'COMMENT';
  content: string;
  source: LexToken[];
  start: number;
  end: number;
}

export interface ParseComponentNode {
  type: 'COMPONENT';
  tag: string;
  definition: ComponentDefinition<any>;
  parameters: ParseParameter[];
  children: ParseNode[];
  source: LexToken[];
  start: number;
  end: number;
}

export interface ParseCustomDirectiveParameter {
  type: 'CUSTOM_DIRECTIVE';
  name: string;
  argument: string | CodeExtract | null;
  modifiers: DirectiveModifiers;
  value: CodeExtract | null;
  definition: DirectiveDefinition;
  source: LexToken[];
  start: number;
  end: number;
}

export interface ParseDirectiveParameter {
  type: 'DIRECTIVE';
  name: string;
  argument: string | CodeExtract | null;
  modifiers: DirectiveModifiers;
  value: CodeExtract | null;
  definition: DirectiveConfiguration;
  configuration?: AttributeConfiguration;
  source: LexToken[];
  start: number;
  end: number;
}

export type ParseDocumentNode = ParseComponentNode | ParseElementNode | ParseFragmentNode;

export interface ParseElementNode {
  type: 'ELEMENT';
  tag: string;
  configuration: ElementConfiguration;
  parameters: ParseParameter[];
  children: ParseNode[];
  source: LexToken[];
  start: number;
  end: number;
}

export interface ParseExpressionNode {
  type: 'EXPRESSION';
  code: CodeExtract;
  source: LexToken[];
  start: number;
  end: number;
}

export interface ParseFragmentNode {
  type: 'FRAGMENT';
  parameters: ParseParameter[];
  children: ParseNode[];
  source: LexToken[];
  start: number;
  end: number;
}

export interface ParsePlainParameter {
  type: 'PLAIN';
  name: string;
  value: string | null;
  configuration: AttributeConfiguration;
  source: LexToken[];
  start: number;
  end: number;
}

export interface ParseTextNode {
  type: 'TEXT';
  content: string;
  source: LexToken[];
  start: number;
  end: number;
}

export type ParseNode = ParseCommentNode | ParseDocumentNode | ParseExpressionNode | ParseTextNode;

export type ParseParameter = ParseCustomDirectiveParameter | ParseDirectiveParameter | ParsePlainParameter;
