// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  type ChartBarPrimitive,
  type ChartValueAxis,
  hitIdentity,
  isOverflow,
  withDataLabelColor,
  withPaintedBounds,
  Z_INDEX,
} from "../deps.ts";
import { chartValueItem } from "../chart_items.ts";
import type { CategoryAndValueSubChart } from "../sub_charts.ts";
import {
  type BarThicknessStyle,
  computeBarThicknesses,
  slotExtentHoldingBarThickness,
} from "./bar_thickness.ts";
import {
  type MappedValueCoordinate,
  valueAxisCoord,
  type ValueAxisMapping,
  valueRangeOfAxis,
  zeroLineCoord,
  zeroLineValue,
} from "./calculate_mapped_coordinates.ts";
import type {
  ContentGenerationContext,
  SubChartContent,
} from "./content_generation_types.ts";
import {
  catCoord,
  insideBarLabelNeed,
  makeBarCenterDataLabel,
  makeBarInsideEndDataLabel,
  makeBarRect,
  makeValueEndDataLabel,
  type Orientation,
  sideEdgeCenterOfRect,
  slideOffCategoryAxisEnd,
  withValueExtentOf,
} from "./orientation_helpers.ts";

// Each series' value-axis coordinate of a value, as its bar is mapped: each
// bar is drawn from the zero line of the value axis its series is drawn
// against.
export function barValueAxisCoords(
  subChart: Pick<
    CategoryAndValueSubChart,
    | "rcd"
    | "valueRange"
    | "secondValueRange"
    | "valueClearance"
    | "seriesValueAxes"
  >,
  orientation: Orientation,
): ((value: number) => number)[] {
  const valueAxisCoords = (valueAxis: ChartValueAxis) => {
    const valueRange = valueRangeOfAxis(subChart, valueAxis);
    const mapping: ValueAxisMapping = {
      subChartRcd: subChart.rcd,
      valueRange,
      valueClearance: subChart.valueClearance,
      orientation,
    };
    const zeroLine = zeroLineCoord(mapping);
    const zeroLineAt = zeroLineValue(valueRange);
    // At an end of the range the mapped coordinate of the zero line's value
    // and the end's own can differ in the last bits, so a value at the zero
    // line takes the zero line's.
    return (value: number): number =>
      value === zeroLineAt ? zeroLine : valueAxisCoord(value, mapping);
  };
  return subChart.seriesValueAxes.map((valueAxis) =>
    valueAxisCoords(valueAxis)
  );
}

// The least slot extent at which each centre label the sub-chart's bars
// draw, its bar long enough for it, fits across its bar: the largest of the
// slot extents at which those bars are as thick as their labels need, 0
// where no label counts. A label no slot extent's bar is thick enough for
// counts none.
export function centerLabelSlotExtent(
  subChart: CategoryAndValueSubChart,
  bars: BarThicknessStyle,
  orientation: Orientation,
): number {
  const seriesCoords = barValueAxisCoords(subChart, orientation);
  const { barSeriesIndices, resolvedValues } = subChart.content;
  return Math.max(
    0,
    ...barSeriesIndices.flatMap((i_series) =>
      resolvedValues[i_series].flatMap((resolvedValue) => {
        const label = resolvedValue?.label;
        const span = resolvedValue?.barSpan;
        if (
          label?.owner !== "bars" || label.position !== "center" ||
          span === undefined
        ) {
          return [];
        }
        const need = insideBarLabelNeed(label, "center", orientation);
        const coordOf = seriesCoords[i_series];
        if (
          isOverflow(
            need.along,
            Math.abs(coordOf(span.to) - coordOf(span.from)),
          )
        ) {
          return [];
        }
        const slotExtent = slotExtentHoldingBarThickness(
          need.across,
          barSeriesIndices.length,
          bars,
        );
        return slotExtent === undefined ? [] : [slotExtent];
      })
    ),
  );
}

