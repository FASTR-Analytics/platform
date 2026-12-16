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
  DiagramInputs,
  DiagramLayout,
  DiagramNode,
  DiagramText,
  GridPt,
  MeasuredDiagram,
} from "./types.ts";
export { DiagramBuilder } from "./builder.ts";
export type {
  DiagramArrowOptions,
  DiagramBoxItem,
  DiagramBoxOptions,
  DiagramBracketOptions,
  DiagramConnectOptions,
  DiagramCustomOptions,
  DiagramDataOptions,
  DiagramPanelOptions,
  DiagramPillOptions,
  DiagramRectOptions,
  DiagramTextOptions,
} from "./builder.ts";
export {
  isMeasuredDiagram,
  renderDiagramTransitionFrame,
} from "./transition_frame.ts";
export { DiagramRenderer } from "./diagram_renderer.ts";
export { placeDiagram } from "./placer.ts";
export type { PlacedLayout, PlacerMeasure, PlacerSpacing } from "./placer.ts";
