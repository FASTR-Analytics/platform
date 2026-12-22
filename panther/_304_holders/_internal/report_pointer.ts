// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { assertNever } from "../deps.ts";
import type { HolderPointer } from "../holder_pointer.ts";
import type { CanvasSurface, SurfacePointer } from "./canvas_surface.tsx";

// What a read-only holder tells its consumer of a pointer event on its canvas.
export function reportPointer(
  [kind, point, event]: SurfacePointer,
  { hitAt }: Pick<CanvasSurface<unknown>, "hitAt">,
  onPointer: ((pointer: HolderPointer) => void) | undefined,
): void {
  if (onPointer === undefined) {
    return;
  }
  switch (kind) {
    case "move":
    case "click":
    case "contextmenu":
      return onPointer({ kind, hit: hitAt(point), event });
    case "leave":
      return onPointer({ kind, hit: undefined, event });
    case "enter":
    case "down":
    case "up":
    case "cancel":
    case "mousedown":
    case "dblclick":
      return;
    default:
      return assertNever(kind);
  }
}
