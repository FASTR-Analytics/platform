// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { affineRect, CustomPageStyle, ImageRenderer } from "../deps.ts";
import type {
  Affine,
  MergedSplitConfig,
  RectCoordsDims,
  RenderContext,
  SceneElement,
} from "../deps.ts";
import type {
  MeasuredByPageType,
  MeasuredCoverPage,
  MeasuredFreeformPage,
  MeasuredPage,
  MeasuredSectionPage,
  PageInputs,
} from "../types.ts";
import { buildAnnotationRects } from "./annotation_rects.ts";
import { measureCover } from "./cover/measure_cover.ts";
import { measureFreeform } from "./freeform/measure_freeform.ts";
import { measurePageNumber } from "./page_number.ts";
import { measureSection } from "./section/measure_section.ts";
import { computeSplitBounds } from "./split_bounds.ts";
import {
  backgroundSurrounds,
  imageSurround,
  watermarkSurround,
} from "./surrounds.ts";

export function measurePage(
  rc: RenderContext,
  bounds: RectCoordsDims,
  inputs: PageInputs,
): MeasuredPage {
  const pageStyle = new CustomPageStyle(inputs.style);
  // The bounds' DU into the scene's, whose origin is the bounds' corner.
  const intoScene = { sf: 1, origin: { x: -bounds.x(), y: -bounds.y() } };
  const split = measureSplit(
    rc,
    bounds,
    getSplitConfig(inputs.type, pageStyle),
    inputs.splitImage,
    intoScene,
  );
  const { elements, dividers, ...measured } = measureByPageType(
    rc,
    split.contentBounds,
    inputs,
    pageStyle,
    intoScene,
  );
  const { style } = measured;
  const frame = affineRect(intoScene, bounds);
  const watermark = inputs.watermark?.trim();
  return {
    ...measured,
    ...split.fields,
    fullPageBounds: bounds,
    scene: {
      frame: frame.asObject(),
      elements: [
        ...split.surrounds,
        ...elements,
        ...(watermark
          ? [
            watermarkSurround(
              rc.mText(watermark, style.text.watermark, frame.w()),
              frame,
            ),
          ]
          : []),
        ...(inputs.pageNumber
          ? [
            measurePageNumber(
              rc,
              inputs.pageNumber,
              style.text.pageNumber,
              style.pageNumber,
              frame,
            ),
          ]
          : []),
        ...buildAnnotationRects(
          inputs.annotations ?? [],
          frame,
          style.alreadyScaledValue,
        ),
      ],
      dividers,
    },
  };
}

function measureByPageType(
  rc: RenderContext,
  bounds: RectCoordsDims,
  inputs: PageInputs,
  pageStyle: CustomPageStyle,
  intoScene: Affine,
):
  | MeasuredByPageType<MeasuredCoverPage>
  | MeasuredByPageType<MeasuredSectionPage>
  | MeasuredByPageType<MeasuredFreeformPage> {
  switch (inputs.type) {
    case "cover":
      return measureCover(
        rc,
        bounds,
        inputs,
        pageStyle.getMergedCoverStyle(),
        intoScene,
      );
    case "section":
      return measureSection(
        rc,
        bounds,
        inputs,
        pageStyle.getMergedSectionStyle(),
        intoScene,
      );
    case "freeform":
      return measureFreeform(
        rc,
        bounds,
        inputs,
        pageStyle.getMergedFreeformStyle(),
        intoScene,
      );
    default: {
      const _exhaustive: never = inputs;
      throw new Error(`Unknown page type: ${_exhaustive}`);
    }
  }
}

type MeasuredSplit = {
  contentBounds: RectCoordsDims;
  fields: Pick<
    MeasuredPage,
    "measuredSplitImage" | "splitImageBounds" | "splitBackground"
  >;
  surrounds: SceneElement[];
};

function measureSplit(
  rc: RenderContext,
  bounds: RectCoordsDims,
  config: MergedSplitConfig,
  image: HTMLImageElement | undefined,
  intoScene: Affine,
): MeasuredSplit {
  if (config.placement === "none") {
    return { contentBounds: bounds, fields: {}, surrounds: [] };
  }
  const { splitBounds, contentBounds } = computeSplitBounds(bounds, config);
  const measuredSplitImage = image &&
    ImageRenderer.measure(rc, splitBounds, { image, fit: "cover" });
  return {
    contentBounds,
    fields: {
      measuredSplitImage,
      splitImageBounds: splitBounds,
      splitBackground: config.background,
    },
    surrounds: [
      ...backgroundSurrounds(
        "splitBackground",
        affineRect(intoScene, splitBounds),
        config.background,
      ),
      ...(measuredSplitImage
        ? [
          imageSurround(
            "splitImage",
            measuredSplitImage.inputs.image,
            affineRect(intoScene, measuredSplitImage.bounds),
            measuredSplitImage.sourceRcd,
          ),
        ]
        : []),
    ],
  };
}

function getSplitConfig(
  pageType: PageInputs["type"],
  pageStyle: CustomPageStyle,
): MergedSplitConfig {
  switch (pageType) {
    case "cover":
      return pageStyle.getMergedCoverStyle().split;
    case "section":
      return pageStyle.getMergedSectionStyle().split;
    case "freeform":
      return pageStyle.getMergedFreeformStyle().split;
  }
}
