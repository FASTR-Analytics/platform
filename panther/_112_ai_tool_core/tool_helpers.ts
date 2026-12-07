// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { buildAvailabilityHint, z } from "./deps.ts";
import type { Component, ToolResultContent, zType } from "./deps.ts";
import { AIToolFailure } from "./tool_failure.ts";
import {
  type AIToolOutput,
  type AIToolRun,
  buildToolResultContent,
  parseToolResultContent,
  resolveAIToolReturn,
} from "./tool_output.ts";
import type {
  AIViewRegistry,
  AIViewSnapshot,
  AIViewState,
  AIViewStateFor,
  AnyAIView,
} from "./view_types.ts";

export { AIToolFailure } from "./tool_failure.ts";

// What a call does. "write" drives approval policy
// (approvalPolicy.requireForKind, Feature 4). "read" is a promise: the call
// changes nothing a person or a later call can see beyond its own result and
// items, and a record of the read itself (a log line, a last-read time), and
// it is correct when its result goes unread. On it the chat runs a call while
// the reply that asks for it still streams, and drops its result and items
// when that reply is stopped or fails, and the MCP door sends it as
// readOnlyHint, on which a client runs the call out of order with others. A
// read whose card awaits the user sets awaitsUserAction, and so runs only
// once its reply has ended. "nav" moves the user's view.
export type AIToolKind = "read" | "write" | "nav";

////////////////////////////////////////////////////////////////////////////////
// TOOL APPROVAL (confirm-before-apply — Feature 4)
////////////////////////////////////////////////////////////////////////////////
//
// The lifecycle is panther-owned: propose a preview → show it → await the
// user's decision → commit or report declined. The tool declares the phases;
// the engine owns everything between them (card, decision ownership,
// view-exit auto-decline, outcome strings). The structural guarantee is the
// point: commit only exists inside a ProposalResult and panther only invokes
// it after an accepted decision — the mutation CANNOT run before consent as
// a matter of API shape. propose must be read-only by contract (same trust
// level as "handlers must throw, not catch").

export type ProposalPreview = {
  title: string;
  // Markdown, rendered through the chat's markdown pipeline.
  description?: string;
  // Structured field-level changes, rendered as a before → after list.
  changes?: { label: string; before?: string; after?: string }[];
  // Full-text diff, rendered as a two-pane block.
  diff?: { before: string; after: string };
  // "danger" styles the accept action (deletes).
  intent?: "default" | "danger";
  // Accept-button label ("Apply", "Delete", …); default is a t3 "Accept".
  confirmLabel?: string;
};

export type ProposalResult<TOutput> =
  // No-op detected — returned to the model as a NORMAL tool result; no
  // decision is requested and commit never exists.
  | { skip: string }
  // Validation failed in propose — is_error result with the expected-failure
  // display (same mapping as a thrown AIToolFailure); commit never exists.
  | { invalid: string }
  | {
    preview: ProposalPreview;
    // Runs ONLY after an accepted decision.
    commit: () => Promise<TOutput> | TOutput;
    // Optional data-staleness check, evaluated when an ACCEPT decision
    // arrives (view-exit staleness is engine-handled via availableIn).
    // false → resolved as declined-stale, commit never runs.
    stillValid?: () => boolean;
    // Replaces panther's built-in card/modal with the app's own UI for
    // reviewing the proposal (e.g. a diff staged inside an editor). The
    // engine renders nothing; it calls this and awaits the user's decision
    // (true = accept). Panther still owns serialization, timeline
    // recording, and outcome shaping — `preview` is still REQUIRED: it is
    // the timeline's decision record; this function is only the live UI.
    // The signal aborts when the engine resolves the decision externally
    // (view-exit auto-decline, Stop) — this UI MUST clean itself up on
    // abort; unmount luck is not a cleanup mechanism.
    customProposalUI?: (signal: AbortSignal) => Promise<boolean>;
  };

// Shared by both createAITool shapes; the view-typed variant only differs in
// propose's signature (see ViewAIToolApprovalConfig).
type ApprovalConfigCommon = {
  // "session" adds a "don't ask again in this conversation" checkbox to the
  // inline card; later calls short-circuit to auto_approved (propose still
  // runs, presentation is skipped, commit runs). Requires presentation
  // "inline" (construction throw — the modal has no checkbox affordance).
  // NOTE: a propose that returns a customProposalUI override never offers the
  // checkbox either (a custom presenter has no checkbox affordance), so a
  // session-mode tool that ALWAYS presents custom can never arm the
  // auto-approve — the flag only sets through the inline card.
  mode?: "always" | "session";
  presentation?: "inline" | "modal";
};

export type AIToolApprovalConfig<TInput, TOutput> = ApprovalConfigCommon & {
  // ctx carries the turn's AbortSignal so a long server-side propose can
  // cancel on Stop (the post-propose abort check remains the correctness
  // backstop).
  propose: (
    input: TInput,
    ctx: { signal: AbortSignal },
  ) => Promise<ProposalResult<TOutput>> | ProposalResult<TOutput>;
};

// The view-typed propose: same contract, plus the live view state the engine
// injects — narrowed to availableIn exactly like the handler's.
export type ViewAIToolApprovalConfig<
  TDefs extends Record<string, AnyAIView>,
  K extends keyof TDefs,
  TInput,
  TOutput,
