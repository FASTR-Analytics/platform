// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  CustomFigureStyle,
  figureBackgroundOf,
  type MergedChartStyleBase,
  Padding,
  RectCoordsDims,
  type RenderContext,
} from "./deps.ts";
import { chartTiersOrLanesOf, measurePane } from "./measure_pane.ts";
import type {
  MeasuredChartLayout,
  SimplifiedChartConfig,
} from "./measure_types.ts";
import {
  type PaneGridLayout,
  resolvePaneGridLayout,
} from "./pane_grid_layout.ts";
import type { FigureInputsBase } from "./types.ts";

export function resolveChartStyleAndData<
  TInputs extends FigureInputsBase & { data: unknown },
  TData,
  TStyle extends MergedChartStyleBase,
>(
  inputs: TInputs,
  getMergedStyle: (customFigureStyle: CustomFigureStyle) => TStyle,
  getDataTransformed: (data: TInputs["data"], mergedStyle: TStyle) => TData,
  fitScale?: number,
  transformedData?: TData,
): {
  customFigureStyle: CustomFigureStyle;
  mergedStyle: TStyle;
  transformedData: TData;
} {
  const customFigureStyle = new CustomFigureStyle(
    inputs.style,
    fitScale,
    inputs.autofitSurrounds,
  );
  const mergedStyle = getMergedStyle(customFigureStyle);
  return {
    customFigureStyle,
    mergedStyle,
    transformedData: transformedData ??
      getDataTransformed(inputs.data, mergedStyle),
  };
}

// The panes laid out in `bodyRcd`, the rect the figure's surrounds leave.
export function measureChart<TData, TStyle extends MergedChartStyleBase>(
  rc: RenderContext,
  bodyRcd: RectCoordsDims,
  config: SimplifiedChartConfig<TData, TStyle>,
  // Skip content-primitive generation; see measurePane. Probe-only.
  layoutOnly?: boolean,
): MeasuredChartLayout<TData, TStyle> {
  const { mergedStyle, transformedData } = config;
  const figureBackground = figureBackgroundOf(
    config.customFigureStyle.getMergedSurroundsStyle(),
    mergedStyle.grid,
  );

  const panePadding = new Padding(mergedStyle.panes.padding);
  const chartTiersOrLanes = chartTiersOrLanesOf(config);

  const measureOnePane = (
    pane: PaneGridLayout["panes"][number],
    headers: PaneGridLayout["headers"],
    slotExtent: number | undefined,
    lo: boolean | undefined,
  ) => {
    const headerStrip = headers.headerStripByRow[pane.i_paneRow] ?? 0;
    const paneInnerRcd = new RectCoordsDims([
      pane.outerRcd.x() + panePadding.pl(),
      pane.outerRcd.y() + panePadding.pt() + headerStrip,
      pane.outerRcd.w() - panePadding.totalPx(),
      pane.outerRcd.h() - (panePadding.totalPy() + headerStrip),
    ]);
    return measurePane(rc, {
      i_pane: pane.i_pane,
      geometry: {
        outerRcd: pane.outerRcd,
        innerRcd: paneInnerRcd,
      },
      paneHeader: headers.mPaneHeaders.at(pane.i_pane),
      slotExtent,
      chartTiersOrLanes,
      figureBackground,
      chart: config,
    }, lo);
  };

  const paneGridLayout = resolvePaneGridLayout(
    rc,
    config,
    bodyRcd,
    measureOnePane,
    layoutOnly,
  );
  const measuredPanes = paneGridLayout.panes.map((pane) =>
    measureOnePane(
      pane,
      paneGridLayout.headers,
      paneGridLayout.slotExtent,
      layoutOnly,
    )
  );

  return {
    primitives: measuredPanes.flatMap((m) => m.primitives),
    overflowCauses: [],
    paneLayouts: measuredPanes.map(({ layout }) => ({
      ...layout,
      proportionalPanesDirection: paneGridLayout.proportionalPanesDirection,
    })),
    transformedData,
    mergedStyle,
  };
}
