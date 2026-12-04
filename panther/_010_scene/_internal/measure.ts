// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  buildFitReport,
  CustomFigureStyle,
  estimateMinSurroundsWidth,
  findFitScaleWithFloor,
  findOptimalScale,
  floorOverflowCauses,
  generateSurroundsPrimitives,
  isOverflow,
  measureSurrounds,
  memoizeByScale,
  RectCoordsDims,
  resolveFigureAutofitOptions,
  resolveFigureFloorScale,
  settleMinWidth,
} from "../deps.ts";
import type {
  FigureInputsBase,
  MeasuredSurrounds,
  MergedSceneStyle,
  Rect,
  RenderContext,
  SizeConstraints,
  SurroundsMinWidth,
} from "../deps.ts";
import type { MeasuredSceneFigure, Scene } from "../types.ts";
import { lowerScene, sceneFrameAt } from "../lower.ts";

const PROBE_HEIGHT = 9999;

// The scene a figure lowers at one rung of the fit search, at scale 1 in the
// DU of its frame, with the narrowest width its frame can take at scale 1
// (the frame's own width where the scene is built once; the layout's floor
// under the engine). `fitW` is the content width over the rung's scale, the
// width the frame would have at scale 1 to fill the body rect; a producer
// that builds once ignores it.
export type SceneFit = { scene: Scene; minW: number };
export type SceneSource = (fitW: number) => SceneFit;

function surroundsAt(
  rc: RenderContext,
  bounds: RectCoordsDims,
  inputs: FigureInputsBase,
  fitScale: number,
): { cs: CustomFigureStyle; ms: MeasuredSurrounds } {
  const cs = new CustomFigureStyle(
    inputs.style,
    fitScale,
    inputs.autofitSurrounds,
  );
  const ms = measureSurrounds(
    rc,
    bounds,
    cs,
    inputs.title,
    inputs.subtitle,
    inputs.footnote,
    inputs.legend,
  );
  return { cs, ms };
}

// The surrounds a fit search sizes by: as laid out, with their terms of the
// figure's minimum width.
type SizingSurrounds = {
  cs: CustomFigureStyle;
  ms: MeasuredSurrounds;
  surroundsMinWidth: SurroundsMinWidth;
};

function sizingSurroundsAt(
  rc: RenderContext,
  bounds: RectCoordsDims,
  inputs: FigureInputsBase,
  fitScale: number,
): SizingSurrounds {
  const { cs, ms } = surroundsAt(rc, bounds, inputs, fitScale);
  return {
    cs,
    ms,
    surroundsMinWidth: estimateMinSurroundsWidth(
      rc,
      cs,
      inputs.title,
      inputs.subtitle,
      inputs.footnote,
      inputs.legend,
    ),
  };
}

// One rung of the fit search: the surrounds at its scale, the scene the
// source makes for the content width there, and the frame that scene paints
// in at that scale (sceneFrameAt).
type Rung = { surrounds: SizingSurrounds; fit: SceneFit; frame: Rect };

function rungsIn(
  rc: RenderContext,
  bounds: RectCoordsDims,
  inputs: FigureInputsBase,
  surrounds1: SizingSurrounds,
  source: SceneSource,
): (k: number) => Rung {
  const style1 = surrounds1.cs.getMergedSceneStyle();
  return memoizeByScale((k: number) => {
    const surrounds = k === 1
      ? surrounds1
      : sizingSurroundsAt(rc, bounds, inputs, k);
    const fit = source(surrounds.ms.bodyRcd.w() / k);
    return {
      surrounds,
      fit,
      frame: sceneFrameAt(
        rc,
        fit.scene,
        style1,
        surrounds.cs.getMergedSceneStyle(),
        k,
      ),
    };
  });
}

// The frame the scene paints in at sf, centred in the body rect where it
// underfills; where it overfills, below its floor, it starts at the body
// rect's corner and overflows. The origin is where the scene's origin lands,
// off the frame's corner by the frame's offset.
function layoutScene<I extends FigureInputsBase>(
  rc: RenderContext,
  bounds: RectCoordsDims,
  inputs: I,
  { fit: { scene }, frame }: Rung,
  sf: number,
): Omit<MeasuredSceneFigure<I>, "fitReport" | "floorOverflowCauses"> {
  const { cs, ms } = surroundsAt(rc, bounds, inputs, sf);
  const content = ms.bodyRcd;
  const origin = {
    x: content.x() + Math.max(0, (content.w() - frame.w) / 2) - frame.x,
    y: content.y() + Math.max(0, (content.h() - frame.h) / 2) - frame.y,
  };
  const lowered = lowerScene(
    rc,
    scene,
    sf,
    origin,
    cs.getMergedSceneStyle(),
  );
  return {
    inputs,
    bounds,
    measuredSurrounds: ms,
    extraHeightDueToSurrounds: ms.extraHeightDueToSurrounds,
    customFigureStyle: cs,
    primitives: [...lowered.primitives, ...generateSurroundsPrimitives(ms)],
    customOverflowCauses: lowered.overflowCauses,
    customOverflowPrimitiveKeys: lowered.customOverflowPrimitiveKeys,
    scene,
    sf,
    origin,
  };
}

