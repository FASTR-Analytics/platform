# PLAN_HFA_COPILOT_REWRITE: the copilot cleans up any HFA indicator set itself

**Next step:** Do 5

The copilot is meant to own an instance's HFA indicator set: to take any set, good or bad, and rewrite it to the standard. Today it can only call `review_hfa_indicators`, which runs one model call per indicator and saves each answer blind. This plan gives the copilot the tools a whole-set rewrite needs, then removes the per-indicator review and rewrites the copilot's instructions around the new way of working. Repo: wb-fastr only. Read first: `CLAUDE.md`, `SYSTEMS.md`, `SYSTEM_05_facilities_indicators.md`, `SYSTEM_13_ai_assistant.md`, `PROTOCOL_APP_AI_TOOLS.md`, `client/public/info/hfa-indicators.md` (the standard). Line numbers are of commit c66229686.

## §0 How to work this plan

- **The instruction:** "Do the next step of PLAN_HFA_COPILOT_REWRITE.md."
- **Repo of every step:** wb-fastr, branch `main`, the shared checkout. Bindings, floor, tests and conditional gates are those of `PROTOCOL_APP_PLANS.md`.
- **A step reads, in order:** `CLAUDE.md`, `SYSTEMS.md`, `SYSTEM_05_facilities_indicators.md`, `SYSTEM_13_ai_assistant.md`, `PROTOCOL_APP_AI_TOOLS.md` (steps 1, 2, 3 and 5), §2 and §3 of this plan, the step's own section in §4, and §6.
- **Log:** §6.
- **Last step:** 5.
- **Vocabulary:**
  - **The set:** all of an instance's HFA indicators.
  - **The set order:** the order of the indicators' `sort_order`.
  - **The taxonomy:** categories, sub-categories, service categories, variant groups and variant items.
  - **A review without an edit:** a save through `saveHfaIndicatorsBatch` of an entry with a confidence and a note and no `edit`. It puts the indicator at needs human verification and does not move its `updated_at`.
- **Rule peculiar to this plan:** every user-facing label a step adds or changes is written in English, French and Portuguese with `t3()`, and the step updates `client/public/info/how-to-data.md` to match in the same commit.

## §1 The problem

An instance's copilot was asked to verify its 481 HFA indicators. Its report:

- **The result was a count.** "Reviewed and saved 50 of 50 indicators, 37 of them edited." It did not say which indicators were edited or what changed. `describeRun`, `client/src/components/data/hfa/indicators/ai/review_tool.tsx:230-269`.
- **The review saves blind.** Each answer is saved as it arrives, edit included: `review_tool.tsx:309-340`. The copilot sees none of it.
- **The review cleared code on its own judgement.** The instance has one round (R1, 231 variables), and whole families the set uses are missing from it (`serv_08a_*`, `inf_03a_*`, `hr_sh_02_*`). The reviewer is told "Never name a variable the round lacks." (`lib/hfa_indicator_review_call.ts:135`). The standard says "When a question is missing from a round, the indicator has no code for that round." So the reviewer cleared R1's code and left the indicators with no code. Whether the R1 import is incomplete is a fact about the whole set, which no per-indicator call can judge.
- **A stop leaves the copilot blind.** "Stopped. The answers saved before the stop stay saved.", with no list: `review_tool.tsx:389-393`.
- **A typo went unflagged.** `ind363` has `aup_05aa_m == 1` where its family uses `sup_05aa_m`. The issue says only "Variable 'aup_05aa_m' not found in this time point": `lib/hfa_indicator_code.ts:534-540`.

The cause is the design, not the details. A decision needs the evidence, and a per-indicator call keeps the evidence out of the copilot's context. The copilot must either trust it, which makes the reviewer the decision-maker, or re-read everything, which makes the reviewer pointless.

The copilot also lacks tools a rewrite needs:

- **It cannot record "right as is".** `update_hfa_indicators` does not save an entry that changes nothing ("An indicator the batch leaves as it was is not saved.", `lib/ai_tools/contracts_hfa.ts:224`), although the save route takes a review without an edit (`review_tool.tsx:320-328`).
- **Nothing can reorder indicators.** `sort_order` sets the order the run reads indicators in (`server/runs/capture_inputs/hfa.ts:76`), but the only reorder routes are for the taxonomy (`lib/api-routes/instance/hfa_indicators.ts:193-326`). The copilot's creates already go at the end: `batchUploadHfaIndicators` writes after the highest stored sort order and ignores the `sortOrder: 0` the tool sends (`client/src/components/data/hfa/indicators/ai/tools.ts:323`). The manager's **Add** sends the number of indicators as its sort order (`manager.tsx:457`), which a delete makes collide. The manager's table sorts by long label (`client/src/components/data/hfa/indicators/manager.tsx:104-106`).
- **The guidance forbids the copilot to touch the taxonomy.** "You cannot create, rename or reorder categories, sub-categories, service categories, variant groups or items" (`lib/hfa_indicator_guidance.ts:54-55`), although routes exist to create, update, delete and reorder each (`lib/api-routes/instance/hfa_indicators.ts:169-331`).

