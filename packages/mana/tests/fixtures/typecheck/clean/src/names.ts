import { createEvents, inject, provide, useTemplateRef } from "@mana-js/mana";

declare module "@mana-js/mana" {
  interface ManaEvents {
    saved: [id: number];
    closed: [];
  }

  interface ManaInjections {
    theme: string;
  }
}

const events = createEvents();

events.on("saved", id => console.log(id.toFixed(0)));
events.emit("saved", 7);
events.emit("closed");
provide("theme", "dark");

export const theme: string | undefined = inject("theme");
export const field = useTemplateRef<HTMLInputElement>("field");
export const focus = () => field.value?.focus();