// The frame's minimum width at scale k is its narrowest width at k plus the
// surrounds' width, and no less than its bottom legend and its texts need.
// Where the frame the rung paints in is wider than the content width, as a
// layout below its floor is, it is that frame's width instead, so no rung
// that fits draws past the body rect. A frame whose narrowest width is the
// content width itself (a scene without a declared frame whose content lies
// within that width, at k = 1) takes bounds.w exactly, so the width term
// never binds: x − x is exact, a + (b − a) is not. Its height is the height
// of the frame the rung paints in.
function sizeAtScale(
  { surrounds: { ms, surroundsMinWidth }, fit, frame }: Rung,
  bounds: RectCoordsDims,
  k: number,
): { minWidth: number; idealHeight: number } {
  const contentW = ms.bodyRcd.w();
  const frameW = isOverflow(frame.w, contentW) ? frame.w : fit.minW * k;
  return {
    minWidth: Math.max(
      contentW - frameW === 0 ? bounds.w() : frameW + (bounds.w() - contentW),
      surroundsMinWidth.bottomLegend,
      surroundsMinWidth.figureTexts,
    ),
    idealHeight: frame.h + ms.extraHeightDueToSurrounds,
  };
}

// `contentW` is the content width at scale 1, the width a scene without a
// declared frame is built at.
export type SceneSourceFactory = (
  rc: RenderContext,
  style: MergedSceneStyle,
  contentW: number,
) => SceneSource;

export function measureSceneFigure<I extends FigureInputsBase>(
  rc: RenderContext,
  bounds: RectCoordsDims,
  inputs: I,
  makeSource: SceneSourceFactory,
): MeasuredSceneFigure<I> {
  const surrounds1 = sizingSurroundsAt(rc, bounds, inputs, 1);
  const { cs: cs1, ms: ms1 } = surrounds1;
  const source = makeSource(
    rc,
    cs1.getMergedSceneStyle(),
    ms1.bodyRcd.w(),
  );
  const rungAt = rungsIn(rc, bounds, inputs, surrounds1, source);
  const autofitOpts = resolveFigureAutofitOptions(inputs.autofit);
  const getSizeAtScale = memoizeByScale((k: number) =>
    sizeAtScale(rungAt(k), bounds, k)
  );
  const fit = findFitScaleWithFloor(
    bounds.w(),
    bounds.h(),
    {
      minScale: autofitOpts.minScale,
      maxScale: autofitOpts.maxScale,
      baseFontSizeDu: cs1.baseFontSize,
      minFontSizeDu: autofitOpts.minFontSizeDu,
    },
    getSizeAtScale,
  );
  return {
    ...layoutScene(rc, bounds, inputs, rungAt(fit.fitScale), fit.fitScale),
    fitReport: buildFitReport(fit.fitScale, fit.floorScale, getSizeAtScale),
    floorOverflowCauses: floorOverflowCauses(
      bounds.w(),
      bounds.h(),
      fit,
      (w) =>
        w === bounds.w()
          ? getSizeAtScale(fit.floorScale)
          : probeSceneSizes(rc, w, inputs, makeSource).sizeAt(fit.floorScale),
    ),
  };
}

function probeSceneSizes(
  rc: RenderContext,
  width: number,
  inputs: FigureInputsBase,
  makeSource: SceneSourceFactory,
): {
  baseFontSize: number;
  sizeAt: (k: number) => { minWidth: number; idealHeight: number };
} {
  const probe = new RectCoordsDims({ x: 0, y: 0, w: width, h: PROBE_HEIGHT });
  const surrounds1 = sizingSurroundsAt(rc, probe, inputs, 1);
  const { cs: cs1, ms: ms1 } = surrounds1;
  const source = makeSource(
    rc,
    cs1.getMergedSceneStyle(),
    ms1.bodyRcd.w(),
  );
  const rungAt = rungsIn(rc, probe, inputs, surrounds1, source);
  return {
    baseFontSize: cs1.baseFontSize,
    sizeAt: memoizeByScale((k: number) => sizeAtScale(rungAt(k), probe, k)),
  };
}

export function getSceneFigureIdealHeight(
  rc: RenderContext,
  width: number,
  inputs: FigureInputsBase,
  makeSource: SceneSourceFactory,
): SizeConstraints {
  const probed = probeSceneSizes(rc, width, inputs, makeSource);
  const minComfortableWidth = probed.sizeAt(1).minWidth;
  const neededScalingToFitWidth = width >= minComfortableWidth
    ? 1
    : width / minComfortableWidth;
  const floorScale = resolveFigureFloorScale(
    inputs.autofit,
    probed.baseFontSize,
  );
  const minW = settleMinWidth(
    width,
    (w) =>
      (w === width ? probed : probeSceneSizes(rc, w, inputs, makeSource))
        .sizeAt(floorScale).minWidth,
  );
  // The frame's height at the rung of the fit ladder the width forces (a
  // frame wider than the content shrinks to fit it), never below the floor:
  // the height the figure will take at this width, found on the same ladder
  // measureSceneFigure searches, so the block fits the picture.
  const widthScale = findOptimalScale(
    width,
    {
      minScale: floorScale,
      maxScale: resolveFigureAutofitOptions(inputs.autofit).maxScale,
    },
    (k) => probed.sizeAt(k).minWidth,
  );
  const idealH = probed.sizeAt(widthScale).idealHeight;
  return {
    minH: probed.sizeAt(floorScale).idealHeight,
    idealH,
    // Extra height buys a scene nothing: it centres in it.
    maxH: idealH,
    minW,
    neededScalingToFitWidth,
    minComfortableWidth,
  };
}
