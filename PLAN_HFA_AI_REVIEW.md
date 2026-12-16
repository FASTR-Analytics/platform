# PLAN_HFA_AI_REVIEW: HFA indicators reviewed by the copilot and checked by a person, in place of the AI verification

**Next step:** Write out.

Stubbed on 2026-12-16 from a conversation with Tim about reworking the HFA indicators management UI. It follows PLAN_HFA_EDITOR, which removes the old AI verification and rebuilds the editor this plan adds its controls to, and `c55b986db`, which added the standard for a clean set as the copilot reference document `hfa-indicators`. Line numbers are of `c55b986db`.

## The issue

Tim, 2026-12-16: "i want to completely redesign the AI verification system, as follows: We largely remove verification UI. Instead... One nice big context doc for AI to explain to the AI the overall goal for a set of clean indicators, what that means, index indicators.. -- this includes TASK FOR AGENT: 'Make the most use of this data' - i.e. if variables have not been used, consider if/how they could, in keeping with existing pattern -- Auto-create indicators from unused variables IN THE SAME FASHION AS SISTER/RELATED INDICATORS THAT ALREADY EXIST. The AI work is done through copilot. no separate AI. although the AI copilot has tools for verification that essentially spawn subagents - i.e. a tool is another AI run?? Maybe a UI button to trigger a global 'clean' process, or maybe this is just an AI copilot ask. The actual verification findings are hidden (but behind the scenes). Instead, there is a single column in the HFA indicators main table for 'Needs human verification', AND... these are categorise by AI's confidence in its work - e.g. Not sure, pay close attention, vs just light-touch check. So every indicator has three possible states: 'needs-ai-verification', 'needs-human-verification', 'verified'. If any are not 'verified', agent asks 'Would you like to validate the indicators?' Maybe in the form of a Banner that surfaces when any signle indicator hasn't yet been checked"

## Known

- The old verification's run, which PLAN_HFA_EDITOR removes, calls Anthropic from a server worker with the instance's key, outside the token limits and the usage log, through a queue that any user's Verify adds to and whose progress every client sees (SYSTEM_13 "Principles" 1, SYSTEM_05 "The run"). Git keeps it after the removal.
- The old verification's input hash covers its instruction block, so an edit to the HFA guidance or to a rule's text changes every indicator's hash (SYSTEM_05).
- The manager: Check unused variables (`client/src/components/data/hfa/indicators/manager.tsx:1271-1277`, `unused_variables_modal.tsx`). The table's default sort is the long label, ascending (107).
- The copilot's HFA tools are `client/src/components/data/hfa/indicators/ai/` (`tools.ts`, `editor_tools.ts`, `proposal_diff.tsx`), with contracts in `lib/ai_tools/contracts_hfa.ts`. `create_hfa_indicators`, `update_hfa_indicators` and `delete_hfa_indicators` declare `approval.propose` with a modal (SYSTEM_13 "The HFA tools").
- `requestCopilotPrompt` (`client/src/components/instance/copilot/prompt_bridge.ts:19-25`) starts a copilot turn from another screen and opens the panel.
- A view's instructions ride every message sent from that view (`panther/_305_ai/_components/_create_ai_chat.ts`, `buildTurnSections`). The HFA guidance, `lib/hfa_indicator_guidance.ts`, rides every message from the `hfa_indicators` and `hfa_indicator_editor` views, and opens the verification's instruction block.
- The standard is `client/public/info/hfa-indicators.md`, read on demand through `get_reference_doc` and named by one line in both HFA views (`HFA_STANDARD_LINE`, `client/src/components/instance/copilot/build_system_prompt.ts`). The guidance repeats rules the standard now holds: positive tests, no quoted values, the same code in every round, no measurement wording in labels.
- `callAIStructured` (`panther/_116_ai_one_shot/`) is the one-shot structured call. A tool call carries an abort signal that Stop aborts (`panther/_305_ai/_core/tool_engine.ts:352-355`), and has no timeout.
- `saveHfaIndicatorFull` and `saveHfaIndicatorsBatch` write an indicator through one shared write, `writeHfaIndicatorEntry` (SYSTEM_05 "Traps").

## Settled

All 2026-12-16, by Tim:

- The AI work is done through the copilot, with no separate AI. A copilot tool may run subagents: a tool that makes its own model calls.
- The findings are hidden from the UI and kept behind the scenes.
- Every indicator is in one of three states: needs AI verification, needs human verification, verified. Needs human verification carries the AI's confidence in its work, for example "not sure, pay close attention" or "light-touch check". The indicators table shows this in one column.
- While any indicator is not verified, a banner asks whether to validate the indicators.
- The AI saves its edits itself, and every AI edit sets needs human verification deterministically.
- The context document is `client/public/info/hfa-indicators.md`: the single source of truth, exactly what the copilot sees, not injected into every conversation, and decoupled from the copilot process. Done in `c55b986db`.
- PLAN_HFA_EDITOR removes the whole old AI verification, so this plan only adds the new review.
- Less complexity wins.

## Possible approaches

- A table `hfa_indicator_ai_edits`, one row per indicator waiting for a person's check: the indicator as it was before the first AI edit since its last check (empty for an indicator the AI created or reviewed without changing), the AI's note on what to check, and its confidence. A later AI edit keeps the first before-version and replaces the note and confidence. The row's existence is needs human verification. Mark as checked deletes it; a plain Save keeps it.
- Verified as a stored hash of the indicator's content at its last check: its fields, its code and variant code, and the dictionary entries of the variables it names, never the guidance or the standard. Any other path that changes the content (the editor, Excel, a new round's carried code, a dictionary import) then turns it back to needs AI verification on its own.
- Checking in the editor itself rather than a separate wizard: opened from the banner's Check AI edits or a flagged row, it shows "3 of 48", Previous and Next, and Mark as checked, which saves, deletes the row and opens the next. Next follows the table's current filter and sort, so the default sort puts family members, and their similar edits, side by side. The editor shows the AI's note and a before/after comparison through `HfaProposalDiff`.
- Copilot tools: `review_hfa_indicators`, one subagent per indicator on a server worker and queue built as the old verification run's were, which may edit the indicator and returns a confidence and a note, the tool awaiting the run and returning a summary; `extend_hfa_indicators_from_unused_variables`, one subagent over every indicator and unused variable, creating an indicator only where a related indicator gives the pattern; and `create_hfa_indicators` and `update_hfa_indicators` taking a confidence and a note per indicator.
- The banner's button sends a copilot prompt through `requestCopilotPrompt`.
- Every indicator starts at needs AI verification.
- `lib/hfa_indicator_guidance.ts` cut down to the code grammar, leaving every convention to the standard.

## Not checked

- That the server worker can read `client/public/info/hfa-indicators.md` in the deployed image.
- How the copilot's approval policy (`requireForKind: "write"`, `COPILOT_APPROVAL_EXEMPT`, SYSTEM_13 "Tools, view gating, and approval") lets the HFA write tools save without the modal.
- That a panther tool can show progress while it awaits a long server run.
- How an Excel `replaceAll` import, which deletes and recreates indicators, meets the review state.

## Open questions

- Does a person's own save put an indicator back to needs AI verification, or count as checked?
- Can a person mark an indicator verified without an AI review first?
- Does an AI review that changes nothing still leave the indicator at needs human verification?
- Do the subagents' calls count against the token limits and the usage log, unlike the current run?
- Two confidence levels, or more?
