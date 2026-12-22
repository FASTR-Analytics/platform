// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { assertNever, contrastColor, RectCoordsDims } from "../deps.ts";
import type { CaretBox, HitTarget, LayoutGapColDivider } from "../deps.ts";
import type { HolderPeer } from "../editing_types.ts";
import type { OverlayTokens } from "./overlay_tokens.tsx";
import type { PeerText } from "./peer_texts.ts";

// What the overlay is painted with. The context is in the DU of the picture
// shown, and a line's width and a label's size are in CSS px, so they are the
// same at every size of the picture.
export type OverlayBrush = {
  ctx: CanvasRenderingContext2D;
  frameWidthDu: number;
  duPerCssPx: number;
  tokens: OverlayTokens;
};

export type OverlayLine = {
  color: string;
  widthPx: number;
  isDashed?: boolean;
  opacity?: number;
};

export type OverlayFill = { color: string; opacity: number };

// A target that is selected, by the viewer, by peers or by both, the peers by
// label.
export type OutlinedTarget = {
  hitBounds: RectCoordsDims;
  isSelected: boolean;
  peers: HolderPeer[];
  // Those of the peers whose labels are on the target, and not at their carets.
  labelled: HolderPeer[];
};

// What the text being edited shows of its editor.
export type TextMarks = {
  bounds: RectCoordsDims;
  selectionRects: RectCoordsDims[];
  // Undefined while no caret is seen: a selection, a blink, another focus.
  caret: CaretBox | undefined;
};

export type EditOverlay = {
  boundaries: HitTarget[];
  hovered: { target: HitTarget; isSelected: boolean } | undefined;
  outlined: OutlinedTarget[];
  // What the gesture that drags draws, in place of the hovered target.
  paintGesture: ((brush: OverlayBrush) => void) | undefined;
  textMarks: TextMarks | undefined;
  // By label in each text.
  peerTexts: PeerText[];
};

export function paintEditOverlay(
  brush: OverlayBrush,
  { boundaries, hovered, outlined, paintGesture, textMarks, peerTexts }:
    EditOverlay,
): void {
  const { duPerCssPx, tokens } = brush;
  const readColor = createColorReader();
  for (const target of boundaries) {
    paintBoundary(brush, target);
  }
  if (paintGesture !== undefined) {
    paintGesture(brush);
  } else if (hovered !== undefined) {
    paintHovered(brush, hovered.target, hovered.isSelected);
  }
  for (const target of outlined) {
    paintOutlines(brush, target);
  }
  for (const target of outlined) {
    paintPeerLabels(brush, target, readColor);
  }
  if (textMarks !== undefined) {
    const { bounds, selectionRects } = textMarks;
    paintRect(brush, getEditedTextRcd(bounds, duPerCssPx), {
      line: { color: tokens.primary, widthPx: TEXT_LINE_PX, isDashed: true },
    });
    paintTextSelection(brush, selectionRects, tokens.primary);
  }
  for (const { peer, selectionRects } of peerTexts) {
    paintTextSelection(brush, selectionRects, peer.color);
  }
  for (const { peer, caret } of peerTexts) {
    paintCaret(brush, caret, peer.color);
  }
  for (const peerText of peerTexts) {
    paintCaretLabel(brush, peerText, readColor);
  }
  if (textMarks?.caret !== undefined) {
    const { caret } = textMarks;
    const ringed = insetRcd(
      getCaretRcd(caret, duPerCssPx),
      -CARET_RING_PX * duPerCssPx,
    );
    paintRect(brush, ringed, { fill: { color: tokens.base100, opacity: 1 } });
    paintCaret(brush, caret, tokens.baseContent);
  }
}

// The bounds of the text being edited as they are drawn, inside which a press is
// the text's.
export function getEditedTextRcd(
  bounds: RectCoordsDims,
  duPerCssPx: number,
): RectCoordsDims {
  return insetRcd(bounds, -TEXT_MARGIN_PX * duPerCssPx);
}

export function paintRect(
  { ctx, duPerCssPx }: OverlayBrush,
  rcd: RectCoordsDims,
  { fill, line }: { fill?: OverlayFill; line?: OverlayLine },
): void {
  ctx.save();
  if (fill !== undefined) {
    ctx.globalAlpha = fill.opacity;
    ctx.fillStyle = fill.color;
    ctx.fillRect(rcd.x(), rcd.y(), rcd.w(), rcd.h());
  }
  if (line !== undefined) {
    setLine(ctx, line, duPerCssPx);
    ctx.strokeRect(rcd.x(), rcd.y(), rcd.w(), rcd.h());
  }
  ctx.restore();
}

