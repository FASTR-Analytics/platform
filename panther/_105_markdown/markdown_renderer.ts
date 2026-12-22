// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  findOptimalScale,
  getAutofitScales,
  getAutofitSizeConstraints,
  getMinComfortableWidth,
  getMinWidthAtScale,
  widestOverrun,
} from "./_internal/autofit.ts";
import { identifyBlocks } from "./_internal/block_identity.ts";
import { measureMarkdown } from "./_internal/measure_markdown.ts";
import {
  isOverflow,
  RectCoordsDims,
  type RenderContext,
  type Renderer,
  renderScene,
  type SizeConstraints,
} from "./deps.ts";
import type {
  MarkdownOverflowCause,
  MarkdownRendererInput,
  MeasuredMarkdown,
} from "./types.ts";

function measureWithAutofit(
  rc: RenderContext,
  bounds: RectCoordsDims,
  input: MarkdownRendererInput,
  scale: number,
): MeasuredMarkdown {
  const scales = getAutofitScales(input, scale);
  const autofitScale = scales &&
    findOptimalScale(rc, bounds.w(), bounds.h(), input, scales);
  const { blocks, height } = measureMarkdown(
    rc,
    bounds.w(),
    input,
    autofitScale ?? 1,
  );
  // A line past its block's width is one unbreakable run, so the rect's width
  // and the widest overrun are the width getMinWidthAtScale measures at 0,
  // read from the blocks already measured.
  const causes: MarkdownOverflowCause[] = [
    { axis: "height", need: height, available: bounds.h() },
    {
      axis: "width",
      need: bounds.w() + widestOverrun(blocks),
      available: bounds.w(),
    },
  ];
  const overflowCauses = causes.filter(({ need, available }) =>
    isOverflow(need, available)
  );
  return {
    inputs: input,
    bounds: new RectCoordsDims({
      x: bounds.x(),
      y: bounds.y(),
      w: bounds.w(),
      h: height,
    }),
    scene: {
      frame: { x: 0, y: 0, w: bounds.w(), h: bounds.h() },
      elements: identifyBlocks(blocks),
    },
    ...(autofitScale === undefined ? {} : { autofitScale }),
    overflow: overflowCauses.length > 0,
    overflowCauses,
  };
}

function renderMeasured(
  rc: RenderContext,
  { bounds, scene }: MeasuredMarkdown,
): void {
  rc.withTransform(
    { sf: 1, origin: { x: bounds.x(), y: bounds.y() } },
    () => renderScene(rc, scene),
  );
}

export const MarkdownRenderer: Renderer<
  MarkdownRendererInput,
  MeasuredMarkdown
> = {
  isType(inputs: unknown): inputs is MarkdownRendererInput {
    return (
      typeof inputs === "object" &&
      inputs !== null &&
      "markdown" in inputs &&
      typeof (inputs as MarkdownRendererInput).markdown === "string"
    );
  },

  measure(
    rc: RenderContext,
    bounds: RectCoordsDims,
    input: MarkdownRendererInput,
    scale = 1,
  ): MeasuredMarkdown {
    return measureWithAutofit(rc, bounds, input, scale);
  },

  render: renderMeasured,

  measureAndRender(
    rc: RenderContext,
    bounds: RectCoordsDims,
    input: MarkdownRendererInput,
  ): void {
    renderMeasured(rc, measureWithAutofit(rc, bounds, input, 1));
  },

  getIdealHeight(
    rc: RenderContext,
    width: number,
    input: MarkdownRendererInput,
  ): SizeConstraints {
    const scales = getAutofitScales(input, 1);

    const minComfortableWidth = getMinComfortableWidth(rc, input);
    const neededScalingToFitWidth: "none" | number =
      width >= minComfortableWidth ? 1.0 : width / minComfortableWidth;

    if (scales) {
      const constraints = getAutofitSizeConstraints(
        rc,
        width,
        input,
        scales,
      );
      return { ...constraints, neededScalingToFitWidth, minComfortableWidth };
    }

    const h = measureMarkdown(rc, width, input, 1).height;

    // Empty markdown should be growable (like placeholder)
    const maxH = input.markdown.trim() === "" ? Infinity : h;

    return {
      minH: h,
      idealH: h,
      maxH,
      // Without autofit the floor scale is 1.
      minW: getMinWidthAtScale(rc, input, 1),
      neededScalingToFitWidth,
      minComfortableWidth,
    };
  },
};
