// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  assertNever,
  Coordinates,
  getAlignedX,
  RectCoordsDims,
  withPaintedBounds,
} from "../deps.ts";
import type {
  AlignH,
  MergedPageNumberStyle,
  PageNumberPrimitive,
  PathSegment,
  RenderContext,
  TextInfoUnkeyed,
} from "../deps.ts";
import { surroundIdentity } from "./surrounds.ts";

export function measurePageNumber(
  rc: RenderContext,
  pageNumber: string,
  ti: TextInfoUnkeyed,
  s: MergedPageNumberStyle,
  frame: RectCoordsDims,
): PageNumberPrimitive {
  const { x, alignH } = getPlace(s, frame);
  const text: PlacedPageNumber = {
    mText: rc.mText(pageNumber, ti, frame.w() * MAX_WIDTH_SHARE),
    position: new Coordinates([x, frame.bottomY() - s.padding.pb()]),
    alignH,
  };
  return withPaintedBounds({
    type: "page-number",
    ...surroundIdentity("pageNumber"),
    ...text,
    badge: buildBadge(text, s, frame),
  });
}

type PlacedPageNumber = Pick<
  PageNumberPrimitive,
  "mText" | "position" | "alignH"
>;

const MAX_WIDTH_SHARE = 0.3;

// A badge's padding around its text, as shares of the text's height.
const BADGE_PAD_X_SHARE = 0.4;
const BADGE_PAD_Y_SHARE = 0.3;

function getPlace(
  { placement, padding }: MergedPageNumberStyle,
  frame: RectCoordsDims,
): { x: number; alignH: AlignH } {
  switch (placement) {
    case "bottom-left":
      return { x: frame.x() + padding.pl(), alignH: "left" };
    case "bottom-center":
      return { x: frame.centerX(), alignH: "center" };
    case "bottom-right":
      return { x: frame.rightX() - padding.pr(), alignH: "right" };
    default:
      return assertNever(placement);
  }
}

function buildBadge(
  { mText, position, alignH }: PlacedPageNumber,
  s: MergedPageNumberStyle,
  frame: RectCoordsDims,
): PageNumberPrimitive["badge"] {
  const color = s.backgroundColor;
  const textW = mText.dims.w();
  const textH = mText.dims.h();
  const padX = textH * BADGE_PAD_X_SHARE;
  const padY = textH * BADGE_PAD_Y_SHARE;
  const rcd = new RectCoordsDims([
    getAlignedX(position.x(), -textW, alignH) - padX,
    position.y() - textH - padY,
    textW + padX * 2,
    textH + padY * 2,
  ]);
  switch (s.background) {
    case "none":
      return undefined;
    case "rect":
      return { rcd, color };
    case "circle": {
      const w = Math.max(rcd.w(), rcd.h());
      return {
        rcd: rcd.getAdjusted((r) => ({ x: r.x() - (w - r.w()) / 2, w })),
        rectRadius: rcd.h() / 2,
        color,
      };
    }
    case "triangle": {
      // A triangle fills a corner of the page, which its bottom centre is not.
      if (s.placement === "bottom-center") {
        return { rcd, color };
      }
      const atRight = s.placement === "bottom-right";
      const size = (atRight ? s.padding.pr() : s.padding.pl()) + padX + textW +
        (s.padding.pb() + padY + textH);
      const corner = atRight ? frame.rightX() : frame.x();
      return {
        path: cornerTriangle(corner, frame.bottomY(), size, atRight),
        color,
      };
    }
    default:
      return assertNever(s.background);
  }
}

function cornerTriangle(
  x: number,
  y: number,
  size: number,
  atRight: boolean,
): PathSegment[] {
  return [
    { type: "moveTo", x, y },
    { type: "lineTo", x: atRight ? x - size : x + size, y },
    { type: "lineTo", x, y: y - size },
  ];
}
