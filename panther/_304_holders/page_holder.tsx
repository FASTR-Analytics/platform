// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  batch,
  createEffect,
  createSignal,
  onCleanup,
  onMount,
} from "solid-js";
import {
  createCanvasSurface,
  type Shown,
  type SurfacePointer,
} from "./_internal/canvas_surface.tsx";
import {
  buildHitRegions,
  findHitTarget,
  getDividerSnaps,
  getFontsForPage,
  getNearestDividerSnap,
  PageRenderer,
  RectCoordsDims,
} from "./deps.ts";
import type {
  CanvasRenderContext,
  DividerDragUpdate,
  DividerSnap,
  MeasuredPage,
  PageHitTarget,
  PageHitTargetColDivider,
  PageHitTargetLayoutItem,
  PageInputs,
  Pt,
} from "./deps.ts";
import { HolderNotice } from "./_holder_notice.tsx";

export type EditableHoverStyle = {
  fillColor?: string;
  strokeColor?: string;
  strokeWidth?: number;
  showLayoutBoundaries?: boolean;
};

export type LayoutItemSwapUpdate = {
  sourceNodeId: string;
  targetNodeId: string;
};

type Props = {
  pageInputs?: PageInputs;
  canvasElementId?: string;
  // The page's DU frame (Stage 1: zoom). The page always lays out zoom, in a
  // frame pageWidthDu wide by pageHeightDu tall — pass both as a matched aspect
  // pair. Use REFERENCE_WIDTH_DU (1000) for the default frame, or widen it for a
  // roomier canvas without retuning styles (this breaks cross-page text
  // consistency by design — see PROTOCOL_ALL_SIZING.md).
  pageWidthDu: number;
  pageHeightDu: number;
  fitWithin?: boolean;
  simpleError?: boolean;
  // The overflow notice is for the page's author, not an audience.
  hideOverflowNotice?: boolean;
  externalError?: string;
  // Sharpness only (Stage 2). 1 = native-crisp on screen. Never changes layout.
  resolution?: number;
  hoverStyle?: EditableHoverStyle;
  onClick?: (target: PageHitTarget) => void;
  onContextMenu?: (e: MouseEvent, target: PageHitTarget) => void;
  onHover?: (target: PageHitTarget | undefined) => void;
  onMeasured?: (measured: MeasuredPage) => void;
  onDividerDrag?: (update: DividerDragUpdate) => void;
  onLayoutItemSwap?: (update: LayoutItemSwapUpdate) => void;
  dragStyle?: EditableHoverStyle;
};

const DEFAULT_HOVER_STYLE: EditableHoverStyle = {
  fillColor: "rgba(0, 112, 243, 0.1)",
  strokeColor: "rgba(0, 112, 243, 0.8)",
  strokeWidth: 2,
};

const DEFAULT_DRAG_STYLE: EditableHoverStyle = {
  fillColor: "rgba(16, 185, 129, 0.15)",
  strokeColor: "rgba(16, 185, 129, 0.8)",
  strokeWidth: 2,
};

// How far the pointer moves before a press on an item is a drag, and before
// a divider's release is a drop.
const DRAG_THRESHOLD_DU = 5;