> = ApprovalConfigCommon & {
  propose: (
    input: TInput,
    view: NoInfer<AIViewStateFor<TDefs, K>>,
    ctx: { signal: AbortSignal },
  ) => Promise<ProposalResult<TOutput>> | ProposalResult<TOutput>;
};

// Engine-facing erased shape stored on ToolUIMetadata (defaults resolved at
// construction).
export type ErasedApprovalConfig = {
  // The engine passes the live view state (undefined when the chat has no
  // view controller); the plain, view-less config shape drops it.
  propose: (
    input: unknown,
    view: unknown,
    ctx: { signal: AbortSignal },
  ) => Promise<ProposalResult<unknown>> | ProposalResult<unknown>;
  mode: "always" | "session";
  presentation: "inline" | "modal";
};

// App-level approval policy (AIChatConfig.approvalPolicy). When set,
// construction throws for any tool tagged kind "write" that has neither
// approval nor an exempt entry. requireKind closes the silent-bypass hole (a
// new write tool that simply omits kind): with both set, forgetting a flag
// means over-asking or a boot-time throw — never a silent mutation.
export type ApprovalPolicy = {
  requireForKind: "write";
  exempt?: string[];
  requireKind?: boolean;
};

export type ToolUIMetadata<TInput = unknown> = {
  // See AIToolDisplayProps. Erased in `structured`: the config types it by
  // the tool's outputSchema, and the transcript hands it over parsed.
  displayComponent?: Component<AIToolDisplayProps<TInput, unknown>>;

  // The tool's input schema, stored verbatim: a card's and an in-progress
  // card's stored input is parsed through it before either is drawn.
  inputSchema?: zType.ZodType;

  // toolUseId names the call the card is for: one tool instance can have
  // calls pending in several chats at once.
  inProgressComponent?: Component<{ input: TInput; toolUseId: string }>;

  inProgressLabel?: string | ((input: TInput) => string);

  completionMessage?: string | ((input: TInput) => string);

  successMessage?: string | ((input: TInput) => string);

  errorMessage?: string | ((input: TInput) => string);

  // View ids where this tool may EXECUTE (soft gating — the tool is always
  // sent to the API; out-of-view calls get a standardized is_error result
  // before the handler runs). Absent = available everywhere. Validated
  // against the configured view registry when the tool is registered.
  availableIn?: string[];

  kind?: AIToolKind;

  // See CreateAIToolConfigCommon.headless. Stored verbatim; read by the
  // headless-surface eligibility helper (getHeadlessCapability consumers).
  headless?: boolean;

  // See CreateAIToolConfigCommon.validation. Stored verbatim; read by
  // createMCPServer's every-tool-validates boot check.
  validation?: "internal";

  // See AIToolStructuredOutputConfig. Stored verbatim: resolveAIToolReturn
  // reads both on every surface, and the MCP surfaces list the schema
  // (tools/list outputSchema + structuredContent wrapping).
  outputSchema?: zType.ZodType;
  describeForModel?: (structured: unknown) => string | AIToolOutput;

  // Approval lifecycle (Feature 4), erased. Set by createAITool when the
  // tool config declares approval; the chat loop branches on it BEFORE
  // sdkTool.run (an approval tool's run() throws — it can only execute
  // inside the engine lifecycle).
  approval?: ErasedApprovalConfig;

  // True for tools whose in-progress state is an interactive card awaiting
  // the user (approval tools, ask_user_questions). A completed reply shows
  // such a call no card: its card is created at the call's place when its
  // block STARTS executing, so a click can never land before the handler
  // wires its resolver.
  awaitsUserAction?: boolean;

  // Engine-internal: the view REGISTRY this tool was typed against
  // (createAITool's `viewRegistry` field). Registration verifies the chat's
  // controller tracks the same registry — a tool typed against registry A
  // registered on a chat gating against registry B would pass the gate on a
  // coincidentally-matching id while its handler reads params/context of a
  // different shape. Inert data, so a second CONTROLLER over the same
  // registry is fine: handlers close over nothing, the engine injects the
  // bound controller's state. Never set by consumers.
  _viewRegistry?: unknown;

  // Engine-internal: this tool performs AI-driven navigation, so the chat
  // loop opens the controller's AI-navigation attribution window around its
  // execution (markAINavigation before and after) — the resulting
  // setView/clearView events are stamped origin "ai" and dropped from the
  // __navigation digest instead of reading as "User navigated". Set by
  // createNavigationTool. Never set by consumers.
  attributesNavigation?: boolean;
};

export type JsonValue =
  | string
  | number
  | boolean
  | null
  | JsonValue[]
  | { [key: string]: JsonValue };

// A serialized JSON Schema for an object. JSON-valued so it satisfies the
// MCP SDK's tools/list type without a cast; the Anthropic SDK's looser
// input_schema accepts it as is.
export type ObjectJsonSchema = {
  type: "object";
  properties?: Record<string, JsonValue>;
  required?: string[];
  additionalProperties: false;
};

// A call of the same conversation whose structured output the conversation
// keeps: in the chat, a card that kept one; in callAI, a call it ran.
export type AIToolEarlierCall = {
  toolName: string;
  input: unknown;
  structured: unknown;
};

