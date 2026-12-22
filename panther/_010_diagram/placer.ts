// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { unionRects } from "./deps.ts";
import type { DiagramSide, PathSpec, Pt, Rect } from "./deps.ts";
import type {
  DiagramConnector,
  DiagramData,
  DiagramGeometry,
  DiagramGroup,
  DiagramLayout,
  DiagramNode,
  DiagramPort,
  GridPt,
} from "./types.ts";
import { connectorPoints, edgePointOf } from "./_internal/geometry.ts";
import { groupTree } from "./_internal/groups.ts";
import type { GroupTree } from "./_internal/groups.ts";
import { connectorIds } from "./_internal/resolve.ts";
import {
  grown,
  ledRound,
  ledRoundSquare,
  runsThrough,
  shareWithin,
} from "./_internal/way_round.ts";
import type { Barrier, WayRules } from "./_internal/way_round.ts";

export type PlacedLayout = Extract<DiagramLayout, { kind: "placed" }>;

// What the layering measures through, in frame DU at scale 1.
export type LayersMeasure = {
  // A band label's size, wrapped at `maxW` along the band's flow extent;
  // under top-bottom it is drawn turned, so `h` is the gutter's width.
  bandLabel: (text: string, maxW: number) => { w: number; h: number };
  groupLabel: (text: string, maxW: number) => { w: number; h: number };
  text: (text: string, maxW: number) => { w: number; h: number };
};

// What the placer measures through, in frame DU at scale 1.
export type PlacerMeasure = LayersMeasure & {
  // A node's content height at a width.
  nodeHeight: (node: DiagramNode, w: number) => number;
};

export type PlacerSpacing = {
  // Half a connector's head plus half its stroke: the frame's room for a
  // head at an edge.
  connectorPad: number;
  cornerRadius: number;
  // The least length of a turning connector's segment at a node: the longer
  // connector gap and a head.
  minEndSegment: number;
  groupPad: number;
  bracketDepth: number;
  labelInset: number;
  // Between a node and a text placed beside it.
  textGap: number;
};

// A node as the layers take it: its layer, its outer box and its centre
// across the flow.
export type LayerNode = {
  layer: number;
  size: { w: number; h: number };
  crossCentre: number;
};

// What `placeLayers` lays a diagram out from: `nodes` holds every node of the
// data by id. `columns` is `placed`'s: column `c` is centred `c × pitch`
// across the flow, where `via` points lie and a text at a column's head
// stands, `textWidth` wide; without it `via` is drawn straight and a text at
// a column's head is not drawn. `crossExtent` is `aligned`'s: the extent
// across the flow the frame holds beside what is drawn, that of its widest
// placement list, on which the others are centred. `natural` is `aligned`'s
// too, from its layering at squeeze 1: the groups, at whose length along the
// flow the label of a bracket on a cross side is wrapped at every squeeze, and
// the half gaps, the least at every squeeze, so no band is shorter than there.
export type LayersSpec = {
  orientation: PlacedLayout["orientation"];
  layerGap: number;
  nodes: Map<string, LayerNode>;
  columns?: { pitch: number; textWidth: number };
  crossExtent?: { start: number; end: number };
  natural?: { groups: DiagramGeometry["groups"]; halfGaps: number[] };
};

type Axis = { flow: "x" | "y"; cross: "x" | "y" };

// The places in the flow of a band's first and last layers, and of the layers
// before the gaps its two edges lie in, none at an end of the layers, where the
// band reaches the frame.
type BandEdges = {
  first: number;
  last: number;
  startGap: number | undefined;
  endGap: number | undefined;
};

// A rect read along the flow and cross axes.
type Span = { start: number; size: number };
type Placed = { flow: Span; cross: Span };

function axisOf(orientation: LayersSpec["orientation"]): Axis {
  return orientation === "top-bottom"
    ? { flow: "y", cross: "x" }
    : { flow: "x", cross: "y" };
}

function toRect(p: Placed, axis: Axis): Rect {
  return axis.flow === "y"
    ? { x: p.cross.start, y: p.flow.start, w: p.cross.size, h: p.flow.size }
    : { x: p.flow.start, y: p.cross.start, w: p.flow.size, h: p.cross.size };
}

function fromRect(r: Rect, axis: Axis): Placed {
  return axis.flow === "y"
    ? { flow: { start: r.y, size: r.h }, cross: { start: r.x, size: r.w } }
    : { flow: { start: r.x, size: r.w }, cross: { start: r.y, size: r.h } };
}

function flowStartSide(axis: Axis): DiagramSide {
  return axis.flow === "y" ? "top" : "left";
}

function flowEndSide(axis: Axis): DiagramSide {
  return axis.flow === "y" ? "bottom" : "right";
}

function crossStartSide(axis: Axis): DiagramSide {
  return axis.cross === "x" ? "left" : "top";
}

function crossEndSide(axis: Axis): DiagramSide {
  return axis.cross === "x" ? "right" : "bottom";
}

function unionSpans(spans: Span[]): Span {
  const start = Math.min(...spans.map((s) => s.start));
  const end = Math.max(...spans.map((s) => s.start + s.size));
  return { start, size: end - start };
}

