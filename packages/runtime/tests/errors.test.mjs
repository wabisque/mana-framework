import { check } from "@mana-js/testing/check";
import { useDom } from "@mana-js/testing/dom";

useDom('<main id="app"></main>');

const warnings = [], errors = []; console.warn = m => warnings.push(m); console.error = (m, e) => errors.push(`${m} ${e?.message ?? ""}`);
const { createApp } = await import("@mana-js/runtime"); const { ParseError, ScriptParser, TemplateParser } = await import("@mana-js/parser");
const { lineAndColumn } = await import("@mana-js/parser/internal/source");
const caught = work => { try { work(); return null; } catch(error) { return error; } };

// ---------- Where a place is (F2) ----------
check("an offset as a line and column, both from 1", JSON.stringify(lineAndColumn("ab\ncd\nef", 4)) == '{"line":2,"column":2}' && JSON.stringify(lineAndColumn("ab", 0)) == '{"line":1,"column":1}');
check("\\r\\n and \\r are a line break each, as editors count them", JSON.stringify(lineAndColumn("ab\r\ncd\ref", 8)) == '{"line":3,"column":2}');
check("an offset past the end is the end", JSON.stringify(lineAndColumn("ab\nc", 99)) == '{"line":2,"column":2}');

// ---------- ParseError ----------
const bare = new ParseError("Expected </p> but found </div>", 12);
check("a ParseError is an Error, named so, with its description and position", bare instanceof Error && bare.name == "ParseError" && bare.description == "Expected </p> but found </div>" && bare.position == 12 && bare.line === null && bare.column === null && bare.message == "Expected </p> but found </div> (at 12).");
bare.locate("<div>\n  <p>\n</div>");
check("locate(): its line and column, in the message", bare.line == 3 && bare.column == 1 && bare.message == "Expected </p> but found </div> (line 3, column 1).", bare.message);
bare.locate("abcdefghijklmnop");
check("…only the first time", bare.line == 3 && bare.message.endsWith("(line 3, column 1)."));

// ---------- The parser's mistakes ----------
let error = caught(() => TemplateParser.exec("<div>\n  <p>\n</div>"));
check("a template's mistake is a ParseError, at its line and column in the template", error instanceof ParseError && error.message == "Expected </p> but found </div> (line 3, column 1)." && error.description == "Expected </p> but found </div>" && error.position == 12, error?.message);
error = caught(() => TemplateParser.exec("<div>\r\n  <p>\r\n</div>"));
check("…with \\r\\n line breaks too", error?.line == 3 && error.column == 1, error?.message);
error = caught(() => TemplateParser.exec("<ul>\n  <li>{{ total + }}</li>\n</ul>"));
check("an expression's mistake, at its place in the template", error instanceof ParseError && error.message == "Expected an expression (line 2, column 18)." && error.line == 2, error?.message);
error = caught(() => TemplateParser.exec('<p :title="a" :title="b">\n</p>'));
check("a directive's mistake", error?.message == "m-bind:title repeats m-bind:title earlier on the same tag (line 1, column 15).", error?.message);
error = caught(() => TemplateParser.exec("<p></p>\n<!-- unfinished"));
check("an unclosed comment, where it starts", error?.message == "Unclosed comment (line 2, column 1).", error?.message);
error = caught(() => TemplateParser.exec("ignored\nalso ignored\n<p>\n<b></p>", { start: 21 }));
check("a template parsed from a start: its place in the whole source", error?.line == 4 && error.column == 4 && error.description == "Expected </b> but found </p>", error?.message);
error = caught(() => ScriptParser.exec("a +\n  * b"));
check("an expression parsed on its own: its own line and column", error instanceof ParseError && error.line == 2 && error.column == 3, error?.message);
error = caught(() => TemplateParser.exec("<section>\n  <p>"));
check("a tag never closed: where it opens", error?.message == "<p> is never closed (line 2, column 3).", error?.message);

// ---------- At runtime ----------
error = caught(() => createApp({ template: "<form>\n  <input :value=\"name\">\n  </fieldset>\n</form>", setup: () => ({ name: "a" }) }).mount("#app"));
check("mounting a template with a mistake: where it is in the template", error instanceof ParseError && error.message == "Expected </form> but found </fieldset> (line 3, column 3).", error?.message);

check("no warnings or errors", !warnings.length && !errors.length, [...warnings, ...errors].join(" | "));
