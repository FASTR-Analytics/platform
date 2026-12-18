// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  type AreaStyle,
  type CascadeArrowInfo,
  type CascadeArrowInfoFunc,
  type ChartConnectorInfo,
  type ChartConnectorInfoFunc,
  type ChartSeriesInfo,
  type ChartSeriesInfoFunc,
  type ChartValueInfo,
  type ChartValueInfoFunc,
  Color,
  type ColorAdjustmentStrategy,
  type ColorKeyOrString,
  contrastColor,
  type FontInfoOptions,
  getAdjustedColor,
  getColor,
  type LineStyle,
  m,
  type MapAreaInfo,
  type MapAreaInfoFunc,
  type MeasuredText,
  ms,
  msPadding,
  type Padding,
  type PaddingOptions,
  type PieSliceInfo,
  type PieSliceInfoFunc,
  type PointStyle,
  type PointType,
  type RectStyle,
  type ReferenceLineInfo,
  type ReferenceLineInfoFunc,
  type ScatterPointInfo,
  type ScatterPointInfoFunc,
  type TableCellInfo,
  type TableCellInfoFunc,
  type TableHeaderInfo,
  type TableHeaderInfoFunc,
  type TextInfoUnkeyed,
} from "./deps.ts";
import type { DefaultFigureStyle } from "./_1_default_figure_style.ts";
import type { CustomFigureStyleOptions } from "./_2_custom_figure_style_options.ts";
import type {
  MergedGridStyle,
  MergedSurroundsStyle,
} from "./_3_merged_style_return_types.ts";

// Color sentinels accepted wherever per-element colors are configured:
// SERIES_COLOR_SENTINEL resolves through the per-series palette (seriesColorFunc);
// VALUES_COLOR_SENTINEL resolves through the figure-wide valuesColorFunc slot.
export const SERIES_COLOR_SENTINEL = 666;
export const VALUES_COLOR_SENTINEL = 777;

// The figure-wide magnitude slot. It receives the element being coloured —
// the element's own Info, so a rule can be chosen by identity (this cell's
// row, this bar's indicator, this map area's pane) while the colour stays a
// function of the value. Returning undefined declines: the resolution site
// then falls through as if no sentinel were set (bars and points take their
// series colour; table cells and map areas take "none"). Legend sampling
// (resolveAutoScaleLegend) calls it with no element; an element-dependent
// function should decline there, and the figure supplies an explicit legend.
// min/max are figure-global, not per element.
//
// A header-free ValuesColorFunc (_001_color) is assignable to this slot as-is.
export type ValueColorElement = TableCellInfo | ChartValueInfo | MapAreaInfo;

export type FigureValuesColorFunc = (
  value: number | undefined,
  min: number,
  max: number,
  element?: ValueColorElement,
) => ColorKeyOrString | undefined;

// A content block's `func` is authored three ways: an options object (one flat
// override for every element), a function of the element's info (a per-element
// override), or the string "none" (ignored here — whether a block renders at
// all is decided upstream, in the style class). Splitting the custom and global
// levels into their object/function halves is the first act of every style-func
// factory below, so it lives here once.
type StyleFuncLevel<TOpts, TInfo> =
  | TOpts
  | ((info: TInfo) => TOpts)
  | "none"
  | undefined;

function splitStyleLevels<TOpts extends object, TInfo>(
  cRaw: StyleFuncLevel<TOpts, TInfo>,
  gRaw: StyleFuncLevel<TOpts, TInfo>,
): {
  c: TOpts | undefined;
  cf: ((info: TInfo) => TOpts) | undefined;
  g: TOpts | undefined;
  gf: ((info: TInfo) => TOpts) | undefined;
} {
  return {
    c: typeof cRaw === "object" ? cRaw : undefined,
    cf: typeof cRaw === "function" ? cRaw : undefined,
    g: typeof gRaw === "object" ? gRaw : undefined,
    gf: typeof gRaw === "function" ? gRaw : undefined,
  };
}

// The two figure-wide colour funcs resolve through the same custom→global→
// default cascade wherever a sentinel colour has to be turned into a real one.
function resolveSeriesColorFunc(
  _c: CustomFigureStyleOptions,
  _g: CustomFigureStyleOptions,
  _d: DefaultFigureStyle,
) {
  return m(_c.seriesColorFunc, _g.seriesColorFunc, _d.seriesColorFunc);
}

function resolveValuesColorFunc(
  _c: CustomFigureStyleOptions,
  _g: CustomFigureStyleOptions,
  _d: DefaultFigureStyle,
) {
  return m(_c.valuesColorFunc, _g.valuesColorFunc, _d.valuesColorFunc);
}

// A leader line has no existence apart from the label at its end, so it is a
// property of the label — not a sibling of it on the host element. (It used to
// sit as three flat fields on GenericMapAreaStyle.)
export type GenericLeaderLineStyle = {
  strokeColor: ColorKeyOrString;
  strokeWidth: number;
  gap: number;
};

export type GenericLeaderLineStyleOptions = Partial<GenericLeaderLineStyle>;

export type GenericDataLabelStyle = {
  show: boolean;
  color?: ColorKeyOrString;
  colorStrategy?: ColorAdjustmentStrategy;
  relFontSize?: number;
  font?: FontInfoOptions;
  offset: number;
  backgroundColor: ColorKeyOrString | "none";
  padding: PaddingOptions;
  borderColor?: ColorKeyOrString | "none";
  borderWidth: number;
  rectRadius: number;
  // Optional on the per-block defaults (a bar's data label never draws one),
  // required on the shared cascade base below — so the default lives exactly
  // once, in content.dataLabel.
  leaderLine?: GenericLeaderLineStyle;
};

// The shared content.dataLabel cascade base: the terminal level of the
// data-label merge, so every field without a per-block default must be here.
export type GenericDataLabelBaseStyle = GenericDataLabelStyle & {
  relFontSize: number;
  font: FontInfoOptions;
  borderColor: ColorKeyOrString | "none";
  leaderLine: GenericLeaderLineStyle;
};

export type GenericDataLabelStyleOptions =
  & Partial<Omit<GenericDataLabelStyle, "leaderLine">>
  & { leaderLine?: GenericLeaderLineStyleOptions };

export type DataLabelStyle = {
  show: boolean;
  color?: ColorKeyOrString;
  colorStrategy?: ColorAdjustmentStrategy;
  relFontSize: number;
  font: FontInfoOptions;
  offset: number;
  backgroundColor: ColorKeyOrString | "none";
  padding: Padding;
  borderColor: ColorKeyOrString | "none";
  borderWidth: number;
  rectRadius: number;
  leaderLine: GenericLeaderLineStyle;
};

type ColorPair = {
  color: ColorKeyOrString | undefined;
  colorStrategy: ColorAdjustmentStrategy | undefined;
};

// color and colorStrategy cascade as a pair: the highest level that supplies
// either field replaces both from all lower levels. Merging them
// independently would let a low-level default color shadow a higher-level
// colorStrategy override.
function pickColorPair(
  levels: Array<
    | {
      color?: ColorKeyOrString;
      colorStrategy?: ColorAdjustmentStrategy;
    }
    | undefined
  >,
): ColorPair {
  for (const lvl of levels) {
    if (!lvl) continue;
    if (lvl.color !== undefined || lvl.colorStrategy !== undefined) {
      return { color: lvl.color, colorStrategy: lvl.colorStrategy };
    }
  }
  return { color: undefined, colorStrategy: undefined };
}