function pointOnFlow(
  along: number,
  across: number,
  axis: Axis,
): { x: number; y: number } {
  return axis.flow === "y" ? { x: across, y: along } : { x: along, y: across };
}

// The first layer: the lowest any node has, 0 when none has one. A layout
// that reads layers puts a node without one there.
export function firstLayer(nodes: DiagramNode[]): number {
  let first: number | undefined;
  for (const n of nodes) {
    if (n.layer !== undefined && (first === undefined || n.layer < first)) {
      first = n.layer;
    }
  }
  return first ?? 0;
}

// Each node's column under `placed`, by id: its own, or else the column after
// the previous node of its layer in data order, 0 for the first, so nodes
// without columns stand side by side.
export function nodeColumns(nodes: DiagramNode[]): Map<string, number> {
  const first = firstLayer(nodes);
  const lastInLayer = new Map<number, number>();
  const out = new Map<string, number>();
  for (const n of nodes) {
    const layer = n.layer ?? first;
    const previous = lastInLayer.get(layer);
    const col = n.col ?? (previous === undefined ? 0 : previous + 1);
    lastInLayer.set(layer, col);
    out.set(n.id, col);
  }
  return out;
}

// Lays a diagram out from its authored layer and column positions, a missing
// layer the first layer and a missing column the one `nodeColumns` gives: a
// node's centre across the flow is col × pitch.col, its outer box `size`, or
// else nodeWidth wide and as tall as its content at that width, and
// consecutive layers are pitch.row apart.
export function placeDiagram(
  data: DiagramData,
  layout: PlacedLayout,
  measure: PlacerMeasure,
  spacing: PlacerSpacing,
): DiagramGeometry {
  const first = firstLayer(data.nodes);
  const cols = nodeColumns(data.nodes);
  const nodes = new Map<string, LayerNode>();
  for (const n of data.nodes) {
    nodes.set(n.id, {
      layer: n.layer ?? first,
      size: n.size ??
        { w: layout.nodeWidth, h: measure.nodeHeight(n, layout.nodeWidth) },
      crossCentre: cols.get(n.id)! * layout.pitch.col,
    });
  }
  return placeLayers(
    data,
    {
      orientation: layout.orientation,
      layerGap: layout.pitch.row,
      nodes,
      columns: { pitch: layout.pitch.col, textWidth: layout.nodeWidth },
    },
    measure,
    spacing,
  );
}

