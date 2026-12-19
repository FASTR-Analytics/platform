// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type {
  AnthropicModel,
  CacheControl,
  ContentBlock,
  ContextManagementParam,
  DocumentContentBlock,
  EffortLevel,
  MessageParam,
  OutputConfig,
  ThinkingParam,
} from "./types.ts";
import {
  capsEffortWhenThinkingDisabled,
  clampMaxOutputTokens,
  getSupportedEffortLevels,
  RETIRED_MODEL_IDS,
  supportsAdaptiveThinking,
  supportsDisabledThinking,
  supportsManualThinking,
  turnsThinkingOffWithBetweenTools,
} from "./anthropic_consts.ts";

export const TOOL_RESULT_CLEARING = {
  // The API's default, half of Haiku 4.5's 200,000-token window, the
  // smallest among MODEL_OPTIONS: each time a request's prompt passes it,
  // the API clears all but KEEP_CALLS of the reads so far, so the model
  // reads about this much at most.
  TRIGGER_INPUT_TOKENS: 100_000,
  // Keeps whole the reads of one piece of work, such as a list, its details
  // and its variables before a write.
  KEEP_CALLS: 5,
} as const;

////////////////////////////////////////////////////////////////////////////////
// PROMPT CACHE BREAKPOINT SHAPING
////////////////////////////////////////////////////////////////////////////////
//
// The API allows at most 4 cache_control breakpoints per request; exceeding
// that returns a 400. Conversations persisted by older versions of this
// library carry cache_control markers inside their message history, so the
// only safe strategy is: strip every breakpoint from the history, then place
// a bounded, deterministic set on the outgoing payload — at most one on the
// system prompt (unless the consumer placed their own), one on the tail of
// the latest user message, and one on the last document block of the last
// document-carrying user message (withDocumentsBreakpoint). These functions
// are pure and never mutate their inputs; stored conversation state must
// never carry breakpoints.

const EPHEMERAL: CacheControl = { type: "ephemeral" };

export type SystemParam =
  | string
  | Array<{ type: "text"; text: string; cache_control?: CacheControl }>;

function stripMessagesCacheControl(messages: MessageParam[]): MessageParam[] {
  return messages.map((msg) => {
    let content = msg.content;
    if (Array.isArray(content)) {
      content = content.map((block) => {
        if ("cache_control" in block && block.cache_control) {
          const { cache_control: _removed, ...rest } = block;
          return rest as ContentBlock;
        }
        return block;
      });
    }
    if (msg.cache_control) {
      const { cache_control: _removed, ...rest } = msg;
      return { ...rest, content };
    }
    return content === msg.content ? msg : { ...msg, content };
  });
}

function countSystemBreakpoints(system: SystemParam): number {
  if (typeof system === "string") return 0;
  return system.filter((block) => block.cache_control).length;
}

function countMessagesBreakpoints(messages: MessageParam[]): number {
  let count = 0;
  for (const msg of messages) {
    if (msg.cache_control) count++;
    if (Array.isArray(msg.content)) {
      for (const block of msg.content) {
        if ("cache_control" in block && block.cache_control) count++;
      }
    }
  }
  return count;
}

function systemWithBreakpoint(system: SystemParam): SystemParam {
  if (typeof system === "string") {
    if (!system) return system;
    return [{ type: "text", text: system, cache_control: EPHEMERAL }];
  }
  if (system.length === 0 || system.some((block) => block.cache_control)) {
    return system;
  }
  return [
    ...system.slice(0, -1),
    { ...system[system.length - 1], cache_control: EPHEMERAL },
  ];
}

function withTailBreakpoint(messages: MessageParam[]): MessageParam[] {
  // Place the breakpoint on the most recent USER message. Usually that is
  // the strict tail; on a pause_turn resend the tail is an assistant
  // message whose trailing blocks (e.g. server_tool_use) are not cacheable
  // targets — marking the last user message instead lets the resend read
  // the prefix cached by the previous request.
  let userIndex = -1;
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i].role === "user") {
      userIndex = i;
      break;
    }
  }
  if (userIndex === -1) return messages;
  const target = messages[userIndex];

  const replaceAt = (updated: MessageParam): MessageParam[] => [
    ...messages.slice(0, userIndex),
    updated,
    ...messages.slice(userIndex + 1),
  ];

  if (typeof target.content === "string") {
    if (!target.content) return messages;
    return replaceAt({
      ...target,
      content: [{
        type: "text" as const,
        text: target.content,
        cache_control: EPHEMERAL,
      }],
    });
  }

  const lastBlock = target.content[target.content.length - 1];
  if (!lastBlock) return messages;
  if (
    lastBlock.type === "thinking" || lastBlock.type === "redacted_thinking"
  ) {
    return messages;
  }
  return replaceAt({
    ...target,
    content: [
      ...target.content.slice(0, -1),
      { ...lastBlock, cache_control: EPHEMERAL },
    ],
  });
}

