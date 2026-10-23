import type {
  TemplateExtract,
  TemplateRefinerMap,
  TemplateToken,
} from "#parser";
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
    end_tag(stage, token) {
      stage.close(token);
    },
    interpolation(stage, token) {
      stage.append(token);
    },
    start_tag(stage, token) {
      stage.open(token);
    },
    tag_cap(stage, token) {
      stage.cap(token);
    },
    text(stage, token) {
      stage.append(token);
    },
  };

  // Parses a template once; later calls with the same source and start get the cached extract.
  // Only successful parses are cached, so a failed template can be fixed and parsed again.
  static exec(source: string, start = 0) {
    const pointer = JSON.stringify([source, start]);
    let extract = TemplateParser.cache.get(pointer);

    if(!extract) {
      extract = new TemplateParser(source, start).execute();

      TemplateParser.cache.set(pointer, extract);
    }

    return extract;
  }

  protected readonly refiners;

  private constructor(source: string, start: number) {
    super(TemplateLexer.exec(source, start), new TemplateStage(source, start));

    this.refiners = TemplateParser.refiners;
  }

  protected refine(token: TemplateToken) {
    this.dispatch(token.type, token);
  }
}