// What a handler gets beside its input: the tool_use id the call answers; the
// call's abort signal, which Stop aborts first, and which the end of a reply
// that drops a call run ahead aborts; and the conversation's earlier calls,
// oldest first.
export type AIToolCallContext = {
  toolUseId: string;
  signal: AbortSignal;
  earlierCalls: readonly AIToolEarlierCall[];
};

let detachedCalls = 0;

// For a call no chat turn and no tool runner owns (an MCP client, a direct
// run()): a fresh id, a signal that never aborts, and no earlier calls.
export function detachedCallContext(): AIToolCallContext {
  detachedCalls += 1;
  return {
    toolUseId: `detached-${detachedCalls}`,
    signal: new AbortController().signal,
    earlierCalls: [],
  };
}

// The part of the context the SDK's tool runner passes as run()'s second
// argument (BetaToolRunner: `tool.run(input, { toolUse, toolUseBlock,
// signal })`) that panther reads: the call's id, callAI's signal, and the
// input the model sent, which callAI keeps with an earlier call.
export type SDKToolRunContext = {
  toolUse: { id: string; input?: unknown };
  signal?: AbortSignal | null;
};

// A run-only tool reads the call's context where the SDK's tool runner puts
// it.
function runContextOf(ctx: AIToolCallContext): SDKToolRunContext {
  return { toolUse: { id: ctx.toolUseId }, signal: ctx.signal };
}

// The runner's context carries no earlier calls: callAI hands a tool its
// earlier calls through runWithView.
export function resolveAIToolCallContext(
  context?: SDKToolRunContext,
): AIToolCallContext {
  return context
    ? {
      toolUseId: context.toolUse.id,
      signal: context.signal ?? new AbortController().signal,
      earlierCalls: [],
    }
    : detachedCallContext();
}

export type SDKTool<TInput = unknown> = {
  name: string;
  description: string;
  input_schema: ObjectJsonSchema;
  // SDK-shaped, and it stays that way: run()'s SECOND parameter belongs to
  // the SDK's tool runner, and its return is what that runner takes as the
  // tool_result's content. run() reads the call's id and signal from the
  // context and never puts anything of panther's there: an earlier revision
  // put the view accessor in that slot, and every callAI tool call died on
  // `getView is not a function` because the SDK's object is truthy. View
  // state gets its own method below instead of competing for this one.
  run: (
    input: TInput,
    context?: SDKToolRunContext,
  ) => Promise<ToolResultContent>;
  // The engines' execution path (runAIToolWithView): same work as run(),
  // plus the live view accessor the chat loop injects and the call's
  // context, returning the output itself with the handler's raw return
  // beside it for the MCP surface. Handlers receive a view SNAPSHOT
  // (getView() is called once, at handler entry), which is what the gate
  // guarantees: the check and the call are the same microtask. ctx is
  // required so a wrapper that forwards the call cannot drop it. Optional
  // because hand-constructed consumer tools only have run(). Never given to
  // the SDK.
  runWithView?: (
    input: TInput,
    getView: (() => unknown) | undefined,
    ctx: AIToolCallContext,
  ) => Promise<AIToolRun>;
  // Matches the SDK's BetaRunnableTool contract — the tool runner calls
  // parse() (when present) before run(). Optional so hand-constructed tools
  // in consumer apps keep compiling; createAITool always provides it.
  parse?: (content: unknown) => TInput;
};

// Runs a tool as the engines do. A tool built by hand has only run(), whose
// content is read back into an output.
export async function runAIToolWithView<TInput>(
  sdkTool: SDKTool<TInput>,
  input: TInput,
  getView: (() => unknown) | undefined,
  ctx: AIToolCallContext,
): Promise<AIToolRun> {
  return sdkTool.runWithView
    ? await sdkTool.runWithView(input, getView, ctx)
    : {
      output: parseToolResultContent(
        await sdkTool.run(input, runContextOf(ctx)),
      ),
    };
}

export type AIToolWithMetadata<TInput = unknown> = {
  sdkTool: SDKTool<TInput>;

  metadata: ToolUIMetadata<TInput>;
};

// TInput sits in a contravariant position (SDKTool.run's input), so
// AIToolWithMetadata<unknown> rejects every concrete tool. Collections of
// tools with different input types use this alias.
// deno-lint-ignore no-explicit-any
export type AnyAITool = AIToolWithMetadata<any>;

////////////////////////////////////////////////////////////////////////////////
// HEADLESS ELIGIBILITY (one concept, two surfaces)
////////////////////////////////////////////////////////////////////////////////
//
// Structural classification of a tool for surfaces with no view and no user
// (callAI, createMCPServer). ONE helper so the two surfaces can never drift —
// but the surfaces map the classification differently, and the divergence is
// deliberate: callAI rejects ALL approval tools (no user to ask), while an
// MCP server accepts plain-shape approval tools under an approval mode.
//
// Classification precedence mirrors callAI's historical per-tool throw order
// (availableIn → viewRegistry → approval) so swapping callAI onto the helper
// is behavior-identical; "nav" ranks below approval for the same reason
// (callAI never rejected nav tools, and an approval tool must classify as
// approval regardless of its kind).

