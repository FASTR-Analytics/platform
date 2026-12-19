// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type { Accessor } from "solid-js";
import type {
  Anthropic,
  AnthropicModelConfig,
  BuiltInToolsConfig,
  CacheControl,
  Component,
  CustomMarkdownStyleOptions,
  SystemNoticeType,
} from "../deps.ts";
import type {
  AIViewSnapshot,
  AnyAITool,
  ApprovalPolicy,
  ProposalPreview,
} from "../deps.ts";
import type { AIViewController } from "./views.ts";

////////////////////////////////////////////////////////////////////////////////
// DISPLAY ITEM TYPES
////////////////////////////////////////////////////////////////////////////////

export type DisplayItem =
  | {
    type: "user_text";
    text: string;
  }
  | {
    type: "assistant_text";
    text: string;
  }
  | {
    type: "tool_in_progress";
    toolUseId: string;
    toolName: string;
    toolInput: unknown;
    label?: string;
  }
  | {
    type: "tool_success";
    toolName: string;
    toolInput: unknown;
    message: string;
    result: string;
  }
  | {
    type: "tool_error";
    toolName: string;
    errorMessage: string;
    errorDetails: string;
    errorStack?: string;
    // True when the handler threw AIToolFailure (expected, model-correctable).
    expected?: boolean;
    toolInput: unknown;
  }
  // view: the id and identity of the view the call ran in (persisted; absent
  // on cards stored before the engine recorded it). structured: the call's
  // structured output as JSON, kept within TOOL_DISPLAY_LIMITS (persisted;
  // absent when the call returned none or it was over the bound, and on
  // cards stored before the engine kept it). result: the text the model read
  // of the call (persisted; absent on cards stored before the engine kept
  // it).
  | {
    type: "tool_display";
    toolName: string;
    input: unknown;
    view?: AIViewSnapshot;
    structured?: unknown;
    result?: string;
  }
  // Turn outcomes (refusal, truncation, context exceeded, continuation
  // caps) and a turn that threw — distinct from tool_error, which is one
  // tool call's failure and always carries that call's input.
  | {
    type: "system_notice";
    noticeType: SystemNoticeType;
    message: string;
    details: string;
  }
  // Thinking summary returned when thinking: {type: "adaptive",
  // display: "summarized"} is configured — rendered collapsed by default.
  | {
    type: "thinking_summary";
    text: string;
  }
  // The pending-approval card (Feature 4): engine-managed, created when its
  // block starts executing, removed in the lifecycle's finally on every
  // exit. NEVER persisted (saveConversation strips it as a backstop). The
  // card is a pure view — the resolver lives on the conversation store's
  // pendingDecision signal, so unmount/remount is inert and deciding works
  // from any instance.
  | {
    type: "approval_pending";
    toolName: string;
    preview: ProposalPreview;
    sessionCheckbox: boolean;
  }
  // The decision record (persisted): auto_declined covers view-exit and
  // stale — the tool result string carries the distinction; the timeline
  // records that the user did not decide.
  | {
    type: "approval_decision";
    toolName: string;
    title: string;
    decision: "approved" | "declined" | "auto_approved" | "auto_declined";
  };

////////////////////////////////////////////////////////////////////////////////
// RENDERER TYPES
////////////////////////////////////////////////////////////////////////////////

export type DisplayItemRenderer<T = unknown> = Component<{ item: T }>;

export type AIChatDisplayRegistry = {
  userText?: DisplayItemRenderer<Extract<DisplayItem, { type: "user_text" }>>;
  assistantCompletedText?: DisplayItemRenderer<
    Extract<DisplayItem, { type: "assistant_text" }>
  >;
  assistantStreamingText?: Component<{
    text: string;
    markdownStyle?: CustomMarkdownStyleOptions;
    messageStyle?: MessageStyle;
  }>;
  toolLoading?: DisplayItemRenderer<
    Extract<DisplayItem, { type: "tool_in_progress" }>
  >;
  toolSuccess?: DisplayItemRenderer<
    Extract<DisplayItem, { type: "tool_success" }>
  >;
  toolError?: DisplayItemRenderer<Extract<DisplayItem, { type: "tool_error" }>>;
  systemNotice?: DisplayItemRenderer<
    Extract<DisplayItem, { type: "system_notice" }>
  >;
  thinkingSummary?: DisplayItemRenderer<
    Extract<DisplayItem, { type: "thinking_summary" }>
  >;
  // The pending card gets the decide callback alongside the item — it
  // resolves the store-owned decision (accepted/declined [+ session
  // checkbox]); a no-op once the decision is already resolved.
  approvalPending?: Component<{
    item: Extract<DisplayItem, { type: "approval_pending" }>;
    onDecide: (accepted: boolean, alwaysThisSession?: boolean) => void;
  }>;
  approvalDecision?: DisplayItemRenderer<
    Extract<DisplayItem, { type: "approval_decision" }>
  >;
  default?: DisplayItemRenderer<DisplayItem>;
};

