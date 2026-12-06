import { check } from "@mana-js/testing/check";
import { useDom } from "@mana-js/testing/dom";

const w = useDom('<main id="app"></main>');

const warnings = [], errors = []; console.warn = m => warnings.push(m); console.error = (m, e) => errors.push(`${m} ${e?.message ?? ""}`);
const { createApp } = await import("@mana-js/runtime"); const { ref, reactive } = await import("@mana-js/reactivity"); const { TemplateParser } = await import("@mana-js/parser");
const RouterLinkStub = { props: { to: { type: String } }, template: `<a :href="to"><slot></slot></a>` }; const linked = C => createApp(C).component("RouterLink", RouterLinkStub);

const fire = (el, type = "click") => el.dispatchEvent(new w.Event(type, { bubbles: true, cancelable: true }));
const mount = C => { warnings.length = 0; errors.length = 0; const app = linked(C); app.mount("#app"); return app; };
const $ = s => document.querySelector("#app " + s), html = () => document.querySelector("#app").innerHTML.replace(/\s+/g, " ").trim();
const err = src => { try { TemplateParser.exec(src); return "ok"; } catch(e) { return e.message; } };
// parsing
check("<slot> and <template> are artefacts", TemplateParser.exec(`<slot></slot><template></template>`).nodes.map(n => n.type).join() == "artefact,artefact");
check("<template #name> outside a component's tag is an error", err(`<div><template #a>x</template></div>`).includes("must be directly inside a component's tag"), err(`<div><template #a>x</template></div>`));
check("m-slot isn't allowed on an element", err(`<div #a></div>`).includes("isn't supported on <div>"), err(`<div #a></div>`));
check("m-slot:name on a component's own tag isn't allowed", err(`<Card #a="p"></Card>`).includes("can't take an argument"), err(`<Card #a="p"></Card>`));
check("slot props must be a name", err(`<Card><template #a="p.q"></template></Card>`).includes("doesn't match its definition"));
// default and named slots, fallback
{ const title = ref("Hello"), count = ref(1), show = ref(true);
  const Card = { setup() { return { inner: "card-scope" }; }, template: `<section class="card"><header><slot name="header">Default header</slot></header><div class="body"><slot></slot></div><footer><slot name="footer"><em>no footer</em></slot></footer></section>` };
  const C = { components: { Card }, setup() { return { title, count, show, inner: "parent-scope" }; },
    template: `<Card class="c"><template #header><h2>{{ title }}</h2></template><p>{{ inner }} {{ count }}</p><b m-if="show">shown</b></Card>` };
  const app = mount(C);
  check("named slot content goes where its <slot> is", $("header h2")?.textContent == "Hello", html());
  check("loose children are the default slot", $(".body p")?.textContent == "parent-scope 1" && !!$(".body b"));
  check("content is evaluated in the parent's scope", $(".body p").textContent.startsWith("parent-scope"));
  check("a slot with no content shows its fallback", $("footer em")?.textContent == "no footer");
  title.value = "Changed"; count.value = 2; show.value = false;
  check("slot content stays live, m-if included", $("header h2").textContent == "Changed" && $(".body p").textContent == "parent-scope 2" && !$(".body b"));
  check("fallthrough still reaches the root", $("section").classList.contains("c"));
  check("no warnings", warnings.length == 0, warnings.join(" | "));
  app.unmount(); }
// scoped slots
{ const rows = ref(["a", "b"]), active = ref("a");
  const List = { setup() { return { rows, active }; }, template: `<ul><li><slot name="item" :value="rows[0]" :selected="active === rows[0]" index="0"></slot></li><li><slot name="item" :value="rows[1]" :selected="active === rows[1]" index="1"></slot></li></ul>` };
  const C = { components: { List }, template: `<List><template #item="slot">{{ slot.index }}:{{ slot.value }}{{ slot.selected ? '*' : '' }}</template></List>` };
  const app = mount(C);
  check("scoped slot props reach the content", [...document.querySelectorAll("#app li")].map(li => li.textContent).join("|") == "0:a*|1:b", html());
  active.value = "b"; rows.value = ["x", "b"];
  check("and follow the component's state", [...document.querySelectorAll("#app li")].map(li => li.textContent).join("|") == "0:x|1:b*", html());
  app.unmount(); }
{ const Box = { setup() { return { size: ref(3) }; }, template: `<div><slot :size="size"></slot></div>` };
  const C = { components: { Box }, template: `<Box m-slot="box">size {{ box.size }}</Box>` };
  const app = mount(C);
  check("m-slot on the component's tag names the default slot's props", $("div").textContent == "size 3", html());
  app.unmount(); }
// $slots and setup's slots, <template> fragments
{ let seen;
  const Field = { setup(_p, { slots }) { seen = slots; return {}; }, template: `<div><span m-if="$slots.action" class="has">yes</span><slot name="action"></slot></div>` };
  const C = { components: { Field }, setup() { return { on: ref(true) }; }, template: `<Field><template #action><a>link</a></template></Field><Field></Field><template m-if="on"><i>1</i><i>2</i></template>` };
  const app = mount(C);
  check("$slots says which slots have content", document.querySelectorAll("#app .has").length == 1 && seen.action === undefined && Object.isFrozen(seen), html());
  check("a <template> renders its children with no element of its own", document.querySelectorAll("#app > i").length == 2, html());
  app.unmount(); }
// nested: slot content containing another component with slots
{ const Inner = { template: `<b><slot>inner fallback</slot></b>` };
  const Outer = { components: { Inner }, template: `<div><Inner><slot>outer fallback</slot></Inner></div>` };
  const C = { components: { Outer }, template: `<Outer>from app</Outer>` };
  const app = mount(C);
  check("a slot passed through to an inner component", $("b").textContent == "from app", html());
  app.unmount(); }
// duplicate and mixed content warnings
{ const K = { template: `<div><slot></slot></div>` };
  const C = { components: { K }, template: `<K><template #default>a</template>loose</K><K><template #x>1</template><template #x>2</template></K>` };
  const app = mount(C);
  check("content outside <template #default> warns and is ignored", warnings.some(w => w.includes("has a <Template #default>, so the content outside it is ignored")) && $("div").textContent == "a", warnings.join(" | "));
  check("giving a slot content twice warns", warnings.some(w => w.includes(`The "x" slot is given content twice`)));
  app.unmount(); }
// the sign-in page: Forgot password? in the label row
{ const fs = await import("node:fs"); const { default: Button } = await import("./fixtures/Button.ts"); const { default: TextField } = await import("./fixtures/TextField.ts"); const { default: AppLogo } = await import("./fixtures/AppLogo.ts");
  const appTemplate = fs.readFileSync(new URL("./fixtures/SignIn.ts", import.meta.url), "utf8").match(/\/\* HTML \*\/\s*`([\s\S]*?)`/)[1];
  const App = { components: { AppLogo, Button, TextField }, setup() { return { email: ref(""), password: ref(""), errors: reactive({}), serverError: ref(null), submitting: ref(false), submit() {} }; }, template: appTemplate };
  const app = mount(App); const rows = document.querySelectorAll("#app .label-row");
  check("App: both fields have a label row; only the password one has the link", rows.length == 2 && !rows[0].querySelector("a") && rows[1].querySelector("a.link")?.textContent == "Forgot password?", [...rows].map(r => r.outerHTML).join(" "));
  check("App: no warnings", warnings.length == 0, warnings.join(" | "));
  app.unmount(); }
