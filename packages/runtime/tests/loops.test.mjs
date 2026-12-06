import { check } from "@mana-js/testing/check";
import { useDom } from "@mana-js/testing/dom";

const w = useDom('<main id="app"></main>');

const warnings = [], errors = []; console.warn = m => warnings.push(m); console.error = (m, e) => errors.push(`${m} ${e?.message ?? ""}`);
const { createApp } = await import("@mana-js/runtime"); const { ref, reactive, effect, computed } = await import("@mana-js/reactivity"); const { ScriptParser, TemplateParser } = await import("@mana-js/parser");

const fire = (el, type = "click") => el.dispatchEvent(new w.Event(type, { bubbles: true, cancelable: true }));
const mount = C => { warnings.length = 0; errors.length = 0; const app = createApp(C); app.mount("#app"); return app; };
const $$ = s => [...document.querySelectorAll("#app " + s)], text = s => $$(s).map(e => e.textContent).join("|");
const iter = code => ScriptParser.exec(`"${code}"`, { start: 1, terminator: '"', syntax: "iteration" }).node;
const err = code => { try { iter(code); return "ok"; } catch(e) { return e.message; } };
// ---- reactive arrays, Maps and Sets
{ const list = reactive([1, 2]); let seen, runs = 0;
  effect(() => { runs++; seen = list.map(n => n * 10).join(); });
  list.push(3); check("push reaches a reader once", seen == "10,20,30" && runs == 2, `${seen} runs ${runs}`);
  list[0] = 5; check("index write", seen == "50,20,30");
  list.splice(1, 1); check("splice", seen == "50,30" && list.length == 2);
  list.length = 0; check("length = 0", seen == "");
  list.push(1, 2, 3); list.reverse(); check("reverse", seen == "30,20,10");
  let len; effect(() => { len = list.length; }); list.pop(); check("length readers hear pop", len == 2);
  let pushes = 0; effect(() => { pushes++; if(pushes < 5) list.push(9); }); check("an effect that pushes doesn't depend on length (no loop)", pushes == 1, `pushes ${pushes}`);
  const obj = { id: 1 }; const objs = reactive([obj]); check("includes finds a raw object", objs.includes(obj) && objs.indexOf(obj) == 0);
  const nested = reactive({ rows: [{ n: 1 }] }); let first; effect(() => { first = nested.rows[0].n; }); nested.rows[0].n = 2; check("nested objects in arrays are reactive", first == 2);
  const holder = ref([1]); let total; effect(() => { total = holder.value.length; }); holder.value.push(2); check("a ref's array is reactive", total == 2); }
{ const map = reactive(new Map([["a", 1]])); let got, size, keys;
  effect(() => { got = map.get("a"); }); effect(() => { size = map.size; }); effect(() => { keys = [...map.keys()].join(); });
  map.set("a", 2); check("Map get hears set", got == 2);
  map.set("b", 3); check("Map size and keys hear a new key", size == 2 && keys == "a,b");
  map.delete("a"); check("…and delete", got === undefined && size == 1 && keys == "b");
  map.clear(); check("…and clear", size == 0 && keys == "");
  const set = reactive(new Set()); let has, count; effect(() => { has = set.has("x"); }); effect(() => { count = [...set].length; });
  set.add("x"); check("Set has and iteration", has === true && count == 1);
  set.add("x"); set.delete("x"); check("Set delete", has === false && count == 0);
  const m2 = reactive(new Map([["k", { n: 1 }]])); let n; effect(() => { n = m2.get("k").n; }); m2.get("k").n = 5; check("Map values come out reactive", n == 5);
  let each = []; m2.forEach((v, k) => each.push(k)); check("forEach works", each.join() == "k"); }
