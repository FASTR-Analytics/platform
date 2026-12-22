// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type {
  AlignH,
  AlignV,
  ChartConnectorInfo,
  ChartSeriesInfo,
  ChartValueInfo,
  ColorAdjustmentStrategy,
  ColorKeyOrString,
  Coordinates,
  DimensionMember,
  Padding,
  PathSpec,
  RectCoordsDims,
  TextInfoUnkeyed,
} from "../deps.ts";
import type {
  AreaStyle,
  LineStyle,
  MeasuredText,
  PathSegment,
  PathStyle,
  PointStyle,
  RectStyle,
} from "../render_context.ts";
import type {
  ChartValueAxis,
  ReferenceLineInfo,
  ScatterPointInfo,
} from "../chart_info_types.ts";
import type { PageBackgroundStyle } from "../page_background_types.ts";
import type { PrimitiveItem, PrimitivePart } from "./identity.ts";

////////////////////////////////////////////////////////////////////////////////
//                                                                            //
//    Shared Types                                                            //
//                                                                            //
////////////////////////////////////////////////////////////////////////////////

export type Arrowhead = {
  position: Coordinates;
  angle: number;
  size: number;
};

export const Z_INDEX = {
  BACKGROUND: 0,
  GRID: 100,
  AXIS: 200,
  CONTENT_AREA: 300,
  CONTENT_LINE: 400,
  CONTENT_BAR: 500,
  // Over the bars a target is read against, beneath the points on it.
  CONTENT_REFERENCE_LINE: 520,
  CONTENT_CONNECTOR: 550,
  CONTENT_POINT: 600,
  LABEL: 700,
  LEGEND: 800,
  FIGURE_TEXT: 900,
  // Cascade defaults
  CASCADE_ARROW: 550,
  // Map defaults
  MAP_REGION: 300,
  // Pie defaults
  PIE_SLICE: 300,
  // Figure labels (map areas, pie slices, scatter points) — above all figure
  // content
  FIGURE_LABEL: 750,
  // Sankey defaults
  SANKEY_LINK: 300,
  SANKEY_NODE: 400,
  // Table layers (ordered back-to-front)
  TABLE_HEADER_BG: 50,
  TABLE_CELL_BG: 100,
  TABLE_GRID_LINE: 200,
  TABLE_HEADER_AXIS: 250,
  TABLE_BORDER: 300,
  TABLE_TEXT: 400,
  ANNOTATION_RECT: 750,
  // Diagram defaults: regions behind connectors behind elements
  DIAGRAM_REGION: 470,
  DIAGRAM_CONNECTOR: 490,
  DIAGRAM_ELEMENT: 500,
} as const;

////////////////////////////////////////////////////////////////////////////////
//                                                                            //
//    Base Primitive Type                                                     //
//                                                                            //
////////////////////////////////////////////////////////////////////////////////

export type BasePrimitive = {
  type: string;
  key: string;
  // What the primitive stands for, absent when it stands for no data member.
  item?: PrimitiveItem;
  // What the primitive draws, the union of its drawn parts (getDrawnParts),
  // but a diagram box's, which is the rect it is measured from, its texts and
  // badges reaching past it where they are wider.
  bounds: RectCoordsDims;
  zIndex?: number;
  // A group alpha: the primitive composites over what is beneath it at this
  // alpha (RenderContext.withOpacity). Consecutive primitives sharing a
  // `group` and an `opacity` composite as one layer, so shapes a custom draw
  // fades together do not tint one another.
  opacity?: number;
  group?: string;
  annotationGroup?: string;
  annotationBounds?: RectCoordsDims;
};

// A part implies an item: what has a part stands for its item and reports it
// where it is hit, at hitBounds, which may differ from the rect it paints.
export type Hittable<P extends PrimitivePart> = {
  item: PrimitiveItem;
  part: P;
  hitBounds: RectCoordsDims;
};

// A mark is drawn at a chart's data values, which a fixed bound can push past
// its plot area, so it is drawn clipped to its plot area, always.
export type Mark = {
  plotAreaRcd: RectCoordsDims;
};

// A decoration has no part, so it is never hit.
export type Decoration = {
  part?: never;
  hitBounds?: never;
};

// The identity of a thing whose emitter may know no item for it (hitIdentity):
// hittable with one, and none of the three without.
export type HitIdentity<P extends PrimitivePart> =
  | Hittable<P>
  | { item?: never; part?: never; hitBounds?: never };

////////////////////////////////////////////////////////////////////////////////
//                                                                            //
//    Chart-Specific Metadata Types                                          //
//                                                                            //
////////////////////////////////////////////////////////////////////////////////

// NOTE: These are chart domain concepts but must live in _001_render_system
// because chart primitives (ChartDataPoint, ChartBar, etc.) reference them.
// Since _007_figure_core imports from _001_render_system, the dependency
// hierarchy prevents these types from living in _007_figure_core.

