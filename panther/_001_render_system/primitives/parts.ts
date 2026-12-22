// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { Coordinates, cutRcd, RectCoordsDims, unionExtents } from "../deps.ts";
import {
  hitIdentity,
  type PrimitiveItem,
  type PrimitivePart,
} from "./identity.ts";
import {
  type DataLabel,
  type FigureBackgroundPrimitive,
  type FigureLegendPrimitive,
  type HitIdentity,
  type Primitive,
  SCALE_LEGEND_GRADIENT_SLICE_OVERLAP,
  SCALE_LEGEND_TICK_STROKE_WIDTH,
} from "./types.ts";
import {
  arrowheadExtent,
  diagramFilledPathStyle,
  diagramRectStyle,
  diagramStrokedPathStyle,
  figureLabelLeaderCoords,
  labelWithHaloExtent,
  lineExtent,
  lineWithArrowheadsExtent,
  markdownRunExtent,
  pathExtent,
  pointExtent,
  polygonFillExtent,
  polylineStrokeExtent,
  rectExtent,
  textExtent,
} from "./utils.ts";

export type PrimitivePartExtent = {
  part: PrimitivePart;
  extent: RectCoordsDims;
};

type WithoutBounds<P> = P extends FigureBackgroundPrimitive
  ? Omit<P, "hitBounds">
  : P extends unknown ? Omit<P, "bounds" | "hitBounds">
  : never;

// A primitive as its emitter builds it, before its bounds are read from what
// it paints. A figure's background is built with its bounds, which it fills.
export type UnboundedPrimitive = WithoutBounds<Primitive>;

type PartExtents = [PrimitivePart, RectCoordsDims | undefined][];

function painted(parts: PartExtents): PrimitivePartExtent[] {
  return parts.flatMap(([part, extent]) =>
    extent === undefined ? [] : [{ part, extent }]
  );
}

function dataLabelExtent(
  dataLabel: DataLabel | undefined,
): RectCoordsDims | undefined {
  return dataLabel === undefined ? undefined : labelWithHaloExtent(dataLabel);
}

function legendSymbolExtent(
  symbol: FigureLegendPrimitive["entries"][number]["symbol"],
): RectCoordsDims | undefined {
  switch (symbol.type) {
    case "point":
      return pointExtent(symbol.position, symbol.style);
    case "line":
      return lineExtent(symbol.coords, symbol.style);
    case "rect":
      return rectExtent(symbol.position, symbol.style);
  }
}

// Each line is drawn at its own strokeWidth where it carries one.
function linesExtent(
  lines: {
    horizontal: { y: number; x1: number; x2: number; strokeWidth?: number }[];
    vertical: { x: number; y1: number; y2: number; strokeWidth?: number }[];
  },
  strokeWidth: number,
): RectCoordsDims | undefined {
  return unionExtents([
    ...lines.horizontal.map((l) =>
      polylineStrokeExtent([
        new Coordinates([l.x1, l.y]),
        new Coordinates([l.x2, l.y]),
      ], l.strokeWidth ?? strokeWidth)
    ),
    ...lines.vertical.map((l) =>
      polylineStrokeExtent([
        new Coordinates([l.x, l.y1]),
        new Coordinates([l.x, l.y2]),
      ], l.strokeWidth ?? strokeWidth)
    ),
  ]);
}

function noDataExtent(
  noData: {
    rect: RectCoordsDims;
    style: Parameters<typeof rectExtent>[1];
    mText: Parameters<typeof textExtent>[0];
    labelPosition: Coordinates;
  } | undefined,
): RectCoordsDims | undefined {
  return noData === undefined ? undefined : unionExtents([
    rectExtent(noData.rect, noData.style),
    textExtent(noData.mText, noData.labelPosition, "left"),
  ]);
}

