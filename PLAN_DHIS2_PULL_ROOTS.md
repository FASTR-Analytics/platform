# PLAN: a DHIS2 import run pulls from the level-1 org units that hold its facilities

A DHIS2 import run names every level-1 org unit of the DHIS2 server in every dataValueSets request. Where the server has a level-1 unit that the stored account may not view, DHIS2 refuses each request whole, so no pair of any run succeeds. That is `malawi` today (nine runs since 2026-10-30: eight failed every pair with this refusal, 2,252 pairs, and one stopped on a 401) and `haiti` at its first run. This plan makes a run pull from the level-1 units that hold its facilities, makes the split of an oversize pull cover exactly what the pull covered, records what each run pulled from, deletes a second reader of the level-1 units, and makes the DHIS2 id repair's `backfill` exit 0 only when every pair of its run succeeded.

**Next step: Do 4.** Last step: 4.

Repos touched: this app only. Written against `d80e71191`; no step 0.

Read first: [CLAUDE.md](CLAUDE.md), [SYSTEMS.md](SYSTEMS.md), [SYSTEM_06_ingestion.md](SYSTEM_06_ingestion.md) (the dispatcher bullet under the HMIS DHIS2 import), [SYSTEM_07_dhis2.md](SYSTEM_07_dhis2.md) ("Data value sets", "Retry"), [PROTOCOL_APP_PLANS.md](PROTOCOL_APP_PLANS.md), [PROTOCOL_APP_WORKER_ROUTINES.md](PROTOCOL_APP_WORKER_ROUTINES.md) for step 1, [PROTOCOL_APP_UI_CONVENTIONS.md](PROTOCOL_APP_UI_CONVENTIONS.md) for step 2, [SYSTEM_05_facilities_indicators.md](SYSTEM_05_facilities_indicators.md) ("The DHIS2 id repair") for step 4.

---

## 0. How to work this plan

- **This file:** `PLAN_DHIS2_PULL_ROOTS.md`. The instruction is "Do the next step of PLAN_DHIS2_PULL_ROOTS.md."
- **Repo, branch, floor, tests, conditional gates, sections and reading order:** as [PROTOCOL_APP_PLANS.md](PROTOCOL_APP_PLANS.md) binds them. Every step is in this app.
- **Log:** §6.
- **Vocabulary:**
  - _In-scope facility:_ an id in the run's facility snapshot, `facilitySet` in `worker.ts`: every `facilities_hmis` id of DHIS2 shape. The same set scopes each pair's delete.
  - _Level-1 unit:_ an org unit DHIS2 reports at hierarchy level 1.
  - _Pull root:_ a level-1 unit the run pulls from.
  - _Left out:_ a level-1 unit the run does not pull from.
  - _Pull:_ the values of one selector and one month, for the run's pull roots.
  - _Scope:_ the org units one dataValueSets request names, and whether it includes their descendants.
  - _Split:_ the requests that replace a pull's one request when DHIS2 refuses it for its size or its time.
- **No step calls a production DHIS2 or a production database.** §1's fleet facts are the evidence. The pure tests need no server; the live test of step 1 runs against a public DHIS2 play server.

## 1. The problem

**What the worker sends.** `server/worker_routines/import_hmis_data_dhis2/worker.ts:521` reads every level-1 unit (`getOrgUnitIdsAtLevel(1)`), and `worker.ts:649-655` passes them all to each pull. `getDataValueSetsFromDHIS2` (`server/dhis2/goal5_data_value_sets/get_data_value_sets_from_dhis2.ts:87-90`) appends each as `orgUnit=` with `children=true`.

**What DHIS2 does with it.** The dataValueSets export checks each named org unit against the account and refuses the whole request when one is outside its hierarchy, with `409 User is not allowed to view org unit`. It never checks descendants, and `children` does not change the check. Which hierarchy depends on the release, read in dhis2-core:

- 2.33.6 (`DefaultDataValueSetService.decideAccess`, `isInUserHierarchy`): the account's capture org units, with no error code.
- 2.38.7 to 2.42 (`decideAccess`, `isInUserDataViewHierarchy`, error E2012): its data-view org units, or its capture org units when it has none.
- 2.43.1 and 2.43.2 (`DefaultDataExportService.validateAccess`, `HibernateDataExportStore.getOrgUnitsNotInUserHierarchy`, E2012): its capture org units, and an account holding the `ALL` authority is not checked.

