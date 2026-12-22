// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  batch,
  createEffect,
  createMemo,
  createSignal,
  type JSX,
  on,
  onCleanup,
  onMount,
  Show,
} from "solid-js";
import {
  buildHitIndex,
  CANVAS_INHERITED_TEXT_RESET,
  CanvasRenderContext,
  createCanvasBrowser,
  getDevicePixelRatio,
  getFontInfoId,
  getFrameWidthDu,
  getScreenCanvasBacking,
  hitTest,
  loadFontsWithTimeout,
  phaseProgress,
  releaseCanvasGPUMemory,
  trackCanvas,
  transitionTotalMs,
  untrackCanvas,
} from "../deps.ts";
import type {
  FontInfo,
  Hit,
  HitIndex,
  PhaseProgress,
  Pt,
  Scene,
  SizingMode,
  Transition,
} from "../deps.ts";

// How a holder's frame takes its size.
export type SizingPolicy =
  & {
    sizing: SizingMode;
    // The zoom frame's width in DU; REFERENCE_WIDTH_DU when absent.
    zoomFrameWidthDu?: number;
    resolution: number;
    // The frame's height in CSS px, when the holder fixes it.
    fixedHeightPx?: number;
  }
  // What of the container the canvas takes: its width; its width and its
  // height; or the letterbox of `frameAspect` inside it. `frameAspect` is the
  // frame's width over its height, when the holder fixes it before it
  // measures, and the frame box takes it as its proportions whatever is
  // painted.
  & (
    | { containerFit: "width" | "width-and-height"; frameAspect?: number }
    | { containerFit: "letterbox"; frameAspect: number }
  );

// What one displayed width gives a canvas: getFrameWidthDu's and
// getScreenCanvasBacking's results with what they were given.
export type CanvasSizing = {
  displayedWidthPx: number;
  frameWidthDu: number;
  backingWidthPx: number;
  devicePxPerDu: number;
  // devicePixelRatio × resolution.
  devicePxPerCssPx: number;
  // The frame's height in CSS px: the container's under "width-and-height",
  // else fixedHeightPx.
  heightPx: number | undefined;
};

export type Shown<M> = { measured: M; frame: { w: number; h: number } };

export type Paint = <T>(
  frame: { w: number; h: number },
  draw: (rc: CanvasRenderContext) => T,
) => T;

// One pointer event on the pointer canvas: its kind, its point in the DU of
// the frame shown (undefined while nothing is shown), and the event, typed as
// the browser delivers that kind. A press is two events: "down", which has the
// pointer to capture, and then "mousedown", whose event's `detail` counts the
// presses made in a row.
export type SurfacePointer =
  | [kind: PointerEventKind, point: Pt | undefined, event: PointerEvent]
  | [kind: MouseEventKind, point: Pt | undefined, event: MouseEvent];

type PointerEventKind = "enter" | "move" | "leave" | "down" | "up" | "cancel";
type MouseEventKind = "mousedown" | "click" | "dblclick" | "contextmenu";

export type CanvasSurfaceConfig<I, M> = {
  // Names the holder in console errors and in the canvas tracker.
  name: string;
  // Whether an overlay canvas lies over the main canvas; fixed when the
  // surface is created.
  overlay: boolean;
  canvasElementId: () => string | undefined;
  sizingPolicy: () => SizingPolicy;
  // What the holder was given to show. A change of it is what a transition
  // animates; while it is undefined nothing is rendered or shown.
  inputs: () => I | undefined;
  // What else a render depends on. A change of one of these values renders
  // again and animates nothing.
  repaintOn?: () => readonly unknown[];
  fonts: (inputs: I) => FontInfo[];
  measure: (
    rc: CanvasRenderContext,
    canvasSizing: CanvasSizing,
    inputs: I,
  ) => Shown<M>;
  render: (rc: CanvasRenderContext, measured: M) => void;
  // Called when `shown` becomes a value `measure` returned: at a static
  // paint, at a cut and at a transition's last frame; never at a transition
  // frame between, nor at the measure before a cut.
  onShown?: (measured: M) => void;
  transition?: {
    get: () => Transition | undefined;
    canTween: (from: M, to: M) => boolean;
    // Paints the transition frame between two shown values through `paint`
    // and returns what the canvas then shows.
    paintTransitionFrame: (
      from: Shown<M>,
      to: Shown<M>,
      phases: PhaseProgress,
      paint: Paint,
    ) => Shown<M>;
  };
  onPointer?: (...pointer: SurfacePointer) => void;
  // The pointer canvas's cursor.
  cursor?: () => string;
  // Given, the pointer canvas takes the focus by the keyboard, under this label,
  // and a press on it leaves the focus and the browser's selection where they
  // are: the holder moves them.
  focusable?: { label: () => string };
  // Hears a key on the frame box itself, so one it stops reaches no listener
  // outside the holder.
  onKeyDown?: (event: KeyboardEvent) => void;
  // What the holder has of its own in the frame box, over the canvases.
  FrameBoxContent?: () => JSX.Element;
};

