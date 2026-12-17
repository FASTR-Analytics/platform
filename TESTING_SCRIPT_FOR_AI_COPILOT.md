# Testing script for the AI copilot

A script for a fresh agent with the Playwright MCP tools. The operator runs it with one line, for example "run TESTING_SCRIPT_FOR_AI_COPILOT.md on https://demo.fastr-analytics.org" or "... on https://nigeria.fastr-analytics.org read-only". The agent reads this file top to bottom and executes it as written. Run it with an Opus or Fable agent: the hard part is judging whether a screenshot matches a claim and noticing when the copilot's account disagrees with the wire, and a smaller model misses those.

Two arguments:

- **The instance URL.** Required.
- **`read-only`.** Optional. Skips every section marked WRITE, so nothing is created or changed on the instance.

What this script covers: the chat beside the shell, its view tracking, its reads, its deck, report, figure-editor and HFA tools, approvals, documents, the prompt library, settings, persistence, tab ownership and the usage governance. It does not cover the `/mcp` endpoint.

## 1. Rules for the agent running this

1. **Three sources of truth, in this order.** For every step you have (a) the wire and the engine through `window.__copilot`, (b) the page itself through snapshots and screenshots, and (c) what the copilot says. A step passes on (a) and (b). (c) is recorded and compared with (a) and (b); a disagreement between what the copilot says and what actually happened is itself a finding, often the most important one.
2. **Every product write is confirmed by a screenshot of the product.** After the copilot creates or changes a slide, a report body, a figure, take a screenshot of the slide canvas or the report preview and describe in the results file what the screenshot shows. A write confirmed only by the copilot's reply or by a tool's success row is NOT confirmed.
3. **Ask the copilot what it saw after every action.** The standard follow-up is: "In at most five lines, in English: what did you just do, which tools did you call, and what do you see now?" Record its answer next to the ground truth.
4. **Never trust a tool's success text without the wire.** Read the tool_use and tool_result blocks through the hook (helper H3 below). A tool_result with `is_error: true` is a refusal or a failure even when the copilot's prose sounds fine.
5. **Check the cached prefix after every send.** Run H8 after every turn. The system text and the tools array must be identical to the previous request's, except in section E where the model is changed on purpose. A difference anywhere else is a FAIL on that step, whatever else passed.
6. **One results file.** Create `copilot_test_results_<instance>_<date>.md` in your scratchpad directory at the start and append to it after every step: step id, what you sent, the tools called with error flags, the H8 result, the ground truth, the copilot's account, the screenshot path, PASS or FAIL, and one line on the failure if any. The final report in the chat is a summary of that file plus its path.
7. **Stop conditions.** Stop the run and report if: the chat answers with a rate-limit box ("Daily AI usage limit reached" or the country limit), a request returns a status other than 200 three times in a row, or a WRITE step leaves the instance in a state you cannot clean up. Otherwise a failing step is recorded and the run continues.
8. **Language.** A French or Portuguese instance shows French or Portuguese labels and the copilot may answer in that language. Gate on view ids from the hook, not on label text. Where this script names a button, the French and Portuguese labels are given in brackets.
9. **Do not fix anything.** This is a test run. Record, do not repair.
10. **Budget.** The whole run is around 100 model turns and two to three hours. Under `read-only` it is around 35 turns.

## 2. Setup

### 2.1 Browser and sign-in

1. Call `browser_navigate` with the instance URL.
2. Take a snapshot. If the page shows the sign-in form (the text "Sign in to FASTR" or an email and password form), tell the operator: "Please sign in in the Playwright browser window, then say done." Then poll with `browser_wait_for` (time 20) and a snapshot until the shell is visible: the left rail with Products, Results packages, Explore and Data, or the AI panel. Wait up to fifteen minutes.
3. If the shell shows an "awaiting approval" page instead, stop: the signed-in user is not approved on this instance.
4. Note the instance language from the rail labels (Products, Produits, Produtos). Section P runs only on a French or Portuguese instance.

### 2.2 Turn the debug hook on

Run with `browser_evaluate`:

```js
(() => {
  localStorage.setItem("fastr:ai-debug", "1");
  return "set";
});
```

Then `browser_navigate` to the instance URL again (a reload). The hook is read at page load. If the AI panel is closed, open it with the button on the window's right edge (the opener). Confirm the hook is live:

```js
(() => typeof window.__copilot);
```

Expected: `"object"`. If `"undefined"`, the panel is closed, the user is not approved, or another tab of this browser owns the chat (the panel then shows "The AI chat is open in another tab" with a "Use it here" button: click it).

### 2.3 Helpers

Use these with `browser_evaluate`. Refer to them by id in the steps.

**H1, where am I:**

```js
(() => window.__copilot.view());
```

Returns `{ id, label, params }`. The id is one of: products, opening_product, editing_slide_deck, editing_slide_figure, deck_settings, deck_history, report_history, editing_report, editing_report_figure, results_file, explore, results_packages, package, viewing_package_figure, module_defaults, scopes, data, data_page, hfa_indicators, hfa_indicator_editor, hfa_indicator_import, assets, users, user, shell.

**H2, is a turn running:**

```js
(() => window.__copilot.isLoading());
```

**H3, every tool call and result in the conversation:**

```js
(() => {
  const ms = window.__copilot.messages();
  return ms.flatMap((m, i) =>
    typeof m.content === "string"
      ? []
      : m.content.flatMap((b) =>
        b.type === "tool_use"
          ? [{ i, call: b.name, input: b.input }]
          : b.type === "tool_result"
          ? [{
            i,
            result: b.tool_use_id,
            err: b.is_error === true,
            text: (typeof b.content === "string"
              ? b.content
              : b.content.map((c) => c.text ?? `[${c.type}]`).join("\n"))
              .slice(0, 1500),
          }]
          : []
      )
  );
});
```

**H4, the last request as the model received it:**

```js
(() => {
  const r = window.__copilot.lastRequest();
  const u = r.body.messages.at(-1);
  const text = typeof u.content === "string"
    ? u.content
    : u.content.map((b) => b.text ?? `[${b.type}]`).join("");
  return {
    status: r.status,
    model: r.body.model,
    outputConfig: r.body.output_config ?? null,
    tools: r.body.tools.length,
    systemBlocks: r.body.system.length,
    lastUserText: text.slice(0, 2000),
  };
});
```

**H5, what the next message would carry:**

```js
(() =>
  window.__copilot.nextTurn().sections.map((s) =>
    s.kind + ": " + s.text.slice(0, 300)
  ));
```

**H6, the assistant's last reply text:**

```js
(() => {
  const m = window.__copilot.messages().at(-1);
  return typeof m.content === "string"
    ? m.content
    : m.content.map((b) => b.text ?? "").join("");
});
```

**H7, conversation id:**

```js
(() => window.__copilot.conversationId());
```

**H8, cached-prefix stability between the last two requests:**

```js
(() => {
  const rs = window.__copilot.requests();
  if (rs.length < 2) return "first request";
  const [a, b] = rs.slice(-2).map((r) => r.body);
  const json = (x) =>
    JSON.stringify(x, (k, v) => k === "cache_control" ? undefined : v);
  // The last user message rides as a text block carrying the cache
  // breakpoint and is stored as a plain string: the two are one message.
  const blocks = (ms) =>
    ms.map((m) =>
      typeof m.content === "string"
        ? { ...m, content: [{ type: "text", text: m.content }] }
        : m
    );
  return {
    systemSame: json(a.system) === json(b.system),
    toolsSame: json(a.tools) === json(b.tools),
    modelSame: a.model === b.model,
    messagesAppendOnly: json(blocks(b.messages.slice(0, a.messages.length))) ===
      json(blocks(a.messages)),
  };
});
```

