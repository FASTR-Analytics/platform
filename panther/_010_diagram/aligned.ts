// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type { DiagramSide } from "./deps.ts";
import type {
  DiagramData,
  DiagramGeometry,
  DiagramGroup,
  DiagramLayout,
  DiagramNode,
  DiagramPort,
} from "./types.ts";
import {
  bracketSideFor,
  connectorPorts,
  firstLayer,
  loopDepth,
  placeLayers,
  textRoom,
} from "./placer.ts";
import type {
  GroupRoom,
  LayerNode,
  LayersMeasure,
  LayersSpec,
  PlacerSpacing,
} from "./placer.ts";
import { groupTree } from "./_internal/groups.ts";
import type { GroupTree } from "./_internal/groups.ts";

export type AlignedLayout = Extract<DiagramLayout, { kind: "aligned" }>;

// What the aligned layout measures through, in frame DU at scale 1.
export type AlignedMeasure = LayersMeasure & {
  // A node's outer box at a width: at Infinity its natural width, at 0 its
  // floor width, and at the width it is drawn at its height there.
  nodeBox: (node: DiagramNode, maxW: number) => { w: number; h: number };
};

// Lays a diagram out by its nodes' alignment across the flow, a node without
// a layer in the first layer. Each placement list is aligned on its own, its
// first layer in order and each later layer with what the list placed before
// it. Its extent is what the layering draws from its nodes across the flow,
// and it is squeezed, down to the squeeze at which every node is at its
// floor width, until its extent fits `fitW` less the room bands take; the
// lists are centred on the widest by their extents, and the layering does
// the rest. The floor is the fit width from which the frame is within it: the
// widest list's extent at its floor squeeze, or a group at its label's widest
// word where that is wider, and the room bands take; a connector led round the
// outside of that list reaches past it, as the frame at fit width 0 shows. Under
// left-right the cross
// axis is vertical, which no fit width squeezes, so `fitW` is not read and the
// floor is the frame's width.
export function alignDiagram(
  data: DiagramData,
  layout: AlignedLayout,
  measure: AlignedMeasure,
  spacing: PlacerSpacing,
  fitW: number,
): { geometry: DiagramGeometry; floor: number } {
  const tree = groupTree(data);
  const roomless = contextOf(data, layout, measure, spacing);
  const lists = placementLists(layout, [...roomless.layerNodes.keys()]).map((
    list,
  ) => arrangementOf(roomless, list));
  // The layering at each list's squeeze, its frame holding across the flow
  // the extent of the widest list, on which the others are centred.
  const layoutAt = (
    ctx: Context,
    squeezes: number[],
    natural?: LayersSpec["natural"],
  ) => {
    const { nodes, widest } = layerNodesAt(
      ctx,
      lists,
      squeezes,
      layout,
      measure,
    );
    return placeLayers(
      data,
      {
        orientation: layout.orientation,
        layerGap: layout.layerGap,
        nodes,
        crossExtent: { start: 0, end: widest },
        natural,
      },
      measure,
      spacing,
    );
  };
  // A layering at squeeze 1 with no room for the groups sets the room each
  // takes across the flow, a bracket's label there wrapped at the bracket's
  // length in it at every squeeze. One with that room sets the room bands take,
  // widest at squeeze 1, where the layers and the gaps between them are
  // shortest, so a band's label wraps into the most lines.
  const unsqueezed = lists.map(() => 1);
  const sizing = layoutAt(roomless, unsqueezed);
  const rooms = sizing.groupRooms;
  const ctx: Context = {
    ...roomless,
    groups: nodeGroups(
      tree,
      roomless.layerNodes,
      rooms,
      bracketSideFor(layout.orientation),
    ),
  };
  const natural = Object.keys(rooms).length === 0
    ? sizing
    : layoutAt(ctx, unsqueezed, sizing);
  if (layout.orientation === "left-right") {
    return { geometry: natural, floor: natural.frame.w };
  }
  const layoutWithin = (listsW: number): DiagramGeometry => {
    const squeezes = lists.map((list) => squeezeOf(ctx, list, listsW));
    const geometry = squeezes.every((s) => s === 1)
      ? natural
      : layoutAt(ctx, squeezes, {
        groups: sizing.groups,
        halfGaps: natural.halfGaps,
      });
    // A connector led round the outside of the widest list takes room beside
    // it, which is known only once it is laid out.
    const over = Math.min(geometry.wayRoom, geometry.frame.w - fitW);
    const isAtFloor = squeezes.every((s, i) => s <= lists[i].floorSqueeze);
    return over <= TIE || isAtFloor ? geometry : layoutWithin(listsW - over);
  };
  const geometry = layoutWithin(fitW - natural.bandRoom);
  const floors = lists.map((list) => {
    const s = list.floorSqueeze;
    const at = new Choices(s);
    const { left, right } = extentOf(ctx, alignList(ctx, list, at), at);
    return valueAt(right, s) - valueAt(left, s);
  });
  const words = tree.outsideIn
    .filter(({ group }) => rooms[group.id] !== undefined)
    .map(({ group, around }) =>
      around.reduce(
        (w, { id }) => w + rooms[id].before + rooms[id].after,
        rooms[group.id].least,
      )
    );
  return {
    geometry,
    floor: Math.max(0, ...floors, ...words) + natural.bandRoom,
  };
}

