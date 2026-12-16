# PLAN_HFA_EDITOR: an HFA indicator code editor with every round in view and a full-height variables pane, and the old AI verification gone

The HFA indicator code editor is rebuilt on panther's three-column frame: the indicator's properties in a left column, one card per round stacked in the centre, and a variables pane on the right that runs the full height below the heading bar and closes to a side tab. Before that, the old AI verification is removed from the whole app: its tables, routes, worker, rules list, client folder, the manager's controls and the editor's. Between this plan and PLAN_HFA_AI_REVIEW the app has no AI verification. Written out on 2026-12-17 against `a7990f701`; every line number below is of that commit.

**Next step:** Do 2.

Repos: this one only. Read first: [CLAUDE.md](CLAUDE.md), [SYSTEMS.md](SYSTEMS.md), [SYSTEM_05_facilities_indicators.md](SYSTEM_05_facilities_indicators.md) "The four indicator dictionaries" and "HFA indicator verification", [SYSTEM_13_ai_assistant.md](SYSTEM_13_ai_assistant.md) "The HFA tools", and for step 1 [PROTOCOL_APP_MIGRATIONS.md](PROTOCOL_APP_MIGRATIONS.md) "Idempotent schema" and "Dropping a table that older migrations touch"; for step 2 [PROTOCOL_APP_UI_CONVENTIONS.md](PROTOCOL_APP_UI_CONVENTIONS.md), `panther/protocols/PROTOCOL_UI_STYLING.md`, `panther/protocols/PROTOCOL_UI_STRUCTURE.md` and `panther/_303_components/README.md` "Layout".

## §0 How to work this plan

- The instruction is "Do the next step of PLAN_HFA_EDITOR.md."
- Branch, floor, conditional gates, reading order and the review cadence are [PROTOCOL_APP_PLANS.md](PROTOCOL_APP_PLANS.md) and [panther/protocols/PROTOCOL_ALL_PLANS.md](panther/protocols/PROTOCOL_ALL_PLANS.md). Every step is in this repo.
- The log is §6. The last step is 2.
- The mockups Tim chose from are the canvas <https://claude.ai/artifact/NNtutbNxXDXo6gzi5uKvwA> (read it with the Artifact tool): board "A" (`Main.dc.html`) for the layout and the pane, and board "A with the variables pane closed" (`Pane-closed.dc.html`) for the fields side by side, the variant items and the closed pane's tab. Its data is invented. Where a board and this file differ, this file governs.

### Vocabulary

- **round**: an HFA time point (`hfa_time_points.label`), in the order of `dictionary.timePoints`.
- **the old verification**: everything SYSTEM_05 "HFA indicator verification" describes: the rules list, the run, its worker and queue, the findings, Draft a fix, the rule switches, and the manager's and the editor's controls for them.
- **the editor**: `HfaIndicatorCodeEditor`, the full-page code editor the manager opens on a row for `can_configure_data`.
- **the status core**: `hfaIndicatorsStatus` (`lib/hfa_indicator_code.ts`), and its **issues**: the `HfaFieldIssue`s it gives per round and field (syntax, unknown variable, result type, cycle, filter or variant code without code).
- **a code field**: one round's indicator code, its filter code, or one variant item's code in that round.
- **the target field**: the code field that last had focus; before any has, the first round's indicator code.
- **the pane**: the variables pane on the editor's right.

## §1 The problem

Tim, 2026-12-16: "the HFA indicator editor page needs an overhaul. The 'available variables' is taking too much space. thinking it should be full-height (although not top heading bar) and/or dismissiable. All of the verification warnings are complete overkill and make the editor unusable with all the warnings. this was a real regression when we added these. And the UI is generally not clean and doesn't follow other panther patterns (e.g. Time points side menu is not standard, it should use panther tabs or selection list, etc.)" Then: "DO NOT GROUP time points. that willl just be more confusing ... you should always favour less complexity".

### 1.1 The editor today

`client/src/components/data/hfa/indicators/indicator_code_editor.tsx` (1609 lines):

