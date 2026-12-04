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
  CustomFigureStyle,
  findFitScaleWithFloor,
  floorOverflowCauses,
  memoizeByScale,
  RectCoordsDims,
  type RenderContext,
  type Renderer,
  resolveFigureAutofitOptions,
  resolveFigureFloorScale,
  settleMinWidth,
  type SizeConstraints,
} from "./deps.ts";
import type { TableInputs } from "./mod.ts";
import type { MeasuredTable, TableMeasuredInfo } from "./types.ts";

function sizeAtScale(
  rc: RenderContext,
  width: number,
  inputs: TableInputs,
  scale: number,
  cache?: PerScaleMeasureCache,
): {
  minWidth: number;
  idealHeight: number;
  membersAlong: TableMeasuredInfo["membersAlong"];
} {
  const dummyRcd = new RectCoordsDims({ x: 0, y: 0, w: width, h: 9999 });
  const mTable = measureTable(rc, dummyRcd, inputs, scale, cache);
  return {
    minWidth: mTable.measuredInfo.minComfortableWidth,
    idealHeight: mTable.measuredInfo.finalContentH +
      mTable.extraHeightDueToSurrounds,
    membersAlong: mTable.measuredInfo.membersAlong,
  };
}

function measureWithAutofit(
  rc: RenderContext,
  bounds: RectCoordsDims,
  inputs: TableInputs,
): MeasuredTable {
  const autofitOpts = resolveFigureAutofitOptions(inputs.autofit);

  // shrink-to-fit for BOTH width and height, with a legibility floor.
  const baseFontSizeDu = new CustomFigureStyle(inputs.style).baseFontSize;
  // One cache per autofit run: a column's word and natural widths depend on
  // the scale alone, so every measure at a scale, the final one and the
  // floor's probes at other widths among them, reads what the first at that
  // scale measured.
  const cache = createPerScaleMeasureCache();
  const getSizeAtScale = memoizeByScale((scale: number) =>
    sizeAtScale(rc, bounds.w(), inputs, scale, cache)
  );
  const fit = findFitScaleWithFloor(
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

  return {
    ...measureTable(rc, bounds, inputs, fit.fitScale, cache),
    fitReport: buildFitReport(fit.fitScale, fit.floorScale, getSizeAtScale),
    floorOverflowCauses: floorOverflowCauses(
      bounds.w(),
      bounds.h(),
      fit,
      (w) =>
        w === bounds.w()
          ? getSizeAtScale(fit.floorScale)
          : sizeAtScale(rc, w, inputs, fit.floorScale, cache),
    ),
  };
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
    const floorScale = resolveFigureFloorScale(inputs.autofit, cs.baseFontSize);
    const minW = settleMinWidth(
      width,
      (w) =>
        w === width
          ? getSizeAtScale(floorScale).minWidth
          : sizeAtScale(rc, w, inputs, floorScale).minWidth,
    );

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

    return {
      minH: Math.min(idealH, getSizeAtScale(floorScale).idealHeight),
      idealH,
      // maxH = idealH signals "I resist stretching past ideal"; the page
      // layouter owns how far it may actually stretch
      // (content.figureMaxStretch).
      maxH: idealH,
      minW,
      neededScalingToFitWidth,
      minComfortableWidth,
    };
  },
};
