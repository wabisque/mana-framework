import type {
  FileExtract,
  FileRefinerMap,
  FileToken,
} from "#parser";
import FileLexer from "#parser/FileLexer";
import FileStage from "#parser/FileStage";
import ParseError from "#parser/ParseError";
import Parser from "#parser/Parser";

// Reads a `.mana` file into its blocks (F1), its template parsed and checked where it is (F2).
export default class FileParser extends Parser<FileToken, FileStage, FileExtract> {
  private static readonly refiners: FileRefinerMap = {
    script(stage, token) {
      stage.addScript(token);
    },
    style(stage, token) {
      stage.addStyle(token);
    },
    template(stage, token) {
      stage.addTemplate(token);
    },
  };

  // Not cached: each version of a file is read once.
  static exec(source: string) {
    try {
      return new FileParser(source).execute();
    } catch(error) {
      // A mistake says where it is in the file, as a line and column.
      if(error instanceof ParseError)
        error.locate(source);

      throw error;
    }
  }

  protected readonly refiners;

  private constructor(source: string) {
    super(FileLexer.exec(source), new FileStage(source));

    this.refiners = FileParser.refiners;
  }

  protected refine(token: FileToken) {
    this.dispatch(token.type, token);
  }
}