- `HfaIndicatorCodeEditor` (175) is a `FrameTop` whose `HeadingBar` holds back, or Save and close, Save and Cancel while unsaved (268-302), Verify (303-313), Draft a fix (314-341) and Delete (349-357).
- `EditorInner` (395) puts a band above everything (840-1211): verification status lines (843-908), the Draft a fix banners (909-991), the Category, Sub-category, Service categories and Variant group selects with the Type and Aggregation radio groups (992-1179), findings under them (1180-1181), and the Short label and Long label inputs with their findings (1182-1209).
- The rounds are a hand-built `w-48` column of `<button>`s, each with "no code" and a finding count, then the `rounds` findings (1214-1272). One round shows at a time.
- The selected round's area (1274-1557) gives the code fields the left half and Available variables the right half (1458-1553), so the list shares the code's height and width. Under the indicator code is the operator line (1317-1341), whose last sentence tells the user to quote text values (`sh_03 == "c"`), which contradicts the standard (`client/public/info/hfa-indicators.md:72`, "never a quoted label") and the guidance (`lib/hfa_indicator_guidance.ts:42`). Under each code field, `CodeFieldMessages` (1564-1609) lists the status core's issues and then each id the code names with its label and options, in green; a variant item's field passes no ids (1413). Then the findings, and Apply to other rounds with "All rounds identical / Rounds differ" (1424-1456).
- `insertSymbol` (648-658) appends the clicked id to the end of the selected round's indicator code, whatever field has focus and wherever the caret is.

### 1.2 The old verification

SYSTEM_05 "HFA indicator verification" (214-248). It spans `lib/hfa_verification.ts`, `lib/hfa_verification_rules.ts`, `lib/types/hfa_verification.ts`, the routes (`lib/api-routes/instance/hfa_verification.ts`, `server/routes/instance/hfa_verification.ts`), the DB layer (`server/db/instance/hfa_verification.ts`), the worker (`server/worker_routines/hfa_verification/`), the tables `hfa_indicator_verifications` and `hfa_verification_findings` (migration 228) and `hfa_verification_runs` and `hfa_verification_queue` (229), the `instance_config` key `hfa_verification_rules_off`, `hfaVerificationVersion` and `hfaVerificationRun` on `InstanceIndicatorsSummary` (`lib/types/instance_sse.ts:179-181`, `:229-230`; `server/db/instance/instance.ts:141-152`; `client/src/state/instance/t1_store.ts:92-93`, `:366-367`), the T2 cache (`client/src/state/instance/t2_indicators.ts:65-90`), `markStaleHfaVerificationRuns` at boot (`server/db_startup.ts:14`, `:78`), the `"hfa_verification"` worker key (`server/worker_routines/worker_store.ts`), the client folder `client/src/components/data/hfa/indicators/verification/`, and the tests `hfa_verification_test.ts`, `hfa_verification_run_test.ts` and five entries of `permission_matrix_test.ts` (60, 316, 419-420, 439-440, 842).

The manager (`client/src/components/data/hfa/indicators/manager.tsx`) carries it in its imports (4, 17-19, 61, 78-83), the rows signal and its fetch (156-157, 302-309), the read input, hashes and state (397-451), the toolbar's Verify label, run line and Stop (453-507, 1429-1460), the editor's props (644-650), the Findings column and its filter values (956-991, 1169), the actions menu's Verification rules (around 1249-1268), the bulk Verify (1292-1310), and the run's error and not-checked lines (1359-1370). No Valkey cache holds the summary: `getInstanceIndicatorsSummary` reads it live, for the routes and for `server/task_management/build_instance_state.ts`, whose /mcp grounding is held in memory for 30 s.

### 1.3 The copilot names a selected round

The `hfa_indicator_editor` view's state is `indicatorId: … | round: …` (`client/src/components/instance/copilot/ai_views.ts:802`) from `getSelectedTimePoint` (`ai_views.ts:518`), and `get_hfa_indicator_editor` says "The user is looking at round …" (`client/src/components/data/hfa/indicators/ai/editor_tools.ts:184`, `:192`), as its contract's description promises (`lib/ai_tools/contracts_hfa.ts:214`). Nothing else in the copilot reads a selected round: `update_hfa_indicator_editor` patches rounds by label.

