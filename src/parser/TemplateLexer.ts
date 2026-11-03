import {
  conformsToDirective,
  directiveDynamicRegex,
  directiveEndRegex,
  directiveLabel,
  directiveStandardRegex,
  directiveSyntax,
  isDirectiveName,
  normaliseDirectiveSegment,
  resolveDirectiveAlias,
} from "#internal/directive";
import {
  isArtefactTag,
  isHTMLTag,
  isVoidHTMLTag,
  normaliseTag,
} from "#internal/element";
import {
  decodeHTMLAttribute,
  decodeHTMLText,
  extractDecodedScript,
} from "#internal/html";
import { regexGroup } from "#internal/regex";
import type {
  TemplateCustomDirective,
  TemplateDirectiveDraft,
  TemplateDirectiveModifiers,
  TemplateCursorMode,
  TemplateReader,
  TemplateToken,
} from "#parser";
import Cursor from "#parser/Cursor";
import Lexer from "#parser/Lexer";
import ScriptParser from "#parser/ScriptParser";

export default class TemplateLexer extends Lexer<TemplateToken, TemplateCursorMode> {
  private static readonly readers: readonly TemplateReader[] = [
    function interpolation(cursor) {
      if(cursor.mode != "default")
        return null;

      const match = cursor.check("{{");

      if(match == null)
        return null;

      const start = cursor.index;
      // Read as text, so its character references are decoded (R11): `{{ a &lt; b }}` compares.
      const value = extractDecodedScript(cursor.source, {
        start: start + match.length,
        terminator: "}}",
        decode: decodeHTMLText,
        parse: (source, terminator) => ScriptParser.exec(source, { start: start + match.length, terminator }),
      });
      const end = value.end;
      const source = cursor.source.slice(start, end);

      cursor.advance(source.length);

      return {
        type: "interpolation",
        value,
        source,
        start,
        end,
      };
    },
    function comment(cursor) {
      if(cursor.mode != "default")
        return null;

      const match = cursor.check(/^<!--(?<content>[\s\S]*?)(?:(?<tail>-->)|$)/);

      if(!match)
        return null;

      if(match.groups?.tail == null)
        throw new Error("Unclosed comment.");

      const start = cursor.index;
      const source = match[0];
      const end = start + source.length;
      const content = match.groups?.content ?? "";

      cursor.advance(source.length);

      return {
        type: "comment",
        content,
        source,
        start,
        end,
      };
    },
    function startTag(cursor) {
      if(cursor.mode != "default")
        return null;

      const match = cursor.check(/^<(?<tag>[A-Za-z][A-Za-z\d]*(?:-[A-Za-z\d]*)*)/);

      if(!match)
        return null;

      const start = cursor.index;
      const source = match[0];
      const end = start + source.length;
      const tag = regexGroup(match, "tag");
      const name = normaliseTag(tag);
      const kind = isArtefactTag(tag)
        ? "artefact"
        : isHTMLTag(tag) ? "element" : "component";
      const isVoid = isVoidHTMLTag(tag);

      cursor.advance(source.length);
      cursor.switch("parameter");

      return {
        type: "startTag",
        kind,
        tagName: tag,
        name,
        isVoid,
        source,
        start,
        end,
      };
    },
    function tagCap(cursor) {
      if(cursor.mode != "parameter")
        return null;

      const match = cursor.check(/^\s*(?<seal>\/?)>/);

      if(!match)
        return null;

      const start = cursor.index;
      const source = match[0];
      const end = start + source.length;
      const sealed = !!match.groups?.seal;

      cursor.advance(source.length);
      cursor.switch("default");

      return {
        type: "tagCap",
        sealed,
        source,
        start,
        end,
      };
    },
    function directive(cursor) {
      if(cursor.mode != "parameter")
        return null;

      const start = cursor.index;
      const dynamic = cursor.check(directiveDynamicRegex());
      const standard = dynamic ? null : cursor.check(directiveStandardRegex());
      const head = dynamic ?? standard;

      if(!head)
        return null;

      const name = head.groups?.name != null
        ? normaliseDirectiveSegment(head.groups.name)
        : resolveDirectiveAlias(regexGroup(head, "alias"));
      // `:[name]`: a dynamic argument, an expression up to its `]`; the modifiers and value follow it.
      const expression = dynamic
        ? ScriptParser.exec(cursor.source, { start: start + dynamic[0].length, terminator: "]" })
        : null;
      const tail = expression
        ? directiveEndRegex().exec(cursor.source.slice(expression.end))
        : standard;
      // The argument stays as written: `:aria-busy` binds aria-busy, and `:viewBox` can't be told apart
      // from a camelCased `:view-box` once normalised. Props can normalise when they're matched (C2).
      const argument = standard?.groups?.argument ?? null;
      const modifiers: TemplateDirectiveModifiers = Object.fromEntries(
        (tail?.groups?.modifiers ?? "")
          .split(".")
          .filter(Boolean)
          .map(modifier => [modifier, true] as const),
      );
      const quote = tail?.groups?.quote;
      const offset = expression
        ? expression.end + (tail?.[0].length ?? 0)
        : start + head[0].length;

      // An `=` without a quote: values must be quoted (inline templates always are, once the browser has read them).
      if(quote === "")
        throw new Error(`Values must be quoted (at ${offset}).`);

      // Read as an attribute's value, so its character references are decoded first (R11), as an in-DOM
      // template's `&amp;&amp;` must be.
      const value = quote != null
        ? extractDecodedScript(cursor.source, {
          start: offset,
          terminator: quote,
          decode: decodeHTMLAttribute,
          parse: (source, terminator) => ScriptParser.exec(source, { start: offset, terminator, syntax: directiveSyntax(name) }),
        })
        : null;
      const end = value?.end ?? offset;
      const source = cursor.source.slice(start, end);
      const draft = {
        type: "directive",
        name,
        argument,
        dynamic: expression,
        value,
        modifiers,
        isCustom: false,
        source,
        start,
        end,
      } satisfies TemplateDirectiveDraft;

      if(isDirectiveName(name)) {
        // The guard narrows `draft` to the built-in directive's exact shape.
        if(!conformsToDirective(name, draft))
          throw new Error(`${directiveLabel(name)} doesn't match its definition (at ${start}).`);

        cursor.advance(source.length);

        return draft;
      }

      cursor.advance(source.length);

      return {
        ...draft,
        isCustom: true,
      } satisfies TemplateCustomDirective;
    },
    function attribute(cursor) {
      if(cursor.mode != "parameter")
        return null;

      const match = cursor.check(
        /^\s+(?<key>[^"'`=/>\s]+)(?:\s*=\s*(?:(?<unquoted>[^"'`=/>\s]+)|"(?<value>[^"]*)"|'(?<value>[^']*)'|`(?<value>[^`]*)`))?/
      );

      if(!match)
        return null;

      const start = cursor.index;
      const source = match[0];
      const end = start + source.length;
      const key = regexGroup(match, "key");
      const unquoted = match.groups?.unquoted;

      // Values must be quoted, as they are in inline templates once the browser has read them.
      if(unquoted != null)
        throw new Error(`Values must be quoted (at ${end - unquoted.length}).`);

      const written = match.groups?.value;
      // Decoded as the browser decodes an attribute's value (R11).
      const value = written == null ? null : decodeHTMLAttribute(written);

      cursor.advance(source.length);

      return {
        type: "attribute",
        key,
        value,
        source,
        start,
        end,
      };
    },
    function endTag(cursor) {
      if(cursor.mode != "default")
        return null;

      const match = cursor.check(/^<\/(?<tag>[A-Za-z][A-Za-z\d]*(?:-[A-Za-z\d]*)*)\s*>/);

      if(!match)
        return null;

      const start = cursor.index;
      const source = match[0];
      const end = start + source.length;
      const tag = regexGroup(match, "tag");

      cursor.advance(source.length);

      return {
        type: "endTag",
        tagName: tag,
        source,
        start,
        end,
      };
    },
  ];

  // Splits a template into tokens. Anything no reader claims becomes text.
  static exec(source: string, start = 0): TemplateToken[] {
    return new TemplateLexer(source, start).execute();
  }

  protected readonly readers;
  private notch;

  private constructor(source: string, start: number) {
    super(new Cursor<TemplateCursorMode>(source, start, "default"));

    this.notch = start;
    this.readers = TemplateLexer.readers;
  }

  // Unclaimed characters are text: step over them and let flush() collect the run.
  protected unclaimed() {
    if(this.cursor.mode != "default")
      throw new Error(`Invalid character at ${this.cursor.index}.`);

    this.cursor.advance();
  }

  // Before a token goes in, the text run in front of it goes in first.
  protected claimed(token: TemplateToken) {
    this.flush(token.start);

    this.notch = token.end;
  }

  protected finish() {
    this.flush(this.cursor.index);
  }

  // Emits whatever sits between the last token and `end` as a text token.
  private flush(end: number) {
    if(end <= this.notch)
      return;

    const source = this.cursor.source.slice(this.notch, end);

    // Decoded as the browser decodes text (R11); `source` stays as written.
    this.tokens.push({
      type: "text",
      content: decodeHTMLText(source),
      source,
      start: this.notch,
      end,
    });
  }
}
