// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { createSignal, type JSX, Show } from "solid-js";
import {
  type CanvasSizing,
  createCanvasSurface,
  type Paint,
  type Shown,
  type SurfacePointer,
} from "./_internal/canvas_surface.tsx";
import {
  effectiveScheme,
  FigureRenderer,
  findElementAt,
  getFontsForFigure,
  isMeasuredDiagram,
  lerp,
  lowerScene,
  measureFigureInFrame,
  RectCoordsDims,
  renderDiagramTransitionFrame,
  resolveTransition,
  runWithDarkKeyColors,
} from "./deps.ts";
import type {
  CanvasRenderContext,
  FigureInputs,
  MeasuredFigure,
  PhaseProgress,
  PlacedScene,
  PrimitiveItem,
  SizingMode,
  Transition,
} from "./deps.ts";
import { HolderNotice } from "./_holder_notice.tsx";

type Props = {
  figureInputs: FigureInputs;
  height: "flex" | "ideal" | number;
  // "reflow" (default): lay out at the container width (1 DU = 1 CSS px).
  // "zoom": lay out at the reference frame and scale to fit.
  sizing?: SizingMode;
  // The zoom frame's width in DU, REFERENCE_WIDTH_DU when absent: a sequence
  // lays every entry out at its own frame.
  zoomFrameWidthDu?: number;
  canvasElementId?: string;
  // Sharpness only (Stage 2). 1 = native-crisp on screen. Never changes layout.
  resolution?: number;
  // The overflow notice is for the figure's author, not an audience.
  hideOverflowNotice?: boolean;
  // Called with the measured figure at the paint that shows it: a static
  // paint, a cut, or a transition's last frame. Its overflow and causes say
  // whether and where it does not fit its frame.
  onMeasured?: (measured: MeasuredFigure) => void;
  renderError?: (err: string) => JSX.Element;
  // "follow" (default): app-surface holders resolve key colors dark when
  // effectiveScheme() is dark. "light": document surfaces (slide canvases,
  // page previews) always resolve light — the canvas twin of ui-scheme-light.
  // Exports and stored snapshots never pass through this component, so they
  // stay light regardless.
  scheme?: "follow" | "light";
  // With a transition (filled from DEFAULT_TRANSITION), a change of inputs
  // animates: between two diagrams the old scene tweens into the new through
  // its three phases, redrawn at device pixels every frame; any other pair
  // keeps the old picture and cuts to the new at half the transition's total.
  // Without one the change repaints at once.
  transition?: Partial<Transition>;
  // A click on a diagram, resolved by findElementAt to the item of the topmost
  // element with one under it, a figure it embeds being one element. A click on
  // any other figure, or on no such element, reports nothing.
  onElementClick?: (item: PrimitiveItem) => void;
};

