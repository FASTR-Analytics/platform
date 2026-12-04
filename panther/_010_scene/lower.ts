// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  boundsOfPoints,
  Coordinates,
  getAdjustedText,
  getColor,
  getPrimitiveParts,
  insetRect,
  isShapePrimitive,
  reachPastAxes,
  RectCoordsDims,
  unionRects,
  withPaintedBounds,
  Z_INDEX,
} from "./deps.ts";
import type {
  AlignH,
  AlignV,
  Arrowhead,
  ColorKeyOrString,
  FigureOverflowCause,
  MeasuredText,
  MergedSceneStyle,
  Primitive,
  Pt,
  Rect,
  RenderContext,
  ShapePathPrimitive,
  ShapeRectPrimitive,
  ShapeTextPrimitive,
} from "./deps.ts";
import type {
  BoxElement,
  ConnectorElement,
  CustomElement,
  RegionElement,
  Scene,
  SceneElement,
  Side,
  TextElement,
} from "./types.ts";
import {
  arrowheadAt,
  closedRingSegments,
  insetRectilinearRing,
  openPathSegments,
  pointAlong,
  pullBack,
  roundedRectSegments,
  scalePt,
  scaleRect,
} from "./_internal/geometry.ts";
import {
  boxGeometry,
  boxTextStyles,
  measureBoxContent,
  rowHeight,
  rowWidth,
  TEXT_WIDTH_EPS,
} from "./_internal/box_layout.ts";

// A scene's shapes, the overflow causes its custom elements' draws return,
// each wrapped as an "element" cause under its element's key, and the keys
// lowering gave the primitives of each custom element whose draw returned one.
export type LoweredScene = {
  primitives: Primitive[];
  overflowCauses: Extract<FigureOverflowCause, { where: "element" }>[];
  customOverflowPrimitiveKeys: ReadonlySet<string>;
};

const NO_KEYS: ReadonlySet<string> = new Set();

// Maps every element into the body rect (x' = origin.x + x × sf, sizes ×
// sf, text re-measured at sf), `origin` being where the scene's origin lands,
// and emits shapes sub-keyed under the element, back to front, each carrying
// the element's z. Every shape is drawn whole.
export function lowerScene(
  rc: RenderContext,
  scene: Scene,
  sf: number,
  origin: Pt,
  style: MergedSceneStyle,
): LoweredScene {
  const ctx: LowerContext = { rc, sf, origin, style };
  const lowered = scene.elements.map((element) => lowerElement(ctx, element));
  return {
    primitives: lowered.flatMap((l) => l.primitives),
    overflowCauses: lowered.flatMap((l) => l.overflowCauses),
    customOverflowPrimitiveKeys: new Set(
      lowered.flatMap((l) => [...l.customOverflowPrimitiveKeys]),
    ),
  };
}

type LowerContext = {
  rc: RenderContext;
  sf: number;
  origin: Pt;
  style: MergedSceneStyle;
};

// An element's opacity lands on every primitive it lowers to, with the
// element's key as the group, so the renderer composites them as one layer; a
// custom draw's and a badge's own opacities multiply into it. At opacity 0 it
// lowers to nothing, so it is neither painted nor hit nor overflows, and its
// rect still holds its place in the frame.
function lowerElement(ctx: LowerContext, element: SceneElement): LoweredScene {
  const alpha = element.opacity;
  if (alpha === 0) {
    return {
      primitives: [],
      overflowCauses: [],
      customOverflowPrimitiveKeys: NO_KEYS,
    };
  }
  const out = lowerKind(ctx, element);
  if (alpha === undefined) {
    return out;
  }
  return {
    ...out,
    primitives: out.primitives.map((p) => ({
      ...p,
      group: element.key,
      opacity: alpha * (p.opacity ?? 1),
    })),
  };
}

function lowerKind(ctx: LowerContext, element: SceneElement): LoweredScene {
  const shapes = (primitives: Primitive[]): LoweredScene => ({
    primitives,
    overflowCauses: [],
    customOverflowPrimitiveKeys: NO_KEYS,
  });
  switch (element.kind) {
    case "box":
      return shapes(lowerBox(ctx, element));
    case "custom":
      return lowerCustom(ctx, element);
    case "connector":
      return shapes(lowerConnector(ctx, element));
    case "region":
      return shapes(lowerRegion(ctx, element));
    case "text":
      return shapes(lowerText(ctx, element));
  }
}

////////////////////////////////////////////////////////////////////////////////
//    Boxes
////////////////////////////////////////////////////////////////////////////////

