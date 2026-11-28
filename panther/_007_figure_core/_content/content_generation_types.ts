// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type {
  AlignH,
  AlignV,
  CascadeArrowInfo,
  ChartBarPrimitive,
  ChartConnectorInfo,
  ChartSeriesInfo,
  ChartValueAxis,
  ChartValueInfo,
  DataLabelStyle,
  LabelHalo,
  MeasuredText,
  MergedContentStyle,
  PointStyle,
  ReferenceLineInfo,
  ResolvedPointStyle,
  ScatterPointInfo,
  TextInfoUnkeyed,
} from "../deps.ts";
import {
  ALL_CHART_VALUE_AXES,
  Coordinates,
  getAdjustedFont,
  getColor,
  labelBoxRcd,
  pointExtent,
  RectCoordsDims,
} from "../deps.ts";
import type { CategoryAxisReach } from "../_axes/slot_layout.ts";
import type { ChartItemDataDimensions } from "../chart_items.ts";
import type { SubChart } from "../sub_charts.ts";
import type { ReferenceLineLabelPosition } from "../types.ts";
import type { MappedValueCoordinate } from "./calculate_mapped_coordinates.ts";
import type { Orientation, ValueAxisSide } from "./orientation_helpers.ts";

// Each value axis stacks, diffs, connects and closes areas over its own
// series alone, in series order: a stack across two axes would add values of
// different units.
export type ValueAxisGroup = {
  valueAxis: ChartValueAxis;
  seriesIndices: number[];
};

export function groupSeriesByValueAxis(
  seriesValueAxes: ChartValueAxis[],
): ValueAxisGroup[] {
  return ALL_CHART_VALUE_AXES
    .map((valueAxis) => ({
      valueAxis,
      seriesIndices: seriesValueAxes.flatMap((seriesValueAxis, i_series) =>
        seriesValueAxis === valueAxis ? [i_series] : []
      ),
    }))
    .filter((group) => group.seriesIndices.length > 0);
}

// A series' place among the series of its value axis, and the series before
// it there.
export type SeriesOnValueAxis = {
  position: number;
  previous: number | undefined;
};

export function placeSeriesOnValueAxes(
  seriesValueAxes: ChartValueAxis[],
): SeriesOnValueAxis[] {
  return groupSeriesByValueAxis(seriesValueAxes).reduce<SeriesOnValueAxis[]>(
    (places, group) => {
      group.seriesIndices.forEach((i_series, position) => {
        places[i_series] = {
          position,
          previous: position === 0
            ? undefined
            : group.seriesIndices[position - 1],
        };
      });
      return places;
    },
    [],
  );
}

// One home for deriving a data label's text style from its host's base text
// style + per-label overrides.
export function buildDataLabelTextStyle(
  base: TextInfoUnkeyed,
  dl: Pick<DataLabelStyle, "color" | "relFontSize" | "font">,
): TextInfoUnkeyed {
  if (
    dl.color === undefined &&
    dl.relFontSize === 1 &&
    Object.keys(dl.font).length === 0
  ) {
    return base;
  }
  return {
    ...base,
    ...(dl.color !== undefined ? { color: getColor(dl.color) } : {}),
    fontSize: base.fontSize * dl.relFontSize,
    font: getAdjustedFont(base.font, dl.font),
  };
}

// The box a data label draws at a place: its text, its halo's padding, and
// half its border beyond that, since the border is stroked on the halo's edge.
export function dataLabelBox(
  label: { mText: MeasuredText; halo?: LabelHalo },
  place: { position: Coordinates; alignH: AlignH; alignV: AlignV },
): RectCoordsDims {
  const box = labelBoxRcd(
    label.mText,
    place.position,
    place.alignH,
    place.alignV,
    label.halo?.padding,
  );
  const halfBorder = (label.halo?.borderWidth ?? 0) / 2;
  return new RectCoordsDims({
    x: box.x() - halfBorder,
    y: box.y() - halfBorder,
    w: box.w() + 2 * halfBorder,
    h: box.h() + 2 * halfBorder,
  });
}

export type ContentGenerationContext = {
  subChart: Omit<Extract<SubChart, { kind: "category-and-value" }>, "content">;
  orientation: Orientation;
  gridLineStrokeWidth: number;
  itemDataDimensions: ChartItemDataDimensions;
  contentStyle: {
    bars: Omit<MergedContentStyle["bars"], "getStyle" | "textFormatter">;
    lines: Omit<MergedContentStyle["lines"], "getStyle" | "textFormatter">;
    areas: Omit<MergedContentStyle["areas"], "getStyle">;
    connectors: Omit<MergedContentStyle["connectors"], "getStyle">;
  };
  mappedUncertaintyUb?: MappedValueCoordinate[][];
  mappedUncertaintyLb?: MappedValueCoordinate[][];
};

