// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  type AlignH,
  type AlignV,
  buildItem,
  type ChartReferenceLinePrimitive,
  Coordinates,
  type DataLabel,
  type DataLabelStyle,
  type LabelHalo,
  type MeasuredText,
  type MergedContentStyle,
  paintedBounds,
  type RectCoordsDims,
  REFERENCE_LINE_ITEM_KEY,
  type ReferenceLineInfo,
  type RenderContext,
  type TextInfoUnkeyed,
  withDataLabelColor,
  Z_INDEX,
} from "../deps.ts";
import { axisRangeInsets, gridRcd } from "../_axes/grid_lines.ts";
import type { MeasuredXAxis } from "../_axes/measure_x_axis.ts";
import { isInOrNearValueRange } from "../_axes/near_value.ts";
import type { ChartItemDataDimensions } from "../chart_items.ts";
import { buildLabelHalo } from "../label_halo.ts";
import {
  namesSubChart,
  subChartItemCoordinates,
  type SubChartMembers,
} from "../sub_chart_members.ts";
import type { SubChart } from "../sub_charts.ts";
import type { ReferenceLine, ReferenceLineLabelPosition } from "../types.ts";
import {
  valueAxisCoord,
  type ValueAxisMapping,
} from "./calculate_mapped_coordinates.ts";
import {
  buildDataLabelTextStyle,
  dataLabelBox,
  type ReferenceLineValueAxis,
  type ResolvedReferenceLine,
  type ResolvedReferenceLineLabel,
  strokeReach,
  valueAxisReachOfBox,
} from "./content_generation_types.ts";
import {
  type ContentStyleMemo,
  infoKey,
  memoized,
} from "./content_style_memo.ts";
import type { ValueAxisSide } from "./orientation_helpers.ts";

export type ReferenceLineContext = {
  i_pane: number;
  i_tier: number;
  i_lane: number;
  nPanes: number;
  nTiers: number;
  nLanes: number;
  members: SubChartMembers;
  style: MergedContentStyle["referenceLines"];
  dataLabelsTextStyle: TextInfoUnkeyed;
  contentStyleMemo: ContentStyleMemo;
};

// The lines of one value axis drawn in one sub-chart: each its selection
// names whose value lies in the axis's drawn range or near an end of it,
// since a line past it would be cut away at its plot area, and its label with
// it, while a line whose value the ticks left near their end is drawn at
// that end. Each line runs across `lineRcd`, its sub-chart cut along the line
// as its grid rect is: on a scatter by the other value axis's clearance
// (`scatterReferenceLineRcds`), and on a category-and-value chart, whose
// lines run along its category axis, not at all. Each label is measured and
// given its side of its line where the line stands at `mapping`, the
// clearance the sub-chart's other parts leave, and the clearance then holds
// it on that side, with the line's stroke.
export function resolveReferenceLines(
  rc: RenderContext,
  ctx: ReferenceLineContext,
  axis: {
    valueAxis: ReferenceLineValueAxis;
    referenceLines: ReferenceLine[];
    mapping: ValueAxisMapping;
    lineRcd: RectCoordsDims;
  },
): ResolvedReferenceLine[] {
  const { valueMin, valueMax } = axis.mapping.valueRange;
  return axis.referenceLines.flatMap(
    (line, i_line): ResolvedReferenceLine[] => {
      if (
        !namesSubChart(line, ctx.members) ||
        !isInOrNearValueRange(line.value, axis.mapping.valueRange)
      ) {
        return [];
      }
      const { info, style } = memoized(
        ctx.contentStyleMemo.referenceLines,
        infoKey(
          ctx.i_pane,
          ctx.i_tier,
          ctx.i_lane,
          axis.valueAxis,
          i_line,
          valueMin,
          valueMax,
        ),
        () => {
          const info: ReferenceLineInfo = {
            id: line.id,
            value: line.value,
            label: line.label,
            valueMin,
            valueMax,
            i_pane: ctx.i_pane,
            nPanes: ctx.nPanes,
            paneMember: ctx.members.paneMember,
            i_tier: ctx.i_tier,
            nTiers: ctx.nTiers,
            tierMember: ctx.members.tierMember,
            i_lane: ctx.i_lane,
            nLanes: ctx.nLanes,
            laneMember: ctx.members.laneMember,
          };
          return { info, style: ctx.style.getStyle(info) };
        },
      );
      if (!style.show) {
        return [];
      }
      const labelPosition = line.labelPosition ?? "top-right";
      const text = line.label ?? "";
      const reach = strokeReach(style.strokeWidth);
      return [{
        valueAxis: axis.valueAxis,
        i_line,
        labelPosition,
        info,
        style,
        strokeReach: reach === undefined
          ? undefined
          : { ...reach, anchorValue: line.value },
        label: style.label.show && text !== ""
          ? measureReferenceLineLabel(
            rc,
            text,
            line.value,
            labelPosition,
            style,
            ctx.dataLabelsTextStyle,
            axis,
          )
          : undefined,
      }];
    },
  );
}

