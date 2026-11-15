// The production build (N4), for a build that asks for the `production` condition: no warnings and no
// console tools. Code behind `if(DEVELOPMENT)` is then dead, and a bundler leaves it out. Errors from an
// app's own code (a handler, a hook, a navigation) are still reported.
export const DEVELOPMENT: boolean = false;
