# PLAN_HFA_AI_WRITE_TOKEN: the copilot's HFA indicator updates refuse a stale read

The copilot's HFA reads print each indicator's basis, each `update_hfa_indicators` entry names the basis its judgement rests on, and an entry whose indicator has changed since then refuses the call. A person's save between the copilot's read and its write is then never overwritten, and never recorded right as is by a copilot that did not read it.

**Next step: Review.**

Repos: this one. Start when: at any time.

## §0 How to work this plan

The instruction is "Do the next step of PLAN_HFA_AI_WRITE_TOKEN.md." Branch, floor, conditional gates, reading order and the review cadence are [PROTOCOL_APP_PLANS.md](PROTOCOL_APP_PLANS.md) and [panther/protocols/PROTOCOL_ALL_PLANS.md](panther/protocols/PROTOCOL_ALL_PLANS.md). The log is §6. The last step is 1. Its close commit deletes this file. Nothing in this plan ships.

Vocabulary:

- **basis**: what `hfaIndicatorBasis` (`lib/hfa_indicator_code.ts:228`) returns for an indicator. Today it is the JSON of the indicator's fields and its main and variant code. After step 1 it is a short hash of that JSON.
- **fresh state**: the `WriteState` that `loadWriteState` (`client/src/components/data/hfa/indicators/ai/read_input.ts`) reads at the start of a write call.

Line numbers are of commit 391800dc8.

## §1 Problem

- The copilot judges an indicator from reads it made in earlier calls, often many calls earlier. The whole-set cleanup (`HFA_SET_CLEANUP_LINES`, `lib/ai_tools/build_system_prompt.ts`) starts from every page of `get_hfa_indicators` and writes in batches across a long chat. Meanwhile the manager's Verify AI edits lets a person open and save the indicators the copilot has written.
- `update_hfa_indicators` (`client/src/components/data/hfa/indicators/ai/tools.ts:421-446`) loads fresh state (424), merges each entry onto it (`checkHfaIndicatorUpdates`, `lib/ai_tools/hfa_write_checks.ts:450`) and saves through the entries `hfaUpdateSaveEntries` builds (540-552). That function names each entry's basis from the same fresh state (`basisIn`, 43-55).
- `saveHfaIndicatorsBatch` (`server/db/instance/hfa_indicators.ts:1738`) locks the indicators and refuses the batch when a stored basis differs from its entry's (1759-1771). With the basis taken from a load made just before the save, the check covers only the time between that load and the lock. A person's save made between the copilot's read and its call passes.
- So an entry that names a field the person changed writes the copilot's value over the person's. An entry that changes nothing records the changed indicator right as is, with a confidence and note about a version the copilot never read. Both put the indicator at needs human verification. The before snapshot keeps the overwritten version, but nothing says it was overwritten.
- The reads print no basis (`formatHfaIndicatorListForAI`, `lib/ai_tools/format_hfa_indicators_for_ai.ts:318`; `indicatorBlock`, 466). The basis today is the JSON of the whole indicator, too long to print.
- The other HFA writes have no such gap. `create_hfa_indicators` writes new indicators, which no earlier read can have seen. `delete_hfa_indicators` asks a person in a dialog built from a fresh load. `reorder_hfa_indicators` moves no basis. The taxonomy tools record no judgement of an indicator.
- SYSTEM_05 Open items carries this as "An AI update saves a judgement made on an earlier read".

## §2 Model

- **The basis is a hash.** `hfaIndicatorBasis` returns the first 12 hex digits of the SHA-256 of the JSON it builds today. One string serves a person's verify, the AI's save and the AI's reads. The verify route, the batch route and the code editor keep their shapes and compare it as they do today.
- **The hash function.** `sha256Hex` and `SHA256_ROUND_CONSTANTS` move unchanged from `lib/types/scope.ts` (158-280) to a new leaf module `lib/_sha256_hex.ts` with no imports. `lib/types/scope.ts` and `lib/hfa_indicator_code.ts` import it.
- **The reads.** Each `get_hfa_indicators` line carries `basis <basis>` after the verification state and before the code, which stays last because its OR may be written `|`. The line's header names the field. Each detail block of `get_hfa_indicator_details` carries `Basis: <basis>` after its verification lines. Both print only when the input carries reviews, as the verification state does. The editor's draft read (`editor_tools.ts:75`, `reviews: undefined`) prints none.
- **The update's input.** Every entry names `basis`, a required string, an entry recorded right as is included.
- **The update's check.** `checkHfaIndicatorUpdates` compares each entry's basis with the indicator's basis in fresh state (`basisIn`). It does this after the unknown-id and listed-twice checks and before any merge. A mismatch throws `AIToolFailure` naming every stale id, and nothing is saved:

  > Nothing was saved: these indicators changed after the read your basis for them comes from: ind012, ind040. Read them again with get_hfa_indicator_details, judge them again and call again with their new basis.

