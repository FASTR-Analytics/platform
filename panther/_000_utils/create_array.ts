// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

export function createArray(n: number): number[];
export function createArray<T>(
  n: number,
  valOrValFunc: T | ((i: number) => T),
): T[];
export function createArray<T>(
  n: number,
  valOrValFunc?: T | ((i: number) => T),
) {
  if (valOrValFunc === undefined) {
    return Array.from({ length: n }, (_, i) => i);
  }
  if (typeof valOrValFunc === "function") {
    const func = valOrValFunc as (i: number) => T;
    return Array.from({ length: n }, (_, i) => func(i));
  }
  if (typeof valOrValFunc === "object" && valOrValFunc !== null) {
    return Array.from({ length: n }, () => structuredClone(valOrValFunc));
  }
  return Array.from({ length: n }, () => valOrValFunc);
}
