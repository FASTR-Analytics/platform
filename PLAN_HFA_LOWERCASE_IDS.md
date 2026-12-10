# PLAN_HFA_LOWERCASE_IDS: every HFA variable id and every name in HFA indicator code is lowercase

Every HFA variable id is stored in lowercase from the moment staging reads it, and every name in HFA indicator code is lowercased when the code is parsed and saved that way, so no code ever has to match the case a survey file used. Raised on 2026-12-10 from Tim's words "Make sure all variables are read in as lowercase. So that then all indicator code should be lowercase too.", agreed in conversation that day (§3), and written out the same day. Line numbers are of commit `c39b3dbf4`. What §1.6 reports was read that day.

**Next step: Do 4.**

Branch: `main`. Repo: this one. Read first: [CLAUDE.md](CLAUDE.md), [SYSTEMS.md](SYSTEMS.md), [SYSTEM_05_facilities_indicators.md](SYSTEM_05_facilities_indicators.md) "The four indicator dictionaries" (the HFA paragraphs) and "HFA indicator verification", [SYSTEM_06_ingestion.md](SYSTEM_06_ingestion.md) line 125, [SYSTEM_03_realtime_cache.md](SYSTEM_03_realtime_cache.md) "The cache catalog", [PROTOCOL_APP_MIGRATIONS.md](PROTOCOL_APP_MIGRATIONS.md) "TypeScript Migrations".

## §0 How to work this plan

The instruction is "Do the next step of PLAN_HFA_LOWERCASE_IDS.md." Branch, floor, conditional gates, tests, reading order and the review cadence are [PROTOCOL_APP_PLANS.md](PROTOCOL_APP_PLANS.md) and [panther/protocols/PROTOCOL_ALL_PLANS.md](panther/protocols/PROTOCOL_ALL_PLANS.md). Every step is this repo. The log is §6. The last step is 4. Tim's priority: the core issue done well, with no work it does not need. Text in §1 was read in the code, or run, on 2026-12-10; where the code has moved, the code wins.

### Vocabulary

- **variable id**: `hfa_variables.variable_id`, the same column in `hfa_variable_values` and `hfa_data`, and the id staging composes for it (`{question}` or `{question}_{choice}`).
- **name**: an identifier in HFA indicator code, bare (`q1`) or bracketed (`[q_1]`). It is a variable id or an indicator id.
- **fold**: lowercasing every name in a piece of HFA code where it stands. The words `AND OR NOT IN`, text in quotes, numbers, spacing, parentheses and punctuation stay as written.
- **snippet**: one stored piece of HFA code: a round's main code (`hfa_indicator_code.code`), its filter (`filter_code`), or one item's variant code (`hfa_indicator_variant_code.code`).
- **refusal**: the migration throwing before it writes anything, naming each id it cannot lowercase, so the instance does not boot.

### Rules peculiar to this plan

- Lowercasing is JavaScript's `toLowerCase()` everywhere: in staging, in the fold and in the migration, which computes every new id in TypeScript and never with SQL `lower()`. So a stored id is exactly what staging would write today.
- The migration takes the number 232 if it is still free when step 4 runs, else the next free one; the step corrects the file name in this plan if so.

## §1 The problem

### 1.1 A variable id keeps the case of the survey file

