// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { describeValueForError } from "./describe_value.ts";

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

export function normalizeToTotalOf1(arr: number[]): number[] {
  const total = sum(arr);
  if (total === 0) {
    throw new Error(
      `Cannot normalize when total is zero: [${arr.join(", ")}]`,
    );
  }
  return arr.map((val) => val / total);
}

export function normalizeToTotalOf1OrZeroIfSumToZero(arr: number[]): number[] {
  if (sum(arr) === 0) {
    return arr.map(() => 0);
  }
  return normalizeToTotalOf1(arr);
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

export function sum(arr: number[]): number {
  return arr.reduce((s, v) => s + v, 0);
}

export function sumWith<T>(arr: T[], func: (v: T) => number): number {
  return arr.reduce((prev: number, v: T) => prev + func(v), 0);
}

export function avg(arr: number[]): number {
  if (arr.length === 0) {
    return 0;
  }
  return sum(arr) / arr.length;
}

export function sumStringsIntoString(
  arr: string[],
  toFixedDigits?: number,
): string {
  return formatNumberResult(sum(parseNumberStrings(arr)), toFixedDigits);
}

export function avgStringsIntoString(
  arr: string[],
  toFixedDigits?: number,
): string {
  return formatNumberResult(avg(parseNumberStrings(arr)), toFixedDigits);
}

function parseNumberStrings(arr: string[]): number[] {
  return arr.map((v) => {
    const num = Number(v);
    if (isNaN(num)) {
      throw new Error(
        `Cannot read cell as number: ${describeValueForError(v)}`,
      );
    }
    return num;
  });
}

function formatNumberResult(n: number, toFixedDigits?: number): string {
  if (toFixedDigits === undefined) {
    return String(n);
  }
  return n.toFixed(toFixedDigits);
}