export type LabelHalo = {
  fillColor?: ColorKeyOrString;
  borderColor?: ColorKeyOrString;
  borderWidth?: number;
  padding: Padding;
  rectRadius?: number;
};

export type DataLabel = {
  mText: MeasuredText;
  position: Coordinates;
  alignH: "left" | "center" | "right";
  alignV: "top" | "middle" | "bottom";
  halo?: LabelHalo;
};

export type BarStackingMode = "stacked" | "imposed" | "diff" | "grouped";

////////////////////////////////////////////////////////////////////////////////
//                                                                            //
//    Chart Content Primitives (Fine-Grained, Animatable)                     //
//                                                                            //
////////////////////////////////////////////////////////////////////////////////

export type ChartDataPointPrimitive =
  & BasePrimitive
  & HitIdentity<"marker">
  & Mark
  & {
    type: "chart-data-point";
    meta: {
      value: ChartValueInfo;
    };
    // Visual
    coords: Coordinates;
    style: PointStyle;
    dataLabel?: DataLabel;
  };

export type ChartLineSeriesPrimitive =
  & BasePrimitive
  & HitIdentity<"body">
  & Mark
  & {
    type: "chart-line-series";
    meta: {
      series: ChartSeriesInfo;
      valueIndices: number[]; // Parallel to coords/values
    };
    // Visual
    coords: Coordinates[];
    style: LineStyle;
    pointLabels?: Array<{
      coordIndex: number;
      dataLabel: DataLabel;
    }>;
  };

export type ChartAreaSeriesPrimitive =
  & BasePrimitive
  & HitIdentity<"body">
  & Mark
  & {
    type: "chart-area-series";
    meta: {
      series: ChartSeriesInfo;
      valueIndices: number[];
    };
    // Visual
    coords: Coordinates[];
    style: AreaStyle;
  };

export type ChartConnectorPrimitive =
  & BasePrimitive
  & HitIdentity<"link">
  & Mark
  & {
    type: "chart-connector";
    meta: {
      connector: ChartConnectorInfo;
    };
    // Visual
    coords: Coordinates[]; // ≥2, in series order
    style: LineStyle;
    arrowheads?: {
      start?: Arrowhead;
      end?: Arrowhead;
    };
  };

export type ChartBarPrimitive =
  & BasePrimitive
  & HitIdentity<"body">
  & Mark
  & {
    type: "chart-bar";
    meta: {
      value: ChartValueInfo;
    };
    stackingMode: BarStackingMode;
    stackInfo?: {
      isTopOfStack: boolean;
      stackTotal: number;
      positionInStack: number;
    };
    // Visual
    orientation: "vertical" | "horizontal";
    rcd: RectCoordsDims;
    style: RectStyle;
    dataLabel?: DataLabel;
  };

export type ChartErrorBarPrimitive =
  & BasePrimitive
  & HitIdentity<"marker">
  & Mark
  & {
    type: "chart-error-bar";
    meta: {
      value: ChartValueInfo;
    };
    strokeColor: ColorKeyOrString;
    strokeWidth: number;
    capWidth: number;
  }
  & (
    | { orientation: "vertical"; centerX: number; ubY: number; lbY: number }
    | { orientation: "horizontal"; centerY: number; ubX: number; lbX: number }
  );

export type ChartErrorBandPrimitive =
  & BasePrimitive
  & HitIdentity<"body">
  & Mark
  & {
    type: "chart-error-band";
    meta: {
      series: ChartSeriesInfo;
    };
    coords: Coordinates[];
    style: {
      fillColor: ColorKeyOrString;
      fillColorAdjustmentStrategy: ColorAdjustmentStrategy;
    };
  };

export type ChartCascadeArrowPrimitive =
  & BasePrimitive
  & HitIdentity<"link">
  & Mark
  & {
    type: "chart-cascade-arrow";
    meta: {
      from: ChartValueInfo;
      to: ChartValueInfo;
      relRetention: number;
    };
    pathSegments: PathSegment[];
    pathStyle: PathStyle;
    arrowhead?: Arrowhead;
    dataLabel?: DataLabel;
  };

// The line and its label are painted together; hitBounds unites the line's
// stroke box and the label's box.
export type ChartReferenceLinePrimitive =
  & BasePrimitive
  & Hittable<"body">
  & Mark
  & {
    type: "chart-reference-line";
    meta: {
      referenceLine: ReferenceLineInfo;
    };
    coords: [Coordinates, Coordinates];
    style: LineStyle;
    label?: DataLabel;
  };

// The align rect is the sub-chart's rect less its padding; hitBounds is the
// painted text box.
export type ChartSubChartTextPrimitive =
  & BasePrimitive
  & Hittable<"label">
  & {
    type: "chart-sub-chart-text";
    meta: {
      id: string;
      i_pane: number;
      i_tier: number;
      i_lane: number;
      paneMember?: DimensionMember;
      tierMember?: DimensionMember;
      laneMember?: DimensionMember;
    };
    mText: MeasuredText;
    alignRcd: RectCoordsDims;
    alignH: AlignH;
    alignV: AlignV;
  };

