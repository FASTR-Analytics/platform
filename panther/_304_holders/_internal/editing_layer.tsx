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
} from "solid-js";
import {
  assertNever,
  getHitTarget,
  getHitTargets,
  isSameItemTarget,
} from "../deps.ts";
import type { Hit, HitTarget, ItemTarget, Pt } from "../deps.ts";
import type { HolderPeer } from "../editing_types.ts";
import type { SurfacePointer } from "./canvas_surface.tsx";
import {
  type EditOverlay,
  type OutlinedTarget,
  type OverlayBrush,
  paintEditOverlay,
} from "./edit_overlay.ts";
import { createOverlayTokens } from "./overlay_tokens.tsx";
import { createPeerTexts } from "./peer_texts.ts";
import { getTargetKey } from "./target_key.ts";
import {
  createTextEditing,
  type DrawnText,
  type TextEditingConfig,
  type TextEditingProps,
} from "./text_editing.tsx";

// The props every editable holder takes and hands to its layer.
export type EditingProps = TextEditingProps & {
  selected?: ItemTarget[];
  // Asks for a selection, which is the consumer's.
  onSelectedChange?: (selected: ItemTarget[]) => void;
  peers?: HolderPeer[];
  // The target is undefined on empty ground and on a divider. The holder never
  // prevents the event's default, since only its consumer knows whether it shows
  // a menu of its own.
  onContextMenu?: (target: ItemTarget | undefined, event: MouseEvent) => void;
};

// A drag, in the DU of the picture shown.
export type Drag = {
  from: Pt;
  to: Pt;
  // What is under the pointer, unless `isEditable` refuses it.
  over: Hit | undefined;
};

// What a press of the primary button on a hit holds.
export type Gesture = {
  // The cursor over the hit.
  cursor: string;
  // Called at the press.
  hold: () => HeldGesture;
};

export type HeldGesture = {
  // The cursor while it drags.
  cursor: string;
  // Whether a pointer pressed at `from` and now at `to` drags what is held. A
  // press released before it does is a click.
  drags: (from: Pt, to: Pt) => boolean;
  paint: (brush: OverlayBrush, drag: Drag) => void;
  drop: (drag: Drag) => void;
};

export type EditingLayerConfig = TextEditingConfig & {
  props: EditingProps;
  // Whether every target is outlined while the pointer is over the canvas.
  showBoundaries: () => boolean;
  getGesture: (hit: Hit) => Gesture | undefined;
};

export type EditingLayer = {
  // What the holder draws over the inputs it is given.
  drawnTexts: () => DrawnText[];
  onPointer: (...pointer: SurfacePointer) => void;
  cursor: () => string;
  onKeyDown: (event: KeyboardEvent) => void;
  // The hidden text editor, for the surface's frame box.
  EditorElement: () => JSX.Element;
  // What the overlay's tokens are read from, for the holder to render.
  TokenElements: () => JSX.Element;
};