function isPlainColorStrategy(
  strategy: ColorAdjustmentStrategy,
): strategy is ColorKeyOrString {
  return typeof strategy === "string" || "key" in strategy;
}

function isContrastStrategy(
  strategy: ColorAdjustmentStrategy,
): strategy is Extract<ColorAdjustmentStrategy, { contrastColor: unknown }> {
  return typeof strategy === "object" && "contrastColor" in strategy;
}

// Each layer is composited onto the one under it, since a contrast ratio
// reads luminance, which ignores alpha.
function compositeLayers(
  bottom: ColorKeyOrString,
  layers: readonly (ColorKeyOrString | "none")[],
): string {
  return layers
    .filter((layer) => layer !== "none")
    .reduce(
      (under, layer) => new Color(getColor(layer)).compositeOver(under),
      new Color(getColor(bottom)),
    )
    .css();
}

// base100 is the page a figure stands on, under its surrounds' background and
// a chart's grid's.
export function figureBackgroundOf(
  surrounds: Pick<MergedSurroundsStyle, "backgroundColor">,
  grid?: Pick<MergedGridStyle, "backgroundColor">,
): string {
  return compositeLayers({ key: "base100" }, [
    surrounds.backgroundColor,
    grid?.backgroundColor ?? "none",
  ]);
}

type TextGround = {
  host: ColorKeyOrString | "none";
  onFill: boolean;
  fillsBehind: readonly (ColorKeyOrString | "none")[];
};

// A plain colour derives from nothing, so it holds on a host of "none" too. A
// contrast strategy picks against what is behind the text, not against its
// host, which a text outside it does not stand on. With no strategy, a text on
// a fill takes base100 where that contrasts more, its own colour first so it
// keeps a tie.
function pickTextColor(
  textColor: string,
  strategy: ColorAdjustmentStrategy | undefined,
  ground: TextGround,
  figureBackground: string,
): string {
  if (strategy !== undefined && isPlainColorStrategy(strategy)) {
    return getColor(strategy);
  }
  if (strategy !== undefined && !isContrastStrategy(strategy)) {
    return ground.host === "none"
      ? textColor
      : getAdjustedColor(ground.host, strategy);
  }
  if (strategy === undefined && !ground.onFill) {
    return textColor;
  }
  return contrastColor(
    compositeLayers(figureBackground, ground.fillsBehind),
    strategy?.contrastColor ?? [textColor, { key: "base100" }],
  );
}

export function applyTextColorStrategy(
  text: TextInfoUnkeyed,
  style: Pick<
    TableCellStyle | TableHeaderStyle,
    "backgroundColor" | "textColorStrategy"
  >,
  figureBackground: string,
): TextInfoUnkeyed {
  return {
    ...text,
    color: pickTextColor(text.color, style.textColorStrategy, {
      host: style.backgroundColor,
      onFill: style.backgroundColor !== "none",
      fillsBehind: [style.backgroundColor],
    }, figureBackground),
  };
}

export type DataLabelMark = {
  color: ColorKeyOrString | "none";
  inside: boolean;
};

// A label is coloured where its place is final, since a bar's label moves
// inside its bar at layout, after its style is resolved, and its colour plays
// no part in its measure.
export function withDataLabelColor(
  mText: MeasuredText,
  dl: Pick<DataLabelStyle, "color" | "colorStrategy" | "backgroundColor">,
  mark: DataLabelMark,
  figureBackground: string,
): MeasuredText {
  return {
    ...mText,
    ti: {
      ...mText.ti,
      color: dataLabelColor(mText.ti.color, dl, mark, figureBackground),
    },
  };
}

function dataLabelColor(
  textColor: string,
  dl: Pick<DataLabelStyle, "color" | "colorStrategy" | "backgroundColor">,
  mark: DataLabelMark,
  figureBackground: string,
): string {
  return dl.color === undefined
    ? pickTextColor(textColor, dl.colorStrategy, {
      host: mark.color,
      onFill: mark.inside || dl.backgroundColor !== "none",
      fillsBehind: [mark.inside ? mark.color : "none", dl.backgroundColor],
    }, figureBackground)
    : getColor(dl.color);
}

// The data-label cascade has six levels: the per-block override (c/g/d) and the
// shared content.dataLabel base (cc/gc/dc) behind it at each of custom, global
// and default. Callers pass only their own block's three; the shared base is
// pulled here, so no factory can reach for the wrong one.
function resolveDataLabelDefaults(
  sf: number,
  _c: CustomFigureStyleOptions,
  _g: CustomFigureStyleOptions,
  _d: DefaultFigureStyle,
  c: GenericDataLabelStyleOptions | undefined,
  g: GenericDataLabelStyleOptions | undefined,
  d: GenericDataLabelStyle,
): DataLabelStyle {
  const cc = _c.content?.dataLabel;
  const gc = _g.content?.dataLabel;
  const dc: GenericDataLabelBaseStyle = _d.content.dataLabel;
  const pair = pickColorPair([c, cc, g, gc, d, dc]);
  return {
    show: c?.show ?? cc?.show ?? g?.show ?? gc?.show ?? d.show ?? dc.show,
    color: pair.color,
    colorStrategy: pair.colorStrategy,
    relFontSize: c?.relFontSize ??
      cc?.relFontSize ??
      g?.relFontSize ??
      gc?.relFontSize ??
      d.relFontSize ??
      dc.relFontSize,
    font: c?.font ?? cc?.font ?? g?.font ?? gc?.font ?? d.font ?? dc.font,
    offset: (c?.offset ??
      cc?.offset ??
      g?.offset ??
      gc?.offset ??
      d.offset ??
      dc.offset) * sf,
    backgroundColor: c?.backgroundColor ??
      cc?.backgroundColor ??
      g?.backgroundColor ??
      gc?.backgroundColor ??
      d.backgroundColor ??
      dc.backgroundColor,
    padding: msPadding(
      sf,
      c?.padding ?? cc?.padding ?? g?.padding ?? gc?.padding,
      d.padding,
      dc.padding,
    ),
    borderColor: c?.borderColor ??
      cc?.borderColor ??
      g?.borderColor ??
      gc?.borderColor ??
      d.borderColor ??
      dc.borderColor,
    borderWidth: ms(
      sf,
      c?.borderWidth ?? cc?.borderWidth ?? g?.borderWidth ?? gc?.borderWidth,
      d.borderWidth,
      dc.borderWidth,
    ),
    rectRadius: (c?.rectRadius ??
      cc?.rectRadius ??
      g?.rectRadius ??
      gc?.rectRadius ??
      d.rectRadius ??
      dc.rectRadius) * sf,
    leaderLine: {
      strokeColor: c?.leaderLine?.strokeColor ??
        cc?.leaderLine?.strokeColor ??
        g?.leaderLine?.strokeColor ??
        gc?.leaderLine?.strokeColor ??
        d.leaderLine?.strokeColor ??
        dc.leaderLine.strokeColor,
      strokeWidth: ms(
        sf,
        c?.leaderLine?.strokeWidth ??
          cc?.leaderLine?.strokeWidth ??
          g?.leaderLine?.strokeWidth ??
          gc?.leaderLine?.strokeWidth,
        d.leaderLine?.strokeWidth,
        dc.leaderLine.strokeWidth,
      ),
      gap: ms(
        sf,
        c?.leaderLine?.gap ??
          cc?.leaderLine?.gap ??
          g?.leaderLine?.gap ??
          gc?.leaderLine?.gap,
        d.leaderLine?.gap,
        dc.leaderLine.gap,
      ),
    },
  };
}

