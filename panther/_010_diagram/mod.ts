// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

export type {
  DiagramBand,
  DiagramConnector,
  DiagramCustomNode,
  DiagramData,
  DiagramGeometry,
  DiagramGroup,
  DiagramInputsOf,
  DiagramLayout,
  DiagramNode,
  DiagramPort,
  DiagramText,
  EmbeddedFigureMeasure,
  GridPt,
  MeasuredDiagramOf,
} from "./types.ts";
export { DiagramBuilderOf } from "./builder.ts";
export type {
  DiagramArrowOptions,
  DiagramBoxItem,
  DiagramBoxOptions,
  DiagramBracketOptions,
  DiagramConnectOptions,
  DiagramCustomOptions,
  DiagramDataOptions,
  DiagramFigureOptions,
  DiagramPanelOptions,
  DiagramPillOptions,
  DiagramRectOptions,
  DiagramTextOptions,
} from "./builder.ts";
export {
  isMeasuredDiagram,
  renderDiagramTransitionFrame,
} from "./transition_frame.ts";
export { defineDiagramRenderer } from "./diagram_renderer.ts";
export { nodeColumns, placeDiagram } from "./placer.ts";
export type { PlacedLayout, PlacerMeasure, PlacerSpacing } from "./placer.ts";
export { alignDiagram } from "./aligned.ts";
export type { AlignedLayout, AlignedMeasure } from "./aligned.ts";
