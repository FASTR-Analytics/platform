// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  applyDividerDragUpdate,
  assertNever,
  findById,
  MarkdownRenderer,
  swapNodeData,
  updateNodeData,
} from "./deps.ts";
import type {
  DividerDragUpdate,
  ItemTarget,
  LayoutItemSwapUpdate,
  LayoutNodeId,
  PageTextId,
} from "./deps.ts";
import { getContentItemId, getPageTextId } from "./page_targets.ts";
import type { FreeformPageInputs, PageInputs } from "./types.ts";

// One edit of a page as the operation itself, by ids, so a consumer whose model
// is not PageInputs applies it to its own.
export type PageEdit =
  | { kind: "text"; target: ItemTarget; text: string }
  | { kind: "divider"; update: DividerDragUpdate }
  | { kind: "swap"; update: LayoutItemSwapUpdate };

export type TargetText = { text: string; isMarkdown: boolean };

// Throws, naming the target, on an edit of what the inputs do not hold.
export function applyPageEdit(inputs: PageInputs, edit: PageEdit): PageInputs {
  switch (edit.kind) {
    case "text": {
      const held = findHeldText(inputs, edit.target);
      if (held === undefined) {
        throw new Error(
          `The page's inputs hold no text for ${JSON.stringify(edit.target)}`,
        );
      }
      return held.replaceWith(edit.text);
    }
    case "divider": {
      const { colsNodeId, leftNodeId, rightNodeId } = edit.update;
      const page = freeformHolding(inputs, [
        colsNodeId,
        leftNodeId,
        rightNodeId,
      ]);
      return {
        ...page,
        content: applyDividerDragUpdate(page.content, edit.update),
      };
    }
    case "swap": {
      const { sourceNodeId, targetNodeId } = edit.update;
      const page = freeformHolding(inputs, [sourceNodeId, targetNodeId]);
      return {
        ...page,
        content: swapNodeData(page.content, sourceNodeId, targetNodeId),
      };
    }
    default:
      return assertNever(edit);
  }
}

// "" where the page's type has the page text and the inputs give none.
export function getTargetText(
  inputs: PageInputs,
  target: ItemTarget,
): TargetText | undefined {
  const held = findHeldText(inputs, target);
  return held && { text: held.text, isMarkdown: held.isMarkdown };
}

type HeldText = TargetText & { replaceWith: (text: string) => PageInputs };

type TextFields<Field extends string> = Partial<Record<PageTextId, Field>>;

const FREEFORM_TEXT_FIELDS: TextFields<
  "header" | "subHeader" | "date" | "footer"
> = {
  headerText: "header",
  subHeaderText: "subHeader",
  dateText: "date",
  footerText: "footer",
};

const COVER_TEXT_FIELDS: TextFields<"title" | "subtitle" | "author" | "date"> =
  {
    coverTitle: "title",
    coverSubtitle: "subtitle",
    coverAuthor: "author",
    coverDate: "date",
  };

const SECTION_TEXT_FIELDS: TextFields<"sectionTitle" | "sectionSubtitle"> = {
  sectionTitle: "sectionTitle",
  sectionSubtitle: "sectionSubtitle",
};

function findHeldText(
  inputs: PageInputs,
  target: ItemTarget,
): HeldText | undefined {
  const textId = getPageTextId(target);
  if (textId !== undefined) {
    return findPageText(inputs, textId);
  }
  const nodeId = getContentItemId(target);
  return nodeId === undefined || inputs.type !== "freeform"
    ? undefined
    : findMarkdown(inputs, nodeId);
}

function findPageText(
  inputs: PageInputs,
  id: PageTextId,
): HeldText | undefined {
  switch (inputs.type) {
    case "freeform":
      return heldInField(inputs, FREEFORM_TEXT_FIELDS[id]);
    case "cover":
      return heldInField(inputs, COVER_TEXT_FIELDS[id]);
    case "section":
      return heldInField(inputs, SECTION_TEXT_FIELDS[id]);
    default:
      return assertNever(inputs);
  }
}

function heldInField<Field extends string>(
  inputs: PageInputs & Partial<Record<Field, string>>,
  field: Field | undefined,
): HeldText | undefined {
  return field && {
    text: inputs[field] ?? "",
    isMarkdown: false,
    replaceWith: (text) => ({ ...inputs, [field]: text }),
  };
}

function findMarkdown(
  inputs: FreeformPageInputs,
  nodeId: LayoutNodeId,
): HeldText | undefined {
  const node = findById(inputs.content, nodeId)?.node;
  if (node?.type !== "item" || !MarkdownRenderer.isType(node.data)) {
    return undefined;
  }
  const { data } = node;
  return {
    text: data.markdown,
    isMarkdown: true,
    replaceWith: (markdown) => ({
      ...inputs,
      content: updateNodeData(
        inputs.content,
        nodeId,
        () => ({ ...data, markdown }),
      ),
    }),
  };
}

function freeformHolding(
  inputs: PageInputs,
  nodeIds: LayoutNodeId[],
): FreeformPageInputs {
  if (inputs.type !== "freeform") {
    throw new Error(
      `A ${inputs.type} page holds no layout nodes: ${nodeIds.join(", ")}`,
    );
  }
  const { content } = inputs;
  const missing = nodeIds.filter((id) => findById(content, id) === undefined);
  if (missing.length > 0) {
    throw new Error(`The page holds no layout node ${missing.join(", ")}`);
  }
  return inputs;
}
