// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  Coordinates,
  type FigureLegendPrimitive,
  type MergedLegendStyle,
  pointExtent,
  type PointStyle,
  type PointType,
  type RectCoordsDims,
} from "../deps.ts";
import type { LegendEntry } from "./types.ts";

type LegendSymbol = FigureLegendPrimitive["entries"][number]["symbol"];

const ORIGIN = new Coordinates([0, 0]);

export function legendPointTypeOf(entry: LegendEntry): PointType | undefined {
  return entry.pointStyle === undefined || entry.pointStyle === "as-block" ||
      entry.pointStyle === "as-line"
    ? undefined
    : entry.pointStyle;
}

function legendPointStyle(
  entry: LegendEntry,
  pointType: PointType,
  s: MergedLegendStyle,
): PointStyle {
  return {
    show: true,
    pointStyle: pointType,
    radius: s.legendPointRadius,
    color: entry.color,
    strokeWidth: s.legendPointStrokeWidth,
    innerColorStrategy: s.legendPointInnerColorStrategy,
    dataLabelPosition: "top",
  };
}

function legendLineStrokeWidth(
  entry: LegendEntry,
  s: MergedLegendStyle,
): number {
  return s.legendLineStrokeWidth * (entry.lineStrokeWidthScaleFactor ?? 1);
}

// The symbol an entry draws in its row's swatch column: a block filling it,
// and a line or a point whose painted extent is centred on the row, which a
// triangle's is not about its point.
export function legendSymbol(
  entry: LegendEntry,
  s: MergedLegendStyle,
  swatchRcd: RectCoordsDims,
): LegendSymbol {
  const midY = swatchRcd.centerY();
  if (entry.pointStyle === "as-line") {
    return {
      type: "line",
      style: {
        show: true,
        strokeWidth: legendLineStrokeWidth(entry, s),
        strokeColor: entry.color,
        lineDash: entry.lineDash ?? "solid",
      },
      coords: [
        new Coordinates([swatchRcd.x(), midY]),
        new Coordinates([swatchRcd.rightX(), midY]),
      ],
    };
  }
  const pointType = legendPointTypeOf(entry);
  if (pointType === undefined) {
    return {
      type: "rect",
      style: { fillColor: entry.color },
      position: swatchRcd,
    };
  }
  const style = legendPointStyle(entry, pointType, s);
  const extent = pointExtent(ORIGIN, style);
  return {
    type: "point",
    style,
    position: new Coordinates([
      swatchRcd.centerX(),
      midY - (extent === undefined ? 0 : extent.y() + extent.h() / 2),
    ]),
  };
}

// What an entry's symbol paints across and along its row, beyond the swatch
// column a block fills and the label height it takes.
export function legendSymbolSize(
  entry: LegendEntry,
  s: MergedLegendStyle,
): { w: number; h: number } {
  if (entry.pointStyle === "as-line") {
    return { w: 0, h: legendLineStrokeWidth(entry, s) };
  }
  const pointType = legendPointTypeOf(entry);
  const extent = pointType === undefined
    ? undefined
    : pointExtent(ORIGIN, legendPointStyle(entry, pointType, s));
  return extent === undefined
    ? { w: 0, h: 0 }
    : { w: extent.w(), h: extent.h() };
}
