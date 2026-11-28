// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { isOverflow } from "./deps.ts";
import type { LayoutNodeNeed, LayoutOverflowCause } from "./types.ts";

export function layoutOverflowCause(
  axis: LayoutOverflowCause["axis"],
  need: number,
  available: number,
  availableAlone: number,
  neededBy: LayoutNodeNeed[],
): LayoutOverflowCause {
  return {
    axis,
    need,
    available,
    availableAlone,
    neededBy,
    fault: neededBy.some((part) => isOverflow(part.needAlone, availableAlone))
      ? "part"
      : "arrangement",
  };
}
