# _010_table

Data tables with rich formatting, cell styling, and automatic layout.

Table is a **Figure** (but not a Chart). Unlike Charts (Timeseries, ChartOV), Table does NOT use the pane/tier/lane grid system. See `DOC_FIGURE_ARCHITECTURE.md` for the Figure taxonomy.

## Key Exports

```typescript
const TableRenderer: Renderer<TableInputs, MeasuredTable>;

function getTableDataTransformed(d: TableData): TableDataTransformed;

function getTableDataConfigIssues(data: TableDataJson): DataConfigIssue[];
```

`TableRenderer` implements the standard renderer pattern (`measure()`, `render()`, `measureAndRender()`, `getIdealHeight()`), with shrink-to-fit autofit built into `measure()`. The JSON transform first reads the rows through the data config's `unpivot`, if it states one, then checks the data config against those rows and throws a `DataConfigError` holding every issue; `getTableDataConfigIssues` returns them without the throw (DOC_FIGURE_ARCHITECTURE.md "Data config issues").

## Inputs

```typescript
type TableInputs = FigureInputsBase & {
  figureType: "table";
  data: TableData; // TableDataJson | TableDataTransformed
  columnWidths?: "equal" | (number | "auto")[];
};
```

- **`TableDataJson`** — `{ jsonArray, jsonDataConfig }`: rows of objects plus a config naming the value column (`valueProp`), the col/row/group dimensions and each value's sample size column (`nProp`), with `labelReplacements`, per-dimension `sort`, and an optional `unpivot` that folds rows of several value columns into rows of one, so a dimension prop on its names column makes a column or row of each value column (see `DOC_FIGURE_ARCHITECTURE.md`).
- **`TableDataTransformed`** — `{ cols?, rows?, aoa }` built directly (this is what markdown tables produce). Each side names its `dimension` (and `groupDimension` when grouped) and holds its `groups`; an absent dimension is one column or row without a header.

### Column widths (`columnWidths`)

Positional, in **final (post-sort) column order**. Missing trailing entries are `"auto"`; extra entries are ignored.

- Omitted or `"equal"` — equal division (the default, unchanged forever).
- `number` — absolute width in DU, scaled by autofit's fitScale like every other authored size. All-fixed shortfall stretches proportionally to fill.
- `"auto"` — content-sized: proportional to measured natural width, with a guaranteed per-column legibility floor (padding + widest word) and a 50%-of-table cap (not applied when it is the only auto column). `measureTable` computes the autofit legibility floor (`measuredInfo.minColsWidth` and `besideColsWidth`, to which the size function adds the surrounds' width) beside this distribution, from the same per-column minimums, so shrink-to-fit and width distribution never disagree.

The floor counts every column's header label and every cell's **rendered** string (formatted or raw — the same `?? String(value)` fallback the measure itself uses) at its widest word, the widest run the measurer cannot break, measured by the measurer itself (`measureWidestWord`). So a word joined by hyphens or underscores counts at its widest part, as it wraps, a number counts whole with its minus sign, and an unbreakable token (URL, long number, NBSP-joined locale number) always triggers shrink instead of silently overlapping its neighbor. A labelled column group's columns hold its label's widest word together, across the grid lines between them, and the label is drawn in `text.colGroupHeaders`, the style it is measured in. Equal columns each take their share, auto columns split what they lack, and all-fixed columns stretch until the group's share holds it. Beside an auto column, a group of fixed columns keeps its authored widths. The row headers and the surrounds beside the body count at the width the layout gives them, read from the same measure, so a row header counts at its wrapped-phrase width, not its widest word. The floor is never less than a bottom legend needs. Guarded by the committed `tests/table_autofit_floor_test.ts`.

Markdown tables default to all-`"auto"` (`_105_markdown`).

## Styling

Two layers, both under `FigureInputsBase.style` (see `DOC_STYLE_ARCHITECTURE.md`):

- **`table.xxx`** (structural): paddings (`cellPadding`, `colHeaderPadding`, `rowHeaderPadding`), borders and grid lines, `verticalColHeaders` (`"never" | "always" | "auto"` rotation), `alignV` (uniform vertical alignment fallback for cells and row headers).
- **`content.tableCells` / `content.tableRowHeaders` / `content.tableColHeaders`** (per-element): `func` accepts a static object (uniform) or an info callback (per cell / per column). Resolvable fields: `backgroundColor`, `textColorStrategy`, `alignH`, `alignV` (+ `annotationGroup` on cells). `textColorStrategy` is optional: a contrast strategy picks against what is behind the text, its background over the figure background, and left unset a text on a background takes `base100` where that contrasts more than its text colour (`DOC_STYLE_RESOLUTION.md`, "A table text's colour"). All three blocks also take a `textFormatter`: on cells it formats the value; on row/col headers it rewrites the final header label (receives the raw label + `sampleN`, applies to item and group headers, resolved once before column widths).

```typescript
// Uniform: right-align all cells
style: { content: { tableCells: { func: { alignH: "right" } } } }

// Per column: first column left, others right; middle-align every row
style: {
  table: { alignV: "middle" },
  content: {
    tableCells: {
      func: (info) => ({ alignH: info.i_col === 0 ? "left" : "right" }),
    },
  },
}
```

Alignment defaults (today's exact rendering): cells center, row headers left, col headers center + `"bottom"` (they sit on the header axis). Col-group headers and rotated column headers ignore alignment (forced center).

## Autofit

Shrink-to-fit is on by default (`autofit: false` opts out, and the search then has one rung, scale 1): the fit search finds the largest scale at which the table's minimum comfortable width and ideal height fit the bounds, never below the legibility floor; if it still doesn't fit at the floor it renders there, and its `floorOverflowCauses` state each axis along which the floor does not fit and the room it needs there, which the measured figure names as its `"figure"` causes.

## Known limits

- A table given more height than it needs spreads the surplus evenly into its rows (`shareRowSpace`), its column headers and column group headers keeping their height, as a chart fills the height it is given. A page holds a table, as every figure whose maximum is its ideal height, to `freeform.content.figureMaxStretch` times that height (DOC_SIZING_MODEL.md); a holder or an export that gives it a fixed height gives it the whole of it, so a table of few rows there draws tall rows.

## Module Dependencies

- `_007_figure_core` — figure framework (autofit, surrounds, primitives rendering)
- `_003_figure_style` — styling system
- `_001_render_system` — rendering primitives
- `_000_utils` — utility functions
