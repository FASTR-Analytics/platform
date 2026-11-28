// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  buildCanvasRenderContext,
  type CreateCanvas,
  getExportDevicePxPerDu,
  type MeasuredPage,
  type MeasuredText,
  type MergedPageNumberStyle,
  type PageInputs,
  PageRenderer,
  RectCoordsDims,
  type RenderContext,
  type SlideExportSizeOptions,
} from "./deps.ts";
import type {
  CreateCanvasRenderContext,
  PptxGenJSInstance,
  PptxSlide,
} from "./types.ts";
import { pixelsToInches, pixelsToPoints, pptxColor } from "./pptx_units.ts";
import { mapFontForPptx } from "./font_mapping.ts";
import { renderCoverSlide } from "./render_cover_slide.ts";
import { renderSectionSlide } from "./render_section_slide.ts";
import { renderFreeformSlide } from "./render_freeform_slide.ts";

// Every caller of `pagesToPptx` builds its canvas factory here, so the scene
// rig draws a deck's rasters through the exports' own.
export function canvasRenderContextFactory(
  createCanvas: CreateCanvas,
): CreateCanvasRenderContext {
  return (frame, devicePxPerDu) =>
    buildCanvasRenderContext(createCanvas, frame, devicePxPerDu);
}

export function pagesToPptx(
  pptx: PptxGenJSInstance,
  rc: RenderContext,
  pages: PageInputs[],
  createCanvasRenderContext: CreateCanvasRenderContext,
  opts: SlideExportSizeOptions,
): PptxGenJSInstance {
  if (!pages || pages.length === 0) {
    throw new Error("At least one page is required");
  }

  pptx.defineLayout({
    name: "CUSTOM",
    width: pixelsToInches(opts.pageWidthDu),
    height: pixelsToInches(opts.pageHeightDu),
  });
  pptx.layout = "CUSTOM";

  const bounds = new RectCoordsDims([
    0,
    0,
    opts.pageWidthDu,
    opts.pageHeightDu,
  ]);
  const figureDevicePxPerDu = getExportDevicePxPerDu(
    opts.outputWidthPx,
    opts.pageWidthDu,
  );

  for (const page of pages) {
    const measured = PageRenderer.measure(rc, bounds, page);
    renderSlideFromMeasured(
      rc,
      pptx,
      measured,
      createCanvasRenderContext,
      figureDevicePxPerDu,
    );
  }

  return pptx;
}

function renderSlideFromMeasured(
  rc: RenderContext,
  pptx: PptxGenJSInstance,
  measured: MeasuredPage,
  createCanvasRenderContext: CreateCanvasRenderContext,
  figureDevicePxPerDu: number,
): void {
  let slide: PptxSlide;
  switch (measured.type) {
    case "cover":
      slide = renderCoverSlide(rc, pptx, measured, createCanvasRenderContext);
      break;
    case "section":
      slide = renderSectionSlide(rc, pptx, measured, createCanvasRenderContext);
      break;
    case "freeform":
      slide = renderFreeformSlide(
        rc,
        pptx,
        measured,
        createCanvasRenderContext,
        figureDevicePxPerDu,
      );
      break;
  }

  if (measured.inputs.pageNumber) {
    const pageNumberStyle = measured.style.pageNumber;
    const textStyle = measured.style.text.pageNumber;
    const pad = pageNumberStyle.padding;
    const mText = rc.mText(
      measured.inputs.pageNumber,
      textStyle,
      measured.bounds.w() * 0.3,
    );

    const [x, alignH] = pageNumberStyle.placement === "bottom-left"
      ? [measured.bounds.x() + pad.pl(), "left" as const]
      : pageNumberStyle.placement === "bottom-center"
      ? [measured.bounds.centerX() - mText.dims.w() / 2, "center" as const]
      : [
        measured.bounds.rightX() - pad.pr() - mText.dims.w(),
        "right" as const,
      ];

    if (pageNumberStyle.background !== "none") {
      renderPptxPageNumberBackground(
        slide,
        pageNumberStyle,
        mText,
        x,
        measured,
      );
    }

    slide.addText(measured.inputs.pageNumber, {
      x: pixelsToInches(x),
      y: pixelsToInches(
        measured.bounds.bottomY() - pad.pb() - mText.dims.h(),
      ),
      w: pixelsToInches(mText.dims.w()),
      h: pixelsToInches(mText.dims.h()),
      fontFace: mapFontForPptx(mText.ti.font.fontFamily),
      fontSize: pixelsToPoints(mText.ti.fontSize),
      ...pptxColor(mText.ti.color),
      align: alignH,
      valign: "bottom",
      margin: 0,
    });
  }
}

function renderPptxPageNumberBackground(
  slide: PptxSlide,
  s: MergedPageNumberStyle,
  mText: MeasuredText,
  textX: number,
  measured: MeasuredPage,
): void {
  const bg = s.background;
  const fill = pptxColor(s.backgroundColor);
  const pad = s.padding;
  const textW = mText.dims.w();
  const textH = mText.dims.h();
  const bgPadH = textH * 0.4;
  const bgPadV = textH * 0.3;
  const textY = measured.bounds.bottomY() - pad.pb() - textH;

  const rectLeft = textX - bgPadH;
  const rectTop = textY - bgPadV;
  const rectW = textW + bgPadH * 2;
  const rectH = textH + bgPadV * 2;

  if (bg === "triangle") {
    const placement = s.placement;
    if (placement === "bottom-center") {
      slide.addShape("rect", {
        x: pixelsToInches(rectLeft),
        y: pixelsToInches(rectTop),
        w: pixelsToInches(rectW),
        h: pixelsToInches(rectH),
        fill,
        line: { width: 0 },
      });
      return;
    }
    const triSize = Math.max(rectW, rectH) * 3;
    const pageBottom = measured.bounds.bottomY();
    slide.addShape("rtTriangle", {
      x: pixelsToInches(
        placement === "bottom-right"
          ? measured.bounds.rightX() - triSize
          : measured.bounds.x(),
      ),
      y: pixelsToInches(pageBottom - triSize),
      w: pixelsToInches(triSize),
      h: pixelsToInches(triSize),
      fill,
      line: { width: 0 },
      flipH: placement === "bottom-right",
    });
  } else if (bg === "circle") {
    slide.addShape("roundRect", {
      x: pixelsToInches(rectLeft),
      y: pixelsToInches(rectTop),
      w: pixelsToInches(rectW),
      h: pixelsToInches(rectH),
      rectRadius: pixelsToInches(rectH / 2),
      fill,
      line: { width: 0 },
    });
  } else {
    slide.addShape("rect", {
      x: pixelsToInches(rectLeft),
      y: pixelsToInches(rectTop),
      w: pixelsToInches(rectW),
      h: pixelsToInches(rectH),
      fill,
      line: { width: 0 },
    });
  }
}