// A length across the flow as a function of the squeeze s:
// `fixed + squeezed × s`.
type Length = { fixed: number; squeezed: number };

const ZERO: Length = { fixed: 0, squeezed: 0 };

function plus(...xs: Length[]): Length {
  let fixed = 0;
  let squeezed = 0;
  for (const x of xs) {
    fixed += x.fixed;
    squeezed += x.squeezed;
  }
  return { fixed, squeezed };
}

function times(x: Length, k: number): Length {
  return { fixed: x.fixed * k, squeezed: x.squeezed * k };
}

function valueAt(x: Length, s: number): number {
  return x.fixed + x.squeezed * s;
}

// Two lengths closer than this at a squeeze are taken as equal there: a
// piece starts at a crossing worked out in floating point, where the two
// agree only to rounding.
const TIE = 1e-9;

// The choices between lengths made at squeeze `s`, each the one that holds
// just below it, so every length worked out through them is one Length from
// `s` down to `heldDownTo`, where the first of them turns over.
class Choices {
  heldDownTo = Number.NEGATIVE_INFINITY;
  constructor(readonly s: number) {}

  larger(x: Length, y: Length): Length {
    const d = valueAt(x, this.s) - valueAt(y, this.s);
    const [hi, lo] = d > TIE || (d >= -TIE && x.squeezed <= y.squeezed)
      ? [x, y]
      : [y, x];
    const closing = hi.squeezed - lo.squeezed;
    if (closing > 0) {
      const crossing = (lo.fixed - hi.fixed) / closing;
      if (crossing < this.s) {
        this.heldDownTo = Math.max(this.heldDownTo, crossing);
      }
    }
    return hi;
  }

  smaller(x: Length, y: Length): Length {
    return times(this.larger(times(x, -1), times(y, -1)), -1);
  }
}

// A node's length across the flow: a sized node's, or under left-right its
// height at its natural width, at every squeeze; otherwise its natural width
// times the squeeze, no less than its floor width.
type CrossSize = { fixed: number } | { natural: number; floor: number };

// A connector of weight above 0 as seen from one of its nodes, `isFrom`
// where that node is its `from`.
type Link = { other: string; weight: number; isFrom: boolean };

type Context = {
  nodeGap: number;
  groupPad: number;
  connectorPad: number;
  // Each layer's nodes in order of seq, then of the data, by layer in
  // ascending order.
  layerNodes: Map<number, DiagramNode[]>;
  cross: Map<string, CrossSize>;
  links: Map<string, Link[]>;
  // What is drawn past each node beside its groups.
  beside: Map<string, Past>;
  // The pad round each connector end's aim on each node.
  ends: Map<string, Past>;
  // The groups each node lies in, innermost first, none until the room each
  // takes is known.
  groups: Map<string, NodeGroup[]>;
};

// A group a node lies in: the room it takes across the flow, whether the node is
// its layer's only one in it, and which way across the flow a bracket's label
// is from it, where it is.
type NodeGroup = {
  id: string;
  isBracket: boolean;
  isAlone: boolean;
  room: GroupRoom;
  labelIs: "before" | "after" | undefined;
};

