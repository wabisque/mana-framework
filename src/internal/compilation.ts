import { LexStrategy, ParseStrategy } from '#compilation';
import ParseDocumentStrategy from '#compilation/parsing/ParseDocumentStrategy';
import ParseExpressionStrategy from '#compilation/parsing/ParseExpressionStrategy';
import ParseTextStrategy from '#compilation/parsing/ParseTextStrategy';
import LexExpressionCapStrategy from '#compilation/tokenization/LexExpressionCapStrategy';
import LexExpressionStrategy from '#compilation/tokenization/LexExpressionStrategy';
import LexExpressionTabStrategy from '#compilation/tokenization/LexExpressionTabStrategy';
import LexTagAssignStrategy from '#compilation/tokenization/LexTagAssignStrategy';
import LexTagAttributeStrategy from '#compilation/tokenization/LexTagAttributeStrategy';
import LexTagCapStrategy from '#compilation/tokenization/LexTagCapStrategy';
import LexTagSpaceStrategy from '#compilation/tokenization/LexTagSpaceStrategy';
import LexTagStrategy from '#compilation/tokenization/LexTagStrategy';
import LexTagTabStrategy from '#compilation/tokenization/LexTagTabStrategy';
import LexTagValueStrategy from '#compilation/tokenization/LexTagValueStrategy';
import LexTextStrategy from '#compilation/tokenization/LexTextStrategy';

export const LEX_STRATEGIES: readonly LexStrategy[] = [
  new LexTagTabStrategy,
  new LexTagCapStrategy,
  new LexTagSpaceStrategy,
  new LexTagAssignStrategy,
  new LexTagValueStrategy,
  new LexTagAttributeStrategy,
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
