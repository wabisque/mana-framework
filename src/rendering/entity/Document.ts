import { AttributeModel, Getter } from '#!';
import { CONTEXT_PROXY_SYMBOL } from '#internal/rendering';
import { Effect, SignalListener } from '#reactivity';
import { toCamelCase } from '#util';
import { proxifyAttributeContext } from '../helpers.ts';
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

  attr(key: string, value: Getter): void {
    this.attrs[CONTEXT_PROXY_SYMBOL][toCamelCase(key)] = value;
  }

  effect(listener: SignalListener): void {
    this.effects.add(new Effect(listener));
  }

  event(type: string, listener: EventListener): void {
    (this.events[toCamelCase(type)] ??= new Set).add(listener);
  }

  abstract model(key: string, model: AttributeModel): void;

  abstract mount(): void;

  abstract unmount(): void;
}