// Each part a primitive paints, with its painted extent: its body (the mark,
// shape, text, legend or background itself, a diagram box's rect, texts and
// badges' pills, a connector's shaft and heads, a markdown block's background,
// bar, marker and texts, a page number's badge and text), a mark's label (a
// data label, a line's point labels, each with its halo), a diagram connector's
// label with its halo and a region's label, and an axis's line (its axis line
// and tick lines), its tick labels and its axis label. A part that paints
// nothing is left out.
export function getPrimitiveParts(
  p: UnboundedPrimitive,
): PrimitivePartExtent[] {
  switch (p.type) {
    case "chart-data-point":
      return painted([
        ["body", pointExtent(p.coords, p.style)],
        ["label", dataLabelExtent(p.dataLabel)],
      ]);
    case "chart-line-series":
      return painted([
        ["body", lineExtent(p.coords, p.style)],
        [
          "label",
          unionExtents(
            (p.pointLabels ?? []).map((l) => dataLabelExtent(l.dataLabel)),
          ),
        ],
      ]);
    case "chart-area-series":
      return painted([
        [
          "body",
          p.style.show === false ? undefined : polygonFillExtent(p.coords),
        ],
      ]);
    case "chart-connector":
      return painted([
        ["body", lineWithArrowheadsExtent(p.coords, p.style, p.arrowheads)],
      ]);
    case "chart-bar":
      return painted([
        ["body", rectExtent(p.rcd, p.style)],
        ["label", dataLabelExtent(p.dataLabel)],
      ]);
    case "chart-error-bar": {
      const half = p.capWidth / 2;
      const segments: [number, number][][] = p.orientation === "vertical"
        ? [
          [[p.centerX, p.ubY], [p.centerX, p.lbY]],
          [[p.centerX - half, p.ubY], [p.centerX + half, p.ubY]],
          [[p.centerX - half, p.lbY], [p.centerX + half, p.lbY]],
        ]
        : [
          [[p.ubX, p.centerY], [p.lbX, p.centerY]],
          [[p.ubX, p.centerY - half], [p.ubX, p.centerY + half]],
          [[p.lbX, p.centerY - half], [p.lbX, p.centerY + half]],
        ];
      return painted([
        [
          "body",
          unionExtents(
            segments.map((s) =>
              polylineStrokeExtent(
                s.map((c) => new Coordinates(c)),
                p.strokeWidth,
              )
            ),
          ),
        ],
      ]);
    }
    case "chart-error-band":
      return painted([["body", polygonFillExtent(p.coords)]]);
    case "chart-cascade-arrow":
      return painted([
        [
          "body",
          unionExtents([
            pathExtent(p.pathSegments, p.pathStyle),
            p.arrowhead === undefined
              ? undefined
              : arrowheadExtent(p.arrowhead, p.pathStyle.stroke?.width ?? 1),
          ]),
        ],
        ["label", dataLabelExtent(p.dataLabel)],
      ]);
    case "chart-reference-line":
      return painted([
        ["body", lineExtent(p.coords, p.style)],
        ["label", dataLabelExtent(p.label)],
      ]);
    case "chart-sub-chart-text":
    case "chart-header":
    case "figure-text":
      return painted([
        ["body", textExtent(p.mText, p.alignRcd, p.alignH, p.alignV)],
      ]);
    case "chart-axis":
      return painted([
        [
          "line",
          unionExtents([
            lineExtent(p.axisLine.coords, p.axisLine.style),
            ...p.ticks.map((tick) =>
              tick.tickLine === undefined ? undefined : lineExtent(
                [tick.tickLine.start, tick.tickLine.end],
                {
                  ...p.tickStyle,
                  strokeWidth: tick.tickLine.strokeWidth ??
                    p.tickStyle.strokeWidth,
                },
              )
            ),
          ]),
        ],
        [
          "tick-labels",
          unionExtents(
            p.ticks.map((tick) =>
              tick.label === undefined ? undefined : textExtent(
                tick.label.mText,
                tick.label.position,
                tick.label.alignH,
                tick.label.alignV,
              )
            ),
          ),
        ],
        [
          "axis-label",
          p.axisLabel === undefined ? undefined : textExtent(
            p.axisLabel.mText,
            p.axisLabel.position,
            p.axisLabel.alignH,
            p.axisLabel.alignV,
          ),
        ],
      ]);
    case "chart-grid": {
      const r = p.rcd;
      return painted([
        [
          "body",
          unionExtents([
            p.style.backgroundColor === "none" ? undefined : r,
            linesExtent({
              horizontal: p.horizontalLines.map((l) => ({
                y: l.y,
                x1: r.x(),
                x2: r.rightX(),
                strokeWidth: l.strokeWidth,
              })),
              vertical: p.verticalLines.map((l) => ({
                x: l.x,
                y1: r.y(),
                y2: r.bottomY(),
                strokeWidth: l.strokeWidth,
              })),
            }, p.style.strokeWidth),
          ]),
        ],
      ]);
    }
    case "sankey-node":
      return painted([
        [
          "body",
          unionExtents([
            p.rcd,
            p.label === undefined ? undefined : textExtent(
              p.label.mText,
              p.label.position,
              p.label.alignH,
              "middle",
            ),
          ]),
        ],
      ]);
    case "sankey-link":
    case "map-area":
    case "pie-slice":
      return painted([["body", pathExtent(p.pathSegments, p.pathStyle)]]);
    case "scatter-point":
      return painted([["body", pointExtent(p.coords, p.style)]]);
    case "figure-background":
      return painted([["body", p.bounds]]);
    case "figure-legend":
      return painted([
        [
          "body",
          unionExtents(
            p.entries.flatMap((entry) => [
              textExtent(entry.mText, entry.labelPosition, "left"),
              legendSymbolExtent(entry.symbol),
            ]),
          ),
        ],
      ]);
    case "figure-label": {
      const leader = figureLabelLeaderCoords(p);
      return painted([
        [
          "body",
          unionExtents([
            leader === undefined || p.leaderLine === undefined
              ? undefined
              : polylineStrokeExtent(leader, p.leaderLine.strokeWidth),
            labelWithHaloExtent(p),
          ]),
        ],
      ]);
    }
    case "figure-scale-legend-gradient": {
      const bar = p.barRect;
      return painted([
        [
          "body",
          unionExtents([
            new RectCoordsDims({
              x: bar.x(),
              y: bar.y(),
              w: bar.w() + SCALE_LEGEND_GRADIENT_SLICE_OVERLAP,
              h: bar.h(),
            }),
            ...p.ticks.flatMap((tick) => [
              polylineStrokeExtent([
                new Coordinates([bar.x() + tick.pixelOffset, bar.bottomY()]),
                new Coordinates([
                  bar.x() + tick.pixelOffset,
                  bar.bottomY() + p.tickLength,
                ]),
              ], SCALE_LEGEND_TICK_STROKE_WIDTH),
              textExtent(tick.mText, tick.labelPosition, "center"),
            ]),
            noDataExtent(p.noData),
          ]),
        ],
      ]);
    }
    case "figure-scale-legend-stepped":
      return painted([
        [
          "body",
          unionExtents([
            ...p.steps.map((step) => rectExtent(step.rect, step.style)),
            ...p.labels.map((label) =>
              textExtent(label.mText, label.position, "center")
            ),
            noDataExtent(p.noData),
          ]),
        ],
      ]);
    case "table-cell":
    case "table-row-header":
      return painted([
        [
          "body",
          unionExtents([
            p.backgroundColor === "none" ? undefined : p.rcd,
            textExtent(p.mText, p.alignRcd, p.alignH, p.alignV),
          ]),
        ],
      ]);
    case "table-col-header":
      return painted([
        [
          "body",
          unionExtents([
            p.backgroundColor === "none" ? undefined : p.rcd,
            p.mText === undefined ? undefined : textExtent(
              p.mText,
              "alignRcd" in p ? p.alignRcd : p.position,
              p.alignH,
              p.alignV,
            ),
          ]),
        ],
      ]);
    case "table-border":
    case "table-grid":
    case "table-header-border":
      return painted([
        [
          "body",
          linesExtent(
            { horizontal: p.horizontalLines, vertical: p.verticalLines },
            p.style.strokeWidth,
          ),
        ],
      ]);
    case "markdown-block":
      return painted([
        [
          "body",
          unionExtents([
            p.background?.rcd,
            p.bar &&
            polylineStrokeExtent([p.bar.from, p.bar.to], p.bar.strokeWidth),
            p.marker && markdownRunExtent(p.marker),
            ...p.texts.flatMap((text) => [
              ...text.boxes.map((box) => box.rcd),
              ...text.lines.flatMap((line) => line.runs.map(markdownRunExtent)),
            ]),
          ]),
        ],
      ]);
    case "page-background":
    case "page-image":
      return painted([["body", p.rcd]]);
    case "content-item-background":
      return painted([["body", rectExtent(p.rcd, p.style)]]);
    case "page-line":
      return painted([["body", lineExtent(p.points, p.style)]]);
    case "page-text":
      return painted([
        ["body", textExtent(p.mText, p.position, p.alignH, p.alignV)],
      ]);
    case "page-number":
      return painted([
        [
          "body",
          unionExtents([
            p.badge && ("rcd" in p.badge ? p.badge.rcd : pathExtent(
              p.badge.path,
              { fill: { color: p.badge.color } },
            )),
            textExtent(p.mText, p.position, p.alignH, "bottom"),
          ]),
        ],
      ]);
    case "annotation-rect":
      return painted([
        [
          "body",
          unionExtents([
            rectExtent(p.rcd, p.style),
            p.text === undefined ? undefined : textExtent(
              p.text.mText,
              p.text.position,
              p.text.alignH,
              p.text.alignV,
            ),
          ]),
        ],
      ]);
    case "diagram-box":
      return painted([[
        "body",
        unionExtents([
          rectExtent(p.rcd, diagramRectStyle(p.style)),
          ...p.texts.map(({ mText, position }) =>
            textExtent(mText, position, p.style.alignH, "top")
          ),
          ...p.badges.flatMap((badge) =>
            badge.opacity === 0 ? [] : [badge.rcd]
          ),
        ]),
      ]]);
    case "diagram-connector": {
      const width = p.style.strokeWidth;
      return painted([
        [
          "body",
          unionExtents([
            pathExtent(p.pathSegments, diagramStrokedPathStyle(p.style)),
            ...[p.arrowheads?.start, p.arrowheads?.end].map((a) =>
              a === undefined ? undefined : arrowheadExtent(a, width)
            ),
          ]),
        ],
        ["label", p.label?.rcd],
      ]);
    }
    case "diagram-region": {
      const pathStyle = p.shape === "bracket"
        ? diagramStrokedPathStyle(p.style)
        : diagramFilledPathStyle(p.style);
      return painted([
        [
          "body",
          p.rcd !== undefined
            ? rectExtent(p.rcd, diagramRectStyle(p.style))
            : unionExtents(
              (p.paths ?? []).map((segments) =>
                pathExtent(segments, pathStyle)
              ),
            ),
        ],
        [
          "label",
          p.label === undefined ? undefined : textExtent(
            p.label.mText,
            p.label.position,
            p.label.alignH,
            p.label.alignV,
          ),
        ],
      ]);
    }
    case "diagram-text":
      return painted([
        ["body", textExtent(p.mText, p.alignRcd, p.alignH, p.alignV)],
      ]);
    case "shape-rect":
      return painted([["body", rectExtent(p.rcd, p.style)]]);
    case "shape-text":
      return painted([
        [
          "body",
          textExtent(
            p.mText,
            "alignRcd" in p ? p.alignRcd : p.position,
            p.alignH,
            p.alignV,
          ),
        ],
      ]);
    case "shape-path": {
      const stroke = p.pathStyle.stroke;
      return painted([
        [
          "body",
          unionExtents([
            pathExtent(p.pathSegments, p.pathStyle),
            ...(stroke === undefined
              ? []
              : [p.arrowheads?.start, p.arrowheads?.end].map((a) =>
                a === undefined ? undefined : arrowheadExtent(a, stroke.width)
              )),
          ]),
        ],
      ]);
    }
    case "shape-image":
      return painted([["body", p.rcd]]);
  }
}

