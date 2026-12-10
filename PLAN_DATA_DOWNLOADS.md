# PLAN_DATA_DOWNLOADS: every imported data store downloads from the Data page

A user who may read the instance's data downloads each store of imported data from the page that shows it: the HMIS, HFA and ICEH datasets, the two facilities tables, population, the HFA weights and the four dictionaries. Six of these stores download today and five do not (§1). Written out on 2026-12-10 from a design Tim agreed in conversation that day (§3). Line numbers are of eac393aea. What §1.4 reports was run that day on the dev database.

**Next step: Do 3.**

Branch: `main`. Repos: this one. Read first: [CLAUDE.md](CLAUDE.md), [SYSTEMS.md](SYSTEMS.md), [SYSTEM_01_api_contract.md](SYSTEM_01_api_contract.md) "Off-registry endpoints: the complete inventory", [SYSTEM_05_facilities_indicators.md](SYSTEM_05_facilities_indicators.md), [SYSTEM_06_ingestion.md](SYSTEM_06_ingestion.md), [SYSTEM_18_permissions.md](SYSTEM_18_permissions.md), [PROTOCOL_APP_ROUTES.md](PROTOCOL_APP_ROUTES.md), [PROTOCOL_APP_UI_CONVENTIONS.md](PROTOCOL_APP_UI_CONVENTIONS.md).

## §0 How to work this plan

The instruction is "Do the next step of PLAN_DATA_DOWNLOADS.md." Branch, floor, conditional gates, reading order and the review cadence are [PROTOCOL_APP_PLANS.md](PROTOCOL_APP_PLANS.md) and [panther/protocols/PROTOCOL_ALL_PLANS.md](panther/protocols/PROTOCOL_ALL_PLANS.md). Every step is this repo. The log is §6. The last step is 3.

### The kinds of statement in this file

- Unmarked text in §1 was read in the code, or run, on 2026-12-10 by the agent that wrote this file. Where the code has moved, the code wins.
- **[TIM]**: Tim's words, quoted as typed.
- **_(proposed)_**: written by the agent that wrote this file and not heard from Tim. It stands unless Tim overrules it before the step that depends on it.

### Vocabulary

- **store**: one kind of imported data the instance holds, as §2.1 lists them.
- **dataset export**: the server route that streams a dataset's rows as CSV (§2.2).
- **browser-built download**: a CSV the browser builds from a read the page already makes.
- **the configure-only Show**: a `<Show when={can("can_configure_data")}>` that wraps a page's admin controls.

### Rules peculiar to this plan