function lowerBox(ctx: LowerContext, el: BoxElement): Primitive[] {
  const { rc, sf, style } = ctx;
  const z = el.z ?? Z_INDEX.SCENE_ELEMENT;
  const outer = scaleRect(el.rect, sf, ctx.origin);
  const border = el.style.strokeWidth * sf;
  const padding = el.style.padding.toScaled(sf);
  const out: Primitive[] = [
    chromePrimitive(el.key, `${el.key}/rect`, z, outer, {
      fillColor: el.style.fillColor,
      strokeColor: el.style.strokeColor,
      strokeWidth: border,
      rectRadius: el.style.rectRadius * sf,
      dashed: el.style.dashed === true,
    }),
  ];

  const innerW = outer.w() - padding.totalPx() - border;
  const innerH = outer.h() - padding.totalPy() - border;
  const content = measureBoxContent(
    rc,
    el.content,
    innerW,
    boxTextStyles(style, el),
    boxGeometry(style),
    el.style.badges,
  );

  const alignH = el.style.alignH ?? style.boxes.alignH;
  const innerX = outer.x() + border / 2 + padding.pl();
  const anchorX = alignH === "left"
    ? innerX
    : alignH === "right"
    ? innerX + innerW
    : innerX + innerW / 2;
  let y = outer.y() + border / 2 + padding.pt() +
    Math.max(0, (innerH - content.h) / 2);

  const pushText = (part: string, mText: MeasuredText) => {
    out.push(
      textPrimitive(el.key, `${el.key}/${part}`, z, mText, {
        position: new Coordinates([anchorX, y]),
        alignH,
        alignV: "top",
      }),
    );
    y += mText.dims.h();
  };
  pushText("title", content.title);
  if (content.sub !== undefined) {
    y += style.boxes.textGap;
    pushText("sub", content.sub);
  }
  content.lines.forEach((line, i) => {
    y += style.boxes.textGap;
    pushText(`line:${i}`, line);
  });

  let badgeIndex = 0;
  content.badgeRows.forEach((row, i) => {
    y += i === 0 ? style.boxes.textGap : style.badges.gap;
    const rowW = rowWidth(row, style.badges.gap);
    const rowH = rowHeight(row);
    let x = alignH === "left"
      ? anchorX
      : alignH === "right"
      ? anchorX - rowW
      : anchorX - rowW / 2;
    for (const badge of row) {
      const pill = new RectCoordsDims({
        x,
        y: y + (rowH - badge.h) / 2,
        w: badge.w,
        h: badge.h,
      });
      const prefix = `${el.key}/badge:${badgeIndex}`;
      const own = el.style.badges?.[badgeIndex];
      if (own?.opacity !== 0) {
        const alpha = own?.opacity === undefined
          ? {}
          : { opacity: own.opacity, group: prefix };
        out.push(
          {
            ...chromePrimitive(el.key, `${prefix}/rect`, z, pill, {
              fillColor: own?.fillColor ?? style.badges.fillColor,
              strokeColor: own?.strokeColor ?? style.badges.strokeColor,
              strokeWidth: style.badges.strokeWidth,
              rectRadius: pill.h() / 2,
              dashed: false,
            }),
            ...alpha,
          },
          {
            ...textPrimitive(el.key, `${prefix}/text`, z, badge.mText, {
              position: pill.centerCoords(),
              alignH: "center",
              alignV: "middle",
            }),
            ...alpha,
          },
        );
      }
      x += badge.w + style.badges.gap;
      badgeIndex++;
    }
    y += rowH;
  });
  return out;
}

////////////////////////////////////////////////////////////////////////////////
//    Connectors
////////////////////////////////////////////////////////////////////////////////

