// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  type Coordinates,
  lineExtent,
  type Primitive,
  withDataLabelColor,
  withPaintedHitBounds,
  Z_INDEX,
} from "../deps.ts";
import { chartSeriesItem } from "../chart_items.ts";
import type { MappedValueCoordinate } from "./calculate_mapped_coordinates.ts";
import type {
  ContentGenerationContext,
  SubChartContent,
} from "./content_generation_types.ts";
import {
  makeValueEndDataLabel,
  slideOffCategoryAxisEnd,
} from "./orientation_helpers.ts";

// The values of each segment a series' line draws through, in slot order: a
// segment ends at a value the series lacks, unless the line joins across
// gaps.
export function lineSegments<T>(
  slotOrder: number[],
  drawnAt: (i_value: number) => T | undefined,
  joinAcrossGaps: boolean,
): { i_value: number; drawn: T }[][] {
  return slotOrder
    .reduce<{ i_value: number; drawn: T }[][]>((segments, i_value) => {
      const drawn = drawnAt(i_value);
      const current = segments[segments.length - 1];
      if (drawn !== undefined) {
        current.push({ i_value, drawn });
      } else if (!joinAcrossGaps && current.length > 0) {
        segments.push([]);
      }
      return segments;
    }, [[]])
    .filter((segment) => segment.length > 0);
}

export function generateLinePrimitives(
  mapped: MappedValueCoordinate[][],
  content: SubChartContent,
  ctx: ContentGenerationContext,
): Primitive[] {
  const { i_pane, i_tier, i_lane, slotOrder } = ctx.subChart;
  return content.resolvedSeries.flatMap((series, i_series): Primitive[] => {
    const { info: seriesInfo, line: lineStyle, errorBand: errorBandStyle } =
      series;
    if (!lineStyle.show) {
      return [];
    }
    const segments = lineSegments(
      slotOrder,
      (i_value) => mapped[i_series][i_value],
      ctx.contentStyle.lines.joinAcrossGaps,
    );
    const lines = segments.map((segment, i_seg): Primitive => {
      const coords = segment.map(({ drawn }) => drawn.coords);
      return withPaintedHitBounds({
        type: "chart-line-series",
        key: `line-${i_pane}-${i_tier}-${i_lane}-${i_series}-${i_seg}`,
        item: chartSeriesItem(ctx.itemDataDimensions, seriesInfo),
        part: "body",
        plotAreaRcd: ctx.subChart.plotAreaRcd,
        zIndex: Z_INDEX.CONTENT_LINE,
        meta: {
          series: seriesInfo,
          valueIndices: segment.map(({ i_value }) => i_value),
        },
        annotationGroup: lineStyle.annotationGroup,
        annotationBounds: lineStyle.annotationGroup
          ? lineExtent(coords, lineStyle)
          : undefined,
        coords,
        style: lineStyle,
        pointLabels: segment.flatMap(({ i_value, drawn }, coordIndex) => {
          const label = content.resolvedValues[i_series][i_value]?.label;
          if (label?.owner !== "lines") {
            return [];
          }
          return [{
            coordIndex,
            dataLabel: slideOffCategoryAxisEnd(
              makeValueEndDataLabel(
                {
                  ...label,
                  mText: withDataLabelColor(
                    label.mText,
                    lineStyle.dataLabel,
                    { color: lineStyle.strokeColor, inside: false },
                    ctx.figureBackground,
                  ),
                },
                drawn.coords,
                "end",
                ctx.orientation,
              ),
              label.movedOffCategoryEnd,
              ctx.subChart.rcd,
              ctx.orientation,
            ),
          }];
        }),
      });
    });

    if (
      !errorBandStyle?.show || !ctx.mappedUncertaintyUb ||
      !ctx.mappedUncertaintyLb
    ) {
      return lines;
    }
    const ubCoords: Coordinates[] = [];
    const lbCoords: Coordinates[] = [];
    for (const { i_value } of segments.flat()) {
      const ub = ctx.mappedUncertaintyUb[i_series]?.[i_value];
      const lb = ctx.mappedUncertaintyLb[i_series]?.[i_value];
      if (ub && lb) {
        ubCoords.push(ub.coords);
        lbCoords.push(lb.coords);
      }
    }
    if (ubCoords.length === 0) {
      return lines;
    }
    const closedPath = [...ubCoords, ...lbCoords.toReversed()];
    closedPath.push(closedPath[0]);
    return [
      ...lines,
      withPaintedHitBounds({
        type: "chart-error-band",
        key: `error-band-${i_pane}-${i_tier}-${i_lane}-${i_series}`,
        item: chartSeriesItem(ctx.itemDataDimensions, seriesInfo),
        part: "body",
        plotAreaRcd: ctx.subChart.plotAreaRcd,
        zIndex: Z_INDEX.CONTENT_AREA,
        meta: { series: seriesInfo },
        coords: closedPath,
        style: {
          fillColor: errorBandStyle.fillColor,
          fillColorAdjustmentStrategy:
            errorBandStyle.fillColorAdjustmentStrategy,
        },
      }),
    ];
  });
}