- A test that needs rows builds them in a throwaway database with `withSchemaDb` ([route_app.ts:149](server/tests/_harness/route_app.ts#L149)). The dev database holds no HFA and no ICEH rows (§1.4).
- A browser-built download's rows are built by a pure function in `lib/`, so that a test in `server/tests/` holds its columns. _(proposed)_

## §1 The problem

### 1.1 The stores that download today

| Store           | Button                                                                                                                                            | Built by                                                                                                                                               | Columns                                                                                                                                                                                      |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| HMIS facilities | [facilities.tsx:193-203](client/src/components/data/facilities/facilities.tsx#L193-L203)                                                          | raw route [structure.ts:602-629](server/routes/instance/structure.ts#L602-L629) over `getStructureItems`                                               | `facility_id`, `admin_area_1` to the family's admin depth, the enabled optional columns ([structure.ts:126-133](server/db/instance/structure.ts#L126-L133))                                  |
| HFA facilities  | the same button, `family` `hfa`                                                                                                                   | the same route                                                                                                                                         | the same, for the HFA registry                                                                                                                                                               |
| HFA weights     | [hfa_weights.tsx:92-100](client/src/components/data/hfa/hfa_weights.tsx#L92-L100)                                                                 | raw route [structure.ts:576-599](server/routes/instance/structure.ts#L576-L599)                                                                        | `facility_id`, one weight column per time point, `<label> stratum` where the time point has strata ([hfa_facility_weights.ts:125-150](server/db/instance/hfa_facility_weights.ts#L125-L150)) |
| Population      | [manager.tsx:78-86](client/src/components/data/hmis/population/manager.tsx#L78-L86)                                                               | raw route [population.ts:112-141](server/routes/instance/population.ts#L112-L141)                                                                      | `admin_area_1` to the population level, `year`, `population_type`, `count` ([population.ts:117-120](server/routes/instance/population.ts#L117-L120))                                         |
| HMIS indicators | menu entry [manager.tsx:292-296](client/src/components/data/hmis/indicators/manager.tsx#L292-L296), inside the configure-only Show (line 681)     | the browser, `handleDownloadCsv` ([manager.tsx:146-185](client/src/components/data/hmis/indicators/manager.tsx#L146-L185)), file `indicators.csv`      | `INDICATOR_DOWNLOAD_FILE_COLUMNS` ([indicators.ts:31-45](lib/types/indicators.ts#L31-L45))                                                                                                   |
| HFA indicators  | menu entry [manager.tsx:1272-1281](client/src/components/data/hfa/indicators/manager.tsx#L1272-L1281), inside the configure-only Show (line 1419) | the browser, `handleDownloadXlsx` ([manager.tsx:742-777](client/src/components/data/hfa/indicators/manager.tsx#L742-L777)), file `hfa_indicators.xlsx` | the import workbook's sheets ([xlsx_workbook.ts:35-45](client/src/components/data/hfa/indicators/xlsx_workbook.ts#L35-L45))                                                                  |

Three things are wrong with them.

- The facilities read has no `ORDER BY` ([structure.ts:137-139](server/db/instance/structure.ts#L137-L139)), so the download's row order, and which rows the page's limited read holds ([structure.ts:93](server/routes/instance/structure.ts#L93)), are whatever Postgres returns.
- The two dictionary downloads are offered only to a holder of `can_configure_data`, while the reads they are built from are `can_view_data` ([indicators.ts:55-58](lib/api-routes/instance/indicators.ts#L55-L58), [hfa_indicators.ts:316-319](lib/api-routes/instance/hfa_indicators.ts#L316-L319), [366-369](lib/api-routes/instance/hfa_indicators.ts#L366-L369), [379-382](lib/api-routes/instance/hfa_indicators.ts#L379-L382)).
- The HMIS dictionary names an indicator's id `indicator_id` ([indicators.ts:32](lib/types/indicators.ts#L32)), and the run extract names it `indicator_common_id` ([hmis.ts:338-340](server/runs/capture_inputs/hmis.ts#L338-L340)). Nothing reads the dictionary file back ([indicators.ts:29-30](lib/types/indicators.ts#L29-L30)).

### 1.2 The stores that do not download

- **HMIS data** (`dataset_hmis`, [_main_database.sql:644](server/db/instance/_main_database.sql#L644)). The page's heading bar holds only admin controls, all inside the configure-only Show ([dataset.tsx:300-334](client/src/components/data/hmis/dataset/dataset.tsx#L300-L334)). The table holds tens of millions of rows on a large instance ([dataset_hmis.ts:332-333](server/db/instance/dataset_hmis.ts#L332-L333)).
- **HFA data** (`hfa_data`, [_main_database.sql:808](server/db/instance/_main_database.sql#L808)). The heading bar has no children ([dataset.tsx:50-63](client/src/components/data/hfa/dataset/dataset.tsx#L50-L63)).
- **HFA variables** (`hfa_variables` and `hfa_variable_values`, [_main_database.sql:782](server/db/instance/_main_database.sql#L782), [794](server/db/instance/_main_database.sql#L794)). The HFA data page lists them in a table whose toolbar holds a search box alone ([dataset_items_holder.tsx:168-176](client/src/components/data/hfa/dataset/dataset_items_holder.tsx#L168-L176)). The page's own rows join each variable's values into one string ([dataset_hfa.ts:150-162](server/db/instance/dataset_hfa.ts#L150-L162)). `getHfaDictionaryForValidation` returns the variables and the values apart ([hfa_indicators.ts:1491-1510](server/db/instance/hfa_indicators.ts#L1491-L1510)), is `can_view_data` ([hfa_indicators.ts:413-416](lib/api-routes/instance/hfa_indicators.ts#L413-L416)), and has a cached client read, `getHfaDictionaryFromCacheOrFetch` ([t2_datasets.ts:194-206](client/src/state/instance/t2_datasets.ts#L194-L206)).
- **ICEH data** (`iceh_data`, [_main_database.sql:1081](server/db/instance/_main_database.sql#L1081)). The page already reads every row through the cached `getDatasetIcehDisplayInfoFromCacheOrFetch` ([dataset_items_holder.tsx:41](client/src/components/data/iceh/dataset/dataset_items_holder.tsx#L41)), a `can_view_data` read ([iceh.ts:20-23](lib/api-routes/instance/iceh.ts#L20-L23)). The heading bar has no children ([dataset.tsx:64-77](client/src/components/data/iceh/dataset/dataset.tsx#L64-L77)).
- **ICEH indicators** (`iceh_indicators`, [_main_database.sql:1072](server/db/instance/_main_database.sql#L1072)). The same read returns them in stored order ([dataset_iceh.ts:84-86](server/db/instance/dataset_iceh.ts#L84-L86)). The Indicators tab lists them in a table with no toolbar ([indicators_tab.tsx:45-55](client/src/components/data/iceh/dataset/indicators_tab.tsx#L45-L55)).

### 1.3 What each value is, and what a re-import matches

- An Uploaded indicator's `data_id` is an opaque generated key, never shown ([indicators.ts:161-167](lib/types/indicators.ts#L161-L167)). The HMIS CSV import pre-selects a file value that equals an indicator's id ([dataset_hmis_import.ts:54-59](lib/types/dataset_hmis_import.ts#L54-L59)) and matches a row on facility, indicator and period ([integrate_staged.ts:114-124](server/worker_routines/import_hmis_data_csv/integrate_staged.ts#L114-L124)). Every `data_id` in `dataset_hmis` belongs to an indicator ([indicators.ts:414-417](server/db/instance/indicators.ts#L414-L417)).
- HFA data is stored long, one row per facility, time point and variable ([stage_csv.ts:390-403](server/worker_routines/import_hfa_data_csv/stage_csv.ts#L390-L403)). The import expands a select_multiple question into one `<question>_<choice>` variable per choice ([stage_csv.ts:269-291](server/worker_routines/import_hfa_data_csv/stage_csv.ts#L269-L291)) and needs the round's XLSForm beside its CSV ([dataset_hfa_import_runs.ts:371-381](server/db/instance/dataset_hfa_import_runs.ts#L371-L381)). So no download of the stored rows is the import's format.
- ICEH re-imports only from a Retriever zip that holds `results_csv.csv` and `indicators.xlsx` ([ingest.ts:31-39](server/worker_routines/import_iceh_data/ingest.ts#L31-L39)). The run extract writes the stored columns under their stored names ([iceh.ts:44-56](server/runs/capture_inputs/iceh.ts#L44-L56)).
- The facilities download's columns are the ones the HMIS facilities import maps ([structure.ts:564-584](server/db/instance/structure.ts#L564-L584)). HFA facilities have no import of their own: the data import creates them ([hfa_facility_weights.ts:21-23](server/db/instance/hfa_facility_weights.ts#L21-L23)).
- The weights import takes one time point and the columns the user names for facility id, weight and stratum ([hfa_facility_weights.ts:159-166](server/db/instance/hfa_facility_weights.ts#L159-L166)), so each time point's columns of the wide download import as they are.
- The population download is the import's format, and the import upserts on type, level, area and year ([population.ts:683-684](server/db/instance/population.ts#L683-L684)).
- The HFA workbook is its own import's format, keyed on `indicatorId`: an import skips an id already stored ([hfa_indicators.ts:1193-1198](server/db/instance/hfa_indicators.ts#L1193-L1198)).

### 1.4 What was run

On the dev database's `main`, where `dataset_hmis` holds 3,305,730 rows and `hfa_data`, `hfa_variables`, `iceh_data` and `iceh_indicators` hold none. Each harness was a Hono app on the app's own connection manager.

- **The handler of §2.2**, without its guard and log. A full HMIS download gave 3,305,731 lines and 126,755,631 bytes, the first byte after 1 ms and the last after 2.5 s. Its rows, sorted, were the same as those of a Postgres `COPY` of the same query. A client held to 1 MB/s for 10 s had 11 MB, the query was still running in Postgres, and the process's memory had gone from 408 MB to 471 MB. Two seconds after that client was killed, Postgres ran no query on `dataset_hmis`. The HFA branch gave 200 and the header alone. An unknown family gave 404. After these the pool answered `SELECT 1` and memory stood at 814 MB. The same cursor with batches of 20,000 rows, downloaded in full six times in one process, ended at 827 MB with the pool answering. `deno check` passes on the harness.
- **A `COPY ... TO STDOUT` stream on a pooled connection fails.** Read through postgres.js `.readable()` on a pool of one connection, one 4 MB COPY was read to its end, and the next `SELECT 1` on that connection had no answer after 5 s. `CopyData` pauses the socket and `CopyDone` never resumes it ([connection.js:881-888](vendor/postgres/src/connection.js#L881-L888)). A client that killed its download of such a stream left the COPY running in Postgres five minutes later.
- **No statement timeout cuts a long read.** `SHOW statement_timeout` on the app's pool returns `0`: the option at [connection_manager.ts:18](server/db/postgres/connection_manager.ts#L18) is not sent to the server.
- **Order.** With `ORDER BY facility_id, indicator_common_id, period_id` the HMIS query ran in 4.3 s, against 0.6 s without (`EXPLAIN ANALYZE`). nginx allows 60 s between reads from the app ([users.ts:708-710](server/routes/instance/users.ts#L708-L710)), and a query that sorts before its first row sends nothing while it sorts.

## §2 The model

### 2.1 Every store, its file and its button

| Store           | File                  | Columns                                                                             | Built by                                                      | Button                                                           | Shown when                                                                                                 |
| --------------- | --------------------- | ----------------------------------------------------------------------------------- | ------------------------------------------------------------- | ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| HMIS data       | `hmis_data.csv`       | `facility_id, indicator_common_id, period_id, count`                                | the dataset export                                            | the HMIS data page's heading bar, before the configure-only Show | `instanceState.datasetsWithData.includes("hmis")`                                                          |
| HFA data        | `hfa_data.csv`        | `facility_id, time_point, variable_id, value`                                       | the dataset export                                            | the HFA data page's heading bar                                  | `instanceState.datasetsWithData.includes("hfa")`                                                           |
| HFA variables   | `hfa_variables.csv`   | `time_point, variable_id, variable_label, variable_type, value, value_label`        | the browser, from `getHfaDictionaryFromCacheOrFetch`          | the toolbar of the HFA data page's variables table               | the table is shown                                                                                         |
| ICEH data       | `iceh_data.csv`       | `iceh_indicator, year, source, strat, level, estimate, standard_error, sample_size` | the browser, from `getDatasetIcehDisplayInfoFromCacheOrFetch` | the ICEH page's heading bar                                      | `detail().dataRows > 0`                                                                                    |
| ICEH indicators | `iceh_indicators.csv` | `iceh_indicator, indicator_name, category, numerator, denominator`                  | the browser, from the Indicators tab's rows                   | the toolbar of the Indicators tab's table                        | the table is shown                                                                                         |
| HMIS facilities | as today              | as today, ordered by `facility_id`                                                  | as today                                                      | as today                                                         | as today                                                                                                   |
| HFA facilities  | as today              | as today, ordered by `facility_id`                                                  | as today                                                      | as today                                                         | as today                                                                                                   |
| HFA weights     | as today              | as today                                                                            | as today                                                      | as today                                                         | as today                                                                                                   |
| Population      | as today              | as today                                                                            | as today                                                      | as today                                                         | as today                                                                                                   |
| HMIS indicators | `indicators.csv`      | as today, with the first header `indicator_common_id`                               | as today                                                      | the indicators table's toolbar, before the configure-only Show   | the table is shown                                                                                         |
| HFA indicators  | `hfa_indicators.xlsx` | as today                                                                            | as today                                                      | the indicators table's toolbar, before the configure-only Show   | the table is shown, disabled while `hfaDataAvailable()` is false or a read the workbook needs is not ready |

- A dataset's download is in its page's heading bar. A dictionary's is in the toolbar of the table that lists it.
- **HFA variables.** One row per value of a variable, the time points in the read's order. A variable with no value has one row whose `value` and `value_label` are blank.
- **ICEH.** The rows in the read's order. A null `standard_error` or `sample_size` is a blank cell.
- Every new button is a panther `Button` with `iconName="download"` and the label `t3(TC.download)`. A dataset export's button takes `href` and `newTab`, with `?t=${Date.now()}`, as [facilities.tsx:196-200](client/src/components/data/facilities/facilities.tsx#L196-L200) does. A browser-built download's button saves with `downloadCsv(new Csv({ colHeaders, aoa }), name)`: panther's `downloadCsv` takes the `Csv` itself ([downloads.ts:9](panther/_301_util_funcs/downloads.ts#L9)), where [users.tsx:100-108](client/src/components/users/users.tsx#L100-L108) builds the same `Csv` and passes `csv.stringify()`.

### 2.2 The dataset export

One raw route in `server/routes/instance/datasets.ts`, as the facilities export is one in `structure.ts`. Its response is built by an exported function that takes the connection, as `buildGeoJsonLevelResponse` is for its test ([geojson_maps.ts:235](server/routes/instance/geojson_maps.ts#L235)). _(proposed)_ The function's body is the code §1.4 ran.

```ts
// A cursor, not a COPY stream: a `COPY ... TO STDOUT` read through
// postgres.js `.readable()` leaves its pooled connection unable to answer
// the next query.
export function buildDatasetCsvResponse(
  mainDb: Sql,
  family: "hmis" | "hfa",
): Response {
  const query = family === "hmis"
    ? mainDb<Record<string, string | number>[]>`
      SELECT d.facility_id, i.indicator_common_id, d.period_id, d.count
      FROM dataset_hmis d
      JOIN indicators i ON i.data_id = d.data_id
    `
    : mainDb<Record<string, string | number>[]>`
      SELECT facility_id, time_point, variable_id, value FROM hfa_data
    `;
  const header = family === "hmis"
    ? "facility_id,indicator_common_id,period_id,count\n"
    : "facility_id,time_point,variable_id,value\n";
  const batches = query.cursor(10_000)[Symbol.asyncIterator]();
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(encoder.encode(header));
    },
    async pull(controller) {
      const { done, value } = await batches.next();
      if (done) {
        controller.close();
        return;
      }
      controller.enqueue(
        encoder.encode(
          value
            .map((row) =>
              Object.values(row).map((cell) => csvCell(String(cell))).join(
                ",",
              ) + "\n"
            )
            .join(""),
        ),
      );
    },
    async cancel() {
      await batches.return?.();
    },
  });
  return new Response(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${family}_data.csv"`,
    },
  });
}

routesDatasets.get(
  "/datasets/:family/export/csv",
  requirePermission("can_view_data"),
  log("exportDatasetCsv"),
  (c) => {
    const family = c.req.param("family");
    if (family !== "hmis" && family !== "hfa") {
      return c.notFound();
    }
    return buildDatasetCsvResponse(c.var.mainDb, family);
  },
);
```

`csvCell` is lib's ([utils.ts:53-55](lib/utils.ts#L53-L55)), which the population export uses ([population.ts:131-133](server/routes/instance/population.ts#L131-L133)). `c.var.mainDb` is the app's pool ([guards.ts:42-44](server/auth/guards.ts#L42-L44)).

## §3 Rulings

[TIM, 2026-12-10], to the design these restate: "good, yes. i agree with this".

1. Each store's file, columns, button and condition are §2.1's.
2. HMIS data carries `indicator_common_id` and never `data_id`.
3. HFA data downloads as it is stored, long. It is not the import's format.
4. The HMIS and HFA datasets are streamed by the one route of §2.2, from a cursor on the app's pool, in no stated order. Nothing reads a `COPY ... TO STDOUT` stream through postgres.js `.readable()`.
5. HFA variables, ICEH data and ICEH indicators are browser-built downloads.
6. The two dictionary downloads are offered to every holder of `can_view_data`.
7. The HMIS dictionary's first header is `indicator_common_id`.
8. The facilities read is ordered by `facility_id`.
9. The columns of the facilities, weights, population and both dictionary downloads are otherwise unchanged.

[TIM, 2026-12-10], at the plan's review, choosing "datasetsWithData (Recommended)" and "Also disable (Recommended)". §2.1's conditions above are rewritten to these.

10. The HMIS and HFA data Downloads show while `instanceState.datasetsWithData` holds the family, the flag behind the Data page's "has data", because a delete of every HMIS row mints a version, so `hmisNVersions > 0` offered a header-only file once the rows were gone.
11. The HFA dictionary's Download is disabled while `hfaDataAvailable()` is false or any read the workbook needs is not ready, because the handler returned without a word on a click while a read was loading or had failed. Its tooltip stays keyed on `hfaDataAvailable()`.

## §4 Steps

The split into steps, and each test file's name, are _(proposed)_.

### Step 0: ground (not code)

- **Surface.** This file.
- **Deliverable.** Each step's Surface, written from the code as it then is: every file the step's Deliverable reaches, with its callers, tests, manifests and SYSTEM prose. A file, a line or a claim about the code that this file has wrong is corrected in place. Where the code no longer admits a ruling or a Deliverable, the step stops with the question for Tim.
- **Not in this step.** Any change outside this file.
- **Gates.** A reviewer who derives a step's Surface from the step's Deliverable and the code finds no file missing and none surplus.
- **Ends with.** One commit.

### Step 1: the dataset export and its two buttons

- **Surface.**
  - `server/routes/instance/datasets.ts`: `buildDatasetCsvResponse` and the route on `routesDatasets`, which [main.ts:170](main.ts#L170) already mounts. Its imports gain `requirePermission` from `../../auth/guards.ts` and `csvCell` in the `lib` import (lines 62-69). `Sql` (line 2) and `log` (line 53) are imported already.
  - `client/src/components/data/hmis/dataset/dataset.tsx`: the button in the heading bar, before the configure-only Show (line 300). Its imports gain `TC` in the `lib` import (lines 1-7) and `_SERVER_HOST` beside `serverActions` from `~/server_actions` (line 32).
  - `client/src/components/data/hfa/dataset/dataset.tsx`: the heading bar (lines 50-63, self-closing today) takes the button as its child, shown while `instanceState.datasetsWithData` holds `hfa`. Its imports gain `TC` in the `lib` import (line 1) and `_SERVER_HOST` from `~/server_actions`.
  - `server/tests/permission_matrix_test.ts`: the entry in `rawEndpoints` (lines 617-640), probed at `/datasets/x/export/csv` as the facilities CSV is probed with the family `x`, so an admitted caller gets the handler's 404 and no persona streams the dev database's rows. `mainApp` already mounts `routesDatasets` (line 832).
  - `server/tests/dataset_export_csv_test.ts`, new. Its database comes from `withSchemaDb`, whose pool holds two connections ([route_app.ts:163](server/tests/_harness/route_app.ts#L163)), so the gate's "same connection" is one taken with `db.reserve()`, whose `ReservedSql` is a `Sql` ([index.d.ts:724](vendor/postgres/types/index.d.ts#L724)), and the harness is unchanged.
  - `SYSTEM_06_ingestion.md`: the `globs` entry for the new test, in sorted place after `server/tests/csv_stream_reader_test.ts` (line 48); the Client section's prose on the HMIS and HFA data pages (lines 146-149); the Open item at line 175, whose citations `data/hmis/dataset/dataset.tsx:88-116` and `110-113` name an effect now at 96-124 and its `setVizConfig` at 118-121, and which the import of `TC` moves one line further.
  - `SYSTEM_01_api_contract.md`: a row for `routes/instance/datasets.ts` (1 route), owner S6, in "Off-registry endpoints: the complete inventory" (lines 151-166); and line 225's Open item, whose list of the mixed files gains `datasets.ts`'s one CSV route.
  - `SYSTEM_17_logging.md`: line 39's count of `log()` call sites, 230 in the code (the line says 216), 231 with the route's `log("exportDatasetCsv")`.
  - `SYSTEM_18_permissions.md` is unchanged: line 151's "the data-file downloads", opened by `can_view_data`, already covers the route.
- **Deliverable.**
  - `GET /datasets/:family/export/csv` and `buildDatasetCsvResponse` as §2.2 has them, the comment included.
  - The HMIS and HFA data pages' buttons as §2.1 has them.
  - `server/tests/permission_matrix_test.ts` lists the route with the guard `can_view_data`, beside the other CSV routes (lines 617-640).
  - SYSTEM_01's off-registry inventory names the route. SYSTEM_06 says that the HMIS and HFA data pages download their rows, with the columns and the reason for the cursor. SYSTEM_18's line on what `can_view_data` opens covers the route.
- **Not in this step.** The ICEH download, which is browser-built (step 2). An order for the rows. A registry entry for the route: a file download is not an envelope.
- **Gates.** `server/tests/dataset_export_csv_test.ts`, new, calls `buildDatasetCsvResponse` on a throwaway database and holds each of these:
  - the HMIS header and one line per `dataset_hmis` row;
  - an Uploaded indicator's rows carry its `indicator_common_id`, and its `data_id` appears nowhere in the file;
  - the HFA header, and a `value` that holds a comma, a double quote and a line break reads back unchanged through a CSV parser;
  - an empty table gives the header alone;
  - more rows than one batch arrive complete;
  - after a read cancelled part-way, the same connection answers the next query.
- **Ends with.** One commit.

### Step 2: the three browser-built downloads

- **Surface.**
  - `lib/types/hfa_types.ts`: the HFA variables function, beside `HfaDictionaryForValidation` (line 178). `lib/types/mod.ts` exports the file with `export *` (line 17) and is unchanged.
  - `lib/types/dataset_iceh.ts`: the ICEH data and ICEH indicators functions, beside `IcehIndicator` (line 7) and `IcehDataRow` (line 16). `lib/types/mod.ts` exports the file with `export *` (line 8) and is unchanged.
  - `client/src/components/data/hfa/dataset/dataset_items_holder.tsx`: the button in the variables table's toolbar (lines 168-176), inside `DatasetDisplayPresentation` (line 72), which holds no cache hash today, so the click reads `getHfaDictionaryFromCacheOrFetch` ([t2_datasets.ts:194](client/src/state/instance/t2_datasets.ts#L194)) with the hash passed down from `DatasetItemsHolder`'s `cacheHash` prop. Its imports gain `Button`, `Csv`, `downloadCsv` and `openAlert` from `panther`, `TC` and the function from `lib`, and `getHfaDictionaryFromCacheOrFetch` beside `getDatasetHfaDisplayInfoFromCacheOrFetch` from `~/state/instance/t2_datasets` (line 14).
  - `client/src/components/data/iceh/dataset/dataset.tsx`: the heading bar (lines 64-77, self-closing today) takes the button as its child, shown while `detail()` holds `dataRows > 0`, the click reading `getDatasetIcehDisplayInfoFromCacheOrFetch(instanceState.icehCacheHash)` ([t2_datasets.ts:159](client/src/state/instance/t2_datasets.ts#L159)). Its imports gain `Csv`, `downloadCsv` and `openAlert` from `panther`, `TC` and the function from `lib`, and `getDatasetIcehDisplayInfoFromCacheOrFetch` from `~/state/instance/t2_datasets`.
  - `client/src/components/data/iceh/dataset/indicators_tab.tsx`: the table (lines 45-55) gains a `toolbar` whose child is the button, built from `p.indicators`. Its imports gain `Button`, `Csv` and `downloadCsv` from `panther`, `TC` and the function from `lib`.
  - `server/tests/data_download_rows_test.ts`, new.
  - `SYSTEM_06_ingestion.md`: the `globs` entry for the new test, in sorted place after `server/tests/csv_stream_reader_test.ts`; the Client section's prose on the HFA data page and the ICEH page (lines 142-153).
- **Deliverable.**
  - Three pure functions in `lib/`, each beside the type it reads (`HfaDictionaryForValidation` in `lib/types/hfa_types.ts`, `IcehDataRow` and `IcehIndicator` in `lib/types/dataset_iceh.ts`), each returning the `colHeaders` and `aoa` of §2.1's file.
  - The three buttons as §2.1 has them. The HFA variables button and the ICEH data button read through the cached reads §2.1 names when clicked, and show a failed read's error.
  - SYSTEM_06 says that the HFA data page downloads its variables and that the ICEH page downloads its data and its indicators, with the columns.
- **Not in this step.** A server route for any of the three. The Stratifiers tab, which lists no store.
- **Gates.** `server/tests/data_download_rows_test.ts`, new, holds each function's headers and rows from a fixture: the HFA variable with no value, the order of time points and of values, a null ICEH cell as a blank, the ICEH indicators in the order given.
- **Ends with.** One commit.

### Step 3: the downloads that exist

- **Surface.**
  - `server/db/instance/structure.ts`: the `ORDER BY` in `getStructureItems`' read (lines 137-139), before `limitClause` (line 136). Its two callers, [structure.ts:93](server/routes/instance/structure.ts#L93) and [613](server/routes/instance/structure.ts#L613), are unchanged.
  - `client/src/state/instance/t2_structure.ts`: the cache name `instance_structure_items` (line 21) becomes `instance_structure_items_v2`. The cache keeps the limited read in IndexedDB ([reactive_cache.ts:113-115](client/src/state/_infra/reactive_cache.ts#L113-L115)) under a version of family, structure stamp and schema hash (lines 23-24), none of which the `ORDER BY` moves, so without the rename a browser keeps the unordered rows it stored, for the facilities page and the HFA import wizard's level-1 prefill ([wizard.tsx:119](client/src/components/data/hfa/imports/wizard.tsx#L119)), until the structure stamp moves.
  - `lib/types/indicators.ts`: `INDICATOR_DOWNLOAD_FILE_COLUMNS` (lines 31-45) and the comment above it (lines 22-30), and `hmisIndicatorsCsvTable`, the dictionary's rows, moved from the manager's `handleDownloadCsv` ([manager.tsx:146-185](client/src/components/data/hmis/indicators/manager.tsx#L146-L185)), which already writes `indicator_common_id` first.
  - `client/src/components/data/hmis/indicators/manager.tsx`: the toolbar's `children` (lines 680-710) take the button before the configure-only Show (line 681), saving `hmisIndicatorsCsvTable(p.indicators)` with `downloadCsv`; `handleDownloadCsv` and `IndicatorsTable`'s `handleDownloadCsv` prop go; `otherActionItems` (lines 287-307) loses the entry (lines 292-296) and `onDownload`, and its comment (lines 285-286) loses "the dictionary download"; `otherActions` (lines 394-398) loses `onDownload`. `Button`, `t3` and `TC` are imported already.
  - `client/src/components/data/hfa/indicators/manager.tsx`: the toolbar's `children` (lines 1418-1495) take the button before the configure-only Show (line 1419), calling `handleDownloadXlsx` (lines 742-777), disabled while `hfaDataAvailable()` (line 312) is false or a read the workbook needs is not ready, both read from a `workbookInputs` memo that the handler saves from; `otherActions` (lines 1240-1292) loses the entry (lines 1272-1281). `Button`, `t3` and `TC` are imported already.
  - `client/src/onboarding/tours.ts`: the HFA indicators tour's toolbar step (lines 2365-2384), whose body says, in each language, that the menu at the end downloads the indicators as an Excel file; the reader's text of its table step, which names no Download, and the comment above the tour, which says a reader sees the list only.
  - `server/tests/structure_items_order_test.ts`, new: the order, on `withSchemaDb`.
  - `server/tests/indicator_download_columns_test.ts`, new: the first header, and the rows `hmisIndicatorsCsvTable` builds.
  - `SYSTEM_05_facilities_indicators.md`: the `globs` entries for the two new tests, `indicator_download_columns_test.ts` after `indicator_dhis2_id_check_test.ts` and `structure_items_order_test.ts` after `indicator_schema_test.ts` (line 85); line 164's sentence on the dictionary download, which lists the columns from `indicator_id`; line 166's sentence that puts the dictionary download in the overflow menu, global admins only; line 291's list of what the manager's toolbar carries; line 294's "the first rows of `getStructureItems`", which gains the order; line 296's Permissions item, which says who may download each dictionary; line 287's T2 caches item, which names the facilities cache `instance_structure_items_v2` and why it was renamed, as it does for `instance_indicators_v8`.
- **Deliverable.**
  - `getStructureItems` reads `ORDER BY facility_id`, before its limit ([structure.ts:137-139](server/db/instance/structure.ts#L137-L139)).
  - `INDICATOR_DOWNLOAD_FILE_COLUMNS` starts with `indicator_common_id`, and the comment above it and SYSTEM_05's sentence on the dictionary download say so.
  - The HMIS dictionary's Download is a button in the indicators table's toolbar, before the configure-only Show. `otherActionItems` loses its Download entry and its `onDownload` parameter.
  - The HFA dictionary's "Download Excel" is a button in the indicators table's toolbar, before the configure-only Show, disabled while `hfaDataAvailable()` is false. The menu loses the entry.
  - SYSTEM_05 says who may download each dictionary.
- **Not in this step.** Any other column of any download. The HFA weights and population downloads. `hfa_facility_sources`.
- **Gates.** A test on a throwaway database holds `getStructureItems`' order, with and without a limit, for facilities inserted out of order. A test fails when the first of `INDICATOR_DOWNLOAD_FILE_COLUMNS` is not `indicator_common_id`.
- **Ends with.** One commit. The plan's review, fix and close follow as the protocol says.

## §5 Out of scope

- A download of HFA data in the import's wide shape.
- `hfa_facility_sources` in the HFA facilities download.
- An order for the dataset export's rows, and its compression.
- The vendored driver's COPY stream and the pool's absent statement timeout, which are lines of [PLAN_DEFECTS.md](PLAN_DEFECTS.md).
- The GeoJSON, asset, results-package and figure downloads.

## §6 Log

- Step 1: built `buildDatasetCsvResponse`'s `cancel` to wait for a batch still being fetched (`fetching`, set by `pull`) before `batches.return?.()`, instead of §2.2's bare `batches.return?.()`, because postgres.js closes a cursor through the resolver of the batch it last delivered: a cancel while the next batch is in flight calls a spent resolver, and that batch then suspends the portal on one nobody calls, so the connection never answers again. With §2.2's body the step's gate failed ("no answer 5 s after a cancel at chunk 1"); the §1.4 run cancelled only from a slow client, whose stream holds a batch and fetches none.
- Step 2: built the HFA variables and ICEH data buttons on panther's `createButtonAction`, with `state={action.state()}`, instead of a click handler that calls `openAlert`, because PROTOCOL_APP_UI_CONVENTIONS.md has async buttons pass `state={action.state()}`, and the action shows a failed read's error in an alert, shows the button loading and drops a click while the read runs. Their files import `createButtonAction` in place of `openAlert`.
- Review fix: the cancel test reads through its own pool of one connection, ended with a timeout, instead of `db.reserve()`, because a connection left hanging by the cancel held the harness pool's end forever, so a regression hung the run instead of failing it.
- Review fix: built the HMIS dictionary's rows in `lib/`'s `hmisIndicatorsCsvTable`, saved through panther's `Csv` and `downloadCsv`, instead of leaving them in the manager's `handleDownloadCsv` as step 3 said, because §0's rule builds a browser-built download's rows in `lib/` so that a test holds them. The file quotes a cell only where it needs to, where the manager quoted every cell; each cell reads back the same.
