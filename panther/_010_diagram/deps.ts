// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

export type { ColorKeyOrString } from "../_001_color/mod.ts";
export { getAdjustedText } from "../_001_font/mod.ts";
export type {
  TextAdjustmentOptions,
  TextInfoUnkeyed,
} from "../_001_font/mod.ts";
export {
  affineRect,
  boundsOfPoints,
  composeAffines,
  isOverflow,
  Padding,
  pullBack,
  RectCoordsDims,
  unionRects,
} from "../_001_geometry/mod.ts";
export type {
  Affine,
  AlignH,
  AlignV,
  PaddingOptions,
  PathSpec,
  Pt,
  Rect,
} from "../_001_geometry/mod.ts";
export type { PhaseProgress } from "../_001_motion/mod.ts";
export {
  buildItem,
  DIAGRAM_BAND_DIMENSION,
  DIAGRAM_CONNECTOR_DIMENSION,
  DIAGRAM_GROUP_DIMENSION,
  DIAGRAM_NODE_DIMENSION,
  DIAGRAM_TEXT_DIMENSION,
  withPaintedBounds,
  Z_INDEX,
} from "../_001_render_system/mod.ts";
export type {
  DiagramBadgeStyle,
  DiagramBoxContent,
  DiagramBoxStyle,
  DiagramConnectorHeads,
  DiagramNodeInfo,
  DiagramRegionPrimitive,
  DiagramSide,
  FigureOverflowCause,
  Measured,
  MeasuredText,
  Primitive,
  PrimitiveItem,
  RenderContext,
  Renderer,
  ShapeImagePrimitive,
  SizeConstraints,
} from "../_001_render_system/mod.ts";
export { CustomFigureStyle } from "../_003_figure_style/mod.ts";
export type {
  MergedDiagramChromeOverrides,
  MergedDiagramRegionChrome,
  MergedDiagramStyle,
} from "../_003_figure_style/mod.ts";
export {
  boxHeightAt,
  elementExtent,
  elementIdentityKey,
  elementKey,
  findOptimalScale,
  isSubScene,
  lowerScene,
  lowerTransitionFrame,
  measureDiagramBox,
  measureDiagramConnector,
  measureDiagramRegion,
  measureDiagramText,
  memoizeByScale,
  rectHolding,
  settleMinWidth,
  TEXT_WIDTH_EPS,
  translateElement,
} from "../_006_scene/mod.ts";
export type {
  CustomDraw,
  PlacedScene,
  Scene,
  SceneElement,
  SubScene,
  TransitionFrame,
  TransitionSide,
} from "../_006_scene/mod.ts";
export {
  buildFigureScene,
  defineFigureRenderer,
  estimateMinSurroundsWidth,
  generateSurroundsPrimitives,
  getBodyPlacement,
  measureFigure,
  measureSurrounds,
  renderFigure,
  resolveFigureAutofitOptions,
  resolveFigureFloorScale,
} from "../_007_figure_core/mod.ts";
export type {
  FigureInputsBase,
  MeasuredFigureBase,
  MeasuredSurrounds,
  SurroundsMinWidth,
} from "../_007_figure_core/mod.ts";
export { DEFAULT_SPACING, layout } from "../_009_vizgraph/mod.ts";
export type {
  Constraints,
  Geometry,
  GraphModel,
  LayoutOptions,
  NodeMeasurer,
  Spacing,
} from "../_009_vizgraph/mod.ts";