export type HeadlessCapability =
  // No structural obstacle. Whether the closure is ACTUALLY browser-free is
  // the author's `headless` declaration, which the surface checks separately.
  | { kind: "ok" }
  // availableIn: the gate can never pass with no view. viewRegistry (without
  // availableIn): the handler/propose expects the injected live view state.
  | { kind: "view-bound"; via: "availableIn" | "viewRegistry" }
  // Confirm-before-apply with the plain propose(input, ctx) shape — usable
  // headlessly only by a surface that can drive the approval lifecycle.
  | { kind: "approval-plain" }
  // kind "nav": navigation needs a surface to navigate.
  | { kind: "nav" };

export function getHeadlessCapability(
  metadata: ToolUIMetadata<Any>,
): HeadlessCapability {
  if (metadata.availableIn) {
    return { kind: "view-bound", via: "availableIn" };
  }
  if (metadata._viewRegistry !== undefined) {
    return { kind: "view-bound", via: "viewRegistry" };
  }
  if (metadata.approval) {
    return { kind: "approval-plain" };
  }
  if (metadata.kind === "nav") {
    return { kind: "nav" };
  }
  return { kind: "ok" };
}

export type CreateAIToolConfigCommon<TInput> = {
  name: string;

  description: string;

  inputSchema: zType.ZodType<TInput>;

  // See ToolUIMetadata.inProgressComponent.
  inProgressComponent?: Component<{ input: TInput; toolUseId: string }>;

  inProgressLabel?: string | ((input: TInput) => string);

  completionMessage?: string | ((input: TInput) => string);

  successMessage?: string | ((input: TInput) => string);

  errorMessage?: string | ((input: TInput) => string);

  kind?: AIToolKind;

  // Declares that this tool's closure works with no browser, no view, and no
  // user present — the eligibility contract for headless surfaces (MCP,
  // callAI). Opt-in; absent = chat-only. A declaration, not an inference:
  // whether a handler's transitive graph is browser-free is knowledge only
  // the tool's author has, and panther cannot verify it — the flag is a
  // contract at the same trust level as "propose must be read-only".
  // Construction throws on structurally impossible combinations (availableIn,
  // kind "nav", view-typed approval); everything else is the author's word.
  headless?: boolean;

  // Declares that the tool's handler/propose closure itself validates input
  // and refuses invalid input safely — e.g. it dispatches into an ops
  // kernel that validates the SAME schema, refuses with a clean message,
  // and records the attempt in provenance. Effect: the pre-handler parse is
  // skipped everywhere (no sdkTool.parse, no parse inside run), so invalid
  // input REACHES the runner instead of being answered before any log can
  // see it — the panterra "every attempt is provenance" fix. A trust
  // declaration at the same level as `headless` (panther cannot verify the
  // runner validates); createMCPServer's every-tool-validates boot check
  // accepts it explicitly, never silently.
  validation?: "internal";
};

// What a tool's card is drawn from, each parsed when it is drawn: the call's
// input, through the tool's input schema; its structured output, through the
// tool's outputSchema; and the id and identity of the view the call ran in,
// stored with the card, so a card drawn again later shows the call's
// context, not whatever the component closes over now. `structured` is
// absent when the call returned none (no outputSchema, nothing returned, an
// approval's skip), when it was over TOOL_DISPLAY_LIMITS.MAX_STRUCTURED_CHARS,
// and when a stored one no longer parses; `view` on cards stored before the
// engine recorded it.
export type AIToolDisplayProps<TInput, TStructured> = {
  input: TInput;
  structured?: TStructured;
  view?: AIViewSnapshot;
};

// The output half of every createAITool shape. An outputSchema types what
// the handler and the commit return, the tool's structured output, which
// every surface carries as JSON: the MCP surfaces list the schema (wrapped,
// see mcp_server's wrapper rule) and send the value as structuredContent,
// and the card is drawn from it. describeForModel, which exists only beside
// it, makes what the model reads of that output in place of its JSON, on
// every surface alike.
type AIToolStructuredOutputConfig<TInput, TOutput> =
  | {
    outputSchema: zType.ZodType<TOutput>;
    describeForModel?: (structured: TOutput) => string | AIToolOutput;
    displayComponent?: Component<AIToolDisplayProps<TInput, TOutput>>;
  }
  | {
    outputSchema?: never;
    describeForModel?: never;
    displayComponent?: Component<AIToolDisplayProps<TInput, never>>;
  };

// Exactly one of handler / approval — enforced at the type level (the XOR
// union) and again at construction for erased callers. A tool either
// executes directly or goes through the confirm-before-apply lifecycle;
// there is no "handler with a confirm inside" (that convention is exactly
// what approval replaces).
//
// The plain shape: no view registry, so availableIn is unchecked strings
// (validated against the chat's registry at registration) and the handler
// takes (input, ctx).
export type CreateAIToolConfig<TInput, TOutput = string> =
  & CreateAIToolConfigCommon<TInput>
  & AIToolStructuredOutputConfig<TInput, TOutput>
  & {
    // See ToolUIMetadata.availableIn. Declare `viewRegistry` to have these
    // ids checked against the real registry at COMPILE time and to receive
    // the live view state in the handler.
    availableIn?: readonly string[];
    // Declared (as never) rather than absent, deliberately: excess-property
    // checking only fires on FRESH object literals, so a config assembled
    // via a spread or an intermediate const could otherwise carry
    // `viewRegistry` into this shape — and it is what buildAITool reads to decide
    // whether handler and propose take (input, view, ctx) or (input, ctx).
    // That mismatch puts the view state in the ctx slot at runtime. As a
    // declared property this is a plain assignability failure, which
    // freshness does not gate.
    viewRegistry?: never;
  }
  & (
    | {
      handler: (
        input: TInput,
        ctx: AIToolCallContext,
      ) => Promise<TOutput> | TOutput;
      approval?: never;
    }
    | {
      handler?: never;
      approval: AIToolApprovalConfig<TInput, TOutput>;
    }
  );