export type CanvasSurface<M> = {
  // The container and its canvases. Its children, the holder's notice, are
  // drawn over the canvases.
  View: (p: { children?: JSX.Element }) => JSX.Element;
  // The message of what the last render, transition frame or cut threw;
  // cleared when a render starts or the inputs become undefined.
  error: () => string | undefined;
  canvasSizing: () => CanvasSizing | undefined;
  shown: () => Shown<M> | undefined;
  // The hit index of the picture shown.
  hitIndex: () => HitIndex | undefined;
  // What a point of the picture shown hits, a stroke's and a point's reach
  // being for the size it is shown at. A point that has no place, while nothing
  // is shown, hits nothing.
  hitAt: (point: Pt | undefined) => Hit | undefined;
  // The place of a pointer event in the DU of the frame shown: undefined while
  // nothing is shown.
  pointAt: (event: MouseEvent) => Pt | undefined;
  // Sizes the overlay canvas's backing and sets its transform as the main
  // canvas's are for the frame shown, clears it and draws, given the canvas
  // sizing the main canvas was painted at; nothing while nothing is shown.
  paintOverlay: (
    draw: (ctx: CanvasRenderingContext2D, canvasSizing: CanvasSizing) => void,
  ) => void;
  // Measures something of the picture shown, on the context the picture was
  // measured on; undefined while nothing is shown.
  measureShown: <T>(
    measure: (rc: CanvasRenderContext, measured: M) => T,
  ) => T | undefined;
  // Runs at once a render that waits for its animation frame, so what is shown
  // is of the inputs.
  renderPending: () => void;
  setPointerCapture: (pointerId: number) => void;
  releasePointerCapture: (pointerId: number) => void;
  // Gives the pointer canvas the focus as a press on it does, with no focus
  // ring, or as the keyboard does, with it. Nothing scrolls to it.
  focus: (by: FocusedBy) => void;
};

export type FocusedBy = "press" | "keyboard";

const RESIZE_DEBOUNCE_MS = 10;