- **The save.** `hfaUpdateSaveEntries` sends each entry's given basis (`m.given.basis`). `basisIn` stays, used only by the check. The server's check is unchanged. Its message becomes `Indicator(s) changed after the read their basis comes from: ${ids}`.
- **The results.** `mergeUpdate` returns the indicator's basis after the write: `hfaIndicatorBasis` over its `after`, `code` and `variantCode`, which is what the save stores. `formatHfaUpdateResult` ends each indicator's first line with it: `ind001: edited (basis 3fa2c09b1e44)`, `ind002: recorded right as is (basis 77d01e5a9c20)`. The create result names each created id with its basis, from the indicator, code and variant code it sent: `Created: ind101 (basis …), ind102 (basis …).` The copilot can then write an indicator again without reading it again.
- **The contracts** (`lib/ai_tools/contracts_hfa.ts`). `updateFieldsSchema` gains `basis: z.string()`, described as "The indicator's basis as the last read or result that printed it gave it: get_hfa_indicators, get_hfa_indicator_details, or a create or update result." `get_hfa_indicators` and `get_hfa_indicator_details` say they print each indicator's basis, which `update_hfa_indicators` takes. `update_hfa_indicators` says each entry names the indicator's basis as last printed, that an indicator changed after that refuses the whole call with nothing saved and each such indicator named, to be read and judged again, and that the result prints each indicator's basis after the write. `create_hfa_indicators` says its result prints each created id with its basis.

## §3 Rulings

1. **The basis itself becomes the hash.** No second token sits beside the JSON basis. One string means the model's entry goes to the server as is, and no code translates between two forms.
2. **12 hex digits, 48 bits.** That is short enough to print on every list line and to copy into every entry. A collision only lets a stale write through, which is what every write does today.
3. **`lib/_sha256_hex.ts` is a leaf module, not part of `lib/utils.ts`.** `utils.ts` imports values from `types/mod.ts`, which re-exports `scope.ts`, and `scope.ts` calls `sha256Hex` while it loads (`ALL_DATA_DEFINITION_HASH`). Through that cycle, `scope.ts` could run before the round constants exist. The new module stays out of the `lib/mod.ts` barrel, because both of its callers are in `lib/`. `SYSTEM_00_kernel.md` claims it, because two systems use it (S12's scope token and S5's basis) and neither owns it.
4. **Every read whose subject is an indicator prints its basis: the list line and the detail block.** The cleanup writes from list reads, and requiring a details read first would cost one call per 20 indicators (`AI_HFA_DETAILS_MAX`). The basis covers the whole indicator even where a list line shows only part of it, so a change to any part refuses.
5. **The basis prints only when the input carries reviews, meaning the stored indicators.** A draft is not what any write names. The `reviews` field's comment in `HfaIndicatorsForAIInput` says that undefined prints neither the verification nor the basis.
6. **Every entry must name a basis, an entry recorded right as is included.** A right-as-is entry on a stale read is the case that records a judgement of a version the copilot never read.
7. **A stale entry refuses the whole call, naming every stale id.** Every other update check already refuses the whole call, and the server refuses the whole batch.
8. **The client checks the basis before it merges, and the server checks it again under the lock.** The client check makes the merge, the report's before and after values and the error checks all concern the version the copilot read. The server check covers the time between the client's load and the lock. Both compare strings.
9. **Results print the basis after the write, for the update and for the create.**
10. **A survey import between the read and the update is an accepted limit.** It is stated as a fact in SYSTEM_05, and the Open items entry is deleted. The basis is the indicator's content, as for a person's verify, and the import changes no indicator. It deletes the review rows of the indicators with code in the round (`resetHfaIndicatorReviewsForTimePoint`). A later update entry then puts such an indicator back at needs human verification, where the person who verifies it sees its status against the new variables.

## §4 Steps

### Step 1: the basis goes from the read to the write

**Deliverable:**

