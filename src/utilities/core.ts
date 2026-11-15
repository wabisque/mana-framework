// What the package exposes from its core (the application and its entry point).
export { createApp, defineComponent } from "#internal/core";
export { inject, injectionKey, provide } from "#internal/injection";
export { onActivated, onDeactivated, onMounted, onUnmounted } from "#internal/lifecycle";
export { unreachable } from "#internal/shared";
export { useTemplateRef } from "#internal/template-ref";