export function paintDivider(
  { ctx, duPerCssPx }: OverlayBrush,
  { x, y1, y2 }: LayoutGapColDivider["line"],
  line: OverlayLine,
): void {
  ctx.save();
  setLine(ctx, line, duPerCssPx);
  ctx.beginPath();
  ctx.moveTo(x, y1);
  ctx.lineTo(x, y2);
  ctx.stroke();
  ctx.restore();
}

// Gives any CSS colour as `rgb()`.
type ColorReader = (color: string) => string;

const BOUNDARY_PX = 1;
const HOVERED_FILL_OPACITY = 0.1;
const HOVERED_LINE_PX = 1;
const HOVERED_DIVIDER_PX = 2;
const OUTLINE_PX = 2;
const DASH_PX = [6, 4];

const LABEL_FONT_PX = 12;
const LABEL_FONT_WEIGHT = 700;
const LABEL_HEIGHT_PX = 16;
const LABEL_PADDING_PX = 4;
const LABEL_GAP_PX = 4;

const TEXT_MARGIN_PX = 4;
const TEXT_LINE_PX = 1;
const TEXT_SELECTION_OPACITY = 0.25;
const CARET_PX = 2;
const CARET_RING_PX = 1;

function setLine(
  ctx: CanvasRenderingContext2D,
  { color, widthPx, isDashed = false, opacity = 1 }: OverlayLine,
  duPerCssPx: number,
): void {
  ctx.globalAlpha = opacity;
  ctx.strokeStyle = color;
  ctx.lineWidth = widthPx * duPerCssPx;
  ctx.setLineDash(isDashed ? DASH_PX.map((px) => px * duPerCssPx) : []);
}

function paintBoundary(brush: OverlayBrush, target: HitTarget): void {
  const line = { color: brush.tokens.border, widthPx: BOUNDARY_PX };
  switch (target.kind) {
    case "item":
      return paintRect(brush, target.hitBounds, {
        line: { ...line, isDashed: true },
      });
    case "divider":
      return paintDivider(brush, target.divider.line, line);
    default:
      return assertNever(target);
  }
}

// The outline of a selected target stands where its hover's line would.
function paintHovered(
  brush: OverlayBrush,
  target: HitTarget,
  isSelected: boolean,
): void {
  const color = brush.tokens.primary;
  switch (target.kind) {
    case "item":
      return paintRect(brush, target.hitBounds, {
        fill: { color, opacity: HOVERED_FILL_OPACITY },
        line: isSelected ? undefined : { color, widthPx: HOVERED_LINE_PX },
      });
    case "divider":
      return paintDivider(brush, target.divider.line, {
        color,
        widthPx: HOVERED_DIVIDER_PX,
      });
    default:
      return assertNever(target);
  }
}

// One inside another, the viewer's outermost, so every colour is seen.
function paintOutlines(
  brush: OverlayBrush,
  { hitBounds, isSelected, peers }: OutlinedTarget,
): void {
  const colors = [
    ...(isSelected ? [brush.tokens.primary] : []),
    ...peers.map((peer) => peer.color),
  ];
  for (const [i, color] of colors.entries()) {
    const inset = i * OUTLINE_PX * brush.duPerCssPx;
    paintRect(brush, insetRcd(hitBounds, inset), {
      line: { color, widthPx: OUTLINE_PX },
    });
  }
}

function insetRcd(rcd: RectCoordsDims, inset: number): RectCoordsDims {
  const across = Math.min(inset, rcd.w() / 2);
  const down = Math.min(inset, rcd.h() / 2);
  return new RectCoordsDims([
    rcd.x() + across,
    rcd.y() + down,
    rcd.w() - 2 * across,
    rcd.h() - 2 * down,
  ]);
}

