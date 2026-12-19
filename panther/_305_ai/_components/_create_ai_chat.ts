// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  batch,
  createContext,
  createEffect,
  createMemo,
  useContext,
} from "solid-js";
import { Anthropic } from "../deps.ts";
import type {
  AnthropicModel,
  AnthropicModelConfig,
  ContentBlock,
  DocumentContentBlock,
  EphemeralSection,
  MessageParam,
  SystemParam,
  UserMessageParam,
} from "../deps.ts";
import {
  APPROVAL_DECLINED_MESSAGE,
  APPROVAL_STALE_MESSAGE,
  assembleTurnSections,
  BETA_HEADERS,
  buildApprovalViewExitMessage,
  buildCancelledToolResults,
  buildToolResultUserMessage,
  clampMaxOutputTokens,
  classifyTurnContinuation,
  decideViewGate,
  EMPTY_REPLY_PLACEHOLDER,
  getUserFacingAIErrorMessage,
  hashRequestPrefix,
  keepsCallsRunAhead,
  limitToolResultImages,
  openConfirm,
  reconcileRequestPrefix,
  releaseImages,
  releaseUnansweredCarriers,
  renderOutgoingMessages,
  repairStrandedToolUse,
  resolveBetas,
  resolveBuiltInTools,
  resolveContextManagement,
  resolveModelConfig,
  resolveOutputConfig,
  resolveThinkingConfig,
  RETIRED_MODEL_IDS,
  sanitizePersistedSettings,
  selectTurnSections,
  shapeCachedPayload,
  STOPPED_REPLY_PLACEHOLDER,
  trimUnansweredServerToolUse,
} from "../deps.ts";
import {
  clearConversationStore,
  getOrCreateConversationStore,
} from "../_core/conversation_store.ts";
import type {
  ActiveTurn,
  CallOutcome,
  ConversationStore,
  PendingDecisionOutcome,
} from "../_core/conversation_store.ts";
import type { AIViewSnapshot, GateView } from "../deps.ts";
import { saveConversation } from "../_core/persistence.ts";
import {
  getDisplayItemsFromMessage,
  getEarlierCalls,
  getReplyParts,
  getStreamingDisplayItems,
  type InProgressCardLookup,
  joinReplyParts,
  placeCallItems,
  type ProvisionalCardLookup,
  type ReplyItems,
  type ReplyPart,
} from "../_core/display_items.ts";
import { SERVER_TOOL_LABELS } from "../deps.ts";
import {
  buildInProgressItem,
  buildToolDisplay,
  checkViewGate,
  processToolUses,
  resolveErrorMessage,
  resolveSuccessMessage,
  ToolRegistry,
  type ToolResult,
} from "../_core/tool_engine.ts";
import {
  AIToolFailure,
  buildToolResultContent,
  resolveAIToolReturn,
  toolThrowToResultParts,
} from "../deps.ts";
import type {
  AIToolWithMetadata,
  ProposalResult,
  ToolResultContent,
  ToolUIMetadata,
} from "../deps.ts";
import { ProposalPreviewBody } from "./_renderers/approval.tsx";
import type { AIChatConfig, DisplayItem } from "../_core/types.ts";
import { resolveMaxTurnContinuations } from "../_core/validate_config.ts";
import type { AIChatSettingsValues } from "./ai_chat_settings_panel.tsx";
import { ConversationsContext } from "./use_conversations.ts";

const SETTINGS_KEY_PREFIX = "panther-ai-settings";

// Turn-flow decision logic (ephemeral-section wire rendering, stop-reason
// classification, cancelled-tool-result synthesis, error classification)
// lives in _110_ai_types/turn_logic.ts as pure functions, covered by
// tests/ai_turn_logic_test.ts. Ephemeral context is typed DATA on the stored
// turn (ephemeralSections, attached at turn creation); the wire format is
// derived per request by renderOutgoingMessages and never parsed back.

// Prompt-cache breakpoint placement lives in _110_ai_types/request_shaping.ts
// (shapeCachedPayload) — it strips any breakpoints persisted in history by
// older library versions and places a bounded set on the outgoing payload
// only. Covered by tests/ai_request_shaping_test.ts.

// Turn ownership: the in-flight turn is an ActiveTurn record on the
// CONVERSATION STORE (one turn per conversation, engine-enforced), claimed
// synchronously at send time and threaded as a parameter through the whole
// loop — every read/write in the turn's extent targets turn.store, never the
// live store() memo, so a turn started in conversation A finishes in
// conversation A regardless of what is active. createAIChat instances are
// per-mount subscriptions; instance disposal is inert (a detached turn keeps
// running into its pinned store). A send while the conversation's turn is
// active ENQUEUES behind it. Stop aborts the turn's controller and the tool
// loop races handler awaits against the signal, so Stop always releases the
// conversation — even under a never-resolving handler.

function viewSnapshotOf(
  view: GateView | undefined,
): AIViewSnapshot | undefined {
  if (!view) return undefined;
  return view.identity
    ? { id: view.id, identity: view.identity }
    : { id: view.id };
}

// A whitespace-only text is dropped wherever a text enters the engine: it
// would reach the wire as an empty block, or, with sections, as a message of
// context alone that the user never wrote.
function isBlank(text: string): boolean {
  return text.trim() === "";
}

function loadSettings(key: string): AIChatSettingsValues | undefined {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return undefined;
    return JSON.parse(raw) as AIChatSettingsValues;
  } catch {
    return undefined;
  }
}

function saveSettings(key: string, values: AIChatSettingsValues) {
  try {
    localStorage.setItem(key, JSON.stringify(values));
  } catch {
    // storage full or unavailable
  }
}

type TurnTool =
  | AIToolWithMetadata["sdkTool"]
  | ReturnType<typeof resolveBuiltInTools>[number];

// The model, system text and tools a turn reads once after the store's
// hydration, so every request of the turn sends one prefix (the built-in
// web tool variants and their beta header are tied to the model, so a model
// switched mid-turn through updateConfig takes effect at the next turn),
// with the names of the tools whose results tool result clearing may clear.
type TurnPrefix = {
  model: AnthropicModel;
  system: SystemParam;
  tools: TurnTool[];
  clearableToolNames: string[];
};

// Type for tool_use blocks from SDK responses
type ToolUseBlock = {
  type: "tool_use";
  id: string;
  name: string;
  input: unknown;
};

function toolUseBlocksOf(content: ContentBlock[]): ToolUseBlock[] {
  return content.filter((block): block is ToolUseBlock =>
    block.type === "tool_use"
  );
}

// A call's items among the completed items: every write places them at the
// call's place, so they replace one another there.
type CallItems = {
  set(items: DisplayItem[]): void;
  add(items: DisplayItem[]): void;
  remove(item: DisplayItem): void;
};

// A reply's items among the completed items. Its blocks join as they are
// known whole, in content order, a run at a time: those up to each call taken
// up to run ahead, as far as its in-progress card, and at the reply's end the
// rest, so a card joins once and never moves. The streaming list holds the
// items of the blocks after those that have joined.
type ReplyItemsJoin = {
  joinedBlockCount(): number;
  join(
    content: ContentBlock[],
    end: number,
    inProgressCard: InProgressCardLookup,
  ): void;
  callItems(toolUseId: string): CallItems;
  // The calls' items leave, and every later write of theirs writes nothing.
  dropCalls(): void;
  // Every item of the reply leaves, and every later write of its calls'
  // writes nothing.
  remove(): void;
};

const ABANDONED: CallOutcome = { aborted: true };

const CANCELLED_BY_USER = "Tool execution cancelled by user";

// Would this block's input survive the tool's own schema? Used to decide
// whether a navigation tool's attribution window should open at all — a
// call the handler will never see must not stamp the user's next move as
// AI-origin. The real validation still happens inside execution; this is a
// cheap, side-effect-free preview of it (parse is pure).
function parsesCleanly(
  tool: AIToolWithMetadata,
  input: unknown,
): boolean {
  if (!tool.sdkTool.parse) return true;
  try {
    tool.sdkTool.parse(input);
    return true;
  } catch {
    return false;
  }
}

// Race a handler await against its call's signal. On abort the engine stops
// waiting: the loop answers the call as cancelled, and a call run ahead that
// its reply's end drops answers nothing. The abandoned handler's late
// resolution is discarded (its side effects may still land, the same class as
// any post-Stop side effect). This is what guarantees Stop always finalizes
// the turn.
function raceAbort<T>(
  signal: AbortSignal,
  promise: Promise<T>,
): Promise<{ aborted: true } | { aborted: false; value: T }> {
  if (signal.aborted) {
    return Promise.resolve({ aborted: true });
  }
  return new Promise((resolve, reject) => {
    const onAbort = () => resolve({ aborted: true });
    signal.addEventListener("abort", onAbort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener("abort", onAbort);
        resolve({ aborted: false, value });
      },
      (err) => {
        signal.removeEventListener("abort", onAbort);
        reject(err);
      },
    );
  });
}