export function PageHolder(p: Props) {
  // Fixed at mount, since it decides the overlay canvas and the pointer's
  // listeners: a consumer remounts the holder (a keyed Show) to change it.
  const interactive = !!(
    p.onClick ||
    p.onContextMenu ||
    p.onHover ||
    p.onDividerDrag ||
    p.onLayoutItemSwap ||
    p.onMeasured
  );

  const [currentHit, setCurrentHit] = createSignal<PageHitTarget>();
  const [isCanvasHovered, setIsCanvasHovered] = createSignal(false);
  const [dragState, setDragState] = createSignal<DragState>();
  let pendingItemDrag: PendingItemDrag | undefined;
  let justFinishedDrag = false;
  let pressCancelled = false;

  const surface = createCanvasSurface<
    PageInputs,
    MeasuredPage,
    PageHitTarget[]
  >({
    name: "PageHolder",
    overlay: interactive,
    canvasElementId: () => p.canvasElementId,
    sizingPolicy: () => ({
      sizing: "zoom",
      zoomFrameWidthDu: p.pageWidthDu,
      resolution: p.resolution ?? 1,
      frameAspect: p.pageWidthDu / p.pageHeightDu,
      containerFit: p.fitWithin ? "letterbox" : "width",
    }),
    inputs: () => p.externalError ? undefined : p.pageInputs,
    repaintOn: () => [p.pageHeightDu],
    fonts: getFontsForPage,
    measure: (rc, canvasSizing, inputs) =>
      measurePageInFrame(
        rc,
        { w: canvasSizing.frameWidthDu, h: p.pageHeightDu },
        inputs,
      ),
    render: PageRenderer.render,
    onShown: interactive ? (measured) => p.onMeasured?.(measured) : undefined,
    buildHits: buildHitRegions,
    onPointer: interactive ? handlePointer : undefined,
    cursor: interactive ? cursor : undefined,
  });

  const hitAt = (point: Pt) =>
    findHitTarget(surface.hits() ?? [], point.x, point.y);
  // A render that throws, or inputs that become undefined, clear the picture
  // and every target with it, so the target found at the pointer's last move
  // counts only while a page is shown.
  const hovered = () =>
    surface.shown() === undefined ? undefined : currentHit();

  if (interactive) {
    createEffect(() => {
      const hit = hovered();
      const regions = surface.hits() ?? [];
      const canvasHovered = isCanvasHovered();
      const drag = dragState();
      surface.paintOverlay((ctx, canvasSizing) => {
        const style = p.hoverStyle ?? DEFAULT_HOVER_STYLE;
        const screenPixelSize = canvasSizing.frameWidthDu /
          canvasSizing.displayedWidthPx;

        if (canvasHovered && style.showLayoutBoundaries) {
          const hitLayoutId = hit?.type === "layoutItem"
            ? hit.node.id
            : undefined;
          for (
            const region of regions.filter((r) => r.type === "layoutItem")
          ) {
            renderBoundary(
              ctx,
              region,
              hitLayoutId === region.node.id,
              screenPixelSize,
            );
          }
          for (const region of regions.filter(isTextHitTarget)) {
            renderBoundary(
              ctx,
              region,
              hit?.type === region.type,
              screenPixelSize,
            );
          }
          for (
            const region of regions.filter((r) => r.type === "colDivider")
          ) {
            if (!isSameDivider(hit, region)) {
              renderDividerLine(ctx, region, false, screenPixelSize);
            }
          }
        }

        if (drag?.type === "divider") {
          const { line } = drag.target.gap;
          const snapX = getNearestDividerSnap(
            drag.snaps,
            line.x + drag.currentX - drag.startX,
          )?.x ?? line.x;
          ctx.strokeStyle = "rgba(0, 112, 243, 0.9)";
          ctx.lineWidth = 2 * screenPixelSize;
          ctx.beginPath();
          ctx.moveTo(snapX, line.y1);
          ctx.lineTo(snapX, line.y2);
          ctx.stroke();
        } else if (drag?.type === "layoutItem") {
          const dStyle = p.dragStyle ?? DEFAULT_DRAG_STYLE;
          renderDragSource(ctx, drag.source, dStyle, screenPixelSize);
          if (drag.dropTarget) {
            renderDropTarget(ctx, drag.dropTarget, dStyle, screenPixelSize);
          }
          renderDragGhost(
            ctx,
            drag.source,
            dStyle,
            screenPixelSize,
            drag.currentX - drag.startX,
            drag.currentY - drag.startY,
          );
        } else if (hit) {
          renderHover(ctx, hit, style, screenPixelSize);
        }
      });

      p.onHover?.(drag ? undefined : hit);
    });

    onMount(() => {
      document.addEventListener("keydown", handleKeyDown);
      onCleanup(() => document.removeEventListener("keydown", handleKeyDown));
    });
  }

  function handlePointer(...[kind, point, event]: SurfacePointer): void {
    switch (kind) {
      case "enter":
        setIsCanvasHovered(true);
        return;
      case "move":
        return handlePointerMove(point);
      case "leave":
        return handlePointerLeave();
      case "down":
        return handlePointerDown(point, event);
      case "up":
        return handlePointerUp(point, event);
      case "cancel":
        return handlePointerCancel(event);
      case "click":
        return handleClick();
      case "contextmenu":
        return handleContextMenu(point, event);
    }
  }

  function handlePointerMove(point: Pt | undefined): void {
    if (point === undefined) {
      return;
    }
    const drag = dragState();

    if (drag?.type === "divider") {
      setDragState({ ...drag, currentX: point.x });
      return;
    }

    if (pendingItemDrag) {
      const dx = point.x - pendingItemDrag.startX;
      const dy = point.y - pendingItemDrag.startY;
      if (
        Math.abs(dx) > DRAG_THRESHOLD_DU || Math.abs(dy) > DRAG_THRESHOLD_DU
      ) {
        setDragState({
          type: "layoutItem",
          source: pendingItemDrag.source,
          dropTarget: undefined,
          startX: pendingItemDrag.startX,
          startY: pendingItemDrag.startY,
          currentX: point.x,
          currentY: point.y,
        });
        pendingItemDrag = undefined;
      }
      return;
    }

    const hit = hitAt(point);
    if (drag?.type === "layoutItem") {
      setDragState({
        ...drag,
        dropTarget:
          hit?.type === "layoutItem" && hit.node.id !== drag.source.node.id
            ? hit
            : undefined,
        currentX: point.x,
        currentY: point.y,
      });
      return;
    }

    setCurrentHit(hit);
  }

  function handlePointerDown(point: Pt | undefined, e: PointerEvent): void {
    pressCancelled = false;
    const hit = hovered();
    if (hit === undefined || point === undefined) {
      return;
    }

    if (hit.type === "colDivider" && p.onDividerDrag) {
      e.preventDefault();
      surface.setPointerCapture(e.pointerId);
      const mPage = surface.shown()?.measured;
      setDragState({
        type: "divider",
        target: hit,
        startX: point.x,
        currentX: point.x,
        snaps: mPage?.type === "freeform"
          ? getDividerSnaps(mPage.mLayout, hit.gap)
          : [],
      });
      return;
    }

    if (hit.type === "layoutItem" && p.onLayoutItemSwap) {
      e.preventDefault();
      surface.setPointerCapture(e.pointerId);
      pendingItemDrag = { source: hit, startX: point.x, startY: point.y };
    }
  }

  function handlePointerUp(point: Pt | undefined, e: PointerEvent): void {
    if (pendingItemDrag) {
      surface.releasePointerCapture(e.pointerId);
      pendingItemDrag = undefined;
      return;
    }

    const drag = dragState();
    if (!drag) return;

    surface.releasePointerCapture(e.pointerId);
    justFinishedDrag = true;

    if (drag.type === "divider") {
      const deltaX = (point?.x ?? drag.startX) - drag.startX;
      if (Math.abs(deltaX) > DRAG_THRESHOLD_DU) {
        const update = getNearestDividerSnap(
          drag.snaps,
          drag.target.gap.line.x + deltaX,
        )?.update;
        if (update) {
          p.onDividerDrag?.(update);
        }
      }
    } else if (drag.dropTarget) {
      p.onLayoutItemSwap?.({
        sourceNodeId: drag.source.node.id,
        targetNodeId: drag.dropTarget.node.id,
      });
    }

    setDragState(undefined);
  }

  function handlePointerCancel(e: PointerEvent): void {
    if (pendingItemDrag) {
      surface.releasePointerCapture(e.pointerId);
      pendingItemDrag = undefined;
      return;
    }
    if (dragState()) {
      surface.releasePointerCapture(e.pointerId);
      setDragState(undefined);
    }
  }

  function handlePointerLeave(): void {
    batch(() => {
      setIsCanvasHovered(false);
      if (!dragState()) {
        setCurrentHit(undefined);
      }
    });
  }

  function handleClick(): void {
    if (justFinishedDrag) {
      justFinishedDrag = false;
      return;
    }
    if (pressCancelled) return;
    const hit = hovered();
    if (hit) {
      p.onClick?.(hit);
    }
  }

  function handleKeyDown(e: KeyboardEvent): void {
    if (e.key === "Escape" && dragState()) {
      pressCancelled = true;
      setDragState(undefined);
    }
  }

  function handleContextMenu(point: Pt | undefined, e: MouseEvent): void {
    if (!p.onContextMenu || point === undefined) return;
    const hit = hitAt(point);
    if (hit) {
      e.preventDefault();
      p.onContextMenu(e, hit);
    }
  }

  function cursor(): string {
    const drag = dragState();
    if (drag) {
      return drag.type === "divider" ? "col-resize" : "grabbing";
    }
    const hit = hovered();
    if (hit?.type === "colDivider") return "col-resize";
    if (hit?.type === "layoutItem" && p.onLayoutItemSwap) return "grab";
    return hit ? "pointer" : "default";
  }

  const errorText = () => {
    const message = surface.error();
    return message === undefined ? undefined : `Bad chart config: ${message}`;
  };

  return (
    <surface.View>
      <HolderNotice
        error={p.externalError || errorText()}
        overflow={(surface.shown()?.measured.overflow ?? false) &&
          !p.hideOverflowNotice}
        simple={p.simpleError}
      />
    </surface.View>
  );
}