### 1.4 What real instances hold

Read on 2026-12-17 from the twelve production instances with HFA time points, by SELECT only: 1 to 4 rounds each; at most 6 indicators with a variant group, and at most 3 items in a group; the 90th percentile of indicator code length is 14 to 42 characters, the longest 472. With every round in view, the editor holds at most 4 cards, and 20 code fields for an indicator with a variant group.

## §2 The model

### 2.1 No old verification

Nothing of the old verification is left in code, schema, docs or UI. Migration 233 drops its four tables and deletes its `instance_config` row. `InstanceIndicatorsSummary` carries no verification stamp or run. The manager's toolbar holds Add, Import default indicators and the actions menu (Check unused variables, Download Excel, Import Excel); the table has no Findings column; the bulk actions have no Verify. The editor's heading bar holds back, or Save and close, Save and Cancel, and Delete. The status core and its issues stay everywhere they are: the manager's Status and Consistent columns, the editor's fields, Save's refusal, the copilot's tools.

### 2.2 The editor

`HfaIndicatorCodeEditor` lives in the folder `client/src/components/data/hfa/indicators/code_editor/`. Its `FrameTop` keeps the heading bar, and its content is `FrameThreeColumnResizable`:

- **Left, the properties column**, always open: Short label, Long label, Category, Sub-category, Service categories, Variant group, Type and Aggregation, stacked, with the controls' present behaviour (a category change clears the sub-category; a variant group change with code for the old group asks first and drops that code).
- **Centre, the rounds**: one panther `Card` per round, in round order, every round always rendered. The card's header is the round label, and its `headerRight` is Copy to other rounds. Its body puts the indicator code and the filter code side by side, each with its status-core issues under it, one line each; with a variant group, the group's items follow, each item's code with its issues.
- **Right, the pane**, open by default, closed with the frame's caret and reopened from its Variables side tab. It serves the target field: it names the target field's round; it lists the ids the target field's code names, under "In this code", with labels and options; it lists that round's variables and the other indicators, filtered by one search; and it holds the operators as chips with their meanings on hover, and one line on comparing with answer codes. A click on an id or an operator inserts it at the target field's caret.

### 2.3 The copilot

The `hfa_indicator_editor` view states the indicator id alone, and `get_hfa_indicator_editor` names no round the user is looking at. Everything else in the editor's copilot surface stays: `getDraft`, `applyDraft`, the taxonomy, the guidance.

## §3 Rulings

1. **The whole old verification goes**, not only its editor UI: the routes, the tables, the worker, the rules list and the manager's controls. PLAN_HFA_AI_REVIEW only adds the new review. (Tim, 2026-12-16)
2. **The verification warnings leave the editor.** The status core's issues stay, one line under the field they are about. (Tim, 2026-12-16 and 2026-12-17)
3. **Every round is always in view**: one card per round, stacked. No grouping of rounds, and no other layout for many rounds. (Tim, 2026-12-16)
4. **The properties sit in a left column**, mockup board A. (Tim, 2026-12-17)
5. **A round's indicator code and filter code sit side by side.** (Tim, 2026-12-17)
6. **Copy to other rounds stays, on each round's card.** It copies that round's indicator code, filter code and variant code into every other round. The "All rounds identical / Rounds differ" line goes. (Tim, 2026-12-17)
7. **The pane runs the full height below the heading bar and can be closed.** It serves the target field: its round's variables, "In this code" for that field, and a click inserting at that field's caret. It is open by default, and a closed pane stays closed for the next editor, stored in the browser as the report outline's state is. (Tim, 2026-12-16 and 2026-12-17)
8. **The operators are chips at the top of the pane**: a click inserts, the meaning shows on hover. The sentence about quoting text values is replaced by one line on comparing with answer codes. (Tim, 2026-12-17)
9. **The copilot drops the selected round** from the view state and from `get_hfa_indicator_editor`. (Tim, 2026-12-17)
10. **Two steps, started at once**: step 1 removes the old verification, step 2 rebuilds the editor. (Tim, 2026-12-17)
11. **The editor follows panther's patterns, and less complexity wins.** (Tim, 2026-12-16)
12. **The editor's labels say "time point", not "round".** The card button is "Copy to other time points" (fr "Copier vers les autres points temporels", pt "Copiar para os outros pontos temporais"), and the variant-items line says "this time point's filter code" in en, fr and pt. The guide, the tour and SYSTEM_05 follow. Internal names (`round` in code identifiers, this plan's vocabulary) stay. (Tim, 2026-12-17)

