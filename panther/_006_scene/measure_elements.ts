// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  boundsOfPoints,
  buildItem,
  Coordinates,
  insetRect,
  paintedBounds,
  pullBack,
  RectCoordsDims,
  unionExtents,
  Z_INDEX,
} from "./deps.ts";
import type {
  AlignH,
  AlignV,
  Arrowhead,
  DiagramBoxContent,
  DiagramBoxPrimitive,
  DiagramBoxStyle,
  DiagramConnectorPrimitive,
  DiagramRegionPrimitive,
  DiagramSide,
  DiagramTextPrimitive,
  MeasuredText,
  PrimitiveItem,
  PrimitivePart,
  Pt,
  RenderContext,
} from "./deps.ts";
import {
  arrowheadAt,
  closedRingSegments,
  insetRectilinearRing,
  openPathSegments,
  pointAlong,
  roundedRectSegments,
} from "./_internal/geometry.ts";
import {
  measureBoxContent,
  rowHeight,
  rowWidth,
  TEXT_WIDTH_EPS,
} from "./_internal/box_layout.ts";

// A measure takes the primitive's measured-from fields with its item, its z
// and its opacity, and returns the primitive, keyed "" as every primitive of a
// scene is until lowering keys it.
type ElementInputs = {
  item?: PrimitiveItem;
  zIndex?: number;
  opacity?: number;
};
export type DiagramBoxInputs =
  & ElementInputs
  & { bounds: RectCoordsDims }
  & Pick<DiagramBoxPrimitive, "content" | "style">;
export type DiagramConnectorInputs =
  & ElementInputs
  & Pick<DiagramConnectorPrimitive, "path" | "heads" | "style">
  & {
    label?: Pick<
      NonNullable<DiagramConnectorPrimitive["label"]>,
      "text" | "t" | "ti" | "padding" | "fillColor"
    >;
  };
export type DiagramRegionInputs =
  & ElementInputs
  & Pick<
    DiagramRegionPrimitive,
    "shape" | "rect" | "side" | "outline" | "style"
  >
  & {
    label?: Pick<
      NonNullable<DiagramRegionPrimitive["label"]>,
      "text" | "ti" | "at"
    >;
  };
export type DiagramTextInputs =
  & ElementInputs
  & Pick<
    DiagramTextPrimitive,
    "text" | "ti" | "rotation" | "alignRcd" | "alignH" | "alignV"
  >;

// An element stands for its item, as the part its type is, and reports it at
// its hit rect; an element with no item, or an item with no dimension, as
// buildItem rules, has no identity.
function identity<P extends PrimitivePart>(
  item: PrimitiveItem | undefined,
  part: P,
  hitBounds: RectCoordsDims,
): { item: PrimitiveItem; part: P; hitBounds: RectCoordsDims } | {
  item?: never;
  part?: never;
  hitBounds?: never;
} {
  const resolved = item === undefined
    ? undefined
    : buildItem(Object.entries(item));
  return resolved === undefined ? {} : { item: resolved, part, hitBounds };
}

////////////////////////////////////////////////////////////////////////////////
//    Boxes
////////////////////////////////////////////////////////////////////////////////