function measurePageInFrame(
  rc: CanvasRenderContext,
  frame: { w: number; h: number },
  inputs: PageInputs,
): Shown<MeasuredPage> {
  const bounds = new RectCoordsDims([0, 0, frame.w, frame.h]);
  return { measured: PageRenderer.measure(rc, bounds, inputs), frame };
}

function isSameDivider(
  hit: PageHitTarget | undefined,
  divider: PageHitTargetColDivider,
): boolean {
  return hit?.type === "colDivider" &&
    hit.gap.colsNodeId === divider.gap.colsNodeId &&
    hit.gap.afterColIndex === divider.gap.afterColIndex;
}

function renderBoundary(
  ctx: CanvasRenderingContext2D,
  target: PageHitTarget,
  isHovered: boolean,
  screenPixelSize: number,
) {
  if (isHovered) return;
  const { rcd } = target;
  ctx.save();
  ctx.strokeStyle = "rgba(100, 100, 100, 0.6)";
  ctx.lineWidth = screenPixelSize;
  ctx.setLineDash([6 * screenPixelSize, 4 * screenPixelSize]);
  const inset = screenPixelSize;
  ctx.strokeRect(
    rcd.x() + inset,
    rcd.y() + inset,
    rcd.w() - inset * 2,
    rcd.h() - inset * 2,
  );
  ctx.restore();
}

