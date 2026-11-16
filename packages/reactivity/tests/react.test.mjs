import { check } from "@mana-js/testing/check";

const { Ref, Computed, Effect, Scope, ref, computed, effect, batch, untrack, reactive, isRef, isReactive } = await import("@mana-js/reactivity");


// ---- the five cases from the old draft
{ const a = ref(1); const b = computed(() => a.value * 2); const c = computed(() => a.value * 3); const seen = [];
  effect(() => seen.push(`${b.value}/${c.value}`)); a.value = 2;
  check("1 diamond: no glitch, one run per change", JSON.stringify(seen) == '["2/3","4/6"]', JSON.stringify(seen)); }
{ const first = ref("a"), last = ref("b"); let runs = 0; effect(() => { runs++; first.value + last.value; });
  first.value = "x"; last.value = "y"; const unbatched = runs; batch(() => { first.value = "p"; last.value = "q"; });
  check("2 writes: unbatched run each; batched run once", unbatched == 3 && runs == 4, `unbatched ${unbatched}, after batch ${runs}`); }
{ const show = ref(true), detail = ref("d"); let runs = 0; effect(() => { runs++; if(show.value) detail.value; });
  show.value = false; const before = runs; detail.value = "changed";
  check("3 hidden branch no longer triggers", runs == before, `${before} -> ${runs}`); }
{ const count = ref(0); effect(() => { if(count.value < 3) count.value++; });
  check("4 effect writing what it reads re-runs until settled", count.value == 3, `count ${count.value}`); }
{ const s = ref(0); let runs = 0; const e = effect(() => { runs++; s.value; }); e.dispose();
  check("5 dispose unsubscribes at once", s.observers.size == 0, `observers ${s.observers.size}`); s.value = 1; check("5b disposed effect doesn't run", runs == 1); }

// ---- computed
{ let calls = 0; const a = ref(1); const c = computed(() => { calls++; return a.value + 1; });
  check("computed is lazy (no call before read)", calls == 0); c.value; c.value; check("computed caches", calls == 1);
  a.value = 5; check("write only marks stale", calls == 1); check("recomputes on read", c.value == 6 && calls == 2); }
{ const a = ref(1); const parity = computed(() => a.value % 2); let runs = 0; effect(() => { runs++; parity.value; });
  a.value = 3; check("unchanged computed result skips the effect", runs == 1, `runs ${runs}`); a.value = 4; check("changed result runs it", runs == 2); }
{ const a = ref(1); const c1 = computed(() => a.value * 2); const c2 = computed(() => c1.value + 1); const c3 = computed(() => c2.value * 10);
  let last; effect(() => { last = c3.value; }); a.value = 2; check("computed chain", last == 50, `last ${last}`); }
{ let self; self = computed(() => self.value + 1); let message = ""; try { self.value; } catch(e) { message = e.message; }
  check("self-dependent computed throws", message.includes("depends on itself"), message); }

// ---- effects
{ const a = ref(0); let message = ""; try { effect(() => { a.value = a.value + 1; }); } catch(e) { message = e.message; }
  check("infinite loop is stopped", message.includes("stopped after"), message); }
{ const a = ref(1), b = ref(1); let runs = 0; effect(() => { runs++; untrack(() => b.value); a.value; }); b.value = 2;
  check("untrack: untracked read doesn't trigger", runs == 1); }
{ const a = ref(0); const log = []; const outer = effect(() => { log.push("outer " + a.value); if(a.value == 1) inner.dispose(); }); const inner = effect(() => log.push("inner " + a.value));
  a.value = 1; check("disposing a queued effect mid-flush skips it", JSON.stringify(log) == '["outer 0","inner 0","outer 1"]', JSON.stringify(log)); }
{ const a = ref(1); const order = []; effect(() => order.push("x" + a.value)); effect(() => order.push("y" + a.value)); a.value = 2;
  check("effects run in the order they were marked", JSON.stringify(order) == '["x1","y1","x2","y2"]', JSON.stringify(order)); }

// ---- scopes
{ const a = ref(0); let runs = 0; const scope = new Scope(); scope.run(() => { effect(() => { runs++; a.value; }); computed(() => a.value).value; });
  const subscribed = a.observers.size; scope.dispose(); a.value = 1;
  check("disposing a scope disposes its effects and computed values", subscribed == 2 && a.observers.size == 0 && runs == 1, `subscribed ${subscribed}, after ${a.observers.size}`); }
{ const a = ref(0); const outer = new Scope(); let inner; outer.run(() => { inner = new Scope(); inner.run(() => effect(() => a.value)); });
  outer.dispose(); check("inner scopes are disposed with their parent", a.observers.size == 0); }

