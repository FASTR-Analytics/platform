// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

export type SortCriteria<T> = {
  key: (item: T) => string | number;
  reverse?: boolean;
};

export function compareAlphabetical(a: string, b: string): number {
  return a.trim().localeCompare(b.trim(), undefined, { sensitivity: "base" });
}

export function compareAlphabeticalReverse(a: string, b: string): number {
  return compareAlphabetical(b, a);
}

export function compareNumeric(a: number, b: number): number {
  return a - b;
}

export function compareNumericReverse(a: number, b: number): number {
  return compareNumeric(b, a);
}

export function getSortedAlphabetical(arr: string[]): string[] {
  return arr.toSorted(compareAlphabetical);
}

export function getSortedAlphabeticalByFunc<T>(
  arr: T[],
  byFunc: (v: T) => string,
): T[] {
  return arr.toSorted((a, b) => compareAlphabetical(byFunc(a), byFunc(b)));
}

export function getSortedNumeric(arr: number[]): number[] {
  return arr.toSorted(compareNumeric);
}

export function getSortedNumericByFunc<T>(
  arr: T[],
  byFunc: (v: T) => number,
): T[] {
  return arr.toSorted((a, b) => compareNumeric(byFunc(a), byFunc(b)));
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
    return compareAlphabetical(a, b);
  }
  if (typeof a === "number" && typeof b === "number") {
    return compareNumeric(a, b);
  }
  return String(a).localeCompare(String(b));
}
