// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type {
  Constraints,
  DiagramBoxContent,
  DiagramConnectorHeads,
  DiagramNodeInfo,
  DiagramSide,
  FigureInputsBase,
  FigureOverflowCause,
  LayoutOptions,
  MeasuredFigureBase,
  PathSpec,
  PlacedScene,
  Primitive,
  Rect,
  RectCoordsDims,
  RenderContext,
  Scene,
} from "./deps.ts";
import type { DiagramBuilderOf } from "./builder.ts";

// A diagram is built by code, through the builder, or laid out from `data`,
// never both, since the renderer would draw one form and drop the other.
// A built diagram's declared `frame` is the scene's canvas, from the origin:
// `frame.w` fixes the width the scene is built at, and `frame.h` the height,
// so an element left out moves nothing; without `h` the height reaches the
// content's bottom. A shape drawn past it is drawn whole, and overflows where
// it reaches past the figure's rect. Without `frame` the scene is built at the
// content width and its frame spans its content on every side.
// The inputs of the figures a diagram embeds are a union that holds the
// diagram's own, which TypeScript accepts only where the recursion runs through
// the builder's class, so the builder is the parameter here and in
// MeasuredDiagramOf, and the figure renderer fixes it.
export type DiagramInputsOf<TBuilder> =
  & FigureInputsBase
  & { figureType: "diagram" }
  & (
    | {
      build: (s: TBuilder) => void;
      frame?: { w: number; h?: number };
      data?: never;
      customNode?: never;
    }
    | {
      data: DiagramData;
      customNode?: DiagramCustomNode<
        TBuilder extends DiagramBuilderOf<infer TFigure> ? TFigure : never
      >;
      build?: never;
      frame?: never;
    }
  );

// `diagram` is the diagram's scene as measured, before lowering, the figures it
// embeds in it, and the affine that places it in the figure's DU: the shrink
// factor, and the point of the body rect its origin lands on. The figure's own
// `scene` holds that scene lowered, and its `bodyOverflowCauses` are the causes
// of the figures it embeds, each wrapped as an "element" cause.
export type MeasuredDiagramOf<TBuilder> =
  & MeasuredFigureBase<DiagramInputsOf<TBuilder>>
  & { diagram: PlacedScene };

// Measures a figure a diagram embeds, which the figure renderer alone can: into
// bounds whose corner is the origin, at the cumulative scale it is drawn at.
// `minFontSize` is the diagram's font floor, a size as drawn, so unscaled,
// which a figure takes unless its own autofit names one or is off.
export type EmbeddedFigureMeasure<TFigure> = (
  rc: RenderContext,
  bounds: RectCoordsDims,
  inputs: TFigure,
  scale: number,
  minFontSize: number,
) => { scene: Scene; overflowCauses: FigureOverflowCause[] };

// `placed` lays nodes out from authored layer and column positions: the flow
// axis is y under top-bottom and x under left-right, a node's cross-axis
// centre is `col × pitch.col`, and consecutive layers are `pitch.row` apart, or
// further where what is drawn in the gap needs it.
// `layered` runs the vizgraph engine (left-right only). `aligned` sizes each
// node to its text and places it across the flow aligned with the nodes it
// connects to, one placement list (an inner list of `layerPlacementOrder`,
// every layer in ascending order where it is missing) at a time, squeezing a
// list that does not fit across the flow down to its nodes' widest words;
// consecutive layers are `layerGap` apart, or further as under `placed`, and a
// layer's nodes `nodeGap`.
export type DiagramLayout =
  | {
    kind: "placed";
    orientation: "top-bottom" | "left-right";
    pitch: { col: number; row: number };
    nodeWidth: number;
  }
  | {
    kind: "layered";
    options?: Omit<
      LayoutOptions,
      "prior" | "fit" | "measureNode" | "minEndSegment"
    >;
    constraints?: Constraints;
  }
  | {
    kind: "aligned";
    orientation: "top-bottom" | "left-right";
    layerGap: number;
    nodeGap: number;
    layerPlacementOrder?: number[][];
  };

// A point on the placed grid: `col` as a node's, `row` in layer numbers,
// where a whole layer number is that layer's centre and a half is the middle
// of the gap after it.
export type GridPt = { col: number; row: number };