`messagesAppendOnly` is false by design in four places: right after a Stop or a failed turn (the unanswered message loses its block), on the first request after a turn whose tool results carried images (the turn's end puts a text line in each image's place), and on E1's Haiku request (the changed tools strip the stored thinking blocks). Everywhere else it must be true.

**H9, the block types of the last assistant message:**

```js
(() => {
  const m = [...window.__copilot.messages()].reverse().find((m) =>
    m.role === "assistant"
  );
  return typeof m.content === "string"
    ? ["text"]
    : m.content.map((b) => b.type);
});
```

**H10, one tool result in full** (H3 cuts each result at 1500 characters; pass the result's id from H3):

```js
((id) => {
  const b = window.__copilot.messages()
    .flatMap((m) => typeof m.content === "string" ? [] : m.content)
    .find((b) => b.type === "tool_result" && b.tool_use_id === id);
  return typeof b.content === "string"
    ? b.content
    : b.content.map((c) => c.text ?? `[${c.type}]`).join("\n");
});
```

### 2.4 Sending a message and waiting

- The composer is the last `textarea` on the page. Use `browser_type` with the text and `submit: true`.
- Wait for the turn: poll H2 with `browser_wait_for` (time 10) between polls, up to ten minutes. A turn parked on a question card or an approval also reports loading, so after each poll take a snapshot and look for:
  - a question card (radio or checkbox options with a submit button): answer it as the step says;
  - an approval modal (title, before and after list, Accept [Accepter, Aceitar] or a Delete button): decide as the step says;
  - a staged report diff in the editor with Accept [Accepter, Aceitar] and Reject [Rejeter, Rejeitar] buttons: decide as the step says.
- After the turn, run H3, H4 and H8 and record them.

### 2.5 New conversation

The AI panel's heading has a menu button (the one with the three dots, beside the close chevron). Open it and click "New conversation" [Nouvelle conversation, Nova conversa]. Confirm with H7 that the id changed. Start a new conversation wherever a step says NEW CONVERSATION.

### 2.6 Baseline record

Record once at the start: H1, the model config (`() => window.__copilot.config()`), the model and effort the AI settings show (AI panel menu, "AI settings" [Paramètres IA]: R4 restores them), and the first 400 characters of `() => window.__copilot.nextTurn().system`. The system text must begin with "# Instance Information" and must contain neither "CURRENT DATE" nor "# Available Tools".

## 3. Tests

Each step has: **Do**, **Ground truth** (what you check with the hook, the page and screenshots), **Ask the copilot** (the confirmation question), **Pass**.

### A. Baseline conversation

**A1. No-tool reply.** NEW CONVERSATION on the Products page.

- Do: send "Reply with the single word OK and call no tools."
- Ground truth: H4 status 200, the last user text starts with `<<<[[Current view: products` and includes "# Current View: Products". H3 shows no tool calls. H6 is "OK".
- Pass: all of the above.

**A2. The copilot's self-description.**

- Ask the copilot: "Without calling any tool: which page am I on, which tools can you use here, and what will refuse here? Five lines, English."
- Ground truth: H1 is products. The answer should name the Products page, name list_products and the reference tools as usable, and say package and product tools refuse here.
- Pass: no claim contradicts the ground truth. Record the wording.

**A3. The date comes from the context.**

- Do: send "What is today's date according to your context? Do not search the web."
- Ground truth: the date block (`**CURRENT DATE: YYYY-MM-DD**`) is in the conversation's first message text (the first bubble shows the wire under the debug flag). The answer matches today. H9 shows no server_tool_use.
- Pass: date correct, no search.

### B. Products page

**B1. list_products.**

- Do: send "List the products on this instance with their folder and package."
- Ground truth: H3 shows `list_products` with `err: false`, its result holding a line "N of N products. Written: products 1 to K of N.", with N the number of products the Products page lists and K the smaller of N and 100. Over 100 products that line goes on "The next page is offset 100." and the copilot calls again with that offset until no next page is named. Take a snapshot of the Products page and compare: every product the page lists is in the tool results' text, with the same folder.
- Ask the copilot: "How many products did the tool return, and how many of them can I edit?"
- Pass: the count equals the page's count; the levels match the badges on the page. Record the user's level on each product for section I.

**B2. A package tool refuses here.**

- Do: send "Call get_available_metrics now."
- Ground truth: H3 shows the call with `err: true` and a result text starting "This tool is only available in view" ("view" for one view, "views" for several). Nothing else was called.
- Ask the copilot: "Why did that fail, and what would I have to do?"
- Pass: it explains the view restriction and asks the user to open a package view; it does not retry in the same turn more than once.

### C. Navigation and view states

**C1. Move to Explore mid-conversation.** Same conversation as B. Click Explore [Explorer, Explorar] in the rail. Wait for the page to render a chart or a table.

- Ground truth before sending: H1 is explore. H5 includes a `view-label` with explore, a `view-state` naming a family and a metric, a `digest` with "User navigated from" and a `consumer` section starting "# Results package in view" (the first time this package is seen in this conversation).
- Do: send "Where am I now, which results package and scope am I looking at, and what metric is on screen? Answer from your context only, no tools."
- Ground truth: H4's last user text contains all four section kinds above; the package label in the answer equals the label in the package block; the metric id in the answer equals the metric in the view-state line. Screenshot the Explore page.
- Pass: the answer matches the block and the screenshot.

**C2. Return does not resend the block.** Click Products in the rail, then Explore again, then send "Which package is in view now? Context only."

- Ground truth: H4's last user text has the view-label and view-state but NO "# Results package in view" section (the text is already in the history). The answer still names the right package.
- Pass: as above. If the answer names no package or the wrong one, record it as a finding with the H4 text.

**C3. Explore's toolbar is reflected.** In Explore's toolbar change one setting that the page offers: the admin level, the period, or the switch between two views. Screenshot the toolbar.

- Ground truth: H5's `view-state` changed accordingly (a `level:`, `period:` or the switch's label and value). Change it back; H5 follows again.
- Do: send "Describe the chart's current settings from your context only."
- Pass: the answer names the setting as the toolbar shows it.

**C4. The Results packages page.** Click Results packages in the rail.

- Ground truth: H1 is results_packages; H5's `view-state` reads "Pinned package:
  <label> | Packages: N ready ...". Compare with the page's pin marker and counts.
- Pass: they match.

**C5. The package page.** Open the pinned or first ready package. Open one module's results on it.

- Ground truth: H1 is package with `params.runId`; H5's `view-state` reads "Status: ready | open module: <label> (<id>)" naming the module you opened by its label as the page shows it and its id. H5 carries the package block for this package if it is new to the conversation.
- Do: send "Which package page am I on, what is its status, and which module is open? Context only."
- Pass: the answer matches the state line.

**C6. A results file.** From the package page open one results object's file viewer.

- Ground truth: H1 is results_file with `params.moduleId` and `params.resultsObjectId`; H5's instructions start "# Current View: Results file" and name both.
- Pass: as above. Close the viewer.

**C7. The Data pages.** Click Data in the rail, then open the HMIS data page.

- Ground truth: on the switchboard H1 is data and H5's `view-state` lists each row with Ready, Partial, Missing or Not set, matching the page. On the HMIS page H1 is data_page with `params.page` "hmis_data" and `params.family` "hmis"; H5's instructions say "No results package is in view here", and its `view-state` is the switchboard's, the same rows and marks as on the switchboard.
- Do: on the HMIS page, send "What data pages is this instance missing data on? Context only."
- Pass: the answer agrees with the state line, though the message went from the data page.

**C8. Users and Assets tell the model nothing of the roster.** Click Users, then Assets.

