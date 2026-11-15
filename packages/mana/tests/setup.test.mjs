import { check } from "@mana-js/testing/check";
import { useDom } from "@mana-js/testing/dom";

const w = useDom('<main id="app"></main><main id="two"></main>');

const warnings = []; console.warn = m => warnings.push(m);
const M = await import("@mana-js/mana");
const { createApp, ref, reactive, effect, Renderer } = M;

const scopes = []; const exec = Renderer.exec; Renderer.exec = function(t, s, ...rest) { if(typeof t == "string") scopes.push(s); return exec.call(this, t, s, ...rest); };
const rootRender = Renderer.root; Renderer.root = function(t, s, ...rest) { scopes.push(s); return rootRender.call(this, t, s, ...rest); };

// App.ts's setup, as written
function signIn(_e, p) { return new Promise((res, rej) => setTimeout(() => p == "password" ? res() : rej(new Error("x")), 20)); }
const App = { setup() {
  const email = ref(""), password = ref(""), errors = reactive({}), serverError = ref(null), submitting = ref(false);
  async function submit() { errors.email = email.value ? undefined : "Enter your email."; errors.password = password.value ? undefined : "Enter your password."; if(errors.email || errors.password) return;
    submitting.value = true; serverError.value = null; try { await signIn(email.value, password.value); } catch { serverError.value = "Wrong email or password."; } finally { submitting.value = false; } }
  return { email, password, errors, serverError, submitting, submit }; }, template: `<p>{{ serverError }}</p>` };
let calls = 0; const counted = { ...App, setup() { calls++; return App.setup(); } };
const app = createApp(counted); app.mount("#app");
const root = scopes.at(-1);
check("setup runs once", calls == 1);
check("bindings reach the template's render scope", ["email","password","errors","serverError","submitting","submit"].every(k => k in root.environment.bindings), Object.keys(root.environment.bindings).join(","));
check("refs stay refs in the bindings", M.isRef(root.environment.bindings.submitting) && M.isReactive(root.environment.bindings.errors));
await root.environment.bindings.submit(); check("submit() works against its own bindings", root.environment.bindings.errors.email == "Enter your email.");

// ownership: effects from setup are disposed on unmount
{ const count = ref(0); let runs = 0; const C = { setup() { effect(() => { runs++; count.value; }); return {}; }, template: "<i></i>" };
  const a = createApp(C); a.mount("#two"); count.value = 1; const before = runs; a.unmount(); count.value = 2;
  check("an effect created in setup() runs while mounted and stops on unmount", before == 2 && runs == 2 && count.observers.size == 0, `runs ${before} -> ${runs}`); }
// child components' scopes belong to the parent's
{ const count = ref(0); let childRuns = 0; const Child = { setup() { effect(() => { childRuns++; count.value; }); return {}; }, template: "<b></b>" };
  const Parent = { components: { Child }, setup() { return {}; }, template: "<div><Child /><Child /></div>" };
  const a = createApp(Parent); a.mount("#two"); count.value = 1; const before = childRuns; a.unmount(); count.value = 2;
  check("child components' effects stop when the parent unmounts", before == 4 && childRuns == 4 && count.observers.size == 0, `runs ${before} -> ${childRuns}`); }
// untracked construction
{ const show = ref(true), inner = ref(0); let outerRuns = 0; const C = { setup() { inner.value; return {}; }, template: "<i></i>" };
  effect(() => { outerRuns++; show.value; new M.ComponentEntity(C, { globals: new Map() }); }); inner.value = 1;
  check("a component built inside an effect doesn't make that effect depend on what setup() read", outerRuns == 1, `outer ran ${outerRuns}`); }
// edge cases
{ const a = createApp({ template: "<i></i>" }); a.mount("#two"); check("no setup(): empty bindings", Object.keys(scopes.at(-1).environment.bindings).length == 0); a.unmount(); }
{ let message = ""; try { createApp({ setup() { return 5; }, template: "<i></i>" }).mount("#two"); } catch(e) { message = e.message; } check("setup() returning a non-object throws", message.includes("must return an object"), message); }
check("no warnings", warnings.length == 0, JSON.stringify(warnings));