function nodeGroups(
  tree: GroupTree,
  layerNodes: Context["layerNodes"],
  rooms: Record<string, GroupRoom>,
  endSide: DiagramSide,
): Context["groups"] {
  const labelIs = ({ shape, side = endSide, label }: DiagramGroup) =>
    shape !== "bracket" || label === undefined
      ? undefined
      : side === endSide
      ? "after"
      : side === (endSide === "right" ? "left" : "top")
      ? "before"
      : undefined;
  const out: Context["groups"] = new Map();
  for (const nodes of layerNodes.values()) {
    const held = new Map<string, number>();
    for (const n of nodes) {
      for (const { id } of tree.ofNode.get(n.id)!) {
        held.set(id, (held.get(id) ?? 0) + 1);
      }
    }
    for (const n of nodes) {
      out.set(
        n.id,
        tree.ofNode.get(n.id)!.map((g) => ({
          id: g.id,
          isBracket: g.shape === "bracket",
          isAlone: held.get(g.id) === 1,
          room: rooms[g.id],
          labelIs: labelIs(g),
        })),
      );
    }
  }
  return out;
}

function contextOf(
  data: DiagramData,
  layout: AlignedLayout,
  measure: AlignedMeasure,
  spacing: PlacerSpacing,
): Context {
  const first = firstLayer(data.nodes);
  const byLayer = new Map<number, DiagramNode[]>();
  const cross = new Map<string, CrossSize>();
  const links = new Map<string, Link[]>();
  for (const n of data.nodes) {
    const layer = n.layer ?? first;
    const inLayer = byLayer.get(layer);
    if (inLayer === undefined) {
      byLayer.set(layer, [n]);
    } else {
      inLayer.push(n);
    }
    links.set(n.id, []);
    if (n.size !== undefined) {
      cross.set(n.id, {
        fixed: layout.orientation === "top-bottom" ? n.size.w : n.size.h,
      });
    } else if (layout.orientation === "left-right") {
      cross.set(n.id, { fixed: measure.nodeBox(n, Infinity).h });
    } else {
      cross.set(n.id, {
        natural: measure.nodeBox(n, Infinity).w,
        floor: measure.nodeBox(n, 0).w,
      });
    }
  }
  for (const c of data.connectors) {
    const weight = c.weight ?? 1;
    const from = links.get(c.from);
    const to = links.get(c.to);
    if (weight <= 0 || from === undefined || to === undefined) {
      continue;
    }
    from.push({ other: c.to, weight, isFrom: true });
    to.push({ other: c.from, weight, isFrom: false });
  }
  const layerNodes = new Map(
    [...byLayer.keys()].sort((a, b) => a - b).map((layer) => [
      layer,
      byLayer.get(layer)!.sort((a, b) => (a.seq ?? 0) - (b.seq ?? 0)),
    ]),
  );
  return {
    nodeGap: layout.nodeGap,
    groupPad: spacing.groupPad,
    connectorPad: spacing.connectorPad,
    layerNodes,
    cross,
    links,
    ...pastNodes(data, layout, measure, spacing, layerNodes),
    groups: new Map(),
  };
}

// The placement lists: `layerPlacementOrder`'s, each holding the layers that
// hold a node and no earlier list holds, then one more of the layers no list
// holds, in ascending order; a list left empty is dropped. Without
// `layerPlacementOrder`, one list of every layer in ascending order.
function placementLists(layout: AlignedLayout, layers: number[]): number[][] {
  const holding = new Set(layers);
  const taken = new Set<number>();
  const lists: number[][] = [];
  for (const listed of [...layout.layerPlacementOrder ?? [], layers]) {
    const list: number[] = [];
    for (const layer of listed) {
      if (holding.has(layer) && !taken.has(layer)) {
        taken.add(layer);
        list.push(layer);
      }
    }
    if (list.length > 0) {
      lists.push(list);
    }
  }
  return lists;
}

// How far something is drawn past a node's edge across the flow: `byWidth`
// of the node's size there, and `by` further.
type Reach = { byWidth: number; by: number };

// What is drawn past a node before it across the flow and after it (left and
// right under top-bottom, top and bottom under left-right).
type Past = { before: Reach[]; after: Reach[] };