// Lays a diagram out from each node's layer, outer box and centre across the
// flow. The flow axis is y under top-bottom and x under left-right; a layer's
// extent is its largest node, its nodes centred on it, and consecutive layers
// are `layerGap` apart, or as far as keeps in each half of the gap what the
// layer on that side has there: what its groups draw past it, a text beside a
// node, and an elbow's end segment; and as makes a band as long as its label's
// widest word. A band spans its members' layers from the midpoint of the gap before the first to
// the midpoint of the gap after the last (from the frame where no layer is
// before it, to the frame where none is after) and the whole cross axis, with
// a header gutter on the cross-axis start side holding its label.
// Everything is then moved so the frame's origin is the drawn extent's corner.
// `bandRoom` is what bands take of the frame across the flow, their gutter and
// pads, `groupRooms` what each group that holds a node takes there, and
// `wayRoom` how far connectors reach past everything else there.
export function placeLayers(
  data: DiagramData,
  spec: LayersSpec,
  measure: LayersMeasure,
  spacing: PlacerSpacing,
): DiagramGeometry & {
  bandRoom: number;
  groupRooms: Record<string, GroupRoom>;
  halfGaps: number[];
  wayRoom: number;
} {
  const axis = axisOf(spec.orientation);
  const nodes = data.nodes;
  if (nodes.length === 0) {
    return {
      frame: { w: 0, h: 0 },
      nodes: {},
      connectors: {},
      bands: {},
      groups: {},
      texts: {},
      bandRoom: 0,
      groupRooms: {},
      halfGaps: [],
      wayRoom: 0,
    };
  }
  const layerOf = (id: string): number => spec.nodes.get(id)!.layer;

  // Layers along the flow axis, each as tall as its largest node.
  const layerIds = [...new Set(nodes.map((n) => layerOf(n.id)))].sort(
    (a, b) => a - b,
  );
  const flowSizeOf = (n: LayerNode): number =>
    axis.flow === "y" ? n.size.h : n.size.w;
  const crossSizeOf = (n: LayerNode): number =>
    axis.cross === "x" ? n.size.w : n.size.h;
  const layerSize = new Map<number, number>();
  for (const { id } of nodes) {
    const n = spec.nodes.get(id)!;
    layerSize.set(
      n.layer,
      Math.max(layerSize.get(n.layer) ?? 0, flowSizeOf(n)),
    );
  }
  const layerIndex = new Map(layerIds.map((id, i) => [id, i]));

  const layersFrom = (halfGaps: number[]) => {
    const start = new Map<number, number>();
    let end = 0;
    layerIds.forEach((id, i) => {
      start.set(id, i === 0 ? 0 : end + 2 * halfGaps[i - 1]);
      end = start.get(id)! + layerSize.get(id)!;
    });
    return { start, end };
  };
  const rectsFrom = (start: Map<number, number>): Record<string, Rect> =>
    Object.fromEntries(nodes.map(({ id }) => {
      const n = spec.nodes.get(id)!;
      const crossSize = crossSizeOf(n);
      const flowSize = flowSizeOf(n);
      return [
        id,
        toRect({
          flow: {
            start: start.get(n.layer)! +
              (layerSize.get(n.layer)! - flowSize) / 2,
            size: flowSize,
          },
          cross: { start: n.crossCentre - crossSize / 2, size: crossSize },
        }, axis),
      ];
    }));

  const tree = groupTree(data);
  const placeGroupsIn = (
    nodeRects: Record<string, Rect>,
    limits?: GroupLimits,
  ) =>
    placeGroups(
      tree,
      nodeRects,
      axis,
      measure,
      spacing,
      spec.natural?.groups,
      limits,
    );

  const bandList = data.bands ?? [];
  const bandEdges = bandList.map((band): BandEdges | undefined => {
    const layers = nodes.filter((n) => n.bandId === band.id).map((n) =>
      layerIndex.get(layerOf(n.id))!
    );
    if (layers.length === 0) {
      return undefined;
    }
    const first = Math.min(...layers);
    const last = Math.max(...layers);
    return {
      first,
      last,
      startGap: first === 0 ? undefined : first - 1,
      endGap: last === layerIds.length - 1 ? undefined : last,
    };
  });
  const bandEdgeGaps = new Set(
    bandEdges.flatMap((e) => [e?.startGap, e?.endGap]),
  );

  // Half the gap after each layer, and what the layer on either side of it
  // needs there. What groups draw past a layer is read off them placed at the
  // least gaps, where none draws less past it than at wider ones.
  const halfGaps = spec.natural === undefined
    ? layerIds.map(() => spec.layerGap / 2)
    : [...spec.natural.halfGaps];
  const holdInHalf = (gap: number, past: number) => {
    if (gap >= 0 && gap < layerIds.length - 1) {
      halfGaps[gap] = Math.max(halfGaps[gap], past);
    }
  };
  const clearOf = (gap: number) => bandEdgeGaps.has(gap) ? spacing.groupPad : 0;
  const least = layersFrom(halfGaps);
  const leastGroups = placeGroupsIn(rectsFrom(least.start));
  for (const [id, { outer }] of Object.entries(leastGroups)) {
    const layers = nodes
      .filter((n) => tree.ofNode.get(n.id)!.some((g) => g.id === id))
      .map((n) => layerIndex.get(layerOf(n.id))!);
    const first = Math.min(...layers);
    const last = Math.max(...layers);
    const { start, size } = fromRect(outer, axis).flow;
    holdInHalf(
      first - 1,
      least.start.get(layerIds[first])! - start + clearOf(first - 1),
    );
    holdInHalf(
      last,
      start + size - least.start.get(layerIds[last])! -
        layerSize.get(layerIds[last])! + clearOf(last),
    );
  }
  for (const c of data.connectors) {
    const from = spec.nodes.get(c.from);
    const to = spec.nodes.get(c.to);
    if (c.route !== "elbow" || from === undefined || to === undefined) {
      continue;
    }
    const [first, last] = [from, to].sort((a, b) => a.layer - b.layer);
    if (first.layer === last.layer) {
      continue;
    }
    const pastLayer = (n: LayerNode) =>
      spacing.minEndSegment - (layerSize.get(n.layer)! - flowSizeOf(n)) / 2;
    holdInHalf(layerIndex.get(first.layer)!, pastLayer(first));
    holdInHalf(layerIndex.get(last.layer)! - 1, pastLayer(last));
  }
  for (const { text, at } of data.texts ?? []) {
    const n = "node" in at ? spec.nodes.get(at.node) : undefined;
    const side = "node" in at ? at.side : undefined;
    const isBefore = side === flowStartSide(axis);
    if (n === undefined || (!isBefore && side !== flowEndSide(axis))) {
      continue;
    }
    const { w, h } = textRoom(measure, text, n.size.w);
    const gap = layerIndex.get(n.layer)! - (isBefore ? 1 : 0);
    holdInHalf(
      gap,
      spacing.textGap + (axis.flow === "y" ? h : w) + spacing.connectorPad -
        (layerSize.get(n.layer)! - flowSizeOf(n)) / 2 + clearOf(gap),
    );
  }
  // The least length of each band along the flow: its label's widest word and
  // half the inset at each end, so the labels of two neighbours stay apart. A
  // band shorter than that is lengthened at the frame where it reaches it, or
  // else in the gaps at its two edges.
  const bandLengths = bandList.map((band) =>
    band.label === undefined
      ? 0
      : measure.bandLabel(band.label, 0).w + spacing.labelInset
  );
  bandEdges.forEach((edges, i) => {
    if (edges?.startGap === undefined || edges.endGap === undefined) {
      return;
    }
    const { first, last, startGap, endGap } = edges;
    const { start } = layersFrom(halfGaps);
    const length = halfGaps[startGap] - start.get(layerIds[first])! +
      start.get(layerIds[last])! + layerSize.get(layerIds[last])! +
      halfGaps[endGap];
    const missing = Math.max(0, bandLengths[i] - length);
    halfGaps[startGap] += missing / 2;
    halfGaps[endGap] += missing / 2;
  });

  const { start: layerStart, end: layersEnd } = layersFrom(halfGaps);
  const middleOfGap = (i: number): number =>
    layerStart.get(layerIds[i])! + layerSize.get(layerIds[i])! + halfGaps[i];
  const layerCentre = (id: number): number =>
    layerStart.get(id)! + layerSize.get(id)! / 2;
  // The flow coordinate of a grid row: a whole number is a layer's centre, a
  // half the middle of the gap after it.
  const flowOfRow = (row: number): number => {
    const lower = Math.floor(row);
    const idx = layerIndex.get(lower);
    if (idx === undefined) {
      throw new Error(`Grid row ${row} names no layer`);
    }
    if (row === lower) {
      return layerCentre(lower);
    }
    const next = layerIds[idx + 1];
    const gapStart = layerStart.get(lower)! + layerSize.get(lower)!;
    const gapEnd = next === undefined
      ? gapStart + spec.layerGap
      : layerStart.get(next)!;
    return gapStart + (gapEnd - gapStart) * (row - lower);
  };

  const rects = rectsFrom(layerStart);

  // Texts beside a node, or at a column's head before the first layer. A text
  // may be narrower than its room, and only what it draws is in a connector's
  // way.
  const texts: Record<string, Rect> = {};
  const drawnTexts: Rect[] = [];
  for (const t of data.texts ?? []) {
    if ("node" in t.at) {
      const r = rects[t.at.node];
      if (r === undefined) {
        continue;
      }
      const { room, w, h } = textRoom(measure, t.text, r.w);
      const side = t.at.side;
      const beside = (width: number) =>
        rectBeside(r, side, spacing.textGap, { w: width, h });
      texts[t.id] = beside(room);
      drawnTexts.push(beside(w));
    } else if (spec.columns !== undefined) {
      const { pitch, textWidth } = spec.columns;
      const head = pointOnFlow(0, t.at.col * pitch, axis);
      const { room, w, h } = textRoom(measure, t.text, textWidth);
      const atHead = (width: number) =>
        rectBeside(
          { ...head, w: 0, h: 0 },
          flowStartSide(axis),
          spacing.textGap,
          { w: width, h },
        );
      texts[t.id] = atHead(room);
      drawnTexts.push(atHead(w));
    }
  }

  // Connectors: between the two ports `connectorPorts` gives, each end on its
  // box's edge. An elbow turns through the middle of the gap between the two
  // layers, and within one layer is straight; `via` passes through the given
  // grid points, or without columns is drawn straight; a straight one from a
  // node to itself is a loop on its cross-axis end side, or on the other where
  // that is clear and the first is not. What would run through a barrier is led
  // round it, an elbow by turns in the gaps between the layers.
  const ids = connectorIds(data.connectors);
  const wayRules: WayRules = {
    endSegment: spacing.minEndSegment,
    within: spec.crossExtent === undefined ? undefined : {
      axis: axis.cross,
      start: spec.crossExtent.start + spacing.connectorPad,
      end: spec.crossExtent.end - spacing.connectorPad,
    },
  };
  const connectorsRound = (barriers: Barrier[]): Record<string, PathSpec> => {
    const out: Record<string, PathSpec> = {};
    data.connectors.forEach((c, i) => {
      const from = rects[c.from];
      const to = rects[c.to];
      if (from === undefined || to === undefined) {
        return;
      }
      const columns = spec.columns;
      const asked = c.route ?? "straight";
      const step = layerOf(c.to) - layerOf(c.from);
      const route = asked === "elbow"
        ? step === 0 ? "straight" : asked
        : asked === "straight" || columns === undefined
        ? "straight"
        : asked;
      const [fromPort, toPort] = connectorPorts(
        c,
        spec.orientation,
        step,
        spec.nodes.get(c.to)!.crossCentre >=
          spec.nodes.get(c.from)!.crossCentre,
        typeof route === "object",
      );
      let points: Pt[];
      if (c.from === c.to && route === "straight") {
        const loops = [
          crossEndSide(axis),
          crossStartSide(axis),
          flowEndSide(axis),
          flowStartSide(axis),
        ].map((side) => loopPoints(from, side, loopDepth(spacing)));
        points = loops.find((loop) =>
          barriers.every(({ rect }) =>
            !runsThrough(loop, rect)
          )
        ) ?? loops[0];
      } else if (route === "elbow") {
        const [before, after] = [layerOf(c.from), layerOf(c.to)].sort((a, b) =>
          a - b
        );
        const mid = (layerStart.get(before)! + layerSize.get(before)! +
          layerStart.get(after)!) / 2;
        const gaps = halfGaps.map((_, gap) => gap).slice(
          layerIndex.get(before)!,
          layerIndex.get(after)!,
        );
        const turnsAt = gaps.map(middleOfGap).sort((a, b) =>
          Math.abs(a - mid) - Math.abs(b - mid)
        );
        points = connectorPoints(
          from,
          fromPort,
          to,
          toPort,
          (start, end) =>
            ledRoundSquare(
              [
                start,
                pointOnFlow(mid, start[axis.cross], axis),
                pointOnFlow(mid, end[axis.cross], axis),
                end,
              ],
              barriers,
              wayRules,
              axis.flow,
              turnsAt,
            ).slice(1, -1),
        );
      } else {
        const via = route === "straight"
          ? []
          : route.via.map((g: GridPt) =>
            pointOnFlow(flowOfRow(g.row), g.col * columns!.pitch, axis)
          );
        points = connectorPoints(
          from,
          fromPort,
          to,
          toPort,
          (start, end) =>
            ledRound([start, ...via, end], barriers, wayRules).slice(1, -1),
        );
      }
      points = points.filter((p, j) =>
        j === 0 || p.x !== points[j - 1].x || p.y !== points[j - 1].y
      );
      out[ids[i]] = {
        points,
        corners: points.slice(1, -1).map(() => spacing.cornerRadius),
      };
    });
    return out;
  };

  // The drawn extent before groups and bands, and the extent across the flow
  // the spec holds over the layers.
  const extentsWith = (connectors: Record<string, PathSpec>): Rect[] => [
    ...Object.values(rects),
    ...Object.values(texts),
    ...Object.values(connectors).map((p) =>
      grown(rectOfPoints(p.points), spacing.connectorPad)
    ),
    ...(spec.crossExtent === undefined ? [] : [toRect({
      flow: { start: 0, size: layersEnd },
      cross: {
        start: spec.crossExtent.start,
        size: spec.crossExtent.end - spec.crossExtent.start,
      },
    }, axis)]),
  ];

  // What a group's label makes wider than what the group holds is moved across
  // the flow as far as keeps it within everything else drawn, and a label that
  // a connector runs through is moved clear of it where there is room. A
  // connector is led round a label that has none.
  const textBarriers = (texts: Rect[]): Barrier[] =>
    texts.map((rect) => ({ rect, clearance: spacing.connectorPad }));
  const barriers: Barrier[] = [
    ...Object.values(rects).map((rect) => ({
      rect,
      clearance: spacing.connectorPad + spacing.cornerRadius,
    })),
    ...textBarriers(drawnTexts),
  ];
  const roundBoxes = connectorsRound(barriers);
  const centred = placeGroupsIn(rects);
  const groups = placeGroupsIn(rects, {
    within: unionSpans([
      fromRect(unionRects(extentsWith(roundBoxes)), axis).cross,
      ...Object.values(centred).map((g) => g.unwidened),
    ]),
    centred,
    lines: Object.values(roundBoxes).map((p) => p.points),
    boxes: barriers.map((b) => b.rect),
  });
  const labels = labelsOf(groups);
  // One with no way round a label as well keeps its way round the boxes.
  const roundLabels = labels.length === 0
    ? roundBoxes
    : connectorsRound([...barriers, ...textBarriers(labels)]);
  const connectors = Object.fromEntries(
    Object.entries(roundLabels).map(([id, path]) => [
      id,
      barriers.some((b) => runsThrough(path.points, b.rect))
        ? roundBoxes[id]
        : path,
    ]),
  );

  // With bands, which span the drawn extent, the content keeps the group pad
  // clear of the band edges.
  const content = unionRects([
    ...extentsWith(connectors),
    ...Object.values(groups).map((g) => g.outer),
  ]);
  const bandPad = (data.bands ?? []).length > 0 ? spacing.groupPad : 0;
  const contentP = fromRect({
    x: content.x - bandPad,
    y: content.y - bandPad,
    w: content.w + 2 * bandPad,
    h: content.h + 2 * bandPad,
  }, axis);

  // Bands along the flow axis, labels in a gutter on the cross-axis start.
  const bands: DiagramGeometry["bands"] = {};
  let flowStart0 = Math.min(contentP.flow.start, -bandPad);
  let flowEnd0 = Math.max(
    contentP.flow.start + contentP.flow.size,
    layersEnd + bandPad,
  );
  const spanOf = ({ startGap, endGap }: BandEdges) => ({
    start: startGap === undefined ? flowStart0 : middleOfGap(startGap),
    end: endGap === undefined ? flowEnd0 : middleOfGap(endGap),
  });
  bandEdges.forEach((edges, i) => {
    if (edges === undefined) {
      return;
    }
    const { start, end } = spanOf(edges);
    const missing = Math.max(0, bandLengths[i] - (end - start));
    const atFrame = edges.startGap === edges.endGap ? missing / 2 : missing;
    flowStart0 -= edges.startGap === undefined ? atFrame : 0;
    flowEnd0 += edges.endGap === undefined ? atFrame : 0;
  });
  const spans = bandEdges.map((edges) =>
    edges === undefined ? undefined : spanOf(edges)
  );
  let gutter = 0;
  bandList.forEach((band, i) => {
    const span = spans[i];
    if (band.label === undefined || span === undefined) {
      return;
    }
    const label = measure.bandLabel(
      band.label,
      span.end - span.start - 2 * spacing.labelInset,
    );
    gutter = Math.max(gutter, label.h + 2 * spacing.labelInset);
  });
  const crossStart = contentP.cross.start - gutter;
  const crossEnd = contentP.cross.start + contentP.cross.size;
  bandList.forEach((band, i) => {
    const span = spans[i];
    if (span === undefined) {
      return;
    }
    bands[band.id] = {
      rect: toRect({
        flow: { start: span.start, size: span.end - span.start },
        cross: { start: crossStart, size: crossEnd - crossStart },
      }, axis),
    };
  });

  // Everything moves so the frame's corner is the drawn extent's.
  const frameP: Placed = {
    flow: { start: flowStart0, size: flowEnd0 - flowStart0 },
    cross: { start: crossStart, size: crossEnd - crossStart },
  };
  const frame = toRect(frameP, axis);
  const dx = -frame.x;
  const dy = -frame.y;
  const shift = (r: Rect): Rect => ({
    x: r.x + dx,
    y: r.y + dy,
    w: r.w,
    h: r.h,
  });
  const shiftPath = (p: PathSpec): PathSpec => ({
    points: p.points.map((q) => ({ x: q.x + dx, y: q.y + dy })),
    corners: p.corners,
  });
  const out: DiagramGeometry = {
    frame: { w: frame.w, h: frame.h },
    nodes: {},
    connectors: {},
    bands: {},
    groups: {},
    texts: {},
  };
  for (const [id, r] of Object.entries(rects)) {
    out.nodes[id] = shift(r);
  }
  for (const [id, p] of Object.entries(connectors)) {
    out.connectors[id] = shiftPath(p);
  }
  for (const [id, b] of Object.entries(bands)) {
    out.bands[id] = { rect: shift(b.rect) };
  }
  for (const [id, g] of Object.entries(groups)) {
    out.groups[id] = {
      rect: shift(g.rect),
      header: g.header === undefined ? undefined : shift(g.header),
    };
  }
  for (const [id, r] of Object.entries(texts)) {
    out.texts[id] = shift(r);
  }
  return {
    ...out,
    bandRoom: gutter + 2 * bandPad,
    groupRooms: Object.fromEntries(
      Object.entries(groups).map(([id, g]) => [id, g.room]),
    ),
    halfGaps,
    wayRoom: contentP.cross.size - 2 * bandPad - fromRect(
      unionRects([
        ...extentsWith({}),
        ...Object.values(groups).map((g) => g.outer),
      ]),
      axis,
    ).cross.size,
  };
}

