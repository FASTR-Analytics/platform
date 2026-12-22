// The shared texts of a slide: each of its texts as the slide's Yjs doc has it,
// the target of the slide's page that shows it, what an edit of it on the
// canvas is bound to, and where a place in it is once it is another text.

import { history, historyKeymap } from "@codemirror/commands";
import { keymap } from "@codemirror/view";
import { findNodeMap, findRootTextField, slideDocRoot } from "lib";
import type { HolderTextBinding, ItemTarget } from "panther";
import {
  contentItemTarget,
  getContentItemId,
  getPageTextId,
  pageTextTarget,
} from "panther";
import { yCaretHygiene } from "report-forge";
import { yCollab, yUndoManagerKeymap } from "y-codemirror.next";
import * as Y from "yjs";
import type { SlideSession } from "~/state/instance/collab";
import { SLIDE_TEXT_FIELDS, slideTextField } from "./slide_fields";

export function findSharedText(
  doc: Y.Doc,
  target: ItemTarget,
): Y.Text | undefined {
  const textId = getPageTextId(target);
  if (textId !== undefined) {
    const f = slideTextField(textId);
    return f && findRootTextField(doc, f.field);
  }
  const blockId = getContentItemId(target);
  const markdown = blockId && findNodeMap(doc, blockId)?.get("markdown");
  return markdown instanceof Y.Text ? markdown : undefined;
}

// The other way round. Undefined for a type that no text of the slide is, as
// one deleted from the doc and a figure's caption are.
export function findSharedTextTarget(
  doc: Y.Doc,
  type: Y.AbstractType<unknown>,
): ItemTarget | undefined {
  const root = slideDocRoot(doc);
  const holder = type.parent;
  if (holder === root) {
    const f = SLIDE_TEXT_FIELDS.find(({ slideType, field }) =>
      slideType === root.get("type") && root.get(field) === type
    );
    return f && pageTextTarget(f.primitiveId);
  }
  if (!(holder instanceof Y.Map) || holder.get("markdown") !== type) {
    return undefined;
  }
  const blockId: unknown = holder.get("id");
  return typeof blockId === "string" ? contentItemTarget(blockId) : undefined;
}

export function bindSharedText(
  text: Y.Text,
  { awareness, undoManager }: SlideSession,
): HolderTextBinding {
  return {
    text: text.toString(),
    extensions: [
      keymap.of(yUndoManagerKeymap),
      yCollab(text, awareness, { undoManager }),
      yCaretHygiene(text, awareness),
    ],
  };
}

export function bindUnsharedText(text: string): HolderTextBinding {
  return { text, extensions: [history(), keymap.of(historyKeymap)] };
}

// Where an offset of a text is in the text that takes its place: by what is the
// same before it, or else after it. The offset itself where neither is.
export function carryOffset(
  offset: number,
  before: string,
  after: string,
): number {
  if (after.startsWith(before.slice(0, offset))) {
    return offset;
  }
  const rest = before.slice(offset);
  return after.endsWith(rest) ? after.length - rest.length : offset;
}

// Whether the doc is in a transaction, or tells its observers of one.
export function trackTransactions(doc: Y.Doc): () => boolean {
  let isInTransaction = false;
  doc.on("beforeAllTransactions", () => {
    isInTransaction = true;
  });
  doc.on("afterAllTransactions", () => {
    isInTransaction = false;
  });
  return () => isInTransaction;
}