// Every field but `id` and `content` is optional: each layout defaults what
// it reads and ignores the rest. `size` is the full outer box and is
// authoritative, never squeezed; otherwise a node's height (placed) or both
// dimensions (layered, aligned) come from its measured content. `placed` and
// `aligned` put a node without a layer in the first layer, the lowest any
// node has; `placed` puts a node without a column in the column after the
// previous node of its layer (`nodeColumns`); the engine ranks a node without
// a layer itself and ignores `col`. Under `aligned`, `seq` is the node's
// place in its layer (0 when missing), the nodes of one layer sharing a
// `seq` moving as one, and `extraGapBefore` the room added before a node of
// a placement list's first layer, or before the first of nodes that have no
// connector to a node placed before them.
export type DiagramNode = {
  id: string;
  content: DiagramBoxContent;
  layer?: number;
  col?: number;
  seq?: number;
  extraGapBefore?: number;
  size?: { w: number; h: number };
  bandId?: string;
  groupId?: string;
};

// Where a connector meets a node: a side and a position along it from the
// side's start (left for top and bottom, top for left and right), 0.5 by
// default; or the node's centre, the connector aimed at it and cut where it
// leaves the node.
export type DiagramPort = { side: DiagramSide; t?: number } | "center";

// `route`, `fromPort` and `toPort` are `placed`'s and `aligned`'s, a missing
// port the centre of the side that faces along the connector's way
// (`connectorPorts`), `via` drawn straight under `aligned`, each led round a
// box, a text or a label it would run through; `heads` every layout's.
// `weight` is the engine's, and under `aligned` weights the mean a node is
// centred on, 1 when missing, 0 leaving the connector out. `thickness` is
// the drawn stroke and, under the engine, the edge's occupancy.
export type DiagramConnector = {
  id?: string;
  from: string;
  to: string;
  fromPort?: DiagramPort;
  toPort?: DiagramPort;
  route?: "straight" | "elbow" | { via: GridPt[] };
  heads?: DiagramConnectorHeads;
  label?: string;
  weight?: number;
  thickness?: number;
};

export type DiagramBand = { id: string; label?: string; minSize?: number };

// `shape` is the drawn region: "panel" and "bracket" over the members'
// bounding rect, "hug" the engine's edge-hug ring, "rect" the engine's zone
// rectangle. `folded`, `span`, `zone` and `coherent` are the engine's.
export type DiagramGroup = {
  id: string;
  label?: string;
  parentId?: string;
  shape?: "panel" | "bracket" | "hug" | "rect";
  side?: DiagramSide;
  folded?: boolean;
  span?: boolean;
  zone?: boolean;
  coherent?: boolean;
};

export type DiagramText = {
  id: string;
  text: string;
  at: { node: string; side: DiagramSide } | { col: number; row: "head" };
};

export type DiagramData = {
  layout: DiagramLayout;
  nodes: DiagramNode[];
  connectors: DiagramConnector[];
  bands?: DiagramBand[];
  groups?: DiagramGroup[];
  texts?: DiagramText[];
};

// A node drawn by the caller. `measure` claims a node by returning its outer
// box at `maxWidth`, in DU (undefined leaves it a default box); it is the
// measurer for the node verbatim under the engine and `aligned` (pure, tight,
// probed at 0 and Infinity), and whether it claims a node must not depend on
// `maxWidth`. `draw` draws the claimed node, chrome included, as a custom draw
// does: in DU, into a rect of the node's box whose corner is the origin.
// `figure` claims a node by returning a figure, which is embedded in the node's
// box as the builder's `figure` embeds one, in place of `draw`; a figure states
// no size, so `measure` gives that box too.
export type DiagramCustomNode<TFigure> = {
  measure: (
    rc: RenderContext,
    info: DiagramNodeInfo,
    maxWidth: number,
  ) => { w: number; h: number } | undefined;
  draw: (
    rc: RenderContext,
    info: DiagramNodeInfo,
    rect: RectCoordsDims,
  ) => Primitive[];
  figure?: (info: DiagramNodeInfo) => TFigure | undefined;
};

// Where a layout put everything, in frame DU at scale 1; the adapter turns
// it and the data into elements. A band's or a group's `header` is the row
// its layout reserved for the label, a bracket's the room past its depth; a
// folded group is a node.
export type DiagramGeometry = {
  frame: { w: number; h: number };
  nodes: Record<string, Rect>;
  connectors: Record<string, PathSpec>;
  bands: Record<string, { rect: Rect; header?: Rect }>;
  groups: Record<string, { rect: Rect; outline?: PathSpec[]; header?: Rect }>;
  texts: Record<string, Rect>;
};