export function createCanvasSurface<I, M extends { scene: Scene }>(
  config: CanvasSurfaceConfig<I, M>,
): CanvasSurface<M> {
  let container!: HTMLDivElement;
  let mainCanvas!: HTMLCanvasElement;
  let overlayCanvas: HTMLCanvasElement | undefined;
  let ctx!: CanvasRenderingContext2D;
  let overlayCtx: CanvasRenderingContext2D | undefined;
  let renderContext!: CanvasRenderContext;

  const [containerWidth, setContainerWidth] = createSignal(0);
  const [containerHeight, setContainerHeight] = createSignal(0);
  const [error, setError] = createSignal<string>();
  // What the main canvas shows, with the canvas sizing it was painted at.
  const [painted, setPainted] = createSignal<
    { shown: Shown<M>; canvasSizing: CanvasSizing }
  >();
  const shown = () => painted()?.shown;
  const [loadedFonts, setLoadedFonts] = createSignal<FontInfo[]>();

  const sizingPolicy = createMemo(() => config.sizingPolicy(), undefined, {
    equals: sameFields,
  });
  const canvasSizing = createMemo(
    () => {
      const policy = sizingPolicy();
      // The container's height is read only where the policy takes it, so a
      // canvas that sets its container's height never renders on its own
      // resize.
      const displayedWidthPx = policy.containerFit === "letterbox"
        ? Math.min(containerWidth(), containerHeight() * policy.frameAspect)
        : containerWidth();
      const heightPx = policy.containerFit === "width-and-height"
        ? containerHeight()
        : policy.fixedHeightPx;
      return getCanvasSizing(
        policy,
        displayedWidthPx,
        heightPx,
        getDevicePixelRatio(),
      );
    },
    undefined,
    {
      equals: (a, b) =>
        a === b || (a !== undefined && b !== undefined && sameFields(a, b)),
    },
  );
  const inputs = createMemo(() => config.inputs());
  const repaintOn = createMemo(() => config.repaintOn?.() ?? [], undefined, {
    equals: sameValues,
  });
  const fonts = createMemo(
    () => {
      const i = inputs();
      return i === undefined ? [] : config.fonts(i);
    },
    undefined,
    { equals: (a, b) => sameValues(fontIds(a), fontIds(b)) },
  );
  const fontsReady = () => loadedFonts() === fonts();

  createEffect(on(fonts, (list) => void loadFonts(list)));

  async function loadFonts(list: FontInfo[]): Promise<void> {
    await loadFontsWithTimeout(list);
    if (fonts() === list) {
      setLoadedFonts(list);
    }
  }

  let renderFrame: number | undefined;
  let measuredInputs: I | undefined;
  let running: { from: Shown<M>; start: number } | undefined;
  let transitionFrame: number | undefined;
  let cut: { at: number; timer: ReturnType<typeof setTimeout> } | undefined;

  createEffect(
    on([fontsReady, canvasSizing, inputs, repaintOn], ([ready]) => {
      cancelRenderFrame();
      if (ready) {
        renderFrame = requestAnimationFrame(() => {
          renderFrame = undefined;
          render();
        });
      }
    }),
  );

  // Neither the picture nor the error of inputs that are gone describes
  // anything the holder has.
  createEffect(
    on(inputs, (next) => {
      if (next === undefined) {
        batch(() => {
          if (painted() !== undefined) {
            clearPicture();
          }
          setError(undefined);
        });
      }
    }),
  );

  onCleanup(() => {
    cancelRenderFrame();
    endClock();
  });

  function render(): void {
    const sizing = canvasSizing();
    const next = inputs();
    if (sizing === undefined || next === undefined) {
      return;
    }
    guarded(() => {
      setError(undefined);
      const target = config.measure(renderContext, sizing, next);
      const changed = next !== measuredInputs;
      measuredInputs = next;
      const transition = config.transition;
      const tr = transition?.get();
      const current = shown();
      // A change of the inputs animates from the picture as it is; a resize
      // measures again and continues the transition or the cut in progress.
      const from = changed ? current : running?.from;
      if (
        transition !== undefined && tr !== undefined && from !== undefined &&
        transition.canTween(from.measured, target.measured)
      ) {
        cancelCut();
        if (changed || running === undefined) {
          running = { from, start: performance.now() };
        }
        runTransition(
          sizing,
          running,
          target,
          tr,
          transition.paintTransitionFrame,
        );
        return;
      }
      cancelTransition();
      const cutAt = cutTime(tr, changed, current);
      if (cutAt !== undefined) {
        scheduleCut(sizing, target, cutAt);
        return;
      }
      cancelCut();
      paintShown(sizing, target);
    });
  }

  // A pair that cannot tween keeps the old picture until half the
  // transition's total after the change, then cuts to the new one; a resize
  // before then keeps the moment.
  function cutTime(
    tr: Transition | undefined,
    changed: boolean,
    current: Shown<M> | undefined,
  ): number | undefined {
    if (tr === undefined) {
      return undefined;
    }
    if (!changed) {
      return cut?.at;
    }
    return current === undefined
      ? undefined
      : performance.now() + transitionTotalMs(tr) / 2;
  }

  // A holder cannot tell an edit of what it shows from a change to something
  // else, so a picture kept after a throw, or once the inputs are gone, could
  // show what its inputs no longer describe. The clock ends with it, so
  // nothing is painted until a render succeeds.
  function clearPicture(): void {
    endClock();
    clearCanvas(mainCanvas);
    if (overlayCanvas !== undefined) {
      clearCanvas(overlayCanvas);
    }
    setPainted(undefined);
  }

  function guarded(run: () => void): void {
    try {
      run();
    } catch (e) {
      console.error(`${config.name} render error:`, e);
      batch(() => {
        clearPicture();
        setError(e instanceof Error ? e.message : String(e));
      });
    }
  }

  function paintWith(sizing: CanvasSizing): Paint {
    return (frame, draw) => {
      prepareCanvas(ctx, sizing, frame);
      return draw(renderContext);
    };
  }

  function show(next: Shown<M>, sizing: CanvasSizing): void {
    setPainted({ shown: next, canvasSizing: sizing });
    config.onShown?.(next.measured);
  }

  // `shown` is assigned once the draw has finished, so `onShown` is told only
  // of a picture the canvas shows whole.
  function paintShown(sizing: CanvasSizing, next: Shown<M>): void {
    paintWith(sizing)(next.frame, (rc) => config.render(rc, next.measured));
    show(next, sizing);
  }

  function runTransition(
    sizing: CanvasSizing,
    run: { from: Shown<M>; start: number },
    to: Shown<M>,
    tr: Transition,
    paintTransitionFrame: (
      from: Shown<M>,
      to: Shown<M>,
      phases: PhaseProgress,
      paint: Paint,
    ) => Shown<M>,
  ): void {
    cancelTransitionFrame();
    const totalMs = transitionTotalMs(tr);
    const paint = paintWith(sizing);
    const frame = (): void => {
      transitionFrame = undefined;
      const elapsedMs = Math.min(totalMs, performance.now() - run.start);
      const between = paintTransitionFrame(
        run.from,
        to,
        phaseProgress(tr, elapsedMs),
        paint,
      );
      if (elapsedMs < totalMs) {
        setPainted({ shown: between, canvasSizing: sizing });
        transitionFrame = requestAnimationFrame(() => guarded(frame));
        return;
      }
      running = undefined;
      show(to, sizing);
    };
    frame();
  }

  function scheduleCut(sizing: CanvasSizing, next: Shown<M>, at: number) {
    cancelCut();
    cut = {
      at,
      timer: setTimeout(() => {
        cut = undefined;
        guarded(() => paintShown(sizing, next));
      }, Math.max(0, at - performance.now())),
    };
  }

  function cancelRenderFrame(): void {
    if (renderFrame !== undefined) {
      cancelAnimationFrame(renderFrame);
      renderFrame = undefined;
    }
  }

  function cancelTransitionFrame(): void {
    if (transitionFrame !== undefined) {
      cancelAnimationFrame(transitionFrame);
      transitionFrame = undefined;
    }
  }

  function cancelTransition(): void {
    cancelTransitionFrame();
    running = undefined;
  }

  function cancelCut(): void {
    if (cut !== undefined) {
      clearTimeout(cut.timer);
      cut = undefined;
    }
  }

  function endClock(): void {
    cancelTransition();
    cancelCut();
  }

  let built: { of: Shown<M>; index: HitIndex } | undefined;
  function hitIndex(): HitIndex | undefined {
    const s = shown();
    if (s === undefined) {
      return undefined;
    }
    if (built?.of !== s) {
      built = { of: s, index: buildHitIndex(s.measured.scene) };
    }
    return built.index;
  }

  function hitAt(point: Pt | undefined): Hit | undefined {
    const index = hitIndex();
    const s = shown();
    const sizing = canvasSizing();
    if (
      point === undefined || index === undefined || s === undefined ||
      sizing === undefined
    ) {
      return undefined;
    }
    // The frame shown and not the canvas sizing's, which is already the next
    // one's while a resize waits for a cut or a font.
    return hitTest(index, point, sizing.displayedWidthPx / s.frame.w);
  }

  function paintOverlay(
    draw: (ctx: CanvasRenderingContext2D, canvasSizing: CanvasSizing) => void,
  ): void {
    const last = painted();
    if (last === undefined || overlayCtx === undefined) {
      return;
    }
    prepareCanvas(overlayCtx, last.canvasSizing, last.shown.frame);
    draw(overlayCtx, last.canvasSizing);
  }

  function measureShown<T>(
    measure: (rc: CanvasRenderContext, measured: M) => T,
  ): T | undefined {
    const s = shown();
    return s && measure(renderContext, s.measured);
  }

  function renderPending(): void {
    if (renderFrame !== undefined) {
      cancelRenderFrame();
      render();
    }
  }

  const pointerCanvas = (): HTMLCanvasElement => overlayCanvas ?? mainCanvas;

  function focus(by: FocusedBy): void {
    // Kept apart from the call, since TypeScript 5's FocusOptions has no
    // focusVisible and refuses it in a literal.
    const options = { preventScroll: true, focusVisible: by === "keyboard" };
    pointerCanvas().focus(options);
  }

  function pointAt(event: MouseEvent): Pt | undefined {
    const s = shown();
    const rect = pointerCanvas().getBoundingClientRect();
    if (s === undefined || rect.width === 0 || rect.height === 0) {
      return undefined;
    }
    return {
      x: (event.clientX - rect.left) * s.frame.w / rect.width,
      y: (event.clientY - rect.top) * s.frame.h / rect.height,
    };
  }

  const onPointer = config.onPointer;
  const listenPointer = (kind: PointerEventKind) =>
    onPointer &&
    ((event: PointerEvent) => onPointer(kind, pointAt(event), event));
  const listenMouse = (kind: MouseEventKind) =>
    onPointer &&
    ((event: MouseEvent) => onPointer(kind, pointAt(event), event));
  const listenMouseDown = () => {
    const report = listenMouse("mousedown");
    return config.focusable === undefined ? report : (event: MouseEvent) => {
      event.preventDefault();
      report?.(event);
    };
  };

  function PointerCanvas(
    c: { ref: (el: HTMLCanvasElement) => void; class: string },
  ): JSX.Element {
    return (
      <canvas
        ref={c.ref}
        class={c.class}
        classList={{
          // On a Mac, while an editable text has the selection, WebKit and
          // Chromium select what a context menu is asked for on, the mousedown's
          // default prevented or not, and an editor without the selection hears
          // no typing, though it has the focus.
          "ui-focusable select-none": config.focusable !== undefined,
        }}
        id={config.canvasElementId()}
        tabindex={config.focusable && 0}
        aria-label={config.focusable?.label()}
        style={{ ...CANVAS_INHERITED_TEXT_RESET, cursor: config.cursor?.() }}
        onPointerEnter={listenPointer("enter")}
        onPointerMove={listenPointer("move")}
        onPointerLeave={listenPointer("leave")}
        onPointerDown={listenPointer("down")}
        onPointerUp={listenPointer("up")}
        onPointerCancel={listenPointer("cancel")}
        onMouseDown={listenMouseDown()}
        onClick={listenMouse("click")}
        onDblClick={listenMouse("dblclick")}
        onContextMenu={listenMouse("contextmenu")}
      />
    );
  }

  // The frame box takes fixed proportions from the policy, never from a
  // bitmap, so the holder is laid out before anything is painted.
  const frameBoxStyle = (): JSX.CSSProperties => {
    const policy = sizingPolicy();
    if (policy.frameAspect === undefined) {
      return {};
    }
    return {
      "aspect-ratio": String(policy.frameAspect),
      width: policy.containerFit === "letterbox"
        ? `${canvasSizing()?.displayedWidthPx ?? 0}px`
        : undefined,
    };
  };
  const mainCanvasClass = () =>
    sizingPolicy().frameAspect === undefined
      ? "block w-full"
      : "block h-full w-full";

  function View(p: { children?: JSX.Element }): JSX.Element {
    onMount(() => {
      ctx = context2d(mainCanvas);
      overlayCtx = overlayCanvas && context2d(overlayCanvas);
      renderContext = new CanvasRenderContext(ctx, createCanvasBrowser);
      const track = (canvas: HTMLCanvasElement, part: string) => ({
        canvas,
        trackingId: trackCanvas(canvas, `${config.name}-${part}`),
      });
      const tracked = overlayCanvas
        ? [track(mainCanvas, "main"), track(overlayCanvas, "overlay")]
        : [track(mainCanvas, "main")];
      const readContainer = () => {
        const rect = container.getBoundingClientRect();
        batch(() => {
          setContainerWidth(rect.width);
          setContainerHeight(rect.height);
        });
      };
      let resizeTimer: ReturnType<typeof setTimeout> | undefined;
      const observer = new ResizeObserver(() => {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(readContainer, RESIZE_DEBOUNCE_MS);
      });
      observer.observe(container);
      readContainer();
      onCleanup(() => {
        observer.disconnect();
        clearTimeout(resizeTimer);
        for (const { canvas, trackingId } of tracked) {
          untrackCanvas(trackingId);
          releaseCanvasGPUMemory(canvas);
        }
      });
    });
    return (
      <div
        ref={container}
        class="relative w-full"
        classList={{
          "h-full": sizingPolicy().containerFit !== "width",
          "overflow-hidden": sizingPolicy().containerFit === "width-and-height",
        }}
      >
        {
          /* ui-focusable raises what shows its ring, and the box is its own
          stack, so it is raised over nothing the app lays over the holder. */
        }
        <div
          class="relative"
          classList={{
            "mx-auto": sizingPolicy().containerFit === "letterbox",
            isolate: config.focusable !== undefined,
          }}
          style={frameBoxStyle()}
          on:keydown={config.onKeyDown}
        >
          <Show
            when={config.overlay}
            fallback={
              <PointerCanvas
                ref={(el) => (mainCanvas = el)}
                class={mainCanvasClass()}
              />
            }
          >
            <canvas
              ref={mainCanvas}
              class={mainCanvasClass()}
              style={CANVAS_INHERITED_TEXT_RESET}
            />
            <PointerCanvas
              ref={(el) => (overlayCanvas = el)}
              class="absolute inset-0 h-full w-full"
            />
          </Show>
          {config.FrameBoxContent?.()}
        </div>
        {p.children}
      </div>
    );
  }

  return {
    View,
    error,
    canvasSizing,
    shown,
    hitIndex,
    hitAt,
    pointAt,
    paintOverlay,
    measureShown,
    renderPending,
    setPointerCapture: (pointerId) =>
      pointerCanvas().setPointerCapture(pointerId),
    releasePointerCapture: (pointerId) =>
      pointerCanvas().releasePointerCapture(pointerId),
    focus,
  };
}

