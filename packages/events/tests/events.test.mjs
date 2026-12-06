// The event bus (M2's events): a plugin an app installs, keys that type their payloads, and listeners
// that go with the component or store that added them.
import { check } from "@mana-js/testing/check";
import { useDom } from "@mana-js/testing/dom";

useDom('<main id="app"></main><main id="two"></main>');
const warnings = [], errors = []; console.warn = m => warnings.push(m); console.error = (m, e) => errors.push(`${m} ${e?.message ?? ""}`);
const { createEvents, eventKey, useEvents } = await import("@mana-js/events");
const { createApp } = await import("@mana-js/runtime");
const { ref } = await import("@mana-js/reactivity");

const SAVED = eventKey("saved"), CLOSED = eventKey("closed");
const heard = [];
const bus = createEvents();

// ---------- On its own ----------
const stop = bus.on(SAVED, (id, by) => heard.push(`saved ${id} by ${by}`));
bus.once(SAVED, id => heard.push(`once ${id}`));
bus.emit(SAVED, 1, "wes"); bus.emit(SAVED, 2, "ann");
check("emit(): every listener, in the order added, with the payload; once() only the first time", heard.join(" | ") == "saved 1 by wes | once 1 | saved 2 by ann", heard.join(" | "));
heard.length = 0; stop(); bus.emit(SAVED, 3, "wes");
check("on() gives back a function that stops it", heard.length == 0);
const listener = () => heard.push("closed");
bus.on(CLOSED, listener); bus.off(CLOSED, listener); bus.emit(CLOSED);
check("off() removes a listener", heard.length == 0);
const other = createEvents();
bus.on(CLOSED, () => heard.push("first bus")); other.emit(CLOSED);
check("a key's listeners are each bus's own", heard.length == 0);
bus.on(SAVED, () => { throw new Error("boom"); }); bus.on(SAVED, id => heard.push(`after ${id}`)); bus.emit(SAVED, 4, "wes");
check("a listener that throws is reported, and the others still run", heard.join() == "after 4" && errors.some(error => error.includes('"saved" event threw') && error.includes("boom")), errors.join(" | "));
errors.length = 0; heard.length = 0;

// ---------- In an app ----------
const shown = ref(true);
let found;
const Listener = { setup() { useEvents().on(CLOSED, () => heard.push("component")); return {}; }, template: "<i></i>" };
const App = { components: { Listener }, setup() { found = useEvents(); return { shown }; }, template: '<div><Listener m-if="shown" /></div>' };
const events = createEvents();
createApp(App).use(events).mount("#app");
check("useEvents() in setup() gives the bus the app installed", found === events);
events.emit(CLOSED);
check("a component's listener hears it", heard.join() == "component");
heard.length = 0; shown.value = false; await Promise.resolve(); events.emit(CLOSED);
check("…and goes when the component does", heard.length == 0, heard.join());
createApp({ template: "<p></p>" }).use(events).mount("#two");
check("one bus in a second app: a warning, and it stays the first one's", warnings.some(warning => String(warning).includes("each app needs its own createEvents()")), warnings.join(" | "));
warnings.length = 0;
let threw = null;
try { useEvents(); } catch(error) { threw = error.message; }
check("useEvents() outside setup() throws, saying what it needs", threw?.includes("needs app.use(createEvents())"), threw);
warnings.splice(0, warnings.length, ...warnings.filter(warning => !String(warning).includes("only works in setup()")));

check("no other warnings or errors", !warnings.length && !errors.length, [...warnings, ...errors].join(" | "));

// ---------- Events by name (C20) ----------
const named = createEvents(), heardByName = [];
named.on("saved", (id, by) => heardByName.push(`saved ${id} by ${by}`));
named.once("closed", () => heardByName.push("closed"));
named.emit("saved", 1, "wes"); named.emit("closed"); named.emit("closed");
check("a name works as a key does: on(), once(), emit() with its arguments", heardByName.join(" | ") == "saved 1 by wes | closed", heardByName.join(" | "));
heardByName.length = 0;
const byName = id => heardByName.push(`again ${id}`);
named.on("saved", byName); named.off("saved", byName); named.emit("saved", 2, "ann");
check("…off() by name", heardByName.join(" | ") == "saved 2 by ann", heardByName.join(" | "));
heardByName.length = 0;
createEvents().emit("saved", 3, "kofi");
named.emit(eventKey("saved"), 4, "ama");
check("…each bus its own listeners, and a key of the same name another event", heardByName.length == 0, heardByName.join());
