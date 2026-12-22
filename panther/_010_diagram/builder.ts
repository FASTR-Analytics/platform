// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  boundsOfPoints,
  boxHeightAt,
  buildItem,
  elementExtent,
  elementIdentityKey,
  getAdjustedText,
  measureDiagramBox,
  measureDiagramConnector,
  measureDiagramRegion,
  measureDiagramText,
  Padding,
  RectCoordsDims,
  translateElement,
  unionRects,
  withPaintedBounds,
} from "./deps.ts";
import type {
  AlignH,
  AlignV,
  ColorKeyOrString,
  CustomDraw,
  DiagramBoxContent,
  DiagramBoxStyle,
  DiagramConnectorHeads,
  DiagramRegionPrimitive,
  DiagramSide,
  MeasuredText,
  MergedDiagramStyle,
  PaddingOptions,
  PrimitiveItem,
  Pt,
  Rect,
  RenderContext,
  Scene,
  SceneElement,
  ShapeImagePrimitive,
  TextAdjustmentOptions,
  TextInfoUnkeyed,
} from "./deps.ts";
import type { DiagramCustomNode, DiagramData } from "./types.ts";
import { diagramDataSource } from "./_internal/diagram.ts";
import { customDrawSubScene } from "./_internal/element_sub_scene.ts";
import { recordedFigure } from "./_internal/recorded_scene.ts";
import { resolveBoxStyle } from "./_internal/resolve.ts";
import {
  connectorPoints,
  edgePointOf,
  trimByConnectorGap,
} from "./_internal/geometry.ts";

type RectLike = Rect | RectCoordsDims;

// `item` is what the element stands for, which a tween pairs it by and a
// click reports; an element with none is drawn and is neither.
type ElementOptions = {
  item?: PrimitiveItem;
  z?: number;
  opacity?: number;
};

type Chrome = {
  fillColor?: ColorKeyOrString;
  strokeColor?: ColorKeyOrString;
  strokeWidth?: number;
  rectRadius?: number;
  dashed?: boolean;
};

export type DiagramTextOptions = ElementOptions & {
  style?: TextAdjustmentOptions;
  alignH?: AlignH;
  alignV?: AlignV;
};

export type DiagramRectOptions = ElementOptions & Chrome;

export type DiagramPanelOptions = DiagramRectOptions & {
  label?: string;
  labelStyle?: TextAdjustmentOptions;
};

export type DiagramBoxOptions = ElementOptions & Chrome & DiagramBoxContent & {
  x: number;
  y: number;
  w: number;
  h?: number;
  padding?: PaddingOptions;
  textColor?: ColorKeyOrString;
  titleStyle?: TextAdjustmentOptions;
  subStyle?: TextAdjustmentOptions;
  alignH?: AlignH;
  anchor?: "top-left" | "top-center" | "center" | "center-left";
};

export type DiagramBoxItem = Omit<DiagramBoxOptions, "x" | "y" | "w">;

export type DiagramPillOptions = ElementOptions & {
  fillColor?: ColorKeyOrString;
  strokeColor?: ColorKeyOrString;
  textColor?: ColorKeyOrString;
  style?: TextAdjustmentOptions;
  padding?: PaddingOptions;
  anchor?: "center" | "top-left" | "top-center";
  maxW?: number;
};

export type DiagramArrowOptions = ElementOptions & {
  strokeColor?: ColorKeyOrString;
  strokeWidth?: number;
  dashed?: boolean;
  heads?: DiagramConnectorHeads;
  headSize?: number;
  cornerRadius?: number;
  label?: { text: string; t?: number; style?: TextAdjustmentOptions };
};

export type DiagramConnectOptions = DiagramArrowOptions & {
  from?: DiagramSide;
  to?: DiagramSide;
  fromT?: number;
  toT?: number;
  route?: "straight" | "elbow";
  // The elbow corridor: x for a horizontal flow, y for a vertical one.
  mid?: number;
  gap?: { start?: number; end?: number };
};

