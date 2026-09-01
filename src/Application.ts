import { defineComponent, type Component, type ComponentOptions } from '#!';

export default class Application {
  private isMountedState;

  private readonly rootComponent;

  get isMounted() {
    return this.isMountedState;
  }

  constructor(rootComponent: Component<any>) {
    this.rootComponent = rootComponent;

    this.isMountedState = false;
  }

  mount(target: string | HTMLElement) {
    if (this.isMounted)
      throw new Error('Application already mounted');

    if (typeof target == 'string') {
      const element = document.querySelector(target);

      if (!element)
        throw new Error(`Cannot find element by selector "${target}"`);

      target = element as HTMLElement;
    }

    // ... mount the rootComponent.

    this.isMountedState = true;
  }
}
