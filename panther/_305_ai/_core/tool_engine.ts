// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  appendToolResultNotice,
  type ContentBlock,
  decideViewGate,
  type GateView,
  limitToolDisplayStructured,
  SERVER_TOOL_LABELS,
} from "../deps.ts";
import type { AIChatConfig, DisplayItem } from "./types.ts";
import { parseStoredToolInput } from "./display_items.ts";
import {
  buildToolResultContent,
  runAIToolWithView,
  toolThrowToResultParts,
} from "../deps.ts";
import type {
  AIToolEarlierCall,
  AIToolRun,
  AIToolWithMetadata,
  AIViewSnapshot,
  ApprovalPolicy,
  ToolResultContent,
  ToolUIMetadata,
} from "../deps.ts";

export type ToolResult = {
  type: "tool_result";
  tool_use_id: string;
  content: ToolResultContent;
  is_error?: boolean;
};

type ToolUseBlock = ContentBlock & { type: "tool_use" };

// The card a call that did not fail adds, and its result's content: the
// structured output's JSON form is kept when it is within the bound, and
// past it the card keeps none and the result ends with the line saying so,
// in the content and in the card's result alike, since the result is the
// text the model reads and the line tells the user why the card shows
// nothing. The handler's path and the approval's commit both build a card
// here.
export function buildToolDisplay(
  toolName: string,
  input: unknown,
  view: AIViewSnapshot | undefined,
  run: AIToolRun,
): { item: DisplayItem; content: ToolResultContent } {
  const item: Extract<DisplayItem, { type: "tool_display" }> = {
    type: "tool_display",
    toolName,
    input,
    view,
    result: run.output.text,
  };
  const content = buildToolResultContent(run.output);
  if (run.structured === undefined) {
    return { item, content };
  }
  const limited = limitToolDisplayStructured(run.structured);
  return "notice" in limited
    ? {
      item: {
        ...item,
        result: appendToolResultNotice(run.output.text, limited.notice),
      },
      content: appendToolResultNotice(content, limited.notice),
    }
    : { item: { ...item, structured: limited.structured }, content };
}

type ToolCallOutcome =
  | { run: AIToolRun }
  | { error: { content: string; fullError: string; expected: boolean } };

export class ToolRegistry {
  private tools = new Map<string, AIToolWithMetadata>();

  // View-binding state for availableIn validation:
  //   undefined — unbound (standalone registry; no validation possible)
  //   null      — bound with NO view controller (availableIn is an error)
  //   controller — bound to that controller's view ids AND its registry
  private boundController:
    | { _viewIds(): string[]; _registry(): unknown }
    | null
    | undefined = undefined;
  private boundViewIds: Set<string> | null = null;
  private boundRegistry: unknown = undefined;

  // Approval-policy binding (Feature 4): null = bound with no policy;
  // undefined = unbound (standalone registry).
  private boundPolicy: ApprovalPolicy | null | undefined = undefined;

  private reservedNames: ReadonlySet<string> = new Set();

  bindViewController(
    controller: { _viewIds(): string[]; _registry(): unknown } | null,
  ): void {
    this.boundController = controller;
    this.boundViewIds = controller === null
      ? null
      : new Set(controller._viewIds());
    this.boundRegistry = controller === null
      ? undefined
      : controller._registry();
    for (const tool of this.tools.values()) {
      this.validateAvailableIn(tool);
    }
  }

  bindApprovalPolicy(policy: ApprovalPolicy | null): void {
    this.boundPolicy = policy;
    for (const tool of this.tools.values()) {
      this.validateApprovalPolicy(tool);
    }
  }

  // A reserved tool name is a built-in tool's, which the loop runs in place
  // of a tool registered under it, so that tool's handler and gate would
  // never run.
  bindReservedNames(names: readonly string[]): void {
    const reserved = new Set(names);
    for (const name of this.tools.keys()) {
      assertNameNotReserved(reserved, name);
    }
    this.reservedNames = reserved;
  }