function lowerConnector(ctx: LowerContext, el: ConnectorElement): Primitive[] {
  const { rc, sf, style } = ctx;
  const z = el.z ?? Z_INDEX.SCENE_CONNECTOR;
  const width = el.style.strokeWidth * sf;
  const headSize = el.style.headSize * sf;
  const scaled = el.path.points.map((p) => scalePt(p, sf, ctx.origin));
  // The arrowhead V is round-joined, so its paint reaches half the stroke
  // past the vertex: pull the shaft end back by that so the painted tip sits
  // on the authored endpoint.
  const withEnd = el.heads === "end" || el.heads === "both";
  const withStart = el.heads === "start" || el.heads === "both";
  let pts = scaled;
  if (withEnd) {
    pts = pullBack(pts, width / 2, "end");
  }
  if (withStart) {
    pts = pullBack(pts, width / 2, "start");
  }
  const arrowheads: { start?: Arrowhead; end?: Arrowhead } = {};
  if (withEnd) {
    arrowheads.end = arrowheadAt(pts, headSize, "end");
  }
  if (withStart) {
    arrowheads.start = arrowheadAt(pts, headSize, "start");
  }
  const path: ShapePathPrimitive = withPaintedBounds({
    type: "shape-path",
    key: `${el.key}/path`,
    zIndex: z,
    meta: { element: el.key },
    pathSegments: openPathSegments({
      points: pts,
      corners: el.path.corners.map((r) => r * sf),
    }),
    pathStyle: {
      stroke: {
        color: getColor(el.style.strokeColor),
        width,
        lineDash: el.style.dashed === true ? "dashed" : "solid",
      },
    },
    arrowheads: withEnd || withStart ? arrowheads : undefined,
  });
  if (el.label === undefined) {
    return [path];
  }
  const { mText, at, halo } = connectorLabelPlacement(
    rc,
    style,
    scaled,
    el.label,
  );
  return [
    path,
    chromePrimitive(el.key, `${el.key}/label/rect`, z, halo, {
      fillColor: style.connectors.labelFillColor,
      strokeColor: "none",
      strokeWidth: 0,
      rectRadius: 0,
      dashed: false,
    }),
    textPrimitive(el.key, `${el.key}/label/text`, z, mText, {
      position: new Coordinates([at.x, at.y]),
      alignH: "center",
      alignV: "middle",
    }),
  ];
}

// A connector's label is centred at `t` along its path, on a halo of the
// connector label padding.
function connectorLabelPlacement(
  rc: RenderContext,
  style: MergedSceneStyle,
  points: Pt[],
  label: NonNullable<ConnectorElement["label"]>,
): { mText: MeasuredText; at: Pt; halo: RectCoordsDims } {
  const at = pointAlong(points, label.t);
  const mText = rc.mText(
    label.text,
    getAdjustedText(style.text.connectorLabel, label.style),
    Number.POSITIVE_INFINITY,
  );
  const pad = style.connectors.labelPadding;
  const halo = new RectCoordsDims({
    x: at.x - mText.dims.w() / 2 - pad.pl(),
    y: at.y - mText.dims.h() / 2 - pad.pt(),
    w: mText.dims.w() + pad.totalPx(),
    h: mText.dims.h() + pad.totalPy(),
  });
  return { mText, at, halo };
}

////////////////////////////////////////////////////////////////////////////////
//    Regions
////////////////////////////////////////////////////////////////////////////////

