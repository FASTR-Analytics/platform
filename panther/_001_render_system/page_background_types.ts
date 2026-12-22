// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type { ColorKeyOrString } from "./deps.ts";

export type PatternType =
  | "ovals"
  | "circles"
  | "dots"
  | "lines"
  | "grid"
  | "chevrons"
  | "waves"
  | "noise"
  | "none";

export type PatternConfig = {
  type: PatternType;
  baseColor: ColorKeyOrString;
  scale?: number;
  contrast?: number;
  // The arrangement a random pattern draws; 0 when absent.
  seed?: number;
};

export type PageBackgroundStyle = ColorKeyOrString | PatternConfig;