  private validateApprovalPolicy<TInput>(
    tool: AIToolWithMetadata<TInput>,
  ): void {
    if (!this.boundPolicy) return;
    const name = tool.sdkTool.name;
    const meta = tool.metadata;
    if (this.boundPolicy.requireKind && meta.kind === undefined) {
      throw new Error(
        `Tool "${name}": approvalPolicy.requireKind is set but the tool declares no kind. Every registered tool must declare kind ("read" | "write" | "nav") so write tools cannot bypass the approval policy by omission.`,
      );
    }
    if (
      meta.kind === this.boundPolicy.requireForKind &&
      meta.approval === undefined &&
      !(this.boundPolicy.exempt ?? []).includes(name)
    ) {
      throw new Error(
        `Tool "${name}" is kind "${meta.kind}" but declares no approval and is not in approvalPolicy.exempt — the approval policy requires confirm-before-apply for every write tool.`,
      );
    }
  }

  private validateAvailableIn<TInput>(tool: AIToolWithMetadata<TInput>): void {
    if (this.boundController === undefined) return;
    const name = tool.sdkTool.name;
    const source = tool.metadata._viewRegistry;
    // Order matters: with NO controller, boundRegistry is undefined, so the
    // pairing check below would also fire — and tell the consumer to fix a
    // registry mismatch when the real problem is a missing controller.
    // A views-typed tool's handler is called with the live view state the
    // engine injects from the bound controller. Without a controller there
    // is nothing to inject, and the handler would read undefined — same
    // class of silent breakage as an ungated availableIn, so it fails the
    // same way, at construction.
    if (source !== undefined && this.boundController === null) {
      throw new Error(
        `Tool "${name}" declares a views registry but the chat has no viewController — there would be no live view state to inject into its handler.`,
      );
    }
    // Registry pairing, not just ids: a tool typed against registry A
    // declares handler types for A's params/context. Registered on a chat
    // gating against registry B, a coincidentally-matching view id would
    // pass the gate and hand the handler a differently-shaped view. Note
    // this compares the INERT registries — two CONTROLLERS over the same
    // registry are fine, because handlers close over neither.
    if (source !== undefined && source !== this.boundRegistry) {
      throw new Error(
        `Tool "${name}" was typed against a DIFFERENT view registry than this chat's viewController tracks. Pass the same defineAIViews registry to createAITool's \`views\` and to createAIViewController.`,
      );
    }
    const availableIn = tool.metadata.availableIn;
    if (!availableIn) return;
    if (this.boundViewIds === null) {
      throw new Error(
        `Tool "${name}" declares availableIn but the chat has no viewController — gating needs a view registry to check against.`,
      );
    }
    for (const id of availableIn) {
      if (!this.boundViewIds.has(id)) {
        throw new Error(
          `Tool "${name}": availableIn references view id "${id}", which is not in the configured view registry.`,
        );
      }
    }
  }

  // Generic so typed tools assign without a cast (AIToolWithMetadata<T> is
  // not assignable to AIToolWithMetadata<unknown> — run()'s input is
  // contravariant).
  register<TInput>(tool: AIToolWithMetadata<TInput>): void {
    const name = tool.sdkTool.name;
    if (this.tools.has(name)) {
      throw new Error(
        `Duplicate tool name "${name}" — a second registration would silently shadow the first. Tool names must be unique per chat.`,
      );
    }
    assertNameNotReserved(this.reservedNames, name);
    this.validateAvailableIn(tool);
    this.validateApprovalPolicy(tool);
    // Stored type-erased; execution goes through sdkTool.run, which
    // re-parses its input through the tool's own schema.
    this.tools.set(name, tool as AIToolWithMetadata);
  }

  unregister(toolName: string): void {
    this.tools.delete(toolName);
  }

  get(toolName: string): AIToolWithMetadata | undefined {
    return this.tools.get(toolName);
  }

  getMetadata(toolName: string): ToolUIMetadata | undefined {
    return this.tools.get(toolName)?.metadata;
  }

  getAll(): AIToolWithMetadata[] {
    return Array.from(this.tools.values());
  }

  getSDKTools(): Array<AIToolWithMetadata["sdkTool"]> {
    return this.getAll().map((tool) => tool.sdkTool);
  }

