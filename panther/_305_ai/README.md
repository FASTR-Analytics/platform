# AI Module

Minimal API for building AI applications with Claude.

All AI chat responses stream. The reply in flight shows as display items derived from the streamed message: each run of text and each thinking summary is its own item as it streams, a started tool call shows a loading card from its block's start, and the completed reply replaces them, in the order the model wrote its blocks. Each call's card stands at its place until the call returns, and its final item then takes the card's place. A call of a tool declared `kind: "read"` whose card awaits no user runs while the reply still streams, once the model has moved on to its next block, when every call before it in the reply ran so too: its card takes its place then, and the model reads its result with the others once the reply has ended. So a read must change nothing the user or a later call can see beyond its own result and card, and a record of the read itself (a log line, a last-read time), and be correct when its result goes unread (protocols/PROTOCOL_UI_AI_CHAT.md, rule 20).

Architecture and contract reference (turn model, wire format, views, gating, interactions, approval, navigation): see the repo-root **DOC_AI_CHAT.md**. This README is the quickstart.

## Chat Applications

```typescript
import { AIChat, AIChatProvider, createSDKClient } from "@timroberton/panther";

const anthropic = createSDKClient({ baseURL: "/api/ai" });
const system = () => "You are a helpful assistant.";

function App() {
  return (
    <AIChatProvider config={{ sdkClient: anthropic, system }}>
      <AIChat />
    </AIChatProvider>
  );
}
```

Model defaults live in panther, so an app names no model: it omits `modelConfig` and takes panther's model, thinking and effort on its next sync. An app with a need of its own overrides only the field concerned, such as a `max_tokens` cap:

```typescript
<AIChatProvider
  config={{ sdkClient: anthropic, system, modelConfig: { max_tokens: 4096 } }}
>
  <AIChat />
</AIChatProvider>;
```

A pane that calls `updateConfig`, `getConfig` or `sendMessage` itself builds the instance under the provider and hands it to `AIChat`, so the pane and the chat run one engine instance (one registry, one settings copy, one queue drain) instead of two:

```typescript
import {
  AIChat,
  type AIChatInstance,
  createAIChat,
} from "@timroberton/panther";

function ChatPane() {
  const chat: AIChatInstance = createAIChat();
  return (
    <>
      <SettingsButton onSave={(values) => chat.updateConfig(values)} />
      <AIChat chat={chat} />
    </>
  );
}
```

`whenIdle()` resolves once the active conversation has no turn in flight and its record is written, so a pane that hands the conversation to another tab waits on it first:

```typescript
async function handOver(chat: AIChatInstance, channel: BroadcastChannel) {
  await chat.whenIdle();
  channel.postMessage({ type: "take-over", id: chat.conversationId() });
}
```

`getEphemeralContext` gives the next message context of the app's own beside what the user typed: one block, or several, each its own section, so a block that holds is sent once and only the one that changed again. The engine calls it with `"send"` when it reads it for a message it sends, and with `"preview"` from `getNextTurnPreview()`. A hook with no side effect ignores the argument. A hook that empties a buffer does so on `"send"` only, so a prompt panel's preview leaves the buffer for the send; the ops awareness tracker reads its buffer both ways:

```typescript
const tracker = createOpAwarenessTracker({ source, connection });

<AIChatProvider
  config={{
    sdkClient: anthropic,
    system,
    getEphemeralContext: (use) => {
      const digest = use === "send" ? tracker.drain() : tracker.peek();
      return digest === null
        ? null
        : `What changed since your last turn:\n${digest}`;
    },
  }}
>
  <AIChat />
</AIChatProvider>;
```

Every page with a chat holds `globalThis.__aiChat`, the console object: getters that read the newest engine when called, for a person at the page's console or an agent driving the page. An app writes no code for it: `createAIChat` installs it, with no flag, and the engine's disposal removes it unless a newer engine's has replaced it. Its getters are `messages()` (the stored history, each user message's sections its typed `ephemeralSections`), `displayItems()`, `nextTurn()` (`getNextTurnPreview()`, which calls `getEphemeralContext` with `"preview"`), `tools()` (each registered tool's `{ name, description, inputSchema }`), `config()` (the model config), `view()` (`{ id, label, params }` of the controller's current view, or null without one), `conversationId()` and `isLoading()`. It writes nothing and records nothing: an agent acts through the page and reads what each action left.

```js
const chat = globalThis.__aiChat;
chat.view(); // { id: "figure", label: "Figure a1", params: { id: "a1" } }
chat.messages().at(-1); // the engine's own array: copy it before sorting or reversing
chat.nextTurn().sections; // what the next message would carry
```

