# PLAN_HFA_COPILOT_REWRITE: the copilot cleans up any HFA indicator set itself, one family at a time

**Next step:** Write out.

Found on 2026-12-17, after the HFA AI review (161f612f2 and before) was deployed and an instance's copilot was asked to verify its 481 HFA indicators; its report came back to Tim. Line numbers are of commit 161f612f2. Needs panther's PLAN_AI_CHAT_CONTEXT_EDITING for a whole-set rewrite to fit one chat.

## The issue

Tim, 2026-12-17: "the copilot is meant to be in charge of indicator verification, but right now, all it can do is blindly call individual indicator 'verifiers'". "The idea is that it can take any arbitrary good or bad set of indicators, and completely rewrite it, per the guidelines", "including deleting impossible-to-create indicators, and making more indicators to make the most of the available variables". "The main copilot should be more active in thinking about what indicators exist, where the gaps are." "It should be able to update, edit, delete indicators, and reorder/sort indicators."

The copilot's report, from an instance with one round (R1, 231 variables):

- The review returned only "Reviewed and saved 50 of 50 indicators, 37 of them edited. Each now needs human verification: 43 to check closely, 7 for a quick check." It did not say which were edited or what changed.
- The review cleared a round's code when the code named a variable R1 lacks, leaving indicators with code in 0 of 1 rounds. Whole families are absent from R1 (`serv_08a_*`, `inf_03a_*`, `hr_sh_02_*`): the set was written for a longer questionnaire, or the import is partial, and the review chose for the copilot.
- A cancelled run left the copilot not knowing what was saved; it re-listed to find 10 saved.
- `ind363` has code `aup_05aa_m==1` where the family uses `sup_05aa_m`; the copilot found it only by listing with `withCode`.

## Known

- `review_hfa_indicators` makes one model call per indicator in the browser and saves each answer as it arrives, edited or not, at needs human verification: `client/src/components/data/hfa/indicators/ai/review_tool.tsx:309-340`. Its result is the count line of `describeRun`, `review_tool.tsx:230-269`.
- A stop throws "Stopped. The answers saved before the stop stay saved.", with no list: `review_tool.tsx:389-393`.
- A call without ids takes the first 100 needing AI verification (`AI_HFA_REVIEW_MAX = AI_INLINE_LIST_MAX`): `lib/ai_tools/contracts_hfa.ts:18`, `review_tool.tsx:113-147`. This is 161f612f2, after the 2.22.0 deploy commit 0376c4279.
- The reviewer is told "Leave the code of a round with no survey variables as it is." and "Never name a variable the round lacks.": `lib/hfa_indicator_review_call.ts:134-135`. The standard says "When a question is missing from a round, the indicator has no code for that round.": `client/public/info/hfa-indicators.md`, "Survey rounds". The clearing follows from these.
- Each reviewer call gets the whole set with code and every survey variable as system text (`setBlock`), and the indicator's details as the message: `lib/hfa_indicator_review_call.ts:151-196`.
- `hfa_indicator_reviews.before_edit` keeps the indicator as it was before the AI's first edit since it was last at needs AI verification or verified, or `created`: `lib/types/_hfa_indicator_review_before.ts`, written in `beforeSnapshots`, `server/db/instance/hfa_indicators.ts:1697-1740`. A verified row holds none (`server/db/migrations/instance/234_hfa_indicator_reviews.sql`), and the row cascades on delete. People see it in the changes modal ("Left: before the AI's edits."), `client/src/components/data/hfa/indicators/code_editor/changes_modal.tsx:50-92`. No copilot tool prints it: the AI formatter prints only the AI's note, `lib/ai_tools/format_hfa_indicators_for_ai.ts:462`.
- `update_hfa_indicators` does not save an entry that changes nothing ("An indicator the batch leaves as it was is not saved."), `lib/ai_tools/contracts_hfa.ts:224`. The save route takes a review with no edit: the review sends `edit: checked.merge?.edit`, `review_tool.tsx:320-328`.
- An update's checks refuse errors only in the fields the entry writes (`writtenFields`), so leaving erroring code alone is allowed: `client/src/components/data/hfa/indicators/ai/write_checks.ts:270-300`.
- Indicators have `sort_order`, set to the count at create (`client/src/components/data/hfa/indicators/manager.tsx:457`) and kept on edit. The run reads indicators `ORDER BY sort_order, indicator_id`: `server/runs/capture_inputs/hfa.ts:76`. The only reorder routes are for categories and sub-categories: `lib/api-routes/instance/hfa_indicators.ts:193,227`. The manager's table sorts by long label: `manager.tsx:104-106`.
- The unknown-variable issue reads "Variable '<id>' not found in this time point", with no near match: `lib/hfa_indicator_code.ts:534-540`.
- The guidance forbids the copilot to create, rename or reorder categories, sub-categories, service categories, variant groups or items: `lib/hfa_indicator_guidance.ts`, "Scope".
- `get_hfa_indicators` lists 100 a call, with `withCode`, `status`, `verification` and `namesVariable` filters; `get_hfa_variables` has `timePoint` and `unusedOnly`; `get_hfa_indicator_details` and `get_hfa_variable_details` take 20 a call: `lib/ai_tools/contracts_hfa.ts:106-189`.

## Settled

All 2026-12-17, in the conversation:

- No subagent. The copilot does the work itself: a decision needs the evidence, and a subagent keeps the evidence out of the copilot's context. Per-indicator reviewers, units, rulings, hold and apply were all rejected.
- The copilot reads the whole set with code and the survey variables first, then works one family at a time: reads the family's indicators and variables in full, then creates, updates and deletes what the standard calls for, each with a confidence and a note, which puts it at needs human verification. It asks the user in the chat only what the survey cannot answer, such as whether a round's import is complete. It orders the set at the end.
- Context: old tool results are cleared by the API's context editing (panther's PLAN_AI_CHAT_CONTEXT_EDITING). Progress lives in the data: what is left is `verification: "needs_ai_verification"`, so a new chat picks up where the last stopped.
- Changes:
  - Delete `review_hfa_indicators`, its per-indicator calls, and the "Ask the AI to verify" button's prompt that uses it.
  - `update_hfa_indicators` accepts an entry with only a confidence and a note, so the copilot can record "right as is".
  - Add `reorder_hfa_indicators`.
  - The unknown-variable issue names the nearest variable in the round.
  - The guidance's "How to work" describes the family-by-family rewrite.
- Set-level snapshots: not now. Tim: "i don't know about snapshots. that would seem to me to introduce a lot of code work, and we are still prototyping in some respects".

## Not checked

- Which of `lib/hfa_indicator_review_call.ts`, `hfaReviewOutputSchema`, `buildHfaReviewTool`, the review's progress UI, `COPILOT_CHAT_WIDE_CLIENT_TOOLS` and `server/tests/hfa_indicator_review_call_test.ts` go with the review tool, and what in SYSTEM_05, SYSTEM_13, PROTOCOL_APP_AI_TOOLS.md, `how-to-data.md` and the verification info modal names it.
- Whether a read that groups indicators by family, or one that lists indicators naming variables a round lacks, is needed beyond `get_hfa_indicators` with `withCode` and `status: "error"`.
- How the "Ask the AI to verify" button and the manager's instructions should word the rewrite.
- How reordering should be shown to people, given the manager's table sorts by long label.

## Open questions

- Taxonomy writes: a rewrite of any set may need the copilot to create, rename, reorder and delete categories, sub-categories, service categories and variant groups, which the guidance forbids today.
- What `reorder_hfa_indicators` takes: the full id order, or moves.
