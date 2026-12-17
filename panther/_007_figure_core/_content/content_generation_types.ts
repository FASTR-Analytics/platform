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
import type {
  CategoryAxisEnd,
  CategoryAxisReach,
} from "../_axes/slot_layout.ts";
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

const ORIGIN = new Coordinates([0, 0]);

// A point mark's reach along a value axis, as the extent its stroke paints.
export function pointMarkerReach(
  style: PointStyle,
  orientation: Orientation,
): ValueAxisReach | undefined {
  const extent = pointExtent(ORIGIN, style);
  return extent === undefined
    ? undefined
    : valueAxisReachOfBox(extent, ORIGIN, orientation);
}

// The same mark's reach along the category axis.
export function pointMarkerCategoryAxisReach(
  style: PointStyle,
  orientation: Orientation,
): Pick<CategoryAxisReach, "startExtent" | "endExtent"> | undefined {
  const extent = pointExtent(ORIGIN, style);
  return extent === undefined
    ? undefined
    : categoryAxisReachOfBox(extent, ORIGIN, orientation);
}

// A stroke centred on its value reaches half its width past it each way.
export function strokeReach(strokeWidth: number): ValueAxisReach | undefined {
  const reach = strokeWidth / 2;
  return reach > 0 ? { startExtent: reach, endExtent: reach } : undefined;
}

// An outside-end label stands past its bar's value end on `side`, and an
// inside-end one inside its bar at the value end on `side`.
export type ResolvedBarDataLabelPosition =
  | { position: "outside-end"; side: ValueAxisSide }
  | { position: "inside-end"; side: ValueAxisSide }
  | { position: "center" };

// Its box reaches past its value along its value axis, and past its mark
// along the category axis. A value axis's start makes no room, so a label
// that would stand past it moves off it (`dataLabelOffStart`), and
// `offStart` is its reach there: a point's label below its point (left of it
// on chart-oh) takes its mirror, and one centred on its value slides along
// the value axis to the sub-chart's edge, where its whole box on the end side
// of its value holds it; a bar's outside-end label past its start-side edge
// stands inside its bar at its value end, where its bar holds it. A point's
// label so moved is `movedOffStart`. A category axis's end that makes no room
// moves a label that would stand past it off it too
// (`dataLabelOffCategoryEnd`), to its `categoryAxisReach.offEnd`, and
// `movedOffCategoryEnd` names that end.
export type ResolvedDataLabel =
  & {
    mText: MeasuredText;
    halo?: LabelHalo;
    offset: number;
    categoryAxisReach: CategoryAxisReach;
    offStart?: AnchoredValueAxisReach;
    movedOffCategoryEnd?: CategoryAxisEnd;
  }
  & AnchoredValueAxisReach
  & (
    | { owner: "points"; movedOffStart: boolean }
    | { owner: "lines" }
    | ({ owner: "bars" } & ResolvedBarDataLabelPosition)
  );

// A point's label keeps its place across the value axis, so its reach along
// the category axis stays what the category clearance holds; a bar's label
// stands inside its bar at its value end, where it is drawn only if it fits,
// so it reaches nothing past its bar along the category axis.
export function dataLabelOffStart(
  label: ResolvedDataLabel,
): ResolvedDataLabel {
  if (label.offStart === undefined) {
    return label;
  }
  const moved = { ...label, ...label.offStart, offStart: undefined };
  return moved.owner === "points"
    ? { ...moved, movedOffStart: true }
    : moved.owner === "bars" && moved.position === "outside-end"
    ? {
      ...moved,
      position: "inside-end",
      categoryAxisReach: {
        ...moved.categoryAxisReach,
        startExtent: 0,
        endExtent: 0,
        offEnd: undefined,
      },
    }
    : moved;
}

// A label that would stand past an end of its category axis that makes no
// room moves off it as its `offEnd` says: beside its mark it reaches its
// mirror's extents, and slid to the sub-chart's edge its box keeps its own.
export function dataLabelOffCategoryEnd<
  T extends {
    categoryAxisReach: CategoryAxisReach;
    movedOffCategoryEnd?: CategoryAxisEnd;
  },
>(label: T, end: CategoryAxisEnd): T {
  const { offEnd, ...reach } = label.categoryAxisReach;
  return offEnd === undefined ? label : {
    ...label,
    categoryAxisReach: offEnd === "slide" ? reach : { ...reach, ...offEnd },
    movedOffCategoryEnd: end,
  };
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
  // Its point's marker at its value, and the strokes centred on its value
  // and its bounds, its line's and its error bar's caps', each of which the
  // clearance holds inside the sub-chart at its end and which are drawn past
  // its start.
  markerReach?: AnchoredValueAxisReach;
  strokeReaches: AnchoredValueAxisReach[];
  // Along the category axis, its point's marker, its error bar and its
  // line's stroke, each about where it stands, which the category clearance
  // holds at an end that makes room and which are drawn past an end that
  // makes none.
  markCategoryAxisReaches: CategoryAxisReach[];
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
    movedOffCategoryEnd?: CategoryAxisEnd;
  } & AnchoredValueAxisReach;
};

// A line on a chart-ov's, a chart-oh's or a timeseries' first or second value
// axis, or on a scatter's x or y value axis.
export type ReferenceLineValueAxis = ChartValueAxis | "x" | "y";

// Its stroke reaches past the line's value each way, and its label stands on
// one side of the line and reaches past its value toward that side. A label
// on the start side has its reach on the end side too (`offStart`), where it
// stands instead where it would stand past the start.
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
  offStart?: AnchoredValueAxisReach;
} & AnchoredValueAxisReach;

export function referenceLineLabelOffStart(
  label: ResolvedReferenceLineLabel,
): ResolvedReferenceLineLabel {
  return label.offStart === undefined
    ? label
    : { ...label, ...label.offStart, side: "end", offStart: undefined };
}

export type SubChartContent = {
  resolvedSeries: ResolvedSeries[];
  resolvedValues: (ResolvedValue | undefined)[][];
  barSeriesIndices: number[];
  resolvedConnectors: ResolvedChartConnector[];
  resolvedCascadeArrows: ResolvedCascadeArrow[];
  resolvedReferenceLines: ResolvedReferenceLine[];
};

// Along each axis, a label's reach at its natural place, and where it would
// stand past the axis's start, its reach off it (`offStart`): beside its
// point toward the start it takes the point's other side, and centred on its
// point along the axis it slides to the sub-chart's edge, where its whole box
// on the end side of its value holds it.
export type ResolvedScatterLabel = {
  mText: MeasuredText;
  halo?: LabelHalo;
  side: ResolvedPointStyle["dataLabelPosition"];
  offset: number;
  leaderLine: DataLabelStyle["leaderLine"];
  reach: Record<"x" | "y", ValueAxisReach & { offStart?: ValueAxisReach }>;
};

// `markerReach`: how far its marker paints from its centre along each axis.
export type ResolvedScatterPoint = {
  info: ScatterPointInfo;
  style: ResolvedPointStyle;
  label?: ResolvedScatterLabel;
  markerReach: Record<"x" | "y", ValueAxisReach>;
};

export type ScatterSubChartContent = {
  resolvedScatterPoints: ResolvedScatterPoint[];
  resolvedReferenceLines: ResolvedReferenceLine[];
};