export function FigureHolder(p: Props) {
  // The overflow of the figure shown, not of a measure that waits for its cut
  // or its transition's end.
  const [overflow, setOverflow] = createSignal(false);
  // The callback given with the inputs reports their measure, so a caller
  // that changes both at once, as a sequence changes its entry and its index,
  // is told of each figure with its own.
  const reporters = new WeakMap<
    MeasuredFigure,
    (measured: MeasuredFigure) => void
  >();

  // Structural and text key colours resolve at measure and per-element ones
  // at paint, so the scope must wrap every FigureRenderer entry and every
  // paint, including the ideal-height measure.
  function runScoped<T>(fn: () => T): T {
    return (p.scheme ?? "follow") === "follow" && effectiveScheme() === "dark"
      ? runWithDarkKeyColors(fn)
      : fn();
  }

  function reportShown(measured: MeasuredFigure): void {
    setOverflow(measured.overflow);
    reporters.get(measured)?.(measured);
  }

  function reportClick(...[kind, point]: SurfacePointer): void {
    const onElementClick = p.onElementClick;
    if (kind !== "click" || point === undefined || !onElementClick) {
      return;
    }
    const lowered = surface.hits();
    const hit = lowered &&
      findElementAt(lowered.scene.elements, lowered.affine, point.x, point.y);
    if (hit !== undefined) {
      onElementClick(hit.item);
    }
  }

  const surface = createCanvasSurface<
    FigureInputs,
    MeasuredFigure,
    PlacedScene | undefined
  >({
    name: "FigureHolder",
    overlay: false,
    canvasElementId: () => p.canvasElementId,
    sizingPolicy: () => ({
      sizing: p.sizing ?? "reflow",
      zoomFrameWidthDu: p.zoomFrameWidthDu,
      resolution: p.resolution ?? 1,
      fixedHeightPx: typeof p.height === "number" ? p.height : undefined,
      containerFit: p.height === "flex" ? "width-and-height" : "width",
    }),
    inputs: () => p.figureInputs,
    repaintOn: () => [p.scheme, effectiveScheme()],
    fonts: getFontsForFigure,
    measure: (rc, canvasSizing, inputs) => {
      const next = runScoped(() => measureInFrame(rc, canvasSizing, inputs));
      const onMeasured = p.onMeasured;
      if (onMeasured) {
        reporters.set(next.measured, onMeasured);
      }
      return next;
    },
    render: (rc, measured) =>
      runScoped(() => FigureRenderer.render(rc, measured)),
    onShown: reportShown,
    buildHits: buildFigureHits,
    transition: {
      get: () => p.transition && resolveTransition(p.transition),
      canTween: canTweenFigures,
      paintTransitionFrame: (from, to, phases, paint) =>
        runScoped(() =>
          paintFigureTransitionFrame(
            from,
            to,
            phases,
            paint,
            p.height === "ideal",
          )
        ),
    },
    onPointer: reportClick,
  });

  const errorText = () => {
    const message = surface.error();
    return message === undefined ? undefined : `Bad figure config: ${message}`;
  };

  return (
    <surface.View>
      <Show
        when={errorText()}
        fallback={
          <HolderNotice overflow={overflow() && !p.hideOverflowNotice} />
        }
      >
        {(text) => (
          <Show
            when={p.renderError}
            fallback={
              <div class="ui-pad text-danger pointer-events-none absolute left-0 top-0 text-xs">
                {text()}
              </div>
            }
          >
            {(renderError) => <>{renderError()(text())}</>}
          </Show>
        )}
      </Show>
    </surface.View>
  );
}

// The frame's height is the figure's ideal height at the frame's width, or
// the height the holder is given, in DU at the frame's CSS px per DU and
// unrounded, so a figure authored to its container's proportions, as a
// sequence's entry is, measures in its own frame.
function measureInFrame(
  rc: CanvasRenderContext,
  canvasSizing: CanvasSizing,
  inputs: FigureInputs,
): Shown<MeasuredFigure> {
  const { frameWidthDu, displayedWidthPx, heightPx } = canvasSizing;
  const measured = measureFigureInFrame(
    rc,
    frameWidthDu,
    inputs,
    heightPx === undefined
      ? undefined
      : heightPx * frameWidthDu / displayedWidthPx,
  );
  return { measured, frame: { w: frameWidthDu, h: measured.bounds.h() } };
}

function canTweenFigures(from: MeasuredFigure, to: MeasuredFigure): boolean {
  return isMeasuredDiagram(from) && isMeasuredDiagram(to);
}

// Under height "ideal" the frame's height follows the move from the height
// the transition started at to the target's, so no transition frame is
// clipped. What the canvas then shows is the target with the frame's own
// scene and bounds, so a click, or a further change, starts from the picture as
// it is.
function paintFigureTransitionFrame(
  from: Shown<MeasuredFigure>,
  to: Shown<MeasuredFigure>,
  phases: PhaseProgress,
  paint: Paint,
  followHeight: boolean,
): Shown<MeasuredFigure> {
  const source = from.measured;
  const target = to.measured;
  if (!isMeasuredDiagram(source) || !isMeasuredDiagram(target)) {
    throw new Error("Only two diagrams tween");
  }
  const frame = {
    w: to.frame.w,
    h: followHeight ? lerp(from.frame.h, to.frame.h, phases.move) : to.frame.h,
  };
  const painted = paint(
    frame,
    (rc) => renderDiagramTransitionFrame(rc, source, target, phases),
  );
  const bounds = new RectCoordsDims([0, 0, frame.w, frame.h]);
  return {
    measured: {
      ...target,
      bounds,
      scene: { frame: bounds.asObject(), elements: painted.elements },
      diagram: { scene: painted.scene, affine: painted.affine },
    },
    frame,
  };
}

function buildFigureHits(measured: MeasuredFigure): PlacedScene | undefined {
  if (!isMeasuredDiagram(measured)) {
    return undefined;
  }
  const { scene, affine } = measured.diagram;
  return { scene: lowerScene(scene), affine };
}