function lowerRegion(ctx: LowerContext, el: RegionElement): Primitive[] {
  const { rc, sf, style } = ctx;
  const z = el.z ?? Z_INDEX.SCENE_REGION;
  const outer = scaleRect(el.rect, sf, ctx.origin);
  const border = el.style.strokeWidth * sf;
  const chrome = {
    fillColor: el.style.fillColor,
    strokeColor: el.style.strokeColor,
    strokeWidth: border,
    rectRadius: el.style.rectRadius * sf,
    dashed: el.style.dashed === true,
  };
  const inset = style.regions.labelInset;
  const out: Primitive[] = [];
  const labelStyle = getAdjustedText(style.text.regionLabel, el.label?.style);
  const label = (
    mText: MeasuredText,
    position: Coordinates,
    alignH: AlignH,
    alignV: AlignV,
  ) => {
    out.push(
      textPrimitive(el.key, `${el.key}/label`, z, mText, {
        position,
        alignH,
        alignV,
      }),
    );
  };

  if (el.shape === "bracket") {
    const depth = bracketDepth(el, style, sf);
    const side = el.side ?? "right";
    const pts = bracketPoints(outer, side, depth, border / 2);
    out.push(withPaintedBounds({
      type: "shape-path",
      key: `${el.key}/bracket`,
      zIndex: z,
      meta: { element: el.key },
      pathSegments: openPathSegments({ points: pts, corners: [0, 0] }),
      pathStyle: {
        stroke: {
          color: getColor(el.style.strokeColor),
          width: border,
          lineDash: el.style.dashed === true ? "dashed" : "solid",
        },
      },
    }));
    if (el.label !== undefined) {
      const placed = bracketLabelPlacement(
        rc,
        style,
        outer,
        side,
        depth,
        el.label,
      );
      label(placed.mText, placed.position, placed.alignH, placed.alignV);
    }
    return out;
  }

  if (
    el.shape === "ring" && el.outline !== undefined && el.outline.length > 0
  ) {
    el.outline.forEach((ring, i) => {
      const pts = insetRectilinearRing(
        ring.points.map((p) => scalePt(p, sf, ctx.origin)),
        border / 2,
      );
      out.push(withPaintedBounds({
        type: "shape-path",
        key: `${el.key}/ring:${i}`,
        zIndex: z,
        meta: { element: el.key },
        pathSegments: closedRingSegments({
          points: pts,
          corners: ring.corners.map((r) => r * sf),
        }),
        pathStyle: pathStyleOf(chrome),
      }));
    });
  } else {
    out.push(
      chromePrimitive(el.key, `${el.key}/rect`, z, outer, chrome),
    );
  }

  if (el.label === undefined) {
    return out;
  }
  if (el.label.at !== undefined) {
    const at = scaleRect(el.label.at, sf, ctx.origin);
    const mText = rc.mText(
      el.label.text,
      labelStyle,
      at.w() - 2 * inset + TEXT_WIDTH_EPS,
    );
    label(
      mText,
      new Coordinates([at.x() + inset, at.centerY()]),
      "left",
      "middle",
    );
    return out;
  }
  if (el.shape === "band") {
    const side = el.side ?? "left";
    if (side === "left" || side === "right") {
      const mText = rc.mText(el.label.text, labelStyle, outer.h() - 2 * inset, {
        rotation: side === "left" ? "anticlockwise" : "clockwise",
      });
      const x = side === "left" ? outer.x() + inset : outer.rightX() - inset;
      label(
        mText,
        new Coordinates([x, outer.centerY()]),
        side === "left" ? "left" : "right",
        "middle",
      );
    } else {
      const mText = rc.mText(el.label.text, labelStyle, outer.w() - 2 * inset);
      const y = side === "top" ? outer.y() + inset : outer.bottomY() - inset;
      label(
        mText,
        new Coordinates([outer.centerX(), y]),
        "center",
        side === "top" ? "top" : "bottom",
      );
    }
    return out;
  }
  const mText = rc.mText(el.label.text, labelStyle, outer.w() - 2 * inset);
  label(
    mText,
    new Coordinates([outer.x() + inset, outer.y() + inset]),
    "left",
    "top",
  );
  return out;
}

function bracketDepth(
  el: RegionElement,
  style: MergedSceneStyle,
  sf: number,
): number {
  return el.style.depth === undefined
    ? style.regions.bracket.depth
    : el.style.depth * sf;
}

// The bracket's three sides, inset by half its stroke from the rect it spans
// with its depth, so that rect is what it paints, as a box's chrome is inset.
function bracketPoints(
  r: RectCoordsDims,
  side: Side,
  depth: number,
  inset: number,
): Pt[] {
  const x1 = r.x();
  const y1 = r.y();
  const x2 = r.rightX();
  const y2 = r.bottomY();
  switch (side) {
    case "right": {
      const x = x2 + depth - inset;
      return [{ x: x2, y: y1 + inset }, { x, y: y1 + inset }, {
        x,
        y: y2 - inset,
      }, { x: x2, y: y2 - inset }];
    }
    case "left": {
      const x = x1 - depth + inset;
      return [{ x: x1, y: y1 + inset }, { x, y: y1 + inset }, {
        x,
        y: y2 - inset,
      }, { x: x1, y: y2 - inset }];
    }
    case "bottom": {
      const y = y2 + depth - inset;
      return [{ x: x1 + inset, y: y2 }, { x: x1 + inset, y }, {
        x: x2 - inset,
        y,
      }, { x: x2 - inset, y: y2 }];
    }
    case "top": {
      const y = y1 - depth + inset;
      return [{ x: x1 + inset, y: y1 }, { x: x1 + inset, y }, {
        x: x2 - inset,
        y,
      }, { x: x2 - inset, y: y1 }];
    }
  }
}