// A scatter's line on either axis runs along the other across the grid rect,
// which that other axis's clearance cuts along the line.
export function scatterReferenceLineRcds(
  subChart: Pick<
    Extract<SubChart, { kind: "value-and-value" }>,
    "rcd" | "axisSides" | "xValueClearance" | "yValueClearance"
  >,
  gridLineStrokeWidth: number,
): { x: RectCoordsDims; y: RectCoordsDims } {
  return {
    x: gridRcd(
      subChart,
      axisRangeInsets(subChart.yValueClearance, "y", gridLineStrokeWidth),
    ),
    y: gridRcd(
      subChart,
      axisRangeInsets(subChart.xValueClearance, "x", gridLineStrokeWidth),
    ),
  };
}

// A category-and-value sub-chart's line runs along its category axis across
// the grid rect, which a period axis cuts along it and a text axis does not.
export function categoryAndValueReferenceLineRcd(
  subChart: Pick<
    Extract<SubChart, { kind: "category-and-value" }>,
    "rcd" | "axisSides" | "slots"
  >,
  xAxis: MeasuredXAxis,
  gridLineStrokeWidth: number,
): RectCoordsDims {
  return gridRcd(
    subChart,
    xAxis.type === "period"
      ? axisRangeInsets(subChart.slots.clearance, "x", gridLineStrokeWidth)
      : {},
  );
}

export function generateReferenceLinePrimitives(
  ctx: {
    i_pane: number;
    i_tier: number;
    i_lane: number;
    members: SubChartMembers;
    plotAreaRcd: RectCoordsDims;
    itemDataDimensions: ChartItemDataDimensions;
    figureBackground: string;
  },
  axis: {
    lines: ResolvedReferenceLine[];
    mapping: ValueAxisMapping;
    lineRcd: RectCoordsDims;
  },
): ChartReferenceLinePrimitive[] {
  return axis.lines.map((line) => {
    const at = lineAt(line.info.value, line.style, axis);
    const { lineRcd, coord, isHorizontalLine } = at;
    const coords: [Coordinates, Coordinates] = isHorizontalLine
      ? [
        new Coordinates([lineRcd.x(), coord]),
        new Coordinates([lineRcd.rightX(), coord]),
      ]
      : [
        new Coordinates([coord, lineRcd.y()]),
        new Coordinates([coord, lineRcd.bottomY()]),
      ];
    const unbounded = {
      type: "chart-reference-line" as const,
      key:
        `reference-line-${line.valueAxis}-${ctx.i_pane}-${ctx.i_tier}-${ctx.i_lane}-${line.i_line}`,
      item: buildItem([
        ...subChartItemCoordinates(ctx.itemDataDimensions, ctx.members),
        [REFERENCE_LINE_ITEM_KEY, line.info.id],
      ]),
      part: "body" as const,
      plotAreaRcd: ctx.plotAreaRcd,
      zIndex: Z_INDEX.CONTENT_REFERENCE_LINE,
      meta: { referenceLine: line.info },
      coords,
      style: {
        strokeColor: line.style.strokeColor,
        strokeWidth: line.style.strokeWidth,
        lineDash: line.style.lineDash,
      },
      label: line.label === undefined ? undefined : placeReferenceLineLabel(
        {
          ...line.label,
          mText: withDataLabelColor(
            line.label.mText,
            line.style.label,
            { color: line.style.strokeColor, inside: false },
            ctx.figureBackground,
          ),
        },
        line.style.label,
        line.labelPosition,
        line.label.side,
        at,
      ),
    };
    const bounds = paintedBounds(unbounded);
    return { ...unbounded, bounds, hitBounds: bounds };
  });
}

// On a horizontal line the horizontal word names the line's end and the
// vertical word the side; on a vertical line the other way round.
const LABEL_CORNERS: Record<
  ReferenceLineLabelPosition,
  { vertical: "top" | "bottom"; horizontal: "left" | "right" }
> = {
  "top-left": { vertical: "top", horizontal: "left" },
  "top-right": { vertical: "top", horizontal: "right" },
  "bottom-left": { vertical: "bottom", horizontal: "left" },
  "bottom-right": { vertical: "bottom", horizontal: "right" },
};

type LineAt = {
  lineRcd: RectCoordsDims;
  coord: number;
  halfStroke: number;
  isHorizontalLine: boolean;
};

function lineAt(
  value: number,
  style: ResolvedReferenceLine["style"],
  { mapping, lineRcd }: { mapping: ValueAxisMapping; lineRcd: RectCoordsDims },
): LineAt {
  return {
    lineRcd,
    coord: valueAxisCoord(value, mapping),
    halfStroke: style.strokeWidth / 2,
    isHorizontalLine: mapping.orientation === "vertical",
  };
}