function applyDataLabelOverrides(
  defaults: DataLabelStyle,
  o: GenericDataLabelStyleOptions | undefined,
  sf: number,
): DataLabelStyle {
  if (!o) return defaults;
  return {
    show: o.show ?? defaults.show,
    // color/colorStrategy are deliberately NOT merged from o here — they
    // cascade as a pair via a single pickColorPair pass in each style func.
    color: defaults.color,
    colorStrategy: defaults.colorStrategy,
    relFontSize: o.relFontSize ?? defaults.relFontSize,
    font: o.font ?? defaults.font,
    offset: o.offset !== undefined ? o.offset * sf : defaults.offset,
    backgroundColor: o.backgroundColor ?? defaults.backgroundColor,
    padding: o.padding !== undefined
      ? msPadding(sf, o.padding, undefined, defaults.padding.toScaled(1 / sf))
      : defaults.padding,
    borderColor: o.borderColor ?? defaults.borderColor,
    borderWidth: o.borderWidth !== undefined
      ? o.borderWidth * sf
      : defaults.borderWidth,
    rectRadius: o.rectRadius !== undefined
      ? o.rectRadius * sf
      : defaults.rectRadius,
    leaderLine: o.leaderLine === undefined ? defaults.leaderLine : {
      strokeColor: o.leaderLine.strokeColor ?? defaults.leaderLine.strokeColor,
      strokeWidth: o.leaderLine.strokeWidth !== undefined
        ? o.leaderLine.strokeWidth * sf
        : defaults.leaderLine.strokeWidth,
      gap: o.leaderLine.gap !== undefined
        ? o.leaderLine.gap * sf
        : defaults.leaderLine.gap,
    },
  };
}

// The per-element half of the data-label cascade, run inside every style func
// that hosts a label. Order is load-bearing and identical everywhere: global
// per-element overrides first, then custom on top; then color/colorStrategy as
// a single pair (never merged field-by-field).
function resolveDataLabelInstance(
  defaults: DataLabelStyle,
  oc: GenericDataLabelStyleOptions | undefined,
  og: GenericDataLabelStyleOptions | undefined,
  sf: number,
): DataLabelStyle {
  const dl = applyDataLabelOverrides(
    applyDataLabelOverrides(defaults, og, sf),
    oc,
    sf,
  );
  const pair = pickColorPair([
    oc,
    og,
    { color: defaults.color, colorStrategy: defaults.colorStrategy },
  ]);
  return { ...dl, color: pair.color, colorStrategy: pair.colorStrategy };
}

// Col-group headers and rotated col headers ignore alignment entirely (forced
// center: a multi-column span has no principled single edge, and sideways text
// has no meaningful alignH).
export type GenericTableCellStyle = {
  backgroundColor: ColorKeyOrString | typeof VALUES_COLOR_SENTINEL | "none";
  textColorStrategy?: ColorAdjustmentStrategy;
  alignH: "left" | "center" | "right";
  alignV: "top" | "middle" | "bottom";
};

export type GenericTableCellStyleOptions =
  & Partial<GenericTableCellStyle>
  & { annotationGroup?: string };

export type TableCellStyle = {
  backgroundColor: ColorKeyOrString | "none";
  textColorStrategy?: ColorAdjustmentStrategy;
  alignH: "left" | "center" | "right";
  alignV: "top" | "middle" | "bottom";
  annotationGroup?: string;
};

export type GenericTableHeaderStyle = {
  backgroundColor: ColorKeyOrString | "none";
  textColorStrategy?: ColorAdjustmentStrategy;
  alignH: "left" | "center" | "right";
  alignV: "top" | "middle" | "bottom";
};

export type GenericTableHeaderStyleOptions = Partial<GenericTableHeaderStyle>;

export type TableHeaderStyle = GenericTableHeaderStyle;

export function getTableRowHeaderStyleFunc(
  _sf: number,
  _c: CustomFigureStyleOptions,
  _g: CustomFigureStyleOptions,
  _d: DefaultFigureStyle,
): TableHeaderInfoFunc<TableHeaderStyle> {
  const { c, cf, g, gf } = splitStyleLevels(
    _c.content?.tableRowHeaders?.func,
    _g.content?.tableRowHeaders?.func,
  );
  const d = _d.content.tableRowHeaders.func;
  const dBackgroundColor = m(
    c?.backgroundColor,
    g?.backgroundColor,
    d.backgroundColor,
  );
  const dTextColorStrategy = m(
    c?.textColorStrategy,
    g?.textColorStrategy,
    d.textColorStrategy,
  );
  const dAlignH = m(c?.alignH, g?.alignH, d.alignH);
  const dAlignV = m(c?.alignV, g?.alignV, d.alignV);
  return (info: TableHeaderInfo): TableHeaderStyle => {
    const oc = cf?.(info);
    const og = gf?.(info);
    return {
      backgroundColor: oc?.backgroundColor ?? og?.backgroundColor ??
        dBackgroundColor,
      textColorStrategy: oc?.textColorStrategy ?? og?.textColorStrategy ??
        dTextColorStrategy,
      alignH: oc?.alignH ?? og?.alignH ?? dAlignH,
      alignV: oc?.alignV ?? og?.alignV ?? dAlignV,
    };
  };
}

export function getTableColHeaderStyleFunc(
  _sf: number,
  _c: CustomFigureStyleOptions,
  _g: CustomFigureStyleOptions,
  _d: DefaultFigureStyle,
): TableHeaderInfoFunc<TableHeaderStyle> {
  const { c, cf, g, gf } = splitStyleLevels(
    _c.content?.tableColHeaders?.func,
    _g.content?.tableColHeaders?.func,
  );
  const df = _d.content.tableColHeaders.func;
  return (info: TableHeaderInfo): TableHeaderStyle => {
    const oc = cf?.(info);
    const og = gf?.(info);
    const d = df(info);
    return {
      backgroundColor: oc?.backgroundColor ?? og?.backgroundColor ??
        c?.backgroundColor ?? g?.backgroundColor ?? d.backgroundColor,
      textColorStrategy: oc?.textColorStrategy ?? og?.textColorStrategy ??
        c?.textColorStrategy ?? g?.textColorStrategy ?? d.textColorStrategy,
      alignH: oc?.alignH ?? og?.alignH ?? c?.alignH ?? g?.alignH ?? d.alignH,
      alignV: oc?.alignV ?? og?.alignV ?? c?.alignV ?? g?.alignV ?? d.alignV,
    };
  };
}