// The content stacks inside the padding and the border, centred on the inner
// box's height and aligned by the style's alignH; badge pills follow in rows
// that wrap at the inner width. A box's bounds and hit rect are its rect.
export function measureDiagramBox(
  rc: RenderContext,
  box: DiagramBoxInputs,
): DiagramBoxPrimitive {
  const { bounds: outer, content, style } = box;
  const border = style.strokeWidth;
  const padding = style.padding;
  const rcd = insetRect(outer, border / 2);
  const innerW = outer.w() - padding.totalPx() - border;
  const innerH = outer.h() - padding.totalPy() - border;
  const measured = measureBoxContent(rc, content, innerW, style);

  const alignH = style.alignH;
  const innerX = outer.x() + border / 2 + padding.pl();
  const anchorX = alignH === "left"
    ? innerX
    : alignH === "right"
    ? innerX + innerW
    : innerX + innerW / 2;
  let y = outer.y() + border / 2 + padding.pt() +
    Math.max(0, (innerH - measured.h) / 2);

  const texts: DiagramBoxPrimitive["texts"] = [];
  const pushText = (mText: MeasuredText) => {
    texts.push({ mText, position: new Coordinates([anchorX, y]) });
    y += mText.dims.h();
  };
  pushText(measured.title);
  if (measured.sub !== undefined) {
    y += style.textGap;
    pushText(measured.sub);
  }
  for (const line of measured.lines) {
    y += style.textGap;
    pushText(line);
  }

  const badges: DiagramBoxPrimitive["badges"] = [];
  measured.badgeRows.forEach((row, i) => {
    y += i === 0 ? style.textGap : style.badge.gap;
    const rowW = rowWidth(row, style.badge.gap);
    const rowH = rowHeight(row);
    let x = alignH === "left"
      ? anchorX
      : alignH === "right"
      ? anchorX - rowW
      : anchorX - rowW / 2;
    for (const badge of row) {
      const own = style.badges?.[badges.length];
      badges.push({
        rcd: new RectCoordsDims({
          x,
          y: y + (rowH - badge.h) / 2,
          w: badge.w,
          h: badge.h,
        }),
        mText: badge.mText,
        fillColor: own?.fillColor ?? style.badge.fillColor,
        strokeColor: own?.strokeColor ?? style.badge.strokeColor,
        opacity: own?.opacity,
      });
      x += badge.w + style.badge.gap;
    }
    y += rowH;
  });

  return {
    type: "diagram-box",
    key: "",
    bounds: outer,
    zIndex: box.zIndex ?? Z_INDEX.DIAGRAM_ELEMENT,
    opacity: box.opacity,
    ...identity(box.item, "body", outer),
    content,
    style,
    rcd,
    path: style.dashed ? roundedRectSegments(rcd, style.rectRadius) : undefined,
    texts,
    badges,
    contentH: measured.h,
  };
}

// The height a box takes at width `w`: its content's, with its padding and its
// stroke.
export function boxHeightAt(
  rc: RenderContext,
  content: DiagramBoxContent,
  style: DiagramBoxStyle,
  w: number,
): number {
  const box = measureDiagramBox(rc, {
    bounds: new RectCoordsDims({ x: 0, y: 0, w, h: 0 }),
    content,
    style,
  });
  return box.contentH + style.padding.totalPy() + style.strokeWidth;
}

////////////////////////////////////////////////////////////////////////////////
//    Connectors
////////////////////////////////////////////////////////////////////////////////

// The arrowhead V is round-joined, so its paint reaches half the stroke past
// the vertex: the shaft end is pulled back by that so the painted tip sits on
// the authored endpoint. Its bounds and hit rect hold its points with what it
// paints: its stroke, its heads and its label's halo.
export function measureDiagramConnector(
  rc: RenderContext,
  connector: DiagramConnectorInputs,
): DiagramConnectorPrimitive {
  const { path, heads, style, label } = connector;
  const withEnd = heads === "end" || heads === "both";
  const withStart = heads === "start" || heads === "both";
  let pts = path.points;
  if (withEnd) {
    pts = pullBack(pts, style.strokeWidth / 2, "end");
  }
  if (withStart) {
    pts = pullBack(pts, style.strokeWidth / 2, "start");
  }
  const arrowheads: { start?: Arrowhead; end?: Arrowhead } = {};
  if (withEnd) {
    arrowheads.end = arrowheadAt(pts, style.headSize, "end");
  }
  if (withStart) {
    arrowheads.start = arrowheadAt(pts, style.headSize, "start");
  }
  const measured = {
    type: "diagram-connector" as const,
    key: "",
    zIndex: connector.zIndex ?? Z_INDEX.DIAGRAM_CONNECTOR,
    opacity: connector.opacity,
    path,
    heads,
    style,
    label: label === undefined
      ? undefined
      : connectorLabel(rc, path.points, label),
    pathSegments: openPathSegments({ points: pts, corners: path.corners }),
    arrowheads: withEnd || withStart ? arrowheads : undefined,
  };
  const bounds = unionExtents([
    boundsOfPoints(path.points, 0),
    paintedBounds(measured),
  ])!;
  return {
    ...measured,
    bounds,
    ...identity(connector.item, "link", bounds),
  };
}