export function plotAreaOf(p: UnboundedPrimitive): RectCoordsDims | undefined {
  return "plotAreaRcd" in p ? p.plotAreaRcd : undefined;
}

// Each part a primitive draws, with the extent it is drawn to: a mark's cut at
// its plot area, to which it is clipped, and every other primitive's whole.
export function getDrawnParts(p: UnboundedPrimitive): PrimitivePartExtent[] {
  const parts = getPrimitiveParts(p);
  const plotArea = plotAreaOf(p);
  return plotArea === undefined ? parts : parts.map(({ part, extent }) => ({
    part,
    extent: cutRcd(extent, plotArea),
  }));
}

// A primitive's bounds is the union of its drawn parts. One that draws nothing
// has bounds of no extent, which overflows nothing: at its plot area's corner
// if it is a mark, else at its own rect's, else at its hit rect's, else at the
// origin.
export function paintedBounds(
  p: UnboundedPrimitive & { hitBounds?: RectCoordsDims },
): RectCoordsDims {
  const anchor = plotAreaOf(p) ?? ownRcd(p);
  return unionExtents(getDrawnParts(p).map((part) => part.extent)) ??
    new RectCoordsDims({
      x: anchor?.x() ?? 0,
      y: anchor?.y() ?? 0,
      w: 0,
      h: 0,
    });
}