export function getTableCellStyleFunc(
  _sf: number,
  _c: CustomFigureStyleOptions,
  _g: CustomFigureStyleOptions,
  _d: DefaultFigureStyle,
): TableCellInfoFunc<TableCellStyle> {
  const { c, cf, g, gf } = splitStyleLevels(
    _c.content?.tableCells?.func,
    _g.content?.tableCells?.func,
  );
  const d = _d.content.tableCells.func;
  const valuesColorFunc = resolveValuesColorFunc(_c, _g, _d);
  const dBackgroundColor = m(
    c?.backgroundColor,
    g?.backgroundColor,
    d.backgroundColor,
  );
  const dTextColorStrategy = m(
    c?.textColorStrategy,
    g?.textColorStrategy,
    d.textColorStrategy,
  );
  const dAlignH = m(c?.alignH, g?.alignH, d.alignH);
  const dAlignV = m(c?.alignV, g?.alignV, d.alignV);

  return (info: TableCellInfo): TableCellStyle => {
    const oc = cf?.(info);
    const og = gf?.(info);
    const backgroundColor = oc?.backgroundColor ?? og?.backgroundColor ??
      dBackgroundColor;
    return {
      backgroundColor: backgroundColor === VALUES_COLOR_SENTINEL &&
          info.valueAsNumber !== undefined
        ? valuesColorFunc(
          info.valueAsNumber,
          info.valueMin,
          info.valueMax,
          info,
        ) ?? "none"
        : backgroundColor === VALUES_COLOR_SENTINEL
        ? "none"
        : backgroundColor,
      textColorStrategy: oc?.textColorStrategy ?? og?.textColorStrategy ??
        dTextColorStrategy,
      alignH: oc?.alignH ?? og?.alignH ?? dAlignH,
      alignV: oc?.alignV ?? og?.alignV ?? dAlignV,
      annotationGroup: oc?.annotationGroup ?? og?.annotationGroup,
    };
  };
}

type PointStyleOptionsOf<TColor> = {
  show?: boolean;
  pointStyle?: PointType;
  radius?: number;
  color?: TColor;
  strokeWidth?: number;
  innerColorStrategy?: ColorAdjustmentStrategy;
  dataLabelPosition?: "top" | "left" | "bottom" | "right";
  dataLabel?: GenericDataLabelStyleOptions;
  annotationGroup?: string;
};

type PointStyleOf<TColor> = {
  show: boolean;
  pointStyle: PointType;
  radius: number;
  color: TColor;
  strokeWidth: number;
  innerColorStrategy: ColorAdjustmentStrategy;
  dataLabelPosition: "top" | "left" | "bottom" | "right";
  dataLabel: GenericDataLabelStyle;
};

export type ResolvedPointStyle = PointStyle & {
  dataLabel: DataLabelStyle;
  annotationGroup?: string;
};

type ChartPointColor =
  | ColorKeyOrString
  | typeof SERIES_COLOR_SENTINEL
  | typeof VALUES_COLOR_SENTINEL;

export type GenericPointStyleOptions = PointStyleOptionsOf<ChartPointColor>;

export type GenericPointStyle = PointStyleOf<ChartPointColor>;

// A scatter point has two values and neither is the value, so no one value
// colours it through valuesColorFunc.
type ScatterPointColor = ColorKeyOrString | typeof SERIES_COLOR_SENTINEL;

export type GenericScatterPointStyleOptions = PointStyleOptionsOf<
  ScatterPointColor
>;

export type GenericScatterPointStyle = PointStyleOf<ScatterPointColor>;

export function getPointStyleFunc(
  _sf: number,
  _c: CustomFigureStyleOptions,
  _g: CustomFigureStyleOptions,
  _d: DefaultFigureStyle,
): ChartValueInfoFunc<ResolvedPointStyle> {
  const seriesColorFunc = resolveSeriesColorFunc(_c, _g, _d);
  const valuesColorFunc = resolveValuesColorFunc(_c, _g, _d);
  return makePointStyleFunc(
    _sf,
    _c,
    _g,
    _d,
    _c.content?.points?.func,
    _g.content?.points?.func,
    _d.content.points.func,
    (color, info: ChartValueInfo) =>
      color === VALUES_COLOR_SENTINEL
        ? valuesColorFunc(info.value, info.valueMin, info.valueMax, info) ??
          seriesColorFunc(info)
        : color === SERIES_COLOR_SENTINEL
        ? seriesColorFunc(info)
        : color,
  );
}

export function getScatterPointStyleFunc(
  _sf: number,
  _c: CustomFigureStyleOptions,
  _g: CustomFigureStyleOptions,
  _d: DefaultFigureStyle,
): ScatterPointInfoFunc<ResolvedPointStyle> {
  const seriesColorFunc = resolveSeriesColorFunc(_c, _g, _d);
  return makePointStyleFunc(
    _sf,
    _c,
    _g,
    _d,
    _c.content?.scatterPoints?.func,
    _g.content?.scatterPoints?.func,
    _d.content.scatterPoints.func,
    (color, info: ScatterPointInfo) =>
      color === SERIES_COLOR_SENTINEL ? seriesColorFunc(info) : color,
  );
}

function makePointStyleFunc<TInfo, TColor>(
  _sf: number,
  _c: CustomFigureStyleOptions,
  _g: CustomFigureStyleOptions,
  _d: DefaultFigureStyle,
  cRaw: StyleFuncLevel<PointStyleOptionsOf<TColor>, TInfo>,
  gRaw: StyleFuncLevel<PointStyleOptionsOf<TColor>, TInfo>,
  d: PointStyleOf<TColor>,
  resolveColor: (color: TColor, info: TInfo) => ColorKeyOrString,
): (info: TInfo) => ResolvedPointStyle {
  const { c, cf, g, gf } = splitStyleLevels(cRaw, gRaw);
  const dShow = m(c?.show, g?.show, d.show);
  const dPointStyle = m(c?.pointStyle, g?.pointStyle, d.pointStyle);
  const dRadius = ms(_sf, c?.radius, g?.radius, d.radius);
  const dColor = m(c?.color, g?.color, d.color);
  const dStrokeWidth = ms(_sf, c?.strokeWidth, g?.strokeWidth, d.strokeWidth);
  const dInnerColorStrategy = m(
    c?.innerColorStrategy,
    g?.innerColorStrategy,
    d.innerColorStrategy,
  );
  const dDataLabelPosition = m(
    c?.dataLabelPosition,
    g?.dataLabelPosition,
    d.dataLabelPosition,
  );
  const dDataLabel = resolveDataLabelDefaults(
    _sf,
    _c,
    _g,
    _d,
    c?.dataLabel,
    g?.dataLabel,
    d.dataLabel,
  );
  return (info: TInfo): ResolvedPointStyle => {
    const oc = cf?.(info);
    const og = gf?.(info);
    const oRadius = oc?.radius ?? og?.radius;
    const oStrokeWidth = oc?.strokeWidth ?? og?.strokeWidth;
    return {
      show: oc?.show ?? og?.show ?? dShow,
      pointStyle: oc?.pointStyle ?? og?.pointStyle ?? dPointStyle,
      radius: oRadius !== undefined ? oRadius * _sf : dRadius,
      color: resolveColor(oc?.color ?? og?.color ?? dColor, info),
      strokeWidth: oStrokeWidth !== undefined
        ? oStrokeWidth * _sf
        : dStrokeWidth,
      innerColorStrategy: oc?.innerColorStrategy ?? og?.innerColorStrategy ??
        dInnerColorStrategy,
      dataLabelPosition: oc?.dataLabelPosition ?? og?.dataLabelPosition ??
        dDataLabelPosition,
      dataLabel: resolveDataLabelInstance(
        dDataLabel,
        oc?.dataLabel,
        og?.dataLabel,
        _sf,
      ),
      annotationGroup: oc?.annotationGroup ?? og?.annotationGroup,
    };
  };
}