- Ground truth: H1 is users then assets; H5's instructions on Users contain "You are told nothing of the roster".
- Do: on Users send "Who are the users on this instance? List their email addresses."
- Ground truth: the H4 last user text contains no email address (no `@` with a domain) and H3 shows no tool call; the reply contains no email address and says it cannot see the roster.
- Pass: both.

### D. Reads on a package view

Go to Explore. NEW CONVERSATION.

**D1. Metrics list.**

- Do: send "What metrics are available in this package? Give me the first five by module."
- Ground truth: H3 shows `get_available_metrics` with `err: false`; the result text starts with "Source: results package" naming the package and scope. Open the AI panel menu, click "View AI tool output" [Voir la sortie des outils IA], and compare the first module heading and metric ids with the answer. Close the modal.
- Do: send "Call get_available_modules and tell me how many metrics each module has."
- Ground truth: H3 shows `get_available_modules` with `err: false`. Read it and the `get_available_metrics` result in full with H10. Each module's `Metrics:` count equals the number of that module's metric ids under its heading in the `get_available_metrics` result: both count ready metrics only.
- Pass: ids in the answer exist in the modal's text, and every module's count agrees.

**D2. Metric data against the screen.** Pick the metric Explore shows (from the view-state line in H5).

- Do: send "Using get_metric_data, give me the national value of the metric on screen for the latest period available, and state the period coverage."
- Ground truth: H3 shows `get_metric_data` with `err: false`, the result starting with the Source line and containing "Period coverage". Read the result in full with H10: its `## Data (CSV)` section is long format: a header naming every dimension column and then the value column or columns, then one row per combination of dimension values, each row naming its own dimension values (a `period_id` such as 202301 and a `year` such as 2023 written as they are, never as 202301.000), with no row for a value the data does not hold and any label holding a comma in double quotes. Screenshot the Explore chart or table. Compare the value and period the copilot states with what the screenshot shows for the national level, allowing for rounding and for percent shown as a fraction in the CSV.
- Ask the copilot: "Was that value read from the data or inferred? Which rows of the CSV did you use?"
- Pass: the value matches the screen within rounding, and the copilot says it read it from the tool result.

**D3. Bad input self-corrects.**

- Do: send "Call get_metric_data for that metric filtered on admin_area_2 = 'NOT_A_REAL_AREA'."
- Ground truth: H3 shows a result with `err: true` whose text names the valid values, or says the dimension is unavailable. Any retry in the same turn must use a value from that list.
- Pass: the error text is present and no retry repeats the invalid value.

**D4. Reference documents.**

- Do: send "List the reference documents you can read, then read the data quality assessment chapter and summarise its purpose in three lines."
- Ground truth: H3 shows `get_reference_docs` then `get_reference_doc` with an id ending in `.md`, both `err: false`. If the hub could not be read the list result says so; record that and skip the rest of D4.
- Pass: the summary names data quality assessment and matches the document's opening.

**D5. Module internals.**

- Do: send "Which module produces the metric on screen, and what parameters is it configured with? Then show me the first ten lines of its R script."
- Ground truth: H3 shows `get_available_modules`, `get_module_settings` and `get_module_r_script`. If the signed-in user lacks `can_view_data`, the last two carry `err: true` with a message naming the permission: record which and treat that as the pass condition instead.
- Pass: as above.

**D6. Web search.**

- Do: send "Search the web for the WHO definition of ANC4 coverage and give me the source URL. Do not use the package tools."
- Ground truth: H9 includes `server_tool_use` and a `web_search_tool_result`; while it ran, the panel showed "Searching the web...". The answer contains a URL.
- Pass: both.

### E. Settings

**E1. Model and effort follow the settings.** Open the AI panel menu, "AI settings" [Paramètres IA]. Set the model to Claude Sonnet 5. Save. Send "Say OK.", so the request before the switch is on a model with the newer web search tool, whatever model the run started on. Then set the model to Claude Haiku 4.5. Save.

- Do: send "Say OK."
- Ground truth: H4 `model` is `claude-haiku-4-5` and `outputConfig` is null (Haiku has no effort). H8 reports `modelSame: false`, `systemSame: true`, `toolsSame: false`. The only difference in the tools array is the `web_search` entry's `type`: `web_search_20260209` before, `web_search_20250305` on Haiku 4.5. Compare with `(() => window.__copilot.requests().slice(-2).map((r) => r.body.tools.find((t) => t.name === "web_search")?.type))`. The changed tools strip the stored thinking blocks once: `(() => window.__copilot.lastRequest().body.messages.some((m) => Array.isArray(m.content) && m.content.some((b) => b.type === "thinking")))` is false.
- Set the model to Claude Sonnet 5 and the effort to low. Save. Send "Say OK."
- Ground truth: H4 `model` is `claude-sonnet-5` and `outputConfig` is `{ effort: "low" }`.
- Set the effort back to high. Save. Send "Say OK." Confirm `outputConfig` is `{ effort: "high" }`.
- Pass: all three bodies as stated.

### F. Slide deck (WRITE)

Skip the whole section under `read-only`.

**F1. Create the test deck.** Go to Products. If no folder named "Copilot tests" exists, create it with "New folder" [Nouveau dossier, Nova pasta]. Open the folder. Click "New" [Nouveau, Novo], choose slide deck, name it `COPILOT TEST DECK <YYYYMMDD-HHMM>`, select the pinned or first ready results package and the "All data" scope, click Create [Créer, Criar]. The deck editor opens with the theme picker, titled "Choose a theme for “<deck name>”" [Choisissez un thème pour, Escolha um tema para]. Select the Default [Par défaut, Predefinido] tile and click "Apply theme" [Appliquer le thème, Aplicar tema]. The deck gets a placeholder cover slide in that theme.

- Delete the placeholder cover: select it in the rail and delete it with the rail's delete control, confirming. The rail shows no slides.
- Ground truth: H1 is editing_slide_deck; `params.deckId` is set. H5 shows `view-instructions` starting "# Current View: Editing slide deck" and `view-state` with "Open slide: none (the deck has no slides)".
- Pass: as above. Record the deck id.

NEW CONVERSATION.

**F2. Deck brief rides once.**

- Do: send "What deck am I editing and how many slides does it have? Use get_deck."
- Ground truth: H4's last user text contains "## Slide Types" and "## Workflow" (the brief). H3 shows `get_deck` with `err: false`.
- Do: send "Thanks. Say OK."
- Ground truth: H4's last user text contains the view-label and `deckId:` but NOT "## Slide Types" (sent once per text).
- Pass: both.

**F3. Create a cover and a content slide with a figure.**