export type DiagramBracketOptions = ElementOptions & {
  strokeColor?: ColorKeyOrString;
  strokeWidth?: number;
  dashed?: boolean;
  depth?: number;
  label?: string;
  labelStyle?: TextAdjustmentOptions;
};

export type DiagramCustomOptions = ElementOptions;

export type DiagramFigureOptions = ElementOptions;

export type DiagramDataOptions<TFigure> = {
  item?: PrimitiveItem;
  customNode?: DiagramCustomNode<TFigure>;
};

const DEFAULT_LABEL_T = 0.5;

// Builds a scene in the DU of a frame `w` wide at scale 1: the declared
// frame's width, else the content width it is given. Every call that makes an
// element takes an optional item, resolves the element's style from its
// options over the merged diagram style, measures the element, returns its
// rect, and records what it paints. Two elements of one part never stand for
// one item: a second throws. `scene()` closes the frame: a declared frame
// from the origin, at its height or else to the content's bottom; without
// one, the frame spans the content on every side, from the lesser of 0 and
// its left and top edges to the greater of `w` and its right edge, and its
// bottom. `TFigure` is what `figure` takes: the inputs of the figures a diagram
// embeds, which only the figure renderer can name.
export class DiagramBuilderOf<TFigure> {
  readonly w: number;
  private readonly _declared: { w: number; h?: number } | undefined;
  private readonly _rc: RenderContext;
  private readonly _s: MergedDiagramStyle;
  private readonly _elements: SceneElement[] = [];
  private readonly _figures = new Map<number, TFigure>();
  private readonly _identities = new Set<string>();
  private _extent: Rect | undefined;

  constructor(
    rc: RenderContext,
    style: MergedDiagramStyle,
    contentW: number,
    declared?: { w: number; h?: number },
  ) {
    this._rc = rc;
    this._s = style;
    this.w = declared?.w ?? contentW;
    this._declared = declared;
  }

  scene(): Scene {
    return { frame: this.frame(), elements: [...this._elements] };
  }

  // The inputs of each figure in the scene, by its place there, which the
  // diagram's measure measures into its sub-scene.
  recordedFigures(): ReadonlyMap<number, TFigure> {
    return new Map(this._figures);
  }

  //////////////////////////////////////////////////////////////////////////////
  //    Text
  //////////////////////////////////////////////////////////////////////////////

  measure(
    str: string,
    w: number,
    style?: TextAdjustmentOptions,
  ): MeasuredText {
    return this._rc.mText(str, getAdjustedText(this._s.text.text, style), w);
  }

  text(
    str: string,
    pos: { x: number; y: number; w: number; h?: number },
    o: DiagramTextOptions = {},
  ): RectCoordsDims {
    const h = pos.h ?? this.measure(str, pos.w, o.style).dims.h();
    const rect = new RectCoordsDims({ x: pos.x, y: pos.y, w: pos.w, h });
    this.add(measureDiagramText(this._rc, {
      ...elementInputs(o),
      alignRcd: rect,
      text: str,
      ti: getAdjustedText(this._s.text.text, o.style),
      alignH: o.alignH ?? "left",
      alignV: o.alignV ?? "top",
    }));
    return rect;
  }

  // Turned a quarter anticlockwise, read from bottom to top.
  verticalText(
    str: string,
    pos: Rect,
    o: DiagramTextOptions = {},
  ): RectCoordsDims {
    const rect = new RectCoordsDims(pos);
    this.add(measureDiagramText(this._rc, {
      ...elementInputs(o),
      alignRcd: rect,
      text: str,
      ti: getAdjustedText(this._s.text.text, o.style),
      alignH: o.alignH ?? "center",
      alignV: o.alignV ?? "bottom",
      rotation: "anticlockwise",
    }));
    return rect;
  }

  //////////////////////////////////////////////////////////////////////////////
  //    Regions
  //////////////////////////////////////////////////////////////////////////////

