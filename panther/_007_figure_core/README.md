# _007_figure_core

Core visualization framework providing the foundational rendering system for all Figures (Charts, Tables and Diagrams).

## Purpose

The heart of the Panther visualization system, providing shared infrastructure for all Figure types:

- **Primitive system**: Low-level rendering instructions (points, lines, bars, areas, nodes, edges, axes, grids, figure texts, legends)
- **Renderer factory**: `defineFigureRenderer`, which makes every figure type's renderer from its measure and its `getIdealHeight`, and `renderFigure`, which paints any measured figure
- **Styling infrastructure**: Consistent style merging across all figures
- **Surrounds**: Titles, subtitles, footnotes (shared by all figures)
- **Legend**: Measurement and primitive generation for legends

**Chart-specific features** (used by ChartOV, ChartOH, Timeseries, Map and Pie; a Map and a Pie have no axes):

- Multi-pane/tier/lane layouts
- Axis systems (X/Y, categorical/continuous/period)
- Scale calculations and transformations
- Grid lines and tick marks

## Figure vs Chart

**Figure** is the abstract concept for any renderable visualization component. All Figures share common infrastructure from this module.

**Chart** is a specific type of Figure that uses a grid-based coordinate system with panes, tiers, and lanes:

- **Chart types**: ChartOV (`_010_chartov/`), ChartOH (`_010_chartoh/`), Timeseries (`_010_timeseries/`), Map (`_010_maps/`), Pie (`_010_pie/`)
- **Non-Chart Figures**: Table (`_010_table/`), Diagram (`_010_diagram/`)

See `DOC_FIGURE_ARCHITECTURE.md` for detailed taxonomy.

## Architecture: Primitives System

All figures now use a **primitives-based rendering system**:

### 1. Measure Phase

Generate primitives (pure data structures with positions, styles, content):

```typescript
const measured = ChartOVRenderer.measure(rc, bounds, inputs);
// measured.scene is the figure scene, all rendering instructions: the
// background, the body sub-scene (the body, the legend and the annotation
// rects) and the figure's texts
```

### 2. Render Phase

Paint the figure scene to canvas, through the painters in `_006_scene`, below this module:

```typescript
renderFigure(rc, measured);
```

### Primitive Types

**Chart primitives** (ChartOV, ChartOH and Timeseries; a Map and a Pie emit the grid and header primitives beside their own `MapAreaPrimitive` and `PieSlicePrimitive`):

- `ChartAxisPrimitive`, `ChartGridPrimitive`, `ChartHeaderPrimitive`, `ChartDataPointPrimitive`, `ChartLineSeriesPrimitive`, `ChartAreaSeriesPrimitive`, `ChartConnectorPrimitive`, `ChartBarPrimitive`, `ChartErrorBarPrimitive`, `ChartErrorBandPrimitive`, `ChartCascadeArrowPrimitive`

**Figure primitives** (every figure): `FigureBackgroundPrimitive`, `FigureTextPrimitive`, `FigureLegendPrimitive`, `FigureScaleLegendGradientPrimitive`, `FigureScaleLegendSteppedPrimitive`, `FigureLabelPrimitive`

**Diagram primitives** (`diagram-box`, `diagram-connector`, `diagram-region`, `diagram-text`): the elements of a diagram's scene (`_010_diagram`), each measured at build, drawn in that scene's DU under the diagram's transform, and painted with an optional group `opacity`, beside a sub-scene for each figure the diagram embeds and each custom draw.

**Shape primitives** (`shape-rect`, `shape-text`, `shape-path`, `shape-image`): the generic shapes a custom draw returns, in its element's sub-scene and keyed under it.

**Table**: Uses surrounds primitives for the figure's texts and legend

## Key Concepts

### Chart Structure (Charts Only)

Charts are composed of:

- **sub-chart**: Where data is drawn
- **Axes**: X and Y axis with labels and ticks
- **Legend**: Color/shape keys for data series
- **Surrounds**: Titles, subtitles, footnotes, sources

### Coordinate Mapping (Charts Only)

Charts handle transformation between:

- Data values → pixel coordinates
- Screen coordinates → data values

### Multi-dimensional Layouts (Charts Only)

Charts support complex layouts with:

