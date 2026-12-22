// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { IMAGE_LIMITS, TOOL_DISPLAY_LIMITS } from "./anthropic_consts.ts";
import type {
  ContentBlock,
  EphemeralSection,
  ImageContentBlock,
  MessageParam,
  ToolResultContent,
  UserMessageParam,
} from "./types.ts";
import type { SystemParam } from "./request_shaping.ts";

////////////////////////////////////////////////////////////////////////////////
// EPHEMERAL SECTIONS — WRITE-ONLY WIRE RENDERING
////////////////////////////////////////////////////////////////////////////////
//
// Ephemeral context (e.g. "what the user is currently looking at") is typed
// DATA on the stored turn: user entries may carry ephemeralSections, attached
// at turn creation. The wire format is derived here at request time and never
// parsed back — nothing strips markers out of display or storage, so the
// marker syntax is a write-only wire convention, not a correctness surface.
//
// Render rule (ONE wire format for every model): EVERY carrier renders, its
// sections spliced in front of its first text block (after the tool results
// on a tool-result message), so each request's messages are a prefix of the
// next request's. That is what the message cache and a preserved thinking
// block's prefix check need: a block of text put into an earlier message and
// later removed is an edit to the prefix. What each message carries is
// therefore decided at turn creation (selectTurnSections) and at the turn's
// end (releaseUnansweredCarriers), never at render time.

const EPHEMERAL_CONTEXT_OPEN = "<<<[";
const EPHEMERAL_CONTEXT_CLOSE = "]>>>";

// Model-facing hygiene, not a security boundary: nothing parses the markers
// back out, so a literal marker inside section text can only confuse the
// model, never corrupt state. Collapse runs to a FIXPOINT: a single pass can
// reconstitute a marker at the junction of untouched prefix and replacement
// ("<<<<[[" → "<" + "<<[" + "[" = a live open marker).
function collapseLiteralMarkers(text: string): string {
  let out = text;
  while (
    out.includes(EPHEMERAL_CONTEXT_OPEN) ||
    out.includes(EPHEMERAL_CONTEXT_CLOSE)
  ) {
    out = out.replaceAll(EPHEMERAL_CONTEXT_OPEN, "<<[").replaceAll(
      EPHEMERAL_CONTEXT_CLOSE,
      "]>>",
    );
  }
  return out;
}

function isCarrier(msg: MessageParam): boolean {
  return msg.role === "user" && msg.ephemeralSections !== undefined &&
    msg.ephemeralSections.length > 0;
}

// The sections as one wire block, spliced in front of the message's first
// text block — the same position the pre-0B wrap produced; on a tool-result
// message that is after the results, which the API requires first. A
// message with no text block gets one at the end.
function spliceSections(
  msg: UserMessageParam,
  ephemeralSections: EphemeralSection[],
): UserMessageParam {
  const block = `${EPHEMERAL_CONTEXT_OPEN}${
    ephemeralSections.map((s) => collapseLiteralMarkers(s.text)).join("\n\n")
  }${EPHEMERAL_CONTEXT_CLOSE}\n\n`;

  if (typeof msg.content === "string") {
    return { ...msg, content: block + msg.content };
  }
  let spliced = false;
  const content = msg.content.map((b) => {
    if (!spliced && b.type === "text") {
      spliced = true;
      return { ...b, text: block + b.text };
    }
    return b;
  });
  if (!spliced) {
    content.push({ type: "text", text: block.trimEnd() });
  }
  return { ...msg, content };
}

export function renderOutgoingMessages(
  messages: MessageParam[],
): MessageParam[] {
  return messages.map((msg) => {
    // Entries without the storage-only field pass through by reference
    // (byte- and identity-parity for no-adoption histories).
    if (msg.role !== "user" || !msg.ephemeralSections) return msg;
    const { ephemeralSections, ...rest } = msg;
    return ephemeralSections.length > 0
      ? spliceSections(rest, ephemeralSections)
      : rest;
  });
}

// Which sections a message carries. An ALWAYS kind states what is true of
// this message (where the user is, the view's live state, what they did
// since the last one) and rides every message. A ONCE kind holds until its
// text changes (a view's instructions, a consumer block): rendered
// permanently, a stored copy stays in the history for good, so it rides
// only when no stored message already carries its text.
// A released carrier has no sections, so what it carried never counts.
// "view-prompt" is the stored legacy tag for view-instructions.
const ONCE_KINDS: ReadonlySet<string> = new Set([
  "view-instructions",
  "view-prompt",
  "consumer",
]);

