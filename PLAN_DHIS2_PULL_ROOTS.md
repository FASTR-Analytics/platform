# PLAN: a DHIS2 import run pulls from the level-1 org units that hold its facilities

A DHIS2 import run names every level-1 org unit of the DHIS2 server in every dataValueSets request. Where the server has a level-1 unit that the stored account may not view, DHIS2 refuses each request whole, so no pair of any run succeeds. That is `malawi` today (nine runs since 2026-10-30: eight failed every pair with this refusal, 2,252 pairs, and one stopped on a 401) and `haiti` at its first run. This plan makes a run pull from the level-1 units that hold its facilities, makes the split of an oversize pull cover exactly what the pull covered, records what each run pulled from, and deletes a root list nothing reads.

**Next step: Do 1.** Last step: 3.

Repos touched: this app only. Written against `d80e71191`; no step 0.

Read first: [CLAUDE.md](CLAUDE.md), [SYSTEMS.md](SYSTEMS.md), [SYSTEM_06_ingestion.md](SYSTEM_06_ingestion.md) (the dispatcher bullet under the HMIS DHIS2 import), [SYSTEM_07_dhis2.md](SYSTEM_07_dhis2.md) ("Data value sets", "Retry"), [PROTOCOL_APP_PLANS.md](PROTOCOL_APP_PLANS.md).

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
  - _Pull:_ one dataValueSets request for one selector and one month.
  - _Split:_ the requests that replace a pull refused for its size or its time.
- **No step calls a production DHIS2 or a production database.** §1's fleet facts are the evidence. The pure tests need no server; the live test of step 1 runs against a public DHIS2 play server.
- **The close commit also edits [PLAN_WAIT_CLEANUP_DHIS2_ID_REPAIR.md](PLAN_WAIT_CLEANUP_DHIS2_ID_REPAIR.md):** in its state paragraph, `malawi`'s sentence says the import worker's root selection is fixed in the code and that its `backfill` reruns once `malawi` runs a release carrying it.

## 1. The problem

**What the worker sends.** `server/worker_routines/import_hmis_data_dhis2/worker.ts:521` reads every level-1 unit (`getOrgUnitIdsAtLevel(1)`), and `worker.ts:649-655` passes them all to each pull. `getDataValueSetsFromDHIS2` (`server/dhis2/goal5_data_value_sets/get_data_value_sets_from_dhis2.ts:87-90`) appends each as `orgUnit=` with `children=true`.

**What DHIS2 does with it.** The dataValueSets export checks each named org unit against the account and refuses the whole request on the first one outside its hierarchy. In dhis2-core 2.40.3 that is `DefaultDataValueSetService.decideAccess`: `isInUserDataViewHierarchy(unit)` per unit, error E2012, where the hierarchy is the account's data-view org units, or its capture org units when it has no data-view units. The answer is `409 User is not allowed to view org unit`.