function renderHover(
  ctx: CanvasRenderingContext2D,
  target: PageHitTarget,
  style: EditableHoverStyle,
  screenPixelSize: number,
) {
  // Dividers get a thicker blue line, not a rect
  if (target.type === "colDivider") {
    renderDividerLine(ctx, target, true, screenPixelSize);
    return;
  }

  const { rcd } = target;

  if (style.fillColor) {
    ctx.fillStyle = style.fillColor;
    ctx.fillRect(rcd.x(), rcd.y(), rcd.w(), rcd.h());
  }

  if (style.strokeColor) {
    ctx.strokeStyle = style.strokeColor;
    ctx.lineWidth = (style.strokeWidth ?? 2) * screenPixelSize;
    ctx.strokeRect(rcd.x(), rcd.y(), rcd.w(), rcd.h());
  }
}

function isTextHitTarget(target: PageHitTarget): boolean {
  return [
    "coverTitle",
    "coverSubtitle",
    "coverAuthor",
    "coverDate",
    "coverWatermark",
    "sectionTitle",
    "sectionSubtitle",
    "sectionWatermark",
    "headerText",
    "subHeaderText",
    "dateText",
    "footerText",
    "freeformWatermark",
  ].includes(target.type);
}

function renderDragSource(
  ctx: CanvasRenderingContext2D,
  source: PageHitTargetLayoutItem,
  style: EditableHoverStyle,
  screenPixelSize: number,
) {
  const { rcd } = source;
  ctx.save();
  ctx.strokeStyle = style.strokeColor ?? "rgba(16, 185, 129, 0.8)";
  ctx.lineWidth = (style.strokeWidth ?? 2) * screenPixelSize;
  ctx.setLineDash([6 * screenPixelSize, 4 * screenPixelSize]);
  ctx.strokeRect(rcd.x(), rcd.y(), rcd.w(), rcd.h());
  ctx.restore();
}

