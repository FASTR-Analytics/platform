// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type {
  AIToolDisplayProps,
  AIToolEarlierCall,
  ContentBlock,
  MessageParam,
  ToolUIMetadata,
} from "../deps.ts";
import type { DisplayItem } from "./types.ts";

export type ProvisionalCardLookup = (
  toolName: string,
) => { label: string | undefined } | null;

type ToolUseBlock = Extract<ContentBlock, { type: "tool_use" }>;

export type InProgressCardLookup = (block: ToolUseBlock) => DisplayItem | null;

// The items of a reply's whole blocks, in the order the model wrote them, as
// parts: each call is a part of its own, holding the in-progress card the
// lookup gives its block or none, and each run of the reply's other items is
// a part. A call's items stay in its part, so they stand at the call's place:
// after the items of every block before its block, before the items of every
// block after it.
export type ReplyPart = { toolUseId: string | null; items: DisplayItem[] };

// A reply's parts as they stand among the completed items: together, right
// after `anchor`, the item before them when the first of them joined, or
// first where there was none.
export type ReplyItems = { anchor: DisplayItem | null; parts: ReplyPart[] };

export function getReplyParts(
  content: ContentBlock[],
  inProgressCard: InProgressCardLookup,
): ReplyPart[] {
  const parts: ReplyPart[] = [];
  let run: ContentBlock[] = [];
  const flushRun = () => {
    const items = getDisplayItemsFromBlocks(run, "assistant", () => null);
    if (items.length > 0) parts.push({ toolUseId: null, items });
    run = [];
  };
  for (const block of content) {
    if (block.type !== "tool_use") {
      run.push(block);
      continue;
    }
    flushRun();
    const card = inProgressCard(block);
    parts.push({ toolUseId: block.id, items: card ? [card] : [] });
  }
  flushRun();
  return parts;
}

// The completed items with `parts`, the parts of a reply's blocks after those
// that have joined, placed after its joined parts, and the reply with them
// joined. A reply's first parts to join follow the list's last item, its
// anchor. Its parts join in content order, a run at a time: while it streams,
// those up to each call that runs before its end, and at its end, the rest.
export function joinReplyParts(
  all: readonly DisplayItem[],
  reply: ReplyItems | null,
  parts: ReplyPart[],
): { items: DisplayItem[]; reply: ReplyItems } {
  const joined = reply ?? { anchor: all.at(-1) ?? null, parts: [] };
  return {
    items: insertAfter(
      all,
      itemBefore(joined, joined.parts.length),
      parts.flatMap((part) => part.items),
    ),
    reply: { anchor: joined.anchor, parts: [...joined.parts, ...parts] },
  };
}

// The completed items with a call's items replaced by `next` at its place,
// and the reply's parts with the call's part holding them. The place is read
// from the parts before the call's own, never from the list's end, so an item
// added below the reply while its calls run stays below it.
export function placeCallItems(
  all: readonly DisplayItem[],
  reply: ReplyItems,
  toolUseId: string,
  next: DisplayItem[],
): { items: DisplayItem[]; reply: ReplyItems } {
  const index = reply.parts.findIndex((part) => part.toolUseId === toolUseId);
  const current = reply.parts[index].items;
  return {
    items: insertAfter(
      all.filter((item) => !current.includes(item)),
      itemBefore(reply, index),
      next,
    ),
    reply: {
      anchor: reply.anchor,
      parts: reply.parts.map((part, i) =>
        i === index ? { toolUseId, items: next } : part
      ),
    },
  };
}

// The item the reply's part at `index` stands after: the last item of the
// parts before it, or the reply's anchor.
function itemBefore(reply: ReplyItems, index: number): DisplayItem | null {
  return reply.parts.slice(0, index).flatMap((part) => part.items).at(-1) ??
    reply.anchor;
}

function insertAfter(
  all: readonly DisplayItem[],
  before: DisplayItem | null,
  items: DisplayItem[],
): DisplayItem[] {
  const at = before === null ? 0 : all.indexOf(before) + 1;
  return [...all.slice(0, at), ...items, ...all.slice(at)];
}

export function getDisplayItemsFromMessage(
  message: MessageParam,
): DisplayItem[] {
  if (typeof message.content === "string") {
    const text = message.content.trim();
    if (!text) {
      return [];
    }
    return [{
      type: message.role === "user" ? "user_text" : "assistant_text",
      text,
    }];
  }
  return getDisplayItemsFromBlocks(message.content, message.role, () => null);
}

// A tool block's input is never read: while its block streams it is a lazy
// parse of partial JSON, and a card's input is the complete one.
export function getStreamingDisplayItems(
  content: ContentBlock[],
  provisionalCard: ProvisionalCardLookup,
): DisplayItem[] {
  const answered = serverToolResultIds(content);
  return getDisplayItemsFromBlocks(content, "assistant", (block) => {
    const started = startedToolBlock(block);
    if (!started || answered.has(started.id)) {
      return null;
    }
    const card = provisionalCard(started.name);
    if (!card) {
      return null;
    }
    return {
      type: "tool_in_progress",
      toolUseId: started.id,
      toolName: started.name,
      toolInput: undefined,
      label: card.label,
    };
  });
}

