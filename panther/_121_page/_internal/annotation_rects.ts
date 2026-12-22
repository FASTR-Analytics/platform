// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { RectCoordsDims, withPaintedBounds } from "../deps.ts";
import type { AnnotationRectPrimitive } from "../deps.ts";
import { isRectAnnotation, type PageAnnotation } from "../types.ts";

export function buildAnnotationRects(
  annotations: PageAnnotation[],
  frame: RectCoordsDims,
  sf: number,
): AnnotationRectPrimitive[] {
  return annotations.flatMap((ann, i) =>
    isRectAnnotation(ann)
      ? [
        withPaintedBounds({
          type: "annotation-rect",
          key: `annotation-rect-${i}`,
          meta: { rect: ann.rect },
          rcd: parseRect(ann.rect, frame),
          style: {
            fillColor: "transparent",
            strokeColor: ann.borderColor ?? "red",
            strokeWidth: (ann.borderWidth ?? 2) * sf,
            rectRadius: (ann.rectRadius ?? 0) * sf,
          },
        }),
      ]
      : []
  );
}

function parseRect(rect: string, frame: RectCoordsDims): RectCoordsDims {
  const parts = rect.trim().split(/\s+/);
  if (parts.length !== 4) {
    throw new Error(
      `Annotation rect must have 4 values (x y w h), got ${parts.length}: "${rect}"`,
    );
  }
  const [x, y, w, h] = parts;
  return new RectCoordsDims({
    x: frame.x() + parseLength(x, frame.w()),
    y: frame.y() + parseLength(y, frame.h()),
    w: parseLength(w, frame.w()),
    h: parseLength(h, frame.h()),
  });
}

function parseLength(token: string, reference: number): number {
  if (token.endsWith("%")) {
    return (parseFloat(token) / 100) * reference;
  }
  if (token.endsWith("px")) {
    return parseFloat(token);
  }
  const n = parseFloat(token);
  if (isNaN(n)) {
    throw new Error(`Invalid annotation length: "${token}"`);
  }
  return n;
}