export function selectTurnSections(
  candidates: EphemeralSection[],
  history: MessageParam[],
): EphemeralSection[] {
  const carried = new Set<string>();
  for (const msg of history) {
    if (msg.role !== "user") continue;
    for (const section of msg.ephemeralSections ?? []) {
      if (ONCE_KINDS.has(section.kind)) carried.add(section.text);
    }
  }
  return candidates.filter((section) =>
    !ONCE_KINDS.has(section.kind) || !carried.has(section.text)
  );
}

// At a turn's end, a carrier the model never answered (the turn failed or
// was stopped after it) loses its sections: rendered permanently, they
// would ride every later request as context the model was never told, and
// the retry attaches fresh ones. fromIndex is the turn's first message;
// answeredThrough is the index of the turn's last model reply, fromIndex - 1
// when none. The released indexes come latest first, the order the engine
// restores their interaction drains in, so the cursor ends at the earliest
// drain's start. Input by reference when nothing is released.
export function releaseUnansweredCarriers(
  messages: MessageParam[],
  fromIndex: number,
  answeredThrough: number,
): { messages: MessageParam[]; released: number[] } {
  const released: number[] = [];
  const first = Math.max(fromIndex, answeredThrough + 1, 0);
  for (let i = messages.length - 1; i >= first; i--) {
    if (isCarrier(messages[i])) released.push(i);
  }
  if (released.length === 0) return { messages, released };
  const releasedSet = new Set(released);
  return {
    messages: messages.map((msg, i) => {
      if (!releasedSet.has(i) || msg.role !== "user") return msg;
      const { ephemeralSections: _dropped, ...rest } = msg;
      return rest;
    }),
    released,
  };
}

// The API refuses an assistant message with no content, so a reply with none
// (a refusal before any output, an end_turn after a tool result) is stored as
// this text, which is never displayed.
export const EMPTY_REPLY_PLACEHOLDER = "[No response]";

// The reply the engine stores when a turn is stopped on a user message, so
// that the list never ends unanswered. It is the one assistant message no
// request produced: the request before it may never have been read.
export const STOPPED_REPLY_PLACEHOLDER = "[Stopped]";

// Input by reference when no assistant message is empty.
export function fillEmptyReplies(messages: MessageParam[]): MessageParam[] {
  const isEmpty = (m: MessageParam) =>
    m.role === "assistant" && Array.isArray(m.content) &&
    m.content.length === 0;
  if (!messages.some(isEmpty)) {
    return messages;
  }
  return messages.map((m) =>
    isEmpty(m) ? { role: "assistant", content: EMPTY_REPLY_PLACEHOLDER } : m
  );
}

// The text an assistant message keeps when the strip empties it: the API
// rejects an assistant message with no content.
export const STRIPPED_THINKING_PLACEHOLDER = "[Thinking omitted]";

// A preserved thinking block is bound to the system text and tools it was
// minted under, and an enforced account refuses a request that replays it
// under others. The one recovery without the binding beta is to remove
// every thinking and redacted_thinking block once and keep them out, which
// the check accepts (any contiguous run may go, all of them included).
// Input by reference when nothing is stripped.
export function stripThinkingBlocks(messages: MessageParam[]): MessageParam[] {
  const out = messages.map(withoutThinking);
  return out.some((msg, i) => msg !== messages[i]) ? out : messages;
}

function withoutThinking(msg: MessageParam): MessageParam {
  if (msg.role !== "assistant" || typeof msg.content === "string") {
    return msg;
  }
  const kept = msg.content.filter((block) =>
    block.type !== "thinking" && block.type !== "redacted_thinking"
  );
  if (kept.length === msg.content.length) return msg;
  return {
    ...msg,
    content: kept.length > 0
      ? kept
      : [{ type: "text" as const, text: STRIPPED_THINKING_PLACEHOLDER }],
  };
}

