// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  createPerScaleMeasureCache,
  measureTable,
  type PerScaleMeasureCache,
} from "./_internal/measure_table.ts";
import { renderTable } from "./_internal/render_table.ts";
import {
  buildFitReport,
  computeFloorScale,
  CustomFigureStyle,
  findFitScaleWithFloor,
  memoizeByScale,
  RectCoordsDims,
  type RenderContext,
  type Renderer,
  resolveFigureAutofitOptions,
  type SizeConstraints,
} from "./deps.ts";
import type { TableInputs } from "./mod.ts";
import type { MeasuredTable } from "./types.ts";

function sizeAtScale(
  rc: RenderContext,
  width: number,
  inputs: TableInputs,
  scale: number,
  cache?: PerScaleMeasureCache,
): { minWidth: number; idealHeight: number } {
  const dummyRcd = new RectCoordsDims({ x: 0, y: 0, w: width, h: 9999 });
  const mTable = measureTable(rc, dummyRcd, inputs, scale, cache);
  return {
    minWidth: mTable.measuredInfo.minComfortableWidth,
    idealHeight: mTable.measuredInfo.finalContentH +
      mTable.extraHeightDueToSurrounds,
  };
}

function measureWithAutofit(
  rc: RenderContext,
  bounds: RectCoordsDims,
  inputs: TableInputs,
): MeasuredTable {
  const autofitOpts = resolveFigureAutofitOptions(inputs.autofit);

  if (!autofitOpts) {
    return measureTable(rc, bounds, inputs);
  }

  // shrink-to-fit for BOTH width and height, with a legibility floor + cramped.
  const baseFontSizeDu = new CustomFigureStyle(inputs.style).baseFontSize;
  // One cache per autofit run: the final measure at the chosen scale reads
  // the word and natural widths its probe at that scale measured.
  const cache = createPerScaleMeasureCache();
  const getSizeAtScale = memoizeByScale((scale: number) =>
    sizeAtScale(rc, bounds.w(), inputs, scale, cache)
  );
  const { fitScale, floorScale, cramped } = findFitScaleWithFloor(
    bounds.w(),
    bounds.h(),
    {
      minScale: autofitOpts.minScale,
      maxScale: autofitOpts.maxScale,
      baseFontSizeDu,
      minFontSizeDu: autofitOpts.minFontSizeDu,
    },
    getSizeAtScale,
  );

  const measured = measureTable(rc, bounds, inputs, fitScale, cache);
  measured.cramped = cramped;
  measured.fitReport = buildFitReport(
    fitScale,
    floorScale,
    cramped,
    getSizeAtScale,
  );
  return measured;
}

export const TableRenderer: Renderer<TableInputs, MeasuredTable> = {
  isType(inputs: unknown): inputs is TableInputs {
    return typeof inputs === "object" && inputs !== null &&
      "figureType" in inputs && inputs.figureType === "table";
  },

  measure(
    rc: RenderContext,
    bounds: RectCoordsDims,
    inputs: TableInputs,
  ): MeasuredTable {
    return measureWithAutofit(rc, bounds, inputs);
  },

  render(rc: RenderContext, mTable: MeasuredTable) {
    renderTable(rc, mTable);
  },

  measureAndRender(
    rc: RenderContext,
    bounds: RectCoordsDims,
    inputs: TableInputs,
  ): void {
    const measured = measureWithAutofit(rc, bounds, inputs);
    renderTable(rc, measured);
  },

  getIdealHeight(
    rc: RenderContext,
    width: number,
    inputs: TableInputs,
  ): SizeConstraints {
    const autofitOpts = resolveFigureAutofitOptions(inputs.autofit);

    // Each scale is probed once through the memo, so no measure repeats
    // another and a per-scale cache would never be read.
    const getSizeAtScale = memoizeByScale((scale: number) =>
      sizeAtScale(rc, width, inputs, scale)
    );

    // Width-based scaling for optimizer scoring
    const minComfortableWidth = getSizeAtScale(1.0).minWidth;
    const neededScalingToFitWidth = width >= minComfortableWidth
      ? 1.0
      : width / minComfortableWidth;

    const cs = new CustomFigureStyle(inputs.style);

    if (!autofitOpts) {
      const idealH = getSizeAtScale(1.0).idealHeight;
      return {
        minH: idealH,
        idealH,
        // maxH = idealH signals "I resist stretching past ideal"; the page
        // layouter owns how far it may actually stretch
        // (content.figureMaxStretch).
        maxH: idealH,
        // Without autofit the floor scale is 1.
        minW: minComfortableWidth,
        neededScalingToFitWidth,
        minComfortableWidth,
      };
    }

    // The height must be reported at the scale `measure` will ACTUALLY apply at
    // this width, not at scale 1. Below minComfortableWidth the table cannot
    // render at scale 1 at all, and its text wraps far harder there than it will
    // once shrink-to-fit applies — so a scale-1 height asks the layouter for
    // space the table then has to absorb, and measureTable spreads any leftover
    // across the rows as extra y-padding (a 3px cellPadding became 46px).
    // Height is deliberately unbounded in this search: this IS the answer to
    // "how tall do you want to be at this width", so only the width constrains
    // the scale. Reporting the height at that scale makes the subsequent
    // measure into this very box settle on the same scale with zero leftover.
    const floorOpts = {
      minScale: autofitOpts.minScale,
      maxScale: autofitOpts.maxScale,
      baseFontSizeDu: cs.baseFontSize,
      minFontSizeDu: autofitOpts.minFontSizeDu,
    };
    const { fitScale } = findFitScaleWithFloor(
      width,
      Infinity,
      floorOpts,
      getSizeAtScale,
    );
    const idealH = getSizeAtScale(fitScale).idealHeight;
    const maxH = idealH;

    // With autofit - minH is the height at the (floor-aware) minimum scale
    const floorScale = computeFloorScale(floorOpts);
    const minH = Math.min(idealH, getSizeAtScale(floorScale).idealHeight);

    return {
      minH,
      idealH,
      maxH,
      minW: getSizeAtScale(floorScale).minWidth,
      neededScalingToFitWidth,
      minComfortableWidth,
    };
  },
};