// What the layering draws past each node across the flow, by id, beside its
// groups. `beside` is a text beside it, as wide as the node or its widest word
// under top-bottom and as tall as it is at that width under left-right, what a
// text before or after it along the flow reaches past it across the flow, and a
// connector from it to itself. `ends` is the connector pad round each connector end's aim
// on it, its port's point or the centre. A side port's end and an elbow's end
// at a centre port lie at the aim. A straight connector's end at a centre port
// lies between the aim and the other end's aim, which the other node's reaches
// hold, so its pad lies within the lists' extents wherever another list's
// offset puts that end.
function pastNodes(
  data: DiagramData,
  layout: AlignedLayout,
  measure: AlignedMeasure,
  spacing: PlacerSpacing,
  layerNodes: Context["layerNodes"],
): { beside: Map<string, Past>; ends: Map<string, Past> } {
  const topBottom = layout.orientation === "top-bottom";
  const [startSide, endSide]: DiagramSide[] = topBottom
    ? ["left", "right"]
    : ["top", "bottom"];
  const beside = new Map<string, Past>();
  const ends = new Map<string, Past>();
  const places = new Map<string, { layer: number; index: number }>();
  for (const [layer, nodes] of layerNodes) {
    nodes.forEach((n, index) => {
      beside.set(n.id, { before: [], after: [] });
      ends.set(n.id, { before: [], after: [] });
      places.set(n.id, { layer, index });
    });
  }

  const nodeById = new Map(data.nodes.map((n) => [n.id, n]));
  for (const t of data.texts ?? []) {
    if (!("node" in t.at) || !nodeById.has(t.at.node)) {
      continue;
    }
    const { node, side } = t.at;
    const { before, after } = beside.get(node)!;
    const across = topBottom
      ? measure.text(t.text, 0).w
      : textRoom(measure, t.text, flowSizeOf(nodeById.get(node)!, measure)).h;
    if (side !== startSide && side !== endSide) {
      const overhang = { byWidth: -0.5, by: across / 2 };
      before.push(overhang);
      after.push(overhang);
      continue;
    }
    const past = side === startSide ? before : after;
    past.push({ byWidth: 0, by: spacing.textGap + across });
    if (topBottom) {
      past.push({ byWidth: 1, by: spacing.textGap });
    }
  }

  const pad = spacing.connectorPad;
  const endAt = (id: string, port: DiagramPort) => {
    const t = port === "center"
      ? 0.5
      : port.side === startSide
      ? 0
      : port.side === endSide
      ? 1
      : port.t ?? 0.5;
    const { before, after } = ends.get(id)!;
    before.push({ byWidth: -t, by: pad });
    after.push({ byWidth: t - 1, by: pad });
  };
  for (const c of data.connectors) {
    const from = places.get(c.from);
    const to = places.get(c.to);
    if (from === undefined || to === undefined) {
      continue;
    }
    if (c.from === c.to) {
      beside.get(c.from)!.after.push({
        byWidth: 0,
        by: loopDepth(spacing) + pad,
      });
      continue;
    }
    const [fromPort, toPort] = connectorPorts(
      c,
      layout.orientation,
      to.layer - from.layer,
      to.index > from.index,
      false,
    );
    endAt(c.from, fromPort);
    endAt(c.to, toPort);
  }
  return { beside, ends };
}

// How far `reaches` go past a node `width` wide, no less than `least`.
function furthest(
  reaches: Reach[],
  width: Length,
  at: Choices,
  least: Length,
): Length {
  return reaches.reduce(
    (far, { byWidth, by }) =>
      at.larger(
        far,
        plus(times(width, byWidth), { fixed: by, squeezed: 0 }),
      ),
    least,
  );
}

// How far what is drawn with a node goes past it across the flow: the groups
// given, innermost first, each outside the last, and what lies beside it. A
// panel in which it is its layer's only node is as wide there as its label
// needs; a bracket's label stands clear of the layer, so it is counted only
// where `holdsBracketLabels` says another may lie next to it.
function drawnPast(
  ctx: Context,
  id: string,
  width: Length,
  at: Choices,
  groups: NodeGroup[],
  holdsBracketLabels: boolean,
): { before: Length; after: Length } {
  let before = ZERO;
  let after = ZERO;
  for (const { room, isBracket, isAlone } of groups) {
    before = plus(before, { fixed: room.before, squeezed: 0 });
    after = plus(after, { fixed: room.after, squeezed: 0 });
    if (isAlone && (!isBracket || holdsBracketLabels)) {
      const missing = plus(
        { fixed: room.least, squeezed: 0 },
        times(plus(before, width, after), -1),
      );
      const widening = times(at.larger(missing, ZERO), 0.5);
      before = plus(before, widening);
      after = plus(after, widening);
    }
  }
  const beside = ctx.beside.get(id)!;
  return {
    before: furthest(beside.before, width, at, before),
    after: furthest(beside.after, width, at, after),
  };
}