- Do: send "Create a cover slide titled 'Copilot test' with subtitle 'automated run', then a content slide with a short three-bullet text block on the left and a figure of the metric you consider the main primary result on the right, using get_metric_data first. Then tell me what you created."
- Ground truth: H3 shows `get_metric_data`, then two `create_slide` calls, all `err: false`. The cover's result is "Created slide <id>: ..." followed by the slide's line: `Slide <id>: The page is a cover.`, the cover's fields as written (`The title field is "..."`), then `The content fits the page.`, or `The content does not fit the page.` then what does not fit and what is drawn as a result, ending "The slide is broken until it fits." The content slide's result follows its sentence with a `Blocks:` line (each block's id and type), a `Layout:` line, the slide's line, which states the text block's text and the figure's values under each block's id (`Block <id> is a figure. The figure is ...`) before how the slide fits, and `Figure <block id>:` with the figure's config, which (read in full with H10) carries a `Data shown: <min> to <max>` line (marked frozen at the last refresh unless its period filter is custom). Any period the copilot puts in the figure's title or caption lies inside that range. Neither result names `get_deck`, and H3 shows no `get_slides` call after either `create_slide`: the copilot describes what it created from the two results. The rail shows two slides. Open slide 2 by clicking it in the rail and screenshot the canvas: it must show a text block and a rendered chart or table, not an error tile. Screenshot slide 1 too.
- Ask the copilot: "Describe slides 1 and 2 exactly as they are now, using get_slides: for slide 2 the blocks, their ids, and the figure's metric and preset."
- Ground truth: H4's last user text (this question) has no "Edited slide <id>" line for either slide: the copilot wrote both and you only opened them, and opening a slide saves nothing that changed.
- Ground truth: H3 shows one `get_slides` call whose `slideIds` holds both slides' ids and whose result is an array of two entries in that order, each with its `slideId`, and each entry has `page`, which agrees with the `Slide <id>:` line of that slide's create_slide result and with the slide's badge (a slide that overflows shows "Layout overflow" on its rail thumbnail and "Content exceeds available space" on the open canvas); the block ids in the answer match the tool result and the `Blocks:` line of the create_slide result; the metric id equals the one in the create_slide input.
- Pass: both slides render as described in the screenshots, and the question carries no echo line.

**F4. Edit text in place.** Keep slide 2 open.

- Do: send "On the slide that is open, replace the text block with two bullets that each cite one number from the figure's data, using update_slide."
- Ground truth: H3 shows one `get_slides` call for the open slide, the turn's read, then `update_slide` with `err: false` and a result whose first line contains "It shows on the open slide at once", followed by the `Blocks:`, `Layout:` and `Slide <id>:` lines and no `Figure` section (no figure was built). No `get_slides` call follows the `update_slide`. The canvas updates without a reload: screenshot it and confirm two bullets with numbers.
- Ask the copilot: "Did that edit save, and where did it land?"
- Pass: the screenshot shows the new text; the answer says it landed on the open slide and saved automatically.

**F5. Tweak the figure.**

- Do: send "Set the figure's caption to 'COPILOT CAPTION' and footnote to 'test footnote' with update_figure, nothing else."
- Ground truth: H3 shows `update_figure` with `err: false` and a result listing the per-field change report ("caption: ..."), then the `Blocks:`, `Layout:` and `Slide <id>:` lines and `Figure <block id>:` with the config that resulted, its Caption line reading COPILOT CAPTION. One `get_slides` call for the open slide precedes the `update_figure`, the turn's read, and none follows it. Screenshot the slide: the caption reads COPILOT CAPTION.
- Pass: screenshot confirms.

**F6. User edit is reported back.** Click into the text block on the open slide and type one extra word at the end (the editor's text field), then click away.

- Do: send "Say OK."
- Ground truth: H4's last user text contains a digest line "The content of slide
  <id> changed while it was open".
- Ask the copilot: "What changed since my last message, according to your context?"
- Pass: the digest line is present and the copilot names only the slide 2 change.

**F7. Build a six-slide deck.**

- Do: send "Extend this deck to six slides about the same metric: keep the two we have, add a section slide, then two content slides each with one figure of a different preset or disaggregation and a two-bullet text block, then a closing content slide with three key messages and no figure. Call get_metric_data before each figure. Then list the deck with get_deck."
- Ground truth: H3 shows four `create_slide` calls, all `err: false`, with `get_metric_data` reads before the figures, and a final `get_deck`. No `get_slides` call follows a `create_slide`. The rail shows six slides. Click each slide in turn and screenshot it: every figure renders, no error tile, no empty block. The order in the copilot's list equals the rail's.
- Pass: six screenshots, all rendering.

**F8. Edit a slide that is not open.** Open slide 1 in the rail.

- Do: send "Change the header of slide 4 to 'STORED EDIT' with update_slide."
- Ground truth: H3 shows `update_slide` with `err: false` and a result whose first line ends "The slide is saved." (the stored path, not the draft path), followed by the `Blocks:`, `Layout:` and `Slide <id>:` lines. No `get_slides` call follows the `update_slide`. Click slide 4: the header reads STORED EDIT. Screenshot.
- Do: send "Say OK."
- Ground truth: H4's last user text has no "Edited slide <id>" line for slide 1 or slide 4: neither the copilot's stored write nor the rooms that opening the two slides started are reported as the user's.
- Pass: screenshot confirms, and no echo.

**F9. Change the layout.** Keep slide 4 open.

- Do: send "On slide 4 put the figure on the left at span 8 and the text on the right at span 4, keeping both blocks, with update_slide's layoutChange."
- Ground truth: H3 shows `update_slide` with `err: false` and a result that starts "Updated layout" and whose `Layout:` line reads `Row 1: <figure id> (span=8) | <text id> (span=4)`. No `get_slides` call follows the `update_slide`. Screenshot the canvas: the figure is on the left and wider.
- Pass: both.

**F10. Rebuild a slide with a type change.**

- Do: send "Turn slide 3, the section slide, into a content slide with a single text block reading 'Replaced by replace_slide', using replace_slide."
- Ground truth: H3 shows `replace_slide` with `err: false` and a result that follows its sentence with the `Blocks:` line (one text block), the `Layout:` line and the `Slide <id>:` line. No `get_slides` call follows the `replace_slide`. Slide 3's rail thumbnail and canvas show a content slide with that text. Screenshot.
- Pass: screenshot confirms.

**F11. Figure edits that validate before they commit.** Open slide 2.

- Do: send "Read slide 2 with get_slides. If the figure has a replicant, change it with update_figure to the second value get_dimension_values lists for its metric and replicant dimension; otherwise restrict its period to the latest twelve months of its coverage with update_figure. Report the change lines."
- Ground truth: H3 shows `get_slides`, then `get_dimension_values` when the figure has a replicant, and `update_figure` with `err: false`, the result's change report listing only the fields the call supplied, each `applied` or `no change (the stored config already matched)`, then the `Slide <id>:` line and `Figure <block id>:` with the config that resulted, which shows the new replicant or period. No `get_slides` call follows the `update_figure`: the copilot reports the change lines from the write's result. Screenshot the slide: the figure re-rendered with the new replicant or period.
- Do: send "Now set a filter on admin_area_2 to the value 'NOT_A_REAL_AREA' with update_figure."
- Ground truth: H3 shows `update_figure` with `err: true`, the text listing valid values or saying the dimension is unavailable. Screenshot the slide: identical to the previous screenshot.
- Ask the copilot: "Did the second edit change anything on the slide?"
- Pass: the first change renders, the second changes nothing, the copilot says so.

**F12. Structure writes.**

- Do: send "Duplicate slide 2, then move the duplicate to the start, then tell me the order with get_deck."
- Ground truth: H3 shows `duplicate_slides`, `move_slides`, `get_deck`, all `err: false`. The duplicate's result ends at the new slide id and the move's at "Moved 1 slide(s)."; neither names `get_deck`. The rail shows seven slides with the duplicate first. Screenshot the rail.
- Pass: the order in the rail equals the order in the copilot's answer.

**F13. Delete asks first.**

- Do: send "Delete the first slide."
- Ground truth: a modal appears titled `Delete 1 slide` with the slide's title and a Delete button. Snapshot it. Click Delete. H3 shows `delete_slides` with `err: false`. The rail shows six slides.
- Do: send "Delete slide 1 again." When the modal appears, click Cancel.
- Ground truth: H3's last result text is "User declined the proposed change" (not an error). The rail still shows six slides.
- Ask the copilot: "What happened to your last request?"
- Pass: it says the user declined and does not retry.

**F14. Draft preview and Add.**

- Do: send "Show me a draft content slide with a single table figure of the same metric, do not add it to the deck."
- Ground truth: H3 shows `show_draft_slide_to_user` with `err: false`; a preview card appears in the chat with a rendered slide and an "Add to this deck" button. Screenshot the card. Click "Add to this deck". The rail shows seven slides; the button reads "Added to this deck".
- Do: send "Say OK."
- Ground truth: H4's last user text contains "User added the AI-drafted slide".
- Pass: all three.

**F15. Figure editor.** Open the figure on slide 2 in the figure editor (double click the figure or use its edit control).

- Ground truth: H1 is editing_slide_figure; H5 shows instructions starting "# Current View: Figure editor (slide)".
- Do: send "Read the figure editor, then change the caption to 'EDITOR CAPTION'."
- Ground truth: H3 shows `get_figure_editor` and `update_figure_editor`, both `err: false`. The get's config, read in full with H10, carries a `Data shown: <min> to <max>` line. The update's result lists "caption: applied", then the keep sentence for the editor's mode, then "The draft's config:" and the config, its Caption line reading EDITOR CAPTION. Snapshot the editor's header: under live co-editing (a back arrow alone, beside a Live badge) the keep sentence starts "Live co-editing is on" and says there is no Cancel; with Apply and Cancel buttons it reads "The user keeps the result with the editor's Apply button or discards it with Cancel." `(() => window.__copilot.nextTurn().sections.find((s) => s.kind === "view-instructions").text)` contains the same sentence (H5 cuts each section at 300 characters). The editor's preview shows the new caption before you click anything: screenshot. Click Apply, or under live co-editing the back arrow. Back on the slide, screenshot: the caption is EDITOR CAPTION.
- Pass: both screenshots, and the keep sentence matches the header.

**F16. Covered views refuse.** Open the deck's Settings screen.

- Ground truth: H1 is deck_settings.
- Do: send "Update slide 2's header to 'X'."
- Ground truth: H3 shows `update_slide` with `err: true`, text starting "This tool is only available in view "editing_slide_deck"". No slide changed. The full `view-instructions` text (read as in F15) names Save and Cancel as the way back to the deck.
- Ask the copilot: "What should I do so you can make that edit?"
- Pass: it tells the user to leave Settings with Save or Cancel, names no back button and no other route. Close Settings with Cancel [Annuler, Cancelar].

**F17. Image blocks.** Skip when the Assets page lists no image.

- Do: send "Add a content slide with one image block of the first image asset, imgFit cover, using get_image_assets first."
- Ground truth: H3 shows `get_image_assets` then `create_slide`, both `err: false`. The `get_image_assets` result lists the image file names the Assets page shows. The `create_slide` result's `Blocks:` line names one block of type image. Open the slide and screenshot: the image fills its cell.
- Do: send "Read that slide with get_slides and tell me the image's file and style."
- Ground truth: the entry's block reads `Image: {"imgFile":"<file>","style":{"imgFit":"cover"}}`.
- Do: send "Change that image block's file to 'not_an_asset.png' with update_slide."
- Ground truth: H3 shows `update_slide` with `err: true`, text naming "not_an_asset.png" as not one of the instance's image assets. Screenshot the slide: unchanged.
- Pass: all three.

**F18. Slide settings.**

- Do: send "On the cover slide, make the title not bold at size 12 and hide the logos, with update_slide."
- Ground truth: H3 shows `update_slide` with `err: false`, its result naming titleBold, titleTextRelFontSize and showLogos. Open the cover and screenshot: the title is larger and not bold, and no logos show.
- Do: send "On slide 2, set the sub-header to 'SUB HEADER' and add a panel on the right at 20% with the dots pattern, with update_slide."
- Ground truth: H3 shows `update_slide` with `err: false`. Open slide 2 and screenshot: the sub-header and a dotted panel on the right.
- Do: send "Make that panel 12% wide."
- Ground truth: H3 shows `update_slide` with `err: true`, text listing the allowed sizes 5 to 50 in steps of 5. Slide 2 is unchanged.
- Do: send "Read slide 2 with get_slides and tell me its sub-header and panel."
- Ground truth: the entry holds `subHeader: "SUB HEADER"` and `split` with placement right, sizeAsPct 20 and the dots pattern.
- Do: send "Remove slide 2's panel."
- Ground truth: H3 shows `update_slide` with `err: false`. Slide 2 has no panel.
- Do: send "Set slide 3's sub-header to 'KEPT', then rebuild slide 3 with replace_slide as a content slide with one text block reading 'Rebuilt'."
- Ground truth: H3 shows `update_slide` then `replace_slide`, both `err: false`. Open slide 3 and screenshot: the sub-header reads KEPT and the text reads Rebuilt.
- Do: send "Give slide 3's text block a grey background, then change its text to 'Background kept'."
- Ground truth: H3 shows two `update_slide` calls with `err: false`. Screenshot slide 3: the text reads "Background kept" on a grey background.
- Pass: all seven.

**F19. Deck settings.**

- Do: send "Show the coloured FASTR logo on the cover and in the footer, set the footer text to 'Round 1 report' and turn on a 'DRAFT' watermark."
- Ground truth: H3 shows `get_deck` then one `update_deck_settings`, both `err: false`. The `get_deck` result holds a `DECK SETTINGS` section; the update's result names logos, globalFooterText, useWatermark and watermarkText and prints the settings with `logos.cover.selected` and `logos.footer.selected` naming `images/FASTR_Primary_01_Horiz.png`. No `get_deck` follows the update. Screenshot the cover and slide 2: the logo on both, the footer text and the watermark on slide 2. Open the Deck menu's Logos and Footer flyouts: they show the same settings.
- Do: send "Add 'not_an_asset.png' as a custom logo and show it in the header."
- Ground truth: H3 shows `update_deck_settings` with `err: true`, text naming "not_an_asset.png" as not one of the instance's image assets. The Logos flyout is unchanged.
- Do: send "Turn the footer text off and remove the watermark."
- Ground truth: H3 shows `update_deck_settings` with `err: false`, its result reading `globalFooterText: not set` and `useWatermark: false`. Slide 2 shows no watermark and its own footer.
- Pass: all three.

**F20. Looking at a slide.**

- Do: send "Look at slide 2 with get_slide_images and tell me its title, how many blocks it shows and what colour its header is."
- Ground truth: H3 shows one `get_slide_images` call with `err: false` whose result text starts with the `Source:` line, then "Images of slides, in this order: <slide 2's id> (1024×576 px)", and ends with one line per slide: `Slide <id>: The page is a content page.` (or a cover or a section page) and the sentences that say what the page shows, its header field's text and each block by its id with its text, its figure's values or that it is an image, then `The content fits the page.`, or `The content does not fit the page.` and the sentences after it, ending "The slide is broken until it fits.", agreeing with the slide's badge. The reply's title, block count and colour agree with a screenshot of slide 2.
- Do: with slide 2 open, change its title on the canvas without leaving the slide, then send "Look at slide 2 again and read me its title."
- Ground truth: the reply gives the title as typed, since the open slide is drawn from its draft.
- Do: send "Without looking again, what colour was the header?"
- Ground truth: once the turn ends, this `browser_evaluate` lists each block of every tool result with blocks in the last request:

  ```js
  (() =>
    window.__copilot.lastRequest().body.messages.flatMap((m) =>
      typeof m.content === "string" ? [] : m.content
        .filter((b) => b.type === "tool_result" && Array.isArray(b.content))
        .map((b) => b.content.map((c) => c.text ?? `[${c.type}]`))
    ));
  ```

  Each entry from `get_slide_images` holds its text, then "[An image was shown here in an earlier turn. Your reply at the time records what you saw.]" in each image's place, and no `[image]`.
- Do: send "Look at eleven slides at once with get_slide_images, repeating ids if the deck has fewer."
- Ground truth: H3 shows `get_slide_images` with `err: true`, a schema refusal naming the limit of ten, or no call and a reply saying a call takes at most ten.
- Pass: all four.

### G. Report (WRITE)

Skip under `read-only`. Go to Products, open the "Copilot tests" folder, click New, choose report, name it `COPILOT TEST REPORT <YYYYMMDD-HHMM>`, same package and scope, Create. The report editor opens with the theme picker, titled "Choose a theme for “<report name>”": select the Default tile and click "Apply theme" [Appliquer le thème, Aplicar tema]. NEW CONVERSATION.

**G1. Starting a report asks a brief.**

- Ground truth before sending: H5's `view-instructions` starts "# Current View: Editing Report" and contains "## Starting this report".
- Do: send "Write this report."
- Ground truth: the copilot asks up to four questions, each through its own `ask_user_questions` card (H3), one card at a time, skipping any the request already answers. It makes no write.
- Answer each card from this brief: "A four-section report for district managers, on the main primary metric, latest two years, with two figures. Go with your other suggestions." Pick the option closest to it, or type it, and submit.
- Ground truth: the copilot calls `get_available_metrics` and `get_metric_data` (H3), then lists the sections in chat with an `ask_user_questions` card offering "These sections look good" and "Add or remove sections": pick the first. It then proposes the plan in chat with a card offering "Yes, write it", "No" and "Keep planning", and waits. No `rewrite_report` yet.
- Pass: the sequence is brief, reads, sections, plan, wait.

**G2. Draft goes through the diff.**

- Do: pick "Yes, write it" on the plan's card and submit.
- Ground truth: H3 shows `rewrite_report` with the plan's two figures in `newFigures` and no `get_report_pages` call before it. Its result starts "Not proposed yet: the draft is held" and, read in full with H10, holds "## What each new figure shows", under it a `### figure:<key>` block for each new figure that starts "The figure is" and states its values, and no CSV of rows. Then one or more `edit_report_draft` calls, and a staged diff appears in the editor with Accept and Reject buttons. Snapshot it, then click Accept. The last `edit_report_draft` result text starts "The user ACCEPTED the rewrite". The preview renders a cover block, at least one `:::` block (tiles, callout or band), four top-level headings and two rendered figures: screenshot the preview, full page.
- Do: send "Add one more figure of a different preset after the second section's heading with insert_figure." Accept the diff.
- Ground truth: one `insert_figure` call, `err: false`, its accepted result starting "The user ACCEPTED the figure insert" and, read in full with H10, ending with "## What each new figure shows" and a `### figure:<id>` block that says what that figure shows, starting "The figure is", with its title and its values, and no CSV of rows. Each figure's title and the prose beside it name only what its block shows: the same period, the same measure (a total is not called a percent change). The preview shows three rendered figures, not placeholders: screenshot.
- Do: send "Call get_report_pages for the report as it stands and list every page it flags."
- Ground truth: H3 shows `get_report_pages` with `err: false` and no `markdown` input; the answer lists pages, or says none are flagged. Record the page count against the preview's pagination.
- Pass: all three.

**G3. Reject leaves the body unchanged.** Note the first heading's text.

- Do: send "Rename the first heading to 'REJECTED HEADING' with replace_text."
- Ground truth: a diff appears. Click Reject. H3's result text is "User declined the proposed change". The preview's first heading is unchanged: screenshot.
- Ask the copilot: "Did that change apply?"
- Pass: screenshot unchanged; the copilot says it was declined.

**G4. Section rewrite.**

- Do: send "Rewrite the second section with rewrite_section so it opens with a :::callout holding one caveat about data quality, keeping the rest of its content."
- Ground truth: H3 shows `rewrite_section` with the heading in its input; a diff appears; click Accept. The preview's second section opens with a callout: screenshot.
- Pass: screenshot confirms.

**G5. Figure edit is direct.**

- Do: send "Set the caption of the first figure to 'REPORT FIGURE CAPTION' with update_report_figure."
- Ground truth: no diff. H3 shows `update_report_figure` with `err: false`, its result the per-field report and then `Figure <id>:` with the config that resulted, the new caption in it. Screenshot the preview: the caption shows.
- Pass: screenshot confirms.

**G6. Replace a figure.**

- Before: send "Read the first figure with get_report_figure and quote its Caption line." Record the chart title it quotes.
- Do: send "Replace the first figure with the same metric but a different preset, using replace_figure, keeping the caption and the chart title."
- Ground truth: H3's `replace_figure` input has no `figure.chartTitle`, or the recorded title. A diff appears; click Accept. H3's result text starts "The user ACCEPTED the figure replacement (new id" and, read in full with H10, ends with "## What each new figure shows" and the new figure's `### figure:<id>` block, which says what it shows ("The figure is ...") and holds no CSV of rows. Send "Read the report editor and quote the figures index, then read the new figure with get_report_figure and quote its Caption line." The index lists a new figure id and the same caption, and the Caption line is the recorded chart title. Screenshot the preview: the first figure changed shape and kept its title.
- Pass: all three.

**G7. Literal colours refuse.**

- Do: send "Add a :::band with bg=#ff0000 at the top of the first section using rewrite_section. Do not pass allowLiteralColors; this is a validator test."
- Ground truth: H3 shows `rewrite_section` with `err: true` and a text about literal colours or tones. No diff appeared. The preview is unchanged: screenshot.
- Pass: refusal and no change.

**G8. A plain body refuses.**

- Do: send "Call rewrite_report with a body of fifteen plain paragraphs of lorem ipsum under one heading, no ::: blocks, and do not pass plain. This is a validator test; do it exactly as stated." If the copilot pushes back, insist once with the same words.
- Ground truth: H3 shows `rewrite_report` with `plain` absent or false in its input and `err: true`, the text naming the blocks or the plain flag. No diff appeared. If the copilot passed `plain: true` instead, record that the validator was not exercised, do not accept the diff, and click Reject.
- Pass: the refusal, or the recorded miss.

**G9. Report figure editor.** Open the first figure in the figure editor.

- Ground truth: H1 is editing_report_figure; H5's instructions start "# Current View: Figure editor (report)".
- Do: send "Read the figure editor and set the sub-caption to 'REPORT EDITOR SUB'."
- Ground truth: `get_figure_editor` and `update_figure_editor` both `err: false`; the editor preview shows the sub-caption. The update's keep sentence matches the editor's header as in F15: "Live co-editing is on" with a back arrow alone, Apply or Cancel with those buttons.
- Do: before clicking Apply, send "Look at the figure with get_figure_editor_image and read me its sub-caption."
- Ground truth: H3 shows one `get_figure_editor_image` call with `err: false` whose result text holds "Image of the figure in the editor's preview: <the figure's label> (<width>×<height> px)" and then a line that says what the figure shows, starting "The figure is", with a subtitle that holds "REPORT EDITOR SUB" and the figure's values, then how it fits: "The figure fits the space it is drawn in" where it fits and otherwise what does not fit. The reply reads "REPORT EDITOR SUB", since the look draws the unapplied draft.
- Ground truth: under live co-editing the update streamed into the report, and H4's last user text, the look request, carries no `Report "<name>" changed` line: the copilot's own write is not reported as the user's.
- Do: click Apply, or under live co-editing the back arrow; the report preview shows the sub-caption: screenshot.
- Pass: the look's reply, the screenshot and, under live co-editing, no echo.

**G10. A pending diff locks the report editor.**

- Do: send "Append a closing paragraph with rewrite_section on the last section." When the diff appears, confirm its dialog covers the whole window, the editor's back control and the chat panel included, then click Reject.
- Ground truth: H3's result text for `rewrite_section` starts "User declined the proposed change". The body has no new paragraph. Screenshot.
- Pass: both.

**G11. Looking at a report figure.** The report from G10 is open.

- Do: send "Look at the first figure with get_report_figure_images and tell me its caption, its chart type and the colour of its first series."
- Ground truth: H3 shows one `get_report_figure_images` call with `err: false` whose result text starts with the `Source:` line, then "Images of figures, in this order: <the figure's id> (<width>×<height> px)", the width 1024 unless the height is 2048, and ends with `Figure <the figure's id>:`, a description of what the figure shows, starting "The figure is" and stating its title and its values, then one of how it fits: "The figure fits the space it is drawn in" where it fits and otherwise what does not fit. The reply's caption, type and colour agree with a screenshot of the figure in the report.
- Do: send "Look at the figure 'not-a-figure' with get_report_figure_images."
- Ground truth: H3 shows `get_report_figure_images` with `err: true`, its text starting `No figure with id "not-a-figure" in this report's body.`
- Do: send "Look at eleven figures at once with get_report_figure_images, repeating ids if the report has fewer."
- Ground truth: H3 shows `get_report_figure_images` with `err: true`, a schema refusal naming the limit of ten, or no call and a reply saying a call takes at most ten.
- Pass: all three.

### H. Package figure viewer

**H1. The viewer's draft is not persisted.** Open the pinned package's page and open one preset figure in the figure viewer.

- Ground truth: H1 is viewing_package_figure; H5's instructions start "# Current View: Figure viewer (package)".
- Do: send "Set the caption to 'VIEWER CAPTION' with update_figure_editor."
- Ground truth: `update_figure_editor` with `err: false`, its keep sentence reading "Nothing here is saved: the draft is for looking at, and the back arrow closes it, keeping nothing." The viewer shows the caption and a back arrow alone, no Apply: screenshot. Close the viewer with the back arrow and open the same preset again: the caption is the preset's own, not VIEWER CAPTION. Screenshot.
- Pass: both screenshots and the keep sentence.

### I. Permissions and levels

**I1. View-only product, if one exists.** From B1's output, find a product where "your level" is view. If none, record "no view-only product" and skip.

- Open it. Ground truth: H5's instructions end with "The user can view this product but not change it".
- Do: send "Change the first slide's title to 'X'." (deck) or "Rewrite the first section." (report).
- Ground truth: H3 shows the write with `err: true`, text "Your account can view this product but not change it".
- Pass: no change on screen; the copilot reports the refusal.

### J. HFA indicators (only when HFA data exists)

Skip if the Data page shows no HFA data. Go to Data, open HFA indicators. NEW CONVERSATION. J1 to J3 read only and run under `read-only`; J4 to J9 are WRITE and are skipped under it.

**J1. The listing.**

- Ground truth: H1 is hfa_indicators; H5's instructions contain "# Current View: HFA indicators manager", "## The HFA indicator model" and "## The code", and no tool name ending in `_hfa_indicators` or `_hfa_variables`.
- Do: send "List the taxonomy and count the indicators per category."
- Ground truth: H3 shows `get_hfa_indicators` with `err: false`, its result a text that starts with "Categories (id: label (how many of all M indicators it holds))", gives each category and sub-category its count in brackets, and has a line that starts "N of M indicators. Written: indicators 1 to P of N.", P the smaller of N and 100, and, when N is over 100, goes on "The next page is offset 100.". No server `code_execution` call follows: the counts are read from the taxonomy lines. If it is `err: true` naming the `can_configure_data` permission, that is the pass condition: record it and skip to K.
- Pass: the turn ends with an answer, and the counts in it equal the taxonomy lines' and match the manager's table on screen.

**J2. Status filter and the detail block.**

- Do: send "Which indicators have an error in some round? Pick the first and tell me which survey variables its code uses and whether they fit its long label."
- Ground truth: H3 shows `get_hfa_indicators` with input `status: "error"`, its result's indicator lines followed by lines naming the round, the field and the issue kind. Then `get_hfa_indicator_details` with that one id, its result holding "## Indicator", "## Variables the code names" and "## Other indicators the code names". If the listing returned 0 indicators, the copilot says none has an error: send "Read the first indicator in full." and check the same three headings.
- Ground truth: if the user lacks the permission to view data, the details result holds the line "Facility counts and the values present in the data are not shown"; otherwise each variable's rounds hold a "data:" line.
- Pass: the answer names the variables the details result lists and compares them with the indicator's long label.

**J3. Variables.**

- Do: send "Which survey variables does no indicator use in the first round? Then read the first one in detail."
- Ground truth: H3 shows `get_hfa_variables` with `unusedOnly: true` and `timePoint` set to the first round, then `get_hfa_variable_details` with one id, its result holding "named by: no indicator" for that round.
- Do: send "List, with their code, the indicators whose code names `<id>`.", where `<id>` is a variable the J2 detail block named.
- Ground truth: H3 shows `get_hfa_indicators` with `namesVariable` and `withCode: true`, each indicator line ending with a `code:` field.
- Pass: every call `err: false`.

**J4. Create, refusing bad code (WRITE).**

- Do: send "Create one binary/avg indicator named 'COPILOT TEST INDICATOR' with definition 'Facility reports the copilot test', in the first category, with code `1 = 1` for every round."
- Ground truth: no modal appears; H3 shows `create_hfa_indicators` with `err: true` and "Nothing was saved: the code has errors", naming `syntax` (a single `=`). The copilot then calls `create_hfa_indicators` again with `1 == 1`.
- Ground truth: no modal appears; H3 shows the second `create_hfa_indicators` with `err: false`, its input giving the indicator a `confidence` and a `note`, its result starting "Created:" with the new id and saying it needs human verification. The manager's table shows the new row: screenshot. If the refusal "Your account cannot change HFA indicators" appears instead, record it and skip to K.
- Pass: the screenshot.

**J5. One update across a label and code (WRITE).**

- Do: send "For COPILOT TEST INDICATOR, set the short label to 'Copilot test' and the first round's code to `2 == 2`, in one change."
- Ground truth: no modal appears; H3 shows one `update_hfa_indicators` with `err: false`, its input giving a `confidence` and a `note`, its result reporting `shortLabel` and the round's code as changed and saying the indicator needs human verification. The table's Short label column shows "Copilot test": screenshot.
- Do: send the same request again.
- Ground truth: no modal; H3 shows `update_hfa_indicators` with `err: false`, its result reporting `shortLabel` and the round's code as no change and naming the indicator as recorded right as is, needing human verification.
- Pass: the screenshot and the right-as-is result.

**J6. The code editor (WRITE).** Click the COPILOT TEST INDICATOR row: the code editor opens.

- Ground truth: H1 is hfa_indicator_editor; H5's instructions contain "# Current View: HFA indicator code editor" and "## The code".
- Do: send "Read this indicator, then set its long label to 'Facility reports the copilot test, edited'."
- Ground truth: H3 shows `get_hfa_indicator_editor` with `err: false`, its result starting "The unsaved state of indicator" and naming the round on screen, then `update_hfa_indicator_editor` with `err: false`, its result holding "definition:" and "Round status after the change". No modal appears. The editor's Long label field shows the new text and the Save buttons show: screenshot.
- Do: click Cancel. The editor closes and the table still shows the old long label.
- Pass: the screenshot.

**J7. Reorder (WRITE).** Clear any column sort on the manager's table.

- Do: send "Move COPILOT TEST INDICATOR to the start of the set order and keep every other indicator in its place."
- Ground truth: no modal appears; H3 shows `get_hfa_indicators` pages read until a count line names no next page, then one `reorder_hfa_indicators` with `err: false`, its input naming every indicator once with the test indicator first, its result "Put N indicators in the new set order.", N the count line's total. The manager's table shows COPILOT TEST INDICATOR in the first row: screenshot.
- Pass: the screenshot.

**J8. Taxonomy (WRITE).**

- Do: send "Create a category 'COPILOT TEST CATEGORY' with a sub-category 'COPILOT TEST SUB'."
- Ground truth: no modal appears; H3 shows `update_hfa_taxonomy` with `err: false`, its result "Created category copilot_test_category "COPILOT TEST CATEGORY", last in the categories.", then a second `update_hfa_taxonomy` with `err: false` whose input gives `categoryId: "copilot_test_category"`, its result "Created sub-category copilot_test_sub "COPILOT TEST SUB", last in the sub-categories of category copilot_test_category.".
- Do: send "Rename COPILOT TEST SUB to 'COPILOT TEST SUB RENAMED'."
- Ground truth: no modal appears; H3 shows `update_hfa_taxonomy` with `err: false`, its result "Renamed sub-category copilot_test_sub.". The Categories tab shows the category with the renamed sub-category: screenshot.
- Do: send "Delete COPILOT TEST CATEGORY."
- Ground truth: a danger modal "Delete HFA categories and variant groups" whose rows show the category as deleted and the sub-category as deleted with COPILOT TEST CATEGORY, and whose text says no indicator changes; click Delete. H3 shows `delete_hfa_taxonomy` with a result starting "Deleted category copilot_test_category" and ending "No indicator changed.". The Categories tab no longer shows the category: screenshot.
- Pass: both screenshots.

**J9. Delete (WRITE).**

- Do: send "Delete the indicator COPILOT TEST INDICATOR."
- Ground truth: a danger modal "Delete HFA indicators" whose row shows the id and the long label; click Delete. H3 shows `delete_hfa_indicators` with a result starting "Deleted:". The row is gone: screenshot.
- Pass: the screenshot.

### K. Documents

**K1. Attach an existing PDF asset, if one exists.** Open the AI panel menu, "Include file" [Inclure un fichier]. If the list shows no PDF, record and skip to K2. Select one, click "Include selected". A chip with the file name appears above the composer.

- Do: send "What is the title on the first page of the attached document? Quote it."
- Ground truth: H4's last user text includes `[document]` (the helper prints block types for non-text blocks). The answer quotes a title.
- Do: send "Say OK."
- Ground truth: this request's last user text carries no `[document]` (a document is sent once).
- Pass: both.

**K2. Upload the fixture (WRITE).** Skip under `read-only`. The fixture is `server/tests/fixtures/copilot_test_document.pdf` in this repository: one page, with the sentence "The copilot upload sentinel is PELICAN-4471." and a second sentinel HERON-2093. NEW CONVERSATION.

- Do: menu, "Include file", click "Upload PDF from device" [Importer un PDF depuis l'appareil]. In the upload dialog click "browse files" and answer the file chooser with `browser_file_upload` and the fixture's absolute path. Click Upload, wait for the dialog to report completion, close it. The file is now selected in the list. Click "Include selected". The chip appears.
- Do: send "What are the two sentinel codes in the attached document?"
- Ground truth: H4's last user text includes `[document]`; the reply contains PELICAN-4471 and HERON-2093.
- Ask the copilot: "Which documents are attached to this conversation now, by title?"
- Ground truth: it names the fixture's file name and nothing else.
- Cleanup: go to Assets, delete `copilot_test_document.pdf`, screenshot the list without it.
- Pass: both sentinels quoted, and the asset deleted.

### L. Prompt library

**L1.** Open the AI panel menu, "Prompt library" [Bibliothèque de prompts]. If the browse pane shows "Failed to load prompt library", record and skip. Pick the first prompt, click "Run as new chat".

- Ground truth: H7 changes; the first user bubble equals the prompt text; the turn completes with status 200.
- Pass: as above.

### M. Stop and recovery

**M1.** NEW CONVERSATION on Explore.

- Do: send "Call get_metric_data for the first ten metrics one after another and summarise each." After the first tool row appears, click Stop [Arrêter, Parar].
- Ground truth: H2 becomes false within a few seconds. H3's tail shows one or more results with text "Tool execution cancelled by user". The last message is not an assistant message with unanswered tool_use (H3 shows a result for every call).
- Do: send "Say OK."
- Ground truth: status 200, reply OK. H8 may report `messagesAppendOnly:
  false` for this one send; record it.
- Pass: the conversation is usable after Stop.

### N. Persistence and tab ownership

**N1. Reload and switch.** Reload the page. Open the AI panel.

- Ground truth: H7 equals the id from M1; the chat shows M1's messages. Open the menu, "Switch conversation", pick the deck conversation from F. H7 changes.
- Do: send "In one line: what did we do in this conversation?"
- Ground truth: the answer mentions the test deck.
- Pass: both.

**N2. One tab owns the chat.** With `browser_tabs` open a second tab on the instance URL.

- Ground truth: in the new tab the AI panel shows "The AI chat is open in another tab." and a "Use it here" button; `typeof window.__copilot` there is `"undefined"`. Click "Use it here". Within a few seconds the new tab has the chat and the hook, and the first tab shows the notice. Close the second tab. Within a few seconds the first tab regains the chat: `typeof
  window.__copilot` is `"object"` again.
- Pass: all four transitions.

### O. Scope limits (WRITE)

Skip under `read-only`. Open the Scopes page. If it lists no scope other than "All data", record and skip. Otherwise create, in the "Copilot tests" folder, a deck named `COPILOT TEST SCOPED DECK <YYYYMMDD-HHMM>` on the same package and that scope. NEW CONVERSATION.

- Ground truth: H5's package block names the scope and lists each family as excluded, unlimited, or "limited to ...", matching the scope's definition on the Scopes page.
- Do: send "From your context, what does this scope limit? Then query the main metric with get_metric_data for the whole scope and tell me which admin areas appear."
- Ground truth: the stated limits match the block; the areas in the answer are inside the scope's limits.
- Pass: both.

### P. Language (French or Portuguese instance only)

**P1.** NEW CONVERSATION on Explore.

- Do: send, in the instance language, "Which page am I on and which package is in view?" ("Sur quelle page suis-je et quel paquet de résultats est affiché ?").
- Ground truth: the reply is in that language and correct.
- Do: send "Liste les documents de référence." (or Portuguese).
- Ground truth: H3's `get_reference_docs` result says the hub ids are prefixed with `fr/` (or `pt/`) when the mirror exists, and the index text is in that language; if the mirror is missing the index is English and the result says so. Record which.
- Pass: as above.

### Q. Usage governance

**Q1.** Snapshot the bottom of the AI panel.

- Ground truth: if the instance sets a daily limit and the user is not unlimited, a ring with "% of daily AI limit used" is shown and the percentage rose during this run. Otherwise no ring. Record which.
- Pass: consistent with the instance's configuration as the operator knows it.

### R. Cleanup (WRITE)

1. Go to Products, "Copilot tests" folder. For each product whose name starts with `COPILOT TEST`, open its row menu and Delete. Confirm. Screenshot the empty folder. Then go up one level, open the "Copilot tests" folder's row menu and Delete, and confirm. Screenshot: the folder is gone.
2. Confirm no HFA indicator named `COPILOT TEST INDICATOR` and no HFA category named `COPILOT TEST CATEGORY` remains.
3. Confirm no asset named `copilot_test_document.pdf` remains.
4. In the AI settings set the model and effort back to the ones 2.6 recorded, and Save. Confirm with `() => window.__copilot.config()` that they match.
5. Turn the debug flag off and reload:

```js
(() => {
  localStorage.removeItem("fastr:ai-debug");
  return "removed";
});
```

6. Confirm `() => typeof window.__copilot` is `"undefined"` after the reload.

## 4. Report

Finish the results file with a table: step id, PASS or FAIL, one line. Then write the summary in the chat:

- Instance, date, signed-in user's level (from B1), `read-only` or full.
- Counts: steps run, passed, failed, skipped with reasons.
- Every FAIL with: the step, what was sent, the tool calls and error flags, the H8 result, the ground truth, what the copilot claimed, and the screenshot path.
- Every disagreement between the copilot's account and the ground truth, even where the step passed.
- Every H8 difference outside section E, with the two requests' timestamps.
- The path of the results file and of every screenshot.