function prepareCanvas(
  ctx: CanvasRenderingContext2D,
  sizing: CanvasSizing,
  frame: { w: number; h: number },
): void {
  const { canvas } = ctx;
  const backingHeightPx = Math.round(frame.h * sizing.devicePxPerDu);
  if (canvas.width !== sizing.backingWidthPx) {
    canvas.width = sizing.backingWidthPx;
  }
  if (canvas.height !== backingHeightPx) {
    canvas.height = backingHeightPx;
  }
  // Sizing the backing resets the transform, so it is set after.
  const k = sizing.devicePxPerDu;
  ctx.setTransform(k, 0, 0, k, 0, 0);
  ctx.clearRect(0, 0, frame.w, frame.h);
}

// Assigning a canvas its own width clears its bitmap at the size it has and
// resets its context, so no clip or transform a throwing draw left behind
// outlives it.
function clearCanvas(canvas: HTMLCanvasElement): void {
  const { width } = canvas;
  canvas.width = width;
}

// Undefined for a frame of no extent, so no holder measures in it.
function getCanvasSizing(
  policy: SizingPolicy,
  displayedWidthPx: number,
  heightPx: number | undefined,
  devicePixelRatio: number,
): CanvasSizing | undefined {
  if (displayedWidthPx === 0 || heightPx === 0) {
    return undefined;
  }
  const frameWidthDu = getFrameWidthDu(
    policy.sizing,
    displayedWidthPx,
    policy.zoomFrameWidthDu,
  );
  const { backingWidthPx, devicePxPerDu } = getScreenCanvasBacking({
    displayedWidthPx,
    devicePixelRatio,
    resolution: policy.resolution,
    frameWidthDu,
  });
  return {
    displayedWidthPx,
    frameWidthDu,
    backingWidthPx,
    devicePxPerDu,
    devicePxPerCssPx: devicePixelRatio * policy.resolution,
    heightPx,
  };
}

function context2d(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = canvas.getContext("2d");
  if (ctx === null) {
    throw new Error("The canvas has no 2D context");
  }
  return ctx;
}

function fontIds(fonts: FontInfo[]): string[] {
  return fonts.map(getFontInfoId).sort();
}

function sameValues(a: readonly unknown[], b: readonly unknown[]): boolean {
  return a.length === b.length && a.every((v, i) => Object.is(v, b[i]));
}

function sameFields<T extends Record<string, unknown>>(a: T, b: T): boolean {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  return [...keys].every((k) => Object.is(a[k], b[k]));
}
