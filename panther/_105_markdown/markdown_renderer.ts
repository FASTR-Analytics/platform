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
import { measureMarkdown } from "./_internal/measure_markdown.ts";
import { renderMarkdown } from "./_internal/render_markdown.ts";
import {
  isOverflow,
  RectCoordsDims,
  type RenderContext,
  type Renderer,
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
): MeasuredMarkdown {
  const scales = getAutofitScales(input);
  const autofitScale = scales &&
    findOptimalScale(rc, bounds.w(), bounds.h(), input, scales);
  const scale = autofitScale ?? 1;
  const measured = measureMarkdown(rc, bounds, input, scale);
  // A line past its item's width is one unbreakable run, so the rect's width
  // and the widest overrun are the width getMinWidthAtScale measures at 0,
  // read from the items already measured.
  const causes: MarkdownOverflowCause[] = [
    { axis: "height", need: measured.bounds.h(), available: bounds.h() },
    {
      axis: "width",
      need: bounds.w() + widestOverrun(measured.markdownItems),
      available: bounds.w(),
    },
  ];
  const overflowCauses = causes.filter(({ need, available }) =>
    isOverflow(need, available)
  );
  return {
    ...measured,
    ...(autofitScale === undefined ? {} : { autofitScale }),
    overflow: overflowCauses.length > 0,
    overflowCauses,
  };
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
  ): MeasuredMarkdown {
    return measureWithAutofit(rc, bounds, input);
  },

  render(rc: RenderContext, measured: MeasuredMarkdown): void {
    renderMarkdown(rc, measured);
  },

  measureAndRender(
    rc: RenderContext,
    bounds: RectCoordsDims,
    input: MarkdownRendererInput,
  ): MeasuredMarkdown {
    const measured = measureWithAutofit(rc, bounds, input);
    renderMarkdown(rc, measured);
    return measured;
  },

  getIdealHeight(
    rc: RenderContext,
    width: number,
    input: MarkdownRendererInput,
  ): SizeConstraints {
    const scales = getAutofitScales(input);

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

    const bounds = new RectCoordsDims({ x: 0, y: 0, w: width, h: 99999 });
    const measured = measureMarkdown(rc, bounds, input);
    const h = measured.bounds.h();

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