////////////////////////////////////////////////////////////////////////////////
//                                                                            //
//    Chart Structural Primitives (Coarse-Grained)                            //
//                                                                            //
////////////////////////////////////////////////////////////////////////////////

export type ChartAxisPrimitive =
  & BasePrimitive
  & Decoration
  & {
    type: "chart-axis";
    meta: {
      axisType: "x-text" | "x-period" | "x-value" | "y-value" | "y-text";
      // A text or a period axis has none.
      valueAxis?: ChartValueAxis;
      i_pane: number;
      // An x-axis serves one lane and every tier; a y-axis one tier and every
      // lane.
      i_tier?: number;
      i_lane?: number;
      paneMember?: DimensionMember;
      tierMember?: DimensionMember;
      laneMember?: DimensionMember;
    };
    // Pure data - fully serializable. A tick whose label names one indicator
    // or one period carries that member's identity. A tick line's
    // `strokeWidth` is its own where it is not `tickStyle`'s.
    ticks: Array<
      & HitIdentity<"header">
      & {
        position: Coordinates;
        tickLine?: {
          start: Coordinates;
          end: Coordinates;
          strokeWidth?: number;
        };
        label?: {
          mText: MeasuredText;
          position: Coordinates;
          alignH: AlignH;
          alignV: AlignV;
        };
        value: number | string | DimensionMember;
      }
    >;
    axisLine: { coords: Coordinates[]; style: LineStyle };
    tickStyle: LineStyle;
    axisLabel?: {
      mText: MeasuredText;
      position: Coordinates;
      alignH: AlignH;
      alignV: AlignV;
    };
  };

export type ChartGridPrimitive =
  & BasePrimitive
  & Decoration
  & {
    type: "chart-grid";
    meta: {
      i_pane: number;
      i_tier: number;
      i_lane: number;
      paneMember?: DimensionMember;
      tierMember?: DimensionMember;
      laneMember?: DimensionMember;
    };
    // `rcd` is the grid rect, which the grid's lines span and its background
    // fills: its sub-chart cut along each value axis and a period axis at each
    // end to the outer edge of the line marking its range's end, or at a flush
    // end to the range's end.
    // `subChartRcd` is the sub-chart, which a chart with no axes draws its
    // content in. A line carries its own strokeWidth where it is narrower than
    // the style's, as a line at a slot narrower than the stroke is.
    rcd: RectCoordsDims;
    subChartRcd: RectCoordsDims;
    horizontalLines: { y: number; tickValue?: number; strokeWidth?: number }[];
    verticalLines: { x: number; tickValue?: number; strokeWidth?: number }[];
    style: {
      strokeColor: string;
      strokeWidth: number;
      backgroundColor: string | "none";
    };
  };

export type ChartHeaderPrimitive =
  & BasePrimitive
  & HitIdentity<"header">
  & {
    type: "chart-header";
    meta: {
      headerType: "pane" | "tier" | "lane" | "indicator";
      i_pane: number;
      i_tier?: number; // Only for tier and indicator headers
      i_lane?: number; // Only for lane and indicator headers
      i_indicator?: number; // Only for indicator headers
      paneMember?: DimensionMember;
      tierMember?: DimensionMember;
      laneMember?: DimensionMember;
      indicatorMember?: DimensionMember;
    };
    mText: MeasuredText;
    alignRcd: RectCoordsDims;
    alignH: AlignH;
    alignV: AlignV;
  };

////////////////////////////////////////////////////////////////////////////////
//                                                                            //
//    Sankey Primitives                                                       //
//                                                                            //
////////////////////////////////////////////////////////////////////////////////

export type SankeyNodePrimitive =
  & BasePrimitive
  & Hittable<"body">
  & {
    type: "sankey-node";
    meta: {
      nodeId: string;
      column: number;
    };
    // Visual
    rcd: RectCoordsDims;
    fillColor: string;
    // Label (if present)
    label?: {
      mText: MeasuredText;
      position: Coordinates;
      alignH: "left" | "right";
    };
  };

export type SankeyLinkPrimitive =
  & BasePrimitive
  & Hittable<"link">
  & {
    type: "sankey-link";
    meta: {
      fromNodeId: string;
      toNodeId: string;
      value: number;
    };
    // Visual - path segments for bezier curve rendering
    pathSegments: PathSegment[];
    pathStyle: PathStyle;
  };

////////////////////////////////////////////////////////////////////////////////
//                                                                            //
//    Map Primitives                                                          //
//                                                                            //
////////////////////////////////////////////////////////////////////////////////

export type MapAreaPrimitive =
  & BasePrimitive
  & HitIdentity<"body">
  & Mark
  & {
    type: "map-area";
    meta: {
      featureId: string;
      i_pane: number;
      i_tier: number;
      i_lane: number;
      paneMember?: DimensionMember;
      tierMember?: DimensionMember;
      laneMember?: DimensionMember;
      value?: number;
    };
    pathSegments: PathSegment[];
    pathStyle: PathStyle;
  };

