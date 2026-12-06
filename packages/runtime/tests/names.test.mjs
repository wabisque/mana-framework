// provide() and inject() by name (C20), as by a key: what a component provides, its descendants inject;
// what the app provides, everyone does. And useModel() (F14): a model prop as a value that can be written.
import { check } from "@mana-js/testing/check";
import { useDom } from "@mana-js/testing/dom";

const w = useDom('<main id="app"></main><main id="two"></main>');
const warnings = []; console.warn = m => warnings.push(m);
const { createApp, inject, injectionKey, provide, useModel } = await import("@mana-js/runtime");
const { ref } = await import("@mana-js/reactivity");

const seen = {};
const Leaf = { setup() { Object.assign(seen, { theme: inject("theme"), app: inject("appName"), missing: inject("nothing", "fallback"), keyed: inject(injectionKey("theme"), "a key's own") }); return {}; }, template: "<i></i>" };
const Branch = { components: { Leaf }, setup() { provide("theme", "dark"); return {}; }, template: "<Leaf />" };
createApp({ components: { Branch }, template: "<Branch />" }).provide("appName", "Ledger").mount("#app");
check("a name provided by a component reaches its descendants; by the app, every component", seen.theme == "dark" && seen.app == "Ledger", JSON.stringify(seen));
check("…nothing provided gives the fallback, and a key of the same description is another", seen.missing == "fallback" && seen.keyed == "a key's own", JSON.stringify(seen));
check("no warnings", warnings.length == 0, warnings.join(" | "));

// ---------- useModel() ----------
const value = ref("start");
let model;
const Field = { props: { modelValue: { type: String, model: true }, plain: { type: String } }, setup(props) { model = useModel(props, "modelValue"); return { model, plain: useModel(props, "plain") }; }, template: `<input m-model="model"><b>{{ model }}</b>` };
createApp({ components: { Field }, setup() { return { value }; }, template: `<Field m-model="value" plain="x" />` }).mount("#two");
const input = w.document.querySelector("#two input");
check("useModel(): reads the model prop", model.value == "start" && input.value == "start");
input.value = "typed"; input.dispatchEvent(new w.Event("input"));
await Promise.resolve();
check("…a template writing it writes the parent's value", value.value == "typed" && w.document.querySelector("#two b").textContent == "typed", value.value);
model.value = "set";
await Promise.resolve();
check("…and so does setup()", value.value == "set" && input.value == "set");
value.value = "parent";
await Promise.resolve();
check("…and it follows the parent's", model.value == "parent" && input.value == "parent");
let plainModel;
createApp({ components: { Other: { props: { label: { type: String } }, setup(props) { plainModel = useModel(props, "label"); return {}; }, template: "<i></i>" } }, template: `<Other label="x" />` }).mount(w.document.body.appendChild(w.document.createElement("div")));
plainModel.value = "y";
check("…a prop that isn't a model's can't be written: a warning, and it stays", plainModel.value == "x" && warnings.some(warning => String(warning).includes('useModel(): "label" can\'t be written')), warnings.join(" | "));
