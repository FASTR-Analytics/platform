// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type {
  AlignH,
  AlignV,
  ChartValueAxis,
  ColorKeyOrString,
  CustomFigureStyleOptions,
  MeasuredText,
  PaddingOptions,
  TextInfoUnkeyed,
} from "./deps.ts";
import type { LegendEntry } from "./_legend/types.ts";
import type { LegendInput } from "./_legend/scale_legend_types.ts";

export type FigureAutofitOptions = {
  minScale?: number;
  maxScale?: number;
  minFontSize?: number;
};

export type FigureAnnotation = {
  group: string;
  rect?: AnnotationRectStyle;
};

export type AnnotationRectTextPlacement = "above" | "below" | "center";

export type AnnotationRectStyle = {
  strokeColor?: ColorKeyOrString;
  strokeWidth?: number;
  padding?: PaddingOptions;
  rectRadius?: number;
  fillColor?: ColorKeyOrString;
  text?: string;
  textPlacement?: AnnotationRectTextPlacement;
  textStyle?: TextInfoUnkeyed;
};

export type FigureInputsBase = {
  title?: string | undefined;
  subtitle?: string | undefined;
  footnote?: string | string[] | undefined;
  legend?: LegendInput | undefined;
  style?: CustomFigureStyleOptions | undefined;
  autofit?: boolean | FigureAutofitOptions;
  // When shrink-to-fit shrinks a figure, surrounds (title/subtitle/footnote
  // text + their padding/gaps) stay at full size by default while the body
  // scales. Set true to make them shrink with the body. The legend always
  // scales with the body, regardless of this flag.
  autofitSurrounds?: boolean;
  annotations?: FigureAnnotation[];
};

export type ChartValueAxisLimitsEntry = {
  valueMin: number;
  valueMax: number;
};

export type ChartValueAxisPaneLimits = ChartValueAxisLimitsEntry & {
  tierLimits: ChartValueAxisLimitsEntry[];
  laneLimits: ChartValueAxisLimitsEntry[];
};

export type ChartValueAxisLimits = {
  paneLimits: ChartValueAxisPaneLimits[];
};

export type SecondValueAxisDataConfig = {
  seriesMemberIds: string[];
  axisLabel?: string;
};

export type SecondValueAxisDataTransformed = {
  seriesMemberIds: string[];
  valueAxisLimits: ChartValueAxisLimits;
  axisLabel?: string;
};

// The sub-charts a reference line or a sub-chart text is drawn in: an absent
// list names every member, and a list of a dimension no prop names acts as
// absent.
export type SubChartMemberIds = {
  paneMemberIds?: string[];
  tierMemberIds?: string[];
  laneMemberIds?: string[];
};

export type ReferenceLineLabelPosition =
  | "top-left"
  | "top-right"
  | "bottom-left"
  | "bottom-right";

// On a value axis config, the axis a line stands on is the one whose config
// holds it.
export type ReferenceLine = SubChartMemberIds & {
  id: string;
  value: number;
  label?: string;
  labelPosition?: ReferenceLineLabelPosition;
};

export type ReferenceLineDataConfig = ReferenceLine & {
  valueAxis?: ChartValueAxis;
};

// Aligned in its sub-chart's rect less content.subChartTexts.padding.
export type SubChartTextDataConfig = SubChartMemberIds & {
  id: string;
  text: string;
  alignH: AlignH;
  alignV: AlignV;
};

export type YAxisWidthInfoBase = {
  widthIncludingYAxisStrokeWidth: number;
};

export type XAxisHeightInfoBase = {
  heightIncludingXAxisStrokeWidth: number;
};

export type YValueAxisWidthInfo = YAxisWidthInfoBase & {
  yAxisTickValues: number[][];
  tierHeaderAndLabelGapWidth: number;
  tickLabelFormatter: (value: number) => string;
  // Drawn as measured, so the label has the lines the axis's width counts.
  mAxisLabel: MeasuredText | undefined;
};

export type ValueRange = { valueMin: number; valueMax: number };

// Inset applied to a value axis's value range WITHIN the sub-chart: at each
// end what the axis draws there (half its grid line, half its tick, half its
// tick label), nothing at a flush end, and at the end everything else drawn
// there (data labels, markers, line strokes, error bar caps, reference lines
// and their labels), so it stays inside the sub-chart rect. The start makes
// no room for them: a mark is drawn past it and a label moves off it. The
// sub-chart rect itself never changes — only the value-to-coordinate mapping.
// start = 0% end (x: left, y: bottom), end = 100% end (x: right, y: top).
export type OverhangClearance = {
  start: number;
  end: number;
};

// Keeps room for the marks in a sub-chart too small for its clearance. The
// floor holds every clearance within its clamp, so it cuts only in a figure
// below its floor.
export function clampOverhangClearance(
  clearance: OverhangClearance,
  valueAxisExtent: number,
  maxFractionOfExtent: number,
): OverhangClearance {
  const maxPerSide = Math.max(0, valueAxisExtent * maxFractionOfExtent);
  return {
    start: Math.max(0, Math.min(clearance.start, maxPerSide)),
    end: Math.max(0, Math.min(clearance.end, maxPerSide)),
  };
}

export type UncertaintyConfig =
  | {
    uncertaintyProp: string;
    peMemberId: string;
    ubMemberId: string;
    lbMemberId: string;
  }
  | {
    ubProp: string;
    lbProp: string;
  };

export function isRowBasedUncertainty(
  u: UncertaintyConfig,
): u is {
  uncertaintyProp: string;
  peMemberId: string;
  ubMemberId: string;
  lbMemberId: string;
} {
  return "uncertaintyProp" in u;
}

export type { LegendEntry };