// ---- parsing m-for
check("item in list", iter("item in items").aliases.map(a => a.name).join() == "item" && iter("item in items").iterable.source == "items");
check("(item, index) of list", iter("(item, index) of items").aliases.length == 2);
check("(value, key, index) in object.prop", iter("(value, key, index) in user.settings").iterable.type == "member");
check("an expression after in", iter("n in limit + 1").iterable.type == "binary");
check("too many names", err("(a, b, c, d) in x").includes("at most three"), err("(a, b, c, d) in x"));
check("a name twice", err("(a, a) in x").includes("already a name"));
check("no in", err("item items").includes(`Expected "in" or "of"`), err("item items"));
check("nothing after in", err("item in").includes("Expected an expression"), err("item in"));
check("only an expression", err("items").includes(`m-for needs "item in list"`), err("items"));
check("m-for takes no argument", (() => { try { TemplateParser.exec(`<li m-for:x="a in b"></li>`); return false; } catch(e) { return e.message.includes("doesn't match"); } })());
// ---- rendering
{ const todos = reactive([{ id: 1, text: "a", done: false }, { id: 2, text: "b", done: true }]), filter = ref("all");
  const C = { setup() { return { todos, filter, remove: id => todos.splice(todos.findIndex(t => t.id == id), 1) }; },
    template: `<ul><li m-for="(todo, index) in todos" :key="todo.id" :class="{ done: todo.done }"><input m-model="todo.text">{{ index }}:{{ todo.text }}<button @click="remove(todo.id)">x</button></li></ul><p>{{ todos.length }} left</p>` };
  const app = mount(C);
  check("one row per item, with index", text("li") == "0:ax|1:bx", text("li"));
  check(":key and key don't reach the element", !$$("li")[0].hasAttribute("key"));
  const firstLi = $$("li")[0], firstInput = $$("input")[0];
  todos[0].text = "A"; check("a row follows its item", text("li") == "0:Ax|1:bx" && $$("li")[0] === firstLi);
  todos.push({ id: 3, text: "c", done: false }); check("push adds a row, keeping the others", text("li") == "0:Ax|1:bx|2:cx" && $$("li")[0] === firstLi);
  todos.reverse(); check("reverse reorders, but rows are rebuilt when their index changes", text("li") == "0:cx|1:bx|2:Ax");
  fire($$("button")[1]); check("a listener in a row removes its item", text("li") == "0:cx|1:Ax" && document.querySelector("#app p").textContent == "2 left", text("li"));
  todos.splice(0, todos.length); check("emptying the list removes every row", $$("li").length == 0 && document.querySelector("#app ul").childNodes.length == 1);
  app.unmount(); }
{ const rows = reactive([{ id: "x", n: 1 }, { id: "y", n: 2 }]);
  const C = { setup() { return { rows }; }, template: `<div><input m-for="row in rows" :key="row.id" m-model="row.n"></div>` };
  const app = mount(C); const [ix, iy] = $$("input"); ix.value = "typed";
  rows.reverse(); check("keyed rows without an index move: the same elements, swapped", $$("input")[0] === iy && $$("input")[1] === ix && ix.value == "typed");
  app.unmount(); }
{ const C = { setup() { return { n: ref(3), map: reactive(new Map([["a", 1], ["b", 2]])), obj: { x: 1, y: 2 }, set: reactive(new Set(["p"])), word: "hi" }; },
    template: `<p class="n"><i m-for="i in n">{{ i }}</i></p><p class="map"><i m-for="(v, k, idx) in map">{{ k }}={{ v }}@{{ idx }}</i></p><p class="obj"><i m-for="(v, k) in obj">{{ k }}{{ v }}</i></p><p class="set"><i m-for="s in set">{{ s }}</i></p><p class="str"><i m-for="c of word">{{ c }}</i></p>` };
  const app = mount(C);
  check("a number gives 1..n", text(".n i") == "1|2|3");
  check("a Map gives (value, key, index)", text(".map i") == "a=1@0|b=2@1", text(".map i"));
  check("an object gives (value, key)", text(".obj i") == "x1|y2");
  check("a Set and a string", text(".set i") == "p" && text(".str i") == "h|i");
  app.unmount(); }
{ const show = ref(true), list = ref(["a", "b"]);
  const C = { setup() { return { show, list }; }, template: `<div><template m-for="x in list"><b>{{ x }}</b><i>,</i></template><span m-if="show" m-for="x in list">{{ x }}</span><em m-else>none</em></div>` };
  const app = mount(C);
  check("<template m-for> repeats a group", $$("b").length == 2 && $$("i").length == 2 && $$("div > *")[0].tagName == "B");
  check("m-if with m-for: the branch first, then the rows", text("span") == "a|b");
  show.value = false; check("…and the else branch", $$("span").length == 0 && text("em") == "none");
  list.value = ["z"]; show.value = true; check("replacing a ref's array", text("span") == "z" && text("b") == "z");
  app.unmount(); }
{ const items = ref([{ label: "one" }, { label: "two" }]);
  const Item = { props: { label: { type: String } }, emits: ["pick"], template: `<li @click="$emit('pick', label)">{{ label }}</li>` };
  const picked = [];
  const C = { components: { Item }, setup() { return { items, picked }; }, template: `<ul><Item m-for="item in items" :label="item.label" class="row" @pick="picked.push($event)" /></ul>` };
  const app = mount(C);
  check("components in a loop, with props, fallthrough and events", text("li.row") == "one|two" && (fire($$("li")[1]), picked.join() == "two"));
  app.unmount(); }
{ const C = { setup() { return { items: [1, 1] }; }, template: `<i m-for="x in items" :key="x">{{ x }}</i>` };
  const app = mount(C); check("duplicate keys warn", warnings.some(w => w.includes("have the key 1")), warnings.join(" | "));
  app.unmount();
  const D = { setup() { return { bad: true }; }, template: `<i m-for="x in bad">{{ x }}</i>` };
  const d = mount(D); check("looping over a boolean is reported", errors.some(e => e.includes("Can't loop over boolean")), errors.join(" | "));
  d.unmount();
  const L = { template: `<li m-for="x in 2">{{ x }}</li>` };
  const E = { components: { L }, template: `<L id="a" />` }; const e = mount(E);
  check("an m-for root counts as several roots for fallthrough", warnings.some(w => w.includes("has no single root")), warnings.join(" | "));
  e.unmount(); }
{ const options = ref(["a"]), choice = ref("b");
  const C = { setup() { return { options, choice }; }, template: `<select m-model="choice"><option m-for="o in options" :value="o">{{ o }}</option></select>` };
  const app = mount(C); const select = document.querySelector("#app select");
  check("a select whose value isn't among its options yet shows nothing", select.value === "" || select.value === "a", select.value);
  options.value = ["a", "b"]; await new Promise(r => setTimeout(r, 0));
  check("once the options arrive, the select shows the model's value", select.value == "b", select.value);
  app.unmount(); }