// The two ports a connector meets its nodes at: its own, or else the sides
// that face along its way. With the flow it leaves by the flow-end side and
// arrives by the flow-start side, and against it the other way round; within
// one layer it runs between the sides that face each other across the flow,
// `isAfter` where `to` comes after `from` there. A `via` route that does not
// run with the flow aims at the centres, since its points say which way it
// comes.
export function connectorPorts(
  c: DiagramConnector,
  orientation: LayersSpec["orientation"],
  layerStep: number,
  isAfter: boolean,
  isVia: boolean,
): [DiagramPort, DiagramPort] {
  const axis = axisOf(orientation);
  if (isVia && layerStep <= 0) {
    return [c.fromPort ?? "center", c.toPort ?? "center"];
  }
  const [startSide, endSide] = layerStep === 0
    ? [crossStartSide(axis), crossEndSide(axis)]
    : [flowStartSide(axis), flowEndSide(axis)];
  const isForward = layerStep > 0 || (layerStep === 0 && isAfter);
  return [
    c.fromPort ?? { side: isForward ? endSide : startSide },
    c.toPort ?? { side: isForward ? startSide : endSide },
  ];
}

// How far a connector from a node to itself stands off the node.
export function loopDepth(spacing: PlacerSpacing): number {
  return spacing.minEndSegment + spacing.cornerRadius;
}