function getDisplayItemsFromBlocks(
  content: ContentBlock[],
  role: MessageParam["role"],
  toolItem: (block: ContentBlock) => DisplayItem | null,
): DisplayItem[] {
  const displayItems: DisplayItem[] = [];

  // Accumulator for consecutive text blocks
  // (API returns multiple text blocks for citations - each cited claim is separate)
  let accumulatedText: string[] = [];

  const flushText = () => {
    if (accumulatedText.length > 0) {
      // Join without separator - blocks are sentence fragments with their own spacing
      const merged = accumulatedText.join("").trim();
      if (merged) {
        displayItems.push({
          type: role === "user" ? "user_text" : "assistant_text",
          text: merged,
        });
      }
      accumulatedText = [];
    }
  };

  for (const block of content) {
    if (block.type === "text") {
      // Don't trim here - preserve leading/trailing spaces so consecutive
      // citation fragments join cleanly.
      if (block.text) accumulatedText.push(block.text);
      continue;
    }

    // Any non-text block ends the current run of text, so text on either
    // side of a tool call, a server tool (web search / fetch, which appear
    // as server_tool_use + *_tool_result blocks), or a thinking block renders
    // as a separate paragraph instead of being concatenated into the
    // neighbouring text. Only consecutive text blocks (citations) merge.
    flushText();

    // Thinking summaries (thinking: {type: "adaptive", display:
    // "summarized"}) render as their own collapsed item. With display
    // "omitted" the thinking text is empty and nothing is shown.
    if (block.type === "thinking") {
      if (block.thinking.trim()) {
        displayItems.push({
          type: "thinking_summary",
          text: block.thinking.trim(),
        });
      }
      continue;
    }

    const item = toolItem(block);
    if (item) displayItems.push(item);
  }

  flushText();

  return displayItems;
}

// Server tool blocks come from the wire, outside the ContentBlock union, so
// they are read structurally.
function startedToolBlock(
  block: ContentBlock,
): { id: string; name: string } | null {
  if (block.type === "tool_use") {
    return { id: block.id, name: block.name };
  }
  const b = block as { type: string; id?: unknown; name?: unknown };
  if (
    b.type === "server_tool_use" && typeof b.id === "string" &&
    typeof b.name === "string"
  ) {
    return { id: b.id, name: b.name };
  }
  return null;
}

function serverToolResultIds(content: ContentBlock[]): Set<string> {
  const ids = new Set<string>();
  for (const block of content) {
    const b = block as { type: string; tool_use_id?: unknown };
    if (b.type.endsWith("_tool_result") && typeof b.tool_use_id === "string") {
      ids.add(b.tool_use_id);
    }
  }
  return ids;
}

////////////////////////////////////////////////////////////////////////////////
// WHAT A TOOL'S CARD IS DRAWN FROM
////////////////////////////////////////////////////////////////////////////////

// A call's input as the model sent it, parsed through the tool's input
// schema, or null when the schema refuses it. A tool built by hand declares
// no schema, and its input passes as stored.
export function parseStoredToolInput<TInput>(
  metadata: ToolUIMetadata<TInput>,
  input: unknown,
): { input: unknown } | null {
  if (!metadata.inputSchema) return { input };
  const parsed = metadata.inputSchema.safeParse(input);
  return parsed.success ? { input: parsed.data } : null;
}

// The props a tool's card is drawn with, or null when it is not drawn. A
// record outlives the deploy that saved it, so the stored input and
// structured output are parsed through the tool's current schemas: a
// structured output the outputSchema refuses is left out, and a stored input
// the input schema refuses draws no card, since a card has no form without
// its input.
export function getToolDisplayProps<TInput>(
  item: Extract<DisplayItem, { type: "tool_display" }>,
  metadata: ToolUIMetadata<TInput>,
): AIToolDisplayProps<unknown, unknown> | null {
  const stored = parseStoredToolInput(metadata, item.input);
  if (!stored) {
    console.error(
      `The card of a "${item.toolName}" call is not drawn: its stored input no longer parses through the tool's input schema.`,
    );
    return null;
  }
  const props = { input: stored.input, view: item.view };
  if (item.structured === undefined || !metadata.outputSchema) {
    return props;
  }
  const parsed = metadata.outputSchema.safeParse(item.structured);
  if (parsed.success) {
    return { ...props, structured: parsed.data };
  }
  console.error(
    `The card of a "${item.toolName}" call is drawn without its structured output: it no longer parses through the tool's outputSchema.`,
  );
  return props;
}

// The earlier calls a handler reads: each card that kept a structured output,
// oldest first, with its input as the model sent it and its structured output
// as stored, which the reader parses, since a record outlives the deploy that
// saved it.
export function getEarlierCalls(
  items: readonly DisplayItem[],
): AIToolEarlierCall[] {
  return items.flatMap((item) =>
    item.type === "tool_display" && item.structured !== undefined
      ? [{
        toolName: item.toolName,
        input: item.input,
        structured: item.structured,
      }]
      : []
  );
}
