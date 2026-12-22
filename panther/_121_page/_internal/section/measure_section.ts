// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { affineRect, Coordinates } from "../../deps.ts";
import type {
  Affine,
  MeasuredText,
  MergedSectionStyle,
  RectCoordsDims,
  RenderContext,
  SceneElement,
} from "../../deps.ts";
import type {
  MeasuredByPageType,
  MeasuredSectionPage,
  SectionPageInputs,
} from "../../types.ts";
import {
  pageOverflow,
  stackOverflow,
  type StackPart,
} from "../page_overflow.ts";
import { getStartY, getTextX } from "../stack_placement.ts";
import {
  backgroundSurrounds,
  imageSurround,
  textSurround,
} from "../surrounds.ts";

export function measureSection(
  rc: RenderContext,
  bounds: RectCoordsDims,
  inputs: SectionPageInputs,
  style: MergedSectionStyle,
  intoScene: Affine,
): MeasuredByPageType<MeasuredSectionPage> {
  const sceneBounds = affineRect(intoScene, bounds);
  const paddedBounds = sceneBounds.getPadded(style.padding);

  const mSectionTitle = inputs.sectionTitle?.trim()
    ? rc.mText(
      inputs.sectionTitle.trim(),
      style.text.sectionTitle,
      paddedBounds.w(),
    )
    : undefined;

  const mSectionSubtitle = inputs.sectionSubtitle?.trim()
    ? rc.mText(
      inputs.sectionSubtitle.trim(),
      style.text.sectionSubtitle,
      paddedBounds.w(),
    )
    : undefined;

  const { elements, totalH, parts } = buildSectionStack(
    paddedBounds,
    style,
    mSectionTitle,
    mSectionSubtitle,
  );

  return {
    type: "section",
    inputs,
    bounds,
    style,
    ...pageOverflow(stackOverflow(parts, totalH, paddedBounds)),
    mSectionTitle,
    mSectionSubtitle,
    elements: [
      ...backgroundSurrounds(
        "sectionBackground",
        sceneBounds,
        style.background,
      ),
      ...(inputs.overlay
        ? [imageSurround("sectionOverlay", inputs.overlay, sceneBounds)]
        : []),
      ...elements,
    ],
  };
}

function buildSectionStack(
  paddedBounds: RectCoordsDims,
  { alignH, alignV, sectionTitleBottomPadding }: MergedSectionStyle,
  mSectionTitle: MeasuredText | undefined,
  mSectionSubtitle: MeasuredText | undefined,
): {
  elements: SceneElement[];
  totalH: number;
  parts: StackPart[];
} {
  const elements: SceneElement[] = [];
  const parts: StackPart[] = [];

  const sectionTitleH = mSectionTitle ? mSectionTitle.dims.h() : 0;
  const sectionSubtitleH = mSectionSubtitle ? mSectionSubtitle.dims.h() : 0;

  const titleGap = sectionTitleH > 0 && sectionSubtitleH > 0
    ? sectionTitleBottomPadding
    : 0;
  const totalH = sectionTitleH + titleGap + sectionSubtitleH;

  const textX = getTextX(paddedBounds, alignH);
  let currentY = getStartY(paddedBounds, alignV, totalH);

  const textMaxWidth = paddedBounds.w();

  if (mSectionTitle && sectionTitleH > 0) {
    elements.push(textSurround("sectionTitle", {
      mText: mSectionTitle,
      position: new Coordinates([textX, currentY]),
      alignH,
      alignV: "top",
    }, textMaxWidth));
    parts.push({
      id: "sectionTitle",
      height: sectionTitleH,
      width: mSectionTitle.dims.w(),
    });
    currentY += sectionTitleH + titleGap;
  }

  if (mSectionSubtitle && sectionSubtitleH > 0) {
    elements.push(textSurround("sectionSubtitle", {
      mText: mSectionSubtitle,
      position: new Coordinates([textX, currentY]),
      alignH,
      alignV: "top",
    }, textMaxWidth));
    parts.push({
      id: "sectionSubtitle",
      height: sectionSubtitleH,
      width: mSectionSubtitle.dims.w(),
    });
  }

  return { elements, totalH, parts };
}