function loopPoints(r: Rect, side: DiagramSide, depth: number): Pt[] {
  const [start, end] = [0.25, 0.75].map((t) => edgePointOf(r, side, t));
  const out = edgePointOf(grown(r, depth), side, 0.5);
  const off = (p: Pt): Pt =>
    isUpright(side) ? { ...p, x: out.x } : { ...p, y: out.y };
  return [start, off(start), off(end), end];
}

function rectOfPoints(points: Pt[]): Rect {
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}

// What a group draws across the flow before and after what it holds, and the
// least length its label's widest word gives it there, 0 where the label does
// not lie across the flow.
export type GroupRoom = { before: number; after: number; least: number };

type PlacedGroup = DiagramGeometry["groups"][string] & {
  // All it draws: its region, a bracket's depth and its label.
  outer: Rect;
  // What its label draws.
  label?: Rect;
  // What it would draw across the flow with no label wider than its group.
  unwidened: Span;
  room: GroupRoom;
};

// The extent across the flow every group is kept within, the groups as placed
// without one, and what a label is moved clear of: the connectors' points, and
// the boxes and texts it is not moved over.
type GroupLimits = {
  within: Span;
  centred: Record<string, PlacedGroup>;
  lines: Pt[][];
  boxes: Rect[];
};

function labelsOf(groups: Record<string, PlacedGroup>): Rect[] {
  return Object.values(groups).flatMap((g) => g.label ?? []);
}

