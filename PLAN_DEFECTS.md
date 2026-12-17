# PLAN_DEFECTS: defects found and not fixed

Each line is a defect a session found while doing other work, whose fix no plan owns (panther/protocols/PROTOCOL_ALL_PLANS.md, "Findings not fixed"): the file, the line, the defect and the edit.

## Slide text

Lines are of e08a290fa.

- `lib/slide_text_offsets.ts` `slideDeleteRange`: deleting the last text before a line break or a unit's end leaves the syntax around it, which draws as text: "x **k**\ny" with `k` deleted gives `x ****`. The space kept before it is expected as a gap, which markdown trims there, so no candidate verifies and the unverified kept-syntax document applies. Edit: when the range holds no break or block structure, `expected` drops whitespace whose next kept char is past a break or in another unit.
- `lib/slide_text_offsets.ts` `slideInsertText`: a line break typed on a blockquote line goes in without the line's `>`, so the text after it leaves the quote and a span crossing the quote's lines breaks (`> q *a\n> b* c` with Enter before `q` gives `> \nq *a\n> b* c`, drawing both `*`). Edit: outside a code span, each typed line break carries the caret line's quote prefix.
- `client/src/components/products/slide_deck/slide_editor/inline_text_editor.tsx` `toggleList`, `setHeadingLevel`, `marks`: list and heading markers are read and written at the line's start, before its quote markers, though panther draws a quote's lists and headings. Bulleted list on `> a` gives `- > a`, which draws "a" twice (a list item, then a quote), Heading 1 gives `# > a`, which draws "> a", and `marks` reports neither the list of `> - a` nor the heading of `> # a`. Edit: read and write list and heading markers after the line's quote markers (`/^(?:[ \t]*>[ \t]?)*/`).
- `lib/slide_text_offsets.ts` `slideRenderMarkdown`: `EMPTY_LIST_LINE` reads no quote markers, so an empty quoted item (`> - a\n> -`) gets no placeholder and draws no bullet, where `- a\n-` draws one. Edit: the empty-item rule reads a list marker after the line's quote markers, and the fence tracking reads fences inside quotes.

## Roll-up

Lines are of e0a60e66b.

- `lib/rollup.ts:103-113` `isRollupEligibleResultsValue`, `lib/get_fetch_config_from_po.ts:99-103`: the app applies a metric's one function to every value prop, so it adds the interval bounds `ppi_lwr` and `ppi_upr` of the four band metrics (`m11-01-01` to `m11-01-04`) wherever it adds their rows. The module says the bounds "do not add up from a finer level" (`wb-fastr-modules/m011/_band_chart.ts:6-9`), which is why it ships one metric per admin level. Two cases: a roll-up row on `m11-01-02`, `m11-01-03` or `m11-01-04`, and any of the four grouped by quarter or year, or pooled over months. Effect: the band on that row is too wide, so a real deficit or surplus draws as normal. Edit, in `wb-fastr-modules` and here together: a metric names the value props that add (`observed`, `expected`); the roll-up gate and the fetch read it; a roll-up row or a pooled row leaves the others blank.

## Import runs

Lines are of 02dd14d18, found by PLAN_CALLOUT_ACTIONS step 2.

- `client/src/components/data/hmis/imports/dhis2_run_detail.tsx:355-366`, `data/hmis/imports/csv_run_detail.tsx:142-153`, `data/hfa/imports/run_detail.tsx:86-97`, `data/iceh/imports/run_detail.tsx:82-93` (all under `client/src/components/`): the same "Run error" callout (`intent="danger"`, the title's `t3` in three languages, `p.run.error` in a `wrap-break-word` element) is written four times. Edit: a `RunErrorCallout` taking `error: string` in `client/src/components/data/_shared/`, exported from its `mod.ts` (SYSTEM_06's manifest already claims the folder), which the four render inside their `<Show when={p.run.error}>`.

## Slide AI and overflow

Lines are of 19ec5328a, found by testing the copilot's slides against about twenty overflow cases (2026-11-24). What overflows and how panther reports it is panther's `PLAN_30_OVERFLOW_REPORTING.md`; these are the app's.

- `client/src/components/products/copilot/slide_ai/`: a slide created and the deck outline read in the same parallel batch of tool calls gave an outline without the new slide (78 slides; the slide read found it after). Edit: find whether the outline reads a cache the write has not yet updated, and make a write visible to every read that starts after it.
- `client/src/components/products/copilot/slide_ai/`: one update of a figure's footnote was refused with "expected object, received string at patch", and the same call succeeded when retried. Edit: reproduce with the logged call; if the model sent `patch` as a JSON string, the tool's description says it is an object, or the parse takes the string form.
- `client/src/components/products/copilot/slide_ai/`: overflow is learnt only by writing a slide to the deck. Edit: the slide tools take a check that measures a slide without writing it, or the description says that `show_draft_slide_to_user` does, once it is tested.

## Database connections

Lines are of eac393aea, found by running a streamed data download against the dev database (2026-12-10).

- `vendor/postgres/src/connection.js:881-888`: a `COPY ... TO STDOUT` read through `.readable()` leaves its connection unable to answer the next query. `CopyData` pauses the socket when the stream's buffer is full, and `CopyDone` ends the stream without resuming it, so the socket, a `net.Socket` (line 132), stays paused: its one resume is the stream's `read()` at line 854, which nothing calls once the stream has ended. Run on a pool of one connection: one 4 MB COPY read to its end, then `SELECT 1` unanswered after 5 s. A client that drops such a download leaves the COPY running in Postgres. Nothing in `server/`, `lib/` or `client/src/` calls `.readable()`.
- `server/db/postgres/connection_manager.ts:18-19`: `statement_timeout` and `query_timeout` are top-level options, which the driver does not send to the server (`vendor/postgres/src/index.js:482-486` sends `connection` and the URL's query alone), so the app's pool has no statement timeout: `SHOW statement_timeout` on it returns `0`. `server/db/postgres/worker_connections.ts:44-47` passes a statement timeout under `connection`, which the driver does send.
