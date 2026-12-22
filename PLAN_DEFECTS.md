# PLAN_DEFECTS: defects found and not fixed

Each entry is a defect a session found while doing other work, whose fix no plan owns (panther/protocols/PROTOCOL_ALL_PLANS.md, "A step"): the file, the line, the defect and the edit.

Severity: **High**, a wrong figure or visibly corrupted content from a common action; **Medium**, the same from an uncommon action, or a safeguard the code claims and does not have; **Low**, a minor visible fault or a code-quality fault.

Lines are of 391800dc8; wb-fastr-modules lines are of 43eeaa0.

## Easy: no plan

Each is a contained edit.

- **Low.** (Lines of db7ca9c64.) `client/src/components/_shared/collab_markdown_editor.tsx:17-18, 112`: two comments say that the slide editor's text blocks and titles are edited in it, where its one caller is the figure editor's caption fields (`_shared/figure_editor/editor_panel_text.tsx:64`). Edit: "Shared by the slide editor (text-block body + title/header fields) and the figure editor (caption fields)" is "The figure editor's caption fields are edited in it", and "used for title/header/caption fields" is "used for caption fields".

## Needs deeper thinking and review

- **High.** `lib/rollup.ts:103-113` `isRollupEligibleResultsValue`, `lib/get_fetch_config_from_po.ts:99-103`: the app applies a metric's one `valueFunc` to every value prop, so it sums the credible bounds `ppi_lwr` and `ppi_upr` of the four band metrics (`m11-01-01` to `m11-01-04`, `valueFunc: "SUM"`) wherever it sums their rows. The module says the bounds "do not add up from a finer level" (`wb-fastr-modules/m011/_band_chart.ts:6-9`), which is why it ships one metric per admin level. Two cases: a roll-up row on `m11-01-02`, `m11-01-03` or `m11-01-04`; and any of the four grouped by quarter or year, or pooled over months (nothing ties the disruptions chart to `period_id`). Effect: the band on that row is too wide, so a real deficit or surplus draws as normal. Edit, in `wb-fastr-modules` and here together: a metric names the value props that add (`observed`, `expected`); the roll-up gate and the fetch read it; a roll-up row or a pooled row leaves the others blank, and the band chart draws none there. Why a plan: a new field in `lib/types/_module_definition_github.ts` and `_metric_installed.ts` crosses all three persistence layers (stored metric JSON, Valkey prefix, stored FigureInputs), and the fetch must learn when a query pools rows coarser than the results file's period.
- **Medium.** `server/db/postgres/connection_manager.ts:18-19`: `statement_timeout` and `query_timeout` are top-level options, which the driver does not read (`vendor/postgres/src/index.js:482-486` sends `connection` and the URL's query alone; `query_timeout` is no postgres.js option at all), so the app's pool has no statement timeout, though the comment and `SYSTEM_02_persistence.md:59` say it has 5 minutes. `server/db/postgres/worker_connections.ts:44-47` passes its timeout under `connection`, which the driver does send. Why a plan: moving the 5 minutes under `connection` would cancel every dataset CSV download longer than 5 minutes, because `buildDatasetCsvResponse` (`server/routes/instance/datasets.ts:889`) reads through a cursor, which runs as one statement until its last batch (a 2 s `statement_timeout` cancelled a cursor read with 0.7 s between batches at 2.1 s). Edit: list the main-pool queries that may run past the limit, give them their own limit, then put the pool's limit under `connection`, drop `query_timeout`, and correct SYSTEM_02.