// Document blocks lead their user message, and the tail breakpoint moves on
// with every request; a breakpoint on the docs themselves is a boundary
// that stays where it is for the whole conversation, so the documents stay
// a cache hit however far the tail moves. LAST doc-carrying message, not
// first: docs can join mid-conversation, and every message before it is
// byte-stable (every carrier renders its sections for good), so this covers
// every document in the prefix. Skipped when the target block already
// carries the tail breakpoint (a doc-carrying message with nothing after
// its docs).
function withDocumentsBreakpoint(messages: MessageParam[]): MessageParam[] {
  for (let i = messages.length - 1; i >= 0; i--) {
    const msg = messages[i];
    if (msg.role !== "user" || !Array.isArray(msg.content)) continue;
    let docIndex = -1;
    let docBlock: DocumentContentBlock | undefined;
    for (let j = 0; j < msg.content.length; j++) {
      const block = msg.content[j];
      if (block.type === "document") {
        docIndex = j;
        docBlock = block;
      }
    }
    if (!docBlock) continue;
    if (docBlock.cache_control) return messages;
    return [
      ...messages.slice(0, i),
      {
        ...msg,
        content: [
          ...msg.content.slice(0, docIndex),
          { ...docBlock, cache_control: EPHEMERAL },
          ...msg.content.slice(docIndex + 1),
        ],
      },
      ...messages.slice(i + 1),
    ];
  }
  return messages;
}

export function shapeCachedPayload(
  system: SystemParam,
  messages: MessageParam[],
): { system: SystemParam; messages: MessageParam[] } {
  const strippedMessages = stripMessagesCacheControl(messages);
  const shapedSystem = systemWithBreakpoint(system);
  const systemBreakpoints = countSystemBreakpoints(shapedSystem);
  // Budget: system breakpoints + at most 1 tail + at most 1 docs ≤ 4.
  const tailedMessages = systemBreakpoints < 4
    ? withTailBreakpoint(strippedMessages)
    : strippedMessages;
  const shapedMessages =
    systemBreakpoints + countMessagesBreakpoints(tailedMessages) < 4
      ? withDocumentsBreakpoint(tailedMessages)
      : tailedMessages;
  return { system: shapedSystem, messages: shapedMessages };
}

export function countPayloadBreakpoints(
  system: SystemParam,
  messages: MessageParam[],
): number {
  return countSystemBreakpoints(system) + countMessagesBreakpoints(messages);
}

// The API walks a request's tool results in order and, each time the prompt
// with its clears so far passes the trigger, clears all but keep of the calls
// so far. With a keep that never changes, appending messages leaves every
// earlier clear as it was, so the clears change only at a request whose prompt
// passes the trigger again, and every request between reads the previous
// one's prompt from the cache. keep counts only the calls exclude_tools
// leaves, so exclude_tools names every tool but the clearable ones: the
// turn's, and those the messages call that the turn lacks, which the API
// takes.
export function resolveContextManagement(
  messages: readonly MessageParam[],
  toolNames: readonly string[],
  clearableToolNames: readonly string[],
): ContextManagementParam {
  const clearable = new Set(clearableToolNames);
  const excluded = [...new Set([...toolNames, ...calledToolNames(messages)])]
    .filter((name) => !clearable.has(name))
    .toSorted();
  return {
    edits: [{
      type: "clear_tool_uses_20250919",
      trigger: {
        type: "input_tokens",
        value: TOOL_RESULT_CLEARING.TRIGGER_INPUT_TOKENS,
      },
      keep: { type: "tool_uses", value: TOOL_RESULT_CLEARING.KEEP_CALLS },
      exclude_tools: excluded,
    }],
  };
}

////////////////////////////////////////////////////////////////////////////////
// THINKING CONFIG RESOLUTION
////////////////////////////////////////////////////////////////////////////////
//
// - Adaptive ({type: "adaptive", display?}) is accepted on the 4.6 family
//   and everything after (including Fable 5 / Mythos 5, where thinking is
//   always on and an explicit adaptive is a no-op); pre-4.6 models reject
//   it with a 400: drop the config there.
// - Manual thinking ({enabled, budget_tokens}) passes through on pre-4.7
//   models; adaptive-only models (Opus 4.7+, Sonnet 5, Fable 5, Mythos 5)
//   reject it with a 400: drop the config.
// - An explicit {type: "disabled"} must be KEPT where accepted — on Opus 5
//   and Sonnet 5 omitting the field silently enables adaptive thinking,
//   which the caller explicitly asked to avoid. Fable 5 / Mythos 5 and
//   Opus 5.5 (always-on thinking) reject explicit disabled, so it is dropped
//   there. Sonnet 5.5 rejects it too but turns thinking off with
//   {type: "between_tools"}, which disabled becomes there.
//   Opus 5 accepts disabled only at effort "high" or below, and
//   between_tools takes the same limit — that cross-parameter constraint is
//   enforced in resolveOutputConfig, which takes the resolved thinking
//   config.
// - The resolver accepts its own output (the proxy re-resolves what the
//   client resolved): between_tools is read as disabled.

