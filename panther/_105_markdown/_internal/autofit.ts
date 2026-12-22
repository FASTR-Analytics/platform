// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  CustomMarkdownStyle,
  DEFAULT_MIN_FONT_SIZE_DU,
  isOverflow,
  RectCoordsDims,
  type RenderContext,
} from "../deps.ts";
import type {
  HeldMarkdownBlocks,
  MarkdownAutofitOptions,
  MarkdownRendererInput,
  MeasuredFormattedText,
  MeasuredMarkdownBlock,
} from "../types.ts";
import { measureMarkdown } from "./measure_markdown.ts";

type ResolvedAutofitOptions = {
  minScale: number;
  maxScale: number;
  minFontSize: number;
};

// Shrink-to-fit is ON by default (per the sizing model, D6): only an explicit
// `false` opts out. `true`, an options object, or omitting it all enable it.
// maxScale is capped at 1 so markdown never grows; `minFontSize` (DU) is the
// font floor, DEFAULT_MIN_FONT_SIZE_DU by default as for figures; a page passes its
// own.
function resolveAutofitOptions(
  autofit: boolean | MarkdownAutofitOptions | undefined,
): ResolvedAutofitOptions | null {
  if (autofit === false) return null;
  if (autofit === true || autofit === undefined) {
    return {
      minScale: 0,
      maxScale: 1,
      minFontSize: DEFAULT_MIN_FONT_SIZE_DU,
    };
  }
  return {
    minScale: autofit.minScale ?? 0,
    // shrink-to-fit never grows
    maxScale: Math.min(autofit.maxScale ?? 1, 1),
    minFontSize: autofit.minFontSize ?? DEFAULT_MIN_FONT_SIZE_DU,
  };
}

// The scales shrink-to-fit chooses among, largest first: maxScale, the whole
// point sizes below its font size (with base 14 and maxScale 1, 13/14,
// 12/14, …), then the floor, the larger of minScale and minFontSize /
// baseFontSize (a 1 DU font when both are 0), never above maxScale. The floor
// is the last scale even where it falls between two whole points, so the minH
// measured there is a height the fit can reach. There is no grow path.
export function getAutofitScales(
  input: MarkdownRendererInput,
): number[] | undefined {
  const options = resolveAutofitOptions(input.autofit);
  if (!options) return undefined;
  const baseFontSize = paragraphFontSize(input);
  const stated = Math.max(
    options.minScale,
    options.minFontSize / baseFontSize,
  );
  const floor = Math.min(
    stated > 0 ? stated : 1 / baseFontSize,
    options.maxScale,
  );
  if (floor >= options.maxScale) return [options.maxScale];
  const steps: number[] = [];
  for (
    let pt = Math.ceil(baseFontSize * options.maxScale) - 1;
    pt / baseFontSize > floor;
    pt--
  ) {
    // A top that floating point puts a hair above a whole point
    // (15 × 0.2 = 3.0000000000000004) would otherwise repeat the top.
    if (pt / baseFontSize < options.maxScale) steps.push(pt / baseFontSize);
  }
  return [options.maxScale, ...steps, floor];
}

export function getHeightAtScale(
  rc: RenderContext,
  width: number,
  input: MarkdownRendererInput,
  scale: number,
): number {
  const bounds = new RectCoordsDims({ x: 0, y: 0, w: width, h: 99999 });
  // scale is threaded as the fitScale (shrink-to-fit factor), not style.scale.
  return measureMarkdown(rc, bounds, input, scale).bounds.h();
}

// Measured at width 0, every unbreakable run sits on a line of its own, so
// the widest line's overrun is the width the markdown needs.
export function getMinWidthAtScale(
  rc: RenderContext,
  input: MarkdownRendererInput,
  scale: number,
): number {
  const bounds = new RectCoordsDims({ x: 0, y: 0, w: 0, h: 99999 });
  return widestOverrun(measureMarkdown(rc, bounds, input, scale).blocks);
}

// A line this many times the paragraph font size long, about 40 characters,
// is the shortest that reads comfortably.
const COMFORTABLE_LINE_EMS = 20;

const UNWRAPPED_WIDTH = 99999;

// The narrowest width the markdown reads comfortably in at full size: its
// widest word, or a comfortable line, never wider than the markdown is with
// no line wrapped. The layout's optimizer reads it, so a text column narrower
// than a readable line scores as text that must shrink to read in it.
export function getMinComfortableWidth(
  rc: RenderContext,
  input: MarkdownRendererInput,
): number {
  return Math.max(
    getMinWidthAtScale(rc, input, 1),
    Math.min(
      getUnwrappedWidth(rc, input),
      COMFORTABLE_LINE_EMS * paragraphFontSize(input),
    ),
  );
}