// ---- reactive objects
{ const errors = reactive({}); const seen = []; effect(() => seen.push(errors.email ?? "-")); errors.email = "Enter your email."; errors.password = "x";
  check("reactive: new key read before it existed", JSON.stringify(seen) == '["-","Enter your email."]', JSON.stringify(seen)); }
{ const state = reactive({ user: { name: "a" } }); const seen = []; effect(() => seen.push(state.user.name)); state.user.name = "b"; state.user = { name: "c" }; state.user.name = "d";
  check("reactive: nested objects", JSON.stringify(seen) == '["a","b","c","d"]', JSON.stringify(seen)); }
{ const o = { a: 1 }; check("reactive: same object, same proxy", reactive(o) === reactive(o) && reactive(reactive(o)) === reactive(o)); const r = reactive({ x: {} }); check("reactive: nested identity stable", r.x === r.x); }
{ const o = reactive({ a: 1 }); const keys = []; effect(() => keys.push(Object.keys(o).join(","))); o.b = 2; delete o.a; o.b = 3;
  check("reactive: key list hears adds and deletes, not value changes", JSON.stringify(keys) == '["a","a,b","b"]', JSON.stringify(keys)); }
{ const o = reactive({}); const seen = []; effect(() => seen.push("a" in o)); o.a = 1; check("reactive: `in`", JSON.stringify(seen) == "[false,true]", JSON.stringify(seen)); }
{ const o = reactive({ a: 1 }); let runs = 0; effect(() => { runs++; o.a; }); o.a = 1; check("reactive: same value doesn't notify", runs == 1); }
{ let message = ""; try { reactive(new Date()); } catch(e) { message = e.message; } check("reactive: arrays, Maps and Sets are accepted since R7; other objects aren't", Array.isArray(reactive([])) && message.includes("plain objects, arrays, Maps and Sets"), message); }
{ const r = ref({ a: 1 }); const seen = []; effect(() => seen.push(r.value.a)); r.value.a = 2; r.value = { a: 3 };
  check("ref of an object is deep", JSON.stringify(seen) == "[1,2,3]" && isReactive(r.value), JSON.stringify(seen)); }
check("isRef", isRef(ref(1)) && isRef(computed(() => 1)) && !isRef({ value: 1 }));

// ---- App.ts's setup, driven by hand
{ const email = ref(""), password = ref(""), errors = reactive({}), serverError = ref(null), submitting = ref(false);
  const signIn = (e, p) => new Promise((resolve, reject) => setTimeout(() => p == "secret" ? resolve() : reject(new Error("no")), 5));
  async function submit() {
    errors.email = email.value ? undefined : "Enter your email."; errors.password = password.value ? undefined : "Enter your password.";
    if(errors.email || errors.password) return;
    submitting.value = true; serverError.value = null;
    try { await signIn(email.value, password.value); } catch { serverError.value = "Wrong email or password."; } finally { submitting.value = false; }
  }
  const label = []; const alert = []; const field = [];
  effect(() => label.push(submitting.value ? "Signing in…" : "Sign in"));
  effect(() => alert.push(serverError.value ?? "(hidden)"));
  effect(() => field.push(errors.email ?? "(ok)"));
  await batch(() => submit());
  check("submit with empty fields shows errors", errors.email == "Enter your email." && field.at(-1) == "Enter your email.");
  email.value = "a@b.c"; password.value = "wrong"; const run = batch(() => submit());
  check("while signing in, the label changes", label.at(-1) == "Signing in…", JSON.stringify(label)); await run;
  check("wrong password: alert shown, label back", alert.at(-1) == "Wrong email or password." && label.at(-1) == "Sign in", JSON.stringify({ label, alert }));
  check("field error cleared", field.at(-1) == "(ok)", JSON.stringify(field)); }

// ---------- A computed value that can be written (F14) ----------
{
  const { WritableComputed } = await import("@mana-js/reactivity");
  const first = ref("Ama"), last = ref("Mensah");
  const full = computed({ get: () => `${first.value} ${last.value}`, set: value => batch(() => { [first.value, last.value] = value.split(" "); }) });
  const seen = [];
  effect(() => seen.push(full.value));
  full.value = "Kofi Boateng";
  check("computed({ get, set }): reads as computed() does, and writing it calls its setter", first.value == "Kofi" && last.value == "Boateng" && full.value == "Kofi Boateng" && seen.join() == "Ama Mensah,Kofi Boateng", seen.join());
  check("…a WritableComputed, which is a Computed too", full instanceof WritableComputed && isRef(full));
}
