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
  type RectCoordsDims,
  REFERENCE_LINE_ITEM_KEY,
  type ReferenceLineInfo,
  type RenderContext,
  type TextInfoUnkeyed,
  withPaintedHitBounds,
  Z_INDEX,
} from "../deps.ts";
import { isInOrNearValueRange } from "../_axes/near_value.ts";
import type { ChartItemDataDimensions } from "../chart_items.ts";
import { buildLabelHalo } from "../label_halo.ts";
import {
  namesSubChart,
  subChartItemCoordinates,
  type SubChartMembers,
} from "../sub_chart_members.ts";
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
  gridLineStrokeWidth: number;
  contentStyleMemo: ContentStyleMemo;
};

// The lines of one value axis drawn in one sub-chart: each its selection
// names whose value lies in the axis's drawn range or near an end of it,
// since a line past it would be cut away at its plot area, and its label with
// it, while a line whose value the ticks left near their end is drawn at
// that end. Each label is
// measured and given its side of its line where the line stands at
// `mapping`, the clearance the sub-chart's other parts leave, and the
// clearance then holds it on that side, with the line's stroke.
export function resolveReferenceLines(
  rc: RenderContext,
  ctx: ReferenceLineContext,
  axis: {
    valueAxis: ReferenceLineValueAxis;
    referenceLines: ReferenceLine[];
    mapping: ValueAxisMapping;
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
      const reach = strokeReach(style.strokeWidth, ctx.gridLineStrokeWidth);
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
            axis.mapping,
          )
          : undefined,
      }];
    },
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
  },
  axis: {
    lines: ResolvedReferenceLine[];
    mapping: ValueAxisMapping;
  },
): ChartReferenceLinePrimitive[] {
  return axis.lines.map((line) => {
    const at = lineAt(line.info.value, line.style, axis.mapping);
    const { rcd, coord, isHorizontalLine } = at;
    const coords: [Coordinates, Coordinates] = isHorizontalLine
      ? [
        new Coordinates([rcd.x(), coord]),
        new Coordinates([rcd.rightX(), coord]),
      ]
      : [
        new Coordinates([coord, rcd.y()]),
        new Coordinates([coord, rcd.bottomY()]),
      ];
    return withPaintedHitBounds({
      type: "chart-reference-line",
      key:
        `reference-line-${line.valueAxis}-${ctx.i_pane}-${ctx.i_tier}-${ctx.i_lane}-${line.i_line}`,
      item: buildItem([
        ...subChartItemCoordinates(ctx.itemDataDimensions, ctx.members),
        [REFERENCE_LINE_ITEM_KEY, line.info.id],
      ]),
      part: "body",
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
        line.label,
        line.style.label,
        line.labelPosition,
        line.label.side,
        at,
      ),
    });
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
  rcd: RectCoordsDims;
  coord: number;
  halfStroke: number;
  isHorizontalLine: boolean;
};

function lineAt(
  value: number,
  style: ResolvedReferenceLine["style"],
  mapping: ValueAxisMapping,
): LineAt {
  return {
    rcd: mapping.subChartRcd,
    coord: valueAxisCoord(value, mapping),
    halfStroke: style.strokeWidth / 2,
    isHorizontalLine: mapping.orientation === "vertical",
  };
}

// The label's text wraps, less its halo, at the widest room it can take:
// the sub-chart's width less twice its offset beside a horizontal line, the
// wider of the two rooms either side of a vertical line. It stands on its own
// side of its line unless its box would cross the sub-chart's edge there and
// fits on the other. On the start side it carries its reach on the end side,
// where it stands instead past a start that rests on the zero line.
function measureReferenceLineLabel(
  rc: RenderContext,
  text: string,
  value: number,
  labelPosition: ReferenceLineLabelPosition,
  style: ResolvedReferenceLine["style"],
  dataLabelsTextStyle: TextInfoUnkeyed,
  mapping: ValueAxisMapping,
): ResolvedReferenceLineLabel {
  const at = lineAt(value, style, mapping);
  const { rcd, coord, halfStroke, isHorizontalLine } = at;
  const { offset } = style.label;
  const halo = buildLabelHalo(style.label);
  const outset = haloOutset(halo);
  const roomWidth = isHorizontalLine ? rcd.w() - 2 * offset : Math.max(
    coord - halfStroke - offset - (rcd.x() + offset),
    rcd.rightX() - offset - (coord + halfStroke + offset),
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
      ? box.y() >= rcd.y() && box.bottomY() <= rcd.bottomY()
      : box.x() >= rcd.x() && box.rightX() <= rcd.rightX();
  };
  const side = fits(asked) || !fits(other) ? asked : other;
  const reachOn = (onSide: ValueAxisSide) => ({
    anchorValue: value,
    ...valueAxisReachOfBox(
      boxOn(onSide),
      isHorizontalLine
        ? new Coordinates([rcd.x(), coord])
        : new Coordinates([coord, rcd.y()]),
      mapping.orientation,
    ),
  });
  return {
    mText,
    halo,
    side,
    endSide: side === "start" ? reachOn("end") : undefined,
    ...reachOn(side),
  };
}

// The label's box stands its offset clear of the line's stroke and its offset
// inside the sub-chart's edge at its end, its text aligned toward that end.
function placeReferenceLineLabel(
  label: { mText: MeasuredText; halo?: LabelHalo },
  labelStyle: DataLabelStyle,
  labelPosition: ReferenceLineLabelPosition,
  side: ValueAxisSide,
  { rcd, coord, halfStroke, isHorizontalLine }: LineAt,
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
        ? rcd.x() + offset + outset.left
        : rcd.rightX() - offset - outset.right,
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
      ? rcd.y() + offset + outset.top
      : rcd.bottomY() - offset - outset.bottom,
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