// An item equal to the one at its position keeps that object, so a delta
// re-renders only the slot of the block it extends, and an event that changes
// nothing shown writes nothing.
function reuseUnchanged(
  previous: DisplayItem[],
  next: DisplayItem[],
): DisplayItem[] {
  const merged = next.map((item, i) =>
    sameFields(previous[i], item) ? previous[i] : item
  );
  const unchanged = merged.length === previous.length &&
    merged.every((item, i) => item === previous[i]);
  return unchanged ? previous : merged;
}

function sameFields(a: DisplayItem | undefined, b: DisplayItem): boolean {
  if (!a) return false;
  const aFields = Object.entries(a);
  const bFields = Object.entries(b);
  return aFields.length === bFields.length &&
    aFields.every(([key, value], i) =>
      bFields[i][0] === key && bFields[i][1] === value
    );
}

export const AIChatConfigContext = createContext<AIChatConfig>();

export function createAIChat(configOverride?: Partial<AIChatConfig>) {
  const contextConfig = useContext(AIChatConfigContext);
  const configMaybe = configOverride
    ? { ...contextConfig, ...configOverride }
    : contextConfig;

  if (!configMaybe || !configMaybe.sdkClient) {
    throw new Error(
      "createAIChat requires sdkClient. Either pass it directly or use AIChatProvider.",
    );
  }

  const config = configMaybe as
    & Required<
      Pick<AIChatConfig, "sdkClient">
    >
    & AIChatConfig;

  // Resolved against panther's DEFAULT_MODEL_CONFIG, as a per-instance copy —
  // consumers may pass a shared module-level override object, and mutating it
  // (persisted settings below, updateConfig) would leak one scope's settings
  // into every other scope in the session.
  const modelConfig: AnthropicModelConfig = resolveModelConfig(
    config.modelConfig,
  );

  const maxTurnContinuations = resolveMaxTurnContinuations(
    config.maxTurnContinuations,
  );

  const settingsScope = config.settingsScope ?? config.scope;
  const settingsKey = settingsScope
    ? `${SETTINGS_KEY_PREFIX}-${settingsScope}`
    : SETTINGS_KEY_PREFIX;
  const persisted = loadSettings(settingsKey);
  if (persisted) {
    // Persisted settings can predate the current model catalog (retired
    // model IDs, max_tokens above the model's cap, a temperature the API
    // rejects) — sanitize before applying.
    Object.assign(
      modelConfig,
      sanitizePersistedSettings(persisted, modelConfig.model),
    );
  }

  const conversationsContext = useContext(ConversationsContext);

  const conversationId = createMemo(() => {
    if (conversationsContext) {
      return conversationsContext.activeConversationId() ?? "default";
    }
    return config.conversationId ?? "default";
  });

  const store = createMemo(() =>
    getOrCreateConversationStore(
      conversationId(),
      config.enablePersistence ?? true,
    )
  );

  // Live accessors for the UI — always the ACTIVE conversation's store. The
  // turn loop never uses these: it reads/writes through its ActiveTurn's
  // pinned store exclusively.
  const messages = () => store().messages[0]();
  const displayItems = () => store().displayItems[0]();
  const isLoading = () => store().isLoading[0]();
  const isStreaming = () => store().isStreaming[0]();
  const isProcessingTools = () => store().isProcessingTools[0]();
  const error = () => store().error[0]();
  const streamingItems = () => store().streamingItems[0]();

  // Bind BEFORE registering so construction-time tools and later dynamic
  // register() calls run the same availableIn validation (Feature 2
  // colleague-proofing: a bad binding fails the app's boot, never a live
  // conversation).
  const toolRegistry = new ToolRegistry();
  toolRegistry.bindViewController(config.viewController ?? null);
  toolRegistry.bindApprovalPolicy(config.approvalPolicy ?? null);
  if (config.tools) {
    config.tools.forEach((tool) => toolRegistry.register(tool));
  }
  // A registered custom tool with the text editor's reserved name would be
  // silently shadowed by the built-in branch in the tool loop (handler AND
  // gate both bypassed) — fail the boot instead.
  if (
    config.textEditorHandler &&
    toolRegistry.get("str_replace_based_edit_tool")
  ) {
    throw new Error(
      `Tool name "str_replace_based_edit_tool" is reserved by the built-in text editor (config.textEditorHandler is set) — the registered tool would never run. Rename the custom tool.`,
    );
  }

  // Merge custom tools (SDK betaZodTools) with built-in tools (web_search,
  // bash, etc.). Read once per turn into the turn's prefix, with the model
  // it was built for — built-in web tool versions depend on the current
  // model, which can change via updateConfig.
  const getAllTools = (): TurnTool[] => [
    ...toolRegistry.getSDKTools(),
    ...resolveBuiltInTools(config.builtInTools, modelConfig.model),
  ];

  // A label function waits for the complete input, so a streaming card
  // shows only a string label. A tool whose card is interactive from its
  // start (awaitsUserAction without approval) shows none while its block
  // streams: the engine creates that card when the block executes.
  const provisionalCard: ProvisionalCardLookup = (toolName) => {
    const metadata = toolRegistry.getMetadata(toolName);
    if (metadata?.awaitsUserAction && !metadata.approval) return null;
    return {
      label: typeof metadata?.inProgressLabel === "string"
        ? metadata.inProgressLabel
        : SERVER_TOOL_LABELS[toolName],
    };
  };

  // A call's card at its place, from its complete input: the card a call
  // taken up to run ahead joins with, and each card of a completed reply
  // whose calls are to run. A call whose card awaits the user (approval,
  // ask_user_questions) has none until its block starts, so an interactive
  // card never renders before its resolver is wired and never shows beside a
  // generic spinner.
  const inProgressCard: InProgressCardLookup = (block) =>
    toolRegistry.getMetadata(block.name)?.awaitsUserAction
      ? null
      : buildInProgressItem(block, toolRegistry);

  // The built-in text editor's handler, for a call of it: the loop runs it
  // itself, never through the registry.
  const textEditorFor = (toolName: string) =>
    toolName === "str_replace_based_edit_tool"
      ? config.textEditorHandler
      : undefined;

  // A tool's calls run ahead, while their reply still streams, only when
  // running one before the model has finished asking changes nothing a person
  // or a later call can see but its own result and items, which a reply's end
  // can drop together: a read whose card awaits no user, where an approval
  // tool's always awaits one. A navigation tool moves the view whatever kind
  // it declares. The same promise lets tool result clearing take such a
  // call's result from what the model reads, since calling again gives it
  // back. awaitsUserAction is read as a call is taken up and as a turn reads
  // its prefix, since a tool can set it after createAITool.
  const runsAhead = (toolName: string): boolean => {
    if (textEditorFor(toolName)) return false;
    const metadata = toolRegistry.getMetadata(toolName);
    return metadata?.kind === "read" && !metadata.awaitsUserAction &&
      !metadata.attributesNavigation;
  };

  // Queue API — conversation-scoped (the queue lives on ConversationStore).
  // enqueueMessage never materializes a display item: queued bubbles derive
  // from the queue signal itself, so clearing the queue clears the bubbles
  // by construction and nothing unsent can persist.
  function enqueueMessage(text: string) {
    if (isBlank(text)) {
      return;
    }
    const s = store();
    const [queued, setQueued] = s.queuedMessages;
    setQueued([...queued(), { text, resolve: () => {} }]);
  }

  function clearQueue() {
    const s = store();
    const [queued, setQueued] = s.queuedMessages;
    const entries = queued();
    setQueued([]);
    for (const entry of entries) entry.resolve();
  }

  const queuedMessages = () => store().queuedMessages[0]().map((q) => q.text);

  // Reactive: true while the ACTIVE conversation's turn is blocked on a user
  // decision.
  const pendingUserAction = () => store().pendingDecision[0]() !== null;

  const addDisplayItemsTo = (s: ConversationStore, items: DisplayItem[]) => {
    const [displayItems, setDisplayItems] = s.displayItems;
    setDisplayItems([...displayItems(), ...items]);
  };

  const clearInProgressItemsIn = (s: ConversationStore) => {
    const [displayItems, setDisplayItems] = s.displayItems;
    setDisplayItems(
      displayItems().filter((item) => item.type !== "tool_in_progress"),
    );
  };

  // A write that changes none of a call's items writes nothing, and nor does
  // a join of blocks that have no item.
  const replyItemsIn = (s: ConversationStore): ReplyItemsJoin => {
    const [displayItems, setDisplayItems] = s.displayItems;
    let reply: ReplyItems | null = null;
    let joinedBlockCount = 0;
    let callsDropped = false;
    const leave = (leaves: (part: ReplyPart) => boolean) => {
      callsDropped = true;
      if (reply === null) return;
      const gone = reply.parts.flatMap((part) =>
        leaves(part) ? part.items : []
      );
      reply = {
        anchor: reply.anchor,
        parts: reply.parts.map((part) =>
          leaves(part) ? { toolUseId: part.toolUseId, items: [] } : part
        ),
      };
      if (gone.length > 0) {
        setDisplayItems(displayItems().filter((item) => !gone.includes(item)));
      }
    };
    return {
      joinedBlockCount: () => joinedBlockCount,
      join: (content, end, inProgressCard) => {
        const parts = getReplyParts(
          content.slice(joinedBlockCount, end),
          inProgressCard,
        );
        joinedBlockCount = end;
        const joined = joinReplyParts(displayItems(), reply, parts);
        reply = joined.reply;
        if (parts.some((part) => part.items.length > 0)) {
          setDisplayItems(joined.items);
        }
      },
      callItems: (toolUseId) => {
        const update = (next: (current: DisplayItem[]) => DisplayItem[]) => {
          if (reply === null || callsDropped) return;
          const current =
            reply.parts.find((part) => part.toolUseId === toolUseId)?.items ??
              [];
          const items = next(current);
          if (
            items.length === current.length &&
            items.every((item, i) => item === current[i])
          ) return;
          const placed = placeCallItems(
            displayItems(),
            reply,
            toolUseId,
            items,
          );
          reply = placed.reply;
          setDisplayItems(placed.items);
        };
        return {
          set: (items) => update(() => items),
          add: (items) => update((current) => [...current, ...items]),
          remove: (item) =>
            update((current) => current.filter((other) => other !== item)),
        };
      },
      dropCalls: () => leave((part) => part.toolUseId !== null),
      remove: () => leave(() => true),
    };
  };

  // Abandons every call of the reply in flight that runs ahead, on its own
  // signal: a call still running or still to start returns nothing to the
  // turn.
  const abandonRunAhead = (turn: ActiveTurn) => {
    for (const call of turn.runAhead) call.drop.abort();
  };

  // Resolves the ACTIVE conversation's pending approval decision — the
  // inline card's onDecide, also exposed for consumer-built UIs. A no-op
  // once the decision is resolved (the resolver is idempotent).
  function decideApproval(accepted: boolean, alwaysThisSession = false) {
    const pending = store().pendingDecision[0]();
    if (!pending) return;
    pending.resolve(
      accepted ? { kind: "accepted", alwaysThisSession } : { kind: "declined" },
    );
  }

  // View-exit auto-decline watcher (Feature 4), created at CONSTRUCTION time
  // — never inside the tool loop's async continuation (an effect created
  // there has no Solid owner and never disposes). While the ACTIVE
  // conversation's decision is pending for a view-gated tool and the live
  // view is outside the tool's set, or its identity has moved from the view
  // the lifecycle started in, the engine declines it: commit closures
  // capture view-local state that navigation tears down. Fires on the
  // pendingDecision transition too, so a view change DURING the async
  // propose is caught the moment the decision registers, and a decision
  // left pending while no pane was mounted is re-checked on the next mount.
  // Multiple mounted instances mean multiple watchers; resolution is
  // idempotent. Tools without availableIn opted out (view-independent).
  createEffect(() => {
    const vc = config.viewController;
    if (!vc) return;
    const pending = store().pendingDecision[0]();
    if (!pending?.availableIn) return;
    const decision = decideViewGate({
      availableIn: pending.availableIn,
      live: vc._snapshot().view,
      reference: pending.viewAtCreation ?? null,
    });
    if (decision.kind !== "admit") {
      pending.resolve({
        kind: "auto_declined",
        message: decision.kind === "moved"
          ? decision.message
          : buildApprovalViewExitMessage(
            pending.viewAtCreation?.id ?? pending.availableIn[0],
          ),
      });
    }
  });

  const documentFileIdsInMessages = (msgs: MessageParam[]): Set<string> => {
    const ids = new Set<string>();
    for (const msg of msgs) {
      if (typeof msg.content === "string") continue;
      for (const block of msg.content) {
        if (block.type === "document" && block.source.type === "file") {
          ids.add(block.source.file_id);
        }
      }
    }
    return ids;
  };

  const createUserMessage = (
    text: string,
    existingMessages: MessageParam[],
  ): UserMessageParam => {
    // Attach every configured document the conversation hasn't seen yet.
    // Gating on "history has no documents at all" meant a document added
    // mid-conversation was shown as attached but never reached the model.
    const alreadySent = documentFileIdsInMessages(existingMessages);
    const documentRefs = (config.getDocumentRefs?.() || []).filter(
      (ref) => !alreadySent.has(ref.file_id),
    );
    if (documentRefs.length === 0) {
      return { role: "user", content: text };
    }

    // No cache_control here — stored state never carries breakpoints.
    // shapeCachedPayload places them on the outgoing payload each request.
    const documentBlocks: DocumentContentBlock[] = documentRefs.map((ref) => ({
      type: "document" as const,
      source: { type: "file" as const, file_id: ref.file_id },
      title: ref.title,
    }));

    return {
      role: "user",
      content: [...documentBlocks, { type: "text" as const, text }],
    };
  };

  const processMessageForDisplayTo = (
    s: ConversationStore,
    message: MessageParam,
  ) => {
    const items = getDisplayItemsFromMessage(
      config.showSentContext ? renderOutgoingMessages([message])[0] : message,
    );
    addDisplayItemsTo(s, items);
  };

  // Synchronous claim of the conversation's turn lock. Callers must check
  // activeTurn is null in the same synchronous section (two mounted
  // instances' drain effects can otherwise race past an idle check
  // together).
  function claimTurn(s: ConversationStore, id: string): ActiveTurn {
    const turn: ActiveTurn = {
      conversationId: id,
      store: s,
      abort: new AbortController(),
      activeStream: null,
      containerId: undefined,
      resolveOnFinish: [],
      viewReference: null,
      firstIndex: null,
      lastModelReplyIndex: -1,
      carriers: [],
      runAhead: [],
    };
    s.activeTurn[1](turn);
    return turn;
  }

  // Attach a turn's sections to the message about to be appended at
  // history.length, recording the carrier and the restore of its
  // interaction drain. Only the sections the history does not already carry
  // ride (selectTurnSections), since every carrier renders for good.
  function attachSections(
    turn: ActiveTurn,
    msg: UserMessageParam,
    built: ReturnType<typeof buildTurnSections>,
    history: MessageParam[],
  ): void {
    const sections = selectTurnSections(built.sections, history);
    if (sections.length > 0) msg.ephemeralSections = sections;
    turn.carriers.push({
      index: history.length,
      restore: built.restoreInteractions,
    });
  }

  const readConsumerBlocks = () => config.getEphemeralContext?.() ?? null;

  // The tool results are already owed to the model when a typed message
  // joins them, so a throwing hook loses its blocks for that message and the
  // results still land; at turn creation a throw fails the turn instead.
  const readConsumerBlocksForToolResults = () => {
    try {
      return readConsumerBlocks();
    } catch (err) {
      console.error(
        "getEphemeralContext threw while a typed message joined the tool results; sending it without the consumer blocks.",
        err,
      );
      return null;
    }
  };

  // The turn's ephemeral sections, resolved at turn creation (inside the
  // protected region — a consumer callback throw surfaces through the normal
  // error path). With a view controller, sections ride EVERY turn-creating
  // path — direct sends, batches, queue drains — and the consumer hook's
  // delivery upgrades with them (intended, documented). Without one, the
  // hook keeps its historical direct-send-only delivery (the 0B parity
  // guarantee); directSend encodes that.
  //
  // The interaction drain is TRANSACTIONAL: restoreInteractions is invoked
  // by runTurn's finally iff the model never answered the message it was
  // drained for (each carrier after the turn's last model reply, latest
  // first), so entries are never lost on failure and never double-delivered
  // (the unanswered carrier's sections are released at the turn's end;
  // restored entries ride the retry's fresh digest). The consumer hook runs
  // BEFORE the drain so a hook throw cannot strand already-drained entries.
  function buildTurnSections(
    directSend: boolean,
    conversationId: string,
    readConsumer: () => string | string[] | null,
  ): {
    sections: EphemeralSection[];
    restoreInteractions: (() => void) | null;
    // The view the sections tell the model about, which the turn's gate
    // checks every view-limited call against.
    reference: GateView | null;
  } {
    const vc = config.viewController;
    if (vc) {
      const consumer = readConsumer();
      const parts = vc._turnSectionParts();
      const drained = vc._drainForSend(conversationId);
      return {
        sections: assembleTurnSections({
          view: parts.view,
          viewState: parts.viewState,
          viewInstructions: parts.viewInstructions,
          digest: drained?.digest ?? null,
          consumer,
        }),
        restoreInteractions: drained?.restore ?? null,
        reference: parts.view,
      };
    }
    if (!directSend) {
      return { sections: [], restoreInteractions: null, reference: null };
    }
    return {
      sections: assembleTurnSections({ consumer: readConsumer() }),
      restoreInteractions: null,
      reference: null,
    };
  }

  // One turn per CONVERSATION, engine-enforced: a send while the
  // conversation's turn is active enqueues behind it (from ANY instance)
  // instead of interleaving a second turn into the store. The returned
  // promise resolves when the message's turn completes on BOTH paths —
  // immediate send and queue-drain.
  function startOrEnqueue(
    texts: string[],
    directSend: boolean,
  ): Promise<void> {
    const s = store();
    const id = conversationId();
    if (s.activeTurn[0]() !== null) {
      return new Promise<void>((resolve) => {
        const [queued, setQueued] = s.queuedMessages;
        const entries = texts.map((text, i) => ({
          text,
          resolve: i === texts.length - 1 ? resolve : () => {},
        }));
        setQueued([...queued(), ...entries]);
      });
    }
    const turn = claimTurn(s, id);
    return runTurn(turn, texts, directSend, []);
  }

  function sendMessage(userMessage: string): Promise<void> {
    if (isBlank(userMessage)) {
      return Promise.resolve();
    }
    return startOrEnqueue([userMessage], true);
  }

  function sendMessages(userMessages: string[]): Promise<void> {
    const texts = userMessages.filter((text) => !isBlank(text));
    if (texts.length === 0) {
      return Promise.resolve();
    }
    // Without a view controller the consumer blocks ride direct sends only
    // (the historical sendMessages behaviour); with one, sections ride every
    // turn-creating path, this batch included (buildTurnSections).
    return startOrEnqueue(texts, false);
  }

  // texts holds at least one text and none blank: the send and enqueue entry
  // points drop blank ones and send nothing when none is left.
  async function runTurn(
    turn: ActiveTurn,
    texts: string[],
    directSend: boolean,
    queueResolvers: Array<() => void>,
  ): Promise<void> {
    const ts = turn.store;
    const [tMessages, setTMessages] = ts.messages;
    turn.resolveOnFinish.push(...queueResolvers);
    ts.error[1](null);

    // PROTECTED REGION: everything from here to the finally runs under the
    // turn lock, and the lock is released on EVERY exit — including a
    // synchronous throw from a consumer callback (getEphemeralContext,
    // getDocumentRefs) in the prologue below. A throw surfaces through the
    // normal error path (error() + turn_error notice); the send promise still
    // resolves (await means "the attempt finished"). Later phases run more
    // consumer callbacks in the turn's extent (view labels, approval
    // propose) — they must stay inside this region.
    try {
      // Wait for the store's initial hydration attempt to settle before the
      // first append — a turn that appended first would permanently skip
      // hydration, and the finally's whole-record save would then destroy
      // persisted history. Placed here (not in the callers) so EVERY
      // turn-creating path is covered — direct sends AND the queue-drain
      // effect — and the callers' synchronous check-then-claim stays intact
      // (the turn is already claimed while we wait, so nothing can
      // double-claim). `ready` never rejects (loadConversation catches
      // internally; disabled persistence resolves immediately).
      await ts.ready;

      // The model, system text and tools are read once per turn, so every
      // request of the turn sends one prefix, and a prefix that changed
      // since the conversation's last turn strips the thinking blocks minted
      // under the old one before anything is sent (reconcileRequestPrefix).
      // The hash it decides on is what the record stores.
      const tools = getAllTools();
      const prefix: TurnPrefix = {
        model: modelConfig.model,
        system: config.system(),
        tools,
        clearableToolNames: tools.map((tool) => tool.name).filter(runsAhead),
      };
      const reconciled = reconcileRequestPrefix(
        tMessages(),
        ts.prefixHash[0](),
        hashRequestPrefix(prefix.system, prefix.tools),
      );
      if (reconciled.messages !== tMessages()) {
        setTMessages(reconciled.messages);
      }
      ts.prefixHash[1](reconciled.hash);

      const isFirstMessage = tMessages().length === 0;
      turn.firstIndex = tMessages().length;
      // createUserMessage attaches only not-yet-sent documents, so the
      // first message of a batch carries any new ones and the rest stay
      // plain text. Sections attach to the batch's FIRST message at turn
      // creation, storage-only; the wire renders them per request
      // (renderOutgoingMessages tolerates trailing batch messages).
      const firstMsg = createUserMessage(texts[0], tMessages());
      const turnSections = buildTurnSections(
        directSend,
        turn.conversationId,
        readConsumerBlocks,
      );
      turn.viewReference = turnSections.reference;
      attachSections(turn, firstMsg, turnSections, tMessages());
      const built: MessageParam[] = [
        firstMsg,
        ...texts.slice(1).map((text): MessageParam => ({
          role: "user",
          content: text,
        })),
      ];

      batch(() => {
        setTMessages([...tMessages(), ...built]);
        for (const msg of built) processMessageForDisplayTo(ts, msg);
      });

      if (isFirstMessage && conversationsContext) {
        conversationsContext.updateTitleFromFirstMessage(
          turn.conversationId,
          texts[0],
        );
      }

      batch(() => {
        ts.isLoading[1](true);
        ts.isStreaming[1](true);
      });

      await streamWithToolLoop(turn, tMessages(), prefix);
    } catch (err) {
      if (!turn.abort.signal.aborted) {
        const errorDetails = err instanceof Error ? err.message : String(err);
        batch(() => {
          ts.error[1](errorDetails);
          ts.isStreaming[1](false);
          ts.streamingItems[1]([]);
          addDisplayItemsTo(ts, [
            {
              type: "system_notice",
              noticeType: "turn_error",
              message: getUserFacingErrorMessage(err),
              details: errorDetails,
            },
          ]);
        });
      }
    } finally {
      // A Stop or a throw while a paused reply resumes leaves that reply last.
      const trimmed = trimUnansweredServerToolUse(
        tMessages(),
        STOPPED_REPLY_PLACEHOLDER,
      );
      if (trimmed !== tMessages()) {
        setTMessages(trimmed);
      }
      // Any throw between storing a tool_use reply and storing its results
      // (a consumer render, a handler's unconvertible throw value) leaves
      // the list stranded, and every later request would be refused.
      const repaired = repairStrandedToolUse(
        tMessages(),
        "Tool execution failed: the turn ended with an error before this tool's result was recorded",
      );
      if (repaired !== tMessages()) {
        setTMessages(repaired);
      }
      if (turn.abort.signal.aborted) {
        const msgs = tMessages();
        const lastMsg = msgs[msgs.length - 1];
        if (lastMsg?.role === "user") {
          setTMessages([
            ...msgs,
            { role: "assistant", content: STOPPED_REPLY_PLACEHOLDER },
          ]);
        }
      }

      // Transactional interaction drain: every carrier after the model's
      // last reply (failed or stopped before/during the stream — the
      // synthetic "[Stopped]" repair above doesn't count) was never answered,
      // so it loses its sections now (it renders for good otherwise, as
      // context the model was never told) and its drain is restored, latest
      // first; the restored entries ride the retry's fresh digest, so nothing
      // is lost or double-delivered.
      if (turn.firstIndex !== null) {
        const released = releaseUnansweredCarriers(
          tMessages(),
          turn.firstIndex,
          turn.lastModelReplyIndex,
        );
        if (released.messages !== tMessages()) {
          setTMessages(released.messages);
        }
        for (const index of released.released) {
          turn.carriers.find((c) => c.index === index)?.restore?.();
        }
      }
      // An image is held for the turn that took it, on every exit: the
      // record saved below and every later request hold none.
      const imagesReleased = releaseImages(tMessages());
      if (imagesReleased !== tMessages()) {
        setTMessages(imagesReleased);
      }
      turn.activeStream = null;
      batch(() => {
        // A stopped reply keeps what it streamed, its text and thinking each
        // once: what joined with a call that ran ahead stays, and the
        // streaming list's follows it. Its cards go, since their calls are
        // answered as cancelled or dropped with the reply.
        if (turn.abort.signal.aborted) {
          addDisplayItemsTo(
            ts,
            ts.streamingItems[0]().filter((item) =>
              item.type === "assistant_text" ||
              item.type === "thinking_summary"
            ),
          );
        }
        ts.streamingItems[1]([]);
        ts.isLoading[1](false);
        ts.isStreaming[1](false);
        ts.isProcessingTools[1](false);
        clearInProgressItemsIn(ts);
      });

      // Save conversation state after turn completes — the finally-only
      // save is load-bearing for the no-dangling-tool_use invariant (never
      // add mid-turn saves). Awaited, so the release below and the promises
      // it resolves mean the record is written.
      if (config.enablePersistence ?? true) {
        await saveConversation(
          turn.conversationId,
          tMessages(),
          ts.displayItems[0](),
          ts.approvedTools[0](),
          ts.prefixHash[0](),
        );
      }

      // Update conversation metadata
      if (conversationsContext) {
        conversationsContext.updateLastMessageTime(turn.conversationId);
      }

      // Release the conversation's turn lock, then resolve the senders'
      // promises for every text this turn carried and whenIdle's waiters.
      ts.activeTurn[1](null);
      for (const resolve of turn.resolveOnFinish) resolve();
    }
  }

  // ——— Tool approval lifecycle (Feature 4) ———————————————————————————————
  // propose a preview → show it → await the store-owned decision →
  // commit or report declined. The mutation cannot run before consent as a
  // matter of API shape: commit only exists inside propose's return and only
  // an accepted decision reaches it. Blocks the tool loop on a promise
  // (decision log #3 — end-and-resume rejected; a reload mid-approval loses
  // the turn, documented trade-off). Runs inside the turn's protected
  // region; every consumer callback throw is mapped, never a wedged lock.

  // The lifecycle writes the call's items as it moves on. Its tool_success or
  // tool_error line is the loop's to place, so a lifecycle the loop stopped
  // waiting for at Stop places none.
  type ApprovalLifecycleOutput = {
    result: ToolResult;
    finalItem?: DisplayItem;
  };

  function approvalErrorOutput(
    block: ToolUseBlock,
    metadata: ToolUIMetadata,
    err: unknown,
  ): ApprovalLifecycleOutput {
    const parts = toolThrowToResultParts(err);
    return {
      result: {
        type: "tool_result",
        tool_use_id: block.id,
        content: parts.content,
        is_error: true,
      },
      finalItem: {
        type: "tool_error",
        toolName: block.name,
        errorMessage: resolveErrorMessage(metadata, block.name, block.input),
        errorDetails: parts.content,
        errorStack: parts.fullError !== parts.content
          ? parts.fullError
          : undefined,
        expected: parts.expected || undefined,
        toolInput: block.input,
      },
    };
  }

  async function runApprovalLifecycle(
    turn: ActiveTurn,
    block: ToolUseBlock,
    tool: AIToolWithMetadata,
    items: CallItems,
  ): Promise<ApprovalLifecycleOutput> {
    const ts = turn.store;
    const metadata = tool.metadata;
    const approval = metadata.approval!;
    const toolName = block.name;
    const vc = config.viewController;
    // ONE read of the view for the whole lifecycle, BEFORE propose's await:
    // propose, the pending decision, the session short-circuit and the
    // display item all see the view the gate just admitted, and a
    // mid-propose navigation names the view the user actually LEFT in
    // auto-decline messages, not the view they arrived in.
    const viewAtStart = vc ? vc._snapshot() : undefined;

    const normalResult = (content: ToolResultContent): ToolResult => ({
      type: "tool_result",
      tool_use_id: block.id,
      content,
    });
    const interruptedOutput = (): ApprovalLifecycleOutput => ({
      result: {
        type: "tool_result",
        tool_use_id: block.id,
        content: CANCELLED_BY_USER,
        is_error: true,
      },
    });
    const addDecision = (
      decision: "approved" | "declined" | "auto_approved" | "auto_declined",
      title: string,
    ) => {
      items.add([{ type: "approval_decision", toolName, title, decision }]);
    };

    // A spinner while propose runs (the reply showed this call no card);
    // removed before the card appears and in the finally — an awaiting tool
    // never shows a spinner alongside its real card.
    const progressItem = buildInProgressItem(block, toolRegistry);
    items.add([progressItem]);

    let cardItem: DisplayItem | null = null;
    let settled = false;
    let clearPending = () => {};
    try {
      // 1. Validate input through the tool's own schema (zod failures get
      // the expected-failure mapping, like every handler tool).
      let input: unknown;
      try {
        input = tool.sdkTool.parse
          ? tool.sdkTool.parse(block.input)
          : block.input;
      } catch (err) {
        return approvalErrorOutput(block, metadata, err);
      }

      // 2. propose — read-only by contract; receives the turn's signal so a
      // long server-side propose can cancel on Stop.
      let prep: ProposalResult<unknown>;
      try {
        prep = await approval.propose(input, viewAtStart?.state, {
          signal: turn.abort.signal,
        });
      } catch (err) {
        return approvalErrorOutput(block, metadata, err);
      }

      // A stopped turn must not present a card (Stop during propose).
      if (turn.abort.signal.aborted) return interruptedOutput();

      // Shape validation (review H1): propose's RETURN VALUE is consumer
      // data — a type-erased consumer (or a forgotten `return` on one code
      // path) can hand back undefined/null/a primitive, and consuming it
      // unguarded rejected the lifecycle, leaving a PERSISTED dangling
      // tool_use (a permanently bricked conversation, reproduced live). A
      // malformed shape is an app bug — fail the BLOCK loudly, never the
      // turn.
      if (prep === null || typeof prep !== "object") {
        return approvalErrorOutput(
          block,
          metadata,
          new Error(
            `approval.propose for "${toolName}" returned ${
              prep === null ? "null" : typeof prep
            } instead of a ProposalResult ({skip} | {invalid} | {preview, commit}) — a code path probably forgot to return.`,
          ),
        );
      }

      if ("skip" in prep) {
        // No-op detected — a NORMAL result, no decision requested. Display
        // follows the handler path's rule: a tool with a displayComponent
        // owns its display (no generic tool_success item).
        const skipText = String(prep.skip);
        if (metadata.displayComponent) {
          items.add([{
            type: "tool_display",
            toolName,
            input: block.input,
            view: viewSnapshotOf(viewAtStart?.view),
            result: skipText,
          }]);
          return { result: normalResult(skipText) };
        }
        return {
          result: normalResult(skipText),
          finalItem: {
            type: "tool_success",
            toolName,
            toolInput: block.input,
            message: resolveSuccessMessage(metadata, toolName, block.input),
            result: skipText,
          },
        };
      }
      if ("invalid" in prep) {
        // Validation failed in propose — expected-failure display, commit
        // never existed.
        return approvalErrorOutput(
          block,
          metadata,
          new AIToolFailure(String(prep.invalid)),
        );
      }

      const { preview, commit, stillValid, customProposalUI } = prep;
      if (
        preview === null || typeof preview !== "object" ||
        typeof commit !== "function" ||
        (customProposalUI !== undefined &&
          typeof customProposalUI !== "function") ||
        (stillValid !== undefined && typeof stillValid !== "function")
      ) {
        return approvalErrorOutput(
          block,
          metadata,
          new Error(
            `approval.propose for "${toolName}" returned a malformed preview arm — expected {preview: object, commit: function, stillValid?: function, customProposalUI?: function}.`,
          ),
        );
      }
      const previewTitle = String(preview.title);

      // propose is done — remove the spinner before ANY presentation shape
      // (review M3: it used to linger through the modal and customProposalUI
      // paths for the whole decision window); the finally's removal stays
      // as the backstop for the arms above.
      items.remove(progressItem);

      const runCommit = async (): Promise<ApprovalLifecycleOutput> => {
        try {
          const run = resolveAIToolReturn(await commit(), metadata);
          if (!metadata.displayComponent) {
            return {
              result: normalResult(buildToolResultContent(run.output)),
            };
          }
          const display = buildToolDisplay(
            toolName,
            block.input,
            viewSnapshotOf(viewAtStart?.view),
            run,
          );
          items.add([display.item]);
          return { result: normalResult(display.content) };
        } catch (err) {
          // Approved-then-failed: the timeline keeps the recorded approval
          // plus the standard tool_error — the honest record.
          return approvalErrorOutput(block, metadata, err);
        }
      };

      // Session auto-approve short-circuit: propose ran (fresh preview and
      // commit), presentation is skipped entirely. No decision registers on
      // this path, so the auto-decline watcher cannot see a view exit or an
      // identity move that happened during propose's await — re-check the
      // live view against the start read here before committing (commit
      // closures capture view-local state that navigation tears down).
      if (
        approval.mode === "session" &&
        ts.approvedTools[0]().includes(toolName)
      ) {
        if (metadata.availableIn && vc && viewAtStart) {
          const decision = decideViewGate({
            availableIn: metadata.availableIn,
            live: vc._snapshot().view,
            reference: viewAtStart.view,
          });
          if (decision.kind !== "admit") {
            addDecision("auto_declined", previewTitle);
            return {
              result: normalResult(
                decision.kind === "moved"
                  ? decision.message
                  : buildApprovalViewExitMessage(viewAtStart.view.id),
              ),
            };
          }
        }
        addDecision("auto_approved", previewTitle);
        return await runCommit();
      }

      // 3. Register the store-owned decision (decision lifetime ⊆ turn
      // lifetime; card unmount and instance disposal are inert; the
      // resolver is idempotent — first resolution wins).
      let resolveDecision!: (outcome: PendingDecisionOutcome) => void;
      const decisionPromise = new Promise<PendingDecisionOutcome>(
        (resolve) => {
          resolveDecision = resolve;
        },
      );
      const decide = (outcome: PendingDecisionOutcome) => {
        if (settled) return;
        settled = true;
        ts.pendingDecision[1](null);
        resolveDecision(outcome);
      };
      clearPending = () => {
        if (!settled) {
          settled = true;
          ts.pendingDecision[1](null);
        }
      };
      const sessionCheckbox = approval.mode === "session" &&
        !customProposalUI &&
        approval.presentation === "inline";
      ts.pendingDecision[1]({
        toolName,
        preview,
        sessionCheckbox,
        availableIn: metadata.availableIn,
        viewAtCreation: viewAtStart?.view,
        resolve: decide,
      });

      // 4. Present. Three shapes, one decision. If the decision resolved
      // the moment it registered (the auto-decline watcher fires on the
      // pendingDecision transition — a view change during propose), skip
      // presentation entirely.
      if (settled) {
        // fall through to await the already-resolved promise
      } else if (customProposalUI) {
        // The app's own proposal-review UI (staged diff inside an editor).
        // The signal aborts when the engine resolves the decision EXTERNALLY
        // (view-exit auto-decline, Stop) so the staged UI cleans up
        // deterministically. A customProposalUI acceptance never sets the
        // session flag (no checkbox affordance).
        const presenterAbort = new AbortController();
        decisionPromise.then((outcome) => {
          if (
            outcome.kind === "interrupted" || outcome.kind === "auto_declined"
          ) {
            presenterAbort.abort();
          }
        });
        // A customProposalUI that throws SYNCHRONOUSLY gets the same
        // treatment as an async rejection: declined + logged. Without this
        // guard the throw would reject the lifecycle and brick the
        // conversation.
        try {
          customProposalUI(presenterAbort.signal).then(
            (accepted) => {
              // Post-abort resolutions are no-ops (decide is idempotent).
              // Resolving FALSE after abort is the normal cleanup path (the
              // UI closes itself and its dialog resolves declined). But an
              // ACCEPT after abort means the staged UI was still
              // interactable when it should have been gone — the abort
              // cleanup contract was breached. Surface that in dev.
              if (accepted && presenterAbort.signal.aborted) {
                console.warn(
                  `customProposalUI for "${toolName}" resolved ACCEPTED after its abort signal fired — the staged UI was still interactable post-abort. Wire signal.addEventListener("abort", …) to close it.`,
                );
              }
              decide(
                accepted
                  ? { kind: "accepted", alwaysThisSession: false }
                  : { kind: "declined" },
              );
            },
            (err) => {
              console.error(
                `customProposalUI for "${toolName}" rejected; treating as declined.`,
                err,
              );
              decide({ kind: "declined" });
            },
          );
        } catch (err) {
          console.error(
            `customProposalUI for "${toolName}" threw; treating as declined.`,
            err,
          );
          decide({ kind: "declined" });
        }
      } else if (approval.presentation === "modal") {
        // openConfirm with the SAME structured preview body the inline card
        // renders. Known limit: a decision resolved externally (Stop, a view
        // exit or an identity move under it) leaves the dialog visible; its
        // eventual button click is a no-op (the resolver is idempotent).
        openConfirm({
          title: previewTitle,
          text: () => ProposalPreviewBody({ preview }),
          intent: preview.intent === "danger" ? "danger" : "primary",
          confirmButtonLabel: preview.confirmLabel,
        }).then((accepted) =>
          decide(
            accepted
              ? { kind: "accepted", alwaysThisSession: false }
              : { kind: "declined" },
          )
        );
      } else {
        // Inline card — a pure view over the store's decision plus this
        // display item (the spinner was already removed after propose).
        cardItem = {
          type: "approval_pending",
          toolName,
          preview,
          sessionCheckbox,
        };
        items.add([cardItem]);
      }

      const outcome = await decisionPromise;

      switch (outcome.kind) {
        case "interrupted":
          return interruptedOutput();
        case "auto_declined":
          addDecision("auto_declined", previewTitle);
          return { result: normalResult(outcome.message) };
        case "declined":
          addDecision("declined", previewTitle);
          return { result: normalResult(APPROVAL_DECLINED_MESSAGE) };
        case "accepted": {
          // Abort check at decision resolution: a Stop that raced the
          // user's click must win — commit never runs on a stopped turn.
          if (turn.abort.signal.aborted) return interruptedOutput();
          if (stillValid) {
            let ok = false;
            try {
              ok = stillValid();
            } catch (err) {
              console.error(
                `Approval stillValid for "${toolName}" threw; treating the proposal as stale (commit not run).`,
                err,
              );
              ok = false;
            }
            if (!ok) {
              addDecision("auto_declined", previewTitle);
              return { result: normalResult(APPROVAL_STALE_MESSAGE) };
            }
          }
          if (outcome.alwaysThisSession && sessionCheckbox) {
            const [approvedTools, setApprovedTools] = ts.approvedTools;
            if (!approvedTools().includes(toolName)) {
              setApprovedTools([...approvedTools(), toolName]);
            }
          }
          addDecision("approved", previewTitle);
          return await runCommit();
        }
        default:
          // Exhaustive switch — unreachable; satisfies the return type.
          return interruptedOutput();
      }
    } catch (err) {
      // FINAL SAFETY NET (review H1): the lifecycle must be structurally
      // unable to REJECT. A rejection escapes the tool loop with no
      // tool_result appended, and the finally-only save then persists a
      // dangling tool_use — a permanently bricked conversation. Anything
      // the guards above did not map (a hostile getter on a consumer
      // object, a future edit) resolves the block as an error result
      // instead.
      return approvalErrorOutput(block, metadata, err);
    } finally {
      // Every exit path — decide, auto-decline, stale, interrupt,
      // commit-throw, even an unexpected escape — removes the card and
      // clears an unsettled decision BEFORE the turn's finally save runs
      // (the card is never persisted; saveConversation strips it as a
      // second backstop).
      items.remove(progressItem);
      if (cardItem) items.remove(cardItem);
      clearPending();
    }
  }

  // Runs one call, as the loop runs a reply's calls and as a call taken up to
  // run ahead runs: the text editor's, or a tool's through the view gate, the
  // approval lifecycle or its handler, raced against `signal`. Each of its
  // items takes its place as the call moves on, its final item in its card's
  // place when it returns, and a call that leaves none loses its card then.
  async function runCall(
    turn: ActiveTurn,
    block: ToolUseBlock,
    items: CallItems,
    signal: AbortSignal,
  ): Promise<CallOutcome> {
    const textEditor = textEditorFor(block.name);
    if (textEditor) {
      // The handler contract is "return Error: strings, don't throw" —
      // enforce it here; a throw would propagate after the assistant
      // tool_use message was persisted but before any tool_result,
      // stranding the conversation.
      let result: string;
      try {
        result = textEditor(block.input);
      } catch (err) {
        result = `Error: ${err instanceof Error ? err.message : String(err)}`;
      }
      const isError = result.startsWith("Error:");
      items.set(
        isError
          ? [{
            type: "tool_error",
            toolName: block.name,
            errorMessage: `Tool feedback: ${block.name}`,
            errorDetails: result,
            toolInput: block.input,
          }]
          : [],
      );
      return {
        aborted: false,
        result: {
          type: "tool_result",
          tool_use_id: block.id,
          content: result,
          is_error: isError,
        },
      };
    }

    // Soft gate (Feature 2): refuse an out-of-view execution before the
    // handler runs — ONE snapshot of the live view per call, at its start,
    // checked against the turn's reference (the view the model was last
    // told), so a nav tool changing the view mid-turn is seen by the very
    // next call's check and a move of the view's identity under the turn
    // refuses the call instead of running it against what the user moved
    // to. The handler keeps the live accessor.
    const vc = config.viewController;
    const live = vc ? vc._snapshot() : undefined;
    const gated = live
      ? checkViewGate(block, toolRegistry, live.view, turn.viewReference)
      : null;
    if (gated) {
      items.set([gated.errorItem]);
      return { aborted: false, result: gated.result };
    }

    const blockTool = toolRegistry.get(block.name);

    // Approval lifecycle (Feature 4) — raced like any handler await so Stop
    // finalizes the turn even mid-decision or mid-propose (stopGeneration
    // also resolves the pending decision, so the detached lifecycle cleans
    // up its card).
    if (blockTool?.metadata.approval) {
      const outcome = await raceAbort(
        signal,
        runApprovalLifecycle(turn, block, blockTool, items),
      );
      if (outcome.aborted) return ABANDONED;
      if (outcome.value.finalItem) items.add([outcome.value.finalItem]);
      return { aborted: false, result: outcome.value.result };
    }

    // Interactive-card tools without approval (ask_user_questions): the
    // reply showed this call no card — create it at block start, in the
    // same synchronous section as the handler call below, so a click can
    // never land before the handler wires its resolver. Its final item
    // replaces it when the call returns; Stop reaches the handler through
    // the signal in its context.
    if (blockTool?.metadata.awaitsUserAction) {
      items.set([buildInProgressItem(block, toolRegistry)]);
    }

    // Use existing tool processing for custom tools — raced against the
    // signal so Stop finalizes the turn even when a handler never resolves.
    // AI-navigation attribution (createNavigationTool): open the
    // controller's window around the WHOLE execution, so any
    // setView/clearView the app's routing fires — synchronously inside
    // onAiNavigation, or from a mount effect it triggers — is stamped
    // origin "ai" and dropped from the __navigation digest instead of
    // reading as "User navigated". The window is a TIME window
    // (navAttributionMs): the mark after execution EXTENDS it rather than
    // closing it, which is what covers a route still settling. (A
    // fire-and-forget router that settles beyond that needs the public
    // markAINavigation() escape hatch — see the tool's contract.)
    //
    // Gated on the input PARSING, not just on the tool: attribution used to
    // live inside the nav handler, i.e. after validation, and a
    // schema-rejected call opened no window. Opening one here for a call
    // that never executes would stamp the user's own next navigation as
    // AI-origin and swallow it from the digest.
    const attributesNav = blockTool?.metadata.attributesNavigation === true &&
      vc !== undefined && parsesCleanly(blockTool, block.input);
    if (attributesNav) vc.markAINavigation();
    const outcome = await raceAbort(
      signal,
      processToolUses(
        [block],
        toolRegistry,
        vc ? () => vc.current() : undefined,
        signal,
        viewSnapshotOf(live?.view),
        getEarlierCalls(turn.store.displayItems[0]()),
      ).finally(() => {
        if (attributesNav) vc.markAINavigation();
      }),
    );
    if (outcome.aborted) return ABANDONED;
    const { results: [result], errorItems, successItems, displayItems } =
      outcome.value;
    items.set([...displayItems, ...successItems, ...errorItems]);
    return { aborted: false, result };
  }

  // Takes a call up to run ahead. It starts once the call before it has
  // returned, as calls run one at a time in block order, and runs as the loop
  // runs a call, on a signal of its own that aborts at Stop and when the
  // reply's end drops what ran ahead. Its result is held on the turn.
  function takeUp(turn: ActiveTurn, block: ToolUseBlock, items: CallItems) {
    const drop = new AbortController();
    const signal = AbortSignal.any([turn.abort.signal, drop.signal]);
    const before: Promise<unknown> = turn.runAhead.at(-1)?.outcome ??
      Promise.resolve();
    const outcome = before.then(() =>
      signal.aborted ? ABANDONED : runCall(turn, block, items, signal)
    );
    // A call the reply's end drops is never awaited, so a rejection of its
    // run must not surface as unhandled; every end that keeps a call awaits
    // it, and a rejection fails the turn there, as the loop's does.
    outcome.catch(() => {});
    turn.runAhead.push({ toolUseId: block.id, drop, outcome });
  }

  // Answers a reply's calls in block order, one at a time: a call that ran
  // ahead with what it returned, once it has, and every other with what
  // `answer` gives it. At Stop, the call it lands on and every call after it
  // are answered as cancelled, and a call that ran ahead and returned before
  // it keeps its result.
  //
  // CONTRACT: tool blocks execute SEQUENTIALLY, one at a time, in block
  // order, a call that runs ahead among them. The approval lifecycle's one
  // pending decision per conversation depends on it. Any future
  // parallelization must first add an explicit approval serialization queue.
  async function answerCalls(
    turn: ActiveTurn,
    blocks: ToolUseBlock[],
    answer: (block: ToolUseBlock) => CallOutcome | Promise<CallOutcome>,
  ): Promise<ToolResult[]> {
    const results: ToolResult[] = [];
    for (const [index, block] of blocks.entries()) {
      const ranAhead = turn.runAhead.find((call) =>
        call.toolUseId === block.id
      );
      const outcome = ranAhead
        ? await ranAhead.outcome
        : turn.abort.signal.aborted
        ? ABANDONED
        : await answer(block);
      if (outcome.aborted) {
        results.push(
          ...buildCancelledToolResults(blocks.slice(index), CANCELLED_BY_USER),
        );
        break;
      }
      results.push(outcome.result);
    }
    return results;
  }

  async function streamWithToolLoop(
    turn: ActiveTurn,
    currentMessages: MessageParam[],
    prefix: TurnPrefix,
    depth: number = 0,
  ): Promise<void> {
    const ts = turn.store;
    // The turn's one prefix serves every request, and the model it was
    // built for goes with it.
    const { model, tools: allTools } = prefix;
    const outgoing = renderOutgoingMessages(currentMessages);
    const shaped = shapeCachedPayload(prefix.system, outgoing);
    const thinking = resolveThinkingConfig(model, modelConfig.thinking);
    const stream = config.sdkClient.beta.messages.stream({
      model,
      max_tokens: modelConfig.max_tokens,
      // Thinking and effort are resolved per model (request_shaping.ts) so
      // unsupported configs are never sent.
      thinking,
      output_config: resolveOutputConfig(
        model,
        modelConfig.output_config,
        thinking,
      ),
      messages: shaped.messages,
      tools: allTools,
      system: shaped.system,
      // The _20260209 web tools run through a code-execution container
      // (dynamic filtering). A continuation request whose history holds a
      // pending code-execution-generated tool use is rejected without the
      // container id from the previous response — turn-scoped on the
      // ActiveTurn (an expired id errors, so it must never outlive the
      // turn).
      container: turn.containerId,
      context_management: resolveContextManagement(
        outgoing,
        allTools.map((tool) => tool.name),
        prefix.clearableToolNames,
      ),
      betas: [
        ...(resolveBetas(config.builtInTools, model) ?? []),
        BETA_HEADERS.CONTEXT_MANAGEMENT,
      ],
    });
    turn.activeStream = stream;
    turn.runAhead = [];
    const replyItems = replyItemsIn(ts);
    // No call runs ahead in a request at the continuation cap, since a reply's
    // calls there are answered with the cap's error.
    let holdsBack = classifyTurnContinuation(
      "tool_use",
      depth,
      maxTurnContinuations,
    ).kind !== "run-tools";
    let decided = 0;

    // A block is known whole when a later block starts: a block's own end is
    // not that, since the stop reason that says a reply was cut arrives after
    // its last block's end. Then each call of the blocks before it is taken
    // up, in order, until one that does not run ahead holds back every call
    // after it. Only a block's start and its text or thinking deltas can
    // change what the list shows: a card never shows its block's partial
    // input.
    stream.on("streamEvent", (event, snapshot) => {
      const started = event.type === "content_block_start";
      const shown = started ||
        (event.type === "content_block_delta" &&
          (event.delta.type === "text_delta" ||
            event.delta.type === "thinking_delta"));
      if (!shown) return;
      const content = snapshot.content as ContentBlock[];
      batch(() => {
        if (started) {
          for (; decided < event.index; decided++) {
            const block = content[decided];
            if (block.type !== "tool_use" || holdsBack) continue;
            if (turn.abort.signal.aborted || !runsAhead(block.name)) {
              holdsBack = true;
              continue;
            }
            replyItems.join(content, decided + 1, inProgressCard);
            takeUp(turn, block, replyItems.callItems(block.id));
          }
        }
        const [items, setItems] = ts.streamingItems;
        const next = reuseUnchanged(
          items(),
          getStreamingDisplayItems(
            content.slice(replyItems.joinedBlockCount()),
            provisionalCard,
          ),
        );
        if (next !== items()) setItems(next);
      });
    });

    // A failed stream leaves none of the reply's items, and a Stop its text
    // and thinking, so what ran ahead is dropped at either.
    const finalMessage = await stream.finalMessage().catch((err: unknown) => {
      batch(() => {
        abandonRunAhead(turn);
        if (turn.abort.signal.aborted) replyItems.dropCalls();
        else replyItems.remove();
      });
      throw err;
    });
    turn.activeStream = null;
    if (turn.abort.signal.aborted) {
      batch(() => {
        abandonRunAhead(turn);
        replyItems.dropCalls();
      });
      return;
    }

    // Carry the latest container id forward — a continuation response may
    // return a fresh container, or none (keep the current one then).
    turn.containerId = finalMessage.container?.id ?? turn.containerId;

    const replyContent = finalMessage.content as ContentBlock[];
    const assistantMsg: MessageParam = {
      role: "assistant",
      content: replyContent.length > 0 ? replyContent : EMPTY_REPLY_PLACEHOLDER,
    };

    const updatedMessages = [...currentMessages, assistantMsg];

    // Stop-reason → next-action mapping is pure logic in turn_logic.ts.
    const continuation = classifyTurnContinuation(
      finalMessage.stop_reason,
      depth,
      maxTurnContinuations,
      finalMessage.stop_details,
    );

    // The rest of the reply joins: a reply whose calls run shows their cards
    // at their places; one whose calls are answered with an error, or that
    // has none, shows its text and thinking alone.
    batch(() => {
      ts.messages[1](updatedMessages);
      turn.lastModelReplyIndex = updatedMessages.length - 1;
      if (!keepsCallsRunAhead(continuation)) {
        abandonRunAhead(turn);
        replyItems.dropCalls();
      }
      replyItems.join(
        replyContent,
        replyContent.length,
        continuation.kind === "run-tools" ? inProgressCard : () => null,
      );
      ts.isStreaming[1](false);
      ts.streamingItems[1]([]);
    });

    if (continuation.kind === "halt") {
      // A truncated (or refused) turn can still contain complete tool_use
      // blocks that will now never run — resolve them with error results,
      // exactly like cap-tools, or the persisted conversation ends in an
      // assistant turn with unresolved tool_use and every subsequent send
      // 400s (permanently bricking the conversation). A server_tool_use cut
      // off mid-call bricks it the same way, so it is trimmed. A call that
      // ran ahead is answered with what it returned, once it has, its images
      // held to the turn's cap.
      if (turn.runAhead.length > 0) ts.isProcessingTools[1](true);
      const stopped = `Tool execution stopped: ${continuation.message}`;
      const answered = await answerCalls(
        turn,
        toolUseBlocksOf(replyContent),
        (block) => ({
          aborted: false,
          result: buildCancelledToolResults([block], stopped)[0],
        }),
      );
      const stored = trimUnansweredServerToolUse(
        updatedMessages,
        EMPTY_REPLY_PLACEHOLDER,
      );
      batch(() => {
        const next = answered.length > 0
          ? [...stored, {
            role: "user" as const,
            content: limitToolResultImages(stored, answered),
          }]
          : stored;
        if (next !== updatedMessages) {
          ts.messages[1](next);
        }
        addDisplayItemsTo(ts, [
          {
            type: "system_notice",
            noticeType: continuation.noticeType,
            message: continuation.message,
            details: continuation.details,
          },
        ]);
      });
      return;
    }

    // Server-side tools (web search, web fetch) pause when the server's
    // iteration limit is reached — re-send with the assistant turn appended
    // to resume where it left off.
    if (continuation.kind === "resume-pause-turn") {
      ts.isStreaming[1](true);
      await streamWithToolLoop(turn, updatedMessages, prefix, depth + 1);
      return;
    }

    if (continuation.kind === "cap-pause") {
      const stored = trimUnansweredServerToolUse(
        updatedMessages,
        "[Stopped: too many turn continuations]",
      );
      batch(() => {
        if (stored !== updatedMessages) {
          ts.messages[1](stored);
        }
        addDisplayItemsTo(ts, [
          {
            type: "system_notice",
            noticeType: continuation.noticeType,
            message: continuation.message,
            details: continuation.details,
          },
        ]);
      });
      return;
    }

    if (continuation.kind === "cap-tools") {
      // Resolve the pending tool_use blocks with error results before
      // stopping — a persisted conversation ending in an assistant turn
      // with unresolved tool_use blocks is rejected by the API on every
      // subsequent send, permanently breaking the conversation.
      batch(() => {
        ts.messages[1]([
          ...updatedMessages,
          {
            role: "user",
            content: buildCancelledToolResults(
              replyContent,
              "Tool execution stopped: too many tool calls in one turn",
            ),
          },
        ]);
        addDisplayItemsTo(ts, [
          {
            type: "system_notice",
            noticeType: continuation.noticeType,
            message: continuation.message,
            details: continuation.details,
          },
        ]);
      });
      return;
    }

    // Handle tool execution manually since streaming doesn't support toolRunner
    if (continuation.kind === "run-tools") {
      ts.isProcessingTools[1](true);
      const allResults = await answerCalls(
        turn,
        toolUseBlocksOf(replyContent),
        (block) =>
          runCall(
            turn,
            block,
            replyItems.callItems(block.id),
            turn.abort.signal,
          ),
      );

      // Check the turn's own conversation queue for user messages to inject
      // alongside tool results. Their display bubbles materialize here (they
      // rendered from the queue signal until now) and their senders'
      // promises resolve when this turn finishes. A stopped turn takes none:
      // the model never answers a stopped turn's results, so what is queued
      // drains into the next turn at the release instead.
      const queueEntries = turn.abort.signal.aborted
        ? []
        : ts.queuedMessages[0]();
      const queuedTexts = queueEntries.map((q) => q.text);
      const toolResultMsg = buildToolResultUserMessage(
        limitToolResultImages(updatedMessages, allResults),
        queuedTexts,
      );
      // A message typed mid-turn rides the tool-result message with its own
      // sections, so the model learns where the user is now and the gate's
      // reference moves with it; a bare tool-result message carries none.
      if (queuedTexts.length > 0) {
        const built = buildTurnSections(
          false,
          turn.conversationId,
          readConsumerBlocksForToolResults,
        );
        turn.viewReference = built.reference;
        attachSections(turn, toolResultMsg, built, updatedMessages);
      }

      const messagesWithToolResults = [...updatedMessages, toolResultMsg];
      // Stored before the typed messages' bubbles: a consumer render that
      // throws there must not leave them taken from the queue and unsent.
      batch(() => {
        ts.messages[1](messagesWithToolResults);
        if (queueEntries.length > 0) {
          ts.queuedMessages[1]([]);
          turn.resolveOnFinish.push(...queueEntries.map((q) => q.resolve));
          addDisplayItemsTo(
            ts,
            config.showSentContext
              ? getDisplayItemsFromMessage(
                renderOutgoingMessages([toolResultMsg])[0],
              )
              : queuedTexts.map((text) => ({
                type: "user_text",
                text: text.trim(),
              })),
          );
        }
      });

      if (turn.abort.signal.aborted) return;

      // Continue streaming with tool results (recursive call)
      ts.isStreaming[1](true);
      await streamWithToolLoop(
        turn,
        messagesWithToolResults,
        prefix,
        depth + 1,
      );
    }
  }

  // Drain the ACTIVE conversation's queue when its own turn lock is free.
  // The synchronous claim inside the effect makes a second mounted
  // instance's drain a no-op, not a second turn.
  createEffect(() => {
    const s = store();
    const id = conversationId();
    const turn = s.activeTurn[0]();
    const queue = s.queuedMessages[0]();

    if (turn !== null || queue.length === 0) return;

    s.queuedMessages[1]([]);
    const claimed = claimTurn(s, id);
    runTurn(
      claimed,
      queue.map((q) => q.text),
      false,
      queue.map((q) => q.resolve),
    );
  });

  // Stop operates on the ACTIVE conversation's turn — any instance's Stop
  // aborts it regardless of which instance started it. The abort signal
  // guarantees finalization (see raceAbort): Stop always releases the
  // conversation.
  function stopGeneration() {
    const s = store();
    const turn = s.activeTurn[0]();
    if (!turn) return;
    turn.abort.abort();
    if (turn.activeStream) {
      try {
        turn.activeStream.abort();
      } catch { /* swallow */ }
      turn.activeStream = null;
    }
    // Interruption path for a pending approval: the rejection resolves the
    // current block (the lifecycle's finally removes its card) while the
    // loop's abort race synthesizes cancelled results — a persisted
    // conversation can never dangle on an approval.
    const pending = turn.store.pendingDecision[0]();
    if (pending) pending.resolve({ kind: "interrupted" });
    clearInProgressItemsIn(turn.store);
  }

  function clearConversation() {
    clearConversationStore(conversationId());
  }

  // A retired model would 404 and a max_tokens above the model's cap would
  // 400 on every send until corrected, so neither is taken. Thinking and
  // effort stay as given: every request resolves them for its model, and
  // resolving them here would drop an effort a later model takes.
  function updateConfig(updates: Partial<AnthropicModelConfig>) {
    const { model, ...rest } = updates;
    Object.assign(modelConfig, rest);
    if (model !== undefined && !RETIRED_MODEL_IDS.includes(model)) {
      modelConfig.model = model;
    }
    modelConfig.max_tokens = clampMaxOutputTokens(
      modelConfig.max_tokens,
      modelConfig.model,
    );
    saveSettings(settingsKey, {
      model: modelConfig.model,
      max_tokens: modelConfig.max_tokens,
      output_config: modelConfig.output_config,
    });
  }

  function getConfig(): AnthropicModelConfig {
    return { ...modelConfig };
  }

  // The system text and the sections the next message would carry, for a
  // consumer's prompt panel: the controller's parts, the interaction log
  // peeked (its cursor stays), and the consumer hook, which a preview calls
  // like a send does, so a hook with side effects must not be previewed.
  // The sections are selected against the active conversation's history,
  // as the send would select them.
  function getNextTurnPreview(): {
    system: string;
    sections: EphemeralSection[];
  } {
    const system = config.system();
    const text = typeof system === "string"
      ? system
      : system.map((block) => block.text).join("\n\n");
    const vc = config.viewController;
    const consumer = readConsumerBlocks();
    const candidates = vc
      ? assembleTurnSections({
        ...vc._turnSectionParts(),
        digest: vc._peekForSend(conversationId()),
        consumer,
      })
      : assembleTurnSections({ consumer });
    return {
      system: text,
      sections: selectTurnSections(candidates, store().messages[0]()),
    };
  }

  // Resolves once the active conversation has no turn in flight and each
  // finished turn's record is written: at once when idle, otherwise with
  // the running turn's resolveOnFinish, which the finally reaches only
  // after it awaited the save. The check repeats after each wait because
  // the release drains a message queued mid-turn into the next turn before
  // the waiters resolve. A consumer handing the conversation to another tab
  // waits on it.
  function whenIdle(): Promise<void> {
    const turn = store().activeTurn[0]();
    if (!turn) return Promise.resolve();
    return new Promise<void>((resolve) => turn.resolveOnFinish.push(resolve))
      .then(whenIdle);
  }

  return {
    updateConfig,
    getConfig,
    messages,
    displayItems,
    isLoading,
    isStreaming,
    isProcessingTools,
    error,
    streamingItems,
    sendMessage,
    sendMessages,
    clearConversation,
    stopGeneration,
    toolRegistry,
    enqueueMessage,
    clearQueue,
    queuedMessages,
    pendingUserAction,
    decideApproval,
    conversationId,
    getNextTurnPreview,
    whenIdle,
  };
}

export type AIChatInstance = ReturnType<typeof createAIChat>;

// Thin instanceof adapter over the SDK error classes — all classification
// logic is pure in turn_logic.ts (getUserFacingAIErrorMessage). err.type is
// the API error body's type field; mid-stream errors (e.g. an
// overloaded_error SSE event) arrive with status undefined but a populated
// type. The pure classifier's status checks and string fallback also cover
// consumer apps bundling a second SDK copy, where instanceof fails.
function getUserFacingErrorMessage(err: unknown): string {
  if (err instanceof Anthropic.APIConnectionError) {
    return getUserFacingAIErrorMessage({
      isConnectionError: true,
      isApiError: true,
      message: err.message,
    });
  }
  if (err instanceof Anthropic.APIError) {
    return getUserFacingAIErrorMessage({
      isConnectionError: false,
      isApiError: true,
      type: err.type,
      status: err.status,
      message: String(err.message),
    });
  }
  return getUserFacingAIErrorMessage({
    isConnectionError: false,
    isApiError: false,
    message: err instanceof Error ? err.message : String(err),
  });
}
