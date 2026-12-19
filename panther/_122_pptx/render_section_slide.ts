// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  type AlignV,
  getBackgroundBaseColor,
  getColor,
  isPatternConfig,
} from "./deps.ts";
import type { MeasuredSectionPage, RenderContext } from "./deps.ts";
import {
  imageToDataUrl,
  pixelsToInches,
  pixelsToPoints,
  pptxColor,
  rcdToSlidePosition,
} from "./pptx_units.ts";
import { mapFontForPptx } from "./font_mapping.ts";
import { addMeasuredTextToSlide } from "./text_to_pptx.ts";
import type {
  CreateCanvasRenderContext,
  PptxGenJSInstance,
  PptxSlide,
} from "./types.ts";

export function renderSectionSlide(
  rc: RenderContext,
  pptx: PptxGenJSInstance,
  measured: MeasuredSectionPage,
  createCanvasRenderContext: CreateCanvasRenderContext,
): PptxSlide {
  const slide = pptx.addSlide() as unknown as PptxSlide;
  const inputs = measured.inputs;
  const bounds = measured.bounds;
  const s = measured.style;

  // Background
  const bg = pptxColor(
    getColor(getBackgroundBaseColor(s.background)),
  );
  slide.addShape("rect", {
    x: 0,
    y: 0,
    w: pixelsToInches(bounds.w()),
    h: pixelsToInches(bounds.h()),
    fill: bg,
    line: { ...bg, width: 0 },
  });

  // Split background
  if (measured.splitImageBounds && measured.splitBackground) {
    const splitBg = measured.splitBackground;
    const splitColor = isPatternConfig(splitBg)
      ? getColor(splitBg.baseColor)
      : getColor(splitBg);
    slide.addShape("rect", {
      ...rcdToSlidePosition(measured.splitImageBounds),
      fill: pptxColor(splitColor),
      line: { width: 0 },
    });
  }
  if (measured.measuredSplitImage) {
    const splitImg = measured.measuredSplitImage;
    const imgDataUrl = imageToDataUrl(
      splitImg.inputs.image as HTMLImageElement,
      createCanvasRenderContext,
    );
    slide.addImage({
      data: imgDataUrl,
      x: pixelsToInches(splitImg.drawX),
      y: pixelsToInches(splitImg.drawY),
      w: pixelsToInches(splitImg.drawW),
      h: pixelsToInches(splitImg.drawH),
    });
  }

  // Overlay image
  if (inputs.overlay) {
    const overlayDataUrl = imageToDataUrl(
      inputs.overlay,
      createCanvasRenderContext,
    );
    slide.addImage({
      data: overlayDataUrl,
      x: 0,
      y: 0,
      w: pixelsToInches(bounds.w()),
      h: pixelsToInches(bounds.h()),
    });
  }

  // Calculate total height and position based on alignment
  const paddedBounds = bounds.getPadded(s.padding);
  const sectionTitleH = measured.mSectionTitle
    ? measured.mSectionTitle.dims.h()
    : 0;
  const sectionSubtitleH = measured.mSectionSubtitle
    ? measured.mSectionSubtitle.dims.h()
    : 0;

  const titleGap = sectionTitleH > 0 && sectionSubtitleH > 0
    ? s.sectionTitleBottomPadding
    : 0;
  const totalH = sectionTitleH + titleGap + sectionSubtitleH;
  let currentY = getStartY(paddedBounds, s.alignV, totalH);

  // Render each text element at its measured position
  if (measured.mSectionTitle && sectionTitleH > 0) {
    addMeasuredTextToSlide(
      slide,
      measured.mSectionTitle,
      paddedBounds.x(),
      currentY,
      paddedBounds.w(),
      s.alignH,
    );
    currentY += sectionTitleH + titleGap;
  }

  if (measured.mSectionSubtitle && sectionSubtitleH > 0) {
    addMeasuredTextToSlide(
      slide,
      measured.mSectionSubtitle,
      paddedBounds.x(),
      currentY,
      paddedBounds.w(),
      s.alignH,
    );
  }

  // Watermark
  if (inputs.watermark) {
    const mText = rc.mText(inputs.watermark, s.text.watermark, bounds.w());
    slide.addText(inputs.watermark, {
      x: pixelsToInches(bounds.x()),
      y: pixelsToInches(bounds.centerY() - mText.dims.h() / 2),
      w: pixelsToInches(bounds.w()),
      h: pixelsToInches(mText.dims.h()),
      fontFace: mapFontForPptx(mText.ti.font.fontFamily),
      fontSize: pixelsToPoints(mText.ti.fontSize),
      ...pptxColor(mText.ti.color),
      align: "center",
      valign: "middle",
      margin: 0,
    });
  }

  return slide;
}

function getStartY(
  paddedBounds: import("./deps.ts").RectCoordsDims,
  alignV: AlignV,
  totalH: number,
): number {
  switch (alignV) {
    case "top":
      return paddedBounds.y();
    case "bottom":
      return paddedBounds.bottomY() - totalH;
    case "middle":
      return paddedBounds.centerY() - totalH / 2;
  }
}
