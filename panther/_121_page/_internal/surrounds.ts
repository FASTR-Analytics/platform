// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  getAlignedX,
  getAlignedY,
  PAGE_ITEM_KEY,
  RectCoordsDims,
  withPaintedBounds,
} from "../deps.ts";
import type {
  Coordinates,
  LineStyle,
  MeasuredLogos,
  MeasuredText,
  PageBackgroundPrimitive,
  PageBackgroundStyle,
  PageImagePrimitive,
  PageLinePrimitive,
  PageTextId,
  PageTextPrimitive,
} from "../deps.ts";

// A surround stands for its fixed id, which no other surround of its page has,
// so the id is its key too.
export function surroundIdentity(
  id: string,
): { key: string; item: { [PAGE_ITEM_KEY]: string } } {
  return { key: id, item: { [PAGE_ITEM_KEY]: id } };
}

// None where the style sets none.
export function backgroundSurrounds(
  id: string,
  rcd: RectCoordsDims,
  background: PageBackgroundStyle,
): PageBackgroundPrimitive[] {
  return background === "none" ? [] : [
    withPaintedBounds({
      type: "page-background",
      ...surroundIdentity(id),
      rcd,
      background,
    }),
  ];
}

export function imageSurround(
  id: string,
  image: HTMLImageElement | string,
  rcd: RectCoordsDims,
  sourceRcd?: RectCoordsDims,
): PageImagePrimitive {
  return withPaintedBounds({
    type: "page-image",
    ...surroundIdentity(id),
    image,
    rcd,
    sourceRcd,
  });
}

export function logoSurrounds(
  idPrefix: "coverLogo" | "headerLogo" | "footerLogo",
  mLogos: MeasuredLogos<HTMLImageElement>,
): PageImagePrimitive[] {
  return mLogos.items.map(({ image, x, y, width, height }, i) =>
    imageSurround(
      `${idPrefix}${i}`,
      image,
      new RectCoordsDims([x, y, width, height]),
    )
  );
}

export function lineSurround(
  id: string,
  points: [Coordinates, Coordinates],
  style: LineStyle,
): PageLinePrimitive {
  return withPaintedBounds({
    type: "page-line",
    ...surroundIdentity(id),
    points,
    style,
  });
}

export function textSurround(
  id: PageTextId,
  text: PlacedText,
  maxW: number,
): PageTextPrimitive {
  return withPaintedBounds({
    type: "page-text",
    ...surroundIdentity(id),
    part: "label",
    hitBounds: textHitBounds(text, maxW),
    ...text,
  });
}

export function watermarkSurround(
  mText: MeasuredText,
  frame: RectCoordsDims,
): PageTextPrimitive {
  return withPaintedBounds({
    type: "page-text",
    ...surroundIdentity("watermark"),
    mText,
    position: frame.centerCoords(),
    alignH: "center",
    alignV: "middle",
  });
}

type PlacedText = Pick<
  PageTextPrimitive,
  "mText" | "position" | "alignH" | "alignV"
>;

function textHitBounds(
  { mText, position, alignH, alignV }: PlacedText,
  maxW: number,
): RectCoordsDims {
  const h = mText.dims.h();
  return new RectCoordsDims([
    getAlignedX(position.x(), -maxW, alignH),
    getAlignedY(position.y(), -h, alignV),
    maxW,
    h,
  ]);
}