function renderDropTarget(
  ctx: CanvasRenderingContext2D,
  target: PageHitTargetLayoutItem,
  style: EditableHoverStyle,
  screenPixelSize: number,
) {
  const { rcd } = target;
  if (style.fillColor) {
    ctx.fillStyle = style.fillColor;
    ctx.fillRect(rcd.x(), rcd.y(), rcd.w(), rcd.h());
  }
  if (style.strokeColor) {
    ctx.strokeStyle = style.strokeColor;
    ctx.lineWidth = (style.strokeWidth ?? 2) * screenPixelSize;
    ctx.strokeRect(rcd.x(), rcd.y(), rcd.w(), rcd.h());
  }
}

function renderDragGhost(
  ctx: CanvasRenderingContext2D,
  source: PageHitTargetLayoutItem,
  style: EditableHoverStyle,
  screenPixelSize: number,
  deltaX: number,
  deltaY: number,
) {
  const { rcd } = source;
  const x = rcd.x() + deltaX;
  const y = rcd.y() + deltaY;
  ctx.save();
  ctx.globalAlpha = 0.5;
  if (style.fillColor) {
    ctx.fillStyle = style.fillColor;
    ctx.fillRect(x, y, rcd.w(), rcd.h());
  }
  if (style.strokeColor) {
    ctx.strokeStyle = style.strokeColor;
    ctx.lineWidth = (style.strokeWidth ?? 2) * screenPixelSize;
    ctx.strokeRect(x, y, rcd.w(), rcd.h());
  }
  ctx.restore();
}

function renderDividerLine(
  ctx: CanvasRenderingContext2D,
  target: PageHitTargetColDivider,
  isHovered: boolean,
  screenPixelSize: number,
) {
  const { gap } = target;

  if (isHovered) {
    ctx.strokeStyle = "rgba(0, 112, 243, 0.9)";
    ctx.lineWidth = 2 * screenPixelSize;
  } else {
    ctx.strokeStyle = "rgba(100, 100, 100, 0.6)";
    ctx.lineWidth = screenPixelSize;
  }

  ctx.beginPath();
  ctx.moveTo(gap.line.x, gap.line.y1);
  ctx.lineTo(gap.line.x, gap.line.y2);
  ctx.stroke();
}

type PendingItemDrag = {
  source: PageHitTargetLayoutItem;
  startX: number;
  startY: number;
};

type DragState =
  | {
    type: "divider";
    target: PageHitTargetColDivider;
    startX: number;
    currentX: number;
    snaps: DividerSnap[];
  }
  | {
    type: "layoutItem";
    source: PageHitTargetLayoutItem;
    dropTarget: PageHitTargetLayoutItem | undefined;
    startX: number;
    startY: number;
    currentX: number;
    currentY: number;
  };
