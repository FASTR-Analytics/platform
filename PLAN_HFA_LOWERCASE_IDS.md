# PLAN_HFA_LOWERCASE_IDS: every HFA variable id and every name in HFA indicator code is lowercase

**Next step: Write out.**

Raised on 2026-12-10, when Tim asked for two ideas about HFA indicator management to be explored. Line numbers are of commit `2ebfeeec3`. Follows no other work.

## The issue

Tim's words: "Make sure all variables are read in as lowercase. So that then all indicator code should be lowercase too."

## Known

- A variable id keeps the case of its XLSForm question id: `server/worker_routines/import_hfa_data_csv/stage_csv.ts:173` builds the import's variable ids from `csvQuestionMappings`, `:430` takes `mapping.question.questionId`, and `:437` composes `${variableId}_${choice.value}` for an expanded `select_multiple`. The data rows compose the same id at `:283`. `:182` checks the ids against `isReservedHfaId`.
- ODK label lookup already ignores case: `server/server_only_funcs_csvs/resolve_odk_labels.ts:17` keys questions by `questionId.toLowerCase()`, and `:34` looks them up the same way.
- `server/server_only_funcs_csvs/parse_xlsform.ts:116` lowercases the question type only.
- `lib/hfa_indicator_code.ts:35`: `HFA_INDICATOR_ID_REGEX` is `/^[a-zA-Z][a-zA-Z0-9_]{0,63}$/`. `:41-53`: the app assigns indicator ids as `indNNN`. `:61`: `HFA_VARIANT_ITEM_ID_REGEX` already allows lowercase only.
- `lib/hfa_indicator_code.ts:100`: `HFA_CODE_NAME_PATTERN` is `/^[A-Za-z][A-Za-z0-9_]*$/`. `:101-121`: `R_RESERVED_WORDS` holds `TRUE`, `FALSE`, `NA`, the four `NA_*_`, `NULL`, `Inf` and `NaN` beside the lowercase keywords.
- `lib/hfa_indicator_code.ts:132-141`: the M10 structural names are matched case-insensitively, with a comment explaining why. `:151-160`: `isReservedHfaId` lowercases for the keyword, structural-name and `__status` checks.
- `lib/hfa_indicator_code.ts:461-477`: an identifier matches a variable or indicator only by exact case. On a miss, a case-insensitive search feeds the "Did you mean '…'?" text of `unknownIdText` (`:482-500`).
- SYSTEM_05 line 188: a calculated indicator's bare identifier matches `^[a-z][a-z0-9_]*$`, and the words `and or not in` match in any case.
- SYSTEM_05 line 176: `hfa_variables`, `hfa_variable_values` and `hfa_data` key on `variable_id`. Indicator code is stored in `hfa_indicator_code` and `hfa_indicator_variant_code`.
- SYSTEM_05 line 178: the default indicator set is fetched from `fastr-resource-hub/hfa_default_indicators.xlsx`.
- Migrations `220_hfa_code_in_list.ts` and `223_hfa_code_column_names.sql` already rewrite stored HFA code. `093_hfa_variable_id.sql` exists.

## Not checked

- Staging may not be the only place a variable id is read in. `scan_hfa_rows.ts` and any dictionary-only import path may also read ids.
- An existing instance may hold two variables that become the same id once lowercased.
- Every stored HFA indicator id may already be lowercase. SYSTEM_05 line 308 says 232 of 232 dev ids match the current regex, which allows uppercase.
- XLSForm choice values may carry uppercase, so the `_choice` suffix may need folding too.
- The `variable_id` foreign keys may or may not let a migration rewrite the id in place by cascade.
- A script in `wb-fastr-modules` may name an HFA variable in its original case. m010 pivots generically.
- Rewriting stored code may change every affected indicator's verification input hash, which would put those indicators back in the Verify queue.
- The copilot's HFA guidance, the verification guidance, the help text and `how-to-data.md` may show mixed-case variable names in examples.
- Results packages are immutable, so packages captured before the change may keep mixed-case variable ids.

## Settled

Tim agreed on 2026-12-10:

- Variable ids are lowercased in one place during staging, both the question id and the `_choice` suffix.
- An import refuses a file with two columns that become the same id once lowercased, and names both.
- A `.ts` migration lowercases `hfa_variables`, `hfa_variable_values` and `hfa_data`, and the identifiers inside `hfa_indicator_code` and `hfa_indicator_variant_code`. It checks for collisions first.
- `HFA_CODE_NAME_PATTERN` and `HFA_INDICATOR_ID_REGEX` become lowercase only (`^[a-z][a-z0-9_]*$`, the id regex keeping its 64-character cap), matching the bare-identifier rule of calculated indicators.
- Identifiers are folded to lowercase when HFA code is parsed, and the folded form is saved. Uppercase is not refused.
- The "Did you mean" case lookup, the case-insensitive structural-name check and the uppercase R reserved words are removed.
- The default indicator workbook and the copilot's HFA guidance use lowercase identifiers. The parse-time fold covers a workbook import.
- `wb-fastr-modules` is checked for any script that names an HFA variable in its original case.

## Open questions

- Whether the saved code is the author's text with each identifier token lowercased in place, keeping spacing and text literals, or code printed again from the AST.
- Whether the editor shows the folded form while typing or only after save.
- What the migration does on an instance where two existing variables collide once lowercased: refuse to boot, or merge them by a stated rule.
- Whether rewriting stored code should keep each indicator's existing verification, or let the new hash queue it again.
