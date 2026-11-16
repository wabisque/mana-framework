import { createEvents, inject } from "@mana-js/mana";

declare module "@mana-js/mana" {
  interface ManaEvents {
    saved: [id: number];
  }
}

const events = createEvents();

events.emit("saved", "seven");
events.emit("unknown");
export const theme: number = inject("colour");
