# PLAN_HFA_AI_REVIEW: HFA indicators verified by the copilot's review and then by a person

Every HFA indicator gets one of three states: needs AI verification, needs human verification (with the AI's confidence, Check closely or Quick check) or verified. The states live in a new table, `hfa_indicator_reviews`. The copilot gets a tool, `review_hfa_indicators`, that runs one model call per indicator in the browser through the proxy. Each call may edit the indicator, and each answer is saved as needs human verification. The copilot's own creates and updates save at once and land in the same state. The manager shows the state in one column, under a banner that asks for verification while any indicator is not verified. A person works through the AI's edits in the code editor, one indicator after another, and marks each as verified. The HFA guidance is cut down to what the code means, and every convention is left to the standard (`client/public/info/hfa-indicators.md`). Written out on 2026-12-17 against `d0ca8fd3b`; every line number below is of that commit.

**Next step:** Do 4.

Repos: this one only. Read first: [CLAUDE.md](CLAUDE.md), [SYSTEMS.md](SYSTEMS.md), [SYSTEM_05_facilities_indicators.md](SYSTEM_05_facilities_indicators.md) "The four indicator dictionaries" (the HFA paragraphs) and "Client state & wizard", [SYSTEM_13_ai_assistant.md](SYSTEM_13_ai_assistant.md) "Principles", "The proxy", "Tools, view gating, and approval" and "The HFA tools", and [client/public/info/hfa-indicators.md](client/public/info/hfa-indicators.md). For step 1, also [PROTOCOL_APP_MIGRATIONS.md](PROTOCOL_APP_MIGRATIONS.md) "SQL Migrations" and "Adding a New Stored Schema". For step 3, also [PROTOCOL_APP_AI_TOOLS.md](PROTOCOL_APP_AI_TOOLS.md) and `panther/protocols/PROTOCOL_UI_AI_CHAT.md`. For step 4, also [PROTOCOL_APP_UI_CONVENTIONS.md](PROTOCOL_APP_UI_CONVENTIONS.md) and `panther/protocols/PROTOCOL_UI_STRUCTURE.md`.

Start when: now. The plan follows PLAN_HFA_EDITOR, which closed in `d0ca8fd3b`.

## §0 How to work this plan

- The instruction is "Do the next step of PLAN_HFA_AI_REVIEW.md."
- Branch, floor, conditional gates, tests, reading order and the review cadence are [PROTOCOL_APP_PLANS.md](PROTOCOL_APP_PLANS.md) and [panther/protocols/PROTOCOL_ALL_PLANS.md](panther/protocols/PROTOCOL_ALL_PLANS.md). Every step is in this repo, on `main`.
- The log is §6. The last step is 4. The close after step 4 runs `deno task test` once and deletes this file.
- No step, gate or test calls a model. The review call is tested through its pure parts in `lib/`.
- Code from git may be carried where a step says so: the old verification at `1405d2445^` (for example `git show 1405d2445^:lib/hfa_verification.ts`) and the approval modal at `d0ca8fd3b`.

### Vocabulary

- **indicator**: an HFA indicator, a row of `hfa_indicators`.
- **time point**: a row of `hfa_time_points`. The UI says "time point"; code and the old docs also say "round".
- **the standard**: `client/public/info/hfa-indicators.md`, the reference document `hfa-indicators`.
- **the guidance**: `getHfaIndicatorsGuidance` (`lib/hfa_indicator_guidance.ts`).
- **the status core**: `hfaIndicatorsStatus` and its issues (`lib/hfa_indicator_code.ts`).
- **verification state**: one of **needs AI verification**, **needs human verification** and **verified**. Stored and typed as `needs_ai_verification`, `needs_human_verification` and `verified` (`HfaIndicatorVerification`).
- **confidence**: **Check closely** or **Quick check** (`check_closely`, `quick_check`, `HfaIndicatorConfidence`). Only needs human verification has one.
- **review row**: a row of `hfa_indicator_reviews`. A row is **current** when its `indicator_updated_at` equals its indicator's `updated_at`. An indicator with no current row is at needs AI verification.
- **the AI's note**: the text a review row holds for the person who verifies the indicator: what the AI changed and what to look at.
- **before snapshot**: what a review row keeps of the indicator before the AI's first edit since the indicator was last verified: either "created" (the AI created it) or the indicator's fields, code and variant code.
- **a review**: one model call over one indicator, made by `review_hfa_indicators`. Its answer is a confidence, a note and an optional edit.
- **the sequence**: the indicators at needs human verification, in long-label order, as the code editor steps through them.

## §1 The problem

Tim, 2026-12-16: "i want to completely redesign the AI verification system, as follows: We largely remove verification UI. Instead... One nice big context doc for AI to explain to the AI the overall goal for a set of clean indicators, what that means, index indicators.. -- this includes TASK FOR AGENT: 'Make the most use of this data' - i.e. if variables have not been used, consider if/how they could, in keeping with existing pattern -- Auto-create indicators from unused variables IN THE SAME FASHION AS SISTER/RELATED INDICATORS THAT ALREADY EXIST. The AI work is done through copilot. no separate AI. although the AI copilot has tools for verification that essentially spawn subagents - i.e. a tool is another AI run?? Maybe a UI button to trigger a global 'clean' process, or maybe this is just an AI copilot ask. The actual verification findings are hidden (but behind the scenes). Instead, there is a single column in the HFA indicators main table for 'Needs human verification', AND... these are categorise by AI's confidence in its work - e.g. Not sure, pay close attention, vs just light-touch check. So every indicator has three possible states: 'needs-ai-verification', 'needs-human-verification', 'verified'. If any are not 'verified', agent asks 'Would you like to validate the indicators?' Maybe in the form of a Banner that surfaces when any signle indicator hasn't yet been checked"

### 1.1 The app today

- No verification exists. PLAN_HFA_EDITOR removed the old one (`1405d2445`), and migration 233 dropped its tables. Nothing records whether a person or the AI has checked an indicator.
- The copilot's HFA writes ask a person first. `create_hfa_indicators` and `update_hfa_indicators` declare `approval.propose` with a modal merge view (`client/src/components/data/hfa/indicators/ai/tools.ts:783-912`, `929-1114`, `openProposalDiff` 601-616, `ai/proposal_diff.tsx`). `delete_hfa_indicators` uses panther's built-in dialog (`tools.ts:1139-1234`). The chat's approval policy is `{ requireForKind: "write", requireKind: true, exempt: COPILOT_APPROVAL_EXEMPT }` (`client/src/components/instance/copilot/panel.tsx:174-178`, `lib/ai_tools/copilot_catalogue.ts:295-314`). The manager's instructions tell the model "Every write here is batched and shown to the user for confirmation before it applies" (`client/src/components/instance/copilot/build_system_prompt.ts:266`).
- Unused variables: the manager's Check unused variables (`client/src/components/data/hfa/indicators/manager.tsx:656-729`, menu 983-993) lists them, and its Add opens an empty create form. The copilot already lists them (`get_hfa_variables` with `unusedOnly`, `lib/ai_tools/contracts_hfa.ts:143-145`) and finds an indicator's family (`get_hfa_indicators` with `search` or `namesVariable`). The standard's "Making the most of the data" says when to add an indicator and how.
- The guidance is sent with every message from the manager and the editor (`manager.tsx:155-158`, `code_editor/code_editor.tsx:664-678`). It repeats rules the standard holds: the default type and the label wording (`lib/hfa_indicator_guidance.ts:33`; the standard at 41 and 43), never quoting a value (41; standard 72), testing positively (46; standard 73), and the same code in every time point (49; standard 145).
- Every write path moves `hfa_indicators.updated_at`: `writeHfaIndicatorEntry` (`server/db/instance/hfa_indicators.ts:1341-1384`), `createHfaIndicator` (835), `updateHfaIndicator` (859), `batchUploadHfaIndicators` (920), the workbook import (1204) and the service-category tag rewrite (1549). Replace all deletes every indicator (998). Adding a time point copies code forward without moving it (`server/routes/instance/hfa_time_points.ts:47-71`). A category or sub-category delete sets the indicator's column to NULL through its foreign key without moving it (`server/db/instance/_main_database.sql:948-949`). A time point's survey import replaces its variables inside one transaction (`server/worker_routines/import_hfa_data_csv/integrate_staged.ts:47-63`).
- The editor opens on one indicator with props the manager reads at that moment (`manager.tsx:456-504`). `openEditor` resolves with the editor's close value (`panther/_303_components/special_state/generic_editor_wrapper.tsx:37-43`), so the manager can open the next indicator when one closes. The table sorts by long label by default (`manager.tsx:89-91`), which puts a family's members together. Panther's `Table` filters and sorts its rows inside itself and exports nothing that returns them (`panther/_303_components/tables/display_table/table.tsx:130-165`, `mod.ts`).

### 1.2 Facts the design rests on

- A model call in the browser goes through the proxy as the report backbone's does: `createAiProxyClient` and `callAIStructured` (`client/src/components/products/report/draft_report_backbone.ts:49-61`). `callAIStructured` takes an abort signal (`panther/_116_ai_one_shot/one_shot_structured.ts:42-45`). It returns `data: null` on a refusal, a cut-off answer or an answer the schema refuses (57-61).
- A tool call's signal is aborted by Stop (`panther/_305_ai/_core/tool_engine.ts:352-355`). A tool's `inProgressComponent` is drawn while the call runs (`panther/_305_ai/_components/message_list.tsx:105-121`), so it can show progress the handler writes to a signal.
- Calls through the proxy count against the daily and weekly limits and are written to `ai_usage_logs`. Cache reads do not count against the limits (SYSTEM_13 "The proxy", point 9).
- The SPA reads an app reference document with a same-origin fetch of `/info/<id>.md` (`readAppDoc`, `lib/ai_tools/tools_reference_docs.ts:155-188`, not exported). The standard's entry is in `SPA_REFERENCE_DOCS` (`client/src/components/instance/copilot/client_reference_docs.ts:18-25`).
- A write tool with no `approval` saves without a dialog when the catalogue lists it in `COPILOT_APPROVAL_EXEMPT`. `server/tests/copilot_catalogue_test.ts:262-274` pins that list.
- An unreachable client file fails `lint:structure` (`lint_structure.ts:517-537`), so a component leaves in the same step as its last consumer.
- The old verification's pieces, kept in git: the call's system text, output schema and edit-to-patch (`git show 1405d2445^:lib/hfa_verification.ts`, 51-76, 86-175, 271-294), its error text for an API error (177-191), the calls in flight (`git show 1405d2445^:server/worker_routines/hfa_verification/run.ts`), and a throwaway-database test (`git show 1405d2445^:server/tests/hfa_verification_test.ts:332-356`).

### 1.3 What real instances hold

Read on 2026-12-17 from production, using SELECT and `printenv` only:

- Eight instances hold HFA indicators: demo 240, guinee 497, madagascar 481, mali 421, nigeria 475, sierraleone 499, somalia 475, tajikistan 224. Each has 1 to 4 time points. Nigeria (3 time points) and tajikistan (4) hold no survey variables yet.
- Unused variables per time point, structural variables excluded, found by matching each variable id as a whole word in the stored code: demo 42 of 136, madagascar 31 of 226, mali 12 of 144, 12 of 172 and 14 of 195, sierraleone 8 of 136, somalia 29 of 176 and 41 of 149.
- The limits on all eight are 50,000,000 tokens per user per day and 300,000,000 per instance per week.
- Text volume of the largest set (mali): 100,363 characters of labels, 22,177 of code and 110,638 of variable ids and labels. Even with no cache reads, a review of every indicator stays under one user's daily limit.

## §2 The model

### 2.1 The three states

Every indicator is in one verification state. An indicator with no current review row is at needs AI verification. That covers every indicator that exists when the plan lands, every indicator a person creates or imports, and every indicator a write has changed since its row was written. A current row holds either needs human verification, with a confidence, the AI's note and an optional before snapshot, or verified.

`hfa_indicator_reviews` (migration 234) has one row per indicator at most:

- `indicator_id` is the primary key and references `hfa_indicators`, with ON DELETE CASCADE.
- `state` is `needs_human_verification` or `verified`.
- `confidence` is `check_closely` or `quick_check`. `note` is text. `before_edit` is the before snapshot as JSON text, with its schema in `lib/types/_hfa_indicator_review_before.ts`.
- `indicator_updated_at` is the indicator's `updated_at` when the row was written. `updated_at` is when the row was written.
- A CHECK holds: needs human verification has a confidence and a note; verified has no confidence, note or before snapshot.

The read (`getHfaIndicatorReviews`) returns current rows only. A row whose indicator has moved on is ignored, and a later write of a row replaces it. The stamp `hfaIndicatorReviewsVersion`, on the indicators summary, is MD5 over the table's `MAX(updated_at)` and `COUNT(*)`. A review therefore moves no dictionary stamp and no package's recorded `hfaIndicatorsVersion`. The manager reads the reviews again whenever this stamp or `hfaIndicatorsVersion` moves.

### 2.2 What moves an indicator

| Event                                                                                                                                                       | State after                                                                            |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| A review answers, with or without an edit                                                                                                                   | needs human verification, with the answer's confidence and note                        |
| `create_hfa_indicators` or `update_hfa_indicators` writes the indicator                                                                                     | needs human verification, with the confidence and note the call gives                  |
| A person presses Mark as verified, from any state                                                                                                           | verified                                                                               |
| Any other write to the indicator: the editor's Save, the metadata form, Add, an Excel import, a service-category delete, the copilot's draft edit then Save | needs AI verification (its `updated_at` moved, so its row is no longer current)        |
| A time point's survey import                                                                                                                                | needs AI verification for every indicator with main or variant code in that time point |
| Replace all, or deleting the indicator                                                                                                                      | the row goes with the indicator                                                        |
| Adding, renaming or deleting a time point; deleting a category or sub-category; editing variant groups or items                                             | unchanged                                                                              |

The before snapshot: an AI write keeps the before snapshot of a current needs human verification row. Otherwise it stores the indicator as it was before that write: "created" for `create_hfa_indicators`, and none when the AI changed nothing.

### 2.3 The AI's work

- **The review tool.** `review_hfa_indicators({ indicatorIds? })` is admitted in the `hfa_indicators` view, needs `can_configure_data`, and saves without a dialog. With no ids, it reviews every indicator at needs AI verification. With ids, it reviews those, whatever their state.
  - It reads fresh state: the indicators, taxonomy, code, variant code, dictionary, display rows and reviews, and the standard, through `readAppDoc`.
  - It refuses when no time point holds survey variables.
  - It builds the system text once, then makes one `callAIStructured` call per indicator through `createAiProxyClient`, in long-label order. The first call goes alone, so the cached system text is written once; after it, four calls are in flight.
  - The system text has two blocks. The first is the instructions, the guidance and the standard. The second is the set: the taxonomy, every indicator with its code, and the variable list. The message is the indicator's detail block.
  - The answer is `{ confidence, note, edit }`. `edit` has nullable fields, and null keeps a field. The note is in the instance language.
  - An edit passes the checks `update_hfa_indicators` makes before it saves, and is then saved as one entry of `saveHfaIndicatorsBatch`. An answer with no edit, or an edit that changes nothing, is saved as a review with no edit.
  - These indicators stay at needs AI verification and are listed with the reason in the result: an edit that fails those checks, a `data: null` answer, and a write the server refuses.
  - A thrown API error, the proxy's limit included, stops further calls. The calls already in flight finish and save. Stop aborts the calls in flight. Every answer saved before that stays saved.
  - The card shows how many indicators of how many have been answered. The result states how many were reviewed and edited, the count at each confidence, and the indicators left at needs AI verification with each reason. Over `AI_INLINE_LIST_MAX` that list is written as its count.
- **The copilot's own writes.** `create_hfa_indicators` and `update_hfa_indicators` take a confidence and a note for each indicator and save at once. Their checks before saving are those their `propose` makes today, and their results are what their `commit` returns today. `batchUploadHfaIndicators` and `saveHfaIndicatorsBatch` write a review row for every indicator they write, in the same transaction, so every AI write sets needs human verification in code, not by the model's choice. `delete_hfa_indicators` keeps its dialog.
- **Unused variables.** No new tool. Asked to make the most of the data, the copilot uses its existing reads and `create_hfa_indicators`, as the standard's "Making the most of the data" says.
- **What the copilot reads.** `get_hfa_indicators` prints each indicator's verification state and confidence, and filters by state. `get_hfa_indicator_details` also prints the AI's note. The manager's instructions say that the copilot's creates and updates save at once and land at needs human verification, and that deletes ask first.

### 2.4 The person's verification

- **The manager**, for every user who can open it: a Verification column. It shows Needs AI verification, Needs human verification: Check closely, Needs human verification: Quick check, or Verified. It sorts in that order and filters by those values.
- **The banner**, for `can_configure_data`, while the reviews have loaded and any indicator is not verified. It sits above the table and reads, for example, "120 indicators need AI verification. 48 need human verification." It has two buttons:
  - Ask the AI to verify, while any indicator needs AI verification and a time point exists. It sends, in a new conversation, the prompt (en) "Verify the HFA indicators that need AI verification. Then add indicators for the survey variables that no indicator uses, where a related indicator shows the pattern." through `requestCopilotPrompt`.
  - Verify AI edits, while any indicator needs human verification. It opens the sequence at its first indicator.
- **The sequence.** A click on a row at needs human verification opens the sequence at that row. Any other row opens the editor alone. The sequence is the needs human verification indicators at the moment it opens, in long-label order. The editor's heading bar shows "3 of 48" with Previous and Next. Both are disabled while the draft has unsaved changes.
- **Mark as verified**, in every editor's heading bar.
  - With unsaved changes, it saves the draft and verifies the indicator in one write. Save's refusals still apply.
  - Without unsaved changes, it verifies the indicator as stored.
  - In the sequence it then opens the next indicator, and after the last one it closes. Outside the sequence it closes the editor.
- **The editor's verification block**, at the top of the left column. It shows the state, and for needs human verification the confidence and the AI's note. While a before snapshot exists, it shows Show changes. Show changes opens a read-only side-by-side view of the indicator before the AI's first edit since it was last verified and the indicator as stored. For an indicator the AI created, the left side is empty. The block follows the live reviews, so a plain Save turns it to Needs AI verification.

### 2.5 The guidance and the standard

The guidance states the indicator model, the grammar, how m010 evaluates code, the scope of what the copilot can create, and how to work. Every convention for writing a good indicator is in the standard alone. The review's system text, the manager's view and the editor's view carry the same guidance.

## §3 Rulings

1. **The copilot does the AI work.** There is no separate AI. A copilot tool may run subagents: a tool that makes its own model calls. PLAN_HFA_EDITOR removed the whole old verification, so this plan only adds the new one. (Tim, 2026-12-16)
2. **The findings are hidden from the UI and kept behind the scenes.** No list of findings is stored or shown. The person sees the confidence, the AI's note and Show changes (ruling 18). (Tim, 2026-12-16 and 2026-12-17)
3. **Three states, in Tim's words: needs AI verification, needs human verification, verified.** Needs human verification carries the AI's confidence. The indicators table shows the state in one column. UI labels and stored values follow these words: `needs_ai_verification`, `needs_human_verification`, `verified`. The person's action is Mark as verified. (Tim, 2026-12-16; the names, 2026-12-17)
4. **While any indicator is not verified, a banner asks whether to verify the indicators.** (Tim, 2026-12-16)
5. **The AI saves its edits itself, and every AI edit sets needs human verification deterministically**: in code, in the transaction of the write. (Tim, 2026-12-16)
6. **The standard is `client/public/info/hfa-indicators.md`**: the single source of truth, exactly what the copilot sees, not added to every conversation, and changed without changing the app's code. Done in `c55b986db`. (Tim, 2026-12-16)
7. **Less complexity wins.** (Tim, 2026-12-16)
8. **The reviews run in the browser, inside the tool, through the proxy.** Their calls count against the daily and weekly limits and are written to the usage log. There is no server worker, queue, run table or boot-time reset. Closing the tab stops the run; answers already saved stay. (Tim, 2026-12-17)
9. **The state is the table `hfa_indicator_reviews`, created by migration 234.** A row is stale once its indicator's `updated_at` moves. A time point's survey import resets the indicators with code in that time point. The table has its own stamp on the indicators summary. (Tim, 2026-12-17)
10. **A person's plain Save sends the indicator back to needs AI verification.** Mark as verified saves and verifies in one write. (Tim, 2026-12-17)
11. **Mark as verified works from any state.** (Tim, 2026-12-17)
12. **An AI review that changes nothing still sends the indicator to needs human verification.** Only a person verifies. (Tim, 2026-12-17)
13. **Two confidence levels, Check closely and Quick check**, each defined by the standard's "What needs a closer look by a person". (Tim, 2026-12-17)
14. **Existing indicators start at needs AI verification.** (Tim, 2026-12-17)
15. **`delete_hfa_indicators` keeps its dialog.** `create_hfa_indicators` and `update_hfa_indicators` lose theirs. (Tim, 2026-12-17)
16. **No tool for unused variables.** The copilot uses its existing reads and `create_hfa_indicators`, with a confidence and a note per indicator. (Tim, 2026-12-17)
17. **A person works through the AI's edits in a sequence in the editor**, over the indicators that need human verification, in long-label order. No panther change. (Tim, 2026-12-17)
18. **The editor shows the confidence, the AI's note and Show changes.** (Tim, 2026-12-17)
19. **The guidance is cut down in a step of this plan.** (Tim, 2026-12-17)
20. **The plan starts at once**: `Do 1`, with the Surfaces written now. (Tim, 2026-12-17)

## §4 Steps

### Step 1: the review table, its read, its stamp and the reset at survey import

**Surface.**

- Added: `server/db/migrations/instance/234_hfa_indicator_reviews.sql`, `lib/types/_hfa_indicator_review_before.ts`, `server/db/migrations/data_transforms/hfa_indicator_reviews.ts`, `server/tests/hfa_indicator_reviews_test.ts`.
- Edited, code: `server/db/instance/_main_database.sql`, `lib/types/hfa_types.ts`, `lib/types/mod.ts`, `lib/types/instance_sse.ts`, `lib/api-routes/instance/hfa_indicators.ts`, `server/db/instance/hfa_indicators.ts`, `server/db/instance/instance.ts`, `server/routes/instance/hfa_indicators.ts`, `server/routes/instance/datasets.ts`, `server/worker_routines/import_hfa_data_csv/integrate_staged.ts`, `server/db_startup.ts`, `server/tests/permission_matrix_test.ts`, `client/src/state/instance/t1_store.ts`, `server/tests/hfa_round_reimport_test.ts` (it drives the survey import, so it holds the reset inside it).
- Edited, docs: `SYSTEM_05_facilities_indicators.md`, `SYSTEM_06_ingestion.md`, `SYSTEM_02_persistence.md`, `SYSTEM_03_realtime_cache.md` (its notify catalog names the stamps `indicators_updated` carries), `PROTOCOL_APP_MIGRATIONS.md`, `PROTOCOL_APP_STATE.md`.

**Deliverable.**

- Migration 234 is idempotent SQL creating `hfa_indicator_reviews` as §2.1 states, with its CHECKs. The base schema holds the same table after `hfa_indicators`. It inserts no rows (ruling 14).
- `lib/types/_hfa_indicator_review_before.ts` is the stored schema of `before_edit`, a `z.strictObject` union of its own, not built from a route schema:
  - `{ kind: "created" }`
  - `{ kind: "edited", indicator, code, variantCode }`, where `indicator` holds the indicator's fields but its id and sort order, `code` holds `{ timePoint, code, filterCode? }` and `variantCode` holds `{ timePoint, itemId, code }`.

  It has a parse helper, and `lib/types/mod.ts` exports it. `server/db/migrations/data_transforms/hfa_indicator_reviews.ts` validates every stored `before_edit` against it, with no transform blocks yet, and is appended last to `INSTANCE_DATA_TRANSFORMS` (`server/db_startup.ts:207-215`).
- `lib/types/hfa_types.ts` adds `HfaIndicatorVerification`, `HfaIndicatorConfidence` and `HfaIndicatorReview`. `HfaIndicatorReview` is a union on `state`:
  - `needs_human_verification`, with `confidence`, `note` and `before` (parsed, or null)
  - `verified`, with the indicator id only.
- `getHfaIndicatorReviews` (GET `/hfa-indicators/reviews`, `can_view_data`) returns the current rows only, joined on `indicator_updated_at = updated_at`.
- `getHfaIndicatorReviewsVersion` (`server/db/instance/instance.ts`) gives the stamp of §2.1. `InstanceIndicatorsSummary` and `InstanceState` (`lib/types/instance_sse.ts:176`, `:223`) carry `hfaIndicatorReviewsVersion`. `getInstanceIndicatorsSummary` fills it (121-147). The T1 store defaults it to "" and sets it with the others (`client/src/state/instance/t1_store.ts:91`, `355-364`).
- `resetHfaIndicatorReviewsForTimePoint(sql, timePoint)` (`server/db/instance/hfa_indicators.ts`) deletes the rows of every indicator with main or variant code in the time point. `integrateStagedHfaData` calls it inside its transaction, beside the variables' replacement (`integrate_staged.ts:62-63`). `notifyHfaImportFinished` (`server/routes/instance/datasets.ts:764-776`) also notifies the indicators summary when `hfaIndicatorReviewsVersion` differs from the snapshot taken before the import (`snapshotBeforeHfaImport`, 783-790), as it already does for the structure stamp.
- The permission matrix holds `getHfaIndicatorReviews: closed("can_view_data")`.
- `server/tests/hfa_indicator_reviews_test.ts` uses a throwaway database, as `1405d2445^:server/tests/hfa_verification_test.ts:332-356` did. It pins:
  - the read returns a row that is current and ignores one whose indicator was written since;
  - a row cascades with its indicator's delete;
  - the CHECKs refuse a verified row with a note and a needs human verification row without a confidence;
  - the reset deletes the rows of indicators with main or variant code in the time point and keeps the others;
  - the stamp moves on an insert, an update and a delete of a row.
- SYSTEM_05:
  - It gains a section "HFA indicator verification", after "HFA time points". It states §2.1 and §2.2 as they now stand in code: the table, the states, current rows, the read, the stamp, the reset, the before snapshot's schema, and which events change nothing. It describes the code as this step leaves it, so the only write it names is the reset.
  - Its manifest claims the two new `.ts` files outside `server/db/migrations/`.
  - Its Open items gain one line. Adding a time point copies code forward without moving any indicator's `updated_at` or notifying the indicators channel (`server/routes/instance/hfa_time_points.ts:47-77`). An open manager's Time points and Status columns therefore read the new time point as having no code until the next indicator write. Edit: the carry-forward moves `updated_at` of each indicator it gives code, and the route notifies the indicators summary.
- SYSTEM_06 states the reset in the HFA integrate and the extra notification.
- SYSTEM_02:161 and `PROTOCOL_APP_MIGRATIONS.md` ("How It Works", and the Locations table under "Stored Data Schemas") name the new transform and the new stored schema.
- `PROTOCOL_APP_STATE.md:67` names the new stamp.

**Not in this step.** Any write of a review row other than the reset: the AI's writes (step 3) and Mark as verified (step 4). Any UI. The carry-forward's stamp, which stays an open item.

**Gates.**

- `./validate_migrations` and `./validate_fresh_boot`.
- `deno task test:files server/tests/hfa_indicator_reviews_test.ts server/tests/permission_matrix_test.ts`.

### Step 2: the guidance states what the code means, and the standard the conventions

**Surface.**

- Edited, code: `lib/hfa_indicator_guidance.ts`.
- Edited, docs: `SYSTEM_05_facilities_indicators.md`, `SYSTEM_13_ai_assistant.md`.

**Deliverable.**

- The guidance keeps the indicator model, what type and aggregation measure, the grammar, how m010 evaluates code, the scope and the way to work. How m010 evaluates code covers values read as numbers, what a quoted value is compared as, select_multiple, the filter, missingness, sentinel handling and what a negation does to a kept don't-know, references and cycles, variant groups, and a time point with no variables.
- It drops every convention the standard states:
  - the default type and aggregation as an instruction (33, standard 41);
  - the measurement wording in labels (33, standard 43);
  - "Compare … never to its label" and "Never quote a value" as instructions (41, standard 72);
  - "Test positively for yes … never with a negation" (46, standard 73);
  - "Keep the code identical across rounds …" (49, standard 145).
- Nothing moves into the standard, which already holds each of these.
- SYSTEM_05 ("HFA indicator code has ONE home", the sentence on what the guidance states) and SYSTEM_13 ("The HFA tools", the sentence on what the guidance states) say what it now holds.

**Not in this step.** The standard. The view instructions in `build_system_prompt.ts` (step 3). The review's system text (step 3).

**Gates.**

- This prints nothing: `grep -n -E "Never put the measurement|Never quote|Test positively|Keep the code identical|Compare a coded variable" lib/hfa_indicator_guidance.ts`.

### Step 3: the copilot's review and its own writes set needs human verification

**Surface.**

- Added: `lib/hfa_indicator_review_call.ts`, `client/src/components/data/hfa/indicators/ai/review_tool.tsx`, `client/src/components/data/hfa/indicators/ai/write_checks.ts` (the checks the update and the review share), `server/tests/hfa_indicator_review_call_test.ts`.
- Deleted: `client/src/components/data/hfa/indicators/ai/proposal_diff.tsx`.
- Edited, code: `lib/mod.ts`, `lib/hfa_indicator_guidance.ts`, `lib/hfa_indicator_code.ts` (`hfaIndicatorBasis`, which the AI's saves and the person's verify name), `lib/api-routes/instance/hfa_indicators.ts`, `lib/ai_tools/contracts_hfa.ts`, `lib/ai_tools/copilot_catalogue.ts`, `lib/ai_tools/format_hfa_indicators_for_ai.ts`, `lib/ai_tools/tools_reference_docs.ts`, `server/db/instance/hfa_indicators.ts`, `server/routes/instance/hfa_indicators.ts`, `client/src/components/data/hfa/indicators/ai/tools.ts`, `client/src/components/data/hfa/indicators/ai/read_input.ts`, `client/src/components/data/hfa/indicators/ai/editor_tools.ts`, `client/src/components/instance/copilot/build_system_prompt.ts`, `server/tests/hfa_indicator_reviews_test.ts`, `server/tests/copilot_catalogue_test.ts`, `server/tests/format_hfa_indicators_for_ai_test.ts`, `server/tests/hfa_code_fold_write_test.ts` (it calls the two reshaped batch writes, and now the editor's save as its own write).
- Edited, docs: `SYSTEM_05_facilities_indicators.md`, `SYSTEM_13_ai_assistant.md`, `TESTING_SCRIPT_FOR_AI_COPILOT.md` (its J4 and J5 described the create and update dialogs).

**Deliverable.**

- **The AI's write routes record the review.** `lib/api-routes/instance/hfa_indicators.ts` adds `hfaIndicatorReviewInputSchema`, `{ confidence, note }` with `note` at least one character. The contracts derive from it.
  - `saveHfaIndicatorsBatch` (`lib/api-routes/instance/hfa_indicators.ts:397-412`) takes `indicators: { indicatorId, confidence, note, edit?: { indicator, code?, variantCode? } }[]`. A refinement holds that `edit.indicator.indicatorId` equals `indicatorId`.
  - `batchUploadHfaIndicators` (341-351) takes `reviews: { indicatorId, confidence, note }[]`, refined to name each given indicator once and no other.
  - In `server/db/instance/hfa_indicators.ts`:
    - `saveHfaIndicatorsBatch` writes each edit through `writeHfaIndicatorEntry`, then upserts a needs human verification row for every entry with the indicator's new `updated_at`, the given confidence and note, and the before snapshot of §2.2, all in its one transaction.
    - `batchUploadHfaIndicators` writes a row with `{ kind: "created" }` for each indicator it creates.
    - Neither moves an indicator it does not edit.
  - `saveHfaIndicatorFull`, the editor's save, writes no review row. It keeps its refusals, but no longer goes through the AI's batch function: a shared internal write serves both.
- **`lib/hfa_indicator_review_call.ts`**, pure, exported from `lib/mod.ts`, is carried and changed from `1405d2445^:lib/hfa_verification.ts`:
  - `buildHfaReviewSystem(read, standard, language)` returns the two system blocks of §2.3. The instructions say:
    - review one indicator against the standard and the survey, with its family in view;
    - edit only what the standard or the labels make wrong, and return no edit when the indicator is right;
    - choose `quick_check` only when the standard's "A quick check is enough" holds, and `check_closely` otherwise or when unsure;
    - write the note in the instance language, at most three sentences, saying what changed and what a person should look at, or why the indicator is right;
    - leave the code of a time point with no survey variables as it is;
    - never name a variable the time point lacks;
    - never create a category, sub-category, service category, variant group or item.
  - `buildHfaReviewMessage(formatter, indicatorId)` is the detail block.
  - `hfaReviewOutputSchema` is `{ confidence, note, edit }`. `edit` is null or has every field nullable. Code and variant code rows are listed only where the edit changes them: an empty code clears it, and a null code keeps it.
  - `hfaReviewEditToPatch` turns an edit into an `HfaIndicatorEditorPatch` with every null field absent.
  - `modelCallErrorMessage` gives the response body's own message for an API error.
  - The guidance's doc comment names the review's system text as its third consumer.
- **Contracts and catalogue.**
  - `create_hfa_indicators` takes `confidence` and `note` on each indicator, and `update_hfa_indicators` on each update. Their descriptions say the write saves at once and puts each indicator at needs human verification with that confidence and note, for a person to verify. They say nothing about a dialog.
  - `review_hfa_indicators` takes `{ indicatorIds?: string[] }` (`.min(1)` when given), is `kind: "write"`, and its description states §2.3.
  - `get_hfa_indicators` adds the filter `verification`, with the three state values, and its description and `get_hfa_indicator_details`' say what they print.
  - In `lib/ai_tools/copilot_catalogue.ts`, `review_hfa_indicators` is admitted in `hfa_indicators` and needs `can_configure_data`. `COPILOT_APPROVAL_EXEMPT` adds `create_hfa_indicators`, `update_hfa_indicators` and `review_hfa_indicators`, and its comment says why: each records a review row for a person to verify.
  - `server/tests/copilot_catalogue_test.ts` pins the group, the requirement and the exempt list.
- **The client tools.**
  - `create_hfa_indicators` and `update_hfa_indicators` lose `approval`, `openProposalDiff` and the modal. Their handlers make today's checks before saving, save through the reshaped routes, and return what `commit` returns today. An update whose given fields change nothing for any indicator writes nothing, and says so.
  - `indicatorLayout` (`tools.ts:288-344`) leaves with its only consumer, and `ai/proposal_diff.tsx` is deleted.
  - `review_tool.tsx` builds `review_hfa_indicators` as §2.3 states. It uses `readAppDoc`, which `lib/ai_tools/tools_reference_docs.ts` now exports, over the `hfa-indicators` entry of `SPA_REFERENCE_DOCS`.
  - Its progress is a signal keyed by the call's `toolUseId`, drawn by its `inProgressComponent` as "n of N".
  - `buildHfaIndicatorTools` (`tools.ts`) includes it.
  - `loadReadInput` (`ai/read_input.ts:106-133`) loads the reviews.
- **What the copilot reads.**
  - `HfaIndicatorsForAIInput` (`lib/ai_tools/format_hfa_indicators_for_ai.ts:37-47`) gains `reviews: HfaIndicatorReview[] | undefined`. Undefined prints no verification.
  - The list line ends with the state and, for needs human verification, the confidence. The detail block adds the state, the confidence and the AI's note.
  - `editor_tools.ts` passes `undefined`: the draft is not what any review is about.
  - `server/tests/format_hfa_indicators_for_ai_test.ts` pins both prints and the filter.
- **The manager's instructions** (`build_system_prompt.ts:263-275`) replace "Every write here is batched and shown to the user for confirmation before it applies, so propose …". They now say that creates and updates save at once and put each indicator at needs human verification, with the confidence and note given; that deletions ask the user first; and that a request to verify the indicators means reviewing those at needs AI verification and then making the most of the data, as the standard says.
- **The tests.** `server/tests/hfa_indicator_reviews_test.ts` adds the AI writes:
  - a batch entry with an edit writes the indicator and a current needs human verification row with the before snapshot;
  - a second edit keeps the first before snapshot;
  - an entry without an edit moves no `updated_at`;
  - a create writes `{ kind: "created" }`.

  `server/tests/hfa_indicator_review_call_test.ts` pins the output schema, `hfaReviewEditToPatch`, and that the system blocks are one text per snapshot and include the standard and the guidance.
- **The docs.** SYSTEM_13 "The HFA tools" and the approval-policy paragraph of "Tools, view gating, and approval" describe the review tool, the subagent calls through the proxy and their accounting, and the writes without dialogs. The `callAIStructured` bullet of "The panther engine" names the review tool among its callers. SYSTEM_05's verification section gains the AI's writes, and its manifest claims `lib/hfa_indicator_review_call.ts` and `server/tests/hfa_indicator_review_call_test.ts`.

**Not in this step.** Any UI beyond the chat: the column, the banner, the editor, Mark as verified and Show changes (step 4). `/mcp`. `delete_hfa_indicators`, which keeps its dialog. `update_hfa_indicator_editor`.

**Gates.**

- `deno task test:files server/tests/hfa_indicator_reviews_test.ts server/tests/hfa_indicator_review_call_test.ts server/tests/copilot_catalogue_test.ts server/tests/format_hfa_indicators_for_ai_test.ts`.
- This prints nothing: `git grep -n -E "HfaProposalDiff|openProposalDiff|proposal_diff" -- lib client/src server 'SYSTEM_*.md' 'PROTOCOL_APP_*.md'`.

### Step 4: the column, the banner, the sequence, Mark as verified and Show changes

**Surface.**

- Added: `client/src/components/data/hfa/indicators/code_editor/verification_block.tsx`, `client/src/components/data/hfa/indicators/code_editor/changes_modal.tsx`.
- Edited, code: `lib/api-routes/instance/hfa_indicators.ts`, `server/db/instance/hfa_indicators.ts`, `server/routes/instance/hfa_indicators.ts`, `server/tests/hfa_indicator_reviews_test.ts`, `server/tests/permission_matrix_test.ts`, `server/tests/hfa_code_fold_write_test.ts` (it calls the editor's save, which now takes `verify`), `client/src/components/data/hfa/indicators/manager.tsx`, `client/src/components/data/hfa/indicators/code_editor/code_editor.tsx`, `client/src/components/data/hfa/indicators/code_editor/properties_column.tsx`, `client/src/components/data/hfa/indicators/code_editor/mod.ts`, `client/src/components/instance/copilot/build_system_prompt.ts`, `client/src/onboarding/tours.ts`.
- Edited, docs: `client/public/info/how-to-data.md`, `SYSTEM_05_facilities_indicators.md`.

**Deliverable.**

- **The person's verification on the server.**
  - `verifyHfaIndicator` (POST `/hfa-indicators/verify`, `can_configure_data`, body `{ indicatorId }`) upserts a verified row at the indicator's current `updated_at` and refuses an unknown id.
  - `saveHfaIndicatorFull` (`lib/api-routes/instance/hfa_indicators.ts:385-396`) takes `verify: boolean`. When true, it upserts a verified row with the indicator's new `updated_at` in the save's transaction.
  - Both notify the indicators summary.
  - The permission matrix holds `verifyHfaIndicator: closed("can_configure_data")`.
  - `server/tests/hfa_indicator_reviews_test.ts` pins that a verify makes a current verified row with no note or before snapshot, that a save with `verify` does the same after its write, and that a save without it leaves the indicator with no current row.
- **The manager.**
  - It reads `getHfaIndicatorReviews` in an effect keyed on `hfaIndicatorsVersion` and `hfaIndicatorReviewsVersion`, as its other reads are (`manager.tsx:190-278`).
  - It adds the Verification column of §2.4 after Consistent (`manager.tsx:963-980`), sortable and filterable.
  - It shows the banner of §2.4 where the no-time-point notice sits (1051-1055), using `plural`, with each clause only when its count is above zero.
  - It opens the editor from Verify AI edits and from a row as §2.4 states. `handleOpenCodeEditor` (456-504) opens each next indicator, with props read at that moment, while the editor closes with `{ open: indicatorId }`.
  - The editor gets the review as an accessor over the manager's live reviews, and the sequence as its ids and position.
- **The editor.**
  - The heading bar (`code_editor.tsx:162-221`) holds:
    - in the sequence, "n of N" with Previous and Next, disabled while `needsSaving`;
    - Mark as verified for every indicator, before Delete. It is `createButtonAction` over `saveHfaIndicatorFull` with `verify: true` while `needsSaving`, and over `verifyHfaIndicator` otherwise. It then closes with the next id, or with nothing.
    - Save and Save and close send `verify: false`.
  - The close value's type is exported from `code_editor/mod.ts`.
  - `verification_block.tsx`, at the top of the left column above Short label, shows the state, and for needs human verification the confidence, the AI's note and Show changes while a before snapshot exists.
  - `changes_modal.tsx` holds a read-only CodeMirror `MergeView`, carried from `d0ca8fd3b:client/src/components/data/hfa/indicators/ai/proposal_diff.tsx`, with one Close action. It holds the text layout of an indicator, carried from `d0ca8fd3b:client/src/components/data/hfa/indicators/ai/tools.ts:288-344` without the status warnings. The left side lays out the before snapshot ("created" lays out as nothing), and the right side the indicator as the editor loaded it, before any edit in this editor.
- **The labels**, each in en, fr and pt as `t3`: Verification; Needs AI verification; Needs human verification; Check closely; Quick check; Verified; Ask the AI to verify; Verify AI edits; Mark as verified; Previous; Next; Show changes; Close; the banner's two sentences and the "n of N".
- **The texts users read.**
  - `how-to-data.md:168` names the column, the banner and its two buttons, and what each does.
  - `how-to-data.md:170` names Mark as verified, the sequence's Previous and Next, the verification block and Show changes, and says that a plain Save sends the indicator back to Needs AI verification.
  - The `hfa-indicators-intro` tour's table step (`client/src/onboarding/tours.ts:2336-2360`) names the Verification column.
  - The editor tour's header step (2432-2455) names Mark as verified.
- **The copilot.** The editor's instructions (`build_system_prompt.ts:278-289`) add that a plain Save sends the indicator to needs AI verification, and that Mark as verified saves it as verified.
- **SYSTEM_05.** The verification section gains the person's writes and the screen. "Client state & wizard" describes the column, the banner and the sequence. The code-editor paragraph of "The four indicator dictionaries" describes the heading bar and the verification block.

**Not in this step.** A bulk Mark as verified. A sequence that follows the table's filter and sort. Who verified an indicator, and when. Help buttons.

**Gates.**

- `deno task test:files server/tests/hfa_indicator_reviews_test.ts server/tests/permission_matrix_test.ts`.

## §5 Out of scope

- A server worker, queue, run table or boot-time reset for the reviews (ruling 8).
- A dedicated tool, or a subagent, for unused variables (ruling 16).
- Any panther change, including a table export of its visible rows (ruling 17).
- Bulk verification from the table, and a record of who verified an indicator and when.
- `/mcp`: it exposes no HFA tool and no verification state.
- Verifying anything but indicators: the taxonomy, the survey dictionary, HMIS indicators.
- Resetting the state when a time point is added, renamed or deleted, a category or sub-category is deleted, or a variant group or item is edited (§2.2).
- Moving `updated_at` when a time point's code is carried forward, which stays a SYSTEM_05 open item (step 1).

## §6 Log

- Step 2: built the cycle line as what a cycle does instead of keeping "Never make indicators name each other in a cycle", and the type and aggregation lines as what each measures instead of "Choosing … Use it for", because the standard holds the cycle rule (its "Writing indicator code") and the guidance states what the code means. How to work's item 2 limits "fix every unknown variable" to a round that has variables, because the new bullet on a round with no variables says those clear at its survey import.
- Step 3: built the update's checks (`checkHfaIndicatorUpdates` and the create's refusals) into a new `ai/write_checks.ts` instead of keeping them in `tools.ts`, because the review tool runs them and `tools.ts` imports the review tool, so keeping them there makes an import cycle.
- Step 3: built `get_hfa_indicators`' line with the verification state before the code instead of at the line's end, because the code stays last: its OR may be written `|`, the listing's separator.
- Step 3: built the create's and the update's results as today's plus one sentence saying each indicator saved needs human verification, because a write's result states what the write left.
- Step 3: built `review_hfa_indicators` to throw its result text instead of returning it when an error stopped the run before any answer was saved, because a write tool's throw is what tells the model nothing changed.
- Step 4: built the banner's second sentence as "48 indicators need human verification." instead of "48 need human verification.", because it stands alone when no indicator needs AI verification.
- Step 4: built Verify AI edits disabled while no time point exists instead of always enabled, because the code editor needs a time point and the manager falls back to the metadata form without one.
- Step 4: built the changes view's Close as `ModalContainer`'s `onClose`, whose label is panther's own t3 Close, instead of a label of the app's, because panther owns a modal's one dismiss button. The view also has a subtitle saying which side is which, and lays out the variant group and items by label instead of by id, because the merge view has no column headings and a person reads it.
- Step 4: also rewrote the `hfa-indicators-intro` tour's toolbar step, which said the AI shows what it would change before anything is saved, because since step 3 its creates and updates save at once.
- Step 4: also gave the manager's metadata-form fallback the comment SYSTEM_05's open item stated, and deleted that open item, because this step rewrote the function the comment sits in.
- Review fix: built `hfaIndicatorReviewsVersion` as MD5 over every row's id and `updated_at` instead of `MAX(updated_at)` and `COUNT(*)` (§2.1, step 1), because `updated_at` is its transaction's start, so a write that commits after a later-started one lands below the MAX and moved neither.
- Review fix: built each `saveHfaIndicatorsBatch` entry (step 3) and the `verifyHfaIndicator` body (step 4) with a `basis`, the indicator as its writer saw it (`hfaIndicatorBasis`), the write refused when the stored indicator differs, instead of writing whatever is stored, because a review saves for minutes while a person works in the editor: the AI wrote over changes made after its read, and Mark as verified verified AI edits saved after the editor loaded. The basis is the content and not `updated_at`, because a time point's carry-forward, its rename and a category's delete change an indicator without moving `updated_at`.
- Review fix: built Mark as verified disabled until the editor's code loads, because the verify names what the editor shows.
- Review fix: built Delete inside the sequence to open the next indicator, with the deleted one out of the sequence, instead of ending the sequence, because deleting an indicator the AI created is one way of working through its edits.
- Review fix: built the review's result to say an indicator it did not save keeps the state it has instead of "still need AI verification" (§2.3), because a named indicator can be in any state and a person's write during the run can move any indicator.