// How far a drawn part reaches past where it stands on a value axis toward
// each side, which the axis's clearance holds inside the sub-chart.
export type ValueAxisReach = { startExtent: number; endExtent: number };

// A part's reach and the value it stands at on its value axis.
export type AnchoredValueAxisReach = ValueAxisReach & { anchorValue: number };

// How far a box placed about an anchor reaches past it toward each side of a
// value axis: right and left of it on an x value axis, above and below it on
// a y value axis.
export function valueAxisReachOfBox(
  box: RectCoordsDims,
  anchor: Coordinates,
  orientation: Orientation,
): ValueAxisReach {
  return orientation === "horizontal"
    ? {
      startExtent: Math.max(0, anchor.x() - box.x()),
      endExtent: Math.max(0, box.rightX() - anchor.x()),
    }
    : {
      startExtent: Math.max(0, box.bottomY() - anchor.y()),
      endExtent: Math.max(0, anchor.y() - box.y()),
    };
}

// How far a box placed about an anchor reaches past it toward each end of the
// category axis: left and right of it on a vertical chart, above and below it
// on a horizontal one, whose first slot stands at the top.
export function categoryAxisReachOfBox(
  box: RectCoordsDims,
  anchor: Coordinates,
  orientation: Orientation,
): Pick<CategoryAxisReach, "startExtent" | "endExtent"> {
  return orientation === "horizontal"
    ? {
      startExtent: Math.max(0, anchor.y() - box.y()),
      endExtent: Math.max(0, box.bottomY() - anchor.y()),
    }
    : {
      startExtent: Math.max(0, anchor.x() - box.x()),
      endExtent: Math.max(0, box.rightX() - anchor.x()),
    };
}

// A point mark's reach along a value axis, as the extent its stroke paints.
export function pointMarkerReach(
  style: PointStyle,
  orientation: Orientation,
): ValueAxisReach | undefined {
  const origin = new Coordinates([0, 0]);
  const extent = pointExtent(origin, style);
  return extent === undefined
    ? undefined
    : valueAxisReachOfBox(extent, origin, orientation);
}

// A stroke centred on its value reaches half its width past it each way. At
// an axis end it lies over the grid line there, which paints half its own
// stroke past the sub-chart, inside its plot area, so the stroke needs room
// for the rest of its half width alone, and one no wider than the grid line
// needs none.
export function strokeReach(
  strokeWidth: number,
  gridLineStrokeWidth: number,
): ValueAxisReach | undefined {
  const reach = (strokeWidth - gridLineStrokeWidth) / 2;
  return reach > 0 ? { startExtent: reach, endExtent: reach } : undefined;
}

export type ResolvedBarDataLabelPosition =
  | { position: "outside-end"; side: ValueAxisSide }
  | { position: "center" };

// Its box reaches past its value along its value axis, and past its mark
// along the category axis. `endSide` is its reach where it stands on the end
// side of its value instead (`dataLabelOnEndSide`), as it does where its
// value axis's start rests on the zero line and it would stand past that
// start: a point's label that reaches toward the start side, and a bar's
// outside-end label past its start-side edge. A point's label so moved is
// `onEndSide`.
export type ResolvedDataLabel =
  & {
    mText: MeasuredText;
    halo?: LabelHalo;
    offset: number;
    categoryAxisReach: CategoryAxisReach;
    endSide?: AnchoredValueAxisReach;
  }
  & AnchoredValueAxisReach
  & (
    | { owner: "points"; onEndSide: boolean }
    | { owner: "lines" }
    | ({ owner: "bars" } & ResolvedBarDataLabelPosition)
  );

// A point's label keeps its place across the value axis, so its reach along
// the category axis stays what the category clearance holds; a bar's label
// stands past its bar's end-side edge.
export function dataLabelOnEndSide(
  label: ResolvedDataLabel,
): ResolvedDataLabel {
  if (label.endSide === undefined) {
    return label;
  }
  const moved = { ...label, ...label.endSide, endSide: undefined };
  return moved.owner === "points"
    ? { ...moved, onEndSide: true }
    : moved.owner === "bars" && moved.position === "outside-end"
    ? { ...moved, side: "end" }
    : moved;
}

