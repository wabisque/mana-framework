// Builds a module from pieces (F10, F17): the file's own text, copied from where it was; text of its own,
// placed at a point in the file (`mark`), so a problem with it is reported there; or text of its own placed
// nowhere in particular. Where each piece came from is kept, for placing a problem back in the file.
export default class ModuleBuilder {
  code;
  private readonly pieces: { generated: number; source: number | null; length: number; copied: boolean }[];

  constructor() {
    this.code = "";
    this.pieces = [];
  }

  add(text: string) {
    this.pieces.push({ generated: this.code.length, source: null, length: text.length, copied: false });
    this.code += text;
  }

  copy(text: string, source: number) {
    this.pieces.push({ generated: this.code.length, source, length: text.length, copied: true });
    this.code += text;
  }

  mark(text: string, source: number) {
    this.pieces.push({ generated: this.code.length, source, length: text.length, copied: false });
    this.code += text;
  }

  // An offset in the module as one in the file: in copied text, where it was copied from; in marked text,
  // its mark; in text of its own, where the next copied or marked text starts.
  position(offset: number) {
    for(const piece of this.pieces) {
      if(piece.source != null && offset < piece.generated + piece.length)
        return piece.copied ? piece.source + Math.max(0, offset - piece.generated) : piece.source;
    }

    return this.pieces.findLast(piece => piece.source != null)?.source ?? 0;
  }
}