export type BarDataLabelPosition = "outside-end" | "center";

export type GenericBarStyleOptions = {
  show?: boolean;
  fillColor?:
    | ColorKeyOrString
    | typeof SERIES_COLOR_SENTINEL
    | typeof VALUES_COLOR_SENTINEL;
  dataLabelPosition?: BarDataLabelPosition;
  dataLabel?: GenericDataLabelStyleOptions;
  annotationGroup?: string;
};

export type GenericBarStyle = {
  show: boolean;
  fillColor:
    | ColorKeyOrString
    | typeof SERIES_COLOR_SENTINEL
    | typeof VALUES_COLOR_SENTINEL;
  dataLabelPosition: BarDataLabelPosition;
  dataLabel: GenericDataLabelStyle;
};

export type ResolvedBarStyle = RectStyle & {
  dataLabelPosition: BarDataLabelPosition;
  dataLabel: DataLabelStyle;
  annotationGroup?: string;
};

export function getBarStyleFunc(
  _sf: number,
  _c: CustomFigureStyleOptions,
  _g: CustomFigureStyleOptions,
  _d: DefaultFigureStyle,
): ChartValueInfoFunc<ResolvedBarStyle> {
  const { c, cf, g, gf } = splitStyleLevels(
    _c.content?.bars?.func,
    _g.content?.bars?.func,
  );
  const d = _d.content.bars.func;
  const seriesColorFunc = resolveSeriesColorFunc(_c, _g, _d);
  const valuesColorFunc = resolveValuesColorFunc(_c, _g, _d);
  const dShow = m(c?.show, g?.show, d.show);
  const dColor = m(c?.fillColor, g?.fillColor, d.fillColor);
  const dDataLabelPosition = m(
    c?.dataLabelPosition,
    g?.dataLabelPosition,
    d.dataLabelPosition,
  );
  const dDataLabel = resolveDataLabelDefaults(
    _sf,
    _c,
    _g,
    _d,
    c?.dataLabel,
    g?.dataLabel,
    d.dataLabel,
  );
  return (info: ChartValueInfo): ResolvedBarStyle => {
    const oc = cf?.(info);
    const og = gf?.(info);
    const color = oc?.fillColor ?? og?.fillColor ?? dColor;
    const resolvedFillColor = color === VALUES_COLOR_SENTINEL
      ? valuesColorFunc(info.value, info.valueMin, info.valueMax, info) ??
        seriesColorFunc(info)
      : color === SERIES_COLOR_SENTINEL
      ? seriesColorFunc(info)
      : color;
    return {
      show: oc?.show ?? og?.show ?? dShow,
      fillColor: resolvedFillColor,
      dataLabelPosition: oc?.dataLabelPosition ?? og?.dataLabelPosition ??
        dDataLabelPosition,
      dataLabel: resolveDataLabelInstance(
        dDataLabel,
        oc?.dataLabel,
        og?.dataLabel,
        _sf,
      ),
      annotationGroup: oc?.annotationGroup ?? og?.annotationGroup,
    };
  };
}

export type GenericLineStyleOptions = {
  show?: boolean;
  color?: ColorKeyOrString | typeof SERIES_COLOR_SENTINEL;
  strokeWidth?: number;
  lineDash?: "solid" | "dashed";
  dataLabel?: GenericDataLabelStyleOptions;
  annotationGroup?: string;
};

export type GenericLineStyle = {
  show: boolean;
  color: ColorKeyOrString | typeof SERIES_COLOR_SENTINEL;
  strokeWidth: number;
  lineDash: "solid" | "dashed";
  dataLabel: GenericDataLabelStyle;
};

export function getLineStyleFunc(
  _sf: number,
  _c: CustomFigureStyleOptions,
  _g: CustomFigureStyleOptions,
  _d: DefaultFigureStyle,
): ChartSeriesInfoFunc<
  LineStyle & { dataLabel: DataLabelStyle; annotationGroup?: string }
> {
  const { c, cf, g, gf } = splitStyleLevels(
    _c.content?.lines?.func,
    _g.content?.lines?.func,
  );
  const d = _d.content.lines.func;
  const seriesColorFunc = resolveSeriesColorFunc(_c, _g, _d);
  const dShow = m(c?.show, g?.show, d.show);
  const dStrokeWidth = ms(_sf, c?.strokeWidth, g?.strokeWidth, d.strokeWidth);
  const dColor = m(c?.color, g?.color, d.color);
  const dLineDash = m(c?.lineDash, g?.lineDash, d.lineDash);
  const dDataLabel = resolveDataLabelDefaults(
    _sf,
    _c,
    _g,
    _d,
    c?.dataLabel,
    g?.dataLabel,
    d.dataLabel,
  );
  return (
    info: ChartSeriesInfo,
  ): LineStyle & { dataLabel: DataLabelStyle; annotationGroup?: string } => {
    const oc = cf?.(info);
    const og = gf?.(info);
    const color = oc?.color ?? og?.color ?? dColor;
    const oStrokeWidth = oc?.strokeWidth ?? og?.strokeWidth;
    const resolvedStrokeColor = color === SERIES_COLOR_SENTINEL
      ? seriesColorFunc(info)
      : color;
    return {
      show: oc?.show ?? og?.show ?? dShow,
      strokeWidth: oStrokeWidth !== undefined
        ? oStrokeWidth * _sf
        : dStrokeWidth,
      strokeColor: resolvedStrokeColor,
      lineDash: oc?.lineDash ?? og?.lineDash ?? dLineDash,
      dataLabel: resolveDataLabelInstance(
        dDataLabel,
        oc?.dataLabel,
        og?.dataLabel,
        _sf,
      ),
      annotationGroup: oc?.annotationGroup ?? og?.annotationGroup,
    };
  };
}

export type GenericAreaStyleOptions = {
  show?: boolean;
  to?: "zero-line" | "previous-series-or-zero" | "previous-series-or-skip";
  fillColor?: ColorKeyOrString | typeof SERIES_COLOR_SENTINEL;
  fillColorAdjustmentStrategy?: ColorAdjustmentStrategy;
  annotationGroup?: string;
};

export type GenericAreaStyle = {
  show: boolean;
  to: "zero-line" | "previous-series-or-zero" | "previous-series-or-skip";
  fillColor: ColorKeyOrString | typeof SERIES_COLOR_SENTINEL;
  fillColorAdjustmentStrategy: ColorAdjustmentStrategy;
};

// One diff-shaded pair: fills between series a and b (`series: [a, b]`)
// wherever the emit condition holds. Areas are styled via the areas func with
// i_series = a for "over" areas (a above b) and i_series = b for "under"
// areas. Pairs render in order: an earlier pair paints beneath a later one.
export type AreaDiffPair = {
  series: [number, number];
  emit: "over" | "under" | "both";
};