// The GATED view-typed shape: `viewRegistry` is the app's INERT view registry
// (the defineAIViews result — no state, nothing to close over), and it buys two
// things at compile time that no other arrangement does without an import
// per tool file or a global augmentation:
//
//   1. availableIn is constrained to the registry's real view ids — a typo
//      is a compile error, not a boot-time throw.
//   2. the handler (and approval.propose) receives the live view state
//      NARROWED to those ids, so view.params / view.context are typed per
//      view and mode-guard boilerplate becomes unwritable.
//
// The soundness invariant — a narrowed view is unwritable without a runtime
// gate — is enforced STRUCTURALLY, two ways that together cover every spelling:
//   - K lives ONLY here, and this shape REQUIRES availableIn. So pinning K
//     narrow (an explicit type argument, or a CreateViewAIToolConfig
//     annotation) forces availableIn along with it; omit it and the config
//     falls to the ungated shape (CreateUngatedViewAIToolConfig), which has no
//     K and hands the handler the full union.
//   - NoInfer on the view parameter blocks the remaining path: an annotated
//     handler param can no longer INFER K narrow while availableIn stays
//     absent.
export type CreateViewAIToolConfig<
  TDefs extends Record<string, AnyAIView>,
  K extends keyof TDefs,
  TInput,
  TOutput,
> =
  & CreateAIToolConfigCommon<TInput>
  & AIToolStructuredOutputConfig<TInput, TOutput>
  & {
    viewRegistry: AIViewRegistry<TDefs>;
    // REQUIRED on the gated shape (was optional). A narrowed handler view only
    // exists WITH a gate: the ungated shape below carries no K, so a subset
    // view cannot be expressed there. This closes the hole where an explicit
    // type argument (or a CreateViewAIToolConfig annotation) pinned K narrow
    // while availableIn stayed absent — a narrowed type with no runtime gate.
    availableIn: readonly K[];
  }
  & (
    | {
      handler: (
        input: TInput,
        view: NoInfer<AIViewStateFor<TDefs, K>>,
        ctx: AIToolCallContext,
      ) => Promise<TOutput> | TOutput;
      approval?: never;
    }
    | {
      handler?: never;
      approval: ViewAIToolApprovalConfig<TDefs, K, TInput, TOutput>;
    }
  );

// The ungated view-typed shape: `viewRegistry` present, NO availableIn, and no
// K type parameter. handler / approval.propose receive the FULL narrowable
// union (the "family guard" pattern — narrow by view.id at runtime). Split out
// from CreateViewAIToolConfig so the ungated path has no K to pin: with no K in
// scope, a handler typed for a subset of views is unwritable here, and the
// gated shape requires availableIn — so neither spelling can express a narrow
// view without a gate.
export type CreateUngatedViewAIToolConfig<
  TDefs extends Record<string, AnyAIView>,
  TInput,
  TOutput,
> =
  & CreateAIToolConfigCommon<TInput>
  & AIToolStructuredOutputConfig<TInput, TOutput>
  & {
    viewRegistry: AIViewRegistry<TDefs>;
    availableIn?: never;
  }
  & (
    | {
      handler: (
        input: TInput,
        view: NoInfer<AIViewState<TDefs>>,
        ctx: AIToolCallContext,
      ) => Promise<TOutput> | TOutput;
      approval?: never;
    }
    | {
      handler?: never;
      approval: ViewAIToolApprovalConfig<TDefs, keyof TDefs, TInput, TOutput>;
    }
  );

// Emitted with io: "input": .default() fields are optional on the wire and
// .transform() inputs are representable, where output io would list
// defaulted fields as required and cannot represent a transform.
// buildAITool refuses an open object, so every object on the wire carries
// additionalProperties: false and the wire says exactly what parse accepts:
// a closed object at every level. One known laxity: a z.preprocess
// field is advertised optional, so its fn must tolerate undefined or parse
// rejects what the wire allowed. These schemas also serve the MCP
// tools/list (_220), so any change ripples to MCP clients and must re-run
// the mcp rigs.
export function wireInputSchema(schema: zType.ZodType): JsonValue {
  return z.toJSONSchema(schema, { io: "input", reused: "ref" }) as JsonValue;
}

function asClosedRoot(jsonSchema: JsonValue): ObjectJsonSchema {
  if (
    typeof jsonSchema !== "object" || jsonSchema === null ||
    Array.isArray(jsonSchema) || jsonSchema.type !== "object" ||
    jsonSchema.additionalProperties !== false
  ) {
    throw new Error(
      `Zod schema must be a closed object at the root, but got ${
        JSON.stringify(jsonSchema)
      }`,
    );
  }

  return jsonSchema as ObjectJsonSchema;
}