## One-Shot Requests

`callAI`, `callAIStructured` and the one-shot types live in `_116_ai_one_shot`, which loads in Deno, so a server imports them from `mod.deno.ts`. `_305_ai` re-exports them, so a browser import is unchanged. `createSDKClient` stays here; a server builds its client with the SDK's own constructor.

Every request of `callAI` and `callAIStructured` streams and settles on its final message, the tool runner's requests included, so panther's default `max_tokens` is accepted (the SDK refuses a non-streaming request that could run past ten minutes). Both take `options?: { signal?: AbortSignal }`, passed to every SDK request of the call, and both return the `model` the response names.

```typescript
import Anthropic from "@anthropic-ai/sdk";
import { callAI, callAIStructured } from "@timroberton/panther";
import { z } from "zod";

const anthropic = new Anthropic({ apiKey: Deno.env.get("ANTHROPIC_API_KEY") });

const controller = new AbortController();
const result = await callAI(
  { sdkClient: anthropic },
  [{ role: "user", content: "Hello!" }],
  { signal: controller.signal },
);

const structured = await callAIStructured(
  { sdkClient: anthropic },
  [{ role: "user", content: "What is 2 + 2?" }],
  z.object({ answer: z.number() }),
  { signal: controller.signal },
);
// structured.data is { answer: 4 }, or null on a refusal, on max_tokens or
// when the text fails the schema; structured.model is the response's model.
```

### Trials

`runAITrials` asks the real model each question `runs` times, each a conversation of one user message sent through `callAI`, and returns what each trial did: its tool calls (`name`, `input`, `isError`), its answer, its stop reason and its usage. An approval tool is sent as defined and its call is answered with an error, since a trial has no user. Panther decides nothing: the app's check holds the questions and the pass rule. `readAITrial` reads one `callAI` result the same way. Full contract: DOC_AI_CHAT.md "Trials".

```typescript
import { runAITrials } from "@timroberton/panther";

const trials = await runAITrials(
  { sdkClient: anthropic, system: () => SYSTEM_PROMPT, tools },
  ["How many ANC1 visits were there in 2024?"],
  { runs: 10 },
);
// trials[0] holds the 10 trials of the first question.
const passed = trials[0].filter((trial) =>
  trial.toolCalls.some((call) => call.name === "getData") &&
  trial.toolCalls.every((call) => !call.isError)
);
```

A chat with a view controller sends every message from a view, so its trials name the view registry and send each question from a view, written as `setView` takes it. The question's message carries the view's label, state and instructions as the chat's message from that view does, and a view-bound tool runs gated against that view and handed its state. Full contract: DOC_AI_CHAT.md "Trials from a view".

```typescript
const trials = await runAITrials(
  { sdkClient: anthropic, system: () => SYSTEM_PROMPT, tools, viewRegistry },
  [
    { text: "How many ANC1 visits were there in 2024?", view: ["home"] },
    { text: "Make the bars green.", view: ["figure", { id, version: 1 }] },
  ],
  { runs: 10 },
);
```

## Custom Tools

```typescript
import { createAITool } from "@timroberton/panther";
import { z } from "zod";

const weatherTool = createAITool({
  name: "get_weather",
  description: "Get weather for a location",
  inputSchema: z.strictObject({ location: z.string() }),
  handler: async (input) => `Weather in ${input.location}: Sunny`,

  // Optional - customize labels shown to users:
  successMessage: (input) => `Weather retrieved for ${input.location}`,  // Default: "Tool success: get_weather"
  errorMessage: "Weather service unavailable",  // Default: "Tool feedback: get_weather"
});

// Use in chat
<AIChatProvider config={{ ..., tools: [weatherTool] }}>

// Use in one-shot
const result = await callAI({ ..., tools: [weatherTool] }, messages);
```

**Signaling failure from a handler:** throw `AIToolFailure` for any anticipated failure — model-correctable input problems (bad input, missing referent, precondition not met) AND anticipated operational failures (a failed server call). The model receives `is_error: true` with your message, while the UI shows a clean failure row without a stack trace. Do NOT return an error-shaped string — that renders as success and tells the model nothing failed. Any other throw — including assertion-style "should never happen" checks — is treated as a genuine bug and keeps the full stack-trace display. Full contract: DOC_AI_CHAT.md "Failure channel".