export function getAreaStyleFunc(
  _sf: number,
  _c: CustomFigureStyleOptions,
  _g: CustomFigureStyleOptions,
  _d: DefaultFigureStyle,
): ChartSeriesInfoFunc<AreaStyle & { annotationGroup?: string }> {
  const { c, cf, g, gf } = splitStyleLevels(
    _c.content?.areas?.func,
    _g.content?.areas?.func,
  );
  const d = _d.content.areas.func;
  const seriesColorFunc = resolveSeriesColorFunc(_c, _g, _d);
  const dShow = m(c?.show, g?.show, d.show);
  const dTo = m(c?.to, g?.to, d.to);
  const dColor = m(c?.fillColor, g?.fillColor, d.fillColor);
  const dColorStrategy = m(
    c?.fillColorAdjustmentStrategy,
    g?.fillColorAdjustmentStrategy,
    d.fillColorAdjustmentStrategy,
  );
  return (
    info: ChartSeriesInfo,
  ): AreaStyle & { annotationGroup?: string } => {
    const oc = cf?.(info);
    const og = gf?.(info);
    const color = oc?.fillColor ?? og?.fillColor ?? dColor;
    return {
      show: oc?.show ?? og?.show ?? dShow,
      to: oc?.to ?? og?.to ?? dTo,
      fillColor: color === SERIES_COLOR_SENTINEL
        ? seriesColorFunc(info)
        : color,
      fillColorAdjustmentStrategy: oc?.fillColorAdjustmentStrategy ??
        og?.fillColorAdjustmentStrategy ??
        dColorStrategy,
      annotationGroup: oc?.annotationGroup ?? og?.annotationGroup,
    };
  };
}

export type GenericCascadeArrowStyleOptions = {
  show?: boolean;
  strokeColor?: ColorKeyOrString;
  strokeWidth?: number;
  arrowHeadLength?: number;
  arrowTrunkLength?: number;
  showArrowhead?: boolean;
  arrowLengthFractionOfSpace?: number;
  arrowLabelGap?: number;
  dataLabel?: GenericDataLabelStyleOptions;
};

export type GenericCascadeArrowStyle = {
  show: boolean;
  strokeColor: ColorKeyOrString;
  strokeWidth: number;
  arrowHeadLength: number;
  arrowTrunkLength: number;
  showArrowhead: boolean;
  arrowLengthFractionOfSpace: number;
  arrowLabelGap: number;
  dataLabel: GenericDataLabelStyle;
};

export type CascadeArrowStyle = {
  show: boolean;
  strokeColor: ColorKeyOrString;
  strokeWidth: number;
  arrowHeadLength: number;
  arrowTrunkLength: number;
  showArrowhead: boolean;
  arrowLengthFractionOfSpace: number;
  arrowLabelGap: number;
  dataLabel: DataLabelStyle;
};

export function getCascadeArrowStyleFunc(
  _sf: number,
  _c: CustomFigureStyleOptions,
  _g: CustomFigureStyleOptions,
  _d: DefaultFigureStyle,
): CascadeArrowInfoFunc<CascadeArrowStyle> {
  const { c, cf, g, gf } = splitStyleLevels(
    _c.content?.cascadeArrows?.func,
    _g.content?.cascadeArrows?.func,
  );
  const d = _d.content.cascadeArrows.func;
  const dShow = m(c?.show, g?.show, d.show);
  const dStrokeColor = m(c?.strokeColor, g?.strokeColor, d.strokeColor);
  const dStrokeWidth = ms(_sf, c?.strokeWidth, g?.strokeWidth, d.strokeWidth);
  const dArrowHeadLength = ms(
    _sf,
    c?.arrowHeadLength,
    g?.arrowHeadLength,
    d.arrowHeadLength,
  );
  const dArrowTrunkLength = ms(
    _sf,
    c?.arrowTrunkLength,
    g?.arrowTrunkLength,
    d.arrowTrunkLength,
  );
  const dShowArrowhead = m(c?.showArrowhead, g?.showArrowhead, d.showArrowhead);
  const dArrowLengthFractionOfSpace = m(
    c?.arrowLengthFractionOfSpace,
    g?.arrowLengthFractionOfSpace,
    d.arrowLengthFractionOfSpace,
  );
  const dArrowLabelGap = ms(
    _sf,
    c?.arrowLabelGap,
    g?.arrowLabelGap,
    d.arrowLabelGap,
  );
  const dDataLabel = resolveDataLabelDefaults(
    _sf,
    _c,
    _g,
    _d,
    c?.dataLabel,
    g?.dataLabel,
    d.dataLabel,
  );
  return (info: CascadeArrowInfo): CascadeArrowStyle => {
    const oc = cf?.(info);
    const og = gf?.(info);
    const oStrokeWidth = oc?.strokeWidth ?? og?.strokeWidth;
    const oArrowHeadLength = oc?.arrowHeadLength ?? og?.arrowHeadLength;
    const oArrowTrunkLength = oc?.arrowTrunkLength ?? og?.arrowTrunkLength;
    const oArrowLabelGap = oc?.arrowLabelGap ?? og?.arrowLabelGap;
    return {
      show: oc?.show ?? og?.show ?? dShow,
      strokeColor: oc?.strokeColor ?? og?.strokeColor ?? dStrokeColor,
      strokeWidth: oStrokeWidth !== undefined
        ? oStrokeWidth * _sf
        : dStrokeWidth,
      arrowHeadLength: oArrowHeadLength !== undefined
        ? oArrowHeadLength * _sf
        : dArrowHeadLength,
      arrowTrunkLength: oArrowTrunkLength !== undefined
        ? oArrowTrunkLength * _sf
        : dArrowTrunkLength,
      showArrowhead: oc?.showArrowhead ?? og?.showArrowhead ?? dShowArrowhead,
      arrowLengthFractionOfSpace: oc?.arrowLengthFractionOfSpace ??
        og?.arrowLengthFractionOfSpace ??
        dArrowLengthFractionOfSpace,
      arrowLabelGap: oArrowLabelGap !== undefined
        ? oArrowLabelGap * _sf
        : dArrowLabelGap,
      dataLabel: resolveDataLabelInstance(
        dDataLabel,
        oc?.dataLabel,
        og?.dataLabel,
        _sf,
      ),
    };
  };
}

export type ConnectorArrowheadMode = "none" | "start" | "end" | "both";
export type ArrowheadFitFallback = "line-only" | "skip" | "force";

export type GenericConnectorStyleOptions = {
  show?: boolean;
  strokeColor?: ColorKeyOrString;
  strokeWidth?: number;
  lineDash?: "solid" | "dashed";
  arrowhead?: ConnectorArrowheadMode;
  arrowHeadLength?: number;
  annotationGroup?: string;
};

export type GenericConnectorStyle = {
  show: boolean;
  strokeColor: ColorKeyOrString;
  strokeWidth: number;
  lineDash: "solid" | "dashed";
  arrowhead: ConnectorArrowheadMode;
  arrowHeadLength: number;
};

export type ConnectorStyle = {
  show: boolean;
  strokeColor: ColorKeyOrString;
  strokeWidth: number;
  lineDash: "solid" | "dashed";
  arrowhead: ConnectorArrowheadMode;
  arrowHeadLength: number;
  annotationGroup?: string;
};