// Centred at `t` along the path, on a halo of its padding.
function connectorLabel(
  rc: RenderContext,
  points: Pt[],
  label: NonNullable<DiagramConnectorInputs["label"]>,
): NonNullable<DiagramConnectorPrimitive["label"]> {
  const at = pointAlong(points, label.t);
  const mText = rc.mText(label.text, label.ti, Number.POSITIVE_INFINITY);
  const pad = label.padding;
  return {
    text: label.text,
    t: label.t,
    ti: label.ti,
    padding: pad,
    fillColor: label.fillColor,
    mText,
    position: new Coordinates([at.x, at.y]),
    rcd: new RectCoordsDims({
      x: at.x - mText.dims.w() / 2 - pad.pl(),
      y: at.y - mText.dims.h() / 2 - pad.pt(),
      w: mText.dims.w() + pad.totalPx(),
      h: mText.dims.h() + pad.totalPy(),
    }),
  };
}

////////////////////////////////////////////////////////////////////////////////
//    Regions
////////////////////////////////////////////////////////////////////////////////

// A panel's, a band's and a ring's stroke is inset by half its width, as a
// box's is, and a bracket's lies within the rect it spans with its depth. Its
// bounds and hit rect are what it paints, its label included.
export function measureDiagramRegion(
  rc: RenderContext,
  region: DiagramRegionInputs,
): DiagramRegionPrimitive {
  const { rect: outer, shape, side, outline, style, label } = region;
  const inset = style.strokeWidth / 2;
  const measuredFrom = {
    type: "diagram-region" as const,
    key: "",
    zIndex: region.zIndex ?? Z_INDEX.DIAGRAM_REGION,
    opacity: region.opacity,
    shape,
    rect: outer,
    side,
    outline,
    style,
    label: label === undefined ? undefined : {
      text: label.text,
      ti: label.ti,
      at: label.at,
      ...regionLabel(rc, region, label),
    },
  };
  const measured = { ...measuredFrom, ...regionBody(region, inset) };
  const bounds = paintedBounds(measured);
  return {
    ...measured,
    bounds,
    ...identity(region.item, "body", bounds),
  };
}

function regionBody(
  region: DiagramRegionInputs,
  inset: number,
): Pick<DiagramRegionPrimitive, "rcd" | "paths"> {
  const { rect: outer, shape, side, outline, style } = region;
  if (shape === "bracket") {
    const pts = bracketPoints(outer, side ?? "right", style.depth ?? 0, inset);
    return { paths: [openPathSegments({ points: pts, corners: [0, 0] })] };
  }
  if (outline !== undefined && drawsOutline(region)) {
    return {
      paths: outline.map((ring) =>
        closedRingSegments({
          points: insetRectilinearRing(ring.points, inset),
          corners: ring.corners,
        })
      ),
    };
  }
  const rcd = insetRect(outer, inset);
  return style.dashed
    ? { paths: [roundedRectSegments(rcd, style.rectRadius)] }
    : { rcd };
}

// A ring with no outline falls back to its rect.
export function drawsOutline(
  region: Pick<DiagramRegionPrimitive, "shape" | "outline">,
): boolean {
  return region.shape === "ring" && region.outline !== undefined &&
    region.outline.length > 0;
}

type PlacedLabel = {
  mText: MeasuredText;
  position: Coordinates;
  alignH: AlignH;
  alignV: AlignV;
};

