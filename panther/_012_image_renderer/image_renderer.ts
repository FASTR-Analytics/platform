// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  assertNever,
  type Measured,
  RectCoordsDims,
  type RenderContext,
  type Renderer,
  type SizeConstraints,
} from "./deps.ts";

// =============================================================================
// Types
// =============================================================================

/**
 * Input configuration for rendering an image.
 *
 * **Important: `fit: "cover"` limitation**
 *
 * The `cover` fit mode requires source cropping, which only works when `image`
 * is an HTMLImageElement (or @gfx/canvas Image wrapper). When `image` is a
 * data URL string, `cover` mode falls back to `fill` behavior because:
 *
 * - Source cropping requires the 9-parameter canvas drawImage() API
 * - Data URL strings cannot be directly cropped without first loading into an
 *   Image object, which is async and platform-specific (browser vs Deno)
 * - There's no sync, cross-platform way to load a data URL into a croppable image
 *
 * If you need true `cover` behavior, pre-load your images:
 * - Deno: Use `loadImage()` from the skia_canvas module
 * - Browser: Use `new Image()` with `await onload`
 *
 * Then pass the loaded HTMLImageElement to `image` instead of a data URL string.
 */
export type ImageInputs = {
  /** The image source - HTMLImageElement for full functionality, or data URL string (with cover mode limitation) */
  image: HTMLImageElement | string;
  /** Width in pixels (required when image is a string) */
  width?: number;
  /** Height in pixels (required when image is a string) */
  height?: number;
  /** Fit mode: "contain" (default), "cover" (see limitation above), or "fill" */
  fit?: "contain" | "cover" | "fill";
  /** Alignment within bounds when using contain mode */
  align?: "center" | "top" | "bottom" | "left" | "right";
};

// Its bounds are the rect it is drawn in.
export type MeasuredImage = Measured<ImageInputs> & {
  // The part of the image a cover fit draws, in the image's own pixels.
  sourceRcd?: RectCoordsDims;
};

// =============================================================================
// Renderer
// =============================================================================

export const ImageRenderer: Renderer<ImageInputs, MeasuredImage> = {
  isType(inputs: unknown): inputs is ImageInputs {
    if (typeof inputs !== "object" || inputs === null || !("image" in inputs)) {
      return false;
    }
    const img = (inputs as ImageInputs).image;
    return typeof img === "string" ||
      (typeof HTMLImageElement !== "undefined" &&
        img instanceof HTMLImageElement) ||
      (img != null && typeof img === "object" && "src" in img &&
        "width" in img && "height" in img);
  },

  measure: measureImage,
  render: renderImage,

  measureAndRender(
    rc: RenderContext,
    bounds: RectCoordsDims,
    inputs: ImageInputs,
  ): void {
    const measured = measureImage(rc, bounds, inputs);
    renderImage(rc, measured);
  },

  getIdealHeight(
    _rc: RenderContext,
    width: number,
    inputs: ImageInputs,
  ): SizeConstraints {
    const imgW = typeof inputs.image === "string"
      ? inputs.width!
      : inputs.image.width;
    const imgH = typeof inputs.image === "string"
      ? inputs.height!
      : inputs.image.height;
    const aspectRatio = imgH / imgW;
    const idealH = width * aspectRatio;
    return { minH: 0, idealH, maxH: Infinity, minW: 0 };
  },
};

// =============================================================================
// Helper Functions
// =============================================================================

function measureImage(
  _rc: RenderContext,
  bounds: RectCoordsDims,
  inputs: ImageInputs,
): MeasuredImage {
  const fit = inputs.fit ?? "contain";
  const imgW = typeof inputs.image === "string"
    ? inputs.width!
    : inputs.image.width;
  const imgH = typeof inputs.image === "string"
    ? inputs.height!
    : inputs.image.height;

  switch (fit) {
    case "fill":
      return { inputs, bounds };
    // A data URL cannot be cut, so it is drawn whole, as "fill" draws it (see
    // ImageInputs).
    case "cover":
      return {
        inputs,
        bounds,
        sourceRcd: typeof inputs.image === "string"
          ? undefined
          : coverSourceRcd(imgW, imgH, bounds),
      };
    case "contain":
      return {
        inputs,
        bounds: containRcd(imgW / imgH, bounds, inputs.align ?? "center"),
      };
    default:
      return assertNever(fit);
  }
}

// The largest part of the image, about its centre, with the bounds'
// proportions.
function coverSourceRcd(
  imgW: number,
  imgH: number,
  bounds: RectCoordsDims,
): RectCoordsDims {
  const boundsAspect = bounds.w() / bounds.h();
  const isWider = imgW / imgH > boundsAspect;
  const w = isWider ? imgH * boundsAspect : imgW;
  const h = isWider ? imgH : imgW / boundsAspect;
  return new RectCoordsDims([(imgW - w) / 2, (imgH - h) / 2, w, h]);
}

// The largest rect of the image's proportions inside the bounds.
function containRcd(
  imgAspect: number,
  bounds: RectCoordsDims,
  align: NonNullable<ImageInputs["align"]>,
): RectCoordsDims {
  const isWider = imgAspect > bounds.w() / bounds.h();
  const w = isWider ? bounds.w() : bounds.h() * imgAspect;
  const h = isWider ? bounds.w() / imgAspect : bounds.h();
  const centredX = bounds.x() + (bounds.w() - w) / 2;
  const centredY = bounds.y() + (bounds.h() - h) / 2;
  switch (align) {
    case "center":
      return new RectCoordsDims([centredX, centredY, w, h]);
    case "left":
      return new RectCoordsDims([bounds.x(), centredY, w, h]);
    case "right":
      return new RectCoordsDims([
        bounds.x() + bounds.w() - w,
        centredY,
        w,
        h,
      ]);
    case "top":
      return new RectCoordsDims([centredX, bounds.y(), w, h]);
    case "bottom":
      return new RectCoordsDims([
        centredX,
        bounds.y() + bounds.h() - h,
        w,
        h,
      ]);
    default:
      return assertNever(align);
  }
}

function renderImage(
  rc: RenderContext,
  { inputs, bounds, sourceRcd }: MeasuredImage,
): void {
  if (sourceRcd === undefined) {
    rc.rImage(inputs.image, bounds.x(), bounds.y(), bounds.w(), bounds.h());
    return;
  }
  rc.rImage(
    inputs.image,
    sourceRcd.x(),
    sourceRcd.y(),
    sourceRcd.w(),
    sourceRcd.h(),
    bounds.x(),
    bounds.y(),
    bounds.w(),
    bounds.h(),
  );
}