export function getConnectorStyleFunc(
  _sf: number,
  _c: CustomFigureStyleOptions,
  _g: CustomFigureStyleOptions,
  _d: DefaultFigureStyle,
): ChartConnectorInfoFunc<ConnectorStyle> {
  const { c, cf, g, gf } = splitStyleLevels(
    _c.content?.connectors?.func,
    _g.content?.connectors?.func,
  );
  const d = _d.content.connectors.func;
  const dShow = m(c?.show, g?.show, d.show);
  const dStrokeColor = m(c?.strokeColor, g?.strokeColor, d.strokeColor);
  const dStrokeWidth = ms(_sf, c?.strokeWidth, g?.strokeWidth, d.strokeWidth);
  const dLineDash = m(c?.lineDash, g?.lineDash, d.lineDash);
  const dArrowhead = m(c?.arrowhead, g?.arrowhead, d.arrowhead);
  const dArrowHeadLength = ms(
    _sf,
    c?.arrowHeadLength,
    g?.arrowHeadLength,
    d.arrowHeadLength,
  );
  return (info: ChartConnectorInfo): ConnectorStyle => {
    const oc = cf?.(info);
    const og = gf?.(info);
    const oStrokeWidth = oc?.strokeWidth ?? og?.strokeWidth;
    const oArrowHeadLength = oc?.arrowHeadLength ?? og?.arrowHeadLength;
    return {
      show: oc?.show ?? og?.show ?? dShow,
      strokeColor: oc?.strokeColor ?? og?.strokeColor ?? dStrokeColor,
      strokeWidth: oStrokeWidth !== undefined
        ? oStrokeWidth * _sf
        : dStrokeWidth,
      lineDash: oc?.lineDash ?? og?.lineDash ?? dLineDash,
      arrowhead: oc?.arrowhead ?? og?.arrowhead ?? dArrowhead,
      arrowHeadLength: oArrowHeadLength !== undefined
        ? oArrowHeadLength * _sf
        : dArrowHeadLength,
      annotationGroup: oc?.annotationGroup ?? og?.annotationGroup,
    };
  };
}

export type GenericReferenceLineStyleOptions = {
  show?: boolean;
  strokeColor?: ColorKeyOrString;
  strokeWidth?: number;
  lineDash?: "solid" | "dashed";
  label?: GenericDataLabelStyleOptions;
};

export type GenericReferenceLineStyle = {
  show: boolean;
  strokeColor: ColorKeyOrString;
  strokeWidth: number;
  lineDash: "solid" | "dashed";
  label: GenericDataLabelStyle;
};

export type ReferenceLineStyle = LineStyle & {
  show: boolean;
  label: DataLabelStyle;
};

export function getReferenceLineStyleFunc(
  _sf: number,
  _c: CustomFigureStyleOptions,
  _g: CustomFigureStyleOptions,
  _d: DefaultFigureStyle,
): ReferenceLineInfoFunc<ReferenceLineStyle> {
  const { c, cf, g, gf } = splitStyleLevels(
    _c.content?.referenceLines?.func,
    _g.content?.referenceLines?.func,
  );
  const d = _d.content.referenceLines.func;
  const dShow = m(c?.show, g?.show, d.show);
  const dStrokeColor = m(c?.strokeColor, g?.strokeColor, d.strokeColor);
  const dStrokeWidth = ms(_sf, c?.strokeWidth, g?.strokeWidth, d.strokeWidth);
  const dLineDash = m(c?.lineDash, g?.lineDash, d.lineDash);
  const dLabel = resolveDataLabelDefaults(
    _sf,
    _c,
    _g,
    _d,
    c?.label,
    g?.label,
    d.label,
  );
  return (info: ReferenceLineInfo): ReferenceLineStyle => {
    const oc = cf?.(info);
    const og = gf?.(info);
    const oStrokeWidth = oc?.strokeWidth ?? og?.strokeWidth;
    return {
      show: oc?.show ?? og?.show ?? dShow,
      strokeColor: oc?.strokeColor ?? og?.strokeColor ?? dStrokeColor,
      strokeWidth: oStrokeWidth !== undefined
        ? oStrokeWidth * _sf
        : dStrokeWidth,
      lineDash: oc?.lineDash ?? og?.lineDash ?? dLineDash,
      label: resolveDataLabelInstance(dLabel, oc?.label, og?.label, _sf),
    };
  };
}

export type GenericErrorBarStyleOptions = {
  show?: boolean;
  strokeColor?: ColorKeyOrString;
  strokeWidth?: number;
  capWidthFractionOfMark?: number;
};

export type GenericErrorBarStyle = {
  show: boolean;
  strokeColor: ColorKeyOrString;
  strokeWidth: number;
  capWidthFractionOfMark: number;
};

export type ErrorBarStyle = {
  show: boolean;
  strokeColor: ColorKeyOrString;
  strokeWidth: number;
  capWidthFractionOfMark: number;
};

export function getErrorBarStyleFunc(
  _sf: number,
  _c: CustomFigureStyleOptions,
  _g: CustomFigureStyleOptions,
  _d: DefaultFigureStyle,
): ChartValueInfoFunc<ErrorBarStyle> {
  const { c, cf, g, gf } = splitStyleLevels(
    _c.content?.errorBars?.func,
    _g.content?.errorBars?.func,
  );
  const d = _d.content.errorBars.func;
  const dShow = m(c?.show, g?.show, d.show);
  const dStrokeColor = m(c?.strokeColor, g?.strokeColor, d.strokeColor);
  const dStrokeWidth = ms(_sf, c?.strokeWidth, g?.strokeWidth, d.strokeWidth);
  const dCapWidthFractionOfMark = m(
    c?.capWidthFractionOfMark,
    g?.capWidthFractionOfMark,
    d.capWidthFractionOfMark,
  );
  return (info: ChartValueInfo): ErrorBarStyle => {
    const oc = cf?.(info);
    const og = gf?.(info);
    const oStrokeWidth = oc?.strokeWidth ?? og?.strokeWidth;
    return {
      show: oc?.show ?? og?.show ?? dShow,
      strokeColor: oc?.strokeColor ?? og?.strokeColor ?? dStrokeColor,
      strokeWidth: oStrokeWidth !== undefined
        ? oStrokeWidth * _sf
        : dStrokeWidth,
      capWidthFractionOfMark: oc?.capWidthFractionOfMark ??
        og?.capWidthFractionOfMark ??
        dCapWidthFractionOfMark,
    };
  };
}

export type GenericErrorBandStyleOptions = {
  show?: boolean;
  fillColor?: ColorKeyOrString | typeof SERIES_COLOR_SENTINEL;
  fillColorAdjustmentStrategy?: ColorAdjustmentStrategy;
};

export type GenericErrorBandStyle = {
  show: boolean;
  fillColor: ColorKeyOrString | typeof SERIES_COLOR_SENTINEL;
  fillColorAdjustmentStrategy: ColorAdjustmentStrategy;
};

export type ErrorBandStyle = {
  show: boolean;
  fillColor: ColorKeyOrString;
  fillColorAdjustmentStrategy: ColorAdjustmentStrategy;
};