## §4 Steps

### Step 1: remove the old verification

**Surface.**

- Deleted: `lib/hfa_verification.ts`, `lib/hfa_verification_rules.ts`, `lib/types/hfa_verification.ts`, `lib/api-routes/instance/hfa_verification.ts`, `server/routes/instance/hfa_verification.ts`, `server/db/instance/hfa_verification.ts`, `server/worker_routines/hfa_verification/instantiate_worker.ts`, `server/worker_routines/hfa_verification/run.ts`, `server/worker_routines/hfa_verification/worker.ts`, `server/tests/hfa_verification_test.ts`, `server/tests/hfa_verification_run_test.ts`, and in `client/src/components/data/hfa/indicators/verification/`: `draft_fix.ts`, `field_findings.tsx`, `hashes.ts`, `mod.ts`, `rules_modal.tsx`, `run_state.ts`; and `client/src/components/data/hfa/indicators/_shared/mod.ts`.
- Added: `server/db/migrations/instance/233_drop_hfa_verification.sql`.
- Moved: `client/src/components/data/hfa/indicators/_shared/read_input.ts` and `_shared/indicator_patch.ts` to `client/src/components/data/hfa/indicators/ai/`.
- Edited, code: `lib/mod.ts`, `lib/types/mod.ts`, `lib/types/instance_sse.ts`, `lib/api-routes/combined.ts`, `lib/hfa_indicator_guidance.ts`, `lib/ai_tools/format_hfa_indicators_for_ai.ts`, `main.ts`, `server/db/instance/mod.ts`, `server/db/instance/instance.ts`, `server/db/instance/_main_database.sql`, `server/db/instance/_main_database_types.ts`, `server/db_startup.ts`, `server/worker_routines/worker_store.ts`, `server/tests/permission_matrix_test.ts`, `client/src/state/instance/t1_store.ts`, `client/src/state/instance/t2_indicators.ts`, `client/src/components/data/hfa/indicators/manager.tsx`, `client/src/components/data/hfa/indicators/indicator_code_editor.tsx`, `client/src/components/data/hfa/indicators/ai/read_input.ts`, `client/src/components/data/hfa/indicators/ai/tools.ts`, `client/src/components/data/hfa/indicators/ai/editor_tools.ts`, `client/src/onboarding/tours.ts`, `client/src/onboarding/catalogue.ts`.
- Edited, docs: `client/public/info/how-to-data.md`, `SYSTEM_02_persistence.md`, `SYSTEM_03_realtime_cache.md`, `SYSTEM_05_facilities_indicators.md`, `SYSTEM_06_ingestion.md`, `SYSTEM_13_ai_assistant.md`, `PROTOCOL_APP_STATE.md`, `PROTOCOL_APP_WORKER_ROUTINES.md`.

**Deliverable.**

