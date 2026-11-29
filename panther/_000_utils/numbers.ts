// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { describeValueForError } from "./assert.ts";

export function round(
  val: number,
  precision: -3 | -2 | -1 | 0 | 1 | 2 | 3,
): number {
  const multiplier = Math.pow(10, precision);
  return Math.round(val * multiplier) / multiplier;
}

export function getValidNumberOrThrowError(val: unknown): number {
  const num = getValidNumberOrUndefined(val);
  if (num === undefined) {
    throw new Error(
      `Cannot read cell as number: ${describeValueForError(val)}`,
    );
  }
  return num;
}

export function getValidNumberOrZero(val: string | number): number {
  return getValidNumberOrUndefined(val) ?? 0;
}

export function getValidNumberOrUndefined(val: unknown): number | undefined {
  if (val === undefined || val === null) {
    return undefined;
  }
  if (typeof val === "string" && val.trim() === "") {
    return undefined;
  }
  const num = Number(val);
  if (!Number.isFinite(num)) {
    return undefined;
  }
  return num;
}

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function normalizeTo01(val: number, min: number, max: number): number {
  if (max === min) {
    return 0.5;
  }
  return clamp((val - min) / (max - min), 0, 1);
}

export function divideOrZero(numerator: number, denominator: number): number {
  if (denominator === 0) {
    return 0;
  }
  const val = numerator / denominator;
  if (isNaN(val)) {
    throw new Error(`${numerator} / ${denominator} is NaN`);
  }
  return val;
}