export function getErrorBandStyleFunc(
  _sf: number,
  _c: CustomFigureStyleOptions,
  _g: CustomFigureStyleOptions,
  _d: DefaultFigureStyle,
): ChartSeriesInfoFunc<ErrorBandStyle> {
  const { c, cf, g, gf } = splitStyleLevels(
    _c.content?.errorBands?.func,
    _g.content?.errorBands?.func,
  );
  const d = _d.content.errorBands.func;
  const seriesColorFunc = resolveSeriesColorFunc(_c, _g, _d);
  const dShow = m(c?.show, g?.show, d.show);
  const dFillColor = m(c?.fillColor, g?.fillColor, d.fillColor);
  const dFillColorAdjustmentStrategy = m(
    c?.fillColorAdjustmentStrategy,
    g?.fillColorAdjustmentStrategy,
    d.fillColorAdjustmentStrategy,
  );
  return (info: ChartSeriesInfo): ErrorBandStyle => {
    const oc = cf?.(info);
    const og = gf?.(info);
    const fillColor = oc?.fillColor ?? og?.fillColor ?? dFillColor;
    return {
      show: oc?.show ?? og?.show ?? dShow,
      fillColor: fillColor === SERIES_COLOR_SENTINEL
        ? seriesColorFunc(info)
        : fillColor,
      fillColorAdjustmentStrategy: oc?.fillColorAdjustmentStrategy ??
        og?.fillColorAdjustmentStrategy ??
        dFillColorAdjustmentStrategy,
    };
  };
}

export type GenericMapAreaStyleOptions = {
  show?: boolean;
  fillColor?: ColorKeyOrString | typeof VALUES_COLOR_SENTINEL | "none";
  strokeColor?: ColorKeyOrString | "none";
  strokeWidth?: number;
  dataLabel?: GenericDataLabelStyleOptions;
  centroidOffset?: { dx: number; dy: number };
};

export type GenericMapAreaStyle = {
  show: boolean;
  fillColor: ColorKeyOrString | typeof VALUES_COLOR_SENTINEL | "none";
  strokeColor: ColorKeyOrString | "none";
  strokeWidth: number;
  dataLabel: GenericDataLabelStyle;
  centroidOffset: { dx: number; dy: number };
};

export type MapAreaStyle = {
  show: boolean;
  fillColor: ColorKeyOrString | "none";
  strokeColor: ColorKeyOrString | "none";
  strokeWidth: number;
  dataLabel: DataLabelStyle;
  centroidOffset: { dx: number; dy: number };
};

export function getMapAreaStyleFunc(
  _sf: number,
  _c: CustomFigureStyleOptions,
  _g: CustomFigureStyleOptions,
  _d: DefaultFigureStyle,
): MapAreaInfoFunc<MapAreaStyle> {
  const { c, cf, g, gf } = splitStyleLevels(
    _c.content?.mapAreas?.func,
    _g.content?.mapAreas?.func,
  );
  const d = _d.content.mapAreas.func;
  const valuesColorFunc = resolveValuesColorFunc(_c, _g, _d);
  const dShow = m(c?.show, g?.show, d.show);
  const dFillColor = m(c?.fillColor, g?.fillColor, d.fillColor);
  const dStrokeColor = m(c?.strokeColor, g?.strokeColor, d.strokeColor);
  const dStrokeWidth = ms(_sf, c?.strokeWidth, g?.strokeWidth, d.strokeWidth);
  const dCentroidOffset = m(
    c?.centroidOffset,
    g?.centroidOffset,
    d.centroidOffset,
  );
  const dDataLabel = resolveDataLabelDefaults(
    _sf,
    _c,
    _g,
    _d,
    c?.dataLabel,
    g?.dataLabel,
    d.dataLabel,
  );

  return (info: MapAreaInfo): MapAreaStyle => {
    const oc = cf?.(info);
    const og = gf?.(info);
    const fillColor = oc?.fillColor ?? og?.fillColor ?? dFillColor;
    const strokeColor = oc?.strokeColor ?? og?.strokeColor ?? dStrokeColor;
    const oStrokeWidth = oc?.strokeWidth ?? og?.strokeWidth;
    const resolvedFillColor = fillColor === VALUES_COLOR_SENTINEL
      ? valuesColorFunc(info.value, info.valueMin, info.valueMax, info) ??
        "none"
      : fillColor;
    return {
      show: oc?.show ?? og?.show ?? dShow,
      fillColor: resolvedFillColor,
      strokeColor: strokeColor,
      strokeWidth: oStrokeWidth !== undefined
        ? oStrokeWidth * _sf
        : dStrokeWidth,
      dataLabel: resolveDataLabelInstance(
        dDataLabel,
        oc?.dataLabel,
        og?.dataLabel,
        _sf,
      ),
      centroidOffset: oc?.centroidOffset ?? og?.centroidOffset ??
        dCentroidOffset,
    };
  };
}

export type GenericPieSliceStyleOptions = {
  show?: boolean;
  fillColor?: ColorKeyOrString | typeof SERIES_COLOR_SENTINEL | "none";
  strokeColor?: ColorKeyOrString | "none";
  strokeWidth?: number;
  dataLabel?: GenericDataLabelStyleOptions;
};

export type GenericPieSliceStyle = {
  show: boolean;
  fillColor: ColorKeyOrString | typeof SERIES_COLOR_SENTINEL | "none";
  strokeColor: ColorKeyOrString | "none";
  strokeWidth: number;
  dataLabel: GenericDataLabelStyle;
};

export type PieSliceStyle = {
  show: boolean;
  fillColor: ColorKeyOrString | "none";
  strokeColor: ColorKeyOrString | "none";
  strokeWidth: number;
  dataLabel: DataLabelStyle;
};

export function getPieSliceStyleFunc(
  _sf: number,
  _c: CustomFigureStyleOptions,
  _g: CustomFigureStyleOptions,
  _d: DefaultFigureStyle,
): PieSliceInfoFunc<PieSliceStyle> {
  const { c, cf, g, gf } = splitStyleLevels(
    _c.content?.slices?.func,
    _g.content?.slices?.func,
  );
  const d = _d.content.slices.func;
  const seriesColorFunc = resolveSeriesColorFunc(_c, _g, _d);
  const dShow = m(c?.show, g?.show, d.show);
  const dFillColor = m(c?.fillColor, g?.fillColor, d.fillColor);
  const dStrokeColor = m(c?.strokeColor, g?.strokeColor, d.strokeColor);
  const dStrokeWidth = ms(_sf, c?.strokeWidth, g?.strokeWidth, d.strokeWidth);
  const dDataLabel = resolveDataLabelDefaults(
    _sf,
    _c,
    _g,
    _d,
    c?.dataLabel,
    g?.dataLabel,
    d.dataLabel,
  );

  return (info: PieSliceInfo): PieSliceStyle => {
    const oc = cf?.(info);
    const og = gf?.(info);
    const fillColor = oc?.fillColor ?? og?.fillColor ?? dFillColor;
    const strokeColor = oc?.strokeColor ?? og?.strokeColor ?? dStrokeColor;
    const oStrokeWidth = oc?.strokeWidth ?? og?.strokeWidth;
    const resolvedFillColor = fillColor === SERIES_COLOR_SENTINEL
      ? seriesColorFunc(info)
      : fillColor;
    return {
      show: oc?.show ?? og?.show ?? dShow,
      fillColor: resolvedFillColor,
      strokeColor,
      strokeWidth: oStrokeWidth !== undefined
        ? oStrokeWidth * _sf
        : dStrokeWidth,
      dataLabel: resolveDataLabelInstance(
        dDataLabel,
        oc?.dataLabel,
        og?.dataLabel,
        _sf,
      ),
    };
  };
}
