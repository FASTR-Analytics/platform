// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

export type SortCriteria<T> = {
  key: (item: T) => string | number;
  reverse?: boolean;
};

export function sortFuncAlphabetical(a: string, b: string): number {
  return a.trim().localeCompare(b.trim(), undefined, { sensitivity: "base" });
}

export function sortFuncAlphabeticalReverse(a: string, b: string): number {
  return sortFuncAlphabetical(b, a);
}

export function sortFuncNumeric(a: number, b: number): number {
  return a - b;
}

export function sortFuncNumericReverse(a: number, b: number): number {
  return sortFuncNumeric(b, a);
}

export function getSortedAlphabetical(arr: string[]): string[] {
  return arr.toSorted(sortFuncAlphabetical);
}

export function getSortedAlphabeticalByFunc<T>(
  arr: T[],
  byFunc: (v: T) => string,
): T[] {
  return arr.toSorted((a, b) => sortFuncAlphabetical(byFunc(a), byFunc(b)));
}

export function getSortedNumeric(arr: number[]): number[] {
  return arr.toSorted(sortFuncNumeric);
}

export function getSortedNumericByFunc<T>(
  arr: T[],
  byFunc: (v: T) => number,
): T[] {
  return arr.toSorted((a, b) => sortFuncNumeric(byFunc(a), byFunc(b)));
}

export function getSortedByMultipleCriteria<T>(
  arr: T[],
  criteria: SortCriteria<T>[],
): T[] {
  return arr.toSorted((a, b) => {
    for (const criterion of criteria) {
      const comparison = compareCriterionValues(
        criterion.key(a),
        criterion.key(b),
      );
      if (comparison !== 0) {
        return criterion.reverse ? -comparison : comparison;
      }
    }
    return 0;
  });
}

function compareCriterionValues(
  a: string | number,
  b: string | number,
): number {
  if (typeof a === "string" && typeof b === "string") {
    return sortFuncAlphabetical(a, b);
  }
  if (typeof a === "number" && typeof b === "number") {
    return sortFuncNumeric(a, b);
  }
  return String(a).localeCompare(String(b));
}
