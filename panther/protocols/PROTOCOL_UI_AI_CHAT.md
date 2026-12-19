# Protocol: AI Chat Surfaces

**Scope:** UI

How to build an AI chat surface on panther's `_305_ai` engine: views, tools, gating, interactions, approval, prompt composition. The full architecture and contract reference is `DOC_AI_CHAT.md` at the panther repo root (not synced); quickstart snippets are in `modules/_305_ai/README.md` (synced). This protocol is the rulebook a consumer app must follow.

## Rules

1. **Tools come from `createAITool`**: never hand-build `SDKTool` objects (bypasses the schema guard and availability hints; unsupported path)
2. **One view registry per surface, one module-level controller**: tools type against the inert `defineAIViews` registry object; pairing is object identity, so every tool and the chat's controller must share the SAME registry object
3. **The controller is imperative**: call `setView`/`clearView` from EVERY navigation sync site (tab effects, editor mount/unmount/teardown); a missed site leaves the gate admitting execution against a torn-down context
4. **Gate with `availableIn`, a whitelist**: family guards ("not while editing anything") stay one-line in-handler checks; situational redirects go in tool DESCRIPTIONS, never in gate messages; a view whose tools act on one entity or package declares `identity`, so a move inside it (another slide of the same deck) refuses a call planned for the old one
5. **`AIToolFailure` for every anticipated failure** (bad input, missing referent, failed server call); plain `Error` is reserved for bugs, including deliberate invariant throws. Handlers throw; they never return error-shaped strings
6. **Every write tool gets approval or an explicit exemption**: set `approvalPolicy: { requireForKind: "write", requireKind: true }` and tag every tool with `kind`
7. **`propose` is read-only; the mutation lives in `commit`**: `markAIEdit` calls belong in `commit` (or plain write handlers), never in `propose`
8. **Mark AI edits for echo suppression**: every persist path whose change comes back on a push channel calls `markAIEdit(key)` with a payload-bearing key matching the interaction's `echoKey` (a constant key over-suppresses)
9. **Clear the interaction log on consumer scope change**: the controller is a singleton but its log is scope-local data; call `clearInteractionLog()` where the new scope (project/workspace) mounts. Activation (mount, create, switch, after a delete) moves a conversation to the log's end, so it hears only what happens after
10. **Keep the system prompt byte-stable across navigation**: per-view `instructions` use `"ephemeral"` delivery. The system prompt stays fixed for the whole conversation: per-view and per-package text goes in view `instructions`, view `state` and consumer blocks, never in `system`
11. **No hand-maintained tool lists in prompt text**: render tool names/descriptions with `buildToolCatalog(tools)`; a hand list drifts from the registry immediately
12. **Validate the real config in dev**: call `validateAIChatConfig(config)` on the fully-assembled config under `import.meta.env.DEV`, so tool mistakes fail on page load, not in a live conversation
13. **AI-driven navigation must keep the attribution window open**: `onAiNavigation` awaits routing to genuine completion, or the code that performs the late `setView` calls `viewController.markAINavigation()` itself
14. **Declare `headless: true` on tools that operate on persisted data**: such tools take explicit ids as input; view `context` is reserved for tools that genuinely operate on live unsaved state (chat-only, correctly). Absent flag = chat-only. Never combine `headless` with `availableIn`, `kind: "nav"`, or view-typed approval (construction throws); plain-shape approval is allowed and drives the MCP approval flow
15. **The MCP surface is `createMCPServer` over the same tools array**: declare the same `approvalPolicy` as the chat (an unapproved write in the exposed subset fails boot, not the allowlist's problem); grounding is a ≤2KB `instructions` pointer plus a `groundingResource` thunk (served as a resource AND the `get_overview` tool); slow hydration goes behind `ready`, never blocks serving. Run `validateMCPServerConfig(config)` in the consumer's browser smoke test: it needs no Deno graph
16. **Keep the headless subset's module graph browser-free at source**: the typecheck will NOT catch browser APIs (app graphs carry the `dom` lib) and only `window`/`document`/`indexedDB` crash at import; `localStorage` and `navigator` run silently under Deno with wrong semantics. Guard those at source (`typeof` checks or injection) and probe the built host by constructing every factory under plain Deno
17. **Return an image only when the model must look**: a handler or a `commit` returns `new AIToolOutput({ text, images })` when the model has to see a render (a slide, a page, a figure) to judge something text cannot tell it, such as whether a dense table can be read. An image is held for the turn that took it: every request of that turn carries it, and at the turn's end it becomes a line of text saying an image was shown there. So return as few as the judgement needs, no larger than is legible (about 1,000 px wide), and say in the tool's description when to call it. `data` is the file's bytes as base64 with no `data:` URL prefix. Panther throws for an image the API would refuse: a type other than JPEG, PNG, GIF or WebP, a file that is not of its stated type, more than 10 MB of base64, or a side over 3,000 px. A turn holds at most 20 images: a call past that keeps its text and loses its images, with a line telling the model it can look again after the user's next message. The tool's text is what the next turn has, so it records what each image showed. A tool that declares an `outputSchema` returns the value the schema describes, never an `AIToolOutput`: it shows the model images, or less than that value, by returning an `AIToolOutput` or a string from its `describeForModel`, which every surface reads, MCP included, so its text says what the output holds and never what a card shows
18. **A card shows a call's result by drawing from `structured`**: a tool whose `displayComponent` shows what the call computed or read (a figure from rows, a table, a converted slide) declares an `outputSchema`, returns that result from its handler or `commit`, and draws the card from the `structured` prop, never by computing or fetching it again. The conversation keeps it, so the card after a reload is the card the user saw, and the card gets it parsed through the schema, so an older record whose shape the schema no longer takes gives none. Hold the result under `TOOL_DISPLAY_LIMITS.MAX_STRUCTURED_CHARS` (200,000 characters of JSON): past it the card gets none and the model is told
19. **Tell the model how a drawing fits**: a tool that draws, writes or reads back a figure or a page sets the fit description of its measure into what the model reads, whether the content fits or not: `describeFigureFit` or `describePageFit` (or `describeMarkdownFit`), resolved with the app's `t3` or `resolveTS` in the language the model reads, after the text says which figure or page it is of and what it shows (rule 21). The measure is the one the drawing was made from: a tool image's `measured`, an export's `measured`, or, for a figure told of without an image, `measureFigureInFrameBrowser` or `measureFigureInFrameDeno` in the frame the user's screen draws it in. A page's names come from the app (`PageNames`): its layout nodes by what the model calls them. The tool words no overflow cause itself, and states no fit of its own
20. **`kind: "read"` is a promise the chat acts on**: declare it only on a tool whose call changes nothing a person or a later call can see beyond its own result and card, and a record of the read itself (a log line, a last-read time), and is correct when its result goes unread. The chat runs a read's call while the reply that asks for it still streams, as soon as a later part of the reply shows the call whole, and drops its result and card when that reply is stopped or fails; once a conversation is long, the API clears an older read's result from what the model reads, the chat keeping it, so the model reads it again by calling again; the MCP door sends it as `readOnlyHint`, on which a client runs the call out of order with others. A tool that writes, moves the view, or changes anything else the user sees takes the kind that says what it does. A read whose card waits on the user sets `awaitsUserAction`, as `ask_user_questions` does, and runs only once its reply has ended
21. **Tell the model what a drawing shows**: a tool that draws, writes or reads back a figure sets `describeFigure` of its inputs into what the model reads, and, where it holds the figure's measure, `describeFigureFit` after it; a tool that draws, writes or reads back a page sets `describePage` of its inputs, and, where it holds the page's measure, `describePageFit` after it. Each is resolved with the app's `t3` or `resolveTS` in the language the model reads, after the text says which figure or page it is of. The values the app drew the figure to show go in `alwaysStated`, so they are stated with their rank however many values the figure has; a page's figures take theirs through `PageDescriptionOptions.figure`, by the id of the node that holds each; and a page's names are the `PageNames` its fit description takes. The tool never sets a figure's rows: what the figure draws is not its rows, and rows reach a model through a tool whose work is to read data

## Input schemas: two decisions

Closed schema (every object in a tool input is `z.strictObject`): required. `createAITool` refuses an open object.

- Applies to: every `createAITool` input, every view's `params`, and the `input` of every op with `exposure.ai` or `exposure.headless: true`, which the ops kernel refuses at boot.
- Why: an open schema drops a misspelled key and runs the tool. A closed one refuses it by name, for the model, MCP and HTTP.
- Evidence: 2026-10-29, 100 calls without strict tool use on Sonnet 5 and Opus 5, no key the schema does not declare (panther `tools/ai_tool_probe/`, mode `strays`, `out/strays_2026-10-29.txt`).
- Reopen only if: the probe reproduces a stray key. The fix is then to drop `_`-prefixed keys in `parseToolInput`. Schemas stay closed.

Strict tool use (the API's `strict: true` on a tool definition): never send it.

- Why: the API refuses every app's tool set.
- Evidence: 2026-04-21, a 400 on `maxItems`. 2026-10-29, a 400 "The compiled grammar is too large" for every app (panther `tools/ai_tool_probe/`, mode `sets`, `out/sets_2026-10-29.txt`).
- Reopen only if: the API's limits change and the probe's tool sets compile.

## Ops-projected surfaces

A chat surface whose tools are a projection of an ops registry (`opsToAITools(ops, { run })` over panther `_114_ops`) satisfies this protocol differently, by construction:

- Rule 1 holds: `opsToAITools` builds every tool through `createAITool` internally: nothing is hand-built.
- Rule 6's mechanism moves: approval is declared per op in the registry (`approval` / `approvalExempt`, boot-enforced by the kernel) and the projection carries it, so the chat config declares NO `approvalPolicy`: declaring one there would be a second, driftable copy of the registry's policy.
- Rules 2–4 and 13 (view registry, controller, `availableIn` gating) apply only when the surface ALSO has view-gated tools; a pure ops projection has none and omits the controller.
- Rule 12 still applies verbatim: `validateAIChatConfig(config)` runs on the real assembled config under `import.meta.env.DEV`.
- Rules 17 and 18 apply through the registry and the projection: every read or write op's `output` is its tool's `outputSchema`, so its result is the structured output. What the model reads of it, when less than its JSON, is declared once in `defineOps<Auth>()(ops, describeForModel)`, each entry typed by its op's output, so the chat's tools, the trials' and the MCP door's all read it. An op's card is named in the client's projection, `opsToAITools(ops, { run, displayComponents })`, each typed by its op's input and output; a name that is not an op given to the AI throws.
- Rule 19 applies through the same `describeForModel`: an op that draws, writes or reads back a figure or a page measures it in its handler and carries the fit description of that measure in its output, and its `describeForModel` sets it into what the model reads, so the chat, the trials and the MCP door all tell it.
- Rule 20 applies through the registry: an op's `kind: "read"` is the declaration its projected tool carries, so an op declared a read meets the rule in its impl and in everything the impl calls, its provenance record being the record of the read itself.
- Rule 21 applies through the same `describeForModel` as rule 19: an op that draws, writes or reads back a figure or a page carries its figure description or page description in its output, and its `describeForModel` sets it into what the model reads before the fit description, never the figure's rows, so the chat, the trials and the MCP door all tell what it shows.

## Do / Don't

### View gating

```tsx
// ❌ DON'T: hand-rolled mode guard in the handler
handler: (input) => {
  if (aiContext().mode !== "editing_report") {
    throw new Error("Only available in the report editor");
  }
  …
}

// ✅ DO: declarative gate; handler receives the narrowed live view
createAITool({
  viewRegistry: appViews,
  availableIn: ["editing_report"],
  kind: "write",
  handler: (input, view) => view.context.getFigures(),
});
```

**Why:** the engine refuses out-of-view executions with a standardized self-correcting message before the handler runs, and the narrowed view type makes mode-guard boilerplate unwritable.

### Failure channel

```tsx
// ❌ DON'T: plain Error for an anticipated failure, or error-shaped returns
if (!res.success) throw new Error(res.err);
if (!row) return "Error: indicator not found";

// ✅ DO: AIToolFailure for anything anticipated; plain Error only for bugs
if (!res.success) throw new AIToolFailure(res.err);
if (!row) throw new AIToolFailure(`No indicator with id ${input.id}.`);
if (block.type === undefined) throw new Error("unreachable: unsized block"); // bug detector
```

**Why:** the wire content to the model is identical; the classification controls timeline rendering (clean row vs stack trace), and a stack for an anticipated failure points at the throw site, not the cause.

### Images

```tsx
// ❌ DON'T: a data: URL as the data, or text that does not say what the image shows
const data = canvas.toDataURL("image/jpeg");
return new AIToolOutput({
  text: "Done",
  images: [{ mediaType: "image/jpeg", data }],
});

// ✅ DO: the file's bytes alone, beside text that names what each image is
const data = canvas.toDataURL("image/jpeg").split(",")[1];
return new AIToolOutput({
  text: "Slide 3 as drawn.",
  images: [{ mediaType: "image/jpeg", data }],
});
```

**Why:** the API takes base64 without the prefix, so panther refuses the first form before it reaches a request, and the model reads an image better when the text beside it says what it shows.

### How a drawing fits

```tsx
// ❌ DON'T: the app's own words for the causes, and nothing when it fits
const fit = drawn.measured.overflow
  ? `Overflows: ${
    drawn.measured.overflowCauses.map((c) => c.where).join(", ")
  }.`
  : "";
return new AIToolOutput({
  text: `${describeDrawnToolImage("Figure 2", drawn)}. ${fit}`,
  images: [drawn.image],
});

// ✅ DO: which figure it is, then the fit description of the measure it was drawn from
return new AIToolOutput({
  text: `${describeDrawnToolImage("Figure 2", drawn)}. ${
    t3(describeFigureFit(drawn.measured))
  }`,
  images: [drawn.image],
});
```

**Why:** the fit description states the whole measure in the reader's words, says that the content fits where it does, and is written in every language panther has, so a model told nothing of a figure that fits cannot take it for one never measured, and no app writes the measure's meaning again from its causes.

### What a drawing shows

```tsx
// ❌ DON'T: the figure's rows, which the model has read already and the figure does not draw as they stand
return `Drew ${name}. ${t3(describeFigureFit(measured))}\n${
  rows.map((row) => JSON.stringify(row)).join("\n")
}`;

// ✅ DO: which figure it is, what it shows, then how it fits
return `Drew ${name}. ${t3(describeFigure(inputs, { alwaysStated }))} ${
  t3(describeFigureFit(measured))
}`;
```

**Why:** a figure draws its transformed data, sorted, relabelled, folded and stacked, and its rows hold none of that, so a model told the rows must rebuild the figure or misread it; the figure description states the figure as it is drawn, at a length that does not grow with the figure, in every language panther has, and a page description states a page's texts, its arrangement and each of its figures the same way.

### Session mode and presentation

```tsx
// ❌ DON'T: throws at construction: the modal has no "don't ask again" affordance
approval: { propose, mode: "session", presentation: "modal" }

// ✅ DO: session mode requires the inline card
approval: { propose, mode: "session", presentation: "inline" }
```

### Prompt composition

```tsx
// ❌ DON'T: a hand-typed tool list in any prompt text
const system = () => `${base}\n- get_figures: reads the figures`;

// ✅ DO: the catalog composed once into the byte-stable system prompt
const toolCatalog = buildToolCatalog(tools);
const system = () => `${base}\n# Available Tools\n${toolCatalog}`;
```

**Why:** the catalog is the registry, so it cannot drift from it, and its output is byte-stable, so the system cache breakpoint keeps hitting.

### Echo suppression keys

```tsx
// ❌ DON'T: constant key (suppresses every entry of the interaction for 30s)
appViewController.markAIEdit("deck_changed");

// ✅ DO: payload-bearing key matching the interaction's echoKey
appViewController.markAIEdit(`slide:${res.data.id}`);
// interaction: echoKey: (p) => `slide:${p.slideId}`
```

Mark the ids the server actually mutated (from the response: the ±TTL window is order-independent, so a push event arriving before the mark is still suppressed), not the ids that were requested.

## Patterns

### Surface setup (registry, controller, factory, config)

```tsx
// ai_views.ts: one module, one registry object, one controller
export const appViews = defineAIViews({
  viewing_home: view({ label: "Home" }),
  editing_report: view<ReportParams, ReportEditorContext>({
    label: (p) => `Editing report ${p.reportId}`,
    params: z.strictObject({ reportId: z.string() }),
    instructions: REPORT_EDITING_INSTRUCTIONS, // ephemeral delivery (default)
  }),
});
export const appViewController = createAIViewController(appViews, {
  fallback: "viewing_home",
  interactions: appInteractions,
});
export const createAppAITool = aiToolFactory(appViews); // recommended form

// index.tsx: assemble, then validate the REAL config in dev
const tools = buildTools();
const toolCatalog = buildToolCatalog(tools);
const config: AIChatConfig = {
  tools,
  viewController: appViewController,
  approvalPolicy: { requireForKind: "write", requireKind: true },
  system: () => buildSystemPrompt(toolCatalog),
  …
};
if (import.meta.env.DEV) validateAIChatConfig(config);
```

Every navigation sync site calls the controller: the tab effect (`setView(TAB_TO_VIEW[tab()])` from a typed `Record<TabOption, ViewId>` so a new tab fails typecheck), and each editor's mount/teardown. If the app has switchable scopes (projects/workspaces) in one SPA session, the scope root calls `appViewController.clearInteractionLog()` on mount.

`maxTurnContinuations` caps one turn: the most tool rounds and `pause_turn` resumes it may run before it ends with a `turn_limit` notice, which tells the user to send a new message to carry on. Omit it for panther's default of 100, and pass a positive integer only when a surface's turns need a different cap. `validateAIChatConfig` throws on anything else. A chat that sets it passes the same value to its trials' `runAITrials` config, so a trial runs as far as the chat's turn does.

### Approval tool

```tsx
createAppAITool({
  name: "delete_indicators",
  kind: "write",
  availableIn: ["editing_indicators"],
  inputSchema: z.strictObject({ ids: z.array(z.string()) }),
  approval: {
    presentation: "modal",
    propose: (input, view) => {
      const rows = load(input.ids); // read-only phase
      if (rows.length === 0) return { invalid: "No matching indicators." };
      if (unchanged(rows)) return { skip: "Already deleted." };
      return {
        preview: {
          title: "Delete indicators",
          changes: rows.map((r) => ({
            label: r.code,
            before: r.label,
            after: ".",
          })),
          intent: "danger",
          confirmLabel: "Delete",
        },
        stillValid: () => rowsStillExist(input.ids),
        commit: async () => {
          const res = await serverActions.deleteIndicators(input.ids);
          if (!res.success) throw new AIToolFailure(res.err);
          for (const id of res.data.deletedIds) {
            appViewController.markAIEdit(`indicator:${id}`);
          }
          return `Deleted ${res.data.deletedIds.length} indicator(s).`;
        },
      };
    },
  },
});
```

Detected no-ops return `{ skip }`; validation failures return `{ invalid }` (maps to `AIToolFailure`); a domain review UI (staged diff) replaces the card/modal via `customProposalUI(signal)`: clean up when the signal aborts, and still supply `preview` (it is the timeline's decision record).

### Interactions registry

```tsx
export const appInteractions = defineAIInteractions({
  edited_slide: interaction<{ slideId: string }>({
    relevantIn: ["editing_slide_deck", "editing_slide"],
    filter: (p, view) => view.context.getSlideIds().includes(p.slideId),
    echoKey: (p) => `slide:${p.slideId}`,
    format: (p) => `Edited slide ${p.slideId}`,
  }),
  …
});
```

User-action sources (editor notify wrappers, push-channel listeners) call `appViewController.notify("edited_slide", { slideId })`. AI edit paths do NOT route through the user notify wrappers: they use the raw setters and rely on `markAIEdit` for the push-channel echo. Navigation reporting (`__navigation` digest) comes free once interactions are configured.

### Navigation tool

```tsx
const navTool = createNavigationTool({
  viewRegistry: appViews,
  destinations: ["viewing_home", "viewing_reports"], // explicit allowlist:
  // exclude deep editor views reachable only through app state
  onAiNavigation: async (target) => {
    await router.go(target); // await REAL completion, or markAINavigation()
    //                          again from the code that fires the late setView
  },
});
```

The tool never calls `setView`: the app's own sync sites do. Refusals throw `AIToolFailure` from `onAiNavigation`. A plain tool that navigates instead (soft-return refusal semantics) must call `viewController.markAINavigation()` immediately before triggering the view change, or the move misreports as a user action in the next digest.

### Sharing tools between the SPA chat and an MCP host

Tool definitions that both surfaces consume live in the app's shared `lib/` (compiled into the Deno server and the Vite client) as factories over an injected environment (one definition AND one handler for both):

```ts
// lib: the env seam + a factory
export type AppAIToolEnv = {
  serverActions: ServerActionsType;
  getItems: (…) => Promise<…>; // each getter fronts one server action
};
export function getSharedToolsForMetrics(env: AppAIToolEnv, projectId: string, …) {
  return [createAITool({ name: "get_metric_data", headless: true, kind: "read",
    /* handler calls env.getItems / env.serverActions.* only */ })];
}

// SPA: injects cache-backed getters (reactive caches + request queues)
// Host: injects direct server-action fetches
```

The host itself is a plain-Deno stdio entry with zero protocol code and zero client-src imports: register a token transport (`setServerActionTransport`), hydrate a plain snapshot (mutate captured arrays IN PLACE so boot-time factory captures stay live), build the shared factories, and call `createMCPServer({ instructions, groundingResource, tools, approvalMode:
"elicit", approvalPolicy, ready }).serveStdio()`. UI-purpose and view-gated tools stay client-resident and off the MCP surface.

## Checklist

- [ ] No hand-built `SDKTool` objects; every tool is `createAITool` / `aiToolFactory` / `createNavigationTool`
- [ ] Exactly one `defineAIViews` registry object per surface; all tools and the chat's `viewController` reference it
- [ ] Every navigation source (tab switch, editor mount/unmount) has a `setView`/`clearView` sync site
- [ ] No in-handler mode guards that test only the view id (use `availableIn`); remaining in-handler guards are family guards or deliberate, documented omissions
- [ ] Every view whose tools act on one entity or package declares `identity` (the entity, and any package and scope around it)
- [ ] No `throw new Error` in tool handlers except invariant/bug detectors; anticipated failures are `AIToolFailure`
- [ ] A tool that returns images says in its description when to call it, returns few, at a legible size, as bare base64, and its text records what each image showed, since the next turn has the text alone; a tool with an `outputSchema` returns them, or less than its structured output, from `describeForModel`, whose text says what the output holds
- [ ] Every tool that draws, writes or reads back a figure or a page sets the fit description of its measure (`describeFigureFit`, `describePageFit`) into what the model reads, whether it fits or not, and words no overflow cause itself
- [ ] Every tool that draws, writes or reads back a figure or a page sets what it shows (`describeFigure`, `describePage`) into what the model reads, before its fit description, and never a figure's rows
- [ ] A card that shows a call's result draws it from `structured`, the tool's `outputSchema`'s value, never by computing or fetching it again, and the result stays under `TOOL_DISPLAY_LIMITS.MAX_STRUCTURED_CHARS`
- [ ] `approvalPolicy: { requireForKind: "write", requireKind: true }` set; every tool declares `kind`; unapproved write tools are in `exempt`
- [ ] Every tool and op declared `kind: "read"` changes nothing a person or a later call can see beyond its own result and card, and a record of the read, and is correct when its result goes unread; a read whose card waits on the user sets `awaitsUserAction`
- [ ] No `markAIEdit` inside `propose`; persist-path writes mark payload-bearing keys that match interaction `echoKey`s
- [ ] `clearInteractionLog()` called at each scope root if scopes are switchable within one SPA session; a conversation hears only actions after its activation
- [ ] Tool names and descriptions in prompt text come from `buildToolCatalog`, never a hand-maintained list; nothing per-view or per-package in `system` (it goes in `instructions`, `state` or consumer blocks)
- [ ] `validateAIChatConfig(config)` runs on the real assembled config under `import.meta.env.DEV` for every surface
- [ ] No `mode: "session"` combined with `presentation: "modal"`
- [ ] Tools on persisted data declare `headless: true` with explicit-id inputs; no `headless` + `availableIn`/`nav`/view-typed approval
- [ ] If an MCP surface exists: `createMCPServer` declares the chat's `approvalPolicy`; `validateMCPServerConfig` runs in a browser smoke test; the headless subset's graph has no unguarded `localStorage`/`navigator`/`window`/`document`