**Two instances have a second level-1 unit** (read on 2026-12-03 with each instance's stored account, GET only):

| Instance | DHIS2  | Level-1 unit                    | Units at or under it | In-scope facilities | Account may view |
| -------- | ------ | ------------------------------- | -------------------- | ------------------- | ---------------- |
| `malawi` | 2.40.3 | `lZsCb6y0KDX` "MOH MALAWI Govt" | 10,389               | 1,115 of 1,115      | yes              |
| `malawi` | 2.40.3 | `vrfUHK4h2lL` "Malawi"          | 22                   | 0                   | no               |
| `haiti`  | 2.33.6 | `cVTMkrX7JBd` "Haiti"           | 1,982                | 1,292 of 1,292      | yes              |
| `haiti`  | 2.33.6 | `GmA5Jycmr6y` "Water body"      | 1                    | 0                   | no               |

On `malawi`, the same account, element and month answer 409 with both units named and 200 with 786 values under `lZsCb6y0KDX` alone. On `haiti`, a pull under `GmA5Jycmr6y` alone answers 409.

**The split has the same defect and two more.** On the size cap or the timeout, `worker.ts:612-628` replaces the pull with one request per level-2 unit of the whole server (`worker.ts:530`). `malawi`'s 27 level-2 units include the 21 under `vrfUHK4h2lL`, so a split there is refused too. The split never asks for a level-1 unit itself, so values reported at one are dropped by a split and kept by the pull. And when no level-2 unit exists the split is skipped.

**A fix was written and reverted on 2026-10-30** (`fea4e5c96`). It took the pull roots from the account's own org units (`/api/me`). Reviewed against the code, it would have deleted the rows of every in-scope facility outside the account's units, because a pair's delete covers every in-scope facility and the pull would have covered fewer; it would have counted values twice where the account's units nest; and it dropped a childless root's values in a split.

**The fleet, 2026-12-03.** 23 instances store a DHIS2 connection, to 22 servers: `guinee-v2-test` shares `guinee`'s and was not read separately.

- 20 of the 22 servers have one level-1 unit: `burkinafaso`, `cameroun`, `demo`, `ethiopia`, `guinee`, `madagascar`, `mali`, `mauritanie`, `mozambique`, `niger`, `nigeria`, `rca`, `rdc`, `sierraleone`, `somalia`, `somaliland`, `tanzania`, `tchad`, `uganda`, `zambia`. The other two are the table above.
- Every account's capture and data-view org units are a single level-1 unit: the server's only one, or on `malawi` and `haiti` the one that holds the facilities (`demo`'s account has capture units only).
- Some in-scope facilities are unknown to their DHIS2: `guinee` 409 of 1,185, `nigeria` 35 of 49,473, `mali` 15, `somalia` 2, `madagascar` 1, `mozambique` 1, `rca` 1, and all 957 of `demo`, whose connection is a public play server.
- No in-scope facility is a level-1 unit. Some are level-2 units: `mozambique` 11, `somalia` 8.
- `fields=id&filter=path:like:<id>&paging=false` lists the units at or under `<id>`. On all 22 servers (2.33.6, 2.38.7, 2.39.1.2, 2.40.x, 2.41.x, 2.43.x, 2.44-SNAPSHOT) the lists under the level-1 units sum to the server's unit count, and the same request with `filter=level:eq:2` added sums to its level-2 count. The largest list is `nigeria`'s: 61,145 units, 1.25 MB. `ethiopia`'s first attempt dropped the connection and its second answered in 11 s (42,316 units).

**A root list nothing reads.** `getRootOrgUnits` (`server/dhis2/goal1_org_units_v2/get_metadata.ts:84`) fetches every level-1 unit with its children for `OrgUnitMetadata.rootOrgUnits`, which the structure route returns as `StructureDhis2OrgUnitMetadata.rootOrgUnits` (`lib/types/structure.ts:214`). No code reads the field.

## 2. The model

**Choosing the pull roots**, once per run, after classification:

1. The run reads the level-1 units, each with its id and name.
2. With one level-1 unit, that unit is the pull root, and nothing more is read.
3. With several, the run lists the ids at or under each one. A level-1 unit is a pull root when its list holds at least one in-scope facility, and is left out otherwise.
4. A run with pairs to pull and no pull root fails before any pair is fetched or integrated.

**A pull** names every pull root, with descendants.

**A split** of a pull is, for each pull root in order: one request for the root alone, without descendants, then one request for each level-2 unit under it, with descendants. Those requests cover exactly the units the pull covered, each once. The level-2 units under the pull roots are read once per run, at the first split.

**What the run records.** `run_stats` carries the pull roots and the units left out, each as an id and a name. The classification log line names them. The run detail states them when a unit was left out.

**What does not change.** A pull root the account may not view still fails every pair with DHIS2's 409, a permanent error. An in-scope facility DHIS2 does not know is under no level-1 unit: no pull returns values for it, and each pair's delete still covers it. Selectors, periods, the reduce, the integrate step and the retry rules are as they are.

**The readers.** Goal 5 has one org-unit id reader, `getOrgUnitIds(where: { level?: number; under?: string }, options)`, in place of `getOrgUnitIdsAtLevel`. `getDataValueSetsFromDHIS2` takes whether to include descendants. Goal 1 no longer fetches or returns `rootOrgUnits`.

## 3. Rulings

1. **Pull roots come from the facilities, never from the account.** The run asks for what its facilities need and DHIS2 enforces access. The 2026-10-30 fix asked for what the account could see, which made the pull narrower than the delete.
2. **A level-1 unit is left out only when DHIS2's own list shows no in-scope facility at or under it.** With one level-1 unit there is nothing to leave out, so nothing is listed: 20 of the 22 servers get no new request, and no run against them depends on a listing of the whole hierarchy.
3. **A pull root the account may not view is not worked around.** It is an access fault on the DHIS2 side, and the pair's permanent 409 names the unit.
4. **An in-scope facility DHIS2 does not know does not fail the run.** Eight of the 22 servers lack some. A run that failed on them would stop imports that work today.
5. **No pull root, with pairs to pull, fails the run.** There is nothing to name in a request, and naming a unit shown to hold no in-scope facility would return nothing while the delete still ran.
6. **A split covers exactly what its pull covered:** each pull root alone, then each level-2 unit under it. No fleet instance has a facility at level 1 today; the split is exact anyway.
7. **The listing is `fields=id`, `filter=path:like:<id>`, and `filter=level:eq:2` for the level-2 units, unpaged.** §1 records where it was checked.
8. **`run_stats` gains one optional field.** Runs recorded before it lack it, as they lack `dhis2Version`. No migration, and no cache holds the run detail.
9. **The run detail says what was left out, and says nothing when nothing was.**
10. **Nothing ships in this plan.** Releases are Tim's. `malawi`'s backfill rerun stays with [PLAN_WAIT_CLEANUP_DHIS2_ID_REPAIR.md](PLAN_WAIT_CLEANUP_DHIS2_ID_REPAIR.md).
11. **`rootOrgUnits` is deleted in a step of its own.**

## 4. Steps

### Step 1: a run pulls from its pull roots, and a split covers its pull

**Surface**

- `server/dhis2/goal5_data_value_sets/get_data_value_sets_from_dhis2.ts`
- `server/dhis2/goal5_data_value_sets/mod.ts`
- `server/worker_routines/import_hmis_data_dhis2/dispatch.ts`
- `server/worker_routines/import_hmis_data_dhis2/worker.ts`
- `lib/types/dataset_hmis_import.ts`
- `server/tests/dhis2_pull_route_test.ts`
- `server/tests/dhis2_org_unit_ids_test.ts` (new)
- `SYSTEM_06_ingestion.md`
- `SYSTEM_07_dhis2.md`

**Deliverable**

- **Goal 5.** `getOrgUnitIds(where: { level?: number; under?: string }, options)` replaces `getOrgUnitIdsAtLevel`: `fields=id`, one `filter=level:eq:<level>` when `level` is given, one `filter=path:like:<under>` when `under` is given, `paging=false`, and it returns the ids present. `getDataValueSetsFromDHIS2` takes `children: boolean` beside `orgUnits` and sends it as `children=`.
- **The choice** (`dispatch.ts`). `choosePullRoots(level1Units, facilitySet, listUnitIdsUnder)` returns `{ pullRoots, leftOut }`, each a list of `{ id, name }` in the order DHIS2 gave. With no or one level-1 unit it returns them as the pull roots and never calls `listUnitIdsUnder`. With several it calls `listUnitIdsUnder` once per unit, and a unit is a pull root when one of its ids is in `facilitySet`.
- **The split** (`dispatch.ts`). A pure function returns the split's requests from the pull root ids and the level-2 ids under each: per pull root in order, the root with `children: false`, then each level-2 unit under it with `children: true`.
- **The worker.**
  - It reads the level-1 units with goal 1's `getOrgUnitNamesAtLevel(1, …)` and chooses the pull roots with `choosePullRoots`, listing with `getOrgUnitIds({ under })`.
  - With pairs to pull and no pull root it throws before the fetch phase. The message says DHIS2 has no level-1 unit, or gives the count of level-1 units and of in-scope facilities and says none of the units holds any of them.
  - Each pull names the pull roots with `children: true`.
  - On the size cap or the timeout it runs the split's requests in order, each once and never split again, and concatenates their values. The level-2 units come from `getOrgUnitIds({ level: 2, under })` per pull root, read once per run. The `level2.length > 0` condition is gone: a split always has the root-alone request.
  - The classification log line names the pull roots and the units left out.
  - `run_stats` carries them.
- **The type.** `DatasetHmisImportRunStats` gains `orgUnits?: { pulledFrom: { id: string; name: string }[]; leftOut: { id: string; name: string }[] }`, commented as absent on runs recorded before the field existed.
- **Pure tests**, in `dhis2_pull_route_test.ts`:
  - one level-1 unit is the pull root, the lister is never called, and that holds when the unit has no in-scope facility;
  - two level-1 units where one holds every in-scope facility: that one is the pull root and the other is left out;
  - two that each hold some: both are pull roots;
  - several that hold none: no pull root, all left out;
  - a level-1 unit that is itself an in-scope facility is a pull root;
  - an in-scope facility under no listed unit changes nothing;
  - the split of one root with two level-2 units is three requests, the root without descendants first;
  - the split of a root with no level-2 unit is the root alone;
  - the split of two roots keeps the roots' order and names no unit twice.
- **Live test**, in `dhis2_org_unit_ids_test.ts`, run when `DHIS2_TEST_URL`, `DHIS2_TEST_USERNAME` and `DHIS2_TEST_PASSWORD` are set and ignored otherwise, as `dhis2_dataset_links_test.ts` does: the ids under every level-1 unit, taken together, are exactly the server's org unit ids, none twice; the level-2 ids under every level-1 unit are exactly the server's level-2 ids; and every id under a level-1 unit has that unit first in its `path`.
- **Docs.** SYSTEM_06's dispatcher bullet states the model: how the pull roots are chosen, the failed-run case, the split, the 409 on a pull root the account may not view, and `run_stats.orgUnits`. SYSTEM_07's goal table, "Data value sets" paragraph and consumer line name `getOrgUnitIds` and the `children` parameter, and its manifest claims the new test file.

**Not in this step:** the run detail (step 2); `rootOrgUnits` (step 3); anything read from `/api/me` (ruling 1); a check or a count of the facilities DHIS2 does not know (ruling 4); the repair's `backfill` exit code (§5).

**Gates:** `deno task test:files server/tests/dhis2_pull_route_test.ts server/tests/dhis2_org_unit_ids_test.ts`, and the live test once against a public play server:

```
DHIS2_TEST_URL=https://play.im.dhis2.org/stable-2-40-12 \
DHIS2_TEST_USERNAME=admin DHIS2_TEST_PASSWORD=district \
deno task test:files server/tests/dhis2_org_unit_ids_test.ts
```

**Ends with:** one commit.

### Step 2: the run detail says what the run left out

**Surface**

- `client/src/components/data/hmis/imports/dhis2_run_detail.tsx`
- `SYSTEM_06_ingestion.md`

**Deliverable**

- Under the line that states the DHIS2 version and the selector, when `runStats.orgUnits.leftOut` is not empty, one line in en, fr and pt that names the units the values were pulled from and the units left out, each as `name (id)`, and says the left-out units hold none of this instance's facilities. English: "DHIS2 has more than one top-level org unit. Values were pulled from: <pulled from>. Left out, because none of this instance's facilities is under it: <left out>."
- No line when `orgUnits` is absent or `leftOut` is empty.
- SYSTEM_06's sentence on the run detail's version line names the new line.

**Not in this step:** the run list, the import wizard, the scheduled-imports views.

**Gates:** the floor.

**Ends with:** one commit.

### Step 3: delete the root list nothing reads

**Surface**

- `server/dhis2/goal1_org_units_v2/get_metadata.ts`
- `server/dhis2/goal1_org_units_v2/types.ts`
- `server/dhis2/goal1_org_units_v2/mod.ts`
- `lib/types/structure.ts`
- `SYSTEM_07_dhis2.md`

**Deliverable**

- `getRootOrgUnits`, `Dhis2RootOrgUnit`, the response type only it uses, and the `rootOrgUnits` field of `OrgUnitMetadata` and of `StructureDhis2OrgUnitMetadata` are gone. `getOrgUnitMetadata` makes two requests.
- SYSTEM_07's goal table says `getOrgUnitMetadata` returns levels and counts.

**Not in this step:** the `_v2` suffix of the goal 1 folder; `getOrgUnitCountsByLevel`'s unpaged read. Both are SYSTEM_07 open items.

**Gates:** `git grep -n -e rootOrgUnits -e getRootOrgUnits -e Dhis2RootOrgUnit -- server lib client SYSTEM_07_dhis2.md` finds nothing.

**Ends with:** one commit. Then the plan's review, the fix, the re-review, `deno task test`, and the close.

## 5. Out of scope

- **The repair's `backfill` exit code.** `fix_dhis2_ids.ts` exits 0 on a completed run whose pairs all failed. [PLAN_WAIT_CLEANUP_DHIS2_ID_REPAIR.md](PLAN_WAIT_CLEANUP_DHIS2_ID_REPAIR.md) records it (its 2026-10-30 note) and retires the script.
- **Facilities DHIS2 does not know.** Their rows for a pair are deleted by each run of that pair and nothing replaces them. That is today's behaviour against eight servers and this plan leaves it.
- **Accounts assigned below level 1.** An account that may view every facility through several lower units, and not the level-1 unit, is refused. No fleet account is set up that way.
- **Any change on a DHIS2 server.** Neither `malawi`'s "Malawi" unit nor `haiti`'s "Water body" needs one.
- **Deploys and `malawi`'s backfill rerun.**

## 6. Log of departures

None.
