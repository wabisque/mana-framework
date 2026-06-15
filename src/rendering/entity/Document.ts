import { CONTEXT_PROXY_SYMBOL } from '#internal/rendering';
import { Effect, SignalListener } from '#reactivity';
import { proxifyAttributeContext } from '#util';
import { EventContext, AttributeProxiedContext } from '../types.ts';
import { Entity } from './types.ts';

export default abstract class Document implements Entity {
  protected readonly attrs: AttributeProxiedContext;
  protected readonly effects: Set<Effect>;
  protected readonly events: EventContext;
  protected initialized: boolean;

  constructor() {
    this.attrs = proxifyAttributeContext({});
    this.events = {};
    this.effects = new Set;

    this.initialized = false;
  }

  attr(key: string, value: () => any): void {
    this.attrs[CONTEXT_PROXY_SYMBOL][key] = value;
  }

  effect(listener: SignalListener): void {
    this.effects.add(new Effect(listener));

  }

  event(type: string, listener: EventListener): void {
    this.events[type] = listener;
  }

  abstract mount(): void;

  abstract unmount(): void;
}