export function generateBarPrimitives(
  mapped: MappedValueCoordinate[][],
  content: SubChartContent,
  ctx: ContentGenerationContext,
): ChartBarPrimitive[] {
  const primitives: ChartBarPrimitive[] = [];
  const s = ctx.contentStyle;
  const orientation: Orientation = ctx.orientation;
  const { i_pane, i_tier, i_lane, nValues, rcd: subChartRcd } = ctx.subChart;

  const seriesDrawings = barValueAxisCoords(ctx.subChart, orientation);
  const { barSeriesIndices } = content;
  const { barGroupThickness, seriesOuterThickness, barThickness } =
    computeBarThicknesses(
      ctx.subChart.slots.slotExtent,
      barSeriesIndices.length,
      s.bars,
    );

  for (let i_value = 0; i_value < nValues; i_value++) {
    for (const [positionInBarGroup, i_series] of barSeriesIndices.entries()) {
      const mappedValue = mapped[i_series][i_value];
      const resolvedValue = content.resolvedValues[i_series][i_value];
      const span = resolvedValue?.barSpan;
      if (
        mappedValue === undefined || resolvedValue === undefined ||
        span === undefined
      ) {
        continue;
      }

      const barGroupStart = catCoord(mappedValue.coords, orientation) -
        barGroupThickness / 2;
      const seriesOuterStart = s.bars.stacking === "none"
        ? barGroupStart + seriesOuterThickness * positionInBarGroup
        : barGroupStart;
      const barStart = seriesOuterStart +
        (seriesOuterThickness - barThickness) / 2;

      const coordOf = seriesDrawings[i_series];
      const barRcd = makeBarRect(
        {
          catStart: barStart,
          catExtent: barThickness,
          valueStart: coordOf(span.from),
          valueEnd: coordOf(span.to),
        },
        orientation,
      );

      const barStyle = resolvedValue.bar;
      const annotationBounds = barStyle.annotationGroup
        ? withValueExtentOf(barRcd, subChartRcd, orientation)
        : undefined;

      const resolvedLabel = resolvedValue.label;
      const label = resolvedLabel?.owner === "bars"
        ? {
          ...resolvedLabel,
          mText: withDataLabelColor(
            resolvedLabel.mText,
            barStyle.dataLabel,
            {
              color: barStyle.fillColor,
              inside: resolvedLabel.position !== "outside-end",
            },
            ctx.figureBackground,
          ),
        }
        : undefined;
      primitives.push(withPaintedBounds({
        type: "chart-bar",
        key: `bar-${i_pane}-${i_tier}-${i_lane}-${i_series}-${i_value}`,
        ...hitIdentity(
          chartValueItem(ctx.itemDataDimensions, resolvedValue.info),
          "body",
          barRcd,
        ),
        plotAreaRcd: ctx.subChart.plotAreaRcd,
        zIndex: Z_INDEX.CONTENT_BAR,
        meta: { value: resolvedValue.info },
        annotationGroup: barStyle.annotationGroup,
        annotationBounds,
        stackingMode: s.bars.stacking === "stacked"
          ? "stacked"
          : s.bars.stacking === "imposed"
          ? "imposed"
          : s.bars.stacking === "diff"
          ? "diff"
          : "grouped",
        stackInfo: resolvedValue.stackInfo,
        orientation,
        rcd: barRcd,
        style: { fillColor: barStyle.fillColor },
        dataLabel: label === undefined
          ? undefined
          : label.position === "center"
          ? makeBarCenterDataLabel(label, barRcd, orientation)
          : label.position === "inside-end"
          ? makeBarInsideEndDataLabel(label, barRcd, label.side, orientation)
          : slideOffCategoryAxisEnd(
            makeValueEndDataLabel(
              label,
              sideEdgeCenterOfRect(barRcd, label.side, orientation),
              label.side,
              orientation,
            ),
            label.movedOffCategoryEnd,
            subChartRcd,
            orientation,
          ),
      }));
    }
  }

  return primitives;
}
