interface Boolean {}

interface Function {}

interface CallableFunction extends Function {}

interface NewableFunction extends Function {}

interface IArguments { readonly length: number; readonly [n: number]: unknown }

interface Number {}

interface Object {}

interface RegExp {}

interface String {}

interface Symbol {}

interface SymbolConstructor { readonly iterator: unique symbol }

declare const Symbol: SymbolConstructor;

interface IteratorResult<T> { value: T; done: boolean }

interface Iterator<T> { next(): IteratorResult<T> }

interface IterableIterator<T> extends Iterator<T> { [Symbol.iterator](): IterableIterator<T> }

interface ReadonlyArray<T> {
  readonly length: number;
  readonly [n: number]: T;
  [Symbol.iterator](): IterableIterator<T>;
  every(predicate: (item: T) => boolean): boolean;
  some(predicate: (item: T) => boolean): boolean;
  find(predicate: (item: T) => boolean): T | undefined;
  findIndex(predicate: (item: T) => boolean): number;
  filter(predicate: (item: T) => boolean): T[];
}

interface Array<T> extends ReadonlyArray<T> {
  length: number;
  [n: number]: T;
  push(item: T): number;
  sort(compare: (left: T, right: T) => number): this;
}