- `lib/_sha256_hex.ts` holds `sha256Hex` and its round constants, moved unchanged from `lib/types/scope.ts`, which imports it. `SYSTEM_00_kernel.md` claims the file in its globs and names it in its prose, which counts the kernel's files.
- `hfaIndicatorBasis` (`lib/hfa_indicator_code.ts:228`) returns `sha256Hex(json).slice(0, 12)`, and its doc comment says that the basis is a hash of that content.
- `lib/ai_tools/format_hfa_indicators_for_ai.ts`: the list line, its header and the detail block print the basis as §2 says. The `reviews` comment is as ruling 5 says.
- `lib/ai_tools/contracts_hfa.ts`: the `basis` field and the four descriptions are as §2 says.
- `lib/ai_tools/hfa_write_checks.ts`: the stale check in `checkHfaIndicatorUpdates`, the basis after the write in `mergeUpdate`, the given basis in `hfaUpdateSaveEntries`, and the basis on each first line of `formatHfaUpdateResult`. `basisIn`'s comment says it is the indicator's basis in `state`.
- `client/src/components/data/hfa/indicators/ai/tools.ts`: the create result names each created id with its basis.
- `server/db/instance/hfa_indicators.ts:1768`: the refusal message as §2 says.
- Tests:
  - `server/tests/hfa_write_checks_test.ts`: every entry carries its basis. One stale entry among fresh ones refuses the call and names each stale id. The save entries carry the given basis. Each result line's basis equals `hfaIndicatorBasis` over the state with the write applied.
  - `server/tests/format_hfa_indicators_for_ai_test.ts`: the `reviewed` fixture's list lines and detail block print each indicator's basis, and the `full` fixture, which has no reviews, prints none.
  - `server/tests/hfa_indicator_reviews_test.ts`, on its throwaway database: an update checked against fresh state read from the database and saved through `hfaUpdateSaveEntries` leaves each indicator at the basis its result printed (`basisOf`). Cover an edit that changes the variant group without naming variant code, one that clears a round's code, and one that names no main code. A create sent through `batchUploadHfaIndicators` leaves each indicator at the basis of what was sent.
- Docs: `SYSTEM_05_facilities_indicators.md` "The basis" (the hash, the copilot's reads and update naming it, and the survey-import limit of ruling 10), the `saveHfaIndicatorsBatch` bullet, and the Open items entry deleted. `SYSTEM_13_ai_assistant.md` "The HFA tools": the reads, the update's input, check, save and result, and the create's result. Its sentence saying the basis is not the indicator as the copilot read it is removed.

**Not in this step:** the verify route and the code editor beyond the basis' new form; the delete, reorder and taxonomy tools; the HFA guidance and the cleanup lines, which name no field of any tool.

**Gates:** `deno task test:files server/tests/hfa_write_checks_test.ts server/tests/format_hfa_indicators_for_ai_test.ts server/tests/hfa_indicator_reviews_test.ts`.

**Ends with:** one commit, `PLAN_HFA_AI_WRITE_TOKEN step 1: <why>`, with each gate's command and result in its body. **Next step** moves to `Review`.

## §5 Out of scope

- A survey import between the copilot's read and its update (ruling 10).
- Code that names another indicator which changed after the read. The status core checks every reference against fresh state at the write, and a person's save of a referencing indicator works the same way.
- `delete_hfa_indicators`, `reorder_hfa_indicators`, `update_hfa_taxonomy` and `delete_hfa_taxonomy` (§1).

## §6 Log

- Step 1: `mergeUpdate`'s basis for an entry that changes nothing is the basis the entry gave, which the check found to be its indicator's basis in `state`, not `hfaIndicatorBasis` over `after`, `code` and `variantCode`, because the save stores nothing of it and a given snippet that differs from the stored one only in whitespace merges to code no save stores (`codeKey` compares trimmed code, the basis does not).
- Step 1: `hfaUpdateSaveEntries` takes the check alone, since `state` was used only for the basis it no longer reads; `basisIn` takes the indicator, not its id, since the check calls it after the unknown-id check and its own unknown-id throw could not run.
- Step 1: `SYSTEMS.md` §4.2 counts and lists `lib/_sha256_hex.ts` with the kernel's other files, since it states what `SYSTEM_00_kernel.md` claims.
- Step 1: `lib/_sha256_hex.ts`'s comment drops the cache-key reason, since the basis now uses the hash too.
- Review: the create result is `formatHfaCreateResult` in `lib/ai_tools/hfa_write_checks.ts`, which `tools.ts` calls, so `server/tests/hfa_write_checks_test.ts` holds its basis.
