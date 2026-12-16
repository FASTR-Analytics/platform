// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type {
  Constraints,
  CustomDrawing,
  DiagramBoxContent,
  DiagramConnectorHeads,
  DiagramNodeInfo,
  DiagramSide,
  FigureInputsBase,
  FigureOverflowCause,
  LayoutOptions,
  MeasuredFigureBase,
  PathSpec,
  Pt,
  Rect,
  RectCoordsDims,
  RenderContext,
  Scene,
} from "./deps.ts";
import type { DiagramBuilder } from "./builder.ts";

// A diagram is built by code, through the builder, or laid out from `data`,
// never both, since the renderer would draw one form and drop the other.
// A built diagram's declared `frame` is the scene's canvas, from the origin:
// `frame.w` fixes the width the scene is built at, and `frame.h` the height,
// so an element left out moves nothing; without `h` the height reaches the
// content's bottom. A shape drawn past it is drawn whole, and overflows where
// it reaches past the figure's rect. Without `frame` the scene is built at the
// content width and its frame spans its content on every side.
export type DiagramInputs =
  & FigureInputsBase
  & { figureType: "diagram" }
  & (
    | {
      build: (s: DiagramBuilder) => void;
      frame?: { w: number; h?: number };
      data?: never;
      customNode?: never;
    }
    | {
      data: DiagramData;
      customNode?: DiagramCustomNode;
      build?: never;
      frame?: never;
    }
  );

// The shrink factor and the content-rect point the scene's origin maps to are
// what lowering used. Its primitives are its custom elements drawn into the
// lowered scene, then its surrounds'. `customOverflowCauses` are the causes
// its custom elements' draws return, each wrapped as an "element" cause.
export type MeasuredDiagram = MeasuredFigureBase<DiagramInputs> & {
  customOverflowCauses: Extract<FigureOverflowCause, { where: "element" }>[];
  scene: Scene;
  sf: number;
  origin: Pt;
};

// `placed` lays nodes out from authored layer and column positions: the flow
// axis is y under top-bottom and x under left-right, a node's cross-axis
// centre is `col × pitch.col`, and consecutive layers are `pitch.row` apart.
// `layered` runs the vizgraph engine (left-right only).
export type DiagramLayout =
  | {
    kind: "placed";
    orientation: "top-bottom" | "left-right";
    pitch: { col: number; row: number };
    nodeWidth: number;
  }
  | {
    kind: "layered";
    options?: Omit<LayoutOptions, "prior" | "fit" | "measureNode">;
    constraints?: Constraints;
  };

// A point on the placed grid: `col` as a node's, `row` in layer numbers,
// where a whole layer number is that layer's centre and a half is the middle
// of the gap after it.
export type GridPt = { col: number; row: number };

// `size` is the full outer box and is authoritative; otherwise a node's
// height (placed) or both dimensions (layered) come from its measured
// content. The placer needs `layer` and `col`; the engine ranks nodes with
// no layer itself and ignores `col`.
export type DiagramNode = {
  id: string;
  content: DiagramBoxContent;
  layer?: number;
  col?: number;
  seq?: number;
  size?: { w: number; h: number };
  bandId?: string;
  groupId?: string;
};

// `route` and `heads` are the placer's; `weight` the engine's. `thickness`
// is the drawn stroke and, under the engine, the edge's occupancy.
export type DiagramConnector = {
  id?: string;
  from: string;
  to: string;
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
// box at `maxWidth` (undefined leaves it a default box); it runs at scale 1,
// is the engine's measurer for the node verbatim (pure, tight, probed at 0
// and Infinity), and whether it claims a node must not depend on
// `maxWidth`. `draw` paints the claimed node into its lowered rect at the
// figure's shrink factor, chrome included, and returns what a custom
// element's draw does: a node can embed a figure, whose causes it returns.
export type DiagramCustomNode = {
  measure: (
    rc: RenderContext,
    info: DiagramNodeInfo,
    maxWidth: number,
    sf: number,
  ) => { w: number; h: number } | undefined;
  draw: (
    rc: RenderContext,
    info: DiagramNodeInfo,
    rect: RectCoordsDims,
    sf: number,
  ) => CustomDrawing;
};

// Where a layout put everything, in frame DU at scale 1; the adapter turns
// it and the data into elements. A band's or a group's `header` is the row
// its layout reserved for the label; a folded group is a node.
export type DiagramGeometry = {
  frame: { w: number; h: number };
  nodes: Record<string, Rect>;
  connectors: Record<string, PathSpec>;
  bands: Record<string, { rect: Rect; header?: Rect }>;
  groups: Record<string, { rect: Rect; outline?: PathSpec[]; header?: Rect }>;
  texts: Record<string, Rect>;
};
