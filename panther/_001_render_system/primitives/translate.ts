// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { Coordinates, type PathSpec, type RectCoordsDims } from "../deps.ts";
import type { PathSegment } from "../render_context.ts";
import type {
  Arrowhead,
  DiagramPrimitive,
  FigureLegendPrimitive,
  FigureScaleLegendGradientPrimitive,
  FigureScaleLegendSteppedPrimitive,
  FigureTextPrimitive,
} from "./types.ts";

export type SurroundsPrimitive =
  | FigureTextPrimitive
  | FigureLegendPrimitive
  | FigureScaleLegendGradientPrimitive
  | FigureScaleLegendSteppedPrimitive;

export function translatePrimitive(
  p: SurroundsPrimitive | DiagramPrimitive,
  dx: number,
  dy: number,
): SurroundsPrimitive | DiagramPrimitive {
  const pt = (c: Coordinates) => new Coordinates([c.x() + dx, c.y() + dy]);
  const rect = (r: RectCoordsDims) =>
    r.getAdjusted({ x: r.x() + dx, y: r.y() + dy });
  const noData = <
    N extends { rect: RectCoordsDims; labelPosition: Coordinates },
  >(
    n: N | undefined,
  ): N | undefined =>
    n === undefined
      ? undefined
      : { ...n, rect: rect(n.rect), labelPosition: pt(n.labelPosition) };
  const path = (spec: PathSpec): PathSpec => ({
    ...spec,
    points: spec.points.map((q) => ({ x: q.x + dx, y: q.y + dy })),
  });
  const segment = (s: PathSegment): PathSegment => {
    const to = { x: s.x + dx, y: s.y + dy };
    return s.type === "bezierCurveTo"
      ? {
        ...s,
        ...to,
        cp1x: s.cp1x + dx,
        cp1y: s.cp1y + dy,
        cp2x: s.cp2x + dx,
        cp2y: s.cp2y + dy,
      }
      : { ...s, ...to };
  };
  const arrowhead = (a: Arrowhead): Arrowhead => ({
    ...a,
    position: pt(a.position),
  });
  const withHitRect = (d: DiagramPrimitive): DiagramPrimitive =>
    d.item === undefined ? d : { ...d, hitBounds: rect(d.hitBounds) };
  const moved = {
    bounds: rect(p.bounds),
    annotationBounds: p.annotationBounds && rect(p.annotationBounds),
  };
  switch (p.type) {
    case "figure-text":
      return {
        ...p,
        ...moved,
        alignRcd: rect(p.alignRcd),
        hitBounds: rect(p.hitBounds),
      };
    case "figure-legend":
      return {
        ...p,
        ...moved,
        entries: p.entries.map((entry) => {
          const placed = {
            labelPosition: pt(entry.labelPosition),
            symbol: entry.symbol.type === "point"
              ? { ...entry.symbol, position: pt(entry.symbol.position) }
              : entry.symbol.type === "line"
              ? { ...entry.symbol, coords: entry.symbol.coords.map(pt) }
              : { ...entry.symbol, position: rect(entry.symbol.position) },
          };
          return entry.part === undefined
            ? { ...entry, ...placed }
            : { ...entry, ...placed, hitBounds: rect(entry.hitBounds) };
        }),
      };
    case "figure-scale-legend-gradient":
      return {
        ...p,
        ...moved,
        barRect: rect(p.barRect),
        ticks: p.ticks.map((t) => ({
          ...t,
          labelPosition: pt(t.labelPosition),
        })),
        noData: noData(p.noData),
      };
    case "figure-scale-legend-stepped":
      return {
        ...p,
        ...moved,
        steps: p.steps.map((s) => ({ ...s, rect: rect(s.rect) })),
        labels: p.labels.map((l) => ({ ...l, position: pt(l.position) })),
        noData: noData(p.noData),
      };
    case "diagram-box":
      return withHitRect({
        ...p,
        ...moved,
        rcd: rect(p.rcd),
        path: p.path?.map(segment),
        texts: p.texts.map((t) => ({ ...t, position: pt(t.position) })),
        badges: p.badges.map((b) => ({ ...b, rcd: rect(b.rcd) })),
      });
    case "diagram-connector":
      return withHitRect({
        ...p,
        ...moved,
        path: path(p.path),
        label: p.label && {
          ...p.label,
          position: pt(p.label.position),
          rcd: rect(p.label.rcd),
        },
        pathSegments: p.pathSegments.map(segment),
        arrowheads: p.arrowheads && {
          start: p.arrowheads.start && arrowhead(p.arrowheads.start),
          end: p.arrowheads.end && arrowhead(p.arrowheads.end),
        },
      });
    case "diagram-region":
      return withHitRect({
        ...p,
        ...moved,
        rect: rect(p.rect),
        outline: p.outline?.map(path),
        label: p.label && {
          ...p.label,
          at: p.label.at && rect(p.label.at),
          position: pt(p.label.position),
        },
        rcd: p.rcd && rect(p.rcd),
        paths: p.paths?.map((segments) => segments.map(segment)),
      });
    case "diagram-text":
      return withHitRect({ ...p, ...moved, alignRcd: rect(p.alignRcd) });
  }
}