// Keywords whose value is data, not a schema: a default or an example may
// hold a literal object that has `properties`.
const DATA_KEYWORDS = new Set(["default", "examples", "const", "enum"]);
// Keywords whose value maps a name to a schema: the names are data (a
// property may be called "default"), the values are schema positions.
const SCHEMA_MAP_KEYWORDS = new Set([
  "properties",
  "patternProperties",
  "$defs",
  "definitions",
  "dependentSchemas",
]);

export const CLOSED_INPUT_RULE =
  "Every object in a tool input is z.strictObject; a key free by intent is a z.record.";

// The path of the first open object in a wire schema, or null: an object
// node that has `properties` and lacks `additionalProperties: false`, so it
// accepts a misspelled key beside its declared ones. z.object, z.looseObject
// and .catchall(<schema>) emit one; a z.record emits no `properties` and is
// not one.
export function findOpenObjectPath(schema: JsonValue): string | null {
  return findOpenObjectPathFrom(schema, "$");
}

function findOpenObjectPathFrom(node: JsonValue, path: string): string | null {
  if (Array.isArray(node)) {
    for (const [i, item] of node.entries()) {
      const hit = findOpenObjectPathFrom(item, `${path}[${i}]`);
      if (hit !== null) {
        return hit;
      }
    }
    return null;
  }
  if (node === null || typeof node !== "object") {
    return null;
  }
  if ("properties" in node && node.additionalProperties !== false) {
    return path;
  }
  for (const [key, value] of Object.entries(node)) {
    if (DATA_KEYWORDS.has(key)) {
      continue;
    }
    if (
      SCHEMA_MAP_KEYWORDS.has(key) && value !== null &&
      typeof value === "object" && !Array.isArray(value)
    ) {
      for (const [name, sub] of Object.entries(value)) {
        const hit = findOpenObjectPathFrom(sub, `${path}.${key}.${name}`);
        if (hit !== null) {
          return hit;
        }
      }
      continue;
    }
    const hit = findOpenObjectPathFrom(value, `${path}.${key}`);
    if (hit !== null) {
      return hit;
    }
  }
  return null;
}

export function parseToolInput<TInput>(
  schema: zType.ZodType<TInput>,
  input: unknown,
): TInput {
  try {
    return schema.parse(input) as TInput;
  } catch (e) {
    if (e instanceof z.ZodError) {
      throw new AIToolFailure(`Invalid input:\n${z.prettifyError(e)}`);
    }
    throw e;
  }
}

// The erased config buildAITool works in: both public shapes reduced to
// "optional registry, optional availableIn, handler/propose that may take
// the injected view". Engine-internal — consumers reach it only through the
// two createAITool overloads, which is why the internal-only
// _liveViewAccessor escape hatch can live here and nowhere in the public
// surface.
// deno-lint-ignore no-explicit-any
type Any = any;
type ErasedCreateAIToolConfig =
  & CreateAIToolConfigCommon<Any>
  & {
    viewRegistry?: AIViewRegistry<Record<string, AnyAIView>>;
    availableIn?: readonly PropertyKey[];
    outputSchema?: zType.ZodType;
    describeForModel?: (structured: Any) => Any;
    displayComponent?: Component<Any>;
    handler?: (input: Any, viewOrCtx: Any, ctx?: Any) => Any;
    // createNavigationTool only: pass the live view ACCESSOR to the handler
    // instead of an entry-time snapshot. The navigation tool must read the
    // view AFTER its routing callback settles; every other handler wants the
    // snapshot the gate check guarantees.
    _liveViewAccessor?: boolean;
    approval?: {
      // The plain shape's propose reads the second slot as ctx;
      // `viewRegistry` is
      // the discriminator that decides which it is (see the wrapper below).
      propose: (input: Any, viewOrCtx: Any, ctx?: Any) => Any;
      mode?: "always" | "session";
      presentation?: "inline" | "modal";
    };
  };

// View-typed, in two overloads by gate. `viewRegistry` is the discriminator
// against the plain overload; `availableIn`'s presence discriminates gated
// (K narrows) from ungated (full union). The split is the gate-soundness fix:
//   - GATED carries K and REQUIRES availableIn, so a narrowed handler view
//     always has a gate behind it.
//   - UNGATED carries NO K, so a subset view is unexpressible — the only
//     handler type available is the full union.
// An explicit type argument that pins K narrow (createAITool<D, In, Out, "v">)
// therefore only matches the gated overload, which then demands availableIn;
// omit it and no overload matches (the ungated one has fewer type params).
export function createAITool<
  TDefs extends Record<string, AnyAIView>,
  TInput,
  TOutput = string,
  K extends keyof TDefs = keyof TDefs,
>(
  config: CreateViewAIToolConfig<TDefs, K, TInput, TOutput>,
): AIToolWithMetadata<TInput>;
export function createAITool<
  TDefs extends Record<string, AnyAIView>,
  TInput,
  TOutput = string,
>(
  config: CreateUngatedViewAIToolConfig<TDefs, TInput, TOutput>,
): AIToolWithMetadata<TInput>;
export function createAITool<TInput, TOutput = string>(
  config: CreateAIToolConfig<TInput, TOutput>,
): AIToolWithMetadata<TInput>;
export function createAITool<TInput>(
  config: ErasedCreateAIToolConfig,
): AIToolWithMetadata<TInput> {
  return buildAITool(config);
}