function ownRcd(
  p: UnboundedPrimitive & { hitBounds?: RectCoordsDims },
): RectCoordsDims | undefined {
  if ("rcd" in p) {
    return p.rcd;
  }
  if ("alignRcd" in p) {
    return p.alignRcd;
  }
  return p.hitBounds;
}

// A mark's hitBounds are cut at its plot area, to which it is clipped. Every
// other primitive is drawn whole, so its hitBounds stand.
export function withPaintedBounds<
  P extends UnboundedPrimitive & { hitBounds?: RectCoordsDims },
>(p: P): P & { bounds: RectCoordsDims } {
  const bounds = paintedBounds(p);
  const plotArea = plotAreaOf(p);
  const hit = p.hitBounds === undefined || plotArea === undefined
    ? {}
    : { hitBounds: cutRcd(p.hitBounds, plotArea) };
  return { ...p, ...hit, bounds };
}

// A primitive with no rect of its own is reported, where it stands for an
// item, wherever it is drawn.
export function withPaintedHitBounds<
  Part extends PrimitivePart,
  P extends Extract<UnboundedPrimitive, { item?: never }>,
>(
  item: PrimitiveItem | undefined,
  part: Part,
  p: P,
): P & { bounds: RectCoordsDims } & HitIdentity<Part> {
  const bounds = paintedBounds(p);
  return { ...p, bounds, ...hitIdentity(item, part, bounds) };
}