// A bracket's label stands past its depth by the label inset, on its side,
// wrapped at the extent along the bracket of the rect, or of the room it is
// `at`, which a layout reserved there, and centred on it. Otherwise a label
// `at` a rect sits in it, at the inset from its left, centred on its height; a
// band's sits on its side, turned on the left or the right; a panel's or a
// ring's sits inside the top-left corner at the inset.
function regionLabel(
  rc: RenderContext,
  region: DiagramRegionInputs,
  label: NonNullable<DiagramRegionInputs["label"]>,
): PlacedLabel {
  const outer = region.rect;
  const inset = region.style.labelInset;
  if (region.shape === "bracket") {
    return bracketLabel(
      rc,
      outer,
      region.side ?? "right",
      (region.style.depth ?? 0) + inset,
      label,
    );
  }
  if (label.at !== undefined) {
    const at = label.at;
    return {
      mText: rc.mText(
        label.text,
        label.ti,
        at.w() - 2 * inset + TEXT_WIDTH_EPS,
      ),
      position: new Coordinates([at.x() + inset, at.centerY()]),
      alignH: "left",
      alignV: "middle",
    };
  }
  if (region.shape === "band") {
    const side = region.side ?? "left";
    if (side === "left" || side === "right") {
      return {
        mText: rc.mText(label.text, label.ti, outer.h() - 2 * inset, {
          rotation: side === "left" ? "anticlockwise" : "clockwise",
        }),
        position: new Coordinates([
          side === "left" ? outer.x() + inset : outer.rightX() - inset,
          outer.centerY(),
        ]),
        alignH: side,
        alignV: "middle",
      };
    }
    return {
      mText: rc.mText(label.text, label.ti, outer.w() - 2 * inset),
      position: new Coordinates([
        outer.centerX(),
        side === "top" ? outer.y() + inset : outer.bottomY() - inset,
      ]),
      alignH: "center",
      alignV: side,
    };
  }
  return {
    mText: rc.mText(label.text, label.ti, outer.w() - 2 * inset),
    position: new Coordinates([outer.x() + inset, outer.y() + inset]),
    alignH: "left",
    alignV: "top",
  };
}

function bracketLabel(
  rc: RenderContext,
  r: RectCoordsDims,
  side: DiagramSide,
  off: number,
  label: NonNullable<DiagramRegionInputs["label"]>,
): PlacedLabel {
  const room = label.at ?? r;
  const mText = rc.mText(
    label.text,
    label.ti,
    side === "left" || side === "right" ? room.h() : room.w(),
  );
  switch (side) {
    case "right":
      return {
        mText,
        position: new Coordinates([r.rightX() + off, room.centerY()]),
        alignH: "left",
        alignV: "middle",
      };
    case "left":
      return {
        mText,
        position: new Coordinates([r.x() - off, room.centerY()]),
        alignH: "right",
        alignV: "middle",
      };
    case "bottom":
      return {
        mText,
        position: new Coordinates([room.centerX(), r.bottomY() + off]),
        alignH: "center",
        alignV: "top",
      };
    case "top":
      return {
        mText,
        position: new Coordinates([room.centerX(), r.y() - off]),
        alignH: "center",
        alignV: "bottom",
      };
  }
}

// The bracket's three sides, inset by half its stroke from the rect it spans
// with its depth, so that rect is what it paints, as a box's chrome is inset.
function bracketPoints(
  r: RectCoordsDims,
  side: DiagramSide,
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

////////////////////////////////////////////////////////////////////////////////
//    Texts
////////////////////////////////////////////////////////////////////////////////

// Wrapped at its align rect's width, or its height when turned. Its bounds
// are the painted text box, and its hit rect its align rect.
export function measureDiagramText(
  rc: RenderContext,
  text: DiagramTextInputs,
): DiagramTextPrimitive {
  const { alignRcd, rotation, alignH, alignV, ti } = text;
  const measured = {
    type: "diagram-text" as const,
    key: "",
    zIndex: text.zIndex ?? Z_INDEX.DIAGRAM_ELEMENT,
    opacity: text.opacity,
    text: text.text,
    ti,
    rotation,
    mText: rc.mText(
      text.text,
      ti,
      (rotation === undefined ? alignRcd.w() : alignRcd.h()) + TEXT_WIDTH_EPS,
      rotation === undefined ? undefined : { rotation },
    ),
    alignRcd,
    alignH,
    alignV,
  };
  return {
    ...measured,
    bounds: paintedBounds(measured),
    ...identity(text.item, "label", alignRcd),
  };
}