// Places each group that holds a node the group pad round what it holds, its
// nodes and all that its groups draw. A panel's label takes a header row above
// that and is no wider than the panel, which is widened to its widest word; a
// bracket's lies past its depth on its side, wrapped at the bracket's length,
// or above or below it at its widest word where that is wider. A panel that is
// widened, and a bracket's label, are centred on what the group holds, then
// moved to lie within the limits. A label a connector runs through is moved
// along the header row or the bracket to the nearest place clear of it, past
// the bracket's ends where there is none beside it.
function placeGroups(
  tree: GroupTree,
  nodeRects: Record<string, Rect>,
  axis: Axis,
  measure: LayersMeasure,
  spacing: PlacerSpacing,
  naturalGroups: DiagramGeometry["groups"] | undefined,
  limits: GroupLimits | undefined,
): Record<string, PlacedGroup> {
  const pad = spacing.groupPad;
  const inset = spacing.labelInset;
  const out: Record<string, PlacedGroup> = {};
  for (const { group, nodes, groups, around } of tree.outsideIn.toReversed()) {
    if (nodes.length + groups.length === 0) {
      continue;
    }
    const held = unionRects([
      ...nodes.map((id) => nodeRects[id]),
      ...groups.map((id) => out[id].outer),
    ]);
    const region: Rect = {
      x: held.x - pad,
      y: held.y - pad,
      w: held.w + 2 * pad,
      h: held.h + 2 * pad,
    };
    // The extent across the flow it is kept within, how far a rect is moved to
    // lie in it, and the rect moved so far.
    const within = limits === undefined ? undefined : around.reduce(
      ({ start, size }, g) => {
        const { before, after } = limits.centred[g.id].room;
        return { start: start + before, size: size - before - after };
      },
      limits.within,
    );
    const moveOf = (r: Rect): number => {
      if (within === undefined) {
        return 0;
      }
      const { cross } = fromRect(r, axis);
      return startWithin(cross.start, cross.size, within.start, within.size) -
        cross.start;
    };
    const moved = (r: Rect, by: number, along = axis.cross): Rect =>
      along === "x" ? { ...r, x: r.x + by } : { ...r, y: r.y + by };
    const clearMoveOf = (label: Rect, along: "x" | "y", room: Span) =>
      limits === undefined ? undefined : clearMove(
        label,
        along,
        room,
        limits.lines,
        [...limits.boxes, ...labelsOf(out)],
        spacing.connectorPad,
      );

    const side = sideOf(group, axis);
    const word = group.label === undefined
      ? 0
      : measure.groupLabel(group.label, 0).w;
    let placed: Pick<PlacedGroup, "rect" | "header" | "outer" | "label">;
    let beyond = 0;
    let least = 0;
    if (group.shape === "bracket") {
      const depth = spacing.bracketDepth;
      const outer = bracketExtent(region, side, depth);
      placed = { rect: region, outer };
      beyond = depth;
      if (group.label !== undefined) {
        const upright = isUpright(side);
        const isAcross = side === crossStartSide(axis) ||
          side === crossEndSide(axis);
        const wrapped = isAcross
          ? naturalGroups?.[group.id]?.rect ?? region
          : region;
        const length = upright ? wrapped.h : Math.max(wrapped.w, word);
        const label = measure.groupLabel(group.label, length);
        // As long as the bracket, and longer by what the label reaches past the
        // length it is wrapped at, so under `aligned` it never takes less room
        // along the flow at a squeeze than at squeeze 1.
        const labelRect = rectBeside(
          region,
          side,
          depth + inset,
          upright
            ? { w: label.w, h: region.h + Math.max(0, label.h - wrapped.h) }
            : { w: region.w + Math.max(0, label.w - wrapped.w), h: label.h },
        );
        const by = moveOf(labelRect);
        const header = moved(
          rectBeside(
            region,
            side,
            depth,
            upright
              ? { w: inset + label.w, h: length }
              : { w: length, h: inset + label.h },
          ),
          by,
        );
        const drawn = moved(rectBeside(region, side, depth + inset, label), by);
        const along = upright ? "y" : "x";
        const beside = spanAlong(region, along);
        const past = {
          start: beside.start - drawn[upright ? "h" : "w"],
          size: beside.size + 2 * drawn[upright ? "h" : "w"],
        };
        const clear = clearMoveOf(drawn, along, beside) ??
          clearMoveOf(
            drawn,
            along,
            along === axis.cross && within !== undefined
              ? overlapOf(past, within)
              : past,
          ) ?? 0;
        placed.header = moved(header, clear, along);
        placed.label = moved(drawn, clear, along);
        placed.outer = unionRects([outer, moved(labelRect, by), placed.label]);
        beyond += inset + (upright ? label.w : label.h);
        least = upright ? 0 : word;
      }
    } else if (group.label === undefined) {
      placed = { rect: region, outer: region };
    } else {
      least = word + 2 * inset;
      const w = Math.max(region.w, least);
      const label = measure.groupLabel(group.label, w - 2 * inset);
      beyond = label.h + 2 * inset;
      const centred = {
        x: region.x - (w - region.w) / 2,
        y: region.y - beyond,
        w,
        h: region.h + beyond,
      };
      const rect = moved(centred, moveOf(centred));
      const drawn = { ...label, x: rect.x + inset, y: rect.y + inset };
      const clear = clearMoveOf(drawn, "x", {
        start: drawn.x,
        size: w - 2 * inset,
      }) ?? 0;
      placed = {
        rect,
        header: { x: rect.x + clear, y: rect.y, w: w - clear, h: beyond },
        outer: rect,
        label: moved(drawn, clear, "x"),
      };
    }
    const room: GroupRoom = {
      before: pad + (side === crossStartSide(axis) ? beyond : 0),
      after: pad + (side === crossEndSide(axis) ? beyond : 0),
      least: axis.cross === "x" ? least : 0,
    };
    const { start, size } = unionSpans([
      ...nodes.map((id) => fromRect(nodeRects[id], axis).cross),
      ...groups.map((id) => out[id].unwidened),
    ]);
    out[group.id] = {
      ...placed,
      room,
      unwidened: {
        start: start - room.before,
        size: size + room.before + room.after,
      },
    };
  }
  return out;
}