  // A plain rect in the `regions.rect` chrome: invisible until given a fill or
  // a stroke colour.
  rect(r: RectLike, o: DiagramRectOptions = {}): RectCoordsDims {
    const rect = new RectCoordsDims(r);
    this.add(measureDiagramRegion(this._rc, {
      ...elementInputs(o),
      rect,
      shape: "panel",
      style: this.regionStyle(this._s.regions.rect, o),
    }));
    return rect;
  }

  // A background region with a label in its top-left corner. Draw panels
  // before what sits on them.
  panel(r: RectLike, o: DiagramPanelOptions = {}): RectCoordsDims {
    const rect = new RectCoordsDims(r);
    this.add(measureDiagramRegion(this._rc, {
      ...elementInputs(o),
      rect,
      shape: "panel",
      label: this.regionLabel(o.label, o.labelStyle),
      style: this.regionStyle(this._s.regions.panel, o),
    }));
    return rect;
  }

  // A thin bracket standing off one side of a rect, grouping what is inside;
  // the rect it returns spans the bracket and its label.
  bracket(
    r: RectLike,
    side: DiagramSide,
    o: DiagramBracketOptions = {},
  ): RectCoordsDims {
    const bracket = this._s.regions.bracket;
    return this.add(measureDiagramRegion(this._rc, {
      ...elementInputs(o),
      rect: new RectCoordsDims(r),
      shape: "bracket",
      side,
      label: this.regionLabel(o.label, o.labelStyle),
      style: {
        fillColor: "transparent",
        strokeColor: o.strokeColor ?? bracket.strokeColor,
        strokeWidth: o.strokeWidth ?? bracket.strokeWidth,
        rectRadius: 0,
        dashed: o.dashed === true,
        depth: o.depth ?? bracket.depth,
        labelInset: this._s.regions.labelInset,
      },
    }));
  }

  //////////////////////////////////////////////////////////////////////////////
  //    Boxes
  //////////////////////////////////////////////////////////////////////////////

  boxHeight(o: DiagramBoxOptions): number {
    return o.h ?? boxHeightAt(this._rc, boxContent(o), this.boxStyle(o), o.w);
  }

  box(o: DiagramBoxOptions): RectCoordsDims {
    const content = boxContent(o);
    const style = this.boxStyle(o);
    const h = o.h ?? boxHeightAt(this._rc, content, style, o.w);
    const anchor = o.anchor ?? "top-left";
    const x = anchor === "top-center" || anchor === "center"
      ? o.x - o.w / 2
      : o.x;
    const y = anchor === "center" || anchor === "center-left"
      ? o.y - h / 2
      : o.y;
    const rect = new RectCoordsDims({ x, y, w: o.w, h });
    this.add(measureDiagramBox(this._rc, {
      ...elementInputs(o),
      bounds: rect,
      content,
      style,
    }));
    return rect;
  }

  // Boxes down a column at one x, sharing a width.
  stack(
    items: DiagramBoxItem[],
    pos: { x: number; y: number; w: number; gap?: number },
  ): RectCoordsDims[] {
    const gap = pos.gap ?? this._s.boxes.gap;
    const out: RectCoordsDims[] = [];
    let y = pos.y;
    for (const item of items) {
      const r = this.box({ ...item, x: pos.x, y, w: pos.w });
      out.push(r);
      y = r.bottomY() + gap;
    }
    return out;
  }

  // Boxes across a row at one y, sharing a width and a height.
  row(
    items: DiagramBoxItem[],
    pos: { x: number; y: number; w: number; gap?: number; h?: number },
  ): RectCoordsDims[] {
    const gap = pos.gap ?? this._s.boxes.gap;
    const w = (pos.w - gap * (items.length - 1)) / items.length;
    const h = pos.h ??
      Math.max(
        ...items.map((item) => this.boxHeight({ ...item, x: 0, y: 0, w })),
      );
    return items.map((item, i) =>
      this.box({ ...item, h, x: pos.x + i * (w + gap), y: pos.y, w })
    );
  }