////////////////////////////////////////////////////////////////////////////////
//                                                                            //
//    Pie Primitives                                                          //
//                                                                            //
////////////////////////////////////////////////////////////////////////////////

// The geometric params are kept alongside the path so later consumers (gauges,
// hit-testing, pies-on-maps) can reuse the primitive without re-deriving the
// wedge from its bezier approximation.
// A remainder slice stands for no series, so it has no identity.
export type PieSlicePrimitive =
  & BasePrimitive
  & HitIdentity<"body">
  & {
    type: "pie-slice";
    meta: {
      seriesMember: DimensionMember | undefined;
      i_pane: number;
      i_tier: number;
      i_lane: number;
      i_indicator: number;
      paneMember?: DimensionMember;
      tierMember?: DimensionMember;
      laneMember?: DimensionMember;
      indicatorMember?: DimensionMember;
      value: number;
      share: number;
      isRemainder: boolean;
    };
    cx: number;
    cy: number;
    innerR: number;
    outerR: number;
    startAngle: number;
    endAngle: number;
    pathSegments: PathSegment[];
    pathStyle: PathStyle;
  };

////////////////////////////////////////////////////////////////////////////////
//                                                                            //
//    Scatter Primitives                                                      //
//                                                                            //
////////////////////////////////////////////////////////////////////////////////

export type ScatterPointPrimitive =
  & BasePrimitive
  & HitIdentity<"marker">
  & Mark
  & {
    type: "scatter-point";
    meta: {
      point: ScatterPointInfo;
    };
    coords: Coordinates;
    style: PointStyle;
  };

////////////////////////////////////////////////////////////////////////////////
//                                                                            //
//    Figure Primitives (shared by every figure)                              //
//                                                                            //
////////////////////////////////////////////////////////////////////////////////

// It fills its bounds, the figure's.
export type FigureBackgroundPrimitive =
  & BasePrimitive
  & Decoration
  & {
    type: "figure-background";
    meta: Record<PropertyKey, never>;
    fillColor: string;
  };

export type FigureTextPrimitive =
  & BasePrimitive
  & Hittable<"label">
  & {
    type: "figure-text";
    meta: {
      textType: "title" | "subtitle" | "footnote";
      i_pane?: number; // A figure text can be figure-level (no pane) or pane-level
    };
    mText: MeasuredText;
    alignRcd: RectCoordsDims;
    alignH: AlignH;
    alignV: AlignV;
  };

export type FigureLegendPrimitive =
  & BasePrimitive
  & Decoration
  & {
    type: "figure-legend";
    meta: {
      i_pane?: number; // Optional - can be figure-level or pane-level
    };
    // Pure data - fully serializable. An entry that names a series carries
    // that series' identity.
    entries: Array<
      & HitIdentity<"header">
      & {
        seriesMember: DimensionMember | undefined;
        mText: MeasuredText;
        labelPosition: Coordinates;
        symbol:
          | {
            type: "point";
            style: PointStyle;
            position: Coordinates; // Center of point
          }
          | {
            type: "line";
            style: LineStyle;
            coords: Coordinates[]; // Line endpoints
          }
          | {
            type: "rect";
            style: RectStyle;
            position: RectCoordsDims; // Rectangle bounds
          };
      }
    >;
  };

// A scatter's and a map's labels are marks; a pie's are not.
export type FigureLabelPrimitive =
  & BasePrimitive
  & HitIdentity<"label" | "value">
  & Partial<Mark>
  & {
    type: "figure-label";
    meta: {
      id: string;
      i_pane: number;
      i_tier: number;
      i_lane: number;
      // A pie's indicator, which pie of the sub-chart's indicator grid, or a
      // scatter point's. Absent for map.
      i_indicator?: number;
      paneMember?: DimensionMember;
      tierMember?: DimensionMember;
      laneMember?: DimensionMember;
      indicatorMember?: DimensionMember;
      placement: "inside" | "outside";
    };
    mText: MeasuredText;
    position: Coordinates;
    alignH: AlignH;
    alignV: AlignV;
    halo?: LabelHalo;
    leaderLine?: {
      from: Coordinates;
      // Optional elbow: the line runs from → via → to, giving the standard
      // radially-out-then-horizontal callout leader.
      via?: Coordinates;
      to: Coordinates;
      strokeColor: ColorKeyOrString;
      strokeWidth: number;
      gap: number;
    };
  };

// The painter draws the gradient as slices, each this much wider than its
// share of the bar so no seam shows between neighbours, the last reaching this
// far past the bar's end; and the ticks under it at this stroke width.
export const SCALE_LEGEND_GRADIENT_SLICE_OVERLAP = 0.5;
export const SCALE_LEGEND_TICK_STROKE_WIDTH = 1;