// FNV-1a, 32 bits, over the UTF-8 bytes; eight lower-case hex digits.
export function fnv1a32(text: string): string {
  let hash = 0x811c9dc5;
  for (const byte of new TextEncoder().encode(text)) {
    hash ^= byte;
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
}

export type ToolDefinitionLike = { name: string; cache_control?: unknown };

// The request prefix a thinking block is bound to: the system text blocks
// (text only: cache_control counts for neither the check nor the cache) and
// the tools sorted by name, since the check ignores tool order. The model is
// left out: a model switch is not a prefix edit; the API drops blocks the
// new model cannot read by itself.
export function hashRequestPrefix(
  system: SystemParam,
  tools: readonly ToolDefinitionLike[],
): string {
  const texts = typeof system === "string"
    ? [system]
    : system.map((block) => block.text);
  const sortedTools = tools
    .map(({ cache_control: _ignored, ...tool }) => tool)
    .sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
  return fnv1a32(JSON.stringify([texts, sortedTools]));
}

// At turn start. Unchanged prefix: the messages stand. Changed (a
// conversation with messages and no stored hash counts as changed: its
// blocks were minted under a prefix nothing recorded): the thinking blocks
// are stripped and the new hash stored.
export function reconcileRequestPrefix(
  messages: MessageParam[],
  storedHash: string | undefined,
  currentHash: string,
): { messages: MessageParam[]; hash: string } {
  if (messages.length === 0 || storedHash === currentHash) {
    return { messages, hash: currentHash };
  }
  return { messages: stripThinkingBlocks(messages), hash: currentHash };
}

// Storage normalization for a record saved before the release existed (no
// prefixHash): a FAILED last turn's carrier (user entry with sections and no
// assistant after it — the error path appended nothing) still holds its
// sections there, and rendered permanently it would ride every later
// request beside the retry's fresh digest, a double delivery. The engine
// runs this at hydration (persistence.ts); a record with a hash was saved
// after a release and holds no such carrier. Completed turns' carriers keep
// their sections. Reference-identical when nothing demotes.
export function demoteStaleCarriers(messages: MessageParam[]): MessageParam[] {
  let changed = false;
  let assistantSeen = false;
  const out: MessageParam[] = new Array(messages.length);
  for (let i = messages.length - 1; i >= 0; i--) {
    const msg = messages[i];
    if (msg.role === "assistant") {
      assistantSeen = true;
    }
    if (
      !assistantSeen && msg.role === "user" && msg.ephemeralSections &&
      msg.ephemeralSections.length > 0
    ) {
      const { ephemeralSections: _dropped, ...rest } = msg;
      out[i] = rest;
      changed = true;
    } else {
      out[i] = msg;
    }
  }
  return changed ? out : messages;
}

// The pre-formatVersion-2 marker regex survives ONLY for the v1 persistence
// migration (records whose user text carries spliced markers).
const LEGACY_EPHEMERAL_MARKER_REGEX = /<<<\[[\s\S]*?\]>>>\n?\n?/g;

export function legacyStripEphemeralMarkers(text: string): string {
  return text.replace(LEGACY_EPHEMERAL_MARKER_REGEX, "");
}

////////////////////////////////////////////////////////////////////////////////
// TOOL-USE RESOLUTION
////////////////////////////////////////////////////////////////////////////////
//
// The API rejects any request whose history contains an assistant tool_use
// block without a matching tool_result in the next user message — a persisted
// conversation stranded in that state is bricked (every subsequent send
// 400s). Whenever the tool loop stops early (continuation cap, user abort),
// every pending tool_use id must be resolved with a synthetic error result.

export type ToolResultBlock = Extract<ContentBlock, { type: "tool_result" }>;

export function buildCancelledToolResults(
  blocks: ContentBlock[],
  reason: string,
): ToolResultBlock[] {
  return blocks
    .filter(
      (block): block is Extract<ContentBlock, { type: "tool_use" }> =>
        block.type === "tool_use",
    )
    .map((block) => ({
      type: "tool_result" as const,
      tool_use_id: block.id,
      content: reason,
      is_error: true,
    }));
}

// tool_result blocks must precede any other content in a user message —
// queued user texts are appended after the results.
export function buildToolResultUserMessage(
  results: ToolResultBlock[],
  queuedTexts: string[],
): UserMessageParam {
  const content: ContentBlock[] = queuedTexts.length > 0
    ? [
      ...results,
      ...queuedTexts.map((text) => ({ type: "text" as const, text })),
    ]
    : results;
  return { role: "user", content };
}

// A server-side tool's blocks (web search, web fetch, and the code execution
// the dynamic web tools run) come from the wire, outside our ContentBlock
// union, so they are read structurally. A call made by a code execution's
// code names that execution in caller.tool_id.
type ServerToolBlock = {
  type: string;
  id?: string;
  tool_use_id?: string;
  caller?: { tool_id?: string };
};

// The API answers a server_tool_use with a *_tool_result of its id, in the
// same reply or at the start of the next one: a reply that pauses, or that
// calls the app's tools too, leaves it unanswered. Until the result has come
// the API takes nothing from the user but tool results, so a typed message
// waits while this holds.
export function hasUnansweredServerToolUse(messages: MessageParam[]): boolean {
  const answered = serverToolResultIds(messages);
  return messages.some((msg) =>
    typeof msg.content !== "string" &&
    (msg.content as ServerToolBlock[]).some((block) =>
      block.type === "server_tool_use" && !answered.has(block.id)
    )
  );
}

// A server_tool_use still unanswered once its turn has ended never gets its
// result, and the API refuses every later request that carries it: a reply
// cut off mid-call (max_tokens, a refusal, a cap), a Stop or a throw before
// the reply that would answer it, wherever a record holds it. Each such block
// is dropped, with what the API refuses once it is gone: the calls its code
// made and their results, and every thinking block after it, which is bound
// to all that came before it. A reply left with nothing is stored as
// emptyText, since the API refuses an empty assistant message. Run where a
// turn ends and where a record loads, never within a turn. A list with
// nothing to drop returns by reference.
export function trimUnansweredServerToolUse(
  messages: MessageParam[],
  emptyText: string,
): MessageParam[] {
  const answered = serverToolResultIds(messages);
  const dropped = new Set<string | undefined>();
  const isKept = (block: ServerToolBlock): boolean => {
    if (block.type === "server_tool_use") {
      const kept = answered.has(block.id) &&
        !dropped.has(block.caller?.tool_id);
      if (!kept) dropped.add(block.id);
      return kept;
    }
    if (isServerToolResult(block)) return !dropped.has(block.tool_use_id);
    return dropped.size === 0 ||
      (block.type !== "thinking" && block.type !== "redacted_thinking");
  };
  const out = messages.map((msg) => {
    if (msg.role !== "assistant" || typeof msg.content === "string") {
      return msg;
    }
    const content = msg.content.filter(isKept);
    return content.length === msg.content.length
      ? msg
      : { ...msg, content: content.length > 0 ? content : emptyText };
  });
  return dropped.size === 0 ? messages : out;
}

function isServerToolResult(block: ServerToolBlock): boolean {
  return block.type.endsWith("_tool_result");
}

function serverToolResultIds(
  messages: MessageParam[],
): Set<string | undefined> {
  return new Set(
    messages.flatMap((msg) =>
      typeof msg.content === "string"
        ? []
        : (msg.content as ServerToolBlock[]).filter(isServerToolResult)
          .map((block) => block.tool_use_id)
    ),
  );
}

// A stranded list (its last message an assistant turn whose tool_use blocks
// have no results) gains one user message answering each call with reason,
// so a later request is not refused; any other list returns by reference.
// Run wherever a list can end stranded: a turn's end, a record's load, a
// one-shot call's history.
export function repairStrandedToolUse(
  messages: MessageParam[],
  reason: string,
): MessageParam[] {
  const last = messages[messages.length - 1];
  if (last?.role !== "assistant" || typeof last.content === "string") {
    return messages;
  }
  const results = buildCancelledToolResults(last.content, reason);
  return results.length === 0
    ? messages
    : [...messages, { role: "user", content: results }];
}

////////////////////////////////////////////////////////////////////////////////
// A TURN'S IMAGES
////////////////////////////////////////////////////////////////////////////////
//
// An image a tool returns is held for the turn that took it, and the turn's
// end releases it. Kept, it would ride every later request: uploaded again
// each time, showing a state the model has since changed, and counted with a
// document's pages against one limit the API puts on a request, so that a
// conversation could become unsendable.

// What the model reads in place of an image an earlier turn held. It does
// not say the tool can be called again: that is false of an image that
// cannot be made again, and it invites a look on every turn.
export const RELEASED_IMAGE_TEXT =
  "[An image was shown here in an earlier turn. Your reply at the time records what you saw.]";

// Every image in a tool result becomes RELEASED_IMAGE_TEXT, in its place.
// The edit is to a message every later thinking block is bound to, so the
// thinking blocks after the first released image go; the ones before it
// stay. Input by reference when no image is held.
export function releaseImages(messages: MessageParam[]): MessageParam[] {
  const first = messages.findIndex(holdsImages);
  if (first === -1) return messages;
  return messages.map((msg, i) =>
    i < first ? msg : withoutThinking(withImagesReleased(msg))
  );
}

function holdsImages(msg: MessageParam): boolean {
  return imageCountOf(msg) > 0;
}

function imageCountOf(msg: MessageParam): number {
  return typeof msg.content === "string" ? 0 : msg.content.reduce(
    (count, block) =>
      block.type === "tool_result"
        ? count + imagesOf(block.content).length
        : count,
    0,
  );
}

function imagesOf(content: ToolResultContent): ImageContentBlock[] {
  return typeof content === "string" ? [] : content.filter(
    (block): block is ImageContentBlock => block.type === "image",
  );
}

function withImagesReleased(msg: MessageParam): MessageParam {
  if (!holdsImages(msg) || typeof msg.content === "string") return msg;
  return {
    ...msg,
    content: msg.content.map((block) =>
      block.type === "tool_result" && typeof block.content !== "string"
        ? {
          ...block,
          content: block.content.map((inner) =>
            inner.type === "image"
              ? { type: "text" as const, text: RELEASED_IMAGE_TEXT }
              : inner
          ),
        }
        : block
    ),
  };
}

// The stored messages hold this turn's images alone, since every earlier
// turn's are released. A result whose images would take the turn past
// IMAGE_LIMITS.MAX_PER_TURN keeps its text and loses its images, with a
// notice the model reads. The call is not answered as an error: a commit has
// already written by the time its result is read.
export function limitToolResultImages(
  messages: MessageParam[],
  results: ToolResultBlock[],
): ToolResultBlock[] {
  let held = messages.reduce((count, msg) => count + imageCountOf(msg), 0);
  return results.map((result) => {
    const count = imagesOf(result.content).length;
    if (count === 0) {
      return result;
    }
    if (held + count > IMAGE_LIMITS.MAX_PER_TURN) {
      return { ...result, content: withImagesLeftOut(result.content, count) };
    }
    held += count;
    return result;
  });
}

function withImagesLeftOut(content: ToolResultContent, count: number): string {
  const text = typeof content === "string"
    ? content
    : content.flatMap((block) => block.type === "text" ? [block.text] : [])
      .join("\n\n");
  const notice = `[${count} ${
    count === 1 ? "image was" : "images were"
  } left out of this result: one turn holds at most ${IMAGE_LIMITS.MAX_PER_TURN} images. More can be looked at after the user's next message.]`;
  return text.trim() === "" ? notice : `${text}\n\n${notice}`;
}

// What one tool display keeps of a call's structured output, which is
// already its JSON form: all of it, or, over
// TOOL_DISPLAY_LIMITS.MAX_STRUCTURED_CHARS, nothing and the line the call's
// result ends with. The card then keeps nothing live either, so the card
// drawn from the record is the card drawn when the call returned.
export function limitToolDisplayStructured(
  structured: unknown,
): { structured: unknown } | { notice: string } {
  const chars = JSON.stringify(structured).length;
  if (chars <= TOOL_DISPLAY_LIMITS.MAX_STRUCTURED_CHARS) {
    return { structured };
  }
  return {
    notice:
      `[The user is not shown this result: its structured output is ${chars} characters of JSON, over the ${TOOL_DISPLAY_LIMITS.MAX_STRUCTURED_CHARS} the transcript keeps for one call.]`,
  };
}

// A tool result's content with a line of panther's at its end: after the
// text, or after the last block.
export function appendToolResultNotice(content: string, notice: string): string;
export function appendToolResultNotice(
  content: ToolResultContent,
  notice: string,
): ToolResultContent;
export function appendToolResultNotice(
  content: ToolResultContent,
  notice: string,
): ToolResultContent {
  if (typeof content !== "string") {
    return [...content, { type: "text", text: notice }];
  }
  return content.trim() === "" ? notice : `${content}\n\n${notice}`;
}

////////////////////////////////////////////////////////////////////////////////
// TURN CONTINUATION
////////////////////////////////////////////////////////////////////////////////
//
// Maps a response's stop_reason and stop_details (plus the current
// continuation depth) to the next action in the chat turn loop. "halt"
// surfaces a system notice and stops; "cap-tools" additionally requires
// resolving the pending tool_use blocks with buildCancelledToolResults before
// stopping. "halt" and "cap-pause" both require trimming dangling
// server_tool_use blocks from the persisted assistant message
// (trimUnansweredServerToolUse) before stopping. noticeType is the stable
// machine-readable key consumers can dispatch on; message/details are default
// English display copy, and a refusal's details end with the API's explanation
// when it gives one. "turn_error" is raised by the chat when a turn throws (an
// API error or a consumer callback run in the turn).

export type SystemNoticeType =
  | "refusal"
  | "truncation"
  | "context_exceeded"
  | "turn_limit"
  | "turn_error";

type ContinuationNoticeType = Exclude<SystemNoticeType, "turn_error">;

export type TurnContinuation =
  | { kind: "done" }
  | {
    kind: "halt";
    noticeType: ContinuationNoticeType;
    message: string;
    details: string;
  }
  | { kind: "resume-pause-turn" }
  | { kind: "run-tools" }
  | {
    kind: "cap-tools";
    noticeType: ContinuationNoticeType;
    message: string;
    details: string;
  }
  | {
    kind: "cap-pause";
    noticeType: ContinuationNoticeType;
    message: string;
    details: string;
  };

// Safety cap on turn continuations (client tool loops and server-tool
// pause_turn resumptions) so a pathological loop can't run unbounded. The
// default of AIChatConfig.maxTurnContinuations and of CallAIConfig's.
export const MAX_TURN_CONTINUATIONS = 100;

// The cap a config asks for. Only a positive integer is one: zero ends a turn
// at its first tool call, and NaN or Infinity is never reached, which lifts
// the cap.
export function resolveMaxTurnContinuations(
  configured: number | undefined,
): number {
  if (configured === undefined) {
    return MAX_TURN_CONTINUATIONS;
  }
  if (!Number.isInteger(configured) || configured < 1) {
    throw new Error(
      `maxTurnContinuations must be a positive integer, got ${configured}.`,
    );
  }
  return configured;
}

const REQUEST_TOO_LARGE_MESSAGE =
  "Request too large. Remove attachments or start a new conversation.";
const MODEL_NOT_FOUND_MESSAGE =
  "Model not found or unavailable. Check the model in AI settings.";
const CONTEXT_EXCEEDED_MESSAGE =
  "Conversation too long — context window exceeded";
const SESSION_EXPIRED_MESSAGE =
  "Session expired — reload the page and sign in again";
// Closes the details of both turn_limit notices: the turn's work is kept, so
// what the user can do is send again.
const TURN_LIMIT_NEXT_STEP = "Send a new message to carry on.";

type StopDetailsLike = { explanation?: string | null } | null;

export function classifyTurnContinuation(
  stopReason: string | null | undefined,
  depth: number,
  maxContinuations: number,
  stopDetails: StopDetailsLike = null,
): TurnContinuation {
  if (stopReason === "refusal") {
    const declined =
      "Claude's safety system declined to respond to this request.";
    const explanation = stopDetails?.explanation?.trim();
    return {
      kind: "halt",
      noticeType: "refusal",
      message: "Request declined",
      details: explanation ? `${declined} ${explanation}` : declined,
    };
  }
  if (stopReason === "max_tokens") {
    return {
      kind: "halt",
      noticeType: "truncation",
      message: "Response truncated — max tokens reached",
      details:
        "The response hit the configured max_tokens limit before finishing. Increase max tokens in the AI settings to allow longer responses.",
    };
  }
  if (stopReason === "model_context_window_exceeded") {
    return {
      kind: "halt",
      noticeType: "context_exceeded",
      message: CONTEXT_EXCEEDED_MESSAGE,
      details:
        "This conversation no longer fits in the model's context window. Start a new conversation to continue.",
    };
  }
  if (stopReason === "pause_turn") {
    if (depth >= maxContinuations) {
      return {
        kind: "cap-pause",
        noticeType: "turn_limit",
        message: "Stopped: too many turn continuations",
        details:
          `The model paused and resumed more than ${maxContinuations} times in one turn. ${TURN_LIMIT_NEXT_STEP}`,
      };
    }
    return { kind: "resume-pause-turn" };
  }
  if (stopReason === "tool_use") {
    if (depth >= maxContinuations) {
      return {
        kind: "cap-tools",
        noticeType: "turn_limit",
        message: "Stopped: too many tool calls in one turn",
        details:
          `The model requested tools more than ${maxContinuations} times in one turn. ${TURN_LIMIT_NEXT_STEP}`,
      };
    }
    return { kind: "run-tools" };
  }
  return { kind: "done" };
}

// A reply that ends to run its calls, or that halts, is stored with every call
// answered, so a call that ran ahead is answered with what it returned. Every
// other end answers no call with its result: a paused reply is sent again as
// it is, with no message after it, and the rest answer their calls with an
// error.
export function keepsCallsRunAhead(continuation: TurnContinuation): boolean {
  return continuation.kind === "run-tools" || continuation.kind === "halt";
}

////////////////////////////////////////////////////////////////////////////////
// ERROR CLASSIFICATION
////////////////////////////////////////////////////////////////////////////////
//
// Maps a normalized error shape to a user-facing message. The caller extracts
// the shape from the SDK error classes (a thin instanceof adapter); all
// decision logic is here, structural (type/status/message), so it also covers
// mid-stream errors (status undefined, type populated) and consumer apps that
// bundle a second SDK copy (instanceof fails; string fallback matches).

export type AIErrorInfo = {
  isConnectionError: boolean;
  isApiError: boolean;
  type?: string | null;
  status?: number;
  message: string;
};

function isContextOverflow(lower: string): boolean {
  return (lower.includes("context") && lower.includes("exceed")) ||
    lower.includes("prompt is too long");
}

export function getUserFacingAIErrorMessage(info: AIErrorInfo): string {
  if (info.isConnectionError) {
    return "Network error — check your connection";
  }
  if (info.isApiError) {
    if (info.type === "authentication_error") {
      return "Authentication failed — check your API key";
    }
    // Anthropic always types its errors; a 401 without a type is the proxy's
    // own session guard, so the user's sign-in lapsed, not a key.
    if (info.status === 401) {
      return SESSION_EXPIRED_MESSAGE;
    }
    if (info.type === "permission_error" || info.status === 403) {
      return "Permission denied — check your API key and billing";
    }
    if (info.type === "rate_limit_error" || info.status === 429) {
      return "Rate limit reached — try again in a moment";
    }
    if (info.type === "billing_error") {
      return "Insufficient credits — check your Anthropic billing";
    }
    if (info.type === "overloaded_error" || info.status === 529) {
      return "Anthropic API is overloaded — try again in a moment";
    }
    if (
      info.type === "api_error" ||
      (info.status !== undefined && info.status >= 500)
    ) {
      return "Anthropic API error — try again in a moment";
    }
    // The type, never the status: a proxy answers a wrong path with 404 and
    // no error type, which is no fault of the model.
    if (info.type === "not_found_error") {
      return MODEL_NOT_FOUND_MESSAGE;
    }
    // A host in front of a proxy answers 413 with no error type.
    if (info.type === "request_too_large" || info.status === 413) {
      return REQUEST_TOO_LARGE_MESSAGE;
    }
    if (info.type === "invalid_request_error" || info.status === 400) {
      const lower = info.message.toLowerCase();
      if (lower.includes("too many total text bytes")) {
        return REQUEST_TOO_LARGE_MESSAGE;
      }
      if (isContextOverflow(lower)) {
        return CONTEXT_EXCEEDED_MESSAGE;
      }
      if (lower.includes("credit")) {
        return "Insufficient credits — check your Anthropic billing";
      }
      return "Invalid request";
    }
  }
  const lower = info.message.toLowerCase();
  if (lower.includes("overloaded")) {
    return "Anthropic API is overloaded — try again in a moment";
  }
  if (lower.includes("rate_limit") || lower.includes("rate limit")) {
    return "Rate limit reached — try again in a moment";
  }
  if (lower.includes("authentication") || lower.includes("unauthorized")) {
    return "Authentication failed — check your API key";
  }
  if (lower.includes("not_found_error")) {
    return MODEL_NOT_FOUND_MESSAGE;
  }
  if (
    lower.includes("request_too_large") ||
    lower.includes("too many total text bytes")
  ) {
    return REQUEST_TOO_LARGE_MESSAGE;
  }
  if (isContextOverflow(lower)) {
    return CONTEXT_EXCEEDED_MESSAGE;
  }
  if (lower.includes("insufficient") && lower.includes("credit")) {
    return "Insufficient credits — check your Anthropic billing";
  }
  return "System error";
}