export function createEditingLayer(config: EditingLayerConfig): EditingLayer {
  const { props, surface, showBoundaries, getGesture } = config;
  const text = createTextEditing(config);
  // The last event of a pointer over the canvas, for the place it left it at.
  const [pointer, setPointer] = createSignal<MouseEvent>();
  const isPointerOver = createMemo(() => pointer() !== undefined);
  const [held, setHeld] = createSignal<Held>();
  const isOverText = createMemo(() => {
    const event = pointer();
    return text.isSelecting() ||
      (event !== undefined && text.holds(surface().pointAt(event)));
  });
  // What the pointer is over, or what it holds, and nothing over the text being
  // edited. It is hit again at every paint of the picture, so a target that
  // moves under a still pointer is followed. The hits of one target share its
  // hit rect, so a move that stays on a target changes nothing, whatever it hits
  // inside it.
  const hovered = createMemo<Hit | undefined>(
    () => {
      const event = pointer();
      const pressed = held()?.hit;
      return pressed ??
        (event && !isOverText()
          ? surface().hitAt(surface().pointAt(event))
          : undefined);
    },
    undefined,
    { equals: (a, b) => a?.hitBounds === b?.hitBounds },
  );
  const tokens = createOverlayTokens();
  const peersByLabel = createMemo(() =>
    (props.peers ?? []).toSorted((a, b) => a.label.localeCompare(b.label))
  );
  const peerTexts = createPeerTexts({
    peers: peersByLabel,
    picture: text.picture,
    geometryOf: text.geometryOf,
  });
  // The click and the double click of a press that dragged, that the edited text
  // took or that a context menu ended are none of the viewer's on a target.
  let isPressSpent = false;

  const selected = (): ItemTarget[] => props.selected ?? [];
  const isSelected = (target: ItemTarget): boolean =>
    selected().some((other) => isSameItemTarget(other, target));
  const isEdited = (target: ItemTarget): boolean => {
    const edited = text.target();
    return edited !== undefined && isSameItemTarget(edited, target);
  };
  const isRefused = (hit: Hit): boolean => {
    const target = getItemTarget(hit);
    return target !== undefined && props.isEditable?.(target) === false;
  };
  const gestureOn = (hit: Hit | undefined): Gesture | undefined =>
    hit === undefined || props.readOnly || isRefused(hit)
      ? undefined
      : getGesture(hit);
  const dragTo = (from: Pt, to: Pt): Drag => {
    const under = surface().hitAt(to);
    return {
      from,
      to,
      over: under && isRefused(under) ? undefined : under,
    };
  };

  function askFor(next: ItemTarget[]): void {
    const now = selected();
    const isSame = next.length === now.length && next.every(isSelected);
    if (!isSame) {
      props.onSelectedChange?.(next);
    }
  }

  function press(point: Pt | undefined, event: PointerEvent): void {
    isPressSpent = text.press(point, event);
    if (isPressSpent) {
      return;
    }
    const hit = surface().hitAt(point);
    const gesture = gestureOn(hit);
    // A press of another button holds nothing: a right press asks for a context
    // menu, which some systems open at the press and others at the release.
    if (
      point === undefined || hit === undefined || gesture === undefined ||
      event.button !== PRIMARY_BUTTON
    ) {
      return;
    }
    surface().setPointerCapture(event.pointerId);
    const holding = gesture.hold();
    setHeld({
      hit,
      gesture: holding,
      pointerId: event.pointerId,
      from: point,
      to: point,
      isDragged: holding.drags(point, point),
    });
  }

  function move(point: Pt | undefined, event: PointerEvent): void {
    const h = held();
    batch(() => {
      setPointer(event);
      if (h !== undefined && point !== undefined) {
        const isDragged = h.isDragged || h.gesture.drags(h.from, point);
        setHeld({ ...h, to: point, isDragged });
      }
    });
    text.dragTo(point);
  }

  // Ends what is held, dropping nothing, and gives it back.
  function letGo(): Held | undefined {
    text.letGo();
    const h = held();
    if (h !== undefined) {
      surface().releasePointerCapture(h.pointerId);
      isPressSpent = h.isDragged;
      setHeld(undefined);
    }
    return h;
  }

  function release(point: Pt | undefined): void {
    const h = letGo();
    if (h?.isDragged && point !== undefined) {
      h.gesture.drop(dragTo(h.from, point));
    }
  }

  function click(point: Pt | undefined, event: MouseEvent): void {
    if (isPressSpent) {
      return;
    }
    const hit = surface().hitAt(point);
    const target = getItemTarget(hit);
    if (target === undefined) {
      if (hit === undefined && !event.shiftKey) {
        askFor([]);
      }
    } else if (!event.shiftKey) {
      askFor([target]);
    } else {
      askFor(
        isSelected(target)
          ? selected().filter((other) => !isSameItemTarget(other, target))
          : [...selected(), target],
      );
    }
  }

  function doubleClick(point: Pt | undefined, event: MouseEvent): void {
    if (isPressSpent || event.shiftKey) {
      return;
    }
    // The caret is placed in the text as it will be edited, which the picture
    // shown may not be of yet.
    surface().renderPending();
    const target = getItemTarget(surface().hitAt(point));
    if (target !== undefined && !isEdited(target) && text.canEdit(target)) {
      text.start(target, point);
    }
  }

  // A context menu ends what is held, since the browser's own can take the
  // release that a drag waits for. It is asked for by a primary press where
  // Control is held on a Mac.
  function contextMenu(point: Pt | undefined, event: MouseEvent): void {
    letGo();
    isPressSpent = true;
    if (text.holds(point)) {
      props.onContextMenu?.(text.target(), event);
      return;
    }
    const hit = surface().hitAt(point);
    const target = getItemTarget(hit);
    if (hit === undefined) {
      askFor([]);
    } else if (target !== undefined && !isSelected(target)) {
      askFor([target]);
    }
    props.onContextMenu?.(target, event);
  }

  function onPointer(...[kind, point, event]: SurfacePointer): void {
    switch (kind) {
      case "enter":
      case "move":
        return move(point, event);
      case "leave":
        setPointer(undefined);
        return;
      case "down":
        return press(point, event);
      case "up":
        return release(point);
      case "cancel":
        letGo();
        return;
      case "mousedown":
        if (!text.countPress(point, event)) {
          surface().focus("press");
        }
        return;
      case "click":
        return click(point, event);
      case "dblclick":
        return doubleClick(point, event);
      case "contextmenu":
        return contextMenu(point, event);
      default:
        return assertNever(kind);
    }
  }

  // Whether Escape had something to do.
  function escape(): boolean {
    if (held()?.isDragged) {
      letGo();
      return true;
    }
    if (text.target() !== undefined) {
      text.end("keyboard");
      return true;
    }
    if (selected().length > 0) {
      askFor([]);
      return true;
    }
    return false;
  }

  // Whether Enter had a text to edit.
  function enter(
    { shiftKey, ctrlKey, altKey, metaKey }: KeyboardEvent,
  ): boolean {
    const [target, ...others] = selected();
    if (
      shiftKey || ctrlKey || altKey || metaKey || target === undefined ||
      others.length > 0 || text.target() !== undefined || !text.canEdit(target)
    ) {
      return false;
    }
    text.start(target);
    return true;
  }

  function onKeyDown(event: KeyboardEvent): void {
    if (text.takesKey(event)) {
      event.stopPropagation();
    } else if (
      (event.key === "Escape" && escape()) ||
      (event.key === "Enter" && enter(event))
    ) {
      event.preventDefault();
      event.stopPropagation();
    }
  }

  function cursor(): string {
    const h = held();
    if (h?.isDragged) {
      return h.gesture.cursor;
    }
    if (isOverText()) {
      return "text";
    }
    const hit = hovered();
    return gestureOn(hit)?.cursor ??
      (getItemTarget(hit) === undefined ? "default" : "pointer");
  }

  // Whether a peer's label is at its caret in the text of a target, and so not on
  // the target. A text no edit addresses has no place for a caret.
  function isLabelledAtCaret(
    { textSelection }: HolderPeer,
    target: ItemTarget,
  ): boolean {
    const drawn = peerTexts().get(getTargetKey(target)) ?? [];
    return textSelection !== undefined && drawn.length > 0 &&
      isSameItemTarget(textSelection.target, target);
  }

  function getOutlined(): OutlinedTarget[] {
    const selections = [
      ...selected().filter((target) => !isEdited(target))
        .map((target) => ({ target, peer: undefined })),
      ...peersByLabel().flatMap((peer) =>
        peer.selected.map((target) => ({ target, peer }))
      ),
    ];
    const byTarget = Map.groupBy(
      selections,
      ({ target }) => getTargetKey(target),
    );
    return [...byTarget.values()].flatMap((ofOne) => {
      const { target } = ofOne[0];
      const index = surface().hitIndex();
      const hitBounds = index &&
        getHitTarget(index, target.item, target.part)?.hitBounds;
      const peers = ofOne.flatMap(({ peer }) => peer ?? []);
      return hitBounds === undefined ? [] : [{
        hitBounds,
        isSelected: ofOne.some(({ peer }) => peer === undefined),
        peers,
        labelled: peers.filter((peer) => !isLabelledAtCaret(peer, target)),
      }];
    });
  }

  function getBoundaries(): HitTarget[] {
    const isShown = isPointerOver() && showBoundaries() &&
      text.target() === undefined;
    const index = isShown ? surface().hitIndex() : undefined;
    return index === undefined
      ? []
      : getHitTargets(index).filter((target) =>
        target.hitBounds !== hovered()?.hitBounds
      );
  }

  function getOverlay(): EditOverlay {
    const hit = hovered();
    const target = getItemTarget(hit);
    const h = held();
    const isHoverShown = target === undefined || !isEdited(target);
    return {
      boundaries: getBoundaries(),
      hovered: hit && isHoverShown
        ? {
          target: hit,
          isSelected: target !== undefined && isSelected(target),
        }
        : undefined,
      outlined: getOutlined(),
      paintGesture: h?.isDragged
        ? (brush) => h.gesture.paint(brush, dragTo(h.from, h.to))
        : undefined,
      textMarks: text.marks(),
      peerTexts: [...peerTexts().values()].flat(),
    };
  }

  createEffect(() => {
    const overlay = getOverlay();
    surface().paintOverlay((ctx, { frameWidthDu, displayedWidthPx }) =>
      paintEditOverlay(
        {
          ctx,
          frameWidthDu,
          duPerCssPx: frameWidthDu / displayedWidthPx,
          tokens: tokens.read(),
        },
        overlay,
      )
    );
  });

  return {
    drawnTexts: text.drawnTexts,
    onPointer,
    cursor,
    onKeyDown,
    EditorElement: text.EditorElement,
    TokenElements: tokens.Elements,
  };
}

const PRIMARY_BUTTON = 0;

type Held = {
  hit: Hit;
  gesture: HeldGesture;
  pointerId: number;
  from: Pt;
  to: Pt;
  isDragged: boolean;
};

// What a hit selects: its item with its part, and nothing of what it hits
// inside it.
function getItemTarget(hit: Hit | undefined): ItemTarget | undefined {
  return hit?.kind === "item" ? { item: hit.item, part: hit.part } : undefined;
}