export type FigureScaleLegendGradientPrimitive =
  & BasePrimitive
  & Decoration
  & {
    type: "figure-scale-legend-gradient";
    meta: Record<PropertyKey, never>;
    colorStops: { t: number; color: string }[];
    barRect: RectCoordsDims;
    tickLength: number;
    ticks: {
      pixelOffset: number;
      mText: MeasuredText;
      labelPosition: Coordinates;
    }[];
    noData?: {
      rect: RectCoordsDims;
      style: RectStyle;
      mText: MeasuredText;
      labelPosition: Coordinates;
    };
  };

export type FigureScaleLegendSteppedPrimitive =
  & BasePrimitive
  & Decoration
  & {
    type: "figure-scale-legend-stepped";
    meta: Record<PropertyKey, never>;
    steps: { rect: RectCoordsDims; style: RectStyle }[];
    labels: { mText: MeasuredText; position: Coordinates }[];
    noData?: {
      rect: RectCoordsDims;
      style: RectStyle;
      mText: MeasuredText;
      labelPosition: Coordinates;
    };
  };

////////////////////////////////////////////////////////////////////////////////
//                                                                            //
//    Table Primitives                                                        //
//                                                                            //
////////////////////////////////////////////////////////////////////////////////

export type TableCellPrimitive =
  & BasePrimitive
  & HitIdentity<"body">
  & {
    type: "table-cell";
    meta: {
      i_row: number;
      i_col: number;
      rowMember: DimensionMember | undefined;
      colMember: DimensionMember | undefined;
      rowGroupMember: DimensionMember | undefined;
      colGroupMember: DimensionMember | undefined;
    };
    // The cell, which its background fills.
    rcd: RectCoordsDims;
    backgroundColor: ColorKeyOrString | "none";
    mText: MeasuredText;
    // The align rect is the padding-adjusted content box.
    alignRcd: RectCoordsDims;
    alignH: AlignH;
    alignV: AlignV;
  };

export type TableRowHeaderPrimitive =
  & BasePrimitive
  & HitIdentity<"header">
  & {
    type: "table-row-header";
    meta: {
      i_row: number | "group-header";
      label: string;
      isGroupHeader: boolean;
      member: DimensionMember | undefined;
    };
    rcd: RectCoordsDims;
    backgroundColor: ColorKeyOrString | "none";
    mText: MeasuredText;
    alignRcd: RectCoordsDims;
    alignH: AlignH;
    alignV: AlignV;
  };

export type TableColHeaderPrimitive =
  & BasePrimitive
  & HitIdentity<"header">
  & {
    type: "table-col-header";
    meta: {
      i_col: number | undefined;
      label: string;
      isGroupHeader: boolean;
      i_colGroup?: number;
      member: DimensionMember | undefined;
    };
    rcd: RectCoordsDims;
    backgroundColor: ColorKeyOrString | "none";
    alignH: AlignH;
    alignV: AlignV;
  }
  & (
    | { mText?: undefined }
    // A group or rotated header's text sits at a point.
    | (
      & { mText: MeasuredText }
      & ({ position: Coordinates } | { alignRcd: RectCoordsDims })
    )
  );

export type TableBorderPrimitive =
  & BasePrimitive
  & Decoration
  & {
    type: "table-border";
    meta: Record<PropertyKey, never>;
    horizontalLines: { y: number; x1: number; x2: number }[];
    verticalLines: { x: number; y1: number; y2: number }[];
    style: {
      strokeColor: ColorKeyOrString;
      strokeWidth: number;
    };
  };

export type TableGridPrimitive =
  & BasePrimitive
  & Decoration
  & {
    type: "table-grid";
    meta: Record<PropertyKey, never>;
    horizontalLines: { y: number; x1: number; x2: number }[];
    verticalLines: { x: number; y1: number; y2: number }[];
    style: {
      strokeColor: ColorKeyOrString;
      strokeWidth: number;
    };
  };

export type TableHeaderBorderPrimitive =
  & BasePrimitive
  & Decoration
  & {
    type: "table-header-border";
    meta: Record<PropertyKey, never>;
    horizontalLines: { y: number; x1: number; x2: number }[];
    verticalLines: { x: number; y1: number; y2: number }[];
    style: {
      strokeColor: ColorKeyOrString;
      strokeWidth: number;
    };
  };

////////////////////////////////////////////////////////////////////////////////
//                                                                            //
//    Markdown Primitives                                                     //
//                                                                            //
////////////////////////////////////////////////////////////////////////////////

// One run of one style on one line: its text's left edge and its baseline. A
// link run stands for its URL.
export type MarkdownBlockRun =
  & {
    text: string;
    x: number;
    baseline: number;
    width: number;
    ti: TextInfoUnkeyed;
    ascent: number;
    descent: number;
    // The URL a link run opens.
    link?: string;
    underline?: { y: number; color: string };
    // An inline-code run's background colour, which its text's boxes draw. A
    // PowerPoint run has a highlight and no box, so its writer reads it here.
    codeBackground?: string;
  }
  & HitIdentity<"link">;