// The single construction path. createNavigationTool calls this directly:
// its handler takes the live view ACCESSOR, a shape no public overload
// describes (and none should).
export function buildAITool<TInput>(
  config: ErasedCreateAIToolConfig,
): AIToolWithMetadata<TInput> {
  const wire = wireInputSchema(config.inputSchema);
  const openPath = findOpenObjectPath(wire);
  if (openPath !== null) {
    throw new Error(
      `createAITool("${config.name}"): input schema leaves extra keys undeclared at ${openPath}. ${CLOSED_INPUT_RULE}`,
    );
  }
  const inputSchema = asClosedRoot(wire);
  if (config.availableIn !== undefined && config.availableIn.length === 0) {
    throw new Error(
      `createAITool("${config.name}"): availableIn is empty — the tool would be executable nowhere. Omit the field for an everywhere-available tool.`,
    );
  }
  // String coercion: numeric-looking registry keys would otherwise be stored
  // as numbers and mismatch the registry's Object.keys strings at bind/gate
  // time.
  const availableIn = config.availableIn?.map((id) => String(id));
  // Compile-time typing is the primary guard when `viewRegistry` is declared;
  // this runtime check covers erased/any-typed callers. (A tool without it
  // is checked against the chat's registry at registration instead — the
  // only place its ids can be known.)
  if (config.viewRegistry && availableIn) {
    for (const id of availableIn) {
      if (!config.viewRegistry._defs[id]) {
        throw new Error(
          `createAITool("${config.name}"): availableIn references view id "${id}", which is not in the viewRegistry passed to this tool.`,
        );
      }
    }
  }
  // Runtime XOR backstop for erased/JS callers (the union type is the
  // compile-time guard).
  const hasHandler = typeof config.handler === "function";
  const hasApproval = config.approval !== undefined;
  if (hasHandler === hasApproval) {
    throw new Error(
      `createAITool("${config.name}"): exactly one of handler or approval must be set — a tool either executes directly or goes through the confirm-before-apply lifecycle.`,
    );
  }
  if (
    config.describeForModel !== undefined && config.outputSchema === undefined
  ) {
    throw new Error(
      `createAITool("${config.name}"): describeForModel needs an outputSchema: it makes what the model reads of the structured output the schema describes.`,
    );
  }
  if (config.outputSchema !== undefined) {
    try {
      z.toJSONSchema(config.outputSchema, { io: "output" });
    } catch (e) {
      throw new Error(
        `createAITool("${config.name}"): outputSchema cannot be stated as JSON Schema (${
          e instanceof Error ? e.message : String(e)
        }). The structured output reaches every surface as JSON, so its schema holds no transform, date or bigint.`,
      );
    }
  }
  // `viewRegistry` decides the shape of handler and propose: view-typed tools
  // receive (input, view, ctx), plain ones (input, ctx). The engine always
  // has both to hand, so the split is a declaration read, never arity
  // sniffing.
  const takesView = config.viewRegistry !== undefined;
  const approvalMeta: ErasedApprovalConfig | undefined = config.approval
    ? {
      propose: (
        input: unknown,
        view: unknown,
        ctx: { signal: AbortSignal },
      ) =>
        takesView
          ? config.approval!.propose(input as TInput, view, ctx)
          : config.approval!.propose(input as TInput, ctx),
      mode: config.approval.mode ?? "always",
      presentation: config.approval.presentation ?? "inline",
    }
    : undefined;
  if (
    approvalMeta && approvalMeta.mode === "session" &&
    approvalMeta.presentation === "modal"
  ) {
    throw new Error(
      `createAITool("${config.name}"): approval mode "session" requires presentation "inline" — the modal dialog has no "don't ask again" affordance.`,
    );
  }
  // headless construction invariants: throw on combinations that are
  // structurally impossible with no view and no user — same philosophy as the
  // empty-availableIn / session×modal throws (a bad
  // combination fails boot, never a live call). `viewRegistry` presence alone
  // is deliberately NOT a disqualifier: aiToolFactory stamps it on every tool
  // it builds, gated or not, and an ungated view-typed handler may never
  // touch the view at all — the runtime poison-view guard covers that half of
  // the contract.
  if (config.headless) {
    if (availableIn) {
      throw new Error(
        `createAITool("${config.name}"): headless: true cannot combine with availableIn — a view gate can never be satisfied with no view, so the tool would be refused on every headless call. Take explicit ids as input instead of gating on a view, or drop headless.`,
      );
    }
    if (config.kind === "nav") {
      throw new Error(
        `createAITool("${config.name}"): headless: true cannot combine with kind "nav" — navigation is meaningless with no surface.`,
      );
    }
    if (approvalMeta && takesView) {
      throw new Error(
        `createAITool("${config.name}"): headless: true cannot combine with view-typed approval — a propose that receives the live view closes over editor state no headless surface can supply. Use the plain createAITool shape (propose(input, ctx)) for a headless approval tool.`,
      );
    }
  }

  // Static availability hint: the cheapest cache-stable channel to the model
  // (per-tool, byte-stable across navigation) — it learns the view map from
  // the tool definitions it reads when choosing tools, before its first
  // refusal. Derived from declared metadata, no opt-out (like the gate
  // message).
  const description = availableIn
    ? `${config.description}\n\n${buildAvailabilityHint(availableIn)}`
    : config.description;

  // One implementation, two entry points: run() for the SDK's tool runner,
  // and runWithView() for the chat loop and the MCP surface (input, the live
  // view accessor and the call's context).
  const execute = async (
    input: TInput,
    getView: (() => unknown) | undefined,
    ctx: AIToolCallContext,
  ): Promise<AIToolRun> => {
    // An approval tool never executes here: every sanctioned lifecycle
    // (createAIChat's chat loop, createMCPServer's approval driver) branches
    // on metadata.approval BEFORE run()/runWithView and drives propose →
    // decision → commit itself; every other execution path (processToolUses
    // fallback, direct calls) has no user to ask — fail loud instead of
    // silently mutating.
    if (approvalMeta) {
      throw new Error(
        `Tool "${config.name}" requires user approval and can only execute inside an approval lifecycle (createAIChat's chat loop or createMCPServer's approval driver).`,
      );
    }
    // Validate here too (the manual chat loop calls run() directly without
    // going through parse()) — unless the tool declares internal
    // validation, where the RUNNER owns refusal and logging and must see
    // the raw input.
    const validated = config.validation === "internal"
      ? input
      : parseToolInput(config.inputSchema, input);
    const result = await Promise.resolve(
      takesView
        ? config.handler!(
          validated,
          config._liveViewAccessor ? getView : getView?.(),
          ctx,
        )
        : config.handler!(validated, ctx),
    );
    return resolveAIToolReturn(result, config);
  };

  const sdkTool: SDKTool<TInput> = {
    name: config.name,
    description,
    input_schema: inputSchema,
    run: async (input: TInput, context?: SDKToolRunContext) =>
      buildToolResultContent(
        (await execute(input, undefined, resolveAIToolCallContext(context)))
          .output,
      ),
    runWithView: execute,
  };
  if (config.validation !== "internal") {
    // Every driver already tolerates absent parse (`parse ? parse(x) : x`),
    // so omitting it — not stubbing it with identity — is what routes raw
    // input to an internally-validating runner without lying about a parse
    // that never checks anything.
    sdkTool.parse = (content: unknown) =>
      parseToolInput(config.inputSchema, content);
  }

  const metadata: ToolUIMetadata<TInput> = {
    displayComponent: config.displayComponent,
    inputSchema: config.inputSchema,
    inProgressComponent: config.inProgressComponent,
    inProgressLabel: config.inProgressLabel,
    completionMessage: config.completionMessage,
    successMessage: config.successMessage,
    errorMessage: config.errorMessage,
    availableIn,
    kind: config.kind,
    headless: config.headless,
    validation: config.validation,
    outputSchema: config.outputSchema,
    describeForModel: config.describeForModel,
    approval: approvalMeta,
    awaitsUserAction: approvalMeta ? true : undefined,
    _viewRegistry: config.viewRegistry,
  };

  return {
    sdkTool,
    metadata,
  };
}

