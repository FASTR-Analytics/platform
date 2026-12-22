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
export { renderPrimitive, renderScene } from "./render_primitives.ts";
export { elementIdentityKey, isSubScene } from "./types.ts";
export type {
  CustomDraw,
  PlacedScene,
  Scene,
  SceneElement,
  SubScene,
} from "./types.ts";
export { prefixKeys, walkPrimitives, walkScene } from "./sub_scenes.ts";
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
  elementKey,
  lowerScene,
  rectHolding,
  translateElement,
} from "./lower.ts";
export {
  buildHitIndex,
  getHitTarget,
  getHitTargets,
  hitTest,
  isSameItemTarget,
} from "./hit_index.ts";
export type { Hit, HitIndex, HitTarget, ItemTarget } from "./hit_index.ts";
export { lowerTransitionFrame, tweenScene } from "./tween.ts";
export type { TransitionFrame, TransitionSide } from "./tween.ts";
export { TEXT_WIDTH_EPS } from "./_internal/box_layout.ts";
