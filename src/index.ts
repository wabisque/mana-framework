export type Getter<TValue> = () => TValue;

export type Setter<TValue> = (value: TValue) => void;

export * from '#compile';
export * from '#core';
export * from '#react';
export * from '#util';