```typescript
import { AIToolFailure, createAITool } from "@timroberton/panther";

const tool = createAITool({
  name: "set_temperature",
  description: "Set the thermostat",
  inputSchema: z.strictObject({ zone: z.string(), celsius: z.number() }),
  handler: (input) => {
    if (!zones.has(input.zone)) {
      throw new AIToolFailure(`Unknown zone "${input.zone}"`);
    }
    // ...
    return "Done";
  },
});
```

Malformed tool input (failing the zod schema) is converted to `AIToolFailure` automatically, with a prettified per-field message.

**Showing the model an image:** a handler, or an approval's `commit`, returns an `AIToolOutput`. Each image is the file's bytes as base64 with no `data:` URL prefix, and the model sees them after the text, in the chat, through `callAI` and over MCP. In the chat an image is held for the turn that took it: the turn's later requests carry it, and at the turn's end it becomes a line of text, so the text beside it should say what it shows. A turn holds at most 20. Full contract: DOC_AI_CHAT.md "Output and images".

```typescript
import { AIToolOutput, createAITool } from "@timroberton/panther";

const tool = createAITool({
  name: "get_slide_image",
  description: "Shows a slide as it is drawn",
  inputSchema: z.strictObject({ slideId: z.string() }),
  handler: async (input) =>
    new AIToolOutput({
      text: `Slide ${input.slideId}`,
      images: [{
        mediaType: "image/jpeg",
        data: await renderSlideJpegBase64(input.slideId),
      }],
    }),
});
```

**A structured output, and what the model reads of it:** a tool that declares an `outputSchema` returns the value the schema describes, typed by it, and every surface carries its JSON form (over MCP as `structuredContent`). The model reads that JSON unless the tool says less in `describeForModel`, which returns a string or an `AIToolOutput` and is read on every surface, so its text says what the output holds. Full contract: DOC_AI_CHAT.md "Output and images".

```typescript
const tool = createAITool({
  name: "get_rows",
  description: "Reads the rows of a table",
  inputSchema: z.strictObject({ table: z.string() }),
  outputSchema: z.array(z.record(z.string(), z.number())),
  describeForModel: (rows) =>
    `${rows.length} rows; the first: ${JSON.stringify(rows[0])}`,
  handler: (input) => readRows(input.table),
});
```

## Views, Interactions, Approval, Navigation

The engine's organizing concept for "where the user is" and everything built on it. Full contracts in DOC_AI_CHAT.md; the shapes:

```typescript
import {
  AIChatProvider,
  buildToolCatalog,
  createAITool,
  createAIViewController,
  createNavigationTool,
  defineAIInteractions,
  defineAIViews,
  interaction,
  view,
} from "@timroberton/panther";

// 1. Views: declare once, sync from your navigation, get a per-turn
//    [Current view: …] section + typed tools.
const views = defineAIViews({
  home: view({ label: "Home" }),
  editing_slide: view<{ slideId: string }, SlideEditorContext>({
    label: (p, ctx) => `Editing slide ${p.slideId} of ${ctx.deckName}`,
    params: z.strictObject({ slideId: z.string() }),
    // What the view shows: a view-limited call made after the user moved to
    // another slide is refused until they write again.
    identity: (p, ctx) => ({ deckId: ctx.deckId, slideId: p.slideId }),
    // What changes without a navigation, a line or two on every message.
    state: (_p, ctx) => `Selected elements: ${ctx.selectedIds().join(", ")}`,
  }),
});

// 2. Interactions: "user actions since last message" digest, with echo
//    suppression for the AI's own edits (markAIEdit in mutating handlers).
//    relevantIn scopes an interaction to views, checked when notify records
//    the entry, and the line names that view:
//    `User edited slide s3. (in "Editing slide s3 of Deck A")`.
const interactions = defineAIInteractions({
  edited_slide: interaction<{ slideId: string }>({
    relevantIn: ["editing_slide"],
    coalesce: "count",
    format: (p, n) => n > 1 ? `User edited slide ${p.slideId} (×${n}).` : `User edited slide ${p.slideId}.`,
    echoKey: (p) => `slide:${p.slideId}`,
  }),
});

const vc = createAIViewController(views, {
  fallback: "home",
  interactions,
});
vc.setView("editing_slide", { slideId: "s3" }, editorContext); // from your nav sync sites
vc.notify("edited_slide", { slideId: "s3" });                  // from your UI events

// 3. Gated + view-typed tools: pass the (inert) registry and the handler
//    receives the live view state, narrowed to availableIn. The engine
//    injects it at execution — the tool closes over no controller.
const updateSlide = createAITool({
  name: "update_slide",
  description: "…",
  inputSchema: zUpdateSlide,
  viewRegistry: views,
  availableIn: ["editing_slide"],
  kind: "write",
  handler: (input, view) => view.context.setTempSlide(input), // typed
});

// 4. Approval (confirm-before-apply): declare `approval` instead of
//    `handler` — commit only runs after the user accepts.
const deleteSlide = createAITool({
  name: "delete_slide",
  description: "…",
  inputSchema: zDeleteSlide,
  viewRegistry: views,
  availableIn: ["editing_slide"],
  kind: "write",
  approval: {
    propose: (input, view) => ({
      preview: { title: `Delete slide ${input.slideId}?`, intent: "danger" },
      commit: () => view.context.deleteSlide(input.slideId),
    }),
  },
});

// 5. Built-in navigation tool: the model asks to move, YOUR callback routes;
//    the resulting setView events are attributed to the AI (never reported
//    as "User navigated" in the digest).
const navTool = createNavigationTool({
  viewRegistry: views,
  destinations: ["home", "editing_slide"],
  onAiNavigation: (target) => router.go(target),
});

// 6. Derived tool catalog for your system prompt.
const system = () => `${basePrompt}\n\n${buildToolCatalog(allTools)}`;

// 7. Every message keeps its sections on the wire, so the prompt cache and
//    preserved thinking stay valid and a view's instructions ride once per
//    text. Keep `system` fixed for the whole conversation (per-view text goes
//    in instructions and state).
<AIChatProvider config={{ ..., tools: [updateSlide, deleteSlide, navTool], viewController: vc }}>
```