// A bracket's label stands past its depth by the label inset, on its side,
// wrapped at the rect's extent along the bracket.
function bracketLabelPlacement(
  rc: RenderContext,
  style: MergedSceneStyle,
  r: RectCoordsDims,
  side: Side,
  depth: number,
  label: NonNullable<RegionElement["label"]>,
): {
  mText: MeasuredText;
  position: Coordinates;
  alignH: AlignH;
  alignV: AlignV;
} {
  const mText = rc.mText(
    label.text,
    getAdjustedText(style.text.regionLabel, label.style),
    side === "left" || side === "right" ? r.h() : r.w(),
  );
  const off = depth + style.regions.labelInset;
  switch (side) {
    case "right":
      return {
        mText,
        position: r.rightCenterCoords().getOffsetted({ right: off }),
        alignH: "left",
        alignV: "middle",
      };
    case "left":
      return {
        mText,
        position: r.leftCenterCoords().getOffsetted({ left: off }),
        alignH: "right",
        alignV: "middle",
      };
    case "bottom":
      return {
        mText,
        position: r.bottomCenterCoords().getOffsetted({ bottom: off }),
        alignH: "center",
        alignV: "top",
      };
    case "top":
      return {
        mText,
        position: r.topCenterCoords().getOffsetted({ top: off }),
        alignH: "center",
        alignV: "bottom",
      };
  }
}

const SCENE_ORIGIN: Pt = { x: 0, y: 0 };

// The rect an element paints at sf, from the scene's origin, in the merged
// scene style at sf: a box's, a custom element's, a text's and a panel's,
// band's or ring's rect; the points a connector runs through, with all
// lowering paints for it, its stroke, its joins, its heads and its label's
// halo; a bracket's rect with its depth on its side, with its label as
// lowering places it. A connector's and a bracket's label are measured at sf,
// so they are not sf times their extent at scale 1.
export function elementExtent(
  rc: RenderContext,
  style: MergedSceneStyle,
  element: SceneElement,
  sf: number,
): Rect {
  const scaled = (r: Rect) => scaleRect(r, sf, SCENE_ORIGIN).asObject();
  const painted = (own: Rect) =>
    rectHolding(
      own,
      lowerKind({ rc, sf, origin: SCENE_ORIGIN, style }, element).primitives
        .flatMap((p) =>
          getPrimitiveParts(p).map(({ extent }) => extent.asObject())
        ),
    );
  switch (element.kind) {
    case "box":
    case "custom":
    case "text":
      return scaled(element.rect);
    case "connector":
      return painted(
        boundsOfPoints(
          element.path.points.map((p) => scalePt(p, sf, SCENE_ORIGIN)),
          0,
        ).asObject(),
      );
    case "region":
      return element.shape === "bracket"
        ? painted(
          bracketSpan(
            scaled(element.rect),
            element.side ?? "right",
            bracketDepth(element, style, sf),
          ),
        )
        : scaled(element.rect);
  }
}

// The frame a scene paints in at sf, from its origin: its frame scaled,
// grown to hold what an element inside the frame paints past it at sf, since
// a label measured at sf is not sf times its extent at scale 1. An element
// past a declared frame is its author's and grows nothing. `style1` is the
// merged scene style at scale 1, the one the scene was made in, and `style`
// the one at sf.
export function sceneFrameAt(
  rc: RenderContext,
  scene: Scene,
  style1: MergedSceneStyle,
  style: MergedSceneStyle,
  sf: number,
): Rect {
  const frame = new RectCoordsDims(scene.frame);
  const held = scene.elements.filter((el) =>
    reachPastAxes(
      new RectCoordsDims(elementExtent(rc, style1, el, 1)),
      frame,
    ).length === 0
  );
  return rectHolding(
    scaleRect(scene.frame, sf, SCENE_ORIGIN).asObject(),
    held.map((el) => elementExtent(rc, style, el, sf)),
  );
}

// `r` grown to hold each rect that reaches past it by more than rounding, so
// one at its edge leaves its numbers as they are.
export function rectHolding(r: Rect, rects: Rect[]): Rect {
  const within = new RectCoordsDims(r);
  const past = rects.filter((e) =>
    reachPastAxes(new RectCoordsDims(e), within).length > 0
  );
  return past.length === 0 ? r : unionRects([r, ...past]);
}

// The rect a bracket spans: the rect it groups, grown by its depth on its
// side.
function bracketSpan(r: Rect, side: Side, depth: number): Rect {
  switch (side) {
    case "right":
      return { ...r, w: r.w + depth };
    case "left":
      return { ...r, x: r.x - depth, w: r.w + depth };
    case "bottom":
      return { ...r, h: r.h + depth };
    case "top":
      return { ...r, y: r.y - depth, h: r.h + depth };
  }
}

////////////////////////////////////////////////////////////////////////////////
//    Texts and custom elements
////////////////////////////////////////////////////////////////////////////////