// Its x is its left edge once aligned. The spaces that end it are runs of it
// and are not in its width.
export type MarkdownBlockLine = {
  x: number;
  top: number;
  baseline: number;
  width: number;
  runs: MarkdownBlockRun[];
};

// One wrapped text. An empty one has one line with no run, where a caret can
// stand, but for a code block's, which has no line.
export type MarkdownBlockText = {
  alignH: AlignH;
  alignRcd: RectCoordsDims;
  // The text's base style; a run's own is its ti.
  ti: TextInfoUnkeyed;
  // Inline code's backgrounds, adjacent runs of one span merged.
  boxes: { rcd: RectCoordsDims; color: string; radius: number }[];
  lines: MarkdownBlockLine[];
};

// What draws one block of a markdown: a paragraph, a heading, a quote, a rule,
// a code block or an item of a list. It is hit at the rect the measure gives
// it, which holds what a quote or an item holds.
export type MarkdownBlockPrimitive =
  & BasePrimitive
  & Hittable<"body">
  & {
    type: "markdown-block";
    meta:
      // How many blockquotes and how many list items hold the block: 0 and 0
      // at the markdown's top level.
      & { quoteDepth: number; listItemDepth: number }
      & (
        | {
          blockType:
            | "paragraph"
            | "blockquote"
            | "horizontal-rule"
            | "code-block";
        }
        | { blockType: "heading"; level: 1 | 2 | 3 | 4 | 5 | 6 }
        | {
          blockType: "list-item";
          listType: "bullet" | "numbered";
          // How many lists hold its list within its quote.
          level: number;
          // A numbered item's number.
          listIndex?: number;
        }
      );
    background?: { rcd: RectCoordsDims; color: string };
    // A blockquote's left border, a horizontal rule's line.
    bar?: {
      from: Coordinates;
      to: Coordinates;
      strokeWidth: number;
      color: string;
    };
    marker?: MarkdownBlockRun;
    // A paragraph, a heading and a code block have one; a list item one where
    // it is empty or starts with a paragraph; a blockquote one where it is
    // empty; and a rule none. What else a quote or an item holds is a block of
    // its own, after it.
    texts: MarkdownBlockText[];
  };

////////////////////////////////////////////////////////////////////////////////
//                                                                            //
//    Page Primitives                                                         //
//                                                                            //
////////////////////////////////////////////////////////////////////////////////

// The texts of a page an editor reads by id.
export const PAGE_TEXT_IDS = [
  "coverTitle",
  "coverSubtitle",
  "coverAuthor",
  "coverDate",
  "sectionTitle",
  "sectionSubtitle",
  "headerText",
  "subHeaderText",
  "dateText",
  "footerText",
] as const;

export type PageTextId = (typeof PAGE_TEXT_IDS)[number];

export function isPageTextId(id: string | undefined): id is PageTextId {
  return PAGE_TEXT_IDS.some((textId) => textId === id);
}

export type PageBackgroundPrimitive =
  & BasePrimitive
  & Decoration
  & {
    type: "page-background";
    rcd: RectCoordsDims;
    background: PageBackgroundStyle;
  };

// A content item's background and border, which lie behind it and stand for it.
export type ContentItemBackgroundPrimitive =
  & BasePrimitive
  & Decoration
  & {
    type: "content-item-background";
    rcd: RectCoordsDims;
    style: RectStyle;
  };

export type PageImagePrimitive =
  & BasePrimitive
  & Decoration
  & {
    type: "page-image";
    image: HTMLImageElement | string;
    rcd: RectCoordsDims;
    // The part of the image that is drawn, in its own pixels, where a cover
    // fit cuts it; the whole of it when absent.
    sourceRcd?: RectCoordsDims;
  };

export type PageLinePrimitive =
  & BasePrimitive
  & Decoration
  & {
    type: "page-line";
    points: [Coordinates, Coordinates];
    style: LineStyle;
  };

// A page text's hit rect is as wide as the text may be and as tall as it is. The
// watermark has no part, so it is never hit.
export type PageTextPrimitive =
  & BasePrimitive
  & (Hittable<"label"> | Decoration)
  & {
    type: "page-text";
    mText: MeasuredText;
    position: Coordinates;
    alignH: AlignH;
    alignV: AlignV;
  };

export type PageNumberPrimitive =
  & BasePrimitive
  & Decoration
  & {
    type: "page-number";
    mText: MeasuredText;
    // The text stands on it.
    position: Coordinates;
    alignH: AlignH;
    badge?:
      | { rcd: RectCoordsDims; rectRadius?: number; color: string }
      | { path: PathSegment[]; color: string };
  };

////////////////////////////////////////////////////////////////////////////////
//                                                                            //
//    Annotation Primitives                                                   //
//                                                                            //
////////////////////////////////////////////////////////////////////////////////

