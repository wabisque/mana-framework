// What the package exposes from its core (the application and its entry point).
export { unreachable } from "@mana-js/shared";
export { createApp, defineComponent } from "#internal/core";
export { inject, injectionKey, provide } from "#internal/injection";
export { onActivated, onDeactivated, onMounted, onUnmounted } from "#internal/lifecycle";
export { useModel } from "#internal/model";
export { useAttrs, useSlots } from "#internal/setup-context";
export { useTemplateRef } from "#internal/template-ref";