// The label's text wraps, less its halo, at the widest room it can take: its
// line's length less twice its offset beside a horizontal line, the wider of
// the two rooms either side of a vertical line within the sub-chart. It
// stands on its own side of its line unless its box would cross the
// sub-chart's edge there and fits on the other. On the start side it carries
// its reach on the end side, where it stands instead where it would stand
// past the start.
function measureReferenceLineLabel(
  rc: RenderContext,
  text: string,
  value: number,
  labelPosition: ReferenceLineLabelPosition,
  style: ResolvedReferenceLine["style"],
  dataLabelsTextStyle: TextInfoUnkeyed,
  axis: { mapping: ValueAxisMapping; lineRcd: RectCoordsDims },
): ResolvedReferenceLineLabel {
  const at = lineAt(value, style, axis);
  const { lineRcd, coord, halfStroke, isHorizontalLine } = at;
  const { offset } = style.label;
  const halo = buildLabelHalo(style.label);
  const outset = haloOutset(halo);
  const roomWidth = isHorizontalLine ? lineRcd.w() - 2 * offset : Math.max(
    coord - halfStroke - offset - (lineRcd.x() + offset),
    lineRcd.rightX() - offset - (coord + halfStroke + offset),
  );
  const mText = rc.mText(
    text,
    buildDataLabelTextStyle(dataLabelsTextStyle, style.label),
    Math.max(0, roomWidth - outset.left - outset.right),
  );
  const corner = LABEL_CORNERS[labelPosition];
  const asked: ValueAxisSide =
    (isHorizontalLine
        ? corner.vertical === "top"
        : corner.horizontal === "right")
      ? "end"
      : "start";
  const other: ValueAxisSide = asked === "end" ? "start" : "end";
  const boxOn = (side: ValueAxisSide) => {
    const placed = placeReferenceLineLabel(
      { mText, halo },
      style.label,
      labelPosition,
      side,
      at,
    );
    return dataLabelBox(placed, placed);
  };
  const fits = (side: ValueAxisSide) => {
    const box = boxOn(side);
    return isHorizontalLine
      ? box.y() >= lineRcd.y() && box.bottomY() <= lineRcd.bottomY()
      : box.x() >= lineRcd.x() && box.rightX() <= lineRcd.rightX();
  };
  const side = fits(asked) || !fits(other) ? asked : other;
  const reachOn = (onSide: ValueAxisSide) => ({
    anchorValue: value,
    ...valueAxisReachOfBox(
      boxOn(onSide),
      isHorizontalLine
        ? new Coordinates([lineRcd.x(), coord])
        : new Coordinates([coord, lineRcd.y()]),
      axis.mapping.orientation,
    ),
  });
  return {
    mText,
    halo,
    side,
    offStart: side === "start" ? reachOn("end") : undefined,
    ...reachOn(side),
  };
}

// The label's box stands its offset clear of the line's stroke and its offset
// inside the line's end, its text aligned toward that end.
function placeReferenceLineLabel(
  label: { mText: MeasuredText; halo?: LabelHalo },
  labelStyle: DataLabelStyle,
  labelPosition: ReferenceLineLabelPosition,
  side: ValueAxisSide,
  { lineRcd, coord, halfStroke, isHorizontalLine }: LineAt,
): DataLabel {
  const { offset } = labelStyle;
  const outset = haloOutset(label.halo);
  const corner = LABEL_CORNERS[labelPosition];
  const placed = (
    x: number,
    y: number,
    alignH: AlignH,
    alignV: AlignV,
  ): DataLabel => ({
    mText: label.mText,
    position: new Coordinates([x, y]),
    alignH,
    alignV,
    halo: label.halo,
  });
  if (isHorizontalLine) {
    return placed(
      corner.horizontal === "left"
        ? lineRcd.x() + offset + outset.left
        : lineRcd.rightX() - offset - outset.right,
      side === "end"
        ? coord - halfStroke - offset - outset.bottom
        : coord + halfStroke + offset + outset.top,
      corner.horizontal,
      side === "end" ? "bottom" : "top",
    );
  }
  return placed(
    side === "start"
      ? coord - halfStroke - offset - outset.right
      : coord + halfStroke + offset + outset.left,
    corner.vertical === "top"
      ? lineRcd.y() + offset + outset.top
      : lineRcd.bottomY() - offset - outset.bottom,
    side === "start" ? "right" : "left",
    corner.vertical,
  );
}

function haloOutset(halo: LabelHalo | undefined) {
  const halfBorder = (halo?.borderWidth ?? 0) / 2;
  return {
    left: halfBorder + (halo?.padding.pl() ?? 0),
    right: halfBorder + (halo?.padding.pr() ?? 0),
    top: halfBorder + (halo?.padding.pt() ?? 0),
    bottom: halfBorder + (halo?.padding.pb() ?? 0),
  };
}