## §2 The model

The copilot does the work itself, and chooses how. The instructions give it a goal, a way to tell when it is done, and the tools. They give it no procedure.

**The goal:** the set meets the standard (`client/public/info/hfa-indicators.md`).

**Done when:**

- no indicator needs AI verification;
- every unused variable has an indicator, or the copilot has told the user why it has none;
- the set is in order.

**What it starts from:** the whole set and the survey. It reads `get_hfa_indicators` with `withCode`, every page, and `get_hfa_variables` for each round, with `unusedOnly` for the gaps. From there it chooses which indicators and variables to look at together, and in what order. It reads them in full with `get_hfa_indicator_details` and `get_hfa_variable_details`.

**What it can do:**

- Fix an indicator with `update_hfa_indicators`, or record through the same tool that it is right as it is, as a review without an edit.
- Create indicators for unused variables with `create_hfa_indicators`.
- Delete indicators that no round can support with `delete_hfa_indicators`, which asks the user first.
- Fix the taxonomy: `update_hfa_taxonomy` creates, renames and reorders, and `delete_hfa_taxonomy` deletes after asking the user.
- Put the set in order with `reorder_hfa_indicators`, which takes every indicator id in the new order.

Every create and update carries a confidence and a note, and puts the indicator at needs human verification.

**When it asks:** only about what the survey cannot answer, and before it acts on that. For example, when whole blocks of variables the set uses are missing from a round, it asks whether that round's import is complete before it touches code that names them.

**How it reports:** a line or two on what changed after each piece of work it chose.

Progress lives in the data, not in the conversation. What is left is `get_hfa_indicators` with `verification: "needs_ai_verification"`, so a new chat picks up where the last one stopped. A person verifies each indicator the copilot wrote, as today.

`review_hfa_indicators`, its per-indicator model calls and everything that serves only them are gone. Each unknown-variable issue names the nearest variable in its round, so a typo shows itself.

## §3 Rulings

1. **No subagent.** The copilot does every judgement and every write itself. No per-indicator reviewer, no work units, no stored rulings, no hold-and-apply step.
2. **`update_hfa_indicators` records "right as is".** An entry that changes no field saves a review without an edit, with its confidence and note. One call can mix edits and reviews without an edit. The result lists each indicator as edited or recorded right as is.
3. **`reorder_hfa_indicators` takes every indicator id, in the new order.** It is refused unless it names each indicator exactly once. It writes `sort_order` 0 to n-1 in one transaction.
4. **A reorder is not a change to an indicator.** It does not move any indicator's `updated_at`, so no verification state changes. It moves the HFA indicators version that the run and the caches read, exactly as any other indicator write does, because the run reads indicators in the set order.
5. **New indicators go at the end of the set**, whether made by `create_hfa_indicators` or the manager's **Add**.
6. **The set order is what people see.** The manager's table sorts by the set order by default. **Verify AI edits** opens the first indicator that needs human verification in the set order. `get_hfa_indicators` lists in the set order.
7. **The copilot gets taxonomy writes, as two tools over the existing routes:**
   - `update_hfa_taxonomy`: a batch of creates, updates and reorders for categories, sub-categories, service categories, variant groups and variant items. It saves at once.
   - `delete_hfa_taxonomy`: a batch of deletes, with `approval.propose` and `presentation: "modal"`, as `delete_hfa_indicators` has.

   Both are checked against fresh state before anything is saved. A failure partway through says what was saved. A taxonomy write that changes an indicator's stored fields takes that indicator to needs AI verification, as any write other than the AI's indicator writes does. The delete's proposal and its result name every indicator it changes. The guidance's "Scope" ban is lifted.
