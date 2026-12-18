// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  type ChartBarPrimitive,
  type ChartValueAxis,
  withDataLabelColor,
  withPaintedBounds,
  Z_INDEX,
} from "../deps.ts";
import { chartValueItem } from "../chart_items.ts";
import { computeBarThicknesses } from "./bar_thickness.ts";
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
  makeBarCenterDataLabel,
  makeBarInsideEndDataLabel,
  makeBarRect,
  makeValueEndDataLabel,
  type Orientation,
  sideEdgeCenterOfRect,
  slideOffCategoryAxisEnd,
  withValueExtentOf,
} from "./orientation_helpers.ts";

export function generateBarPrimitives(
  mapped: MappedValueCoordinate[][],
  content: SubChartContent,
  ctx: ContentGenerationContext,
): ChartBarPrimitive[] {
  const primitives: ChartBarPrimitive[] = [];
  const s = ctx.contentStyle;
  const orientation: Orientation = ctx.orientation;
  const { i_pane, i_tier, i_lane, nValues, rcd: subChartRcd } = ctx.subChart;

  // Each bar is drawn from the zero line of the value axis its series is
  // drawn against.
  const valueAxisDrawing = (valueAxis: ChartValueAxis) => {
    const valueRange = valueRangeOfAxis(ctx.subChart, valueAxis);
    const mapping: ValueAxisMapping = {
      subChartRcd,
      valueRange,
      valueClearance: ctx.subChart.valueClearance,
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
  const seriesDrawings = mapped.map((_, i_series) =>
    valueAxisDrawing(ctx.subChart.seriesValueAxes[i_series])
  );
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
        item: chartValueItem(ctx.itemDataDimensions, resolvedValue.info),
        part: "body",
        hitBounds: barRcd,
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
