import { LexStrategy, ParseStrategy } from '#compilation';
import ParseDocumentStrategy from '#compilation/parsing/ParseDocumentStrategy';
import ParseExpressionStrategy from '#compilation/parsing/ParseExpressionStrategy';
import ParseTextStrategy from '#compilation/parsing/ParseTextStrategy';
import LexExpressionCapStrategy from '#compilation/tokenization/LexExpressionCapStrategy';
import LexExpressionStrategy from '#compilation/tokenization/LexExpressionStrategy';
import LexExpressionTabStrategy from '#compilation/tokenization/LexExpressionTabStrategy';
import LexParameterAssignmentStrategy from '#compilation/tokenization/LexParameterAssignmentStrategy';
import LexParameterNameStrategy from '#compilation/tokenization/LexParameterNameStrategy';
import LexParameterValueStrategy from '#compilation/tokenization/LexParameterValueStrategy';
import LexSpaceStrategy from '#compilation/tokenization/LexSpaceStrategy';
import LexTagCapStrategy from '#compilation/tokenization/LexTagCapStrategy';
import LexTagStrategy from '#compilation/tokenization/LexTagStrategy';
import LexTagTabStrategy from '#compilation/tokenization/LexTagTabStrategy';
import LexTextStrategy from '#compilation/tokenization/LexTextStrategy';
import { toKebabCase } from '#util';

export const AUTO_CLOSING_TAGS: readonly string[] = [
  'br',
  'hr',
  'img',
  'input',
];

export const LEX_STRATEGIES: readonly LexStrategy[] = [
  new LexTagTabStrategy,
  new LexTagCapStrategy,
  new LexSpaceStrategy,
  new LexParameterAssignmentStrategy,
  new LexParameterValueStrategy,
  new LexParameterNameStrategy,
  new LexTagStrategy,
  new LexExpressionTabStrategy,
  new LexExpressionCapStrategy,
  new LexExpressionStrategy,
  new LexTextStrategy,
];

export const PARSE_STRATEGIES: readonly ParseStrategy[] = [
  new ParseDocumentStrategy,
  new ParseExpressionStrategy,
  new ParseTextStrategy,
];

export function isAutoClosing(tag: string): boolean {
  return AUTO_CLOSING_TAGS.includes(toKebabCase(tag));
}