export function resolveThinkingConfig(
  model: AnthropicModel,
  thinking: ThinkingParam | undefined,
): ThinkingParam | undefined {
  if (!thinking) return undefined;
  switch (thinking.type) {
    case "adaptive":
      return supportsAdaptiveThinking(model) ? thinking : undefined;
    case "enabled":
      return supportsManualThinking(model) ? thinking : undefined;
    case "disabled":
    case "between_tools":
      if (turnsThinkingOffWithBetweenTools(model)) {
        return { type: "between_tools" };
      }
      return supportsDisabledThinking(model) ? { type: "disabled" } : undefined;
  }
}

////////////////////////////////////////////////////////////////////////////////
// OUTPUT CONFIG RESOLUTION
////////////////////////////////////////////////////////////////////////////////
//
// output_config.effort support varies per model (see
// getSupportedEffortLevels); unsupported values return a 400. A level the
// model doesn't offer is clamped DOWN to "high" (the highest level every
// effort-capable model accepts) rather than up to "max" — never spend more
// than the caller asked for. The same down-clamp applies on Opus 5 when the
// caller pairs "xhigh"/"max" with disabled thinking, and on every model with
// between_tools (each a 400): thinking off wins and effort drops to "high",
// honoring the explicit no-thinking request without spending more than
// asked. Pass the RESOLVED thinking config (the return value of
// resolveThinkingConfig) so a config already dropped for the model can't
// trigger the clamp.

export function resolveOutputConfig(
  model: AnthropicModel,
  outputConfig: OutputConfig | undefined,
  thinking?: ThinkingParam,
): OutputConfig | undefined {
  const effort = outputConfig?.effort;
  if (!effort) return undefined;
  const supported = getSupportedEffortLevels(model);
  if (supported.length === 0) return undefined;
  let resolved: EffortLevel = supported.includes(effort) ? effort : "high";
  const thinkingOffCapsEffort = thinking?.type === "between_tools" ||
    (thinking?.type === "disabled" && capsEffortWhenThinkingDisabled(model));
  if ((resolved === "xhigh" || resolved === "max") && thinkingOffCapsEffort) {
    resolved = "high";
  }
  return { effort: resolved };
}

////////////////////////////////////////////////////////////////////////////////
// PERSISTED SETTINGS SANITIZATION
////////////////////////////////////////////////////////////////////////////////
//
// Settings persisted by older library versions can carry retired model IDs
// (404 on every send), max_tokens above the current model's cap (400 on
// every send), or a temperature, which the API rejects on every model (400).
// Sanitize before applying to the live config: only the fields below are
// copied, so a stored temperature is dropped.

export type PersistedModelSettings = {
  model?: AnthropicModel;
  max_tokens?: number;
  output_config?: OutputConfig;
};

export function sanitizePersistedSettings(
  persisted: PersistedModelSettings,
  fallbackModel: AnthropicModel,
): PersistedModelSettings {
  const out: PersistedModelSettings = {};

  // Blocklist, not allowlist: only known-retired IDs are dropped. Active
  // models absent from the UI dropdown and custom model names (proxy
  // backends) must survive a reload — silently switching a consumer's model
  // is worse than passing through an unknown ID.
  const model = persisted.model !== undefined &&
      !RETIRED_MODEL_IDS.includes(persisted.model)
    ? persisted.model
    : undefined;
  if (model !== undefined) {
    out.model = model;
  }
  const effectiveModel = model ?? fallbackModel;

  if (
    typeof persisted.max_tokens === "number" &&
    Number.isFinite(persisted.max_tokens)
  ) {
    out.max_tokens = clampMaxOutputTokens(persisted.max_tokens, effectiveModel);
  }

  // Persisted effort can predate a model switch — re-resolve against the
  // effective model (dropped where unsupported, clamped where the level
  // doesn't exist).
  const outputConfig = resolveOutputConfig(
    effectiveModel,
    persisted.output_config,
  );
  if (outputConfig !== undefined) {
    out.output_config = outputConfig;
  }

  return out;
}

// A server_tool_use block comes from the wire, outside the ContentBlock
// union, so its type and name are read structurally.
function isNamedCall(
  block: ContentBlock,
): block is ContentBlock & { name: string } {
  const b = block as { type: string; name?: unknown };
  return (b.type === "tool_use" || b.type === "server_tool_use") &&
    typeof b.name === "string";
}

function calledToolNames(messages: readonly MessageParam[]): string[] {
  return messages.flatMap((msg) =>
    msg.role === "assistant" && typeof msg.content !== "string"
      ? msg.content.filter(isNamedCall).map((block) => block.name)
      : []
  );
}
