// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

export function getUnique<T extends number | string>(arr: T[]): T[] {
  return [...new Set(arr)];
}

export function getDuplicates<T extends number | string>(arr: T[]): T[] {
  const seen = new Set<T>();
  const duplicates = new Set<T>();
  for (const v of arr) {
    if (seen.has(v)) {
      duplicates.add(v);
    }
    seen.add(v);
  }
  return [...duplicates];
}

export function isUnique(arr: (number | string)[]): boolean {
  return new Set(arr).size === arr.length;
}

export function getUniqueByFunc<T>(
  arr: T[],
  byFunc: (v: T) => string | number,
): T[] {
  const seen = new Set<string | number>();
  return arr.filter((v) => {
    const key = byFunc(v);
    if (seen.has(key)) {
      return false;
    }
    seen.add(key);
    return true;
  });
}

export function isUniqueByFunc<T>(
  arr: T[],
  byFunc: (v: T) => string | number,
): boolean {
  return getUniqueByFunc(arr, byFunc).length === arr.length;
}