- Migration 233 is idempotent SQL: `DROP TABLE IF EXISTS` for `hfa_verification_queue`, `hfa_verification_runs`, `hfa_verification_findings` and `hfa_indicator_verifications`, and `DELETE FROM instance_config WHERE config_key = 'hfa_verification_rules_off'`. The base schema loses the four tables, their indexes and their comment. Migrations 228 and 229 are not edited: on a fresh replay they create the four tables against `hfa_indicators` and `hfa_time_points`, which the base keeps, and 233 drops them, so the replay ends at the base.
- `InstanceIndicatorsSummary` and the type beside it in `lib/types/instance_sse.ts` lose `hfaVerificationVersion` and `hfaVerificationRun`, and the stamp comment loses its verification sentence. `getInstanceIndicatorsSummary`, the T1 store's defaults and setters, and the T2 verification cache follow. `server/db/instance/_main_database_types.ts` loses `DBHfaIndicatorVerification`, `DBHfaVerificationFinding` and `DBHfaVerificationRun`. Boot no longer calls `markStaleHfaVerificationRuns`. `WorkerKey` loses `"hfa_verification"` and the store's comment loses the verification's guard. The route registry, `main.ts` and the permission matrix lose the five routes.
- The manager has none of §1.2's verification code: no Verify, Stop, run line, not-checked or error line, Findings column, Findings filter, bulk Verify or Verification rules, and no read input or hashes built for them. Its Status and Consistent columns and every other control are unchanged.
- The editor loses Verify, Draft a fix, the status, fix and finding lines, every `findingsAt`, the round buttons' finding counts, the `verificationState` and `verificationRows` props, the draft-fix handle, `beforeFix` and `discardFix`. `applyDraft` stays: the copilot's write uses it. The layout is otherwise unchanged: step 2 replaces it.
- Comments that name the old verification are rewritten to say what is true without it: `lib/hfa_indicator_guidance.ts:9-10`, `lib/ai_tools/format_hfa_indicators_for_ai.ts:25`, `:282`, `:566`, `client/src/components/data/hfa/indicators/_shared/read_input.ts:21`.
- The texts users read name no Verify, Stop, Draft a fix, findings or Verification rules, in en, fr and pt: the `hfa-indicators-intro` tour's step titled "Add, import and check" (`client/src/onboarding/tours.ts`, around 2365-2380), the editor tour's header step (2434-2450), the catalogue descriptions of `hfa-indicators-intro` (834-841, "and how they are checked") and `hfa-indicator-editor` (854-861, "and checking the result"), and `how-to-data.md:168`, where Import default indicators and the Excel items are what stays greyed out until a time point exists.
- The docs describe the app without the old verification: SYSTEM_05 loses its manifest entries for the deleted files (27, 28, 38, 48, 58, 76, 77, 90), the "HFA indicator verification" section (214-248), the `hfa_verification_rules_off` key (283), and the verification clauses at 178, 186 and in the open item at 324; SYSTEM_13 at 55, 59, 193, 197 and 199; SYSTEM_02:160; SYSTEM_03:82; SYSTEM_06:69; PROTOCOL_APP_STATE.md:67 and :132; PROTOCOL_APP_WORKER_ROUTINES.md:83, :114 and :128.

**Not in this step.** The editor's layout, the pane and the copilot's selected round (step 2). Cutting the HFA guidance down, and any new review (PLAN_HFA_AI_REVIEW). `lib/ai_tools/format_hfa_indicators_for_ai.ts` beyond its three comments. `CHANGELOG_AUTO.txt`, which records releases.

**Gates.**

- `./validate_migrations` and `./validate_fresh_boot`.
- `deno task test:files server/tests/permission_matrix_test.ts`.
- This prints nothing:

  ```sh
  git grep -n -i -E "hfa_?verification|hfa (indicator )?verification|Draft a fix|HfaDraftFix|fixToPatch|Verification rules|noAnswerReason|modelCallErrorMessage" -- . ':!PLAN_*.md' ':!CHANGELOG_AUTO.txt' ':!panther' ':!report-forge' ':!server/db/migrations/instance/228_hfa_verification.sql' ':!server/db/migrations/instance/229_hfa_verification_runs.sql' ':!server/db/migrations/instance/233_drop_hfa_verification.sql'
  ```

**Ends with.** One commit.

### Step 2: the editor on the three-column frame

**Surface.**