- **Panes**: Multiple independent charts side-by-side or stacked
- **Tiers**: Vertical subdivisions within a pane
- **Lanes**: Horizontal subdivisions within a pane

This pane/tier/lane system is what distinguishes Charts from other Figures.

## Key Exports

### Renderers

```typescript
// A figure type's renderer: isType reads the figureType tag, render is
// renderFigure, and measureAndRender paints what measure returns. `scale` is
// the cumulative scale the figure will be drawn at, 1 where the renderer's
// caller gives none
defineFigureRenderer<TInputs, TMeasured>(def: {
  figureType: TInputs["figureType"];
  measure: (rc: RenderContext, bounds: RectCoordsDims, inputs: TInputs, scale: number) => TMeasured;
  getIdealHeight: (rc: RenderContext, width: number, inputs: TInputs) => SizeConstraints;
}): Renderer<TInputs, TMeasured>

// Any measured figure: paints its figure scene at the corner of its bounds
renderFigure(rc: RenderContext, measured: MeasuredFigureBase<unknown>): void
```

### Figure Measurement

```typescript
// What a renderer gives a figure: its sizes, the surrounds and the legend
// counted in, its legend, and its body laid out at a fit scale in the rect the
// surrounds leave
type FigureBody = {
  baseFontSize: number;
  sizeAtScale: (scale: number) => { minWidth: number; idealHeight: number };
  sizeInWidth: (scale: number, width: number) => { minWidth: number; idealHeight: number; membersAlong? };
  naturalH?: number;
  legend: LegendInput | undefined;
  legendSeries: (fitScale: number) => LegendSeries | undefined;
  layout: (fitScale: number, bodyRcd: RectCoordsDims) => { elements: SceneElement[]; overflowCauses: BodyOverflowCause[] };
};

// Every figure renderer's measure: runs the fit search over the body's sizes,
// and at each scale it measures lays out the surrounds in a rect of the bounds'
// size at the origin and the body in the rect they leave, and builds the figure
// scene: the background, the body sub-scene and the figure's texts
measureFigure<TInputs>(
  rc: RenderContext,
  bounds: RectCoordsDims,
  inputs: TInputs,
  scale: number,
  body: FigureBody,
): MeasuredFigureBase<TInputs>
```

### Chart Measurement

`measureChart` lays a chart's panes out in the rect it is given, the one the figure's surrounds leave, and measures no surrounds. `measureChartWithAutofit` is `measureFigure` over a chart's `FigureBody`, whose `layout` and whose probes call it.