  // A small rounded label: a box in the badge chrome and text style, sized
  // to its text.
  pill(str: string, at: Pt, o: DiagramPillOptions = {}): RectCoordsDims {
    const s = this._s;
    const padding = new Padding(o.padding ?? s.badges.padding);
    const title = getAdjustedText(
      s.text.badge,
      withColor(o.style, o.textColor),
    );
    const mText = this._rc.mText(
      str,
      title,
      o.maxW ?? Number.POSITIVE_INFINITY,
    );
    const strokeWidth = s.badges.strokeWidth;
    const w = mText.dims.w() + padding.totalPx() + strokeWidth;
    const h = mText.dims.h() + padding.totalPy() + strokeWidth;
    const anchor = o.anchor ?? "center";
    const x = anchor === "top-left" ? at.x : at.x - w / 2;
    const y = anchor === "center" ? at.y - h / 2 : at.y;
    const rect = new RectCoordsDims({ x, y, w, h });
    const style = resolveBoxStyle(s, {
      fillColor: o.fillColor ?? s.badges.fillColor,
      strokeColor: o.strokeColor ?? s.badges.strokeColor,
      strokeWidth,
      rectRadius: h / 2,
      padding,
    });
    this.add(measureDiagramBox(this._rc, {
      ...elementInputs(o),
      bounds: rect,
      content: { title: str },
      style: { ...style, text: { ...style.text, title } },
    }));
    return rect;
  }

  //////////////////////////////////////////////////////////////////////////////
  //    Connectors
  //////////////////////////////////////////////////////////////////////////////

  arrow(pts: Pt[], o: DiagramArrowOptions = {}): RectCoordsDims {
    if (pts.length < 2) {
      throw new Error("An arrow needs two points");
    }
    const c = this._s.connectors;
    const heads = o.heads ?? "end";
    const headSize = o.headSize ?? c.headSize;
    const strokeWidth = o.strokeWidth ?? c.strokeWidth;
    const points = pts.map((p) => ({ x: p.x, y: p.y }));
    const corners = points.slice(1, -1).map(() =>
      o.cornerRadius ?? c.cornerRadius
    );
    const pad = strokeWidth / 2 + (heads === "none" ? 0 : headSize / 2);
    const bounds = boundsOfPoints(points, pad);
    this.add(measureDiagramConnector(this._rc, {
      ...elementInputs(o),
      path: { points, corners },
      heads,
      style: {
        strokeColor: o.strokeColor ?? c.strokeColor,
        strokeWidth,
        dashed: o.dashed ?? c.lineDash === "dashed",
        headSize,
      },
      label: o.label === undefined ? undefined : {
        text: o.label.text,
        t: o.label.t ?? DEFAULT_LABEL_T,
        ti: getAdjustedText(this._s.text.connectorLabel, o.label.style),
        padding: c.labelPadding,
        fillColor: c.labelFillColor,
      },
    }));
    return bounds;
  }

  // An arrow between two rects, from one side to another, its path running
  // between the two edge points and trimmed at each end by the connector gap;
  // `route: "elbow"` goes orthogonally through `mid`.
  connect(
    a: RectLike,
    b: RectLike,
    o: DiagramConnectOptions = {},
  ): RectCoordsDims {
    const from = o.from ?? "right";
    const gap = this._s.connectors.gap;
    const pts = connectorPoints(
      toRect(a),
      { side: from, t: o.fromT },
      toRect(b),
      { side: o.to ?? "left", t: o.toT },
      (o.route ?? "straight") === "straight"
        ? undefined
        : (start, end) => elbowTurns(start, end, from, o.mid),
    );
    return this.arrow(
      trimByConnectorGap(pts, {
        start: o.gap?.start ?? gap.start,
        end: o.gap?.end ?? gap.end,
      }),
      o,
    );
  }

  edgePoint(r: RectLike, side: DiagramSide, t = 0.5): Pt {
    return edgePointOf(toRect(r), side, t);
  }

  //////////////////////////////////////////////////////////////////////////////
  //    Layout helpers
  //////////////////////////////////////////////////////////////////////////////