// How far a label is moved along `along` to the nearest place in `room` where
// no line comes within `pad` of it and it covers none of the boxes: 0 where no
// line does where it is, undefined where there is no such place.
function clearMove(
  label: Rect,
  along: "x" | "y",
  room: Span,
  lines: Pt[][],
  boxes: Rect[],
  pad: number,
): number | undefined {
  if (!lines.some((line) => runsThrough(line, grown(label, pad)))) {
    return 0;
  }
  const { start, size } = spanAlong(label, along);
  const across = along === "x" ? "y" : "x";
  const strip = spanAlong(grown(label, pad), across);
  // Where the label may not start, as open spans.
  const taken = [
    ...lines.flatMap((line) =>
      line.slice(1).flatMap((b, i) => {
        const a = line[i];
        const part = shareWithin(
          a[across],
          b[across],
          strip.start,
          strip.start + strip.size,
        );
        if (part === undefined) {
          return [];
        }
        const ends = part.map((t) => a[along] + (b[along] - a[along]) * t);
        return [{
          from: Math.min(...ends) - pad - size,
          to: Math.max(...ends) + pad,
        }];
      })
    ),
    ...boxes.flatMap((box) => {
      const { start: from, size: length } = spanAlong(box, along);
      return isApart(spanAlong(box, across), spanAlong(label, across))
        ? []
        : [{ from: from - size, to: from + length }];
    }),
  ];
  const clear = [room.start, ...taken.flatMap(({ from, to }) => [from, to])]
    .filter((at) =>
      at >= room.start && at <= room.start + room.size - size &&
      taken.every(({ from, to }) => at <= from || at >= to)
    )
    .map((at) => at - start)
    .sort((a, b) => Math.abs(a) - Math.abs(b));
  return clear[0];
}

