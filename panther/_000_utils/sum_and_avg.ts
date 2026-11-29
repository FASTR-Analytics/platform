// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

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
      throw new Error(`Cannot read cell as number: ${JSON.stringify(v)}`);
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
