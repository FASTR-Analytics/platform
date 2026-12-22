// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type { Geometry } from "./types_geometry.ts";

export type LayoutOptions = {
  orientation?: "left-right" | "top-bottom";
  spacing?: Partial<Spacing>;
  // The least length of a turning edge's segment at its node, 0 by default:
  // what a renderer that draws a head there, or stops the edge short of the
  // node, needs so that both fit before the turn. No node gap is widened for
  // it, so an edge between two nodes of one layer keeps what the gap gives.
  minEndSegment?: number;
  ranking?: "given" | "longest-path";
  coordinateMode?: "budge" | "brandes-koepf";
  routing?: "orthogonal" | "polyline";
  cornerRadius?: number;
  fit?: { width: number };
  measureNode?: NodeMeasurer;
  prior?: Geometry;
};

// The EXACT size of an unsized node at a width budget, wrapping included:
// returned w ≤ maxWidth is the tight wrapped bounding box (text forced onto
// two lines snaps the node to the widest line — never the budget with
// slack). The engine derives each node's min/ideal width by probing
// (maxWidth ≈ 0 / ∞) and adopts returned sizes as authoritative. MUST be
// pure: layout() determinism extends over it. Sizes include borders (the
// full outer box).
export type NodeMeasurer = (
  nodeId: string,
  maxWidth: number,
) => { w: number; h: number };

// ideal = the uncramped value; min = the floor under fit pressure. There is
// deliberately no way to stretch beyond ideal (panther-wide: scale down,
// never up) and no separate on/off switch — min == ideal (or a bare number)
// IS off.
export type GapRange = { min: number; ideal: number };

// layerGap is pressure-responsive (gaps-first): under fit.width pressure
// it compresses ideal→min BEFORE any node text rewraps. A bare number means
// fixed (min == ideal).
//
// portGap is pressure-responsive too, against SIDE-LENGTH pressure: a
// left/right port fan spreads at ideal, compresses ideal→min when the side
// is too short, and past min the NODE GROWS just enough to restore min (the
// port-gap floor, DOC_VIZGRAPH_ROUTING.md). The value is DAYLIGHT between
// strokes — pitch adds the side's max edge thickness — so a negative min
// permits bounded stroke overlap, and a very negative min never grows
// (unbounded compression). A bare number means fixed (min == ideal): never
// compress, always grow to the full gap. Top/bottom fans (immediate edges)
// compress freely regardless — the floor governs only the horizontal
// segments joining left/right sides.
//
// bandGap is EXTRA gutter width at a span boundary (a gutter where a band or
// span group starts or ends), on top of layerGap, so band boxes get
// daylight between them; pressure-responsive like layerGap (gaps-first —
// both compress by the same fraction). A bare number means fixed.
export type Spacing = {
  nodeGap: number;
  layerGap: number | GapRange;
  bandGap: number | GapRange;
  trackGap: number;
  portGap: number | GapRange;
  portMargin: number;
  // Inset between a group's box and its member nodes; the box also
  // reserves the group label's height above its first member.
  groupPad: number;
};

// Engine-internal: layerGap/portGap resolved to the effective number for the
// current pressure state (stage 4 lowers layerGap within layerGapRange;
// portGap resolves to its ideal — the floor is read from portGapRange by the
// port-gap floor and by assignPorts' compression).
export type ResolvedSpacing =
  & Omit<Spacing, "layerGap" | "bandGap" | "portGap">
  & {
    layerGap: number;
    layerGapRange: GapRange;
    bandGap: number;
    bandGapRange: GapRange;
    portGap: number;
    portGapRange: GapRange;
    minEndSegment: number;
  };

export const DEFAULT_SPACING: Spacing = {
  nodeGap: 24,
  layerGap: { min: 32, ideal: 80 },
  bandGap: 40,
  trackGap: 12,
  portGap: { min: 1, ideal: 16 },
  portMargin: 8,
  groupPad: 8,
};

// Half the layer gap lies between a gutter's tracks and the nodes on each
// side, so the gap is never less than twice the least end segment.
export function resolveSpacing(
  input: Partial<Spacing> | undefined,
  minEndSegment = 0,
): ResolvedSpacing {
  const merged = { ...DEFAULT_SPACING, ...input };
  const lg = merged.layerGap;
  const { min, ideal } = typeof lg === "number" ? { min: lg, ideal: lg } : lg;
  const layerGapRange = {
    min: Math.max(min, 2 * minEndSegment),
    ideal: Math.max(ideal, 2 * minEndSegment),
  };
  const band = merged.bandGap;
  const bandGapRange = typeof band === "number"
    ? { min: band, ideal: band }
    : band;
  const pg = merged.portGap;
  const portGapRange = typeof pg === "number" ? { min: pg, ideal: pg } : pg;
  return {
    ...merged,
    layerGap: layerGapRange.ideal,
    layerGapRange,
    bandGap: bandGapRange.ideal,
    bandGapRange,
    portGap: portGapRange.ideal,
    portGapRange,
    minEndSegment,
  };
}