Run `validateAIChatConfig(config)` in a committed smoke test — it performs all construction-time validation (duplicate names, the text editor's reserved tool name, availableIn ids, approval policy) without mounting anything.

A headless template shared with a server (an MCP surface) binds to the view per call with `bindAIToolToView`: `resolve` receives the view snapshot the engine read for the call's gate and returns the inner tool for it, and `availableIn` gates a template that declares none.

```typescript
import { AIToolFailure, bindAIToolToView } from "@timroberton/panther";

const readSlide = bindAIToolToView(
  views,
  readSlideTemplate, // headless: true, no availableIn
  (view) => {
    if (view.id !== "editing_slide") {
      throw new AIToolFailure("Open a slide first.");
    }
    return makeReadSlide(view.params.slideId);
  },
  { availableIn: ["editing_slide"] },
);
```

## Tool Results Display

Every tool call ends as a collapsible card. Expanded, both cards open with the input the model sent, under an `Input (tool name):` heading, so what the model asked for is read beside what came back.

**Success:**

- Shows the success message (e.g., "Weather retrieved")
- Click to expand and see the input and the result data

**Errors:**

- Shows the error message
- Click to expand and see the input, the error details and the stack trace (unexpected throws only — `AIToolFailure` renders without a stack section)

**Custom cards:** a tool's `displayComponent` receives `AIToolDisplayProps`, `{ input, structured?, view? }`: the call's input, parsed through the tool's input schema; its structured output, the value a tool with an `outputSchema` returned, typed by it and kept with the conversation, so the card draws the call's result from it after a reload as when the call returned, without computing or fetching it again; and the id and identity of the view the call ran in (`AIViewSnapshot`), stored with the card. A card keeps a structured output of at most `TOOL_DISPLAY_LIMITS.MAX_STRUCTURED_CHARS` characters of JSON; past it the card gets none and the model is told. Above the card the chat draws the call's details, the line described under **Success**, so the input the model sent and the result it read can be read beside any card; the tool's `successMessage` labels the line. Full contract: DOC_AI_CHAT.md "Tools" and "Output and images".

```typescript
const showRows = createAITool({
  name: "show_rows",
  description: "Shows the rows of a table to the user",
  inputSchema: z.strictObject({ table: z.string() }),
  outputSchema: z.array(z.record(z.string(), z.number())),
  describeForModel: (rows) =>
    `${rows.length} rows; the first: ${JSON.stringify(rows[0])}`,
  displayComponent: (p) => <RowsTable rows={p.structured ?? []} />,
  handler: (input) => readRows(input.table),
});
```

**Width:** `AIChat`'s `contentWidth`, a CSS length (default `48rem`), is the widest the transcript's items and the composer are set, centred in a wider chat. No card is set wider: a figure or a slide lays out in its fixed frame whatever width it is shown at, so a wider card would only enlarge it, and content that cannot be read at the content width is content to change.

## Custom Renderers

`AIChat`'s `customRenderers` prop is an `AIChatDisplayRegistry`: one optional component per kind of display item (`userText`, `assistantCompletedText`, `assistantStreamingText`, `toolLoading`, `toolSuccess`, `toolError`, `systemNotice`, `thinkingSummary`, `approvalPending`, `approvalDecision` and `default`). Every slot's default is exported under the matching `AIChat*` name (`AIChatToolError`, `AIChatSystemNotice`, ...), so a custom renderer can take one case and hand the rest back to the default:

```tsx
const customRenderers: AIChatDisplayRegistry = {
  systemNotice: (p) =>
    p.item.noticeType === "turn_error" && isQuotaRejection(p.item.details)
      ? <QuotaBox details={p.item.details} />
      : <AIChatSystemNotice item={p.item} />,
};
```

## Built-in Tools

Enable Anthropic's built-in tools with a simple boolean or config object:

```typescript
<AIChatProvider
  config={{
    sdkClient: anthropic,
    system,
    builtInTools: {
      webSearch: true,                    // Enable with defaults
      webFetch: { max_uses: 3 },          // Enable with config
      bash: true,                         // Enable bash execution
      textEditor: true,                   // Enable file editing
    },
  }}
>
```

### Web Search Options

```typescript
builtInTools: {
  webSearch: {
    max_uses: 5,                          // Limit searches per request
    allowed_domains: ["example.com"],     // Only search these domains
    blocked_domains: ["spam.com"],        // Never search these domains
    user_location: {
      type: "approximate",
      country: "US",
    },
  },
}
```

### Web Fetch Options

```typescript
builtInTools: {
  webFetch: {
    max_uses: 3,
    allowed_domains: ["docs.example.com"],
    citations: { enabled: true },
    max_content_tokens: 10000,
    // Where fetchable URLs may come from. A source left out keeps the API's
    // default. Here: not URLs the user typed, and only URLs a web search found.
    url_sources: {
      user_input: { type: "none" },
      server_tool_results: {
        type: "only",
        tools: [{ type: "tool_reference", name: "web_search" }],
      },
    },
  },
}
```

## API

**Components:**

- `AIChat` - Complete chat UI
- `AIChatProvider` - Config provider
- `AIChatUserText`, `AIChatAssistantCompletedText`, `AIChatAssistantStreamingText`, `AIChatToolLoading`, `AIChatToolSuccess`, `AIChatToolError`, `AIChatSystemNotice`, `AIChatThinkingSummary`, `AIChatApprovalPending`, `AIChatApprovalDecision`, `AIChatDefaultItem` - The default renderer of each `AIChatDisplayRegistry` slot

**Functions:**

- `createSDKClient()` - Configure SDK
- `createAIChat()` - One engine instance; pass it to `AIChat` as `chat` when the pane needs it too
- `createAITool()` - Define custom tools; add `viewRegistry` for view-typed tools (compile-checked `availableIn`, narrowed handler view state)
- `AIToolOutput` - What a handler or a `commit` returns to send images with its text, or a tool's `describeForModel` returns for a structured output
- `aiToolFactory(registry)` - Binds one registry once; the recommended form for an app with a single view registry
- `bindAIToolToView(registry, template, resolve, options?)` - Resolves a tool's inner implementation per call from the view the call runs in
- `callAI()` - One-shot request, with tools (from `_116_ai_one_shot`, loads in Deno)
- `callAIStructured()` - Schema-constrained one-shot request (from `_116_ai_one_shot`, loads in Deno)
- `view()` / `defineAIViews()` / `createAIViewController()` - View system
- `interaction()` / `defineAIInteractions()` - Interaction log; each action is reported against the view it happened in
- `createNavigationTool()` - Built-in "the model asks to move" tool
- `buildToolCatalog()` - Derived tool list for prompt composition
- `validateAIChatConfig()` - Construction-time validation without mounting

**Types:**

- `AIChatConfig`
- `AIChatDisplayRegistry` - the `customRenderers` prop of `AIChat`
- `AIChatInstance` - what `createAIChat()` returns; `AIChat`'s `chat` prop; its `getNextTurnPreview()` gives the system text and the sections the next message would carry, for a prompt panel, and its `whenIdle()` resolves once the active conversation has no turn in flight and its record is written
- `AnthropicModelConfig`
- `BuiltInToolsConfig`
- `CallAIConfig`
- `CallAIOptions`
- `CallAIResult`
- `CallAIStructuredConfig`
- `CallAIStructuredResult`
- `WebSearchToolConfig`
- `WebFetchToolConfig`
