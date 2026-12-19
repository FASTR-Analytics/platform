// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

////////////////////////////////////////////////////////////////////////////////
// MESSAGE TYPES
////////////////////////////////////////////////////////////////////////////////

export type CacheControl = {
  type: "ephemeral";
};

////////////////////////////////////////////////////////////////////////////////
// EXTENDED THINKING TYPES
////////////////////////////////////////////////////////////////////////////////

export type ThinkingConfig =
  | { type: "enabled"; budget_tokens: number }
  | { type: "disabled" }
  // Adaptive thinking (Claude 4.6+): the model decides when and how much to
  // think. display controls whether thinking summaries are returned —
  // "omitted" (the default on 4.7+) streams thinking blocks with empty text.
  | { type: "adaptive"; display?: "summarized" | "omitted" };

// What resolveThinkingConfig sends. between_tools is how a model that rejects
// disabled turns thinking off, never a caller's choice: callers ask for
// disabled.
export type ThinkingParam = ThinkingConfig | { type: "between_tools" };

// The API's tool result clearing edit: once a request's prompt passes the
// trigger, the model reads a placeholder in place of the results of older
// calls of the tools exclude_tools leaves (resolveContextManagement).
export type ToolResultClearingEdit = {
  type: "clear_tool_uses_20250919";
  trigger: { type: "input_tokens"; value: number };
  keep: { type: "tool_uses"; value: number };
  exclude_tools: string[];
};

// What resolveContextManagement sends as context_management.
export type ContextManagementParam = { edits: [ToolResultClearingEdit] };

export type ThinkingBlock = {
  type: "thinking";
  thinking: string;
  signature: string;
};

export type RedactedThinkingBlock = {
  type: "redacted_thinking";
  data: string;
};

////////////////////////////////////////////////////////////////////////////////
// DOCUMENT TYPES (Files API)
////////////////////////////////////////////////////////////////////////////////

export type DocumentSource = {
  type: "file";
  file_id: string;
};

export type DocumentContentBlock = {
  type: "document";
  source: DocumentSource;
  title?: string;
  context?: string;
  citations?: { enabled: boolean };
  cache_control?: CacheControl;
};

////////////////////////////////////////////////////////////////////////////////
// IMAGE TYPES
////////////////////////////////////////////////////////////////////////////////

export type ImageMediaType =
  | "image/jpeg"
  | "image/png"
  | "image/gif"
  | "image/webp";

export type ImageContentBlock = {
  type: "image";
  source: { type: "base64"; media_type: ImageMediaType; data: string };
};

////////////////////////////////////////////////////////////////////////////////
// CONTENT BLOCKS
////////////////////////////////////////////////////////////////////////////////

// What a tool result holds: its text alone, or blocks when it carries
// images. The SDK's tool runner takes the same two shapes from a tool's
// run().
export type ToolResultContent =
  | string
  | Array<{ type: "text"; text: string } | ImageContentBlock>;

export type ContentBlock =
  | { type: "text"; text: string; cache_control?: CacheControl }
  | {
    type: "tool_use";
    id: string;
    name: string;
    input: unknown;
    cache_control?: CacheControl;
  }
  | {
    type: "tool_result";
    tool_use_id: string;
    content: ToolResultContent;
    is_error?: boolean;
    cache_control?: CacheControl;
  }
  | ThinkingBlock
  | RedactedThinkingBlock
  | DocumentContentBlock;

// Typed ephemeral context attached to a user turn at creation (view label,
// view state, per-view instructions, interaction digest, consumer blocks).
// Storage-only data: renderOutgoingMessages derives the wire text from it at
// request time and strips the field — the wire never parses it back. The
// kind decides retention: selectTurnSections (turn_logic.ts) sends an always
// kind (view-label, view-state, digest) on every message and a once kind
// (view-instructions, consumer) only when no stored message carries its
// text. Persisted conversations can carry the kind "view-prompt" where the
// code now writes "view-instructions"; selectTurnSections reads it as one.
export type EphemeralSection = {
  kind:
    | "view-label"
    | "view-state"
    | "view-instructions"
    | "digest"
    | "consumer";
  text: string;
};

export type UserMessageParam = {
  role: "user";
  content: string | ContentBlock[];
  cache_control?: CacheControl;
  // Storage-only. See EphemeralSection.
  ephemeralSections?: EphemeralSection[];
};

export type AssistantMessageParam = {
  role: "assistant";
  content: string | ContentBlock[];
  cache_control?: CacheControl;
};

export type MessageParam = UserMessageParam | AssistantMessageParam;

export type Usage = {
  input_tokens: number;
  output_tokens: number;
  cache_creation_input_tokens?: number | null;
  cache_read_input_tokens?: number | null;
};

////////////////////////////////////////////////////////////////////////////////
// TOOL TYPES
////////////////////////////////////////////////////////////////////////////////

export type ToolDefinition = {
  name: string;
  description: string;
  input_schema: {
    type: "object";
    properties?: Record<string, unknown>;
    required?: string[];
    additionalProperties?: false;
    [key: string]: unknown;
  };
};

////////////////////////////////////////////////////////////////////////////////
// MODEL TYPES
////////////////////////////////////////////////////////////////////////////////

export type AnthropicModel =
  // Claude 5 family (latest)
  | "claude-fable-5-1"
  | "claude-fable-5"
  | "claude-opus-5-5"
  | "claude-opus-5"
  | "claude-sonnet-5-5"
  | "claude-sonnet-5"
  | "claude-haiku-5-5"
  // Claude 4.7 / 4.8
  | "claude-opus-4-8"
  | "claude-opus-4-7"
  // Claude 4.6 family
  | "claude-opus-4-6"
  | "claude-sonnet-4-6"
  // Claude 4.5 family
  | "claude-opus-4-5-20251101"
  | "claude-haiku-4-5"
  | "claude-haiku-4-5-20251001"
  | "claude-sonnet-4-5-20250929"
  | string;

// Effort (GA, no beta header) controls thinking depth and overall token
// spend. Per-model support varies — see getSupportedEffortLevels.
export type EffortLevel = "low" | "medium" | "high" | "xhigh" | "max";

export type OutputConfig = {
  effort?: EffortLevel;
};

export type AnthropicModelConfig = {
  model: AnthropicModel;
  max_tokens: number;
  thinking?: ThinkingConfig;
  output_config?: OutputConfig;
};

// Request-body shape for proxy servers that validate/forward Messages API
// requests (used by consumer proxy code, e.g. ai-server). Response and
// stream-event types are NOT hand-rolled here — use the SDK's types for
// those; hand-rolled copies drift.
export type MessagePayload = AnthropicModelConfig & {
  messages: MessageParam[];
  system?:
    | string
    | Array<{ type: "text"; text: string; cache_control?: CacheControl }>;
  tools?: ToolDefinition[];
  stream?: boolean;
  conversationId?: string;
  [key: string]: unknown;
};
