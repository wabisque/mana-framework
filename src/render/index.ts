import type { Setter } from '#!';
import type {
  Aspects,
  AttributeProperty,
  AttributePropertyEntry,
  EventProperty,
  EventPropertyEntry,
  ModelProperty,
  ModelPropertyEntry,
  Environment,
} from '#engine';
import type { ComponentDefinition, DirectiveDefinition, DirectiveModifiers } from '#entity';

export { default as Lexer } from '#render/Lexer';
export { default as Parser } from '#render/Parser';
export { default as Renderer } from '#render/Renderer';

export interface ArtefactConfiguration {
  type: ParseArtefactNode['type'];
  raw?: boolean;
}

export interface AttributeConfiguration {
  presence?: boolean;
  combinator?: AttributeConfigurationCombinator;
  injector?: AttributeConfigurationInjector;
}

export type AttributeConfigurationCombinator = (...attributes: AttributeProperty[] | ModelProperty[]) => AttributePropertyEntry | ModelPropertyEntry | null;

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

export type ElementConfigurationModelEffect = (element: HTMLElement, value: any, aspects: Aspects) => void;

export type ElementConfigurationModelAction = (event: Event, element: HTMLElement, setter: Setter<any>, modifiers: DirectiveModifiers) => void;

export interface EventConfiguration {
  combinator?: EventConfigurationCombinator;
}

export type EventConfigurationCombinator = (...values: EventProperty[]) => EventPropertyEntry | null;

export interface IterationExtract {
  iterator: CodeExtract;
  iterable: CodeExtract;
  source: CodeExtract;
}

export interface LexArtefactTagToken {
  type: 'ARTEFACT_TAG';
  match: string;
  tag: string;
  configuration: ArtefactConfiguration;
  spaced: boolean;
  source: string;
  start: number;
  end: number;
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
  match: string;
  tag: string;
  definition: ComponentDefinition;
  spaced: boolean;
  source: string;
  start: number;
  end: number;
}

export interface LexContentToken {
  type: 'CONTENT',
  code: CodeExtract;
  source: string;
  start: number;
  end: number;
}

export type LexDocumentTagToken = LexArtefactTagToken | LexComponentTagToken | LexElementTagToken;

export interface LexElementTagToken {
  type: 'ELEMENT_TAG';
  match: string;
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
  raw?: RegExp | null;
}

export interface LexExtractionOptions {
  environment?: Environment;
  mode: LexMode;
  raw: RegExp | null;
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

export type LexToken = LexContentToken | LexCommentToken | LexDocumentTagToken | LexExpressionToken | LexParameterCustomDirectiveToken | LexParameterDirectiveToken | LexParameterNameToken | LexParameterValueToken | LexTagCapToken | LexTagTabToken | LexTextToken;

export type ParseArtefactNode = ParseFragmentNode | ParseScriptNode | ParseStyleNode;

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
  definition: ComponentDefinition;
  parameters: ParseParameter[];
  children: ParseNode[];
  source: LexToken[];
  start: number;
  end: number;
}


export interface ParseContentNode {
  type: 'CONTENT';
  code: CodeExtract;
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

export type ParseDocumentNode = ParseArtefactNode | ParseComponentNode | ParseElementNode;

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

export interface ParseScriptNode {
  type: 'SCRIPT';
  parameters: ParseParameter[];
  content: CodeExtract;
  source: LexToken[];
  start: number;
  end: number;
}

export interface ParseStyleNode {
  type: 'STYLE';
  parameters: ParseParameter[];
  content: CodeExtract;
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

export type ParseNode = ParseCommentNode | ParseContentNode | ParseDocumentNode | ParseExpressionNode | ParseTextNode;

export type ParseParameter = ParseCustomDirectiveParameter | ParseDirectiveParameter | ParsePlainParameter;