- Staging composes each variable id from the XLSForm question id as the form spells it, in three places: the reserved-id check's list ([stage_csv.ts:173-178](server/worker_routines/import_hfa_data_csv/stage_csv.ts#L173-L178)), the data rows ([:283-284](server/worker_routines/import_hfa_data_csv/stage_csv.ts#L283-L284), [:294](server/worker_routines/import_hfa_data_csv/stage_csv.ts#L294)) and the dictionary rows ([:430](server/worker_routines/import_hfa_data_csv/stage_csv.ts#L430), [:437](server/worker_routines/import_hfa_data_csv/stage_csv.ts#L437)). A `select_multiple` choice gives `${questionId}_${choice.value}` with the choice's own case. The comment at [:583](server/worker_routines/import_hfa_data_csv/stage_csv.ts#L583) states the rule: "The variable id is the form's spelling."
- A CSV header finds its question by `findXlsFormQuestionForHeader` ([resolve_odk_labels.ts:25-38](server/server_only_funcs_csvs/resolve_odk_labels.ts#L25-L38)): its last `/` segment equal to a question id, else the one question whose id equals it ignoring case. So a re-cased header already matches; only the id the form gives is stored.
- `isReservedHfaId` refuses an id at [:180-189](server/worker_routines/import_hfa_data_csv/stage_csv.ts#L180-L189). An expanded choice that gives another question's id (`q_1` with the choice `a` beside a question `q_1_a`) is not refused by name: the final staging table's `ADD PRIMARY KEY` fails ([:402-403](server/worker_routines/import_hfa_data_csv/stage_csv.ts#L402-L403)).
- Staging is the only place a variable id enters. `scan_hfa_rows.ts` reads facility columns only; `integrate_staged.ts` copies the staging tables ([integrate_staged.ts:100-115](server/worker_routines/import_hfa_data_csv/integrate_staged.ts#L100-L115)); no route writes `hfa_variables` otherwise.
- SYSTEM_06 line 125 states the same rule as the code: "the variable id is always the form's spelling".

### 1.2 Code must match that case exactly

- The tokenizer reads a bare word as `[A-Za-z][A-Za-z0-9_]*` ([parse.ts:245](lib/indicator_expression/parse.ts#L245)) and a bracketed name as written ([:192-213](lib/indicator_expression/parse.ts#L192-L213)); only the words `and or not in` are matched in any case.
- `parseHfaIndicatorCode` ([hfa_indicator_code.ts:176-191](lib/hfa_indicator_code.ts#L176-L191)) keeps each name's case and checks it against `HFA_CODE_NAME_PATTERN`, `/^[A-Za-z][A-Za-z0-9_]*$/` ([:100](lib/hfa_indicator_code.ts#L100)).
- `validateAgainst` ([:446-480](lib/hfa_indicator_code.ts#L446-L480)) matches a name to a variable or indicator by exact case. On a miss it searches ignoring case to fill "Did you mean '…'?" in `unknownIdText` ([:482-500](lib/hfa_indicator_code.ts#L482-L500)).
- `HFA_INDICATOR_ID_REGEX` is `/^[a-zA-Z][a-zA-Z0-9_]{0,63}$/` ([:35](lib/hfa_indicator_code.ts#L35)); its messages say "must start with a letter" ([hfa_indicators.ts:71-76](lib/api-routes/instance/hfa_indicators.ts#L71-L76), [xlsx_workbook.ts:841-850](client/src/components/data/hfa/indicators/xlsx_workbook.ts#L841-L850)).
- `isReservedHfaId` ([:151-160](lib/hfa_indicator_code.ts#L151-L160)) lowercases for the words, the M10 structural names and `__status`, matches the structural prefixes with `/i` ([:141](lib/hfa_indicator_code.ts#L141)), and holds R's capitalised constants `TRUE`, `FALSE`, `NA`, the four `NA_*_`, `NULL`, `Inf`, `NaN` ([:101-121](lib/hfa_indicator_code.ts#L101-L121)). The comment at [:132-134](lib/hfa_indicator_code.ts#L132-L134) gives the case-insensitive match as a guard against names that differ only in case.
- The generator emits each name from the AST as an R symbol ([hfa_r_emit.ts:41-49](server/server_only_funcs/hfa_r_emit.ts#L41-L49)), and m010 pivots the data on `variable_id` (wb-fastr-modules `m010/script.R:44-45`), so R reads a column by its stored case.
- The editor's help line shows capitalised examples, `SH_03 == "c"` and `SH_03A == 1`, in English, French and Portuguese ([indicator_code_editor.tsx:1316-1323](client/src/components/data/hfa/indicators/indicator_code_editor.tsx#L1316-L1323)).

### 1.3 Where ids and code are stored, and what writes them

- `hfa_variable_values` and `hfa_data` reference `hfa_variables(time_point, variable_id)` with `ON UPDATE CASCADE` ([_main_database.sql:801](server/db/instance/_main_database.sql#L801), [:821](server/db/instance/_main_database.sql#L821)); the dev database's constraints are the same. One `UPDATE hfa_variables` renames an id in all three tables.
- Every table that references `hfa_indicators(indicator_id)` does so without `ON UPDATE` ([:968](server/db/instance/_main_database.sql#L968), [:976](server/db/instance/_main_database.sql#L976), [:992](server/db/instance/_main_database.sql#L992), [:1001](server/db/instance/_main_database.sql#L1001), [:1030](server/db/instance/_main_database.sql#L1030)), and an indicator id is also the `hfa_indicator` value of every results package (m010's `pivot_longer`, `names_to = "hfa_indicator"`). An indicator id is immutable (SYSTEM_05 line 176).
- Code is written by three DB functions, each refusing first through `refuseCode` ([hfa_indicators.ts:1258-1298](server/db/instance/hfa_indicators.ts#L1258-L1298)) and then inserting the text it was given: `batchUploadHfaIndicators` ([:896-955](server/db/instance/hfa_indicators.ts#L896-L955)), `importHfaIndicatorsWorkbook` ([:958-1250](server/db/instance/hfa_indicators.ts#L958-L1250)) and `writeHfaIndicatorEntry` under `saveHfaIndicatorsBatch` ([:1340-1432](server/db/instance/hfa_indicators.ts#L1340-L1432)). The time-point carry-forward copies stored rows ([hfa_time_points.ts:50-62](server/routes/instance/hfa_time_points.ts#L50-L62)).
- The editor's Save sends its draft as typed, trimmed ([indicator_code_editor.tsx:590-624](client/src/components/data/hfa/indicators/indicator_code_editor.tsx#L590-L624)). The AI write tools take the model's code into their merge ([ai/tools.ts:445](client/src/components/data/hfa/indicators/ai/tools.ts#L445)) and create path ([:776-830](client/src/components/data/hfa/indicators/ai/tools.ts#L776-L830)) and compare it by text (`codeKey`, [:408-417](client/src/components/data/hfa/indicators/ai/tools.ts#L408-L417)) to decide whether anything changed.
- A run reads only its own capture ([resolve_modules.ts:137-170](server/worker_routines/generate_run/resolve_modules.ts#L137-L170)), which reads the variable ids from `hfa_data` at capture ([capture_inputs/hfa.ts:197-218](server/runs/capture_inputs/hfa.ts#L197-L218)). A package captured before keeps its ids and is never generated again.
- Migration 220 rewrote stored code in TypeScript, imported `parseHfaIndicatorCode` from `lib`, and bumped `updated_at` on every indicator whose code changed, since that is what moves `hfaIndicatorsVersion` ([220_hfa_code_in_list.ts](server/db/migrations/instance/220_hfa_code_in_list.ts)). Migration 213 cancelled the HFA import runs held for review and dropped their staging tables, since their staging predated the release ([213_hfa_run_diagnostics_facility_changes.ts:86-105](server/db/migrations/instance/213_hfa_run_diagnostics_facility_changes.ts#L86-L105)). Migration 225 lowercased stored emails and logged and skipped a collision ([225_lowercase_user_emails.ts](server/db/migrations/instance/225_lowercase_user_emails.ts)).

### 1.4 What caches hold variable ids

- The Valkey cache `ds_hfa_v2` ([caches/dataset.ts:17](server/routes/caches/dataset.ts#L17)) and the client caches `dataset_hfa_display_info` and `hfa_dictionary_v2` ([t2_datasets.ts:113-121](client/src/state/instance/t2_datasets.ts#L113-L121), [:185-191](client/src/state/instance/t2_datasets.ts#L185-L191)) are versioned on `computeHfaCacheHash`, which hashes each time point's label, order and import time and nothing else ([dataset_hfa.ts:42-52](server/db/instance/dataset_hfa.ts#L42-L52)). A rewrite of `hfa_variables` does not move it.
- Every client cache is cleared when the server version changes ([logged_in_wrapper.tsx:124-139](client/src/components/instance/logged_in_wrapper.tsx#L124-L139)), so a deploy clears the two client caches. Valkey is not cleared.
- `hfaIndicatorsVersion` moves with `MAX(hfa_indicators.updated_at)` ([instance.ts:44-49](server/db/instance/instance.ts#L44-L49)); neither code table is hashed on its own (SYSTEM_05 "Traps").

### 1.5 The verification hash

An indicator's verification input hash is SHA-256 over the instruction block and its hashed message ([hfa_verification.ts:207-245](lib/hfa_verification.ts#L207-L245)), and the message holds its code and every variable its code names. A snippet whose text changes, or that names a variable whose id changes, gets a new hash, and the indicator shows as changed until it is verified again. The hash the stored row holds was computed by the old code, which matched names by exact case; no code after this plan can compute what that old code would have, so no migration can tell which stored verifications were current. An edit to the HFA guidance changes every indicator's hash ([hfa_indicator_guidance.ts:7-11](lib/hfa_indicator_guidance.ts#L7-L11)).

### 1.6 What was read on 2026-12-10

- **The dev database** (`main`, read only): one time point, `Test`, never imported; no rows in `hfa_variables`, `hfa_variable_values` or `hfa_data`; one indicator, `ind001`; no code. It cannot show a collision, and the migration has nothing to rewrite there.
- **The default indicator workbook.** The repo's `hfa_default_indicators.xlsx` and the copy the import fetches from `FASTR-Analytics/fastr-resource-hub` have the same SHA-1 (`d7add4d3`). Its 475 indicators are `ind001` to `ind475`, every id column on every sheet is lowercase, and all 525 code cells parse with no capital letter in any name. It needs no change.
- **wb-fastr-modules** (`3d5cdc4`): only m010 reads HFA data, and it names no variable: it pivots on `variable_id`.
- **The copilot.** `getHfaIndicatorsGuidance`, the verification rules and the HFA tool contracts use lowercase names in every example and state no rule about case.
- **How-to guides.** No guide names a variable or a case rule, and this plan adds, renames, moves and removes no control.

## §2 The model

### 2.1 Staging

Each staged column's variable ids are composed once, in `matchCsvColumnsToXlsForm`, as `questionId.toLowerCase()` or `` `${questionId}_${choice.value}`.toLowerCase() ``, and the three places of §1.1 read them from the mapping. Before any table is created, staging refuses:

- two staged columns, or a column and an expanded choice, that give one variable id, naming both columns (and the choice where an expansion gives it) and the id;
- a variable id `isReservedHfaId` holds, naming the column.

The header match, the choice values (`hfa_variable_values.value`), the `select_multiple` selection match and every data value keep the case the files give.

### 2.2 The language

```ts
// lib/indicator_expression/parse.ts
// The source with each identifier lowercased where it stands, bare or
// bracketed; words, text, numbers, spacing and punctuation as written.
// Throws ExpressionSyntaxError where the tokenizer does.
export function lowercaseIdentifiers(source: string): string {
  let out = "";
  let from = 0;
  for (const token of tokenize(source)) {
    if (token.type !== "identifier") continue;
    const start = token.quoted ? token.at + 1 : token.at;
    out += source.slice(from, start) + token.name.toLowerCase();
    from = start + token.name.length;
  }
  return out + source.slice(from);
}

// lib/hfa_indicator_code.ts
// The text every write stores and every parse reads. A source the tokenizer
// cannot read is returned as it is; its parse reports the error.
export function foldHfaIndicatorCode(source: string): string {
  try {
    return lowercaseIdentifiers(source);
  } catch (e) {
    if (e instanceof ExpressionSyntaxError) return source;
    throw e;
  }
}
```

- `parseHfaIndicatorCode` parses `foldHfaIndicatorCode(source)`, so its AST and `identifiers` hold lowercase names, and every consumer (the status core, the dependency analysis, the generator, the unused-variable and deletion guards, the AI formatters) reads lowercase names with no change of its own. A calculated indicator's parse does not fold.
- `HFA_CODE_NAME_PATTERN` is `BARE_IDENTIFIER_PATTERN` ([parse.ts:64](lib/indicator_expression/parse.ts#L64)), one regex.
- `HFA_INDICATOR_ID_REGEX` is `/^[a-z][a-z0-9_]{0,63}$/`, and its two messages say lowercase, in every language they carry.
- `isReservedHfaId` takes a lowercase id, as every caller's is, and compares exactly: no `toLowerCase`, no `/i`, and `R_RESERVED_WORDS` holds only R's lowercase words. Its comment and the one above the structural names say so.
- `validateAgainst` reports an unknown name as "Variable '…' not found in this time point", with no search ignoring case.

### 2.3 Every write stores folded code

- The three DB write functions of §1.3 fold every snippet they are given, main, filter and variant, before `refuseCode` and before they insert, through one helper in `hfa_indicators.ts`.
- The editor's Save folds the draft's main, filter and variant code in place, then sends it, so after Save the editor shows what is stored. Nothing folds while the user types: the status line already reads the folded parse, and rewriting the field on each keystroke would move the caret.
- The AI create and update tools fold each snippet the model gives before they refuse, compare or propose, so a change of case alone is no change and the proposal shows what will be stored.
- The editor's help line shows `sh_03 == "c"` and `sh_03a == 1`.

### 2.4 The migration

`server/db/migrations/instance/232_hfa_lowercase_ids.ts`, registered in `TS_MIGRATIONS`. It exports a pure `planHfaLowercaseIds` (the reads in, the renames and the refusals out) that the test drives, and the migration function that reads, plans, refuses or writes. Most instances already hold mostly lowercase ids, so its reads select only the variable ids, indicator ids and snippets that hold a capital letter: an instance with none reads empty results and writes nothing.

1. **Refuse.** It throws, naming every case and writing nothing, when:
   - a stored indicator id holds a capital letter;
   - two variable ids of one round have one lowercase form;
   - a variable id with a capital letter lowercases to an id that `isReservedHfaId` holds, that is a stored indicator id, or that is a composed variant column (`composeHfaVariantColumnName` over each indicator with a group and each item of its group).
2. **Rename.** One `UPDATE hfa_variables` sets each variable id with a capital letter to its lowercase form; the cascade carries it into `hfa_variable_values` and `hfa_data`.
3. **Fold.** Every snippet is set to `foldHfaIndicatorCode(snippet)` where that differs, and every indicator whose code changed has its `updated_at` set to now.
4. **Held imports.** An HFA import run held for review (`needs_review`) whose staged dictionary holds a variable id with a capital letter is cancelled, with the error "Cancelled by the release that stores HFA variable ids in lowercase. Start the import again.", and its staging tables are dropped. A held run whose staged ids are all lowercase is kept.
5. **Log** the counts: variable ids renamed, snippets folded, indicators touched, runs cancelled, and each snippet left as it was because it does not tokenize.

A second run finds nothing to rename or fold and writes nothing. The base schema is unchanged.

### 2.5 Caches

The Valkey prefix moves from `ds_hfa_v2` to `ds_hfa_v3`. The two client caches keep their names: the deploy that carries the migration clears them. The `updated_at` bump of §2.4 moves `hfaIndicatorsVersion`. `computeHfaCacheHash` is unchanged.

### 2.6 What does not change

The HFA guidance, the verification rules and the copilot tool contracts (§1.6), so the only verification hashes that move are those of indicators whose code or named variables change. The default workbook. wb-fastr-modules. Results packages. The how-to guides.

## §3 Rulings

Tim ruled all of them on 2026-12-10.

1. Variable ids are lowercased in one place during staging, both the question id and the `_choice` suffix.
2. An import refuses a file with two columns that become the same id once lowercased, and names both.
3. A `.ts` migration lowercases `hfa_variables`, `hfa_variable_values` and `hfa_data`, and the names inside `hfa_indicator_code` and `hfa_indicator_variant_code`. It checks for collisions first.
4. `HFA_CODE_NAME_PATTERN` and `HFA_INDICATOR_ID_REGEX` become lowercase only (`^[a-z][a-z0-9_]*$`, the id regex keeping its 64-character cap), matching the bare-identifier rule of calculated indicators.
5. Names are folded to lowercase when HFA code is parsed, and the folded form is saved. Uppercase is not refused.
6. The "Did you mean" case lookup, the case-insensitive structural-name check and the uppercase R reserved words are removed.
7. The default indicator workbook and the copilot's HFA guidance use lowercase names. The parse-time fold covers a workbook import.
8. `wb-fastr-modules` is checked for any script that names an HFA variable in its original case.
9. The saved code is the author's text with each name lowercased where it stands, its spacing, parentheses and words as written, as an indicator rename already keeps the author's text ([parse.ts:645-672](lib/indicator_expression/parse.ts#L645-L672)).
10. The editor shows the folded form after Save, not while the user types (§2.3).
11. The migration refuses as §2.4 step 1 lists: once code is folded a name can mean only the lowercase id, so an id that cannot take that form cleanly has no safe place to go, and an indicator id cannot be renamed (§1.3).
12. An indicator whose code or named variables the migration changes goes back to the Verify queue: nothing can tell which stored verifications were current (§1.5).
13. A held import run whose staged ids hold a capital letter is cancelled (§2.4 step 4).
14. The editor's help line is only lowercased (§2.3). Whether HFA code may compare text at all is the open decision at SYSTEM_05 line 322, not this plan's.
15. Step 4 reads every production database, read-only, as `PROTOCOL_ACCESS_DBS.md` says, before it writes the migration.

Rulings 7 and 8 need no step: §1.6 shows both already hold.

## §4 Steps

### Step 1: the language (this repo)

- **Surface.**
  - `lib/indicator_expression/parse.ts`
  - `lib/hfa_indicator_code.ts`
  - `lib/api-routes/instance/hfa_indicators.ts`
  - `client/src/components/data/hfa/indicators/xlsx_workbook.ts`
  - `server/tests/indicator_expression_test.ts`
  - `server/tests/hfa_indicator_code_test.ts`
  - `server/tests/hfa_indicator_status_test.ts`
  - `SYSTEM_05_facilities_indicators.md`
  - `SYSTEM_06_ingestion.md` (line 125's "any case" of the reserved check, which this step makes case-sensitive)
- **Deliverable.**
  - §2.2 in full: `lowercaseIdentifiers`, `foldHfaIndicatorCode`, the parse that folds, the two regexes, `isReservedHfaId`, and the unknown-name text without "Did you mean".
  - The parser's header comment says HFA code lowercases its names.
  - SYSTEM_05 says it: line 184 states the fold and the lowercase name rule; line 176 gives `HFA_INDICATOR_ID_REGEX` as lowercase only; the trap at line 308, whose dev count no longer holds (the dev database has one indicator), is rewritten or removed to match.
- **Not in this step.** Storing folded code (step 2). Staging (step 3). Stored data and the cache (step 4). The editor's help line (step 2).
- **Gates.** `deno task test:files server/tests/indicator_expression_test.ts server/tests/hfa_indicator_code_test.ts server/tests/hfa_indicator_status_test.ts`, which hold:
  - `lowercaseIdentifiers` lowercases bare and bracketed names, leaves `AND`, `Or`, `NOT IN`, quoted text in either quote, numbers and spacing as written, and throws on an unclosed quote;
  - `parseHfaIndicatorCode("Q1 == 1 AND [Sh_03] IN (\"A\")")` gives the identifiers `q1`, `sh_03`, and `foldHfaIndicatorCode` gives `q1 == 1 AND [sh_03] IN ("A")`; code that tokenizes but does not parse is folded; code that does not tokenize is returned as it is;
  - `HFA_INDICATOR_ID_REGEX` refuses `Ind001` and accepts `ind001`;
  - `isReservedHfaId` holds the lowercase words, functions, R words and M10 columns, and the capitalised forms are gone from the test;
  - a name in capitals matches its lowercase variable, and an unknown name's text names no other id (replacing the "Did you mean" test).
- **Ends with.** One commit.

### Step 2: every write stores folded code (this repo)

- **Surface.**
  - `server/db/instance/hfa_indicators.ts`
  - `client/src/components/data/hfa/indicators/indicator_code_editor.tsx`
  - `client/src/components/data/hfa/indicators/ai/tools.ts`
  - `server/tests/hfa_code_fold_write_test.ts` (new)
  - `SYSTEM_05_facilities_indicators.md`
  - `SYSTEM_13_ai_assistant.md`
  - `lib/hfa_indicator_code.ts` (`foldHfaIndicatorCode`'s comment, and the row helper)
- **Deliverable.**
  - §2.3 in full.
  - SYSTEM_05 line 184's write-boundary sentence says each route stores the folded text, and the manifest claims the new test. SYSTEM_13 line 201 says the update tool folds the model's code before it compares, so a change of case alone is no change.
- **Not in this step.** Stored rows written before this step (step 4). The time-point carry-forward, which copies stored rows.
- **Gates.** `deno task test:files server/tests/hfa_code_fold_write_test.ts`, new, on a throwaway database (`withSchemaDb`, [route_app.ts:149](server/tests/_harness/route_app.ts#L149)): each of `saveHfaIndicatorsBatch`, `batchUploadHfaIndicators` and `importHfaIndicatorsWorkbook`, given main, filter and variant code with capitalised names and quoted text, stores the folded text with the quoted text unchanged; a snippet that does not parse is refused with the message it gets today.
- **Ends with.** One commit.

### Step 3: staging (this repo)

- **Surface.**
  - `server/worker_routines/import_hfa_data_csv/stage_csv.ts`
  - `server/tests/hfa_csv_column_matching_test.ts`
  - `SYSTEM_06_ingestion.md`
- **Deliverable.**
  - §2.1 in full, with the comment at [stage_csv.ts:583](server/worker_routines/import_hfa_data_csv/stage_csv.ts#L583) saying the variable id is the form's question id lowercased.
  - SYSTEM_06 line 125 says so: the id is the question id, or `{question}_{choice}`, lowercased; two staged columns that give one id abort staging naming both; the reserved check reads the lowercased id.
- **Not in this step.** `findXlsFormQuestionForHeader`. Choice values, labels and data values. The import-run diagnostics, whose samples name the form's question ids as the form spells them.
- **Gates.** `deno task test:files server/tests/hfa_csv_column_matching_test.ts`, which holds:
  - a form whose question is `SERV_08B` stages `serv_08b` in the data and the dictionary;
  - a `select_multiple` question `Q_7` with the choice `A` stages `q_7_a`, its dictionary value rows keep `1`, `0`, and a cell of `A` selects it;
  - form questions `Q1` and `q1`, both in the CSV, abort staging naming both columns and the id `q1`, before any table is created;
  - an expanded choice that gives another column's id aborts naming both;
  - a question `IF` is refused as reserved, naming its column.
- **Ends with.** One commit.

### Step 4: the stored data and the cache (this repo)

- **Surface.**
  - `server/db/migrations/instance/232_hfa_lowercase_ids.ts` (new)
  - `server/db/migrations/runner.ts`
  - `server/routes/caches/dataset.ts`
  - `server/tests/hfa_lowercase_ids_migration_test.ts` (new)
  - `deno.json`
  - `SYSTEM_05_facilities_indicators.md`
  - `SYSTEM_03_realtime_cache.md`
- **Deliverable.**
  - First, the production check (ruling 15): for each instance, the count of each refusal case of §2.4 step 1, of variable ids and snippets that hold a capital letter, and of held HFA import runs whose staged ids hold one, written in the commit body. When any instance would be refused, the step stops before the migration with the question for Tim.
  - §2.4 and §2.5 in full.
  - The new test joins the `test` task's ignore list in `deno.json`, beside `hfa_code_migration_test.ts`.
  - SYSTEM_05 states that every stored variable id and indicator id is lowercase, and its manifest claims the new test. SYSTEM_03's cache table (line 129) and open item (line 159) name `ds_hfa_v3`.
- **Not in this step.** The base schema. The client cache names. Results packages. Verification rows and findings, whose text may name a variable in its old case.
- **Gates.** `./validate_migrations`. `deno task test:files server/tests/hfa_lowercase_ids_migration_test.ts`, new, on a throwaway database built from the base schema, as `hfa_code_migration_test.ts` builds one, which holds:
  - a database whose ids and code are all lowercase is left as it was, no `updated_at` moved;
  - variable ids with capitals in two rounds become lowercase in `hfa_variables`, `hfa_variable_values` and `hfa_data`, with labels, values and sentinel classes unchanged;
  - main, filter and variant code are folded, quoted text unchanged, and `updated_at` moves for exactly the indicators whose code changed;
  - a snippet that does not tokenize is left as it was;
  - each refusal of §2.4 step 1 throws naming its round and ids, and every table is as it was;
  - a held run with a capitalised staged id is cancelled and its staging tables are gone; a held run whose staged ids are lowercase is kept;
  - a second run changes nothing.
- **Ends with.** One commit. The plan's review, fix and close follow as the protocol says.

## §5 Out of scope

- The wb-fastr-site user guide, which another agent updates.

- Results packages captured before the change, which keep their variable ids and are never generated again.
- The HFA guidance, the verification rules and the copilot tool contracts, the default indicator workbook and wb-fastr-modules (§1.6).
- The CSV header match, choice values, `select_one` codes and data values, which keep the files' case.
- The client cache names, which the deploy clears.
- Stored import-run diagnostics and verification findings that name an id in its old case.
- The how-to guides.

## §6 Log

- Step 1: `foldHfaIndicatorCode`'s comment says it is the text the parse reads, not "the text every write stores and every parse reads" as §2.2 gives it, because no write stores folded code until step 2, which extends the comment when it does.
- Step 2: the one helper that folds a code row is `foldHfaCodeSnippets` in `lib/hfa_indicator_code.ts`, not a helper in `hfa_indicators.ts` as §2.3 gives it, because the AI create and update tools fold the same rows, the update's with `code` omitted, and one helper in lib serves the three server writes and both tools.
- Step 3: staging refuses any two staged variables that give one id, two choices of one column and choices of two columns included, not only two columns or a column and a choice as §2.1 gives it, because the final table's primary key refuses every such pair without naming either source.
