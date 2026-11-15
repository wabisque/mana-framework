// The files for using Mana without a bundler (N3): one ES module and one script that puts `Mana` on
// `window`, each in a development build (readable, with warnings and the console tools) and a production
// one (`.prod.js`, minified, without them, N4). Made from the compiled package (`build/index.js`), so
// they hold exactly what `import ... from "@mana-js/mana"` gives; the compiler and the Vite plugin, for
// build tools, aren't in them. No source maps: the package doesn't ship them (N1), and the development
// files are readable as they are.
import type { RolldownOptions } from "rolldown";

const BUILDS = [
  { mode: "development", suffix: "", minify: false },
  { mode: "production", suffix: ".prod", minify: true },
];

const config: RolldownOptions[] = BUILDS.map(({ mode, suffix, minify }) => ({
  input: "build/index.js",
  logLevel: "warn",
  resolve: {
    // `#mode` picks the build by its condition, as an app's bundler would.
    conditionNames: [mode, "browser", "import", "default"],
  },
  output: [
    {
      file: `dist/mana.esm${suffix}.js`,
      format: "esm",
      minify,
    },
    {
      file: `dist/mana.global${suffix}.js`,
      format: "iife",
      name: "Mana",
      minify,
    },
  ],
}));

export default config;
