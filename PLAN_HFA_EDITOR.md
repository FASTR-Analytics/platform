# PLAN_HFA_EDITOR: an HFA indicator code editor with every round in view and a full-height variables pane, and the old AI verification gone

**Next step:** Write out.

Stubbed on 2026-12-16 from a conversation with Tim about reworking the HFA indicators management UI. PLAN_HFA_AI_REVIEW follows it and adds the copilot review that replaces the AI verification this plan removes. Line numbers are of `c55b986db`.

## The issue

Tim, 2026-12-16: "the HFA indicator editor page needs an overhaul. The 'available variables' is taking too much space. thinking it should be full-height (although not top heading bar) and/or dismissiable. All of the verification warnings are complete overkill and make the editor unusable with all the warnings. this was a real regression when we added these. And the UI is generally not clean and doesn't follow other panther patterns (e.g. Time points side menu is not standard, it should use panther tabs or selection list, etc.)"

Then: "can you consider whether it would make sense to have all time points always visible? i.e. the code editors just stacked on top of each other?", and "DO NOT GROUP time points. that willl just be more confusing ... you should always favour less complexity".

## Known

- `client/src/components/data/hfa/indicators/indicator_code_editor.tsx` (1609 lines). `HfaIndicatorCodeEditor` (175) is a `FrameTop` whose `HeadingBar` holds Save and close, Save and Cancel, Verify (303-313), Draft a fix (314-341) and Delete (349-357).
- `EditorInner` (395) lays out a top band (840-1211): verification status lines (843-908), the Draft a fix banners (909-991), the Category, Sub-category, Service categories and Variant group selects with the Type and Aggregation radio groups (992-1179), findings under them (1180-1181), and the Short label and Long label inputs (1182-1209).
- The time points menu is hand-built: a `w-48` column of `<button>`s with "no code" and a per-round finding count, then `findingsAt("rounds")` (1214-1272).
- The selected round's pane (1274-1557) puts the code fields in the left half: indicator code (a 120px `TextArea`), the operator reference line (1317-1341), `CodeFieldMessages` (status-core issues plus each referenced id with its label and options), findings, filter code, variant item code, and Apply to other rounds with the "All rounds identical / Rounds differ" line (1424-1456). The right half is Available variables (1458-1553): a search, the selected round's variables with their options, and Other indicators.
- `insertSymbol` (648-658) appends the clicked id to the end of the selected round's main code, whatever field has focus and wherever the cursor is.
- The copilot's `hfa_indicator_editor` view state names the selected round (`client/src/components/instance/copilot/ai_views.ts`, the view's `state`, `context.getSelectedTimePoint()`), and `get_hfa_indicator_editor` names the round the user is looking at (SYSTEM_13 "The HFA tools").
- Tour anchors: `data-tour="hfa-editor-header"` (267), `"hfa-editor-code"` (1288), `"hfa-editor-variables"` (1460). The onboarding catalogue has HFA indicator tours (`client/src/onboarding/catalogue.ts`, around 840 and 860).
- Panther's `FrameThreeColumnResizable` (`panther/_303_components/layout/frames.tsx:499`) takes an optional `leftChild` and `rightChild`, and `rightTabs` with `onRightClose` for a side pane that closes and reopens from a tab on the centre's edge (52-82). No client file uses it today. `ListItem` has `dot` and `badge` (`panther/_303_components/list_selection/list_item_types.ts`).
- The editor's controls are described in `client/public/info/how-to-data.md`.
- The AI verification as it stands is SYSTEM_05 "HFA indicator verification": the rules list (`lib/hfa_verification_rules.ts`), `lib/hfa_verification.ts`, `lib/types/hfa_verification.ts`, the tables `hfa_indicator_verifications` and `hfa_verification_findings` (migration 228) and `hfa_verification_runs` and `hfa_verification_queue` (229), the routes (`lib/api-routes/instance/hfa_verification.ts`, `server/routes/instance/hfa_verification.ts`), the DB layer (`server/db/instance/hfa_verification.ts`), the worker (`server/worker_routines/hfa_verification/`), the client folder `client/src/components/data/hfa/indicators/verification/` (`draft_fix.ts`, `field_findings.tsx`, `hashes.ts`, `rules_modal.tsx`, `run_state.ts`), the `instance_config` key `hfa_verification_rules_off`, and the tests `hfa_verification_test.ts` and `hfa_verification_run_test.ts`.
- The manager's verification controls: the Findings column (`client/src/components/data/hfa/indicators/manager.tsx:1169`), the toolbar's Verify label and run line (around 450-500), the bulk Verify (1292-1299), and the run error and not-checked lines (1359-1370). `how-to-data.md:168` names Verify, Stop and Verification rules.
- `hfaVerificationVersion` and `hfaVerificationRun` ride `InstanceIndicatorsSummary`, and `markStaleHfaVerificationRuns` runs at boot (`db_startup.ts`) (SYSTEM_05).

## Settled

All 2026-12-16, by Tim:

- The variables pane runs full height below the heading bar and can be dismissed.
- The verification warnings leave the editor.
- This plan removes the whole old AI verification, not only its editor UI: the routes, the tables, the worker, the rules list and the manager's controls. Between this plan and PLAN_HFA_AI_REVIEW the app has no AI verification, and PLAN_HFA_AI_REVIEW only adds the new review.
- Every round is always in view: one block per round, stacked. No grouping of rounds, and no other layout for many rounds.
- The editor follows panther's patterns.
- Less complexity wins.

## Possible approaches

- `FrameThreeColumnResizable`: the indicator's properties and the stacked rounds in the centre, the variables pane on the right with `rightTabs` and `onRightClose`.
- Each round block: the round label as its heading, the code and filter fields, the variant item fields, the status-core issues under each field, and Copy to other rounds. The "All rounds identical / Rounds differ" line goes.
- The variables pane shows the variables of the round whose field was last focused. A click inserts at the cursor of that field.
- The referenced-ids part of `CodeFieldMessages` becomes an "In this code" section at the top of the variables pane.
- The operator reference moves behind a help button.

## Not checked

- That panther's `TextArea` exposes focus and the cursor position, which inserting at the cursor needs.
- How tall a stacked editor gets for an indicator with a variant group and several rounds.
- What in `get_hfa_indicator_editor` and `update_hfa_indicator_editor` depends on a selected round beyond naming it.

## Open questions

- Do the properties (labels, category, type, aggregation, variant group) sit in a left column or in a band above the rounds?
- Does Copy to other rounds stay?