function paragraphFontSize(input: MarkdownRendererInput): number {
  return new CustomMarkdownStyle(input.style).getMergedMarkdownStyle().text
    .paragraph.fontSize;
}

// The width its widest line takes with no line wrapped, its block's insets
// included.
function getUnwrappedWidth(
  rc: RenderContext,
  input: MarkdownRendererInput,
): number {
  const bounds = new RectCoordsDims({
    x: 0,
    y: 0,
    w: UNWRAPPED_WIDTH,
    h: 99999,
  });
  return measureMarkdown(rc, bounds, input, 1).blocks
    .flatMap(textWidths)
    .reduce(
      (width, { lineW, maxW }) =>
        Math.max(width, lineW + (UNWRAPPED_WIDTH - maxW)),
      0,
    );
}

// How far the widest line reaches past the width its block gives its text: the
// block's width less its insets (a list's indent, a blockquote's border and
// padding, a code block's padding). 0 where every line fits.
export function widestOverrun(blocks: MeasuredMarkdownBlock[]): number {
  return blocks
    .flatMap(textWidths)
    .reduce(
      (overrun, { lineW, maxW }) =>
        lineW > 0 ? Math.max(overrun, lineW - maxW) : overrun,
      0,
    );
}

export function findOptimalScale(
  rc: RenderContext,
  width: number,
  availableHeight: number,
  input: MarkdownRendererInput,
  scales: number[],
): number {
  return largestFittingScale(
    scales,
    (scale) =>
      !isOverflow(getMinWidthAtScale(rc, input, scale), width) &&
      !isOverflow(getHeightAtScale(rc, width, input, scale), availableHeight),
  );
}

export type AutofitSizeConstraints = {
  minH: number;
  idealH: number;
  maxH: number;
  minW: number;
};

export function getAutofitSizeConstraints(
  rc: RenderContext,
  width: number,
  input: MarkdownRendererInput,
  scales: number[],
): AutofitSizeConstraints {
  // The height at the scale the width alone forces, the one measure applies
  // where the height does not bind: a long word shrinks the whole markdown.
  const widthScale = largestFittingScale(
    scales,
    (scale) => !isOverflow(getMinWidthAtScale(rc, input, scale), width),
  );
  const idealH = getHeightAtScale(rc, width, input, widthScale);
  const floor = scales[scales.length - 1];
  const minH = floor === widthScale
    ? idealH
    : getHeightAtScale(rc, width, input, floor);
  // shrink-to-fit never grows, so maxH is the ideal height; empty markdown
  // grows, as a placeholder does.
  const maxH = input.markdown.trim() === "" ? Infinity : idealH;
  return { minH, idealH, maxH, minW: getMinWidthAtScale(rc, input, floor) };
}

// The top is tried first, since most markdown fits at it. The floor is the
// answer when no larger scale fits, so the search never tries it.
function largestFittingScale(
  scales: number[],
  fits: (scale: number) => boolean,
): number {
  if (fits(scales[0])) return scales[0];
  let best = scales[scales.length - 1];
  let lo = 1;
  let hi = scales.length - 2;
  while (lo <= hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (fits(scales[mid])) {
      best = scales[mid];
      hi = mid - 1;
    } else {
      lo = mid + 1;
    }
  }
  return best;
}

type TextWidth = { lineW: number; maxW: number };

function textWidths(block: MeasuredMarkdownBlock): TextWidth[] {
  switch (block.type) {
    case "paragraph":
    case "heading":
      return [formattedTextWidth(block)];
    case "list":
      return block.items.flatMap(heldTextWidths);
    case "blockquote":
      return heldTextWidths(block);
    case "code-block": {
      const inset = block.contentPosition.x() - block.bounds.x();
      const maxW = block.bounds.w() - 2 * inset;
      return block.lines.map((l) => ({ lineW: l.mText.dims.w(), maxW }));
    }
    case "horizontal-rule":
      return [];
  }
}

function heldTextWidths(
  { blocks, emptyLine }: HeldMarkdownBlocks,
): TextWidth[] {
  return emptyLine
    ? [formattedTextWidth(emptyLine)]
    : blocks.flatMap(textWidths);
}

function formattedTextWidth(
  { mFormattedText }: { mFormattedText: MeasuredFormattedText },
): TextWidth {
  return { lineW: mFormattedText.dims.w(), maxW: mFormattedText.maxWidth };
}
