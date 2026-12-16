// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { describeValueForError } from "./describe_value.ts";

export function capitalizeFirstLetter(str: string): string {
  if (str.length === 0) {
    return str;
  }
  return str.charAt(0).toUpperCase() + str.slice(1);
}

export function getStringOrThrow(str: unknown): string {
  if (typeof str !== "string") {
    throw new Error(`Not a string: ${describeValueForError(str)}`);
  }
  return str;
}

export function getNonEmptyStringOrThrow(str: unknown): string {
  const s = getStringOrThrow(str);
  if (s.trim() === "") {
    throw new Error(`String is empty: ${describeValueForError(s)}`);
  }
  return s;
}

export function getCleanString(str: string): string {
  return str.replace(/\s\s+/gm, " ").trim();
}

export function getCleanStringOnOneLine(str: string): string {
  return str
    .replace(/(\r\n|\n|\r)/gm, " ")
    .replace(/\s\s+/g, " ")
    .trim();
}

export function getTruncatedString(str: string, maxCharacter: number): string {
  if (maxCharacter < 4) {
    throw new Error(
      `maxCharacter must be at least 4 to allow for ellipsis: ${maxCharacter}`,
    );
  }
  if (str.length <= maxCharacter) {
    return str;
  }
  return str.slice(0, maxCharacter - 3) + "...";
}

export function getFirstString(
  val: string | string[] | undefined,
): string | undefined {
  if (Array.isArray(val)) {
    return val[0];
  }
  return val;
}

export function listWithAnd(items: string[]): string {
  return listWith(items, "and");
}

export function listWithOr(items: string[]): string {
  return listWith(items, "or");
}

function listWith(items: string[], conjunction: string): string {
  return items.length < 2
    ? items.join("")
    : `${items.slice(0, -1).join(", ")} ${conjunction} ${
      items[items.length - 1]
    }`;
}
