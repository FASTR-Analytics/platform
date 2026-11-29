// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { assertNever } from "./assert.ts";
import { describeValueForError } from "./describe_value.ts";
import type { JsonArrayCell } from "./json_array.ts";

export type DecimalPlaces = (typeof ALL_DECIMAL_PLACES)[number];

export type TickLabelFormatterOption =
  | ((v: number) => string)
  | "auto-number"
  | "auto-percent";

export const ALL_DECIMAL_PLACES = [0, 1, 2, 3] as const;

export function getFormatterFunc(
  numberOrPercent: "number" | "percent",
  decimalPlaces: DecimalPlaces,
  replacementStringForNullOrUndefined?: string,
): (v: JsonArrayCell) => string {
  switch (numberOrPercent) {
    case "number":
      return (v) =>
        formatCell(
          v,
          replacementStringForNullOrUndefined,
          (n) => formatNumberDp(n, decimalPlaces),
        );
    case "percent":
      return (v) =>
        formatCell(
          v,
          replacementStringForNullOrUndefined,
          (n) => formatPercentDp(n, decimalPlaces),
        );
    default:
      return assertNever(numberOrPercent);
  }
}

export function toPct0(
  v: JsonArrayCell,
  replacementStringForNullOrUndefined?: string,
): string {
  return getFormatterFunc("percent", 0, replacementStringForNullOrUndefined)(v);
}

export function toPct1(
  v: JsonArrayCell,
  replacementStringForNullOrUndefined?: string,
): string {
  return getFormatterFunc("percent", 1, replacementStringForNullOrUndefined)(v);
}

export function toPct2(
  v: JsonArrayCell,
  replacementStringForNullOrUndefined?: string,
): string {
  return getFormatterFunc("percent", 2, replacementStringForNullOrUndefined)(v);
}

export function toPct3(
  v: JsonArrayCell,
  replacementStringForNullOrUndefined?: string,
): string {
  return getFormatterFunc("percent", 3, replacementStringForNullOrUndefined)(v);
}

export function to100Pct0(
  v: JsonArrayCell,
  replacementStringForNullOrUndefined?: string,
): string {
  return formatCell(
    v,
    replacementStringForNullOrUndefined,
    (n) => Math.round(n).toFixed(0) + "%",
  );
}

export function toNum0(
  v: JsonArrayCell,
  replacementStringForNullOrUndefined?: string,
): string {
  return getFormatterFunc("number", 0, replacementStringForNullOrUndefined)(v);
}

export function toNum1(
  v: JsonArrayCell,
  replacementStringForNullOrUndefined?: string,
): string {
  return getFormatterFunc("number", 1, replacementStringForNullOrUndefined)(v);
}

export function toNum2(
  v: JsonArrayCell,
  replacementStringForNullOrUndefined?: string,
): string {
  return getFormatterFunc("number", 2, replacementStringForNullOrUndefined)(v);
}

export function toNum3(
  v: JsonArrayCell,
  replacementStringForNullOrUndefined?: string,
): string {
  return getFormatterFunc("number", 3, replacementStringForNullOrUndefined)(v);
}

export function toNumAuto(
  v: JsonArrayCell,
  replacementStringForNullOrUndefined?: string,
): string {
  return formatCell(
    v,
    replacementStringForNullOrUndefined,
    (n) =>
      (Math.round(n * 1000) / 1000).toString().replace(
        THOUSANDS_SEPARATOR_POSITIONS,
        ",",
      ),
  );
}

export function toPctAuto(
  v: JsonArrayCell,
  replacementStringForNullOrUndefined?: string,
): string {
  return formatCell(
    v,
    replacementStringForNullOrUndefined,
    (n) => (Math.round(n * 100000) / 1000).toString() + "%",
  );
}

// Decimals are per value (0 to 3, the fewest that show it exactly), so mixed
// units read "500K, 1M, 1.5M" rather than "500.0K, 1.0M, 1.5M".
export function toAbbrevAuto(v: number): string {
  return abbreviateNumber(
    v,
    exactDecimalPlaces(splitAbbrev(Math.abs(v)).mantissa),
  );
}

export function toAbbrev0(
  v: JsonArrayCell,
  replacementStringForNullOrUndefined?: string,
): string {
  return formatCell(
    v,
    replacementStringForNullOrUndefined,
    (n) => abbreviateNumber(n, 0),
  );
}