// Partial application of createAITool over one app's view registry: the app
// names its registry ONCE and every tool file calls the bound function with
// no `viewRegistry` line and no registry import.
//
//   // app, once, next to the registry:
//   export const createProjectAITool = aiToolFactory(projectAIViews);
//
//   // every tool file:
//   createProjectAITool({ name, availableIn: ["editing_report"], handler });
//
// This is sugar, not a second way to build a tool: it forwards to
// createAITool and every compile-time property survives the wrapper —
// availableIn is still checked against the registry, the handler/propose
// view is still narrowed to availableIn, and a narrowed view with no gate is
// still unwritable (all pinned in tests_ai/tool_types_test.ts). The returned
// function carries the SAME gated/ungated overload pair as createAITool, so
// the gate-soundness split holds through partial application: an explicit K
// (mk<In, Out, "v">) matches only the gated overload, which requires
// availableIn. The trade for that soundness is diagnostics — an unassignable
// property now fails overload resolution and reports on the call rather than
// the property.
//
// The config drops `viewRegistry` from each arm of the shape's unions
// (handler or approval, an outputSchema or none) on its own: a plain Omit<>
// over the union keeps only one object with every member optional, which
// would let a call give both a handler and an approval, or describeForModel
// with no outputSchema. The internal forward to buildAITool, whose erased
// config holds every arm at once, needs the assertion.
type OmitFromEach<T, K extends PropertyKey> = T extends unknown ? Omit<T, K>
  : never;

type ViewAIToolFactory<TDefs extends Record<string, AnyAIView>> = {
  <TInput, TOutput = string, K extends keyof TDefs = keyof TDefs>(
    config: OmitFromEach<
      CreateViewAIToolConfig<TDefs, K, TInput, TOutput>,
      "viewRegistry"
    >,
  ): AIToolWithMetadata<TInput>;
  <TInput, TOutput = string>(
    config: OmitFromEach<
      CreateUngatedViewAIToolConfig<TDefs, TInput, TOutput>,
      "viewRegistry"
    >,
  ): AIToolWithMetadata<TInput>;
};

export function aiToolFactory<TDefs extends Record<string, AnyAIView>>(
  viewRegistry: AIViewRegistry<TDefs>,
): ViewAIToolFactory<TDefs> {
  const make = <TInput>(
    config: Omit<ErasedCreateAIToolConfig, "viewRegistry">,
  ): AIToolWithMetadata<TInput> =>
    buildAITool({ ...config, viewRegistry } as ErasedCreateAIToolConfig);
  return make as ViewAIToolFactory<TDefs>;
}