8. **The unknown-variable issue names the nearest variable.** When the round has variables, the issue names the variable id in that round with the smallest edit distance to the unknown id, if that distance is 2 or less; a tie goes to the first id in alphabetical order. In English it reads "Variable 'aup_05aa_m' not found in this time point. Did you mean 'sup_05aa_m'?", with French and Portuguese to match. A round with no variables names none.
9. **`review_hfa_indicators` is removed.** That covers its contract, its client tool, its model-call module, its test, `AI_HFA_REVIEW_MAX`, and every doc line that describes it. A function in `lib/hfa_indicator_review_call.ts` that another module still uses moves to a module of its own; the rest is deleted. `COPILOT_CHAT_WIDE_CLIENT_TOOLS` stays as a mechanism, empty.
10. **The copilot chooses its own work.** The instructions give the goal and the done conditions of §2, never a procedure or a unit of work. The copilot keeps going without waiting for the user between pieces of work. It stops only to ask what the survey cannot answer, and before deletes, whose modal asks for it. The manager's instructions and the guidance's "How to work" say so.
11. **"Ask the AI to verify" keeps its label and its condition.** Its prompt asks the copilot to clean up the set to the standard, as §2 describes. The "How verification works" modal and the how-to guide describe the new way of working.
12. **No set-level snapshots.** Undo of an AI edit stays as today: `before_edit` and the changes modal.
13. **Nothing ships before the plan's review passes.**

## §4 Steps

### Step 1: `update_hfa_indicators` records "right as is"

**Surface:**

