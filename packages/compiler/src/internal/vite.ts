import type {
  CompiledFile,
  ManaVitePlugin,
} from "#compiler";
import { CompileError } from "#compiler";
import {
  compile,
  componentModule,
  filePart,
  partSource,
} from "#internal/compiler";

// The Vite plugin for `.mana` files (F5): `plugins: [mana()]` in `vite.config.ts`. A file becomes a module
// whose script's definition gets its template and mark (componentModule()); its script and styles are
// modules of their own, which Vite treats as the TypeScript and CSS they are. It reads no files itself. A mistake fails the build,
// and in development Vite's overlay shows it at its file, line and column. Saving a file (F6): when only
// its styles changed, they update in place; anything else reloads the page.
export function mana(): ManaVitePlugin {
  // The project's root: a file's mark comes from its path from there (F3), the same on every machine.
  let root = "";
  // Each file as last compiled, by its path, for telling a change of style apart.
  const files = new Map<string, CompiledFile>();

  return {
    name: "mana",
    enforce: "pre",
    configResolved(config) {
      root = config.root;
    },
    // The file and each of its parts: Vite reads a part's id as the file it names (`Card.mana`), so each
    // arrives here as the file's text and is compiled to what it serves.
    transform(code, id) {
      const [path = "", query = ""] = id.split("?");

      if(!path.endsWith(".mana"))
        return null;

      try {
        const compiled = compile(code, { file: fromRoot(root, path) });
        const part = filePart(query);

        if(part)
          return partSource(compiled, part);

        files.set(path, compiled);

        return componentModule(compiled);
      } catch(error) {
        // As Vite reads a plugin's mistakes: where it is, for the overlay.
        if(error instanceof CompileError) {
          throw Object.assign(new Error(error.message), {
            id: path,
            loc: {
              file: path,
              line: error.line,
              column: error.column,
            },
          });
        }

        throw error;
      }
    },
    async handleHotUpdate(context) {
      if(!context.file.endsWith(".mana"))
        return undefined;

      const before = files.get(context.file);
      let after: CompiledFile;

      try {
        after = compile(await context.read(), { file: fromRoot(root, context.file) });
      } catch {
        // The reload shows the mistake, as the file's module is compiled again.
        return undefined;
      }

      // Only its styles changed: they update in place, as CSS does in Vite (F6).
      if(before && sameButStyles(before, after)) {
        files.set(context.file, after);

        return context.modules.filter(module => module.id != null && filePart(module.id.split("?")[1] ?? "")?.type == "style");
      }

      return undefined;
    },
  };
}

// Whether two versions of a file differ in their styles' CSS at most: the same template, script and
// mark, and as many styles.
function sameButStyles(before: CompiledFile, after: CompiledFile) {
  return before.template == after.template
    && before.mark == after.mark
    && before.script?.source == after.script?.source
    && before.script?.lang == after.script?.lang
    && before.setup?.source == after.setup?.source
    && before.setup?.lang == after.setup?.lang
    && before.styles.length == after.styles.length;
}

// A file's path from the project's root, as its mark is worked out from (F3).
function fromRoot(root: string, path: string) {
  return path.startsWith(`${root}/`) ? path.slice(root.length + 1) : path;
}
