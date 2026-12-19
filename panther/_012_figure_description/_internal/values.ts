// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type {
  PrimitiveItem,
  TickLabelFormatterOption,
  TranslatableString,
} from "../deps.ts";

// panther's number and percentage forms, at four significant figures: a comma
// between thousands, a full stop before decimals and "%", in every language,
// as panther's formatters write them.
const NUMBER = new Intl.NumberFormat("en-US", { maximumSignificantDigits: 4 });
const PERCENT = new Intl.NumberFormat("en-US", {
  style: "percent",
  maximumSignificantDigits: 4,
});

export function numberText(n: number): string {
  return NUMBER.format(n);
}

export function percentText(share: number): string {
  return PERCENT.format(share);
}

// A value written as its value axis writes its ticks.
export function axisWriter(
  option: TickLabelFormatterOption,
): (value: number) => string {
  return typeof option === "function"
    ? option
    : option === "auto-percent"
    ? percentText
    : numberText;
}

export function same(text: string): TranslatableString {
  return { en: text, fr: text, pt: text, th: text };
}

// One value as a description states it: what names it, as written, with its
// bounds, its share of its pie, and its rank where each is stated.
export type ValuePhrase = {
  name: TranslatableString;
  value: string;
  bounds?: { lb: string; ub: string };
  share?: string;
  rank?: { rank: number; of: number; inColumn: boolean };
};

// A value in a group the description lists or summarises: a series in a
// chart, a pie, a map, a table column.
export type GroupValue = {
  item: PrimitiveItem;
  value: number;
  phrase: ValuePhrase;
};

export type ResolvedOptions = {
  alwaysStated: readonly PrimitiveItem[];
  listValuesUpTo: number;
};

export function isAlwaysStated(
  item: PrimitiveItem,
  options: ResolvedOptions,
): boolean {
  return options.alwaysStated.some((given) =>
    Object.entries(given).every(([dimension, id]) => item[dimension] === id)
  );
}

export function isListed(nValues: number, options: ResolvedOptions): boolean {
  return nValues <= options.listValuesUpTo;
}

export function rankOf(value: number, values: readonly number[]): number {
  return 1 + values.filter((otherValue) => otherValue > value).length;
}

// Each always-stated value of a group gets its rank among the group's values.
export function withRanks(
  values: readonly GroupValue[],
  options: ResolvedOptions,
  inColumn = false,
): GroupValue[] {
  const numbers = values.map((groupValue) => groupValue.value);
  return values.map((groupValue) =>
    isAlwaysStated(groupValue.item, options)
      ? {
        ...groupValue,
        phrase: {
          ...groupValue.phrase,
          rank: {
            rank: rankOf(groupValue.value, numbers),
            of: numbers.length,
            inColumn,
          },
        },
      }
      : groupValue
  );
}

// A summary names three at each end. A group of at most twice that many is
// stated whole, since its ends would hold every one of its values.
export const ENDS = 3;

export function isSummarised(values: readonly unknown[]): boolean {
  return values.length > 2 * ENDS;
}

// Highest first; values that tie keep their drawn order.
export function byValueDescending<T extends { value: number }>(
  values: readonly T[],
): T[] {
  return [...values].sort((a, b) => b.value - a.value);
}

export function topAndBottom<T extends { value: number }>(
  values: readonly T[],
): { top: T[]; bottom: T[] } {
  const sorted = byValueDescending(values);
  return {
    top: sorted.slice(0, ENDS),
    bottom: sorted.slice(-ENDS).reverse(),
  };
}

export function medianOf(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? sorted[mid]
    : (sorted[mid - 1] + sorted[mid]) / 2;
}

export function firstAndLast<T>(
  items: readonly T[],
): { first: T[]; last: T[] } {
  return { first: items.slice(0, ENDS), last: items.slice(-ENDS) };
}
