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
import type { DisplayItem } from "./types.ts";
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
  | { block: ToolUseBlock; run: AIToolRun }
  | {
    block: ToolUseBlock;
    error: { content: string; fullError: string; expected: boolean };
  };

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

  // Called by createAIChat before tools register, so both construction-time
  // registration and post-construction register() calls run the same
  // availableIn validation (a bad tool fails the app's boot or its smoke
  // test, never a live conversation).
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

  // Same contract as bindViewController: bound before registration by
  // createAIChat/validateAIChatConfig, and re-validated on every dynamic
  // register() — a write tool without approval can never slip in after boot.
  bindApprovalPolicy(policy: ApprovalPolicy | null): void {
    this.boundPolicy = policy;
    for (const tool of this.tools.values()) {
      this.validateApprovalPolicy(tool);
    }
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
function safeLabel<TFallback extends string | undefined>(
  source: string | ((input: unknown) => string) | undefined,
  input: unknown,
  fallback: TFallback,
): string | TFallback {
  if (source === undefined) return fallback;
  if (typeof source === "string") return source;
  try {
    return source(input);
  } catch (err) {
    console.error(
      "AI tool label callback threw; using the default label. A label callback must never fail a turn.",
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
    input,
    `Tool success: ${toolName}`,
  );
}

export function resolveErrorMessage(
  metadata: ToolUIMetadata | undefined,
  toolName: string,
  input: unknown,
): string {
  return safeLabel(metadata?.errorMessage, input, `Tool feedback: ${toolName}`);
}

// One block's in-progress item. Used by getInProgressItems for the upfront
// batch and by the chat loop for awaitsUserAction tools at block start.
export function buildInProgressItem(
  block: { id: string; name: string; input: unknown },
  toolRegistry: ToolRegistry,
): DisplayItem {
  const metadata = toolRegistry.getMetadata(block.name);
  const label = safeLabel(
    metadata?.inProgressLabel,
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

export function getInProgressItems(
  content: ContentBlock[],
  toolRegistry: ToolRegistry,
): DisplayItem[] {
  const toolUseBlocks = content.filter(
    (block): block is ContentBlock & { type: "tool_use" } =>
      block.type === "tool_use",
  );

  return toolUseBlocks
    // awaitsUserAction tools (approval, ask_user_questions) are excluded
    // from the upfront batch: their card is created when their block STARTS
    // executing, so an interactive card never renders before its resolver
    // is wired and never shows alongside a generic spinner.
    .filter((block) =>
      toolRegistry.getMetadata(block.name)?.awaitsUserAction !== true
    )
    .map((block) => buildInProgressItem(block, toolRegistry));
}

export async function processToolUses(
  content: ContentBlock[],
  toolRegistry: ToolRegistry,
  // Live view accessor from the chat's controller, injected into every
  // handler at execution (undefined for a chat with no view controller).
  // Handlers see a snapshot: createAITool calls it once, at handler entry.
  getView: (() => unknown) | undefined,
  // The turn's abort signal, which Stop aborts; each handler gets it in its
  // context with the id of the call it answers.
  signal: AbortSignal,
  // The view the calls run in, the snapshot the gate admitted, stored with
  // each card.
  view: AIViewSnapshot | undefined,
  // The conversation's earlier calls, read from its cards before these run.
  earlierCalls: readonly AIToolEarlierCall[],
): Promise<{
  results: ToolResult[];
  errorItems: DisplayItem[];
  successItems: DisplayItem[];
  displayItems: DisplayItem[];
}> {
  const toolUseBlocks = content.filter(
    (block): block is ToolUseBlock => block.type === "tool_use",
  );

  const outcomes = await Promise.all(
    toolUseBlocks.map(async (block): Promise<ToolCallOutcome> => {
      const toolWithMetadata = toolRegistry.get(block.name);

      if (!toolWithMetadata) {
        console.error(`Unknown tool: ${block.name}`);
        const errorMsg = `Unknown tool "${block.name}"`;
        return {
          block,
          error: { content: errorMsg, fullError: errorMsg, expected: false },
        };
      }

      try {
        const run = await runAIToolWithView(
          toolWithMetadata.sdkTool,
          block.input,
          getView,
          { toolUseId: block.id, signal, earlierCalls },
        );
        return { block, run };
      } catch (error) {
        return { block, error: toolThrowToResultParts(error) };
      }
    }),
  );

  // A call whose tool draws a card adds it, and its result is the card's
  // content, which ends with the bound's notice when there is one.
  const displays = outcomes.map((outcome) =>
    "run" in outcome &&
      toolRegistry.getMetadata(outcome.block.name)?.displayComponent
      ? buildToolDisplay(
        outcome.block.name,
        outcome.block.input,
        view,
        outcome.run,
      )
      : null
  );

  const results: ToolResult[] = outcomes.map((outcome, i) =>
    "run" in outcome
      ? {
        type: "tool_result",
        tool_use_id: outcome.block.id,
        content: displays[i]?.content ??
          buildToolResultContent(outcome.run.output),
      }
      : {
        type: "tool_result",
        tool_use_id: outcome.block.id,
        content: outcome.error.content,
        is_error: true,
      }
  );

  const errorItems: DisplayItem[] = outcomes.flatMap((outcome) => {
    if ("run" in outcome) {
      return [];
    }
    const { block, error } = outcome;
    return [{
      type: "tool_error" as const,
      toolName: block.name,
      errorMessage: resolveErrorMessage(
        toolRegistry.getMetadata(block.name),
        block.name,
        block.input,
      ),
      errorDetails: error.content,
      errorStack: error.fullError !== error.content
        ? error.fullError
        : undefined,
      expected: error.expected || undefined,
      toolInput: block.input,
    }];
  });

  const successItems: DisplayItem[] = outcomes.flatMap((outcome) => {
    if (!("run" in outcome)) {
      return [];
    }
    const { block, run } = outcome;
    const metadata = toolRegistry.getMetadata(block.name);
    if (metadata?.displayComponent) {
      return [];
    }
    return [{
      type: "tool_success" as const,
      toolName: block.name,
      toolInput: block.input,
      message: resolveSuccessMessage(metadata, block.name, block.input),
      result: run.output.text,
    }];
  });

  return {
    results,
    errorItems,
    successItems,
    displayItems: displays.flatMap((display) => display ? [display.item] : []),
  };
}
