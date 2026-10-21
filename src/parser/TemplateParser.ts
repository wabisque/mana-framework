import type {
  TemplateNode,
  TemplateRefinerMap,
  TemplateToken,
  TemplateTokenMap,
} from "#parser";
import TemplateLexer from "#parser/TemplateLexer";
import TemplateStage from "#parser/TemplateStage";

export default class TemplateParser {
  private static readonly cache = new Map<string, TemplateNode[]>();
  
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

  private nodes?: TemplateNode[];
  private readonly pointer: string;
  private readonly stage: TemplateStage;
  private readonly tokens: TemplateToken[];

  constructor(source: string, start = 0) {
    this.pointer = JSON.stringify([source, start]);
    this.stage = new TemplateStage;
    this.tokens = new TemplateLexer(source, start).execute();
  }

  private static refine<TTokenType extends keyof TemplateTokenMap>(type: TTokenType, stage: TemplateStage, token: TemplateTokenMap[TTokenType]) {
    TemplateParser.refiners[type](stage, token);
  }

  execute() {
    if(!this.nodes) {
      const existingNodes = TemplateParser.cache.get(this.pointer);

      if(existingNodes)
        this.nodes = existingNodes;
      else {
        for(const token of this.tokens)
          TemplateParser.refine(token.type, this.stage, token);
      
        this.nodes = this.stage.end();

        TemplateParser.cache.set(this.pointer, this.nodes);
      }
    }

    return this.nodes;
  }
}