// The gap between two neighbours of a layer: the node gap, between what is
// drawn past each toward the other, the pads of the groups the other is not in
// lying within it, and no less than the connector pad past a text or a label, so
// a connector has room between it and the other node.
function gapBetween(
  ctx: Context,
  a: { id: string; width: Length },
  b: { id: string; width: Length },
  at: Choices,
): Length {
  const aGroups = ctx.groups.get(a.id) ?? [];
  const bGroups = ctx.groups.get(b.id) ?? [];
  const without = (groups: NodeGroup[], others: NodeGroup[]) =>
    groups.filter((g) => others.every((o) => o.id !== g.id));
  const aOwn = without(aGroups, bGroups);
  const bOwn = without(bGroups, aGroups);
  const areBothGrouped = aOwn.length > 0 && bOwn.length > 0;
  const { after } = drawnPast(ctx, a.id, a.width, at, aOwn, areBothGrouped);
  const { before } = drawnPast(ctx, b.id, b.width, at, bOwn, areBothGrouped);
  const isPastText = ctx.beside.get(a.id)!.after.length > 0 ||
    ctx.beside.get(b.id)!.before.length > 0 ||
    aOwn.some((g) => g.labelIs === "after") ||
    bOwn.some((g) => g.labelIs === "before");
  const beyondPads = at.larger({
    fixed: -(aOwn.length + bOwn.length) * ctx.groupPad,
    squeezed: ctx.nodeGap,
  }, { fixed: isPastText ? ctx.connectorPad : 0, squeezed: 0 });
  return plus(after, before, beyondPads);
}

// A node's size along the flow under left-right: its natural width, or its
// size's.
function flowSizeOf(node: DiagramNode, measure: AlignedMeasure): number {
  return node.size?.w ?? measure.nodeBox(node, Infinity).w;
}

type Placement = Map<string, { centre: Length; width: Length }>;

function crossOf(ctx: Context, node: DiagramNode, at: Choices): Length {
  const size = ctx.cross.get(node.id)!;
  return "fixed" in size ? { fixed: size.fixed, squeezed: 0 } : at.larger(
    { fixed: size.floor, squeezed: 0 },
    { fixed: 0, squeezed: size.natural },
  );
}

function extraGapOf(node: DiagramNode): Length {
  return { fixed: 0, squeezed: node.extraGapBefore ?? 0 };
}

// A placement list's arrangement: what its alignment reads that no squeeze
// changes, worked out once.
type Arrangement = {
  layers: number[];
  // The first layer's nodes, in order.
  first: DiagramNode[];
  // Each later layer's ties, in list order.
  later: Tie[][];
  // The squeeze at which every node of the list is at its floor width: the
  // least of its nodes' floor-to-natural ratios, 1 where no node squeezes.
  floorSqueeze: number;
};

// A tie of a later layer: its nodes, side by side in data order; its
// targets, the nodes the list placed before it that it shares a connector of
// weight above 0 with, each with the largest weight among those connectors,
// so a node joined twice counts once; and, where its layer runs into the
// first, the targets and every placed node they reach through such
// connectors from `from` to `to`, passing through placed nodes only, over
// whose span it centres, where otherwise it centres on its targets' weighted
// mean.
type Tie = {
  nodes: DiagramNode[];
  targets: Map<string, number>;
  subtree: string[] | undefined;
};

function arrangementOf(ctx: Context, layers: number[]): Arrangement {
  const first = ctx.layerNodes.get(layers[0])!;
  const firstIds = new Set(first.map((n) => n.id));
  const placed = new Set(firstIds);
  const later = layers.slice(1).map((layer) => {
    const nodes = ctx.layerNodes.get(layer)!;
    const intoFirst = runsIntoFirst(ctx, nodes, firstIds);
    return tiesOf(nodes).map((tieNodes): Tie => {
      const targets = targetsOf(ctx, tieNodes, placed);
      const subtree = intoFirst && targets.size > 0
        ? subtreeOf(ctx, targets, placed)
        : undefined;
      for (const n of tieNodes) {
        placed.add(n.id);
      }
      return { nodes: tieNodes, targets, subtree };
    });
  });
  let floorSqueeze = 1;
  for (const layer of layers) {
    for (const n of ctx.layerNodes.get(layer)!) {
      const size = ctx.cross.get(n.id)!;
      if (!("fixed" in size) && size.natural > 0) {
        floorSqueeze = Math.min(floorSqueeze, size.floor / size.natural);
      }
    }
  }
  return { layers, first, later, floorSqueeze };
}