  columns(
    x0: number,
    totalW: number,
    n: number,
    gap: number,
  ): { x: number; w: number }[] {
    const w = (totalW - gap * (n - 1)) / n;
    return Array.from({ length: n }, (_, i) => ({ x: x0 + i * (w + gap), w }));
  }

  union(rects: RectLike[]): RectCoordsDims {
    return new RectCoordsDims(unionRects(rects.map(toRect)));
  }

  //////////////////////////////////////////////////////////////////////////////
  //    Custom draws and figures
  //////////////////////////////////////////////////////////////////////////////

  // What the draw returns, one element at the rect: the draw is given a rect of
  // that size whose corner is the origin.
  custom(
    r: RectLike,
    draw: CustomDraw,
    o: DiagramCustomOptions = {},
  ): RectCoordsDims {
    const rect = new RectCoordsDims(r);
    this.add(customDrawSubScene(this._rc, rect, draw, elementInputs(o)));
    return rect;
  }

  // Any figure, measured into the rect once the diagram's scale is known, at the
  // scale it is drawn at, so it shrinks with the diagram around it and its floor
  // holds there.
  figure(
    r: RectLike,
    inputs: TFigure,
    o: DiagramFigureOptions = {},
  ): RectCoordsDims {
    const rect = new RectCoordsDims(r);
    this.add(recordedFigure(rect, elementInputs(o)), inputs);
    return rect;
  }

  // An image at its own proportions, scaled to fit the rect and centred.
  image(
    r: RectLike,
    image: HTMLImageElement | HTMLCanvasElement,
    o: DiagramCustomOptions = {},
  ): RectCoordsDims {
    const draw: CustomDraw = (_rc, rect) => {
      const scale = Math.min(rect.w() / image.width, rect.h() / image.height);
      const w = image.width * scale;
      const h = image.height * scale;
      const fitted = new RectCoordsDims({
        x: rect.x() + (rect.w() - w) / 2,
        y: rect.y() + (rect.h() - h) / 2,
        w,
        h,
      });
      const shape: ShapeImagePrimitive = withPaintedBounds({
        type: "shape-image",
        key: "image",
        meta: { element: "image" },
        image,
        rcd: fitted,
      });
      return [shape];
    };
    return this.custom(r, draw, o);
  }

  //////////////////////////////////////////////////////////////////////////////
  //    Diagrams
  //////////////////////////////////////////////////////////////////////////////

  // A diagram's data laid out at the rect's width (a placed layout, and an
  // aligned one left to right, at its natural extent), each of its elements
  // standing for its own item joined with the call's (`{ ...item, "--node":
  // id }`), so the elements of two calls stay apart and tweenable, and its
  // node rects returned by id so hand-drawn extras can anchor to them.
  diagram(
    data: DiagramData,
    at: { x: number; y: number; w: number },
    o: DiagramDataOptions<TFigure> = {},
  ): Record<string, RectCoordsDims> {
    const fit = diagramDataSource(data, o.customNode)(this._rc, this._s)(at.w);
    const frame = fit.scene.frame;
    this.include({ ...frame, x: frame.x + at.x, y: frame.y + at.y });
    fit.scene.elements.forEach((el, n) => {
      this.add(
        underItem(translateElement(el, at.x, at.y), o.item),
        fit.figures.get(n),
      );
    });
    const rects: Record<string, RectCoordsDims> = {};
    for (const [id, r] of Object.entries(fit.geometry.nodes)) {
      rects[id] = new RectCoordsDims({ ...r, x: r.x + at.x, y: r.y + at.y });
    }
    return rects;
  }

  //////////////////////////////////////////////////////////////////////////////
  //    Internals
  //////////////////////////////////////////////////////////////////////////////

  private add(element: SceneElement, figure?: TFigure): RectCoordsDims {
    const identity = elementIdentityKey(element);
    if (identity !== undefined) {
      if (this._identities.has(identity)) {
        throw new Error(
          `Scene element item ${
            JSON.stringify(element.item)
          } is already used by an element of the same part`,
        );
      }
      this._identities.add(identity);
    }
    if (figure !== undefined) {
      this._figures.set(this._elements.length, figure);
    }
    this._elements.push(element);
    const extent = elementExtent(element);
    this.include(extent);
    return new RectCoordsDims(extent);
  }