function paintPeerLabels(
  brush: OverlayBrush,
  { hitBounds, isSelected, peers, labelled }: OutlinedTarget,
  readColor: ColorReader,
): void {
  const { duPerCssPx } = brush;
  const byLabel = Map.groupBy(labelled, (peer) => peer.label);
  const height = LABEL_HEIGHT_PX * duPerCssPx;
  // The outlines are centred on the hit rect's edge, so the outermost reaches
  // half its width past it.
  const reach = OUTLINE_PX / 2 * duPerCssPx;
  const outlines = (peers.length + (isSelected ? 1 : 0)) * 2 * reach;
  const above = hitBounds.y() - reach - height;
  const isAbove = above >= 0;
  const y = isAbove ? above : hitBounds.y() - reach + outlines;
  let x = hitBounds.x() - reach + (isAbove ? 0 : outlines);
  for (const [peer] of byLabel.values()) {
    const width = measureLabel(brush, peer.label);
    paintLabel(brush, peer, { x, y, width }, readColor);
    x += width + LABEL_GAP_PX * duPerCssPx;
  }
}

// Above the caret and to its right, and where the frame has no room there,
// below it or as far left as it takes.
function paintCaretLabel(
  brush: OverlayBrush,
  { peer, caret }: PeerText,
  readColor: ColorReader,
): void {
  const { frameWidthDu, duPerCssPx } = brush;
  const caretRcd = getCaretRcd(caret, duPerCssPx);
  const above = caretRcd.y() - LABEL_HEIGHT_PX * duPerCssPx;
  const width = measureLabel(brush, peer.label);
  paintLabel(brush, peer, {
    x: Math.max(0, Math.min(caretRcd.x(), frameWidthDu - width)),
    y: above >= 0 ? above : caretRcd.bottomY(),
    width,
  }, readColor);
}

function labelFont({ duPerCssPx, tokens }: OverlayBrush): string {
  const size = LABEL_FONT_PX * duPerCssPx;
  return `${LABEL_FONT_WEIGHT} ${size}px ${tokens.sansFamily}`;
}

function measureLabel(brush: OverlayBrush, label: string): number {
  const { ctx, duPerCssPx } = brush;
  ctx.save();
  ctx.font = labelFont(brush);
  const { width } = ctx.measureText(label);
  ctx.restore();
  return width + 2 * LABEL_PADDING_PX * duPerCssPx;
}

function paintLabel(
  brush: OverlayBrush,
  { label, color }: HolderPeer,
  { x, y, width }: { x: number; y: number; width: number },
  readColor: ColorReader,
): void {
  const { ctx, duPerCssPx, tokens } = brush;
  const height = LABEL_HEIGHT_PX * duPerCssPx;
  ctx.save();
  ctx.font = labelFont(brush);
  ctx.textBaseline = "middle";
  ctx.fillStyle = color;
  ctx.fillRect(x, y, width, height);
  ctx.fillStyle = contrastColor(readColor(color), [
    readColor(tokens.base100),
    readColor(tokens.baseContent),
  ]);
  ctx.fillText(label, x + LABEL_PADDING_PX * duPerCssPx, y + height / 2);
  ctx.restore();
}

function paintTextSelection(
  brush: OverlayBrush,
  selectionRects: RectCoordsDims[],
  color: string,
): void {
  for (const rcd of selectionRects) {
    paintRect(brush, rcd, {
      fill: { color, opacity: TEXT_SELECTION_OPACITY },
    });
  }
}

function paintCaret(brush: OverlayBrush, caret: CaretBox, color: string): void {
  paintRect(brush, getCaretRcd(caret, brush.duPerCssPx), {
    fill: { color, opacity: 1 },
  });
}

function getCaretRcd(
  { x, top, bottom }: CaretBox,
  duPerCssPx: number,
): RectCoordsDims {
  const width = CARET_PX * duPerCssPx;
  return new RectCoordsDims([x - width / 2, top, width, bottom - top]);
}

// contrastColor parses fewer colours than CSS has, and a palette or a peer may
// be in any of them, so the browser draws each and its pixel is read.
function createColorReader(): ColorReader {
  let ctx: OffscreenCanvasRenderingContext2D | undefined;
  return (color) => {
    ctx ??= createPixelContext();
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, 1, 1);
    const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
    return `rgb(${r}, ${g}, ${b})`;
  };
}

function createPixelContext(): OffscreenCanvasRenderingContext2D {
  const ctx = new OffscreenCanvas(1, 1).getContext("2d", {
    willReadFrequently: true,
  });
  if (ctx === null) {
    throw new Error("An offscreen canvas has no 2D context");
  }
  return ctx;
}
