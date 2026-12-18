// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type {
  MergedGridStyle,
  RectCoordsDims,
  RenderContext,
} from "../deps.ts";
import type { ValueRange, YAxisWidthInfoBase } from "../types.ts";
import type {
  XAxisConfig,
  XCategoryAxisConfig,
  XValueAxisConfig,
} from "./axis_configs.ts";
import type {
  CategoryAxisReach,
  CategoryTickPlacement,
  FlushEnds,
} from "./slot_layout.ts";
import {
  measureXPeriodAxis,
  xPeriodAxisEndTickLabels,
} from "./x_period/measure.ts";
import type { XPeriodAxisMeasuredInfo } from "./x_period/types.ts";
import {
  measureSecondXValueAxisHeightInfo,
  measureXValueAxisHeightInfo,
  measureXValueAxisLayout,
} from "./x_value/measure.ts";
import type { XValueAxisMeasuredInfo } from "./x_value/types.ts";
import {
  measureXTextAxis,
  verticalTickLabelMaxHeightOf,
  xTextAxisEndTickLabels,
} from "./x_text/measure.ts";
import type { XTextAxisMeasuredInfo } from "./x_text/types.ts";

export type MeasuredXAxis =
  | {
    type: "text";
    config: Extract<XAxisConfig, { type: "text" }>;
    info: XTextAxisMeasuredInfo;
  }
  | {
    type: "period";
    config: Extract<XAxisConfig, { type: "period" }>;
    info: XPeriodAxisMeasuredInfo;
  }
  | {
    type: "value";
    config: Extract<XAxisConfig, { type: "value" }>;
    info: XValueAxisMeasuredInfo;
  };

// The axis is measured at the slot extent its pane's lanes share. A text
// axis's labels wrap to its height at the slot extent the lanes would share if
// each showed every member, so the axis takes one height in every pane.
export function measureXCategoryAxis(
  rc: RenderContext,
  innerRcd: RectCoordsDims,
  yAxisWidthInfo: YAxisWidthInfoBase,
  slotExtent: number,
  allMembersSlotExtent: number,
  tickPlacement: CategoryTickPlacement,
  config: XCategoryAxisConfig,
  gridStyle: MergedGridStyle,
): Extract<MeasuredXAxis, { type: "text" | "period" }> {
  switch (config.type) {
    case "text":
      return {
        type: "text",
        config,
        info: measureXTextAxis(
          rc,
          innerRcd,
          yAxisWidthInfo,
          slotExtent,
          allMembersSlotExtent,
          config.indicatorMembers,
          config.axisStyle,
          gridStyle,
        ),
      };
    case "period":
      return {
        type: "period",
        config,
        info: measureXPeriodAxis(
          rc,
          innerRcd,
          yAxisWidthInfo,
          slotExtent,
          tickPlacement,
          config.periodType,
          config.fiscalYear,
          config.axisStyle,
          gridStyle,
        ),
      };
  }
}

// The reaches of the tick labels a vertical chart's category axis draws at
// the ends of a lane's slots, in its slot order, as the axis is measured at a
// slot extent: a text axis's labels and an annual axis's years centred on
// their slots. A month or a quarter axis keeps its labels within their slots
// and its years within their spans, and an annual axis forced to its slots'
// sides its years within their slots, so none reaches past an end.
export function xCategoryAxisEndTickLabels(
  rc: RenderContext,
  innerRcd: RectCoordsDims,
  yAxisWidthInfo: YAxisWidthInfoBase,
  slotExtent: number,
  tickPlacement: CategoryTickPlacement,
  config: XCategoryAxisConfig,
  gridStyle: MergedGridStyle,
): (slotOrder: number[], flush: FlushEnds) => CategoryAxisReach[] {
  switch (config.type) {
    case "text":
      return (slotOrder, flush) =>
        xTextAxisEndTickLabels(
          rc,
          slotOrder.map((i) => config.indicatorMembers[i]),
          config.axisStyle,
          verticalTickLabelMaxHeightOf(innerRcd, config.axisStyle),
          slotExtent,
          flush,
        );
    case "period": {
      const mx = measureXPeriodAxis(
        rc,
        innerRcd,
        yAxisWidthInfo,
        slotExtent,
        tickPlacement,
        config.periodType,
        config.fiscalYear,
        config.axisStyle,
        gridStyle,
      );
      return (_slotOrder, flush) =>
        xPeriodAxisEndTickLabels(rc, mx, config, flush);
    }
  }
}

export function measureXValueAxis(
  rc: RenderContext,
  innerRcd: RectCoordsDims,
  yAxisWidthInfo: YAxisWidthInfoBase,
  config: XValueAxisConfig,
  gridStyle: MergedGridStyle,
  i_pane: number,
  nLanes: number,
  subChartWidth: number,
): Extract<MeasuredXAxis, { type: "value" }> {
  const xValueAxisHeightInfo = measureXValueAxisHeightInfo(
    rc,
    config.axisData,
    config.axisLabel,
    config.axisStyle,
    gridStyle,
    innerRcd,
    i_pane,
    nLanes,
    subChartWidth,
  );
  return {
    type: "value",
    config,
    info: measureXValueAxisLayout(
      innerRcd,
      yAxisWidthInfo.widthIncludingYAxisStrokeWidth,
      innerRcd.bottomY() - xValueAxisHeightInfo.heightIncludingXAxisStrokeWidth,
      xValueAxisHeightInfo,
    ),
  };
}

// The second x value axis stands above the tiers, below the lane headers, at
// topY, with as many ticks per lane as the first's.
export function measureSecondXValueAxis(
  rc: RenderContext,
  innerRcd: RectCoordsDims,
  yAxisWidthInfo: YAxisWidthInfoBase,
  config: XValueAxisConfig,
  gridStyle: MergedGridStyle,
  firstAxis: Extract<MeasuredXAxis, { type: "value" }>,
  i_pane: number,
  topY: number,
  subChartWidth: number,
): Extract<MeasuredXAxis, { type: "value" }> {
  return {
    type: "value",
    config,
    info: measureXValueAxisLayout(
      innerRcd,
      yAxisWidthInfo.widthIncludingYAxisStrokeWidth,
      topY,
      measureSecondXValueAxisHeightInfo(
        rc,
        config.axisData,
        config.axisLabel,
        config.axisStyle,
        gridStyle,
        i_pane,
        firstAxis.info.xValueAxisHeightInfo.xAxisTickValues,
        subChartWidth,
      ),
    ),
  };
}

export function getXValueAxisValueRange(
  xAxis: Extract<MeasuredXAxis, { type: "value" }>,
  iLane: number,
): ValueRange {
  const tickValues = xAxis.info.xValueAxisHeightInfo.xAxisTickValues[iLane];
  return {
    valueMin: tickValues?.at(0) ?? 0,
    valueMax: tickValues?.at(-1) ?? 1,
  };
}
