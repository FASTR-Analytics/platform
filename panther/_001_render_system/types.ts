// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type { RectCoordsDims } from "./deps.ts";
import type { RenderContext } from "./render_context.ts";

// The width and height a measured scene needs at the scale it chose, in the DU
// of its bounds.
export type Demand = {
  minW: number;
  minH: number;
};

// Post-measure fit report, on every measured figure: its demand, its minimum
// comfortable width and its legibility floor's height at fitScale. A figure
// that opted out of shrink-to-fit (autofit: false) is fitted at scale 1 alone,
// so its fitScale and floorScale are 1.
//
// Derivations (don't store — compute from report + measured.bounds):
//   widthTightness  = minW / bounds.w()
//   heightTightness = minH / bounds.h()
//   sparsenessH     = bounds.h() / naturalH
export type FigureFitReport = Demand & {
  fitScale: number; // applied shrink factor
  floorScale: number; // lowest legibility-allowed scale
  naturalH: number; // ideal (natural) height at scale 1, at bounds.w()
};

// Base interface for measured objects
export type Measured<TInputs> = {
  inputs: TInputs;
  bounds: RectCoordsDims;
};

export type SizeConstraints = {
  minH: number;
  idealH: number;
  maxH: number;
  // The narrowest width the content fits at its floor scale (1 when it does
  // not shrink), read from the size function its own fit search reads, and
  // settled where its minimum grows with the width it is given. Given less,
  // it overflows.
  minW: number;
  // The scale at which minComfortableWidth fits the width: 1 where it fits at
  // full size, "none" for content with no such width.
  neededScalingToFitWidth?: "none" | number;
  // The narrowest width the content draws comfortably in: at its full size,
  // and for text, with lines long enough to read.
  minComfortableWidth?: number;
};

// Synchronous renderer interface
export type Renderer<TInputs, TMeasured extends Measured<TInputs>> = {
  isType(inputs: unknown): inputs is TInputs;

  // `scale` is the cumulative scale the measured scene will be drawn at, 1 when
  // absent. A figure's and a markdown's font floor is read against it, and
  // nothing is laid out by it.
  measure(
    rc: RenderContext,
    bounds: RectCoordsDims,
    inputs: TInputs,
    scale?: number,
  ): TMeasured;

  render(rc: RenderContext, measured: TMeasured): void;

  measureAndRender(
    rc: RenderContext,
    bounds: RectCoordsDims,
    inputs: TInputs,
  ): void;

  getIdealHeight(
    rc: RenderContext,
    width: number,
    inputs: TInputs,
  ): SizeConstraints;
};

// Asynchronous renderer interface
export type AsyncRenderer<TInputs, TMeasured extends Measured<TInputs>> = {
  isType(inputs: unknown): inputs is TInputs;

  measure(
    rc: RenderContext,
    bounds: RectCoordsDims,
    inputs: TInputs,
  ): Promise<TMeasured>;

  render(rc: RenderContext, measured: TMeasured): Promise<void>;

  measureAndRender(
    rc: RenderContext,
    bounds: RectCoordsDims,
    inputs: TInputs,
  ): Promise<void>;

  getIdealHeight(
    rc: RenderContext,
    width: number,
    inputs: TInputs,
  ): Promise<SizeConstraints>;
};