**Two instances have a second level-1 unit** (read on 2026-12-03 with each instance's stored account, GET only):

| Instance | DHIS2  | Level-1 unit                    | Units at or under it | In-scope facilities | Account may view |
| -------- | ------ | ------------------------------- | -------------------- | ------------------- | ---------------- |
| `malawi` | 2.40.3 | `lZsCb6y0KDX` "MOH MALAWI Govt" | 10,389               | 1,115 of 1,115      | yes              |
| `malawi` | 2.40.3 | `vrfUHK4h2lL` "Malawi"          | 22                   | 0                   | no               |
| `haiti`  | 2.33.6 | `cVTMkrX7JBd` "Haiti"           | 1,982                | 1,292 of 1,292      | yes              |
| `haiti`  | 2.33.6 | `GmA5Jycmr6y` "Water body"      | 1                    | 0                   | no               |

On `malawi`, the same account, element and month answer 409 with both units named and 200 with 786 values under `lZsCb6y0KDX` alone. On `haiti`, a pull under `GmA5Jycmr6y` alone answers 409.

**The split has the same defect and four more.** On the size cap or the timeout, `worker.ts:612-628` replaces the pull with one request per level-2 unit of the whole server (`worker.ts:530`).

- `malawi`'s 27 level-2 units include the 21 under `vrfUHK4h2lL`, so a split there is refused too.
- The split never asks for a level-1 unit itself, so values reported at one are dropped by a split and kept by the pull.
- When no level-2 unit exists the split is skipped.
- A level-2 read that fails is kept for the run (`worker.ts:527-533` holds the rejected promise), so every later split fails at once with that stale error.
- `all.push(...part)` (`worker.ts:626`) throws `RangeError: Maximum call stack size exceeded` when a part holds about 150,000 values (120,000 pass), well under the 100 MB cap.

**A fix was written and reverted on 2026-10-30** (`fea4e5c96`). It took the pull roots from the account's own org units (`/api/me`). Reviewed against the code, it would have deleted the rows of every in-scope facility outside the account's units, because a pair's delete covers every in-scope facility and the pull would have covered fewer; its split would have counted values twice where the account's units nest; and that split dropped a childless root's values.

**Nothing tests or compiles the worker.** `worker.ts` touches worker globals at module scope, so no test imports it; `dispatch.ts:1-3` exists to hold what tests pin. The typecheck task (`deno.json:67`) names `main.ts`, the root scripts and the tests, and no file imports a worker entry file: `server/worker_routines/instantiate_worker_generic.ts:12` builds the worker URL at run time. So logic left in `worker.ts` is held by no test and compiled by no gate.

**The fleet, 2026-12-03.** 23 instances store a DHIS2 connection, to 22 servers: `guinee-v2-test` shares `guinee`'s and was not read separately.

- 20 of the 22 servers have one level-1 unit: `burkinafaso`, `cameroun`, `demo`, `ethiopia`, `guinee`, `madagascar`, `mali`, `mauritanie`, `mozambique`, `niger`, `nigeria`, `rca`, `rdc`, `sierraleone`, `somalia`, `somaliland`, `tanzania`, `tchad`, `uganda`, `zambia`. The other two are the table above.
- Every account's capture and data-view org units are a single level-1 unit: the server's only one, or on `malawi` and `haiti` the one that holds the facilities (`demo`'s account has capture units only).
- Some in-scope facilities are unknown to their DHIS2: `guinee` 409 of 1,185, `nigeria` 35 of 49,473, `mali` 15, `somalia` 2, `madagascar` 1, `mozambique` 1, `rca` 1, and all 957 of `demo`, whose connection is a public play server.
- No in-scope facility is a level-1 unit. Some are level-2 units: `mozambique` 11, `somalia` 8.
- `fields=id&filter=path:like:<id>&paging=false` lists the units at or under `<id>`, the unit itself among them. All 22 servers answer it, and so answer the same request with `filter=level:eq:2` added. The largest list is `nigeria`'s: 61,145 units, 1.25 MB. `ethiopia`'s first attempt dropped the connection and its second answered in 11 s (42,316 units).

**What shows the listing is exact.** On a server with one level-1 unit the list under it equals the whole server whether or not the filter works, so the 20 one-root servers prove nothing. The evidence is:

- On `malawi` (2.40.3) and `haiti` (2.33.6) the lists under the two level-1 units are disjoint and together are every unit of the server, the list under the unit the account may not view included.
- On the public play servers 2.41.11, 2.42.7.1, 2.43.2.1 and 2.44-SNAPSHOT, the list under each of the 13 level-2 units is exactly the ids whose path holds it, and a split's scopes return the pull's values with none twice.
- In dhis2-core at every fleet release from 2.33.6 to 2.44-SNAPSHOT: `like` is a case-sensitive substring match run in the database on the stored `path`; a filter on an unknown property or operator is refused with 400, never ignored; two filters are ANDed; `paging=false` is not capped; the list is not narrowed by the account's org units or by sharing; and a `children=true` export selects by the same stored `path` prefix, so what a pull returns under a unit is always within that unit's list.

**A second reader of the level-1 units.** `getRootOrgUnits` (`server/dhis2/goal1_org_units_v2/get_metadata.ts:84`) reads every level-1 unit with its children on every `getOrgUnitMetadata` call, a third DHIS2 request each time the structure wizard or the map wizard lists levels (`server/routes/instance/structure.ts:558`, `server/routes/instance/geojson_maps.ts:365`). Its result travels to the client as `StructureDhis2OrgUnitMetadata.rootOrgUnits` (`lib/types/structure.ts:214`). Both wizards choose levels and neither has a root to choose, and goal 1 already reads the units of a level with `getOrgUnitNamesAtLevel`.

**The repair's `backfill` reports a failed run as done.** `fix_dhis2_ids.ts:106` sets the exit code from the run's status alone, so `malawi`'s backfill run exited 0 with none of its 1,584 pairs succeeded. The failed count cannot stand in for the check: the worker writes `failed_pairs` in a transaction whose failure it only logs (`worker.ts:333-351`). The waiting repair plan runs `backfill` again, on `malawi` first, once this plan's step 1 is in an image.

## 2. The model

**Choosing the pull roots**, once per run that has at least one pull to make, after classification:

1. The run reads the level-1 units, each with its id and name.
2. With one level-1 unit, that unit is the pull root, and nothing more is read.
3. With several, the run lists the ids at or under each one. A list that does not hold the unit itself is not that list, and fails the run. A level-1 unit is a pull root when its list holds at least one in-scope facility, and is left out otherwise.
4. With no pull root the run fails before any pair is fetched or integrated, and its error names the level-1 units.

**A pull** makes one request whose scope is every pull root, with descendants.

**A split** replaces that request, for each pull root in order:

- a pull root with level-2 units under it: the root alone, without descendants, then each of those level-2 units, with descendants;
- a pull root with none: the root, with descendants.

Those scopes cover exactly the units the pull's scope covered, each once. When no pull root has a level-2 unit there is no split and the pull's error stands. No request of a split is split again, and an error in one fails the pull. The level-2 units under the pull roots are read at the run's first split and kept for the run; a read that fails is not kept, so the next split reads again.

**What the run records.** `run_stats` holds the classification from the moment classification ends, so a run that fails while choosing keeps it. It carries the pull roots and the units left out, each as an id and a name, once they are chosen. A log line names them. The run detail states them when a unit was left out.

**Where the logic lives.** `dispatch.ts` holds the choice, the split and the pull's control flow, and takes each DHIS2 read as a function. `worker.ts` supplies the reads. Each of the two query strings is built by one pure function.

**What does not change.** A pull root outside the account's org units, as its DHIS2 release checks them (§1), still fails every pair with DHIS2's 409, a permanent error. An in-scope facility DHIS2 does not know is under no level-1 unit: no pull returns values for it, and each pair's delete still covers it. Selectors, periods, the reduce, the integrate step, the retry rules and the request accounting are as they are.

**The readers.** Goal 1 has the org-unit id reader `getOrgUnitIds(where: { level?: number; under?: string }, options)` beside `getOrgUnitNamesAtLevel`. Goal 5 reads no org units, and `getDataValueSetsFromDHIS2` takes whether to include descendants. Goal 1 no longer fetches or returns `rootOrgUnits`.

**The repair's backfill.** `backfill` exits 0 only when its run completed and its succeeded pairs equal its total pairs, and it prints the two counts.

## 3. Rulings

1. **Pull roots come from the facilities, never from the account.** The run asks for what its facilities need and DHIS2 enforces access. The 2026-10-30 fix asked for what the account could see, which made the pull narrower than the delete.
2. **A level-1 unit is left out only when DHIS2's own list shows no in-scope facility at or under it**, and a list counts only when it holds the unit itself. With one level-1 unit there is nothing to leave out, so nothing is listed: 20 of the 22 servers get no new request, and no run against them depends on a listing of the whole hierarchy.
3. **A pull root outside the account's org units is not worked around.** It is an access fault on the DHIS2 side, and the pair's permanent 409 names the unit.
4. **An in-scope facility DHIS2 does not know does not fail the run.** Eight of the 22 servers lack some. A run that failed on them would stop imports that work today.
5. **No pull root, with a pull to make, fails the run.** There is nothing to name in a request, and naming a unit shown to hold no in-scope facility would return nothing while the delete still ran. A run with no pull to make chooses nothing and reads no org unit.
6. **A split covers exactly what its pull covered.** No fleet instance has a facility at level 1 today; the split is exact anyway. A pull root with no level-2 unit listed is asked whole, so an empty level-2 list can cost a second refusal and never a value.
7. **The listing is `fields=id`, `filter=path:like:<id>`, and `filter=level:eq:2` for the level-2 units, unpaged.** SYSTEM_07 records what shows it exact when step 1 lands.
8. **`run_stats` gains one optional field, `level1Units`.** It is absent when the run had no pull to make or ended before it chose, which covers every run recorded before the field. No migration: the stored text is read by a cast, and no cache holds the run detail.
9. **The run detail says what was left out when values were pulled, and nothing otherwise.** A run with no pull root says so in its error.
10. **The choice, the split and the pull's control flow live in `dispatch.ts` under pure tests**, and the typecheck compiles every worker entry file.
11. **Nothing ships in this plan.** Releases are Tim's. `malawi`'s backfill rerun stays with [PLAN_WAIT_CLEANUP_DHIS2_ID_REPAIR.md](PLAN_WAIT_CLEANUP_DHIS2_ID_REPAIR.md), which steps 1 and 4 bring up to date.
12. **`rootOrgUnits` is deleted in a step of its own.**
13. **The repair's `backfill` succeeds on succeeded pairs equal to total pairs, never on the failed count,** which the worker writes best-effort. The rule is a pure function in `server/dhis2_id_fix/backfill.ts`, so a test holds it.

## 4. Steps

### Step 1: a run pulls from its pull roots, and a split covers its pull

**Surface**

- `deno.json`
- `lib/types/dhis2.ts`
- `lib/types/dataset_hmis_import.ts`
- `server/dhis2/mod.ts`
- `server/dhis2/goal1_org_units_v2/types.ts`
- `server/dhis2/goal1_org_units_v2/fetch_org_units.ts`
- `server/dhis2/goal1_org_units_v2/mod.ts`
- `server/dhis2/goal5_data_value_sets/get_data_value_sets_from_dhis2.ts`
- `server/dhis2/goal5_data_value_sets/mod.ts`
- `server/worker_routines/import_hmis_data_dhis2/dispatch.ts`
- `server/worker_routines/import_hmis_data_dhis2/worker.ts`
- `server/tests/dhis2_pull_route_test.ts`
- `server/tests/dhis2_org_unit_ids_test.ts` (new)
- `SYSTEM_06_ingestion.md`
- `SYSTEM_07_dhis2.md`
- `PLAN_WAIT_CLEANUP_DHIS2_ID_REPAIR.md`

**Deliverable**

- **The typecheck** (`deno.json`). The `typecheck` task's `deno check` list names `server/worker_routines/*/worker.ts`, so the floor compiles all six worker entry files.
- **The types.**
  - `Dhis2OrgUnitName` (`{ id: string; name: string }`) moves, with its comment, from goal 1's `types.ts` to `lib/types/dhis2.ts`. Goal 1's files import it from `lib`, and goal 1's `mod.ts` no longer exports it.
  - `Dhis2Level1Units = { pullRoots: Dhis2OrgUnitName[]; leftOut: Dhis2OrgUnitName[] }`, in `lib/types/dataset_hmis_import.ts`, is what the choice returns and what the run stores.
  - `DatasetHmisImportRunStats` gains `level1Units?: Dhis2Level1Units`, commented: "The level-1 org units the run chose between. Absent when the run had no pull to make or ended before it chose."
- **Goal 1** (`fetch_org_units.ts`, exported from goal 1's `mod.ts`).
  - `orgUnitIdsSearchParams(where: { level?: number; under?: string }): URLSearchParams` is pure: `fields=id`, one appended `filter=level:eq:<level>` when `level` is given, one appended `filter=path:like:<under>` when `under` is given, `paging=false`.
  - `getOrgUnitIds(where, options): Promise<string[]>` makes that request and returns the ids present.
  - The comment on `getOrgUnitNamesAtLevel` no longer says it is for parent-name resolution.
- **Goal 5.**
  - `getOrgUnitIdsAtLevel` is gone.
  - `dataValueSetsSearchParams(params: { selector: Dhis2ValueSelector; orgUnits: string[]; children: boolean; period: string }): URLSearchParams` is pure and is the only place that query string is built: the selector, one `orgUnit` per id, `children` as `true` or `false`, `period`. `getDataValueSetsFromDHIS2` takes the same params and sends it.
  - The header comment of goal 5's `mod.ts` no longer names org-unit helpers, and line 5 of `server/dhis2/mod.ts` no longer says goal 1 is for the structure import only.
- **The choice** (`dispatch.ts`). `choosePullRoots(level1Units: Dhis2OrgUnitName[], facilitySet: ReadonlySet<string>, listUnitIdsUnder: (unitId: string) => Promise<string[]>): Promise<Dhis2Level1Units>`.
  - With no or one level-1 unit it returns them as `pullRoots`, with `leftOut` empty, and never calls `listUnitIdsUnder`.
  - With several it awaits `listUnitIdsUnder` once per unit, in the order given. A list that lacks the unit's own id throws the third message below. Otherwise the unit is a pull root when one of the list's ids is in `facilitySet`, and is left out when none is. Both lists keep the order given.
- **The split** (`dispatch.ts`). `PullScope = { orgUnits: string[]; children: boolean }`. `splitScopes(roots: { id: string; level2Ids: string[] }[]): PullScope[]` is pure: per root in order, with level-2 ids `{ orgUnits: [id], children: false }` then one `{ orgUnits: [level2Id], children: true }` per level-2 id, and with none `{ orgUnits: [id], children: true }`.
- **The pull** (`dispatch.ts`). `createPuller(level1Units: Dhis2Level1Units, level2IdsUnder: (rootId: string) => Promise<string[]>)` returns `(fetchScope: (scope: PullScope) => Promise<DHIS2DataValue[]>) => Promise<DHIS2DataValue[]>`, one puller per run, called once per pull.
  - It calls `fetchScope({ orgUnits: <the pull root ids>, children: true })` and returns its values.
  - When that rejects with a message `isSplittableDvsError` accepts, it takes the level-2 ids under each pull root, calling `level2IdsUnder` once per pull root. The puller holds that read while it is in flight, the shape `ensureVersion` has (`worker.ts:219-253`), so pulls refused while it is pending share it: the worker runs `_DHIS2_CONCURRENT_REQUESTS` pulls at once. Once every `level2IdsUnder` call has resolved the puller keeps the ids for its later pulls; a read that rejects is cleared, rejects every pull waiting on it, and is made again by the next refused pull.
  - When no pull root has a level-2 id it rethrows the pull's own error. Otherwise it calls `fetchScope` for each scope of `splitScopes`, in order, one at a time, and returns their values in that order, joined without passing a part as call arguments.
  - Any other rejection of the first request, and any rejection of a split's request, is rethrown. Nothing is split again.
- **The worker.**
  - `statsInputs` is assigned as soon as `noMonthlyDataSetIds` is computed. The classification log line and the refused ids' ledger writes stay where they are.
  - The pull tasks are built next. With at least one, and only then: the level-1 units are read with goal 1's `getOrgUnitNamesAtLevel(1, metadataFetchOptions)`; `choosePullRoots` runs, listing with `getOrgUnitIds({ under }, metadataFetchOptions)`; its result is set on `statsInputs`, which `run_stats.level1Units` is written from; a log line names the pull roots and the units left out; and with no pull root the run throws the first or second message below.
  - One puller is made for the run with `createPuller`, reading level-2 ids with `getOrgUnitIds({ level: 2, under }, metadataFetchOptions)`.
  - Each task's values come from the puller, given a `fetchScope` that makes one `getDataValueSetsFromDHIS2` call for the task's selector and period and the scope it is handed, with today's timeout, size cap, retry options and request accounting. `fetchDvsValues`, `allowOrgSplit`, `rootOrgUnitIds` and `getLevel2OrgUnitIds` are gone.
- **The messages.** Each unit is written `labelWithId(name || id, id)`, and units are joined by ", ".
  - No level-1 unit: "DHIS2 has no top-level org unit, so there is nothing to pull values from."
  - No pull root among several: "None of the top-level org units in DHIS2 holds any of this platform's facilities ({count} in total), so there is nothing to pull values from. The top-level org units in DHIS2 are: {units}. Check that the stored DHIS2 connection is for the server these facilities came from."
  - A list without its own unit: "DHIS2's list of {unit} and the org units under it does not include {unit} itself, so the list cannot be trusted. The import stopped before pulling any values."
- **Pure tests**, in `dhis2_pull_route_test.ts`.
  - The choice:
    - no level-1 unit gives no pull root, and the lister is never called;
    - one level-1 unit is the pull root, the lister is never called, and that holds when no in-scope facility is under it;
    - two level-1 units where one holds every in-scope facility: that one is the pull root and the other is left out, and the lister was called once for each;
    - two that each hold some: both are pull roots;
    - three that hold none: no pull root, all left out, in the order given;
    - a level-1 unit that is itself an in-scope facility, whose list holds only its own id, is a pull root;
    - an in-scope facility in no list changes nothing;
    - a list that lacks its own unit throws, whatever the other lists hold.
  - The split:
    - one root with two level-2 units gives three scopes, the root without descendants first;
    - a root with no level-2 unit gives the root with descendants;
    - two roots, one with level-2 units and one without, keep the roots' order and name no unit twice.
  - The pull:
    - a first request that resolves is the only request, its scope is every pull root with descendants and no left-out unit, and no level-2 id is read;
    - a size or timeout rejection reads the level-2 ids once per pull root and for no other unit, makes the split's requests in order, and returns their values in that order;
    - a second refused pull of the same puller reads no level-2 id again;
    - a level-2 read that rejects rejects the pull, and the next refused pull reads again;
    - two pulls refused while the level-2 read is pending read each pull root's level-2 ids once, and when that read rejects both pulls reject and the next refused pull reads again;
    - a rejection of a split's request is rethrown, whatever its message, and no further request is made;
    - any other rejection of the first request is rethrown and no level-2 id is read;
    - when no pull root has a level-2 id the pull's own error is rethrown and no further request is made;
    - a split part of 200,000 values is returned whole.
  - The query strings:
    - `dataValueSetsSearchParams` sends one `orgUnit` per id and `children=false` when told so;
    - `orgUnitIdsSearchParams` sends `fields=id`, `paging=false` and one `filter` per given field, for none, `level`, `under` and both.
- **Live test**, in `dhis2_org_unit_ids_test.ts`, run when `DHIS2_TEST_URL`, `DHIS2_TEST_USERNAME` and `DHIS2_TEST_PASSWORD` are set and ignored otherwise, as `dhis2_dataset_links_test.ts` does. It reads every unit's `id` and `path` in one unpaged request and asserts the server has at least two level-2 units. Then, for each level-1 and each level-2 unit U, at level n: `getOrgUnitIds({ under: U })` is exactly the ids whose `path` has U as a segment, none twice; and `getOrgUnitIds({ level: n + 1, under: U })` is exactly those of them whose `path` has n + 1 segments.
- **Docs.**
  - SYSTEM_06's dispatcher bullet states the model: how the pull roots are chosen, the failed-run cases, the split, the 409 on a pull root outside the account's org units with which org units each release checks, and that `dispatch.ts` holds the choice, the split and the pull. Its sentence listing what `run_stats` holds names `level1Units`.
  - SYSTEM_07: the goal table gives `getOrgUnitIds` to goal 1 and takes `getOrgUnitIdsAtLevel` from goal 5; "Data value sets" names the `children` parameter and `dataValueSetsSearchParams`; the S6 consumer line names goal 1's `getOrgUnitNamesAtLevel` and `getOrgUnitIds`; a sentence records the `path:like` listing, that it holds the unit itself, and §1's three points of evidence that it is exact, dated 2026-12-03; and the manifest claims the new test file.
- **The waiting repair plan** ([PLAN_WAIT_CLEANUP_DHIS2_ID_REPAIR.md](PLAN_WAIT_CLEANUP_DHIS2_ID_REPAIR.md)).
  - Its state paragraph's `malawi` sentence reads: "`malawi` is applied; its backfill failed because the import worker named a level-1 org unit the stored account may not view, and Tim chose not to roll back, so its four EPI Sums hold no rows until `backfill` reruns from `rollout_logs/dhis2_ids_malawi_cleanup.json`. The worker now pulls from the level-1 units that hold the instance's facilities; the rerun waits for an image that has that (step 1's table)."
  - Its step 1 `malawi` row waits on "an image whose import worker chooses its pull roots", and its gate holds when `ssh wb-server 'docker exec malawi grep -c choosePullRoots server/worker_routines/import_hmis_data_dhis2/dispatch.ts'` prints 1 or more.
  - A dated note row in its §8: "The 2026-10-30 note's list was met differently: pull roots are the level-1 units that hold the instance's facilities, never the account's units, so no in-scope facility DHIS2 knows lies outside them and there is no guard and no reduction by path; a split asks each pull root alone, then each level-2 unit under it; `run_stats` records the units pulled from and left out."

**Not in this step:** the run detail (step 2); `rootOrgUnits` (step 3); anything read from `/api/me` (ruling 1); a check or a count of the facilities DHIS2 does not know (ruling 4); the repair's `backfill` exit code (step 4).

**Gates**

- `deno task test:files server/tests/dhis2_pull_route_test.ts server/tests/dhis2_org_unit_ids_test.ts`.
- The live test once against each of two public play servers, one before and one after DHIS2 rewrote its org unit list in 2.42. The servers that exist are listed at `https://api.im.dhis2.org/instances/public`; on 2026-12-03 they include `stable-2-41-11` and `stable-2-43-2-1`:

  ```bash
  DHIS2_TEST_URL=https://play.im.dhis2.org/stable-2-41-11 \
  DHIS2_TEST_USERNAME=admin DHIS2_TEST_PASSWORD=district \
  deno task test:files server/tests/dhis2_org_unit_ids_test.ts

  DHIS2_TEST_URL=https://play.im.dhis2.org/stable-2-43-2-1 \
  DHIS2_TEST_USERNAME=admin DHIS2_TEST_PASSWORD=district \
  deno task test:files server/tests/dhis2_org_unit_ids_test.ts
  ```

**Ends with:** one commit.

### Step 2: the run detail says what the run left out

**Surface**

- `client/src/components/data/hmis/imports/dhis2_run_detail.tsx`
- `lib/utils.ts` (the unit-list label, shared with the worker's messages)
- `server/worker_routines/import_hmis_data_dhis2/dispatch.ts`
- `server/worker_routines/import_hmis_data_dhis2/worker.ts`
- `SYSTEM_06_ingestion.md`

**Deliverable**

- Under the line that states the DHIS2 version and the selector, when `runStats.level1Units` has at least one pull root and at least one unit left out, one line. Each unit is `labelWithId(name || id, id)`, and units are joined by ", ".
  - en: "DHIS2 has more than one top-level org unit. Values were pulled from: {pull roots}. Top-level org units that hold none of this platform's facilities were left out: {left out}."
  - fr: "DHIS2 a plus d'une unité d'organisation de premier niveau. Les valeurs ont été récupérées depuis : {pull roots}. Les unités d'organisation de premier niveau qui ne contiennent aucun établissement de cette plateforme ont été laissées de côté : {left out}."
  - pt: "O DHIS2 tem mais de uma unidade organizacional de topo. Os valores foram obtidos de: {pull roots}. As unidades organizacionais de topo que não contêm nenhum estabelecimento desta plataforma foram deixadas de fora: {left out}."
- No line when `level1Units` is absent, when nothing was left out, or when there is no pull root.
- SYSTEM_06's sentence on the run detail's version line names the new line.

**Not in this step:** the run list, the import wizard, the scheduled-imports views.

**Gates:** the floor.

**Ends with:** one commit.

### Step 3: delete the second reader of the level-1 units

**Surface**

- `server/dhis2/goal1_org_units_v2/get_metadata.ts`
- `server/dhis2/goal1_org_units_v2/types.ts`
- `server/dhis2/goal1_org_units_v2/mod.ts`
- `lib/types/structure.ts`
- `SYSTEM_07_dhis2.md`

**Deliverable**

- `getRootOrgUnits`, `Dhis2RootOrgUnit`, the response type only it uses, and the `rootOrgUnits` field of `OrgUnitMetadata` and of `StructureDhis2OrgUnitMetadata` are gone. `getOrgUnitMetadata` makes two requests.
- SYSTEM_07's goal table says `getOrgUnitMetadata` returns levels and counts.

**Not in this step:** the `_v2` suffix of the goal 1 folder, a SYSTEM_07 open item; `getOrgUnitCountsByLevel`'s unpaged read, a SYSTEM_07 trap.

**Gates:** `git grep -n -e rootOrgUnits -e getRootOrgUnits -e Dhis2RootOrgUnit -- server lib client SYSTEM_07_dhis2.md` finds nothing.

**Ends with:** one commit.

### Step 4: the repair's backfill exits 0 only when every pair succeeded

**Surface**

- `server/dhis2_id_fix/backfill.ts`
- `fix_dhis2_ids.ts`
- `server/tests/dhis2_id_fix_backfill_test.ts`
- `SYSTEM_05_facilities_indicators.md`
- `PLAN_WAIT_CLEANUP_DHIS2_ID_REPAIR.md`

**Deliverable**

- **The rule** (`backfill.ts`). `backfillRunSucceeded(run: Pick<DatasetHmisImportRunDetail, "status" | "totalPairs" | "succeededPairs">): boolean` is pure and exported: true when `status` is `complete` and `succeededPairs` equals `totalPairs`. Its comment says why it does not read `failedPairs`: the worker writes that count best-effort.
- **The script** (`fix_dhis2_ids.ts`). The `backfill` command exits 0 when `backfillRunSucceeded(run)` and 1 otherwise. The line it prints states the succeeded pairs of the total pairs, in place of the succeeded and failed counts.
- **Tests**, in `dhis2_id_fix_backfill_test.ts`:
  - a completed run whose every pair succeeded has succeeded;
  - a completed run one pair short has not;
  - a completed run with no pair succeeded has not, which is `malawi`'s run of 2026-10-30;
  - an errored run and a cancelled run have not, whatever their counts.
- **Docs.** SYSTEM_05's repair paragraph says `backfill` prints the run's status and its succeeded pairs of its total, and exits 1 unless the run completed with every pair succeeded.
- **The waiting repair plan** ([PLAN_WAIT_CLEANUP_DHIS2_ID_REPAIR.md](PLAN_WAIT_CLEANUP_DHIS2_ID_REPAIR.md)).
  - Its step 1 item 6 ends: "it queues one import run, waits for it, and exits 0 only when every pair of the run succeeded."
  - Its step 1 `malawi` row's gate also needs `ssh wb-server 'docker exec malawi grep -c backfillRunSucceeded fix_dhis2_ids.ts'` to print 1 or more.
  - The §8 note row that step 1 added gains: "`backfill` exits 1 unless the run completed with succeeded pairs equal to total pairs."

**Not in this step:** any other command of the repair; retiring the repair, which is the waiting repair plan's step 3.

**Gates:** `deno task test:files server/tests/dhis2_id_fix_backfill_test.ts`.

**Ends with:** one commit.

## 5. Out of scope

- **Facilities DHIS2 does not know.** Their rows for a pair are deleted by each run of that pair and nothing replaces them. That is today's behaviour against eight servers and this plan leaves it.
- **Accounts assigned below level 1.** An account that may view every facility through several lower units, and not the level-1 unit, is refused. No fleet account is set up that way.
- **Any change on a DHIS2 server.** Neither `malawi`'s "Malawi" unit nor `haiti`'s "Water body" needs one.
- **Deploys and `malawi`'s backfill rerun.**

## 6. Log of departures

- Step 2 and the review's fix: the unit label (`dhis2OrgUnitsLabel`) and the run detail's rule for showing its line (`pulledAndLeftOut`) are in a new S6 module, `lib/dhis2_level1_units.ts`, used by the worker's messages and the run detail and held by `dhis2_pull_route_test.ts`, in place of formatting inside the client file alone, because the plan states one label rule for both and the client has no test runner. Not `lib/utils.ts`, which is the kernel and holds nothing single-owned; not `lib/types/dataset_hmis_import.ts`, which would import `lib/utils.ts` and close a cycle through the types barrel.
