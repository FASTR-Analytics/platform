// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

export type LegendPosition =
  | "bottom-left"
  | "bottom-center"
  | "bottom-right"
  | "right-top"
  | "right-center"
  | "right-bottom"
  | "none";

export type TickLabelFormatterOption =
  | ((value: number) => string)
  | "auto-number"
  | "auto-percent";
