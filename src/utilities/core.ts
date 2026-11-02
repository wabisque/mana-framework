// What the package exposes from its core (the application and its entry point).
export { createApp, defineComponent, unreachable } from "#internal/core";
export { inject, injectionKey, provide } from "#internal/injection";
export { onActivated, onDeactivated, onMounted, onUnmounted } from "#internal/lifecycle";
export { useTemplateRef } from "#internal/template-ref";
