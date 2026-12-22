// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  affineRect,
  composeAffines,
  findOptimalScale,
  getBodyPlacement,
  isOverflow,
  lowerScene,
  measureFigure,
  memoizeByScale,
  PROBE_HEIGHT,
  RectCoordsDims,
  resolveFigureAutofitOptions,
  resolveFigureFloorScale,
  settleMinWidth,
  sizingSurroundsAt,
} from "../deps.ts";
import type {
  Affine,
  FigureInputsBase,
  MergedDiagramStyle,
  PlacedScene,
  Rect,
  RenderContext,
  SizeConstraints,
  SizingSurrounds,
} from "../deps.ts";
import type { DiagramBuilderOf } from "../builder.ts";
import type {
  DiagramInputsOf,
  EmbeddedFigureMeasure,
  MeasuredDiagramOf,
} from "../types.ts";
import { measureRecordedFigures } from "./recorded_scene.ts";
import type { RecordedScene } from "./recorded_scene.ts";

const SCENE_ORIGIN = { x: 0, y: 0 };

// The scene a figure lowers at one rung of the fit search, at scale 1 in the
// DU of its frame, with the narrowest width its frame can take at scale 1
// (the frame's own width where the scene is built once; the layout's floor
// under the engine and under `aligned` top to bottom). `fitW` is the content
// width over the rung's scale, the width the frame would have at scale 1 to
// fill the body rect; a producer that builds once ignores it.
export type SceneFit<TFigure> = RecordedScene<TFigure> & { minW: number };
export type SceneSource<TFigure> = (fitW: number) => SceneFit<TFigure>;

// One rung of the fit search: the surrounds at its scale, the scene the
// source makes for the content width there, and the frame that scene paints
// in at that scale: its frame scaled, since every element is measured once,
// in DU, and scales with it.
type Rung<TFigure> = {
  surrounds: SizingSurrounds;
  fit: SceneFit<TFigure>;
  frame: Rect;
};

function rungsIn<TFigure>(
  rc: RenderContext,
  bounds: RectCoordsDims,
  inputs: FigureInputsBase,
  surrounds1: SizingSurrounds,
  source: SceneSource<TFigure>,
): (k: number) => Rung<TFigure> {
  return memoizeByScale((k: number) => {
    const surrounds = k === 1
      ? surrounds1
      : sizingSurroundsAt(rc, bounds, inputs, k);
    const fit = source(surrounds.measuredSurrounds.bodyRcd.w() / k);
    return {
      surrounds,
      fit,
      frame: affineRect(
        { sf: k, origin: SCENE_ORIGIN },
        new RectCoordsDims(fit.scene.frame),
      ).asObject(),
    };
  });
}

