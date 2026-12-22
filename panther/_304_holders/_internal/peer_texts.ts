// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { type Accessor, createMemo } from "solid-js";
import { caretAt, selectionRects } from "../deps.ts";
import type {
  CaretBox,
  ItemTarget,
  RectCoordsDims,
  TextGeometry,
} from "../deps.ts";
import type { HolderPeer } from "../editing_types.ts";
import { getTargetKey } from "./target_key.ts";

// A peer's text selection where the picture has it.
export type PeerText = {
  peer: HolderPeer;
  selectionRects: RectCoordsDims[];
  caret: CaretBox;
};

export type PeerTextsConfig = {
  peers: () => HolderPeer[];
  // The picture shown, told apart by identity.
  picture: () => unknown;
  // Where the picture shown has a target's text. Undefined where it draws none,
  // and while the text is still to be drawn as it now is.
  geometryOf: (target: ItemTarget) => TextGeometry | undefined;
};

// Those the picture draws, by the key of the target each is in.
export type PeerTexts = ReadonlyMap<string, PeerText[]>;

export function createPeerTexts(
  { peers, picture, geometryOf }: PeerTextsConfig,
): Accessor<PeerTexts> {
  // Those of a text whose picture is still to come are the ones of the text
  // before it, for as long as the picture they stand on is shown.
  const placed = createMemo<PlacedPeerTexts>((before) => {
    const on = picture();
    const byTarget = Map.groupBy(
      peers().flatMap(readTextSelection),
      ({ target }) => getTargetKey(target),
    );
    const texts = Array.from(byTarget, ([key, selections]) => {
      const geometry = geometryOf(selections[0].target);
      const held = on === before.on ? before.texts.get(key) : undefined;
      return [
        key,
        geometry === undefined
          ? held ?? []
          : selections.flatMap((selection) => place(selection, geometry)),
      ] as const;
    });
    return { on, texts: new Map(texts) };
  }, { on: undefined, texts: new Map() });
  return () => placed().texts;
}

type PlacedPeerTexts = { on: unknown; texts: PeerTexts };

type PeerTextSelection =
  & { peer: HolderPeer }
  & NonNullable<HolderPeer["textSelection"]>;

function readTextSelection(peer: HolderPeer): PeerTextSelection[] {
  return peer.textSelection ? [{ peer, ...peer.textSelection }] : [];
}

// None in a text whose source no edit addresses, which has no line.
function place(
  { peer, anchor, head }: PeerTextSelection,
  geometry: TextGeometry,
): PeerText[] {
  const clamp = (offset: number) =>
    Math.min(Math.max(0, offset), geometry.source.length);
  const caret = caretAt(geometry, clamp(head));
  return caret === undefined ? [] : [{
    peer,
    selectionRects: selectionRects(geometry, clamp(anchor), clamp(head)),
    caret,
  }];
}
