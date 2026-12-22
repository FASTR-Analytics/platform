// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { computeItemKey } from "../deps.ts";
import type { ItemTarget } from "../deps.ts";

// The one key of a target, whichever of its objects says it.
export function getTargetKey({ item, part }: ItemTarget): string {
  return `${part} ${computeItemKey(item)}`;
}
