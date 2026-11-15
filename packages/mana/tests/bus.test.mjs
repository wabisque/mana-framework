import { check } from "@mana-js/testing/check";
import { useDom } from "@mana-js/testing/dom";

const w = useDom('<main id="app"></main><main id="two"></main>', { url: "http://ledger.test/" });

const warnings = [], errors = []; console.warn = m => warnings.push(m); console.error = (m, e) => errors.push(`${m} ${e?.message ?? ""}`);
const { createApp, createEvents, createStores, defineStore, eventKey, useEvents, ref } = await import("@mana-js/mana");

const SIGNED_OUT = eventKey("signedOut"), SAVED = eventKey("saved");
const heard = [];
const useSession = defineStore("session", () => {
  const events = useEvents(); const user = ref("wes");
  events.on(SAVED, id => heard.push(`store saw ${id}`));
  return { user, signOut() { const who = user.value; user.value = null; events.emit(SIGNED_OUT, who); } };
});
const showPanel = ref(true); let page;
const Panel = { setup() { useEvents().on(SIGNED_OUT, who => heard.push(`panel: ${who} left`)); return {}; }, template: `<i></i>` };
const Page = { components: { Panel }, setup() { const events = useEvents(); page = { events, session: useSession() }; return { showPanel, save: () => events.emit(SAVED, 7) }; }, template: `<div><Panel m-if="showPanel" /><button id="save" @click="save()">save</button></div>` };
const bus = createEvents();
const app = createApp(Page).use(createStores()).use(bus);
bus.on(SIGNED_OUT, who => heard.push(`main: ${who} left`));
app.mount("#app");
check("useEvents() in setup gives the bus the app installed", page.events === bus);
page.session.signOut();
check("a store emits; listeners in main.ts and a component hear it with its payload, in the order added", heard.join(" | ") == "main: wes left | panel: wes left", heard.join(" | "));
heard.length = 0;
document.getElementById("save").dispatchEvent(new w.Event("click"));
check("a component emits from a handler; a store hears it", heard.join() == "store saw 7", heard.join());
heard.length = 0;
showPanel.value = false;
page.events.emit(SIGNED_OUT, "ama");
check("a component's listener goes when the component does", heard.join(" | ") == "main: ama left", heard.join(" | "));
heard.length = 0;
const once = [];
bus.once(SAVED, id => once.push(id));
bus.emit(SAVED, 1); bus.emit(SAVED, 2);
check("once() hears the next emit only", once.join() == "1");
const listener = id => heard.push(`x${id}`);
const stop = bus.on(SAVED, listener);
bus.emit(SAVED, 3); stop(); bus.emit(SAVED, 4);
bus.on(SAVED, listener); bus.off(SAVED, listener); bus.emit(SAVED, 5);
bus.once(SAVED, listener); bus.off(SAVED, listener); bus.emit(SAVED, 6);
check("the stop function and off() remove a listener (a once() one too)", heard.filter(h => h.startsWith("x")).join() == "x3", heard.join());
heard.length = 0;
bus.on(SAVED, () => { throw new Error("bad"); });
bus.on(SAVED, id => heard.push(`after ${id}`));
bus.emit(SAVED, 8);
check("a listener that throws is reported, and the rest still run", heard.includes("after 8") && errors.some(e => e.includes('"saved" event threw')), errors.join());
const otherBus = createEvents();
createApp({ template: `<i></i>` }).use(otherBus);
const otherHeard = [];
otherBus.on(SAVED, id => otherHeard.push(id));
bus.emit(SAVED, 9);
check("each app has its own bus, even for the same event", otherHeard.length == 0);
createApp({ template: `<i></i>` }).use(bus);
check("a bus belongs to one app", warnings.some(m => m.includes("already belongs to an app")));
let threw = null; try { useEvents(); } catch(e) { threw = e.message; }
check("outside setup, a store or a guard, useEvents() throws", threw?.includes("only works in"), threw);
threw = null;
document.body.insertAdjacentHTML("beforeend", '<main id="three"></main>');
try { createApp({ setup() { useEvents(); return {}; }, template: `<i></i>` }).mount("#three"); } catch(e) { threw = e.message; }
check("without the plugin, useEvents() says so", threw?.includes("needs app.use(createEvents())"), threw);
