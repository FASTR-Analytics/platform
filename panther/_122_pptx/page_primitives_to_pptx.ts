// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { getBackgroundBaseColor, pathExtent } from "./deps.ts";
import type {
  AlignH,
  PageNumberPrimitive,
  PathSegment,
  Primitive,
  RectCoordsDims,
} from "./deps.ts";
import { imageToDataUrl, pptxColor, rcdToSlidePosition } from "./pptx_units.ts";
import { addLineToSlide, addRectToSlide } from "./shapes_to_pptx.ts";
import { addMeasuredTextToSlide } from "./text_to_pptx.ts";
import type { CreateCanvasRenderContext, PptxSlide } from "./types.ts";

// `pageW` is the width of the page scene's frame. PowerPoint is given a
// pattern's base colour alone.
export function addPagePrimitiveToSlide(
  slide: PptxSlide,
  primitive: Primitive,
  pageW: number,
  createCanvasRenderContext: CreateCanvasRenderContext,
): void {
  switch (primitive.type) {
    case "page-background":
      addRectToSlide(slide, primitive.rcd, {
        fillColor: getBackgroundBaseColor(primitive.background),
      });
      return;
    case "content-item-background":
      addRectToSlide(slide, primitive.rcd, primitive.style);
      return;
    case "page-image":
      addImageToSlide(
        slide,
        primitive.image,
        primitive.rcd,
        primitive.sourceRcd,
        createCanvasRenderContext,
      );
      return;
    case "page-line": {
      const [from, to] = primitive.points;
      addLineToSlide(
        slide,
        [from.asObject(), to.asObject()],
        primitive.style,
      );
      return;
    }
    // The watermark has no hit rect: it may be as wide as the page.
    case "page-text":
      addMeasuredTextToSlide(
        slide,
        primitive,
        primitive.hitBounds?.w() ?? pageW,
      );
      return;
    case "page-number":
      addPageNumberToSlide(slide, primitive);
      return;
    // A page's annotations are not written.
    case "annotation-rect":
      return;
    default:
      throw new Error(`Not a primitive of a page: ${primitive.type}`);
  }
}

export function addImageToSlide(
  slide: PptxSlide,
  image: HTMLImageElement | string,
  rcd: RectCoordsDims,
  sourceRcd: RectCoordsDims | undefined,
  createCanvasRenderContext: CreateCanvasRenderContext,
): void {
  slide.addImage({
    data: typeof image === "string"
      ? image
      : imageToDataUrl(image, createCanvasRenderContext, sourceRcd),
    ...rcdToSlidePosition(rcd),
  });
}

// The font PowerPoint sets a page number in can make it wider than it was
// measured, which in a box of its own width would break it over two lines, so
// its text box is this many times its text's width.
const PAGE_NUMBER_BOX_WIDTHS = 2;

function addPageNumberToSlide(
  slide: PptxSlide,
  { mText, position, alignH, badge }: PageNumberPrimitive,
): void {
  if (badge && "rcd" in badge) {
    addRectToSlide(slide, badge.rcd, {
      fillColor: badge.color,
      rectRadius: badge.rectRadius,
    });
  } else if (badge) {
    addCornerTriangleToSlide(slide, badge.path, badge.color, alignH);
  }
  addMeasuredTextToSlide(
    slide,
    { mText, position, alignH, alignV: "bottom" },
    mText.dims.w() * PAGE_NUMBER_BOX_WIDTHS,
  );
}

// The triangle fills the bottom corner of the page its number stands in, and
// PowerPoint's right triangle has its right angle at the bottom left.
function addCornerTriangleToSlide(
  slide: PptxSlide,
  path: PathSegment[],
  color: string,
  alignH: AlignH,
): void {
  const rcd = pathExtent(path, { fill: { color } });
  if (rcd === undefined) {
    return;
  }
  slide.addShape("rtTriangle", {
    ...rcdToSlidePosition(rcd),
    fill: pptxColor(color),
    flipH: alignH === "right",
  });
}