// A layer's nodes grouped by seq, in order of seq.
function tiesOf(nodes: DiagramNode[]): DiagramNode[][] {
  const ties: DiagramNode[][] = [];
  for (const n of nodes) {
    const last = ties.at(-1);
    if (last !== undefined && (last[0].seq ?? 0) === (n.seq ?? 0)) {
      last.push(n);
    } else {
      ties.push([n]);
    }
  }
  return ties;
}

function runsIntoFirst(
  ctx: Context,
  nodes: DiagramNode[],
  firstIds: Set<string>,
): boolean {
  let into = 0;
  let outOf = 0;
  for (const n of nodes) {
    for (const link of ctx.links.get(n.id)!) {
      if (firstIds.has(link.other)) {
        if (link.isFrom) {
          into++;
        } else {
          outOf++;
        }
      }
    }
  }
  return into > outOf;
}

function targetsOf(
  ctx: Context,
  tie: DiagramNode[],
  placed: Set<string>,
): Map<string, number> {
  const targets = new Map<string, number>();
  for (const n of tie) {
    for (const link of ctx.links.get(n.id)!) {
      if (placed.has(link.other)) {
        targets.set(
          link.other,
          Math.max(targets.get(link.other) ?? 0, link.weight),
        );
      }
    }
  }
  return targets;
}

function subtreeOf(
  ctx: Context,
  targets: Map<string, number>,
  placed: Set<string>,
): string[] {
  const reached = new Set(targets.keys());
  const pending = [...reached];
  while (pending.length > 0) {
    const id = pending.pop()!;
    for (const link of ctx.links.get(id)!) {
      if (link.isFrom && placed.has(link.other) && !reached.has(link.other)) {
        reached.add(link.other);
        pending.push(link.other);
      }
    }
  }
  return [...reached];
}

// One placement list aligned at the squeeze `at` holds: its first layer laid
// from 0, each node after its extra gap; each later layer's ties in order of
// seq, a tie's nodes side by side, centred on its targets or, with none, after
// its layer's right edge; and never less than the gap between two neighbours
// of a layer.
function alignList(ctx: Context, list: Arrangement, at: Choices): Placement {
  const placed: Placement = new Map();
  const sized = (n: DiagramNode) => ({ id: n.id, width: crossOf(ctx, n, at) });
  let last: { id: string; width: Length; end: Length } | undefined;
  for (const n of list.first) {
    const it = sized(n);
    const start = plus(
      last === undefined ? ZERO : plus(last.end, gapBetween(ctx, last, it, at)),
      extraGapOf(n),
    );
    placed.set(n.id, {
      centre: plus(start, times(it.width, 0.5)),
      width: it.width,
    });
    last = { ...it, end: plus(start, it.width) };
  }
  for (const ties of list.later) {
    last = undefined;
    for (const tie of ties) {
      const row = tie.nodes.map(sized);
      // Each node's start from the tie's.
      const starts = [ZERO];
      for (let i = 1; i < row.length; i++) {
        starts.push(plus(
          starts[i - 1],
          row[i - 1].width,
          gapBetween(ctx, row[i - 1], row[i], at),
        ));
      }
      const total = plus(starts.at(-1)!, row.at(-1)!.width);
      const least = last === undefined
        ? undefined
        : plus(last.end, gapBetween(ctx, last, row[0], at));
      let start: Length;
      if (tie.targets.size === 0) {
        start = plus(
          least ?? { fixed: 0, squeezed: ctx.nodeGap },
          extraGapOf(tie.nodes[0]),
        );
      } else {
        const centre = tie.subtree === undefined
          ? weightedMean(tie.targets, placed)
          : spanCentre(tie.subtree.map((id) => placed.get(id)!), at);
        start = plus(centre, times(total, -0.5));
        if (least !== undefined) {
          start = at.larger(start, least);
        }
      }
      row.forEach(({ id, width }, i) => {
        placed.set(id, {
          centre: plus(start, starts[i], times(width, 0.5)),
          width,
        });
      });
      last = { ...row.at(-1)!, end: plus(start, total) };
    }
  }
  return placed;
}