export type ResolvedSeries = {
  info: ChartSeriesInfo;
  line: ReturnType<MergedContentStyle["lines"]["getStyle"]>;
  area: ReturnType<MergedContentStyle["areas"]["getStyle"]>;
  errorBand?: ReturnType<MergedContentStyle["errorBands"]["getStyle"]>;
};

export type BarSpan = { from: number; to: number };

export type ResolvedValue = {
  info: ChartValueInfo;
  point: ReturnType<MergedContentStyle["points"]["getStyle"]>;
  bar: ReturnType<MergedContentStyle["bars"]["getStyle"]>;
  barSpan?: BarSpan;
  stackInfo?: NonNullable<ChartBarPrimitive["stackInfo"]>;
  errorBar?: ReturnType<MergedContentStyle["errorBars"]["getStyle"]>;
  label?: ResolvedDataLabel;
  // Its point's marker at its value, which the clearance holds inside the
  // sub-chart, and the strokes centred on its value and its bounds, its
  // line's and its error bar's caps', which it holds inside the plot area,
  // over the grid line.
  markerReach?: AnchoredValueAxisReach;
  strokeReaches: AnchoredValueAxisReach[];
};

export type ResolvedChartConnector = {
  info: ChartConnectorInfo;
  style: ReturnType<MergedContentStyle["connectors"]["getStyle"]>;
};

export type ResolvedCascadeArrow = {
  info: CascadeArrowInfo;
  style: ReturnType<MergedContentStyle["cascadeArrows"]["getStyle"]>;
  from: ChartValueInfo;
  to: ChartValueInfo;
  label?: {
    mText: MeasuredText;
    halo?: LabelHalo;
    categoryAxisReach: CategoryAxisReach;
  } & AnchoredValueAxisReach;
};

// A line on a chart-ov's, a chart-oh's or a timeseries' first or second value
// axis, or on a scatter's x or y value axis.
export type ReferenceLineValueAxis = ChartValueAxis | "x" | "y";

// Its stroke reaches past the line's value each way, and its label stands on
// one side of the line and reaches past its value toward that side. A label
// on the start side has its reach on the end side too (`endSide`), where it
// stands instead past a start that rests on the zero line.
export type ResolvedReferenceLine = {
  valueAxis: ReferenceLineValueAxis;
  i_line: number;
  labelPosition: ReferenceLineLabelPosition;
  info: ReferenceLineInfo;
  style: ReturnType<MergedContentStyle["referenceLines"]["getStyle"]>;
  strokeReach?: AnchoredValueAxisReach;
  label?: ResolvedReferenceLineLabel;
};

export type ResolvedReferenceLineLabel = {
  mText: MeasuredText;
  halo?: LabelHalo;
  side: ValueAxisSide;
  endSide?: AnchoredValueAxisReach;
} & AnchoredValueAxisReach;

export function referenceLineLabelOnEndSide(
  label: ResolvedReferenceLineLabel,
): ResolvedReferenceLineLabel {
  return label.endSide === undefined
    ? label
    : { ...label, ...label.endSide, side: "end", endSide: undefined };
}

// `restsOnValueAxisStart`: a bar stands from, or an area closes to, the zero
// line at the start of the value axis it is drawn against, so no part's
// reach lifts the start clearance and the bars stand on the axis line.
export type SubChartContent = {
  resolvedSeries: ResolvedSeries[];
  resolvedValues: (ResolvedValue | undefined)[][];
  barSeriesIndices: number[];
  resolvedConnectors: ResolvedChartConnector[];
  resolvedCascadeArrows: ResolvedCascadeArrow[];
  resolvedReferenceLines: ResolvedReferenceLine[];
  restsOnValueAxisStart: boolean;
};

export type ResolvedScatterLabel = {
  mText: MeasuredText;
  halo?: LabelHalo;
  side: ResolvedPointStyle["dataLabelPosition"];
  offset: number;
  leaderLine: DataLabelStyle["leaderLine"];
};

export type ResolvedScatterPoint = {
  info: ScatterPointInfo;
  style: ResolvedPointStyle;
  label?: ResolvedScatterLabel;
  xReach: ValueAxisReach;
  yReach: ValueAxisReach;
};

export type ScatterSubChartContent = {
  resolvedScatterPoints: ResolvedScatterPoint[];
  resolvedReferenceLines: ResolvedReferenceLine[];
};