  clear(): void {
    this.tools.clear();
  }
}

// The chat's registry, bound before its tools register, so a tool registered
// later is checked as one given at construction is, and a bad config fails
// the app's boot or its smoke test, never a live conversation. One builder
// for createAIChat and validateAIChatConfig, so passing the one means the
// other cannot throw.
export function buildToolRegistry(
  config: Pick<
    AIChatConfig,
    "tools" | "viewController" | "textEditorHandler" | "approvalPolicy"
  >,
): ToolRegistry {
  const registry = new ToolRegistry();
  registry.bindViewController(config.viewController ?? null);
  registry.bindApprovalPolicy(config.approvalPolicy ?? null);
  registry.bindReservedNames(
    config.textEditorHandler ? ["str_replace_based_edit_tool"] : [],
  );
  for (const tool of config.tools ?? []) {
    registry.register(tool);
  }
  return registry;
}

// Soft gating: every tool is always
// sent to the API (tool definitions live in the cached prompt prefix), but an
// out-of-view EXECUTION is refused before the handler runs. Returns null when
// the block may execute (tool unknown/ungated, or the view matches the gate
// and the reference). The loop calls this per block with ONE snapshot of the
// live view and the turn's reference (the view the model was last told), so a
// nav tool changing the view mid-turn is seen by the very next check, and a
// move of the view's identity under the turn refuses every view-limited call
// until the user writes.
export function checkViewGate(
  block: { id: string; name: string; input: unknown },
  toolRegistry: ToolRegistry,
  live: GateView,
  reference: GateView | null,
): { result: ToolResult; errorItem: DisplayItem } | null {
  const availableIn = toolRegistry.getMetadata(block.name)?.availableIn;
  const decision = decideViewGate({ availableIn, live, reference });
  if (decision.kind === "admit") return null;
  const message = decision.message;
  return {
    result: {
      type: "tool_result",
      tool_use_id: block.id,
      content: message,
      is_error: true,
    },
    // Expected-failure display (the AIToolFailure treatment): the refusal is
    // model feedback, not an app bug — no stack, quiet styling.
    errorItem: {
      type: "tool_error",
      toolName: block.name,
      errorMessage: `Tool feedback: ${block.name}`,
      errorDetails: message,
      expected: true,
      toolInput: block.input,
    },
  };
}

// Consumer label callbacks run in the turn's extent — a throw must degrade
// to the fallback, never reject the loop (a rejection there escapes with no
// tool_result appended and the finally-only save persists a dangling
// tool_use) — and in the transcript's render, which a throw would break.
// A callback is typed by the input its tool's schema gives, so it is called
// with that input, and not at all where the schema refuses it; the parse
// sits inside the try, since a schema's transform can throw.
function safeLabel<TFallback extends string | undefined>(
  source: string | ((input: unknown) => string) | undefined,
  metadata: ToolUIMetadata | undefined,
  input: unknown,
  fallback: TFallback,
): string | TFallback {
  if (source === undefined || metadata === undefined) return fallback;
  if (typeof source === "string") return source;
  try {
    const parsed = parseStoredToolInput(metadata, input);
    return parsed ? source(parsed.input) : fallback;
  } catch (err) {
    console.error(
      "AI tool label threw, in its callback or its input schema's parse; using the default label. A label must never fail a turn.",
      err,
    );
    return fallback;
  }
}

// One label rule for every call's details: a tool_success item stores its
// label when it is built, and a tool display, which stores none, is
// labelled when it is drawn.
export function resolveSuccessMessage(
  metadata: ToolUIMetadata | undefined,
  toolName: string,
  input: unknown,
): string {
  return safeLabel(
    metadata?.successMessage ?? metadata?.completionMessage,
    metadata,
    input,
    `Tool success: ${toolName}`,
  );
}

export function resolveErrorMessage(
  metadata: ToolUIMetadata | undefined,
  toolName: string,
  input: unknown,
): string {
  return safeLabel(
    metadata?.errorMessage,
    metadata,
    input,
    `Tool feedback: ${toolName}`,
  );
}