////////////////////////////////////////////////////////////////////////////////
// MESSAGE STYLE TYPES
////////////////////////////////////////////////////////////////////////////////

// A bubble is a non-interactive communication surface, so it wears an intent
// wash (bg-{intent}-subtle + text-{intent}-subtle-content) — the same recipe
// as Callout, chosen from the five color intents. Defaults: assistant =
// primary, user = neutral.
export type MessageIntent =
  | "primary"
  | "neutral"
  | "success"
  | "warning"
  | "danger";

// Without a bubble a message's text sits on the chat's own ground, in
// base-content and with no inset, as the tool and thinking rows beside it do.
export type MessageStyle =
  | { bubble?: true; intent?: MessageIntent }
  | { bubble: false };

export type MessageStyles = {
  user?: MessageStyle;
  assistant?: MessageStyle;
};

////////////////////////////////////////////////////////////////////////////////
// CHAT CONFIGURATION TYPES
////////////////////////////////////////////////////////////////////////////////

export type DocumentRef = {
  file_id: string;
  title?: string;
};

export type DocumentRefsGetter = () => DocumentRef[];

export type AIChatConfig = {
  sdkClient: Anthropic;

  conversationId?: string;

  scope?: string;

  // Key for the persisted chat settings (model, max_tokens). Defaults to
  // `scope`; set it when an app keys conversations finer than its settings,
  // e.g. one thread per document but one model choice for all of them.
  settingsScope?: string;

  enablePersistence?: boolean;

  tools?: AnyAITool[];

  builtInTools?: BuiltInToolsConfig;

  // Model defaults live in panther (DEFAULT_MODEL_CONFIG) — omit entirely to
  // track them; pass a partial only for a genuinely app-specific override
  // (e.g. a max_tokens cap). Apps should never name a model here.
  modelConfig?: Partial<AnthropicModelConfig>;

  system: Accessor<
    string | Array<{ type: "text"; text: string; cache_control?: CacheControl }>
  >;

  messageStyles?: MessageStyles;

  // Handler for built-in text editor tool (str_replace_based_edit_tool)
  // Consumer creates this using createTextEditorHandler from _306_text_editor
  textEditorHandler?: (input: unknown) => string;

  getDocumentRefs?: DocumentRefsGetter;

  // Free-form context for the next message: one block, or several, each its
  // own consumer section. Split what changes from what holds, so that a
  // block that holds is sent once and only the changed one again. The
  // engine passes "send" when it reads the hook for a message it sends and
  // "preview" from getNextTurnPreview(). A hook with no side effect ignores
  // it; a hook with one, such as emptying a buffer, acts on "send" only.
  getEphemeralContext?: (use: "preview" | "send") => string | string[] | null;

  // Debug: when true, a new user message's display text is the exact text
  // sent to the model (its context block, then what was typed).
  showSentContext?: boolean;

  // View system (createAIViewController). When present, every turn carries a
  // [Current view: …] section (plus the view's ephemeral instructions and
  // the consumer hook's context) on EVERY turn-creating path — direct sends,
  // batches, and queue drains. Without it, getEphemeralContext keeps its
  // historical direct-send-only delivery.
  // Both generics any: the second (interactions) must be explicit — its
  // default is Record<never, never>, and the invariant TIDefs phantom would
  // otherwise reject any interaction-adopting controller here.
  // deno-lint-ignore no-explicit-any
  viewController?: AIViewController<any, any>;

  // App-level approval policy (Feature 4): construction throws for any tool
  // tagged kind "write" that has neither approval nor an exempt entry;
  // requireKind additionally makes an undeclared kind a boot-time throw.
  // Enforced on dynamic register() too. Strictly opt-in.
  approvalPolicy?: ApprovalPolicy;

  // The most continuations one turn may run before it ends with a turn_limit
  // notice: client tool rounds and pause_turn resumes share the one count. A
  // positive integer; omit it for MAX_TURN_CONTINUATIONS. Construction throws
  // on anything else.
  maxTurnContinuations?: number;
};