export function toAbbrev1(
  v: JsonArrayCell,
  replacementStringForNullOrUndefined?: string,
): string {
  return formatCell(
    v,
    replacementStringForNullOrUndefined,
    (n) => abbreviateNumber(n, 1),
  );
}

export function toAbbrev2(
  v: JsonArrayCell,
  replacementStringForNullOrUndefined?: string,
): string {
  return formatCell(
    v,
    replacementStringForNullOrUndefined,
    (n) => abbreviateNumber(n, 2),
  );
}

export function formatFileSize(bytes: number, decimals = 2): string {
  if (bytes === 0) {
    return "0 Bytes";
  }

  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ["Bytes", "KB", "MB", "GB", "TB", "PB"];

  const sign = bytes < 0 ? "-" : "";
  const abs = Math.abs(bytes);
  const i = Math.max(
    0,
    Math.min(sizes.length - 1, Math.floor(Math.log(abs) / Math.log(k))),
  );

  return sign + parseFloat((abs / Math.pow(k, i)).toFixed(dm)) + " " + sizes[i];
}

export function computeMinDecimalPlaces(values: number[]): DecimalPlaces {
  const unique = [...new Set(values)];
  if (unique.length <= 1) {
    return 0;
  }
  for (const dp of ALL_DECIMAL_PLACES) {
    const factor = Math.pow(10, dp);
    const rounded = new Set(unique.map((v) => Math.round(v * factor)));
    if (rounded.size === unique.length) {
      return dp;
    }
  }
  return 3;
}

export function buildAutoFormatter(
  values: number[],
  format: "number" | "percent",
): (v: number) => string {
  return getFormatterFunc(
    format,
    computeMinDecimalPlaces(toDisplayValues(values, format)),
  );
}

const THOUSANDS_SEPARATOR_POSITIONS = /\B(?=(\d{3})+(?!\d))/g;

const ABBREV_UNITS = ["", "K", "M", "B"];

function formatCell(
  v: JsonArrayCell,
  replacement: string | undefined,
  format: (n: number) => string,
): string {
  if (v === null || v === undefined) {
    if (replacement !== undefined) {
      return replacement;
    }
    throw new Error(`Value is ${v}`);
  }
  const num = Number(v);
  if (isNaN(num)) {
    throw new Error(
      `Value is not a number: ${describeValueForError(v)}`,
    );
  }
  return format(num);
}

function formatNumberDp(n: number, dp: DecimalPlaces): string {
  const factor = Math.pow(10, dp);
  return (Math.round(n * factor) / factor)
    .toFixed(dp)
    .replace(THOUSANDS_SEPARATOR_POSITIONS, ",");
}

function formatPercentDp(n: number, dp: DecimalPlaces): string {
  return (Math.round(n * Math.pow(10, dp + 2)) / Math.pow(10, dp)).toFixed(dp) +
    "%";
}

function toDisplayValues(
  values: number[],
  format: "number" | "percent",
): number[] {
  switch (format) {
    case "number":
      return values;
    case "percent":
      return values.map((v) => v * 100);
    default:
      return assertNever(format);
  }
}

function splitAbbrev(abs: number): { mantissa: number; unitIndex: number } {
  let mantissa = abs;
  let unitIndex = 0;
  while (unitIndex < ABBREV_UNITS.length - 1 && mantissa >= 1000) {
    mantissa = mantissa / 1000;
    unitIndex++;
  }
  return { mantissa, unitIndex };
}

function abbreviateNumber(num: number, decimals: number): string {
  const sign = num < 0 ? "-" : "";
  const split = splitAbbrev(Math.abs(num));
  const factor = Math.pow(10, decimals);
  let mantissa = Math.round(split.mantissa * factor) / factor;
  let unitIndex = split.unitIndex;
  // Rounding can push the mantissa up into the next unit (e.g. 999_999 -> "1M").
  if (mantissa >= 1000 && unitIndex < ABBREV_UNITS.length - 1) {
    mantissa = Math.round((mantissa / 1000) * factor) / factor;
    unitIndex++;
  }
  return sign + mantissa.toFixed(decimals) + ABBREV_UNITS[unitIndex];
}

function exactDecimalPlaces(v: number): number {
  for (let dp = 0; dp < 3; dp++) {
    const factor = Math.pow(10, dp);
    if (Math.abs(Math.round(v * factor) / factor - v) < 1e-9 * Math.max(1, v)) {
      return dp;
    }
  }
  return 3;
}