- Deleted: `client/src/components/data/hfa/indicators/indicator_code_editor.tsx`.
- Added, in `client/src/components/data/hfa/indicators/code_editor/`: `mod.ts`, `code_editor.tsx`, `properties_column.tsx`, `round_card.tsx`, `variables_pane.tsx`.
- Edited: `client/src/components/data/hfa/indicators/manager.tsx`, `client/src/state/t4_ui.ts`, `client/src/components/instance/copilot/ai_views.ts`, `client/src/components/data/hfa/indicators/ai/editor_tools.ts`, `lib/ai_tools/contracts_hfa.ts`, `client/src/onboarding/tours.ts`, `client/public/info/how-to-data.md`, `validate_protocols_baseline.json`, `SYSTEM_05_facilities_indicators.md`, `SYSTEM_13_ai_assistant.md`, `PROTOCOL_APP_STATE.md` (its T2 list names the deleted file), `PROTOCOL_APP_UI_CONVENTIONS.md` (its page layout patterns have none for the three-column frame), `HFA_WORK_CATALOGUE.md` (its row M14 cites the deleted file).

**Deliverable.**

- **The folder.** `code_editor/mod.ts` exports `HfaIndicatorCodeEditor`, and the manager imports it from there. `code_editor.tsx` holds `HfaIndicatorCodeEditor`: the queries, the heading bar as step 1 left it (`data-tour="hfa-editor-header"`), the draft store, Save, `applyDraft`, the copilot view, the target field and the insertion. `properties_column.tsx`, `round_card.tsx` and `variables_pane.tsx` each export the one component they are named for and hold no draft state of their own. `validate_protocols_baseline.json`'s entry for the editor's `needsSaving` signal names `code_editor/code_editor.tsx`, its id and text unchanged.
- **The frame.** Under the heading bar, `FrameThreeColumnResizable` with `leftChild` the properties column, `centerChild` the rounds, `rightChild` the pane while it is open and undefined while closed, `rightTabs` one tab (label Variables, fr Variables, pt Variáveis, `iconName: "database"`) whose `onOpen` opens it, `onRightClose` closing it, and `startingWidths` `[300, 360]`. The left side has no tabs. The open state is `hfaVariablesPaneClosed` in `client/src/state/t4_ui.ts`, stored in `localStorage` under the same key and shaped as `reportOutlineClosed` is: absent reads as open.
- **The properties column** (`ui-pad`, `ui-spy`): Short label (`Input`), Long label (`TextArea`, 3 rows), Category, Sub-category, Service categories, Variant group, Type and Aggregation, full width, with the labels, options, clearing and confirmation they have today.
- **The rounds.** The centre content is `ui-pad-x-beside-side-controls`, `ui-pad-y`, `ui-spy`, carries `data-tour="hfa-editor-code"`, and holds one `Card` per round in round order. The card's `header` is the round label; its `headerRight` is Copy to other time points (fr Copier vers les autres points temporels, pt Copiar para os outros pontos temporais), a small outline button with the `copy` icon. The body is a two-column grid of the indicator code (labelled as today, with the type's expected result) and the filter code (labelled as today), each a mono `TextArea` of 2 rows, `resizable`, full width, with its status-core issues under it, one line each, coloured as today, and no list of the ids it names. With a variant group, a line "Variant items (one numerator code per item; each uses this time point's filter code)" in en, fr and pt, then one field per item of the group in sort order, labelled `labelWithId(item.label, item.id)`, in a grid of up to three columns, each with its issues. There is no round menu, no selected round, no "no code" mark, no consistency line and no operator line under the code.
- **Copy to other time points** copies its round's indicator code, filter code and, for each item of the current group, its variant code into every other round, and marks the draft unsaved, as Apply to other rounds does today for the selected round.
- **The target field.** Each code field sets the target field on focus: its round, which field (`code`, `filterCode` or `variantCode`) and, for a variant item, the item id. Before any focus it is the first round's indicator code. Each field's element is held through `TextArea`'s `ref`.
- **Insertion.** A click on an id or an operator in the pane replaces the target field's selection with the text, or inserts it at the caret; with no caret yet known, at the end. A space goes before it unless it starts the field or follows whitespace, and one after it, as `insertSymbol` spaces today. The draft is marked unsaved, focus returns to the field and the caret sits after the inserted text. The list operator inserts `IN ()` with the caret between the parentheses.
- **The pane** (`data-tour="hfa-editor-variables"`), top to bottom:
  - "Variables" as its heading and, beside it, the target field's round label as a caption.
  - The search (`Input`, `searchIcon`, `clearable`, placeholder as today).
  - One chip per operator of `HFA_CODE_SYMBOLS` and `HFA_CODE_WORDS`, and one for the list form labelled `IN (…)`, each a small button wrapped in panther's `Tooltip` whose content is its meaning, the meanings moved here from the editor with their fr and pt. Under them one caption: "Compare a variable with an answer code, as in `q5 == 1`. Do not use the answer's label in quotation marks: `q5 == "Yes"` is never true.", in en, fr and pt.
  - "In this code" (fr Dans ce code, pt Neste código), shown only when the target field's code names an id: each id `validateHfaIndicatorCode` returns as referenced for that field, against its round's variables and the other indicators, with its label (the variable's label in that round, or the indicator's compact label) and, for a variable, its options as `value=label`.
  - The target field's round's variables matching the search, each with its id as a button that inserts it, its label, its type and its options.
  - "Other indicators", the other indicators matching the search, each as a button that inserts its id.
