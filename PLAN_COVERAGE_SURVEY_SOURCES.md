# PLAN_COVERAGE_SURVEY_SOURCES: each survey point on a coverage chart names the survey it comes from

**Next step: Write out.**

Found on 2026-12-17 while reviewing Claire Boulange's email of 2026-12-16 ("platform requests from the FASTR wish list", her request 3 of 4). Line numbers are of commit `da72132c9` in this repo and `43eeaa0` in `wb-fastr-modules`. It follows no plan, and may touch code that PLAN_03_FIGURE_CONFIG step 7 rewrites.

## The issue

Claire's words: "Claire List tab, my row from 23 October: 'Add labels for coverage estimate data sources for earlier years.' The module side is done: since PR #46 the coverage module saves which survey each survey point comes from, for example DHS 2016 or MICS 2019. Nothing shows it yet. Could the coverage charts show it on the survey points, as a label or in the tooltip?"

## Known

- m006 declares `survey_raw_source` and `survey_raw_source_detail` as nullable `TEXT` on all three coverage results objects: `wb-fastr-modules/m006/_results_objects.ts:14-15`, `:29-30`, `:44-45`.
- Modules PR #46 (merged 2026-12-10) keeps both columns in the saved national, admin2 and admin3 files. Its Haiti test: every row with a survey value carries its source, e.g. `dhs` and `HT2016DHS`; rows without a survey value have none.
- m005 normalises the source before m006 receives it: DHS variants to `dhs`, MICS to `mics`, UNWPP to `unwpp`, any other lowercased (`wb-fastr-modules/m005/script.R:364-372`). The `source` values in `survey_data_unified.csv` are "DHS National", "DHS Sub-national", "DHS", "MICS", "MICS Sub-national", "SLHDS", "UN IGME", "UNICEF Other", "UNWPP" and "WUENIC".
- Two metrics share each sub-national coverage results object: m6-02-01 and m6-02-02 read `M6_coverage_estimation_admin2.csv`, m6-03-01 and m6-03-02 read `M6_coverage_estimation_admin3.csv`; m6-01-01 reads the national file (`wb-fastr-modules/m006/_metrics/*.ts`, `resultsObjectId`). m6-01-01 aggregates with `AVG` and requires `indicator_common_id` and `year` (`m6-01-01.ts:69`, `:98`).
- The coverage chart mode applies to m4-01-01, m6-01-01, m6-02-01 and m6-03-01 (`lib/special_chart_metrics.ts:14`).
- The coverage style labels only the last plotted point of each series with its value (`client/src/generate_visualization/get_style_from_po/_2_coverage.ts:41-49`) and colours series by the label prefix "Survey" or "Projected" (`:66-92`).
- Panther's per-point info carries the series, pane, tier and lane members, the value index and every series' values (`panther/_001_render_system/chart_info_types.ts:12-48`). Panther figures have no hover tooltip, and slides, PDF and PPTX cannot show one.
- A figure read returns aggregated value props and grouping dimensions only: a fetch config's values are `{ prop, func }` with `func` one of `SUM`, `AVG`, `COUNT`, `MIN`, `MAX`, `identity`, plus `groupBys` (`lib/types/presentation_objects.ts:564`). No disaggregation option names a survey source (`lib/types/disaggregation_options.ts:1-33`), so the two columns never reach a figure's rows.
- A stored figure renders only from the rows frozen in its bundle; it reads new rows only when it is re-resolved, e.g. by its stale badge's update (SYSTEM_10 "The four invariants", "The captured pair and staleness").
- The figure-row Valkey payloads are versioned by `PO_CACHE_VERSION = "34"` (`server/routes/caches/visualizations.ts:126`).
- PLAN_03_FIGURE_CONFIG's next step is 7, the cutover, which rewrites the fetch config's derivation (`lib/figure_config/derive.ts:159`, `figureFetchConfig`) among much else.

## Not checked

- That every reader of a figure's rows accepts a text column it does not know: the data download, the Explore grid, the copilot's `get_metric_data` formatting, `jsonArrayItemSchema` in the bundle schema, `assertBundleRenders`, the roll-up query, and the unpivot (`lib/figure_unpivot.ts`).
- That the year a survey point is plotted at is the survey's own year (the year inside `survey_raw_source_detail`) for every survey.
- Which source values reach m006's outputs in practice, beyond `dhs`.
- Whether PLAN_03 step 7 rewrites `_2_coverage.ts` or the query builder.
- Whether m4-01-01, a retired m004 metric, needs anything.

## Settled

- Item 3 of Claire's email is a plan of its own (Tim, 2026-12-17).
- No quick fixes and no overreach (Tim, 2026-12-17, on the plans for Claire's requests).

## Possible approaches

- The column is declared on the results object rather than the metric, since the source describes the file's row and two metrics share each sub-national file.
- The server adds the declared column to the query from the package manifest, so the fetch config and its cache key are unchanged; the payload's shape changes, so `PO_CACHE_VERSION` moves.
- Each group carries the column's single value, or null when the group mixes sources.
- The coverage mode labels each survey point with its source's display name ("DHS", "MICS"), the year being the point's place on the axis; the last point keeps its value label. Claire's example, "DHS 2016", adds the year.
- The modules give the source codes display names through the metric's `valueLabelReplacements`.
- Saved coverage charts show labels once re-resolved.

## Open questions

- Where the declaration lives, and how the column travels from the parquet to the bundle's rows.
- The label's text: the source's name alone, or with the survey's year.
- How the plan orders against PLAN_03_FIGURE_CONFIG step 7.
- What each reader of figure rows does with the new column.