function lowerText(ctx: LowerContext, el: TextElement): Primitive[] {
  const rect = scaleRect(el.rect, ctx.sf, ctx.origin);
  const mText = ctx.rc.mText(
    el.text,
    getAdjustedText(ctx.style.text.text, el.style),
    (el.rotation === undefined ? rect.w() : rect.h()) + TEXT_WIDTH_EPS,
    el.rotation === undefined ? undefined : { rotation: el.rotation },
  );
  return [
    textPrimitive(
      el.key,
      `${el.key}/text`,
      el.z ?? Z_INDEX.SCENE_ELEMENT,
      mText,
      { alignRcd: rect, alignH: el.alignH, alignV: el.alignV },
    ),
  ];
}

// The draw's primitives all take the element's z, in the draw's own z order,
// so the element paints as a unit: an embedded chart's grid (z 100) would
// otherwise sort under a region (z 470) and vanish. Its primitives are keyed
// under the element, and each cause it returns is wrapped under the element's
// key, keeping its own keys, which name parts against the rect the draw was
// given. Where the draw returns a cause, lowering returns the keys it gave the
// draw's primitives, so the scene names no part of them; a key prefix would
// also drop the parts of another element keyed under this one's key.
function lowerCustom(ctx: LowerContext, el: CustomElement): LoweredScene {
  const z = el.z ?? Z_INDEX.SCENE_ELEMENT;
  const rect = scaleRect(el.rect, ctx.sf, ctx.origin);
  const drawn = el.draw(ctx.rc, rect, ctx.sf);
  const primitives = drawn.primitives
    .slice()
    .sort((a, b) => (a.zIndex ?? 0) - (b.zIndex ?? 0))
    .map((p) => {
      const rekeyed = { ...p, key: `${el.key}/${p.key}`, zIndex: z };
      return isShapePrimitive(rekeyed)
        ? { ...rekeyed, meta: { element: el.key } }
        : rekeyed;
    });
  return {
    primitives,
    overflowCauses: drawn.overflowCauses.map((cause) => ({
      where: "element" as const,
      element: el.key,
      cause,
    })),
    customOverflowPrimitiveKeys: drawn.overflowCauses.length > 0
      ? new Set(primitives.map((p) => p.key))
      : NO_KEYS,
  };
}

////////////////////////////////////////////////////////////////////////////////
//    Shape constructors
////////////////////////////////////////////////////////////////////////////////

type Chrome = {
  fillColor: ColorKeyOrString;
  strokeColor: ColorKeyOrString;
  strokeWidth: number;
  rectRadius: number;
  dashed: boolean;
};

// A rect's chrome: the stroke straddles the drawn edge, so the drawn rect is
// inset by half the border and the element's rect stays its painted extent.
// A dashed rect is a path, since RectStyle has no dash.
function chromePrimitive(
  element: string,
  key: string,
  z: number,
  outer: RectCoordsDims,
  chrome: Chrome,
): ShapeRectPrimitive | ShapePathPrimitive {
  const drawn = insetRect(outer, chrome.strokeWidth / 2);
  if (chrome.dashed) {
    return withPaintedBounds({
      type: "shape-path",
      key,
      zIndex: z,
      meta: { element },
      pathSegments: roundedRectSegments(drawn, chrome.rectRadius),
      pathStyle: pathStyleOf(chrome),
    });
  }
  return withPaintedBounds({
    type: "shape-rect",
    key,
    zIndex: z,
    meta: { element },
    rcd: drawn,
    style: {
      fillColor: getColor(chrome.fillColor),
      strokeColor: getColor(chrome.strokeColor),
      strokeWidth: chrome.strokeWidth,
      rectRadius: chrome.rectRadius,
    },
  });
}

function pathStyleOf(chrome: Chrome): ShapePathPrimitive["pathStyle"] {
  const stroke = getColor(chrome.strokeColor);
  return {
    fill: { color: getColor(chrome.fillColor) },
    stroke: chrome.strokeWidth > 0 && stroke !== "none"
      ? {
        color: stroke,
        width: chrome.strokeWidth,
        lineDash: chrome.dashed ? "dashed" : "solid",
      }
      : undefined,
  };
}

function textPrimitive(
  element: string,
  key: string,
  z: number,
  mText: MeasuredText,
  placement:
    & ({ position: Coordinates } | { alignRcd: RectCoordsDims })
    & { alignH: AlignH; alignV: AlignV },
): ShapeTextPrimitive {
  return withPaintedBounds({
    type: "shape-text",
    key,
    zIndex: z,
    meta: { element },
    mText,
    ...placement,
  });
}
