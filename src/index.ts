export type Getter<TValue = any> = () => TValue;

export type Setter<TValue = any> = (value: TValue) => void;

export * from '#compilation';
export * from '#core';
export * from '#reactivity';
export * from '#rendering';
export * from '#util';
