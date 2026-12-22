// The other people on a slide, as its page holder draws them.

import type { PresenceEntry } from "lib";
import { canonicalJson, t3 } from "lib";
import type { HolderPeer, ItemTarget } from "panther";
import { contentItemTarget, isPageTextId, pageTextTarget } from "panther";
import { createEffect, createMemo, createSignal, onCleanup } from "solid-js";
import * as Y from "yjs";
import { otherPeers, type SlideSession } from "~/state/instance/collab";
import { findSharedTextTarget } from "./shared_text";

export function createSlidePeers(
  slideId: () => string,
  session: () => SlideSession | null,
): () => HolderPeer[] {
  // Where a peer's caret is follows the awareness and the doc, and neither is a
  // signal.
  const [moves, setMoves] = createSignal(0);
  createEffect(() => {
    const s = session();
    if (s === null) {
      return;
    }
    const { awareness, doc } = s;
    const hear = () => setMoves((n) => n + 1);
    awareness.on("change", hear);
    doc.on("afterAllTransactions", hear);
    onCleanup(() => {
      awareness.off("change", hear);
      doc.off("afterAllTransactions", hear);
    });
  });
  // Compared by value, since a peer's mouse is in the awareness too, and moves
  // nothing the holder draws.
  return createMemo(
    () => {
      moves();
      const s = session();
      return otherPeers()
        .filter((peer) => peer.slideId === slideId())
        .map((peer) => describePeer(peer, s));
    },
    [],
    { equals: (a, b) => canonicalJson(a) === canonicalJson(b) },
  );
}

// The `cursor` y-codemirror.next publishes: relative positions, in whichever
// shared text of the doc its editor is bound to.
type TextCursor = { anchor?: unknown; head?: unknown };

function describePeer(
  peer: PresenceEntry,
  session: SlideSession | null,
): HolderPeer {
  const isEditingFigure = peer.editingFigureId !== undefined &&
    peer.editingFigureId === peer.selectedBlockId;
  return {
    label: isEditingFigure
      ? `${peer.name} ${
        t3({
          en: "✎ visualization",
          fr: "✎ visualisation",
          pt: "✎ visualização",
        })
      }`
      : peer.name,
    color: peer.color,
    selected: getSelected(peer),
    textSelection: session === null
      ? undefined
      : findTextSelection(peer.email, session),
  };
}

function getSelected(
  { selectedBlockId, selectedTextTarget }: PresenceEntry,
): ItemTarget[] {
  if (selectedBlockId !== undefined) {
    return [contentItemTarget(selectedBlockId)];
  }
  return isPageTextId(selectedTextTarget)
    ? [pageTextTarget(selectedTextTarget)]
    : [];
}

// A person with two tabs has an awareness state for each, and a caret in the
// one that has the focus.
function findTextSelection(
  email: string,
  { awareness, doc }: SlideSession,
): HolderPeer["textSelection"] {
  for (const { user, cursor } of awareness.getStates().values()) {
    const place = user?.email === email ? findPlace(doc, cursor) : undefined;
    if (place !== undefined) {
      return place;
    }
  }
  return undefined;
}

function findPlace(
  doc: Y.Doc,
  cursor: TextCursor | null | undefined,
): HolderPeer["textSelection"] {
  const anchor = toAbsolutePosition(doc, cursor?.anchor);
  const head = toAbsolutePosition(doc, cursor?.head);
  if (!anchor || !head || anchor.type !== head.type) {
    return undefined;
  }
  const target = findSharedTextTarget(doc, head.type);
  return target && { target, anchor: anchor.index, head: head.index };
}

// None yet for a place in text that has still to reach this doc.
function toAbsolutePosition(
  doc: Y.Doc,
  position: unknown,
): Y.AbsolutePosition | null {
  return position
    ? Y.createAbsolutePositionFromRelativePosition(
      Y.createRelativePositionFromJSON(position),
      doc,
    )
    : null;
}
