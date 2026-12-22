// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { generateTablePrimitives } from "./_internal/generate_table_primitives.ts";
import {
  createPerScaleMeasureCache,
  measureTable,
  type PerScaleMeasureCache,
} from "./_internal/measure_table.ts";
import {
  CustomFigureStyle,
  defineFigureRenderer,
  estimateMinSurroundsWidth,
  findFitScaleWithFloor,
  measureFigure,
  measureSurrounds,
  memoizeByScale,
  RectCoordsDims,
  type RenderContext,
  resolveFigureAutofitOptions,
  resolveFigureFloorScale,
  settleMinWidth,
  type SizeConstraints,
} from "./deps.ts";
import type { TableInputs } from "./mod.ts";
import type { MeasuredTable, TableMeasuredInfo } from "./types.ts";

export const TableRenderer = defineFigureRenderer({
  figureType: "table",
  measure,
  getIdealHeight,
});

function measure(
  rc: RenderContext,
  bounds: RectCoordsDims,
  inputs: TableInputs,
  scale: number,
): MeasuredTable {
  // One cache per autofit run: a column's word and natural widths depend on
  // the fit scale alone, so every measure at one, the final one and the
  // floor's probes at other widths among them, reads what the first at it
  // measured.
  const cache = createPerScaleMeasureCache();
  const getSizeAtScale = memoizeByScale((fitScale: number) =>
    sizeAtScale(rc, bounds.w(), inputs, fitScale, cache)
  );
  return measureFigure(rc, bounds, inputs, scale, {
    baseFontSize: new CustomFigureStyle(inputs.style).baseFontSize,
    sizeAtScale: getSizeAtScale,
    sizeInWidth: (fitScale, width) =>
      width === bounds.w()
        ? getSizeAtScale(fitScale)
        : sizeAtScale(rc, width, inputs, fitScale, cache),
    legend: inputs.legend,
    legendSeries: () => undefined,
    layout: (fitScale, bodyRcd) => ({
      elements: generateTablePrimitives(
        measureTable(rc, bodyRcd, inputs, fitScale, cache),
      ),
      overflowCauses: [],
    }),
  });
}

function getIdealHeight(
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
    baseFontSize: cs.baseFontSize,
    minFontSize: autofitOpts.minFontSize,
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
}

// The table with its surrounds: their padding and a right legend beside the
// table, as a figure of this width lays them out, and their height above and
// below it. The narrowest figure whose bottom legend lays out unshrunk and
// whose texts hold their widest words is in no rect of a layout at one width.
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
  const { style, title, subtitle, footnote, legend } = inputs;
  const cs = new CustomFigureStyle(style, scale, inputs.autofitSurrounds);
  const surrounds = measureSurrounds(
    rc,
    new RectCoordsDims([0, 0, width, PROBE_HEIGHT]),
    cs,
    title,
    subtitle,
    footnote,
    legend,
  );
  const { bottomLegend, figureTexts } = estimateMinSurroundsWidth(
    rc,
    cs,
    title,
    subtitle,
    footnote,
    legend,
  );
  const { bodyRcd, extraHeightDueToSurrounds } = surrounds;
  const table = measureTable(rc, bodyRcd, inputs, scale, cache).measuredInfo;
  const { width: cols, height: rows } = table.membersAlong;
  const besideCols = table.besideColsWidth + (width - bodyRcd.w());
  const minWidthOfCols = besideCols + table.minColsWidth;
  const atLeast = Math.max(bottomLegend, figureTexts);
  return {
    minWidth: Math.max(minWidthOfCols, atLeast),
    idealHeight: table.finalContentH + extraHeightDueToSurrounds,
    membersAlong: {
      ...(cols === undefined || minWidthOfCols < atLeast
        ? {}
        : { width: { ...cols, beside: besideCols, atLeast } }),
      ...(rows === undefined ? {} : {
        height: { ...rows, beside: rows.beside + extraHeightDueToSurrounds },
      }),
    },
  };
}

const PROBE_HEIGHT = 9999;