  private include(extent: Rect): void {
    this._extent = this._extent === undefined
      ? extent
      : unionRects([this._extent, extent]);
  }

  private frame(): Rect {
    const e = this._extent;
    const bottom = e === undefined ? 0 : e.y + e.h;
    if (this._declared !== undefined) {
      return {
        x: 0,
        y: 0,
        w: this.w,
        h: this._declared.h ?? Math.max(0, bottom),
      };
    }
    if (e === undefined) {
      return { x: 0, y: 0, w: this.w, h: 0 };
    }
    const x = Math.min(0, e.x);
    const y = Math.min(0, e.y);
    return { x, y, w: Math.max(this.w, e.x + e.w) - x, h: bottom - y };
  }

  private boxStyle(o: DiagramBoxOptions): DiagramBoxStyle {
    return resolveBoxStyle(this._s, {
      fillColor: o.fillColor,
      strokeColor: o.strokeColor,
      strokeWidth: o.strokeWidth,
      rectRadius: o.rectRadius,
      dashed: o.dashed,
      padding: o.padding === undefined ? undefined : new Padding(o.padding),
      alignH: o.alignH,
      title: withColor(o.titleStyle, o.textColor),
      sub: withColor(o.subStyle, o.textColor),
    });
  }

  private regionStyle(
    chrome: Pick<
      DiagramRegionPrimitive["style"],
      "fillColor" | "strokeColor" | "strokeWidth" | "rectRadius"
    >,
    o: Chrome,
  ): DiagramRegionPrimitive["style"] {
    return {
      fillColor: o.fillColor ?? chrome.fillColor,
      strokeColor: o.strokeColor ?? chrome.strokeColor,
      strokeWidth: o.strokeWidth ?? chrome.strokeWidth,
      rectRadius: o.rectRadius ?? chrome.rectRadius,
      dashed: o.dashed === true,
      labelInset: this._s.regions.labelInset,
    };
  }

  private regionLabel(
    text: string | undefined,
    style: TextAdjustmentOptions | undefined,
  ): { text: string; ti: TextInfoUnkeyed } | undefined {
    return text === undefined
      ? undefined
      : { text, ti: getAdjustedText(this._s.text.regionLabel, style) };
  }
}

function elementInputs(
  o: ElementOptions,
): { item?: PrimitiveItem; zIndex?: number; opacity?: number } {
  return { item: o.item, zIndex: o.z, opacity: o.opacity };
}

// A laid-out element under the call's item: its own item joined with it, as
// buildItem joins coordinates.
function underItem(
  el: SceneElement,
  item: PrimitiveItem | undefined,
): SceneElement {
  if (item === undefined || el.item === undefined) {
    return el;
  }
  const joined = buildItem([
    ...Object.entries(item),
    ...Object.entries(el.item),
  ]);
  return joined === undefined ? el : { ...el, item: joined };
}

function toRect(r: RectLike): Rect {
  return r instanceof RectCoordsDims ? r.asObject() : { ...r };
}

function boxContent(o: DiagramBoxOptions): DiagramBoxContent {
  return { title: o.title, sub: o.sub, lines: o.lines, badges: o.badges };
}

function elbowTurns(
  start: Pt,
  end: Pt,
  from: DiagramSide,
  mid: number | undefined,
): Pt[] {
  if (from === "left" || from === "right") {
    const mx = mid ?? (start.x + end.x) / 2;
    return [{ x: mx, y: start.y }, { x: mx, y: end.y }];
  }
  const my = mid ?? (start.y + end.y) / 2;
  return [{ x: start.x, y: my }, { x: end.x, y: my }];
}

function withColor(
  style: TextAdjustmentOptions | undefined,
  color: ColorKeyOrString | undefined,
): TextAdjustmentOptions | undefined {
  if (color === undefined) {
    return style;
  }
  return { ...style, color: style?.color ?? color };
}
