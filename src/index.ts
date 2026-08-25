export * from '#engine';
export * from '#entity';
export * from '#compile';
export * from '#react';
export * from '#render';
export * from '#util';

export type Getter<TValue> = () => TValue;

export type Setter<TValue> = (value: TValue) => void;