// One call's in-progress card, from its complete input: the card a completed
// reply shows at the call's place, and the one the chat loop creates when the
// block of a call whose card awaits the user starts.
export function buildInProgressItem(
  block: { id: string; name: string; input: unknown },
  toolRegistry: ToolRegistry,
): DisplayItem {
  const metadata = toolRegistry.getMetadata(block.name);
  const label = safeLabel(
    metadata?.inProgressLabel,
    metadata,
    block.input,
    // Fall back to built-in tool labels
    SERVER_TOOL_LABELS[block.name],
  );

  return {
    type: "tool_in_progress" as const,
    toolUseId: block.id,
    toolName: block.name,
    toolInput: block.input,
    label,
  };
}

export async function processToolUse(
  block: ToolUseBlock,
  toolRegistry: ToolRegistry,
  // Live view accessor from the chat's controller, injected into the handler
  // at execution (undefined for a chat with no view controller). The
  // handler sees a snapshot: createAITool calls it once, at handler entry.
  getView: (() => unknown) | undefined,
  // The call's abort signal, which Stop aborts, as does, for a call run
  // ahead, the end of its reply that drops it; the handler gets it in its
  // context with the id of the call it answers.
  signal: AbortSignal,
  // The view the call runs in, the snapshot the gate admitted, stored with
  // its card.
  view: AIViewSnapshot | undefined,
  // The conversation's earlier calls, read from its cards before this one
  // runs.
  earlierCalls: readonly AIToolEarlierCall[],
): Promise<{ result: ToolResult; item: DisplayItem }> {
  const outcome = await runToolUse(
    block,
    toolRegistry,
    getView,
    signal,
    earlierCalls,
  );
  const metadata = toolRegistry.getMetadata(block.name);

  if ("error" in outcome) {
    const { error } = outcome;
    return {
      result: {
        type: "tool_result",
        tool_use_id: block.id,
        content: error.content,
        is_error: true,
      },
      item: {
        type: "tool_error",
        toolName: block.name,
        errorMessage: resolveErrorMessage(metadata, block.name, block.input),
        errorDetails: error.content,
        errorStack: error.fullError !== error.content
          ? error.fullError
          : undefined,
        expected: error.expected || undefined,
        toolInput: block.input,
      },
    };
  }

  if (metadata?.displayComponent) {
    const { item, content } = buildToolDisplay(
      block.name,
      block.input,
      view,
      outcome.run,
    );
    return {
      result: { type: "tool_result", tool_use_id: block.id, content },
      item,
    };
  }

  return {
    result: {
      type: "tool_result",
      tool_use_id: block.id,
      content: buildToolResultContent(outcome.run.output),
    },
    item: {
      type: "tool_success",
      toolName: block.name,
      toolInput: block.input,
      message: resolveSuccessMessage(metadata, block.name, block.input),
      result: outcome.run.output.text,
    },
  };
}

async function runToolUse(
  block: ToolUseBlock,
  toolRegistry: ToolRegistry,
  getView: (() => unknown) | undefined,
  signal: AbortSignal,
  earlierCalls: readonly AIToolEarlierCall[],
): Promise<ToolCallOutcome> {
  const toolWithMetadata = toolRegistry.get(block.name);
  if (!toolWithMetadata) {
    console.error(`Unknown tool: ${block.name}`);
    const errorMsg = `Unknown tool "${block.name}"`;
    return {
      error: { content: errorMsg, fullError: errorMsg, expected: false },
    };
  }
  try {
    return {
      run: await runAIToolWithView(
        toolWithMetadata.sdkTool,
        block.input,
        getView,
        { toolUseId: block.id, signal, earlierCalls },
      ),
    };
  } catch (error) {
    return { error: toolThrowToResultParts(error) };
  }
}

function assertNameNotReserved(
  reserved: ReadonlySet<string>,
  name: string,
): void {
  if (reserved.has(name)) {
    throw new Error(
      `Tool name "${name}" is reserved by a built-in tool of this chat, so the registered tool would never run. Rename the custom tool.`,
    );
  }
}
