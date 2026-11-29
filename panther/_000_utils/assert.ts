// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { getDuplicates } from "./duplicates.ts";

export function assert(test: boolean, msg?: string): void {
  if (!test) {
    throw new Error(msg ?? "Did not pass assertion test");
  }
}

export function assertNever(value: never): never {
  throw new Error(`Unhandled value: ${describeValueForError(value)}`);
}

export function assertArray<T>(a: unknown, msg?: string): asserts a is T[] {
  if (!(a instanceof Array)) {
    throw new Error(
      msg ?? `Not an instance of an array: ${a === null ? "null" : typeof a}`,
    );
  }
}

export function assertNumberBetween0And1(
  a: unknown,
  msg?: string,
): asserts a is number {
  if (typeof a !== "number" || isNaN(a) || a < 0 || a > 1) {
    throw new Error(
      msg ?? `Not a number between 0 and 1: ${describeValueForError(a)}`,
    );
  }
}

export function assertNotUndefined<T>(
  a: T | undefined | null,
  msg?: string,
): asserts a is T {
  if (a === undefined) {
    throw new Error(msg ?? "Item is undefined");
  }
  if (a === null) {
    throw new Error(msg ?? "Item is null");
  }
}

export function assertTwoArraysAreSameAndInSameOrder<T>(
  a: T[],
  b: T[],
  msg?: string,
): void {
  if (a.length !== b.length) {
    throw new Error(
      msg ?? `Arrays are not the same length: ${a.length} and ${b.length}`,
    );
  }
  const i = a.findIndex((v, i) => b[i] !== v);
  if (i !== -1) {
    throw new Error(
      msg ??
        `Arrays differ at index ${i}: ${describeValueForError(a[i])} and ${
          describeValueForError(b[i])
        }`,
    );
  }
}

export function assertUnique(arr: number[] | string[], msg?: string): void {
  const duplicates = getDuplicates<number | string>(arr);
  if (duplicates.length > 0) {
    throw new Error(
      msg ??
        `Array is not unique: ${
          duplicates.map(describeValueForError).join(", ")
        }`,
    );
  }
}

// A string is quoted, so an empty or blank one shows and "1" reads apart from
// 1; anything else prints as itself, NaN and Infinity included, which
// JSON.stringify would print as null.
export function describeValueForError(v: unknown): string {
  return typeof v === "string" ? JSON.stringify(v) : String(v);
}