function spanAlong(r: Rect, along: "x" | "y"): Span {
  return along === "x" ? { start: r.x, size: r.w } : { start: r.y, size: r.h };
}

function overlapOf(a: Span, b: Span): Span {
  const start = Math.max(a.start, b.start);
  return {
    start,
    size: Math.min(a.start + a.size, b.start + b.size) - start,
  };
}

function isApart(a: Span, b: Span): boolean {
  return overlapOf(a, b).size <= 0;
}

// The width a text wraps in, `width` or its widest word where that is wider,
// and its size there.
export function textRoom(
  measure: LayersMeasure,
  text: string,
  width: number,
): { room: number; w: number; h: number } {
  const room = Math.max(width, measure.text(text, 0).w);
  return { room, ...measure.text(text, room) };
}

// The side of the first layer a text at a column's head is on: above it under
// top-bottom, left of it under left-right.
export function headSideFor(
  orientation: LayersSpec["orientation"],
): DiagramSide {
  return flowStartSide(axisOf(orientation));
}

// A bracket's default side: the cross-axis end (right under top-bottom,
// bottom under left-right).
export function bracketSideFor(
  orientation: LayersSpec["orientation"],
): DiagramSide {
  return crossEndSide(axisOf(orientation));
}

// The side of a group its label is on, a bracket standing on it.
function sideOf(g: DiagramGroup, axis: Axis): DiagramSide {
  return g.shape === "bracket" ? g.side ?? crossEndSide(axis) : "top";
}

function bracketExtent(r: Rect, side: DiagramSide, depth: number): Rect {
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

function isUpright(side: DiagramSide): boolean {
  return side === "left" || side === "right";
}

// Where a length starts so that it lies within a longer one, as near `start`
// as that allows; centred on a shorter one.
function startWithin(
  start: number,
  size: number,
  outerStart: number,
  outerSize: number,
): number {
  return size > outerSize
    ? outerStart + (outerSize - size) / 2
    : Math.min(Math.max(start, outerStart), outerStart + outerSize - size);
}

// A rect of `size` standing `off` from `r` on `side`, centred along it.
function rectBeside(
  r: Rect,
  side: DiagramSide,
  off: number,
  { w, h }: { w: number; h: number },
): Rect {
  const x = r.x + (r.w - w) / 2;
  const y = r.y + (r.h - h) / 2;
  switch (side) {
    case "right":
      return { x: r.x + r.w + off, y, w, h };
    case "left":
      return { x: r.x - off - w, y, w, h };
    case "bottom":
      return { x, y: r.y + r.h + off, w, h };
    case "top":
      return { x, y: r.y - off - h, w, h };
  }
}