// Where the scene that paints in `frame` at sf is placed in the body rect:
// centred where it underfills; where it overfills, below its floor, it starts
// at the body rect's corner and overflows. The origin is where the scene's
// origin lands, off the frame's corner by the frame's offset.
function centredIn(bodyRcd: RectCoordsDims, frame: Rect, sf: number): Affine {
  return {
    sf,
    origin: {
      x: bodyRcd.x() + Math.max(0, (bodyRcd.w() - frame.w) / 2) - frame.x,
      y: bodyRcd.y() + Math.max(0, (bodyRcd.h() - frame.h) / 2) - frame.y,
    },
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
  { surrounds, fit, frame }: Rung<unknown>,
  bounds: RectCoordsDims,
  k: number,
): { minWidth: number; idealHeight: number } {
  const { measuredSurrounds, surroundsMinWidth } = surrounds;
  const contentW = measuredSurrounds.bodyRcd.w();
  const frameW = isOverflow(frame.w, contentW) ? frame.w : fit.minW * k;
  return {
    minWidth: Math.max(
      contentW - frameW === 0 ? bounds.w() : frameW + (bounds.w() - contentW),
      surroundsMinWidth.bottomLegend,
      surroundsMinWidth.figureTexts,
    ),
    idealHeight: frame.h + measuredSurrounds.extraHeightDueToSurrounds,
  };
}

// `style` is the merged diagram style at scale 1, the one every element is
// resolved from, and `contentW` the content width at scale 1, the width a
// scene without a declared frame is built at.
export type SceneSourceFactory<TFigure> = (
  rc: RenderContext,
  style: MergedDiagramStyle,
  contentW: number,
) => SceneSource<TFigure>;

export function measureDiagram<TFigure>(
  rc: RenderContext,
  bounds: RectCoordsDims,
  inputs: DiagramInputsOf<DiagramBuilderOf<TFigure>>,
  scale: number,
  makeSource: SceneSourceFactory<TFigure>,
  measureEmbedded: EmbeddedFigureMeasure<TFigure>,
): MeasuredDiagramOf<DiagramBuilderOf<TFigure>> {
  const surrounds1 = sizingSurroundsAt(rc, bounds, inputs, 1);
  const { customFigureStyle, measuredSurrounds } = surrounds1;
  const source = makeSource(
    rc,
    customFigureStyle.getMergedDiagramStyle(),
    measuredSurrounds.bodyRcd.w(),
  );
  const rungAt = rungsIn(rc, bounds, inputs, surrounds1, source);
  const { minFontSize } = resolveFigureAutofitOptions(inputs.autofit);
  // The figures the scene embeds are measured at the scale they are drawn at,
  // `scale` times the diagram's, and at the diagram's own font floor.
  const withFiguresAt = memoizeByScale((k: number) =>
    measureRecordedFigures(
      rc,
      rungAt(k).fit,
      scale * k,
      minFontSize,
      measureEmbedded,
    )
  );
  const placedIn = (bodyRcd: RectCoordsDims, k: number): PlacedScene => ({
    scene: withFiguresAt(k).scene,
    affine: centredIn(bodyRcd, rungAt(k).frame, k),
  });
  const getSizeAtScale = (k: number) => sizeAtScale(rungAt(k), bounds, k);
  const measured = measureFigure(rc, bounds, inputs, scale, {
    baseFontSize: customFigureStyle.baseFontSize,
    sizeAtScale: getSizeAtScale,
    sizeInWidth: (k, width) =>
      width === bounds.w()
        ? getSizeAtScale(k)
        : probeSceneSizes(rc, width, inputs, makeSource).sizeAt(k),
    legend: inputs.legend,
    legendSeries: () => undefined,
    layout: (k, bodyRcd) => {
      const { scene, affine } = placedIn(bodyRcd, k);
      return {
        elements: [{ kind: "sub-scene", scene: lowerScene(scene), affine }],
        overflowCauses: withFiguresAt(k).overflowCauses,
      };
    },
  });
  const body = getBodyPlacement(measured.measuredSurrounds);
  const inBody = placedIn(body.bodyRcd, measured.fitReport.fitScale);
  return {
    ...measured,
    diagram: {
      scene: inBody.scene,
      affine: composeAffines(body.affine, inBody.affine),
    },
  };
}

function probeSceneSizes(
  rc: RenderContext,
  width: number,
  inputs: FigureInputsBase,
  makeSource: SceneSourceFactory<unknown>,
): {
  baseFontSize: number;
  sizeAt: (k: number) => { minWidth: number; idealHeight: number };
} {
  const probe = new RectCoordsDims({ x: 0, y: 0, w: width, h: PROBE_HEIGHT });
  const surrounds1 = sizingSurroundsAt(rc, probe, inputs, 1);
  const { customFigureStyle, measuredSurrounds } = surrounds1;
  const source = makeSource(
    rc,
    customFigureStyle.getMergedDiagramStyle(),
    measuredSurrounds.bodyRcd.w(),
  );
  const rungAt = rungsIn(rc, probe, inputs, surrounds1, source);
  return {
    baseFontSize: customFigureStyle.baseFontSize,
    sizeAt: memoizeByScale((k: number) => sizeAtScale(rungAt(k), probe, k)),
  };
}

export function getDiagramIdealHeight(
  rc: RenderContext,
  width: number,
  inputs: FigureInputsBase,
  makeSource: SceneSourceFactory<unknown>,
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
  // measureDiagram searches, so the block fits the picture.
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
