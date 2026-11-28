// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

export type JsonArrayCell = string | number | undefined | null;

export type JsonArrayRow = { [prop: string]: JsonArrayCell };

export type JsonArray = JsonArrayRow[];
