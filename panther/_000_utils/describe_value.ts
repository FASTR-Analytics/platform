// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

// A string is quoted, so an empty or blank one shows and "1" reads apart from
// 1; anything else prints as itself, NaN and Infinity included, which
// JSON.stringify would print as null.
export function describeValueForError(v: unknown): string {
  return typeof v === "string" ? JSON.stringify(v) : String(v);
}