The stages: `measureChart` → `resolvePaneGridLayout` → `measurePane` → `buildSubCharts` → `generatePaneContentPrimitives`. On a category-and-value chart, `measurePane` resolves each sub-chart's content before it measures the category axis (`resolvePaneContent`, each sub-chart through `resolveSubChartContent`: the info and the styles of every series, drawn value, connector and cascade arrow, the bar series the bar group is divided among, every data label and cascade arrow label measured, each value's reach past its value at each end of its value axis, its label's, its point's marker's, its line's stroke's and its error bar's caps', and each label's and each mark's reach along the category axis past where it stands). Each tier or lane along the category axis keeps its stroke reserves and a category clearance at each end of its slots (`measureCategoryClearance`), which holds what the axis draws at an end that is not flush (its end line and its end slot's tick label) and, at an end that makes room, a vertical chart's right and a horizontal chart's top where not flush, the labels and marks that reach past it, and the clearances decide the one slot extent the pane's tiers or lanes share and each one's extent (`layOutTiersOrLanes`), which the category axis is measured at, so the content and the end tick labels are measured at the slots no label narrows and, where the clearances narrow them, again at the slots they leave. `buildSubCharts` places each sub-chart at its tier's or lane's extent with that content and the sides of it an axis line stands against (`SubChart.axisSides`), its slots carrying its tier's or lane's clearance and stroke reserves. On a scatter's value-and-value axis layout `buildSubCharts` resolves each sub-chart's points (`resolveScatterSubChartContent`: each drawn point's info and style, and its marker's and its label's reach along each axis). It then solves each value axis's clearance over those reaches (`measureValueClearance`), each end starting from what its axis draws there (`valueAxisLayoutTerm`), resolves each sub-chart's x axis's reference lines at those clearances (`resolveReferenceLines`: each line's style, its stroke's reach, and its label, measured and given its side of the line), and solves the x clearance again with those lines' reaches. Only then does it resolve the y axis's lines, at that x clearance, since a horizontal line's label wraps at its line's length, which the x clearance cuts, and it solves the y clearance again with their reaches. A value axis's start makes no room, nor does a category axis's left or bottom end or a flush end, and no reach lifts one: the labels that would stand past one move off it, and the sub-chart's plot area, the sub-chart itself where nothing is drawn past it, grows at that end to hold the marks drawn past it (`onNoRoomEnds`, through `onValueAxisStart` and `onCategoryAxisEnds`, and `onScatterStarts`); a chart with no axes alone takes `subChartPlotArea`. A layout-only probe builds the sub-charts too, so its `PaneLayout` carries the least sub-chart height and width at which each clearance holds its reaches within its clamp (`minValueClearanceExtent`), which the floor holds. The content style functions and text formatters are asked through a `ContentStyleMemo`, one for each scale of a measure, which its probes and its draw share.

```typescript
measureChart<TData, TStyle>(
  rc: RenderContext,
  bodyRcd: RectCoordsDims,
  config: SimplifiedChartConfig<TData, TStyle>,
  layoutOnly?: boolean,
): MeasuredChartLayout

measurePane<TData>(
  rc: RenderContext,
  config: MeasurePaneConfig<TData>,
  layoutOnly?: boolean,
): { primitives: Primitive[]; layout: PaneLayout }
```

### Primitives Generation

```typescript
// Generate surrounds primitives (figure texts + legend)
generateSurroundsPrimitives(
  mSurrounds: MeasuredSurrounds,
): Primitive[]
```

### Axes (Measurement Only)

```typescript
// A measured axis: its type, config and measured info under one tag
type MeasuredXAxis =
  | { type: "text"; config; info: XTextAxisMeasuredInfo }
  | { type: "period"; config; info: XPeriodAxisMeasuredInfo }
  | { type: "value"; config; info: XValueAxisMeasuredInfo };
type MeasuredYAxis =
  | { type: "value"; config; info: YValueAxisWidthInfo }
  | { type: "text"; config; info: YTextAxisWidthInfo };

// X-axis measurement
measureXCategoryAxis(...): Extract<MeasuredXAxis, { type: "text" | "period" }>
measureXValueAxis(...): Extract<MeasuredXAxis, { type: "value" }>
// The second x value axis, below the lane headers, its ticks per lane aligned
// to the first's
measureSecondXValueAxis(...): Extract<MeasuredXAxis, { type: "value" }>

// Y-axis measurement
measureYCategoryAxis(...): Extract<MeasuredYAxis, { type: "text" }>
measureYValueAxis(...): Extract<MeasuredYAxis, { type: "value" }>
// The second y value axis, its ticks per tier aligned to the first's
measureSecondYValueAxis(...): Extract<MeasuredYAxis, { type: "value" }>
```

Note: Axis rendering is now handled via primitives (no direct rendering functions).

### Legend

```typescript
// Wraps into more entries per column, then scales its labels alone, to fit
// availableWidth; each entry's row as tall as its label or its symbol
measureLegend(
  rc: RenderContext,
  legendEntries: LegendEntry[],
  style: MergedLegendStyle,
  availableWidth?: number,
): MeasuredLegend

// The width of the narrowest layout before the labels scale
measureNarrowestLegendWidth(
  rc: RenderContext,
  legendEntries: LegendEntry[],
  style: MergedLegendStyle,
): number

// The width of a scale legend whose bar, or blocks, is the narrowest its
// labels fit beneath
measureNarrowestScaleLegendWidth(
  rc: RenderContext,
  config: ConcreteScaleLegendConfig,
  style: MergedScaleLegendStyle,
): number

// Legend primitives generated via generateSurroundsPrimitives()
```

### Surrounds (Titles/Footnotes)

```typescript
measureSurrounds(
  rc: RenderContext,
  bounds: RectCoordsDims,
  style: CustomFigureStyle,
  title: string | undefined,
  subtitle: string | undefined,
  footnote: string | string[] | undefined,
  legendLabels: LegendInput | undefined,
  // The series dimension, each series' value axis, which the legend's
  // seriesColorFunc reads, and each label's swatch, which a string label
  // takes: buildCategoryAndValueLegendSeries or buildScatterLegendSeries.
  legendSeries?: LegendSeries,
): MeasuredSurrounds

// The surrounds' terms of the minimum width, from the same texts and
// legendSeries as the layout: the width beside the body (the padding, a right
// legend and its gap), the narrowest figure a bottom legend fits unshrunk, and
// the narrowest whose lines hold the widest word of its title, its subtitle
// and each footnote
estimateMinSurroundsWidth(
  rc: RenderContext,
  style: CustomFigureStyle,
  title: string | undefined,
  subtitle: string | undefined,
  footnote: string | string[] | undefined,
  legendLabels: LegendInput | undefined,
  legendSeries?: LegendSeries,
): SurroundsMinWidth

// A figure's minimum width from its body's and the surrounds' terms
minWidthWithSurrounds(
  bodyMinWidth: number,
  surroundsMinWidth: SurroundsMinWidth,
): number

// What a figure whose legend is the one its inputs give is sized by at a fit
// scale: its style, its surrounds laid out in it, and their terms of its
// minimum width. A probe's bounds are PROBE_HEIGHT tall
sizingSurroundsAt(
  rc: RenderContext,
  bounds: RectCoordsDims,
  inputs: FigureInputsBase,
  fitScale: number,
): SizingSurrounds

// Surrounds primitives generated via generateSurroundsPrimitives()

// The figure's background: its bounds filled with its background colour,
// undefined where its style sets none
generateFigureBackgroundPrimitive(
  ms: MeasuredSurrounds,
): FigureBackgroundPrimitive | undefined

// The figure scene: the background, then the elements given, its body sub-scene
// and the figure's texts
buildFigureScene(ms: MeasuredSurrounds, elements: SceneElement[]): Scene

// Where the body sub-scene stands in the figure: its frame, the affine that
// places it, and the body's own rect in its DU
getBodyPlacement(ms: MeasuredSurrounds): BodyPlacement
```

## Usage Example

```typescript
import {
  type ChartOVInputs,
  ChartOVRenderer,
  renderFigure,
} from "@timroberton/panther";

// Define chart inputs
const chartInputs: ChartOVInputs = {
  figureType: "chart-ov",
  data,
  title: "Monthly Sales",
  style: chartStyle,
};

// Measure the chart: its renderer's measure is measureFigure over the chart's
// body, which lays its panes out through measureChart
const measured = ChartOVRenderer.measure(
  renderContext,
  boundingBox,
  chartInputs,
);

// Paint its figure scene, the background and the surrounds included
renderFigure(renderContext, measured);
```

## Module Dependencies

- `_001_color` - Color system
- `_001_font` - Fonts and text rendering
- `_001_geometry` - Coordinates and dimensions
- `_001_render_system` - RenderContext interface and primitive types
- `_003_figure_style` - Figure styling
- `_006_scene` - The painters and the fit search
- `_000_utils` - Utility functions

## Internal Organization

### `_axes/`

Axis measurement and primitive generation for period, text, and value axes, and a category axis's slots and its category clearance (`slot_layout.ts`).

### `_content/`

Content resolution (`resolve_sub_chart_content.ts`, `resolve_scatter_sub_chart_content.ts`, each asking the style functions through `content_style_memo.ts`), the value clearance that folds over it (`measure_value_clearance.ts`), content primitive generation (points, lines, areas, bars, reference lines) and coordinate mapping.

### `_legend/`

Legend measurement and primitive generation.

### `_surrounds/`

Surrounds measurement and primitive generation (figure texts + legend), and the figure's background primitive (`generate_figure_background_primitive.ts`).

### Root files

- `measure_figure.ts` - `measureFigure`, every figure's measure, and the `FigureBody` a renderer gives it
- `measure_chart.ts` / `measure_pane.ts` - A chart's body and its panes, laid out in the rect the surrounds leave
- `pane_grid_layout.ts` - Each pane's place in the pane grid, the pane headers, and the proportional panes solve
- `sub_charts.ts` - Each sub-chart's record: its rect, its slots, its value range, its content and its value clearance; a pane's content resolved before its category axis is measured (`resolvePaneContent`)
- `common_data_transform.ts` - Data transformation utilities
