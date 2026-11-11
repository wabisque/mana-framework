// What a `.mana` file's module is, for TypeScript (F5): `"types": ["@ighx/mana/client"]` in a project's
// tsconfig. A component; which props it takes waits for `mana-tsc` (F4).
declare module "*.mana" {
  import type { Component } from "#core";

  const component: Component;

  export default component;
}