export type AnnotationRectPrimitive =
  & BasePrimitive
  & Decoration
  & {
    type: "annotation-rect";
    // What it is drawn around: a figure's annotation group, or the rect a
    // page's annotation names, as its author wrote it.
    meta: { group: string } | { rect: string };
    rcd: RectCoordsDims;
    style: RectStyle;
    text?: {
      mText: MeasuredText;
      position: Coordinates;
      alignH: "left" | "center" | "right";
      alignV: "top" | "middle" | "bottom";
    };
  };

////////////////////////////////////////////////////////////////////////////////
//                                                                            //
//    Diagram Primitives                                                      //
//                                                                            //
////////////////////////////////////////////////////////////////////////////////

export type DiagramSide = "top" | "bottom" | "left" | "right";
export type DiagramConnectorHeads = "end" | "start" | "both" | "none";
export type DiagramRegionShape = "panel" | "band" | "bracket" | "ring";

export type DiagramBoxContent = {
  title: string;
  sub?: string;
  lines?: string[];
  badges?: { text: string; kind?: string }[];
};

// A badge's own chrome, by its index in the content.
export type DiagramBadgeStyle = {
  fillColor?: ColorKeyOrString;
  strokeColor?: ColorKeyOrString;
  textColor?: ColorKeyOrString;
  opacity?: number;
};

export type DiagramBoxStyle = {
  fillColor: ColorKeyOrString;
  strokeColor: ColorKeyOrString;
  strokeWidth: number;
  rectRadius: number;
  dashed: boolean;
  padding: Padding;
  alignH: AlignH;
  // Between the title, the sub, the lines and the badges.
  textGap: number;
  text: {
    title: TextInfoUnkeyed;
    sub: TextInfoUnkeyed;
    line: TextInfoUnkeyed;
    badge: TextInfoUnkeyed;
  };
  badge: {
    fillColor: ColorKeyOrString;
    strokeColor: ColorKeyOrString;
    strokeWidth: number;
    padding: Padding;
    gap: number;
  };
  badges?: DiagramBadgeStyle[];
};

// Each carries what it is measured from and what was measured, so its painter
// draws data and a morph can measure it again. A pill is a box whose resolved
// style is the badge's.
export type DiagramBoxPrimitive =
  & BasePrimitive
  & HitIdentity<"body">
  & {
    type: "diagram-box";
    // Measured from, with bounds, the box's rect.
    content: DiagramBoxContent;
    style: DiagramBoxStyle;
    // Measured. rcd is the drawn rect: bounds inset by half the stroke. A
    // dashed box paints path, rcd as a rounded path, since RectStyle has no
    // dash.
    rcd: RectCoordsDims;
    path?: PathSegment[];
    // The title, the sub, then the lines.
    texts: { mText: MeasuredText; position: Coordinates }[];
    // A badge's rcd is its pill, whose stroke is inset by half its width.
    badges: {
      rcd: RectCoordsDims;
      mText: MeasuredText;
      fillColor: ColorKeyOrString;
      strokeColor: ColorKeyOrString;
      opacity?: number;
    }[];
    // The height of the stack of texts and badge rows.
    contentH: number;
  };

export type DiagramConnectorPrimitive =
  & BasePrimitive
  & HitIdentity<"link">
  & {
    type: "diagram-connector";
    // Measured from.
    path: PathSpec;
    heads: DiagramConnectorHeads;
    style: {
      strokeColor: ColorKeyOrString;
      strokeWidth: number;
      dashed: boolean;
      headSize: number;
    };
    label?: {
      text: string;
      // Its place along the path, 0 to 1.
      t: number;
      ti: TextInfoUnkeyed;
      padding: Padding;
      fillColor: ColorKeyOrString;
      // Measured: the text centred on its place, on a halo of the padding.
      mText: MeasuredText;
      position: Coordinates;
      rcd: RectCoordsDims;
    };
    // Measured: the shaft, pulled back by half its stroke at a headed end.
    pathSegments: PathSegment[];
    arrowheads?: { start?: Arrowhead; end?: Arrowhead };
  };

// `side` is where a band's label sits and which side a bracket stands on;
// `outline` carries a ring's closed rectilinear paths. A label `at` a rect is
// set in it, wrapped at its width less the label inset on each side, at the
// inset from its left and centred on its height: a layout that reserved a
// header row for the label at that width places it there. A bracket's label
// stands past the bracket, wrapped at the length along it of the room it is
// `at`, and centred on that length.
export type DiagramRegionPrimitive =
  & BasePrimitive
  & HitIdentity<"body">
  & {
    type: "diagram-region";
    // Measured from. rect is what a panel, a band or a ring fills and what a
    // bracket stands off; bounds is what the region paints, its label
    // included.
    shape: DiagramRegionShape;
    rect: RectCoordsDims;
    side?: DiagramSide;
    outline?: PathSpec[];
    style: {
      fillColor: ColorKeyOrString;
      strokeColor: ColorKeyOrString;
      strokeWidth: number;
      rectRadius: number;
      dashed: boolean;
      // A bracket's stand-off from its rect.
      depth?: number;
      labelInset: number;
    };
    label?: {
      text: string;
      ti: TextInfoUnkeyed;
      // The header row a layout reserved for the label.
      at?: RectCoordsDims;
      // Measured.
      mText: MeasuredText;
      position: Coordinates;
      alignH: AlignH;
      alignV: AlignV;
    };
    // Measured: the drawn rect of a solid panel or band, or of a ring with no
    // outline; the paths of a bracket, a ring, or a dashed panel or band.
    rcd?: RectCoordsDims;
    paths?: PathSegment[][];
  };

