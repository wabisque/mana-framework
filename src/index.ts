
export type FiniteAutomatonTransition<TContext extends Object = any, TInput = any> = (context: TContext, input: TInput | undefined, previousState: string | null) => string | null | undefined | void;

export type SignalGetter<TValue> = () => TValue;

export type SignalSetter<TValue> = (value: TValue) => void;

export type SignalSubscriber = () => void;

export * from '#compiler';
export * from '#reactivity';
export * from '#util';
