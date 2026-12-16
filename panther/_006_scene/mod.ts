// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

export {
  computeFloorScale,
  findFitScaleWithFloor,
  findOptimalScale,
  findOptimalScaleForBounds,
  floorOverflowCauses,
  getDiscreteScales,
  memoizeByScale,
  runFitSearch,
  settleMinWidth,
  stepDownPastPlaceCauses,
} from "./fit.ts";
export type {
  FitSearchConfig,
  MembersAlongAxis,
  PlaceOverflowCauses,
} from "./fit.ts";
export {
  renderFigurePrimitives,
  renderPrimitive,
} from "./render_primitives.ts";
export { elementIdentityKey, isCustomElement } from "./types.ts";
export type {
  CustomDraw,
  CustomDrawing,
  CustomElement,
  Scene,
  SceneElement,
} from "./types.ts";
export {
  boxHeightAt,
  measureDiagramBox,
  measureDiagramConnector,
  measureDiagramRegion,
  measureDiagramText,
} from "./measure_elements.ts";
export type {
  DiagramBoxInputs,
  DiagramConnectorInputs,
  DiagramRegionInputs,
  DiagramTextInputs,
} from "./measure_elements.ts";
export {
  elementExtent,
  lowerScene,
  placeElement,
  rectHolding,
} from "./lower.ts";
export { drawCustomElements } from "./custom_elements.ts";
export { findElementAt } from "./element_hits.ts";
export type { ElementHit } from "./element_hits.ts";
export { lowerTransitionFrame, tweenScene } from "./tween.ts";
export type { TransitionFrame, TransitionSide } from "./tween.ts";
export { TEXT_WIDTH_EPS } from "./_internal/box_layout.ts";
export { scaleRect } from "./_internal/geometry.ts";