export type DiagramTextPrimitive =
  & BasePrimitive
  & HitIdentity<"label">
  & {
    type: "diagram-text";
    // Measured from, with alignRcd. Wrapped at its align rect's width, or its
    // height when turned.
    text: string;
    ti: TextInfoUnkeyed;
    rotation?: "anticlockwise" | "clockwise";
    // Measured.
    mText: MeasuredText;
    // The align rect; bounds is the painted text box.
    alignRcd: RectCoordsDims;
    alignH: AlignH;
    alignV: AlignV;
  };

export type DiagramPrimitive =
  | DiagramBoxPrimitive
  | DiagramConnectorPrimitive
  | DiagramRegionPrimitive
  | DiagramTextPrimitive;

////////////////////////////////////////////////////////////////////////////////
//                                                                            //
//    Shape Primitives                                                        //
//                                                                            //
////////////////////////////////////////////////////////////////////////////////

// The generic shapes a custom draw paints. `meta.element` names a shape within
// its custom draw, and is set by the draw.
type ShapeBase = BasePrimitive & Decoration & {
  item?: never;
  meta: { element: string };
};

export type ShapeRectPrimitive = ShapeBase & {
  type: "shape-rect";
  rcd: RectCoordsDims;
  style: RectStyle;
};

export type ShapeTextPrimitive =
  & ShapeBase
  & {
    type: "shape-text";
    mText: MeasuredText;
    alignH: AlignH;
    alignV: AlignV;
  }
  & ({ position: Coordinates } | { alignRcd: RectCoordsDims });

export type ShapePathPrimitive = ShapeBase & {
  type: "shape-path";
  pathSegments: PathSegment[];
  pathStyle: PathStyle;
  arrowheads?: {
    start?: Arrowhead;
    end?: Arrowhead;
  };
};

export type ShapeImagePrimitive = ShapeBase & {
  type: "shape-image";
  image: HTMLImageElement | HTMLCanvasElement;
  rcd: RectCoordsDims;
};

export type ShapePrimitive =
  | ShapeRectPrimitive
  | ShapeTextPrimitive
  | ShapePathPrimitive
  | ShapeImagePrimitive;

////////////////////////////////////////////////////////////////////////////////
//                                                                            //
//    Primitive Union Type                                                    //
//                                                                            //
////////////////////////////////////////////////////////////////////////////////

export type Primitive =
  // Chart content (fine-grained, animatable)
  | ChartDataPointPrimitive
  | ChartLineSeriesPrimitive
  | ChartAreaSeriesPrimitive
  | ChartConnectorPrimitive
  | ChartBarPrimitive
  | ChartErrorBarPrimitive
  | ChartErrorBandPrimitive
  | ChartCascadeArrowPrimitive
  | ChartReferenceLinePrimitive
  | ChartSubChartTextPrimitive
  // Chart structure (coarse-grained)
  | ChartAxisPrimitive
  | ChartGridPrimitive
  | ChartHeaderPrimitive
  // Figure primitives (shared by every figure)
  | FigureBackgroundPrimitive
  | FigureTextPrimitive
  | FigureLegendPrimitive
  | FigureScaleLegendGradientPrimitive
  | FigureScaleLegendSteppedPrimitive
  | FigureLabelPrimitive
  // Sankey primitives
  | SankeyNodePrimitive
  | SankeyLinkPrimitive
  // Map primitives
  | MapAreaPrimitive
  // Pie primitives
  | PieSlicePrimitive
  // Scatter primitives
  | ScatterPointPrimitive
  // Table primitives
  | TableCellPrimitive
  | TableRowHeaderPrimitive
  | TableColHeaderPrimitive
  | TableBorderPrimitive
  | TableGridPrimitive
  | TableHeaderBorderPrimitive
  // Markdown primitives
  | MarkdownBlockPrimitive
  // Page primitives
  | PageBackgroundPrimitive
  | ContentItemBackgroundPrimitive
  | PageImagePrimitive
  | PageLinePrimitive
  | PageTextPrimitive
  | PageNumberPrimitive
  // Annotation primitives
  | AnnotationRectPrimitive
  // Diagram primitives
  | DiagramPrimitive
  // Shapes (a custom draw's)
  | ShapePrimitive;
