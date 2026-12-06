import { normaliseTag } from "@mana-js/parser/internal/element";
import { Scope } from "@mana-js/reactivity";
import { within } from "@mana-js/reactivity/internal/tracking";
import { DEVELOPMENT } from "@mana-js/shared/mode";
import type {
  ApplicationMount,
  ApplicationPlugin,
  Component,
  InjectionKey,
  InjectionName,
  ManaInjections,
} from "#core";
import { registerApp, unregisterApp } from "#internal/debug";
import { provideValue } from "#internal/injection";
import { ComponentEntity } from "#renderer";

export default class Application {
  private readonly components;
  private mounted: ApplicationMount | null;
  private readonly plugins;
  private readonly rootComponent: Component;
  private readonly scope;

  get isMounted() {
    return !!this.mounted;
  }

  // Where the app is mounted, while it is.
  get target() {
    return this.mounted?.target ?? null;
  }

  constructor(rootComponent: Component) {
    this.rootComponent = rootComponent;
    this.components = new Map<string, Component>();
    this.mounted = null;
    this.plugins = new Set<ApplicationPlugin>();

    // The app's own scope: what app.provide() gives lives here, and the root component is created in it,
    // so inject() finds it from any component. It's made outside whatever scope is current, so an app
    // created inside a component doesn't belong to that component.
    this.scope = within(null, () => new Scope());
  }

  // Registers a component for every template in the app, after each template's local ones.
  component(name: string, definition: Component) {
    const key = normaliseTag(name);

    if(DEVELOPMENT && this.components.has(key))
      console.warn(`[mana] A component named "${name}" is already registered; replacing it.`);

    this.components.set(key, definition);

    return this;
  }

  // Makes `value` available to every component in the app, through inject() (C6).
  provide<TName extends InjectionName>(key: TName, value: ManaInjections[TName]): this;
  provide<T>(key: InjectionKey<T>, value: T): this;
  provide(key: InjectionKey<unknown> | string, value: unknown) {
    this.scope.run(() => provideValue(key, value));

    return this;
  }

  // Runs `callback` in the app's context, so inject() inside it finds what the app provides, as in a
  // component's setup(). The router runs its guards this way.
  runWithContext<TResult>(callback: () => TResult) {
    return this.scope.run(callback);
  }

  // Lets a plugin set itself up on the app (the router provides itself and registers its components).
  // A plugin is installed once; using it again only warns.
  use(plugin: ApplicationPlugin) {
    if(this.plugins.has(plugin)) {
      if(DEVELOPMENT)
        console.warn("[mana] This plugin is already installed.");

      return this;
    }

    this.plugins.add(plugin);
    plugin.install(this);

    return this;
  }

  mount(targetSelector: string): void;
  mount(targetElement: HTMLElement): void;
  mount(target: string | HTMLElement): void {
    if(this.mounted) {
      if(DEVELOPMENT)
        console.warn("[mana] This app has already been mounted.");

      return;
    }

    const targetElement = typeof target == "string"
      ? document.querySelector<HTMLElement>(target)
      : target;

    if(!targetElement) {
      if(DEVELOPMENT)
        console.warn(`[mana] Mount target "${target}" was not found.`);

      return;
    }

    const template = this.rootComponent.template ?? targetElement.innerHTML;
    const entity = this.scope.run(() => new ComponentEntity(this.rootComponent, { globals: this.components }, { usage: { template } }));
    const entrails = [...targetElement.children];

    targetElement.textContent = "";

    entity.mount(targetElement);
    entity.settle();

    targetElement.removeAttribute("m-cloak");
    targetElement.setAttribute("data-m-app", "");

    this.mounted = { entity, entrails, target: targetElement };

    // The console tools (`__MANA__`) only exist while developing (N4).
    if(DEVELOPMENT)
      registerApp(targetElement, entity);
  }

  unmount() {
    if(!this.mounted) {
      if(DEVELOPMENT)
        console.warn("[mana] This app isn't mounted.");

      return;
    }

    const { entity, entrails, target } = this.mounted;

    entity.unmount();

    if(DEVELOPMENT)
      unregisterApp(target);

    target.removeAttribute("data-m-app");
    target.append(...entrails);

    this.mounted = null;
  }
}
