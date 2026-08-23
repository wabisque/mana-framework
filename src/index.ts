export * from '#engine';
export * from '#entity';
export * from '#reactivity';
export * from '#rendering';
export * from '#util';

export type Getter<TValue> = () => TValue;

export type Setter<TValue> = (value: TValue) => void;