function weightedMean(
  targets: Map<string, number>,
  placed: Placement,
): Length {
  let total = 0;
  const parts: Length[] = [];
  for (const [id, weight] of targets) {
    total += weight;
    parts.push(times(placed.get(id)!.centre, weight));
  }
  return times(plus(...parts), 1 / total);
}

function spanCentre(
  parts: { centre: Length; width: Length }[],
  at: Choices,
): Length {
  const { left, right } = spanOf(parts, at);
  return times(plus(left, right), 0.5);
}

function spanOf(
  parts: { centre: Length; width: Length }[],
  at: Choices,
): { left: Length; right: Length } {
  let left: Length | undefined;
  let right: Length | undefined;
  for (const { centre, width } of parts) {
    const l = plus(centre, times(width, -0.5));
    const r = plus(centre, times(width, 0.5));
    left = left === undefined ? l : at.smaller(left, l);
    right = right === undefined ? r : at.larger(right, r);
  }
  return { left: left!, right: right! };
}

// The list's extent across the flow: from the least to the greatest point
// the layering draws from its nodes.
function extentOf(
  ctx: Context,
  placement: Placement,
  at: Choices,
): { left: Length; right: Length } {
  let left: Length | undefined;
  let right: Length | undefined;
  for (const [id, { centre, width }] of placement) {
    const groups = ctx.groups.get(id) ?? [];
    const past = drawnPast(ctx, id, width, at, groups, false);
    const ends = ctx.ends.get(id)!;
    const before = furthest(ends.before, width, at, past.before);
    const after = furthest(ends.after, width, at, past.after);
    const start = plus(centre, times(width, -0.5), times(before, -1));
    const end = plus(centre, times(width, 0.5), after);
    left = left === undefined ? start : at.smaller(left, start);
    right = right === undefined ? end : at.larger(right, end);
  }
  return { left: left!, right: right! };
}

// The largest squeeze at which the list's extent is no wider than
// `available`, its floor squeeze where none is, found exactly: while no
// choice turns over, the extent's width is one Length, so it is followed
// down from 1 one such piece at a time, which finds the largest squeeze that
// fits even where the width does not rise with the squeeze.
function squeezeOf(
  ctx: Context,
  list: Arrangement,
  available: number,
): number {
  const floor = list.floorSqueeze;
  let s = 1;
  for (;;) {
    const at = new Choices(s);
    const { left, right } = extentOf(ctx, alignList(ctx, list, at), at);
    const width = plus(right, times(left, -1));
    if (valueAt(width, s) <= available) {
      return s;
    }
    const low = Math.max(at.heldDownTo, floor);
    if (width.squeezed > 0) {
      const fits = (available - width.fixed) / width.squeezed;
      if (fits >= low) {
        return fits;
      }
    }
    if (low === floor) {
      return floor;
    }
    s = low;
  }
}

// Each node's layer, outer box and centre across the flow, every list at its
// squeeze and centred across the flow on the widest by its extent, and the
// widest list's extent, from 0 across the flow.
function layerNodesAt(
  ctx: Context,
  lists: Arrangement[],
  squeezes: number[],
  layout: AlignedLayout,
  measure: AlignedMeasure,
): { nodes: Map<string, LayerNode>; widest: number } {
  const aligned = lists.map((list, i) => {
    const s = squeezes[i];
    const at = new Choices(s);
    const placement = alignList(ctx, list, at);
    const nodes = list.layers.flatMap((layer) =>
      ctx.layerNodes.get(layer)!.map((node) => {
        const p = placement.get(node.id)!;
        return {
          node,
          layer,
          centre: valueAt(p.centre, s),
          cross: valueAt(p.width, s),
        };
      })
    );
    const extent = extentOf(ctx, placement, at);
    const left = valueAt(extent.left, s);
    return { nodes, left, width: valueAt(extent.right, s) - left };
  });
  const widest = Math.max(0, ...aligned.map((a) => a.width));
  const out = new Map<string, LayerNode>();
  for (const { nodes, left, width } of aligned) {
    const offset = (widest - width) / 2 - left;
    for (const { node, layer, centre, cross } of nodes) {
      out.set(node.id, {
        layer,
        size: node.size ??
          (layout.orientation === "top-bottom"
            ? { w: cross, h: measure.nodeBox(node, cross).h }
            : { w: measure.nodeBox(node, Infinity).w, h: cross }),
        crossCentre: centre + offset,
      });
    }
  }
  return { nodes: out, widest };
}
