// The development build (N4): Mana's warnings, and its console tools (`__MANA__`), are on. The package's
// `#mode` import gives this file unless the build asks for the `production` condition, as Vite's
// `vite build` does. Typed as a boolean, not as `true`, so code written for either build type-checks.
export const DEVELOPMENT: boolean = true;
