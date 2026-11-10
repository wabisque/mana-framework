import type {
  TemplateExtract,
  TemplateParseOptions,
  TemplateRefinerMap,
  TemplateToken,
} from "#parser";
import ParseError from "#parser/ParseError";
import Parser from "#parser/Parser";
import TemplateLexer from "#parser/TemplateLexer";
import TemplateStage from "#parser/TemplateStage";

export default class TemplateParser extends Parser<TemplateToken, TemplateStage, TemplateExtract> {
  private static readonly cache = new Map<string, TemplateExtract>();

  private static readonly refiners: TemplateRefinerMap = {
    attribute(stage, token) {
      stage.parameter(token);
    },
    comment(stage, token) {
      stage.append(token);
    },
    directive(stage, token) {
      stage.parameter(token);
    },
    endTag(stage, token) {
      stage.close(token);
    },
    interpolation(stage, token) {
      stage.append(token);
    },
    startTag(stage, token) {
      stage.open(token);
    },
    tagCap(stage, token) {
      stage.cap(token);
    },
    text(stage, token) {
      stage.append(token);
    },
  };

  // Parses a template once; later calls with the same source and options get the cached extract.
  // Only successful parses are cached, so a failed template can be fixed and parsed again; with
  // `cache: false`, nothing is. With a terminator, the template ends before the end tag that closes it
  // (TemplateLexer), where the extract's span ends.
  static exec(source: string, options: TemplateParseOptions = {}) {
    const start = options.start ?? 0;
    const terminator = options.terminator ?? null;
    const cache = options.cache ?? true;
    const pointer = JSON.stringify([source, start, terminator]);
    let extract = cache ? TemplateParser.cache.get(pointer) : undefined;

    if(!extract) {
      try {
        extract = new TemplateParser(source, start, terminator).execute();
      } catch(error) {
        // A mistake says where it is in the template, as a line and column.
        if(error instanceof ParseError)
          error.locate(source);

        throw error;
      }

      if(cache)
        TemplateParser.cache.set(pointer, extract);
    }

    return extract;
  }

  protected readonly refiners;

  private constructor(source: string, start: number, terminator: string | null) {
    super(TemplateLexer.exec(source, { start, terminator }), new TemplateStage(source, start));

    this.refiners = TemplateParser.refiners;
  }

  protected refine(token: TemplateToken) {
    this.dispatch(token.type, token);
  }
}