- **The copilot.** `HfaIndicatorEditorContext` loses `getSelectedTimePoint` and its comment says nothing of a looked-at round; the view's `state` is `indicatorId: <id>`; `get_hfa_indicator_editor` loses "The user is looking at round …"; its contract's description loses "Also names the round the user is looking at."
- **The texts users read.** The editor tour's comment (around 2388-2390), its code step and its variables step (2396-2432) describe every round in view, the filter, Copy to other time points, and a pane that serves the field being typed in, inserts at the cursor and closes and reopens from its Variables tab, in en, fr and pt. `how-to-data.md` gains, after the HFA indicators paragraph, one paragraph on the editor in the guide's style, naming each control by its `t3` label with fr and pt: the properties column, one box per time point, Copy to other time points, the Variables pane and its tab, and Save, Save and close, Cancel and Delete.
- **The docs.** SYSTEM_05:178 says the "Other indicators" list inserts an id at the cursor of the field last focused. SYSTEM_05 "The four indicator dictionaries" gains one paragraph on the code editor: the three columns, every round in view, the target field and insertion, Copy to other time points, and Save's refusal of a filter or variant code in a round without indicator code. SYSTEM_13:111 and :201 lose the selected round.

**Not in this step.** The manager beyond its import. The metadata-only modal (`edit_indicator.tsx`). Any panther change. The copilot's HFA tools beyond `get_hfa_indicator_editor`'s round line. The onboarding catalogue, which step 1 rewrote.

**Gates.** The floor.

**Ends with.** One commit.

## §5 Out of scope

- The copilot review, the three review states, the banner and the cut of the HFA guidance: PLAN_HFA_AI_REVIEW.
- Whether the code language refuses quoted operands: the open item "m010 reads every variable as a number" in SYSTEM_05.
- Any grouping of rounds, a round selector, syntax highlighting, and text areas that grow with their content.
- Where panther's side controls sit on a centre with no heading bar of its own.

## §6 Log

- Step 1: moved `indicators/_shared/read_input.ts` and `indicators/_shared/indicator_patch.ts` into `indicators/ai/`, and deleted `_shared/mod.ts`, instead of editing `read_input.ts` in place, because with `verification/` gone `ai/` is their one consumer and `lint:structure` refuses a `_shared/` child with fewer than two.
- Step 2: built "In this code" for a variant item's field against the round's variables and every indicator, its own included, instead of the other indicators, because the status core reads variant code that way and a variant item's code may name its parent.
- Step 2: an insertion puts a space after the text only when whitespace does not already follow, instead of always, because an insertion mid-code before a space would otherwise leave two.
- Step 2: a round's card shows Copy to other rounds only when there is more than one round, instead of on every card, because with one round it has nothing to copy to.
- Step 2: gave the `IN (…)` chip the meaning "is one of the values in parentheses: `x IN (1, 2)` means x is 1 or 2" in en, fr and pt, instead of moving "x is one of the listed values, here 1 or 2", because that text explained the example `x IN (1, 2)`, which the chip no longer shows, so the meaning now carries the example itself.
