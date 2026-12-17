# PLAN_HFA_AI_WRITE_TOKEN: the copilot's HFA indicator writes refuse a stale read

**Next step:** Write out.

Found on 2026-12-17, during the run of PLAN_HFA_COPILOT_REWRITE, as finding 7 of its step 5 review, which the step 5 fix could not close inside that plan's scope. Line numbers are of commit 2f84f6690. Follows PLAN_HFA_COPILOT_REWRITE.

## The issue

A person's save to an HFA indicator that lands between the copilot's read of it and its `update_hfa_indicators` write is overwritten without a refusal, and the copilot's note then describes a state the indicator is no longer in. A whole-set cleanup spans a long chat, so the read a write rests on can be old.

## Known

- `hfaIndicatorBasis` (`lib/hfa_indicator_code.ts:231`) fingerprints an indicator: its category, sub-category, service categories, labels, type, aggregation, code and variant code. Since PLAN_HFA_COPILOT_REWRITE's step 2 it leaves the sort order out, so a reorder moves no basis.
- A person's Mark as verified sends the basis of what the person sees (`SYSTEM_05_facilities_indicators.md`, the code editor paragraph).

## Not checked

- The step 5 review reported that `update_hfa_indicators` takes its basis from its own fresh load just before it saves (`client/src/components/data/hfa/indicators/ai/tools.ts:427-434` at 123d76d87), so the save's basis check passes whatever the copilot read.
- That `saveHfaIndicatorsBatch` already refuses an entry whose basis differs from the stored one, so the change is in what the client sends, not in the route.
- Whether `create_hfa_indicators` (for an indicator its code names) and `delete_hfa_indicators` have the same gap.

## Possible approaches

- `get_hfa_indicators` and `get_hfa_indicator_details` print a short token per indicator, a hash of its basis. Each `update_hfa_indicators` entry carries the token of the read it rests on, and the save checks the stored basis against it. A mismatch refuses the entry with "re-read this indicator". The result returns each written indicator's new token, so the copilot can write it again without a re-read.

## Open questions

- Does the list line carry the token, or only the details?
- Does one stale entry refuse the whole batch, as a failed check does today, or only itself?
- Does a right-as-is entry carry a token too?
- Do `delete_hfa_indicators` and the taxonomy tools take tokens?