- `client/src/components/data/hfa/indicators/ai/tools.ts` (the `update_hfa_indicators` handler, lines 419-470)
- `client/src/components/data/hfa/indicators/ai/write_checks.ts` (`checkHfaIndicatorUpdates` and its `changed` result)
- The review's fix: `lib/ai_tools/hfa_write_checks.ts` (new: the checks of `write_checks.ts`, with the update's save entries and result), `lib/ai_tools/mod.ts`, `server/tests/hfa_write_checks_test.ts` (new), `client/src/components/data/hfa/indicators/ai/read_input.ts` (`loadWriteState`, from `write_checks.ts`, which is deleted) and `ai/taxonomy_tools.ts` (its import of `idList`)
- `lib/ai_tools/contracts_hfa.ts` (the `update_hfa_indicators` description, lines 222-229)
- `SYSTEM_13_ai_assistant.md` ("The HFA tools", lines 201 and 203)
- `SYSTEM_05_facilities_indicators.md` (the `saveHfaIndicatorsBatch` paragraph, line 230, only if its text changes)
- `TESTING_SCRIPT_FOR_AI_COPILOT.md` (J5's no-change case, line 688)

**Deliverable:**

- An entry that names no field to change, or whose fields all equal what is stored, saves as a review without an edit: the indicator moves to needs human verification with the entry's confidence and note, and its `updated_at` does not move.
- Entries that change something save as today. One call that mixes both makes one `saveHfaIndicatorsBatch` call.
- The result names each indicator as edited or recorded right as is.
- The tool's description says all of this. The "No change ... Nothing was saved." path is gone.

**Not in this step:** the instructions and guidance that tell the copilot to use it (step 5).

**Gates:** the floor.

**Ends with:** one commit.

### Step 2: The set order

**Surface:**

- `server/db/instance/hfa_indicators.ts` (a new `reorderHfaIndicators`; the create's `sort_order`; the indicator writes stop writing `sort_order`)
- `lib/api-routes/instance/hfa_indicators.ts` (a new `reorderHfaIndicators` route, `can_configure_data`; `hfaIndicatorEditSchema` drops `sortOrder`)
- `server/routes/instance/hfa_indicators.ts` (its handler, with the same cache and notification calls as the other indicator writes)
- `server/db/instance/instance.ts` (`getHfaIndicatorsVersion` hashes each row's sort order, since a reorder moves no `updated_at`)
- `lib/types/hfa_types.ts` (`HfaIndicatorFields`, the indicator as a write gives it, without its place in the set)
- `lib/hfa_indicator_code.ts` (`hfaIndicatorBasis` leaves out the sort order, so a reorder refuses no verify or AI write made against what was seen)
- `lib/ai_tools/contracts_hfa.ts` (the `reorder_hfa_indicators` contract)
- `lib/ai_tools/copilot_catalogue.ts` (`COPILOT_TOOL_VIEWS`: `HFA_MANAGER_VIEWS`; `COPILOT_TOOL_REQUIREMENTS`: `can_configure_data`; the lists of client tools that save at once)
- `client/src/components/data/hfa/indicators/ai/tools.ts` (the `reorder_hfa_indicators` tool; `create_hfa_indicators` already appends: the batch route writes after the highest stored sort order)
- `client/src/components/data/hfa/indicators/manager.tsx` (the table's default sort, lines 104-106; **Add**'s `sortOrder`, line 457; the order **Verify AI edits** follows)
- `client/src/components/data/hfa/indicators/edit_indicator.tsx` (its `sortOrder` prop, which the create and update routes no longer take)
- `client/src/components/data/hfa/indicators/code_editor/code_editor.tsx` (the save's indicator, without `sortOrder`)
- `lib/hfa_indicator_review_call.ts` and `server/tests/hfa_indicator_review_call_test.ts` (`hfaIndicatorsInLongLabelOrder` is no longer the manager's order)
- `lib/ai_tools/format_hfa_indicators_for_ai.ts` (no change: it lists in the order it is given, which is `getHfaIndicators`' set order)
- `server/tests/copilot_catalogue_test.ts`
- `server/tests/permission_matrix_test.ts`
- a new `server/tests/hfa_indicator_order_test.ts`
- `client/public/info/how-to-data.md` (line 168: "in the table's default order by long label"; line 170: "in order by long label")
- `TESTING_SCRIPT_FOR_AI_COPILOT.md` (a J7 reorder case)
- `SYSTEM_05_facilities_indicators.md` (manifest and prose)
- `SYSTEM_13_ai_assistant.md` ("The HFA tools")

**Deliverable:**

- `POST /hfa-indicators/reorder` takes `{ indicatorIds: string[] }`. It refuses a list that does not name every indicator exactly once, and writes `sort_order` 0 to n-1 in one transaction (rulings 3 and 4).
- `reorder_hfa_indicators` takes the full list and saves at once. Its result states how many indicators it ordered.
- New indicators go at the end (ruling 5).
- The manager's table, **Verify AI edits** and `get_hfa_indicators` follow the set order (ruling 6).
- `hfa_indicator_order_test.ts` pins:
  - the refusals (an id missing, an id twice, an unknown id);
  - the written order;
  - that `updated_at` and verification rows are unchanged;
  - that the HFA indicators version moves.

**Not in this step:** a drag-to-reorder control for people.

**Gates:** the floor; `deno task test:files server/tests/hfa_indicator_order_test.ts server/tests/copilot_catalogue_test.ts server/tests/permission_matrix_test.ts`.

**Ends with:** one commit.

### Step 3: Taxonomy writes for the copilot

**Surface:**

- `lib/ai_tools/contracts_hfa.ts` (the `update_hfa_taxonomy` and `delete_hfa_taxonomy` contracts)
- `lib/ai_tools/copilot_catalogue.ts` (views `HFA_MANAGER_VIEWS`, requirement `can_configure_data`)
- a new `client/src/components/data/hfa/indicators/ai/taxonomy_tools.ts`
- a new `lib/ai_tools/hfa_taxonomy_writes.ts` (the taxonomy tools' checks and delete effects, so a server test pins them)
- `client/src/components/data/hfa/indicators/ai/tools.ts` (registers them)
- `client/src/components/data/hfa/indicators/ai/read_input.ts` (a fresh taxonomy read, if none fits): unchanged, `loadTaxonomy` fits
- `lib/hfa_indicator_guidance.ts` ("Scope", lines 54-55)
- `server/tests/copilot_catalogue_test.ts`
- `SYSTEM_13_ai_assistant.md` ("The HFA tools", and the manifest if `ai/` is not already globbed): S5's manifest globs `ai/`
- `SYSTEM_05_facilities_indicators.md` (what each taxonomy delete does to indicators, the writes that send an indicator to needs AI verification, the basis, and the manifest for the new test)
- `lib/ai_tools/mod.ts` (exports the taxonomy inputs' types)
- `lib/api-routes/instance/hfa_indicators.ts` (exports the taxonomy schemas the contracts derive from)
- `lib/types/hfa_types.ts` (`HFA_TAXONOMY_KINDS`)
- `lib/hfa_indicator_code.ts` (`hfaIdFromLabel`, `nextHfaTaxonomyId`, and `hfaIndicatorBasis`'s comment naming what changes an indicator without moving `updated_at`)
- `client/src/components/data/hfa/indicators/edit_category.tsx`, `edit_sub_category.tsx`, `edit_service_category.tsx`, `edit_variant_group.tsx`, `edit_variant_item.tsx` (take `hfaIdFromLabel` from lib) and `slugify.ts` (deleted: its rule moved to lib, so the forms and the copilot's creates share it)
- `server/db/instance/hfa_indicators.ts` (`deleteHfaIndicatorCategory`, `deleteHfaIndicatorSubCategory`, `deleteHfaIndicatorVariantItem`)
- a new `server/tests/hfa_taxonomy_test.ts`
- `client/src/components/data/hfa/indicators/verification_info_modal.tsx` (the writes that send an indicator back to needs AI verification)
- `client/public/info/how-to-data.md`
- `TESTING_SCRIPT_FOR_AI_COPILOT.md` (a J8 taxonomy case; Delete becomes J9)

**Deliverable:**

- The two tools of ruling 7, over the existing routes at `lib/api-routes/instance/hfa_indicators.ts:169-331`.
- Each operation names its kind (`category`, `sub_category`, `service_category`, `variant_group`, `variant_item`) and its fields as the route takes them. A create returns the new id. A reorder names every id of its list exactly once.
- The whole batch is checked against fresh state first: ids exist, parents exist, labels are not empty, reorders are complete. Nothing is saved if a check fails. A route failure partway through says what was saved and what was not.
- The delete's modal and result name every indicator each delete changes, read from the routes' behaviour as SYSTEM_05 states it.
- The guidance's "Scope" says the copilot may create, rename, reorder and delete the taxonomy.

**Not in this step:** the instructions on when to use them (step 5).

**Gates:** the floor; `deno task test:files server/tests/copilot_catalogue_test.ts`.

**Ends with:** one commit.

### Step 4: The nearest variable in the unknown-variable issue

**Surface:**

- `lib/hfa_indicator_code.ts` (`unknownIdText`, lines 534-540, and its caller, line 529)
- `server/tests/hfa_indicator_code_test.ts`
- `server/tests/hfa_indicator_status_test.ts` (its capitals case pinned the issue text)
- `SYSTEM_05_facilities_indicators.md` (line 182: "with no suggestion")

**Deliverable:**

- Ruling 8, as a pure function in `lib/`, used wherever the issue is built.
- Tests pin:
  - `aup_05aa_m` against a round holding `sup_05aa_m` names `sup_05aa_m`;
  - a distance of 3 names none;
  - a tie names the first id in alphabetical order;
  - a round with no variables names none.

**Not in this step:** any other issue text.

**Gates:** the floor; `deno task test:files server/tests/hfa_indicator_code_test.ts`.

**Ends with:** one commit.

### Step 5: The rewrite workflow, and the per-indicator review removed

**Surface:**

- deleted: `client/src/components/data/hfa/indicators/ai/review_tool.tsx`
- `client/src/components/data/hfa/indicators/ai/tools.ts` (the review's import and registration, and the header comment)
- `client/src/components/data/hfa/indicators/ai/write_checks.ts` (the header comment; `namesAnHfaField`, which only the review called, deleted; `WriteState` and `HfaUpdateMerge`, which only the review imported, no longer exported)
- deleted: `lib/hfa_indicator_review_call.ts`; no other module used any of its functions, so none moves
- `lib/mod.ts` (its export)
- `lib/ai_tools/contracts_hfa.ts` (`AI_HFA_REVIEW_MAX`; the review contract; the `HfaIndicatorUpdateInput` comment)
- `lib/ai_tools/mod.ts` (`AI_HFA_REVIEW_MAX`)
- `lib/ai_tools/copilot_catalogue.ts` (`COPILOT_CHAT_WIDE_TOOLS`, `COPILOT_CHAT_WIDE_CLIENT_TOOLS`, `COPILOT_TOOL_REQUIREMENTS`, `COPILOT_APPROVAL_EXEMPT` and their comments)
- `lib/api-routes/instance/hfa_indicators.ts` (the comment on `saveHfaIndicatorsBatch`)
- `server/db/instance/hfa_indicators.ts` (the comment on `saveHfaIndicatorsBatch`)
- `lib/ai_tools/tools_reference_docs.ts` (`readAppDoc`, exported only for the review's read of the standard, no longer exported)
- `lib/ai_tools/format_hfa_indicators_for_ai.ts` (`createHfaIndicatorDetailsFormatter`, which served only the review, folded into `formatHfaIndicatorDetailsForAI`; the two listings' `offset` required, since writing the whole list served only the review)
- `server/tests/format_hfa_indicators_for_ai_test.ts` (the listings' cases pass offset 0)
- deleted: `server/tests/hfa_indicator_review_call_test.ts`
- `server/tests/copilot_catalogue_test.ts` (the chat-wide group, the approval exemptions and the requirements)
- `server/tests/copilot_prompt_test.ts`: unchanged, it does not pin the manager's instructions
- `lint_copilot_tools.ts`: unchanged, it does not name the review
- `client/src/components/instance/copilot/build_system_prompt.ts` (`getHfaIndicatorsInstructions`)
- `lib/hfa_indicator_guidance.ts` (the header comment and "How to work")
- `client/src/components/data/hfa/indicators/manager.tsx` (`askAiToVerify`)
- `client/src/components/data/hfa/indicators/verification_info_modal.tsx` (the import and the first step)
- `client/public/info/how-to-data.md` (the **HFA indicators** paragraph)
- `SYSTEM_05_facilities_indicators.md` (the manifest; "HFA indicator verification"; the manager's verification paragraph; the open item about a review saved after a survey import)
- `SYSTEM_13_ai_assistant.md` (the approval policy, the contracts paragraph and its tool count, `callAIStructured`'s callers, "The HFA tools", the HFA tool hardening item)
- `PROTOCOL_APP_AI_TOOLS.md`: unchanged, it does not name the review
- `TESTING_SCRIPT_FOR_AI_COPILOT.md` (J1's ground truth: the manager's instructions now name the HFA tools)

**Deliverable:**

- Ruling 9.
- The manager's instructions and the guidance's "How to work" describe the rewrite of §2 and ruling 10. They state the goal and the done conditions, what to read first, when to ask, what each write is for (recording right as is, creating for unused variables, deleting what no round can support, the taxonomy, the set order), and resuming from `needs_ai_verification`. They prescribe no order and no unit of work.
- The button's prompt, the modal and the how-to guide follow ruling 11, in all three languages.
- SYSTEM_05's open item about a review saved after a survey import (line 332) is rewritten for the update tool, or removed if the code shows it no longer applies.

**Not in this step:** panther's context editing (§5).

**Gates:** the floor; `deno task test:files server/tests/copilot_catalogue_test.ts`, plus `server/tests/copilot_prompt_test.ts` if edited.

**Ends with:** one commit.

## §5 Out of scope

- **Clearing old tool results from the chat:** panther's `PLAN_AI_CHAT_CONTEXT_EDITING`. Until it lands, a whole-set rewrite depends on the 1M-token window and on resuming in a new chat.
- **Set-level snapshots or a version history of indicators.**
- **The copilot report's other requests:** a dry run, run ids, resumable chunks, `changedSince` and `changedByRun` filters, a separate tool to clear code, and coverage and grouping read tools. The copilot reads the set itself, and `status: "error"` plus the nearest-variable issue cover the typo case.
- **A drag-to-reorder control for people.**
- **Changes to the standard (`client/public/info/hfa-indicators.md`).**

## §6 Log

- Step 4 was built in parallel with steps 1 and 2, on Tim's word, and committed as 1a5c3ab85 without moving the **Next step** line. Step 3's build commit moves the line to `Do 5`.
- Step 3: `update_hfa_taxonomy`'s update is a rename, an id and a label, where the routes also take a new id, parent and sort order, because a new id fails for a category or sub-category any indicator has, moves every tagged indicator to needs AI verification for a service category, and a new parent deletes an item's variant code or leaves indicators with a sub-category outside their category, none of which a write that saves without asking may do. So no taxonomy write but a delete changes an indicator.
- Step 3: the category, sub-category and variant-item deletes (`server/db/instance/hfa_indicators.ts`) were changed, where the Deliverable says "over the existing routes", so that each moves the `updated_at` of every indicator it changes, in the delete's transaction, as ruling 7 requires (Tim, 2026-12-17). Their foreign keys had changed indicators without moving it. The manager's deletes share the routes.
- Step 3: `deleteHfaIndicatorCategory` was changed, where the Deliverable says "over the existing routes", because it failed whenever an indicator had a sub-category of the category (`hfa_indicators_sub_category_requires_category`, the category's foreign key clearing the category before the sub-category's cleared the sub-category). It now clears its indicators' category and sub-category itself before the delete, in one transaction, pinned by `server/tests/hfa_taxonomy_test.ts`.
- Step 5: the goal, the done conditions, what to read first, what each write is for and resuming are in the manager's instructions alone, and the guidance's "How to work" holds what applies to any indicator (when to ask, the nearest variable, how to report), where the Deliverable names both for all of it, because the guidance also rides the code editor, where the copilot changes only what the user asks.
- Step 5: The 'in order' rule went into the standard, on Tim's word, though §5 puts changes to the standard out of scope, because every convention for a good set is the standard's alone.
