// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type {
  ChartOHDataTransformed,
  ChartOHInputs,
  ChartOVDataTransformed,
  ChartOVInputs,
  CustomFigureStyleOptions,
  DiagramInputs,
  FigureInputsBase,
  FigureType,
  KeyPaths,
  LabelCollisionConfig,
  MapDataTransformed,
  MapInputs,
  PieDataTransformed,
  PieInputs,
  ScatterDataTransformed,
  ScatterInputs,
  TableDataTransformed,
  TableInputs,
  TextInfoUnkeyed,
  TimeseriesDataTransformed,
  TimeseriesInputs,
} from "../deps.ts";

// What a description does with one field: the name of the case, in
// tests/figure_description_cases.ts or tests/page_description_cases.ts, that
// shows it stated, or why it is not.
export type FieldCoverage =
  | { stated: string }
  | { notStated: string };

// A figure's own fields, less those every figure shares, which
// FIGURE_INPUTS_BASE_COVERAGE covers, with its data as its transform gives
// it. A diagram's data is drawn as given, and one built by code has none: its
// table holds the fields of both its forms, each less the keys it refuses,
// whose `never` would erase the other form's fields from the intersection.
type Own<TInputs, TData> =
  & Omit<TInputs, keyof FigureInputsBase | "data">
  & { data: TData };

type Described = {
  table: Own<TableInputs, TableDataTransformed>;
  "chart-ov": Own<ChartOVInputs, ChartOVDataTransformed>;
  "chart-oh": Own<ChartOHInputs, ChartOHDataTransformed>;
  timeseries: Own<TimeseriesInputs, TimeseriesDataTransformed>;
  map: Own<MapInputs, MapDataTransformed>;
  pie: Own<PieInputs, PieDataTransformed>;
  scatter: Own<ScatterInputs, ScatterDataTransformed>;
  diagram:
    & Omit<
      Extract<DiagramInputs, { build: unknown }>,
      keyof FigureInputsBase | "data" | "customNode"
    >
    & Omit<
      Extract<DiagramInputs, { data: unknown }>,
      keyof FigureInputsBase | "build" | "frame"
    >;
};

type Coverage<Path extends string> = Readonly<Record<Path, FieldCoverage>>;

type FigureCoverage<K extends FigureType> = Coverage<KeyPaths<Described[K]>>;

type Style = CustomFigureStyleOptions;
type DiagramStyle = NonNullable<Style["diagram"]>;

// The blocks of the style that are look by construction, each one entry: no
// field in them can carry what a reader acts on. Every other block is
// walked, since it holds, or may come to hold, what a description reads.
type LookBlock =
  | NonNullable<Style["text"]>
  | NonNullable<Style["scaleLegend"]>
  | NonNullable<Style["table"]>
  | NonNullable<Style["grid"]>
  | NonNullable<DiagramStyle["boxes"]>
  | NonNullable<DiagramStyle["badges"]>
  | NonNullable<DiagramStyle["connectors"]>
  | NonNullable<DiagramStyle["regions"]>
  | NonNullable<Style["sankey"]>
  | NonNullable<Style["idealHeight"]>
  | NonNullable<NonNullable<Style["content"]>["dataLabel"]>
  | Partial<LabelCollisionConfig>
  | TextInfoUnkeyed;

const MEMBER_ID: FieldCoverage = {
  notStated: "a member is stated by its label; its id is how a caller names it",
};
const KEY: FieldCoverage = { notStated: "a key the code finds it by" };
const FORM: FieldCoverage = {
  notStated: "the form the data is given in, not what it holds",
};
const MASK: FieldCoverage = {
  notStated:
    "which slots each chart draws, in which order: stated as the drawn order",
};
const RANGE: FieldCoverage = {
  notStated:
    "the range a value axis is drawn to, a scale and not a value; read only as the range a value's style is given",
};
const AXIS_END: FieldCoverage = {
  notStated: "where the axis ends, a scale and not a value",
};
const OWN_SCALE: FieldCoverage = {
  notStated:
    "gives each chart in a row or column its own scale; read only for the range a value's style is given",
};
const BLANK_ROWS: FieldCoverage = {
  notStated: "rows the figure leaves off, which it draws nothing of",
};
const LOOK: FieldCoverage = {
  notStated: "look: a colour, a stroke, a size or a gap",
};
const PLACE: FieldCoverage = {
  notStated: "where a part sits, which is look",
};
const HEADERS_SHOWN: FieldCoverage = {
  notStated: "whether its headers are drawn; its members are stated either way",
};
const LABEL_PLACING: FieldCoverage = {
  notStated: "where a value's label is placed, which is look",
};
const SIZING: FieldCoverage = {
  notStated: "how the figure sizes itself, which the fit description states",
};
const MEASURED_FORMATTER: FieldCoverage = {
  notStated:
    "a value label's formatter, which takes its axis's measured range, which a description has not got",
};
const GAPS: FieldCoverage = {
  notStated:
    "whether a line crosses a value that is missing; the missing values are stated",
};
const BOX: FieldCoverage = {
  notStated: "the box's geometry and look, which a description never states",
};

// The fields chart-ov, chart-oh and timeseries share, which one describer
// states.
type ChartPaths =
  & KeyPaths<Described["chart-ov"]>
  & KeyPaths<Described["chart-oh"]>
  & KeyPaths<Described["timeseries"]>;

const PANELS =
  "chart-ov in panels, rows and columns of charts, with lines and notes in some";
const SECOND_AXIS =
  "chart-ov with a second value axis and a reference line on each";

const CHART_DATA_COVERAGE: Coverage<Exclude<ChartPaths, "figureType">> = {
  "data.isTransformed": FORM,
  "data.values": { stated: "chart-ov listed" },
  "data.series.name": { stated: "chart-ov listed" },
  "data.series.members.id": MEMBER_ID,
  "data.series.members.label": { stated: "chart-ov listed" },
  "data.pane.name": { stated: PANELS },
  "data.pane.members.id": MEMBER_ID,
  "data.pane.members.label": { stated: PANELS },
  "data.tier.name": { stated: PANELS },
  "data.tier.members.id": MEMBER_ID,
  "data.tier.members.label": { stated: PANELS },
  "data.lane.name": { stated: PANELS },
  "data.lane.members.id": MEMBER_ID,
  "data.lane.members.label": { stated: PANELS },
  "data.uncertaintyValues.ub": { stated: "chart-ov with uncertainty bounds" },
  "data.uncertaintyValues.lb": { stated: "chart-ov with uncertainty bounds" },
  "data.valueAxisLimits.paneLimits.valueMin": RANGE,
  "data.valueAxisLimits.paneLimits.valueMax": RANGE,
  "data.valueAxisLimits.paneLimits.tierLimits.valueMin": RANGE,
  "data.valueAxisLimits.paneLimits.tierLimits.valueMax": RANGE,
  "data.valueAxisLimits.paneLimits.laneLimits.valueMin": RANGE,
  "data.valueAxisLimits.paneLimits.laneLimits.valueMax": RANGE,
  "data.secondValueAxis.valueAxisLimits.paneLimits.valueMin": RANGE,
  "data.secondValueAxis.valueAxisLimits.paneLimits.valueMax": RANGE,
  "data.secondValueAxis.valueAxisLimits.paneLimits.tierLimits.valueMin": RANGE,
  "data.secondValueAxis.valueAxisLimits.paneLimits.tierLimits.valueMax": RANGE,
  "data.secondValueAxis.valueAxisLimits.paneLimits.laneLimits.valueMin": RANGE,
  "data.secondValueAxis.valueAxisLimits.paneLimits.laneLimits.valueMax": RANGE,
  "data.secondValueAxis.seriesMemberIds": { stated: SECOND_AXIS },
  "data.secondValueAxis.axisLabel": { stated: SECOND_AXIS },
  "data.referenceLines.id": KEY,
  "data.referenceLines.label": { stated: SECOND_AXIS },
  "data.referenceLines.paneMemberIds": { stated: PANELS },
  "data.referenceLines.tierMemberIds": { stated: PANELS },
  "data.referenceLines.laneMemberIds": { stated: PANELS },
  "data.referenceLines.value": { stated: SECOND_AXIS },
  "data.referenceLines.labelPosition": PLACE,
  "data.referenceLines.valueAxis": { stated: SECOND_AXIS },
  "data.subChartTexts.id": KEY,
  "data.subChartTexts.paneMemberIds": { stated: PANELS },
  "data.subChartTexts.tierMemberIds": { stated: PANELS },
  "data.subChartTexts.laneMemberIds": { stated: PANELS },
  "data.subChartTexts.text": { stated: PANELS },
  "data.subChartTexts.alignH": PLACE,
  "data.subChartTexts.alignV": PLACE,
};

const PROPORTIONAL_PANES: FieldCoverage = {
  notStated: "sizes each panel by how many categories it holds, which is look",
};

const CHART_OV_COVERAGE: FigureCoverage<"chart-ov"> = {
  ...CHART_DATA_COVERAGE,
  figureType: { stated: "chart-ov listed" },
  "data.yValueAxisLabel": { stated: "chart-ov listed" },
  "data.indicator.name": { stated: "chart-ov listed" },
  "data.indicator.members.id": MEMBER_ID,
  "data.indicator.members.label": { stated: "chart-ov listed" },
  "data.visibleIndicatorsByPane": MASK,
  "data.visibleLanesByPane": MASK,
  "data.visibleIndicatorsByPaneLane": MASK,
  "data.proportionalPanes": PROPORTIONAL_PANES,
};

const CHART_OH_COVERAGE: FigureCoverage<"chart-oh"> = {
  ...CHART_DATA_COVERAGE,
  figureType: { stated: "chart-oh listed" },
  "data.xValueAxisLabel": { stated: "chart-oh listed" },
  "data.indicator.name": { stated: "chart-oh listed" },
  "data.indicator.members.id": MEMBER_ID,
  "data.indicator.members.label": { stated: "chart-oh listed" },
  "data.visibleIndicatorsByPane": MASK,
  "data.visibleTiersByPane": MASK,
  "data.visibleIndicatorsByPaneTier": MASK,
  "data.proportionalPanes": PROPORTIONAL_PANES,
};

const TIMESERIES_LISTED =
  "timeseries listed, with a period that holds no value";

const TIMESERIES_FISCAL = "timeseries of fiscal quarters";

const TIMESERIES_COVERAGE: FigureCoverage<"timeseries"> = {
  ...CHART_DATA_COVERAGE,
  figureType: { stated: TIMESERIES_LISTED },
  "data.yValueAxisLabel": { stated: TIMESERIES_LISTED },
  "data.period.name": {
    notStated:
      "the column the periods come from; the periods are stated by their kind and span",
  },
  "data.period.periodType": { stated: TIMESERIES_LISTED },
  "data.period.fiscalYear.startMonth": { stated: TIMESERIES_FISCAL },
  "data.period.fiscalYear.namedBy": { stated: TIMESERIES_FISCAL },
  "data.period.timeMin": { stated: TIMESERIES_LISTED },
  "data.period.nTimePoints": { stated: TIMESERIES_LISTED },
  "data.period.nBlankRows": BLANK_ROWS,
};

const SCATTER_COVERAGE: FigureCoverage<"scatter"> = {
  figureType: { stated: "scatter listed" },
  "data.isTransformed": FORM,
  "data.xValues": { stated: "scatter listed" },
  "data.yValues": { stated: "scatter listed" },
  "data.xValueAxisLabel": { stated: "scatter listed" },
  "data.yValueAxisLabel": { stated: "scatter listed" },
  "data.indicator.name": { stated: "scatter listed" },
  "data.indicator.members.id": MEMBER_ID,
  "data.indicator.members.label": { stated: "scatter listed" },
  "data.series.name": { stated: "scatter summarised" },
  "data.series.members.id": MEMBER_ID,
  "data.series.members.label": { stated: "scatter summarised" },
  "data.pane.name": { stated: "scatter listed" },
  "data.pane.members.id": MEMBER_ID,
  "data.pane.members.label": { stated: "scatter listed" },
  "data.tier.name": { stated: "scatter listed" },
  "data.tier.members.id": MEMBER_ID,
  "data.tier.members.label": { stated: "scatter listed" },
  "data.lane.name": { stated: "scatter listed" },
  "data.lane.members.id": MEMBER_ID,
  "data.lane.members.label": { stated: "scatter listed" },
  "data.xValueAxisLimits.paneLimits.valueMin": RANGE,
  "data.xValueAxisLimits.paneLimits.valueMax": RANGE,
  "data.xValueAxisLimits.paneLimits.tierLimits.valueMin": RANGE,
  "data.xValueAxisLimits.paneLimits.tierLimits.valueMax": RANGE,
  "data.xValueAxisLimits.paneLimits.laneLimits.valueMin": RANGE,
  "data.xValueAxisLimits.paneLimits.laneLimits.valueMax": RANGE,
  "data.yValueAxisLimits.paneLimits.valueMin": RANGE,
  "data.yValueAxisLimits.paneLimits.valueMax": RANGE,
  "data.yValueAxisLimits.paneLimits.tierLimits.valueMin": RANGE,
  "data.yValueAxisLimits.paneLimits.tierLimits.valueMax": RANGE,
  "data.yValueAxisLimits.paneLimits.laneLimits.valueMin": RANGE,
  "data.yValueAxisLimits.paneLimits.laneLimits.valueMax": RANGE,
  "data.referenceLines.id": KEY,
  "data.referenceLines.label": { stated: "scatter listed" },
  "data.referenceLines.paneMemberIds": { stated: "scatter listed" },
  "data.referenceLines.tierMemberIds": { stated: "scatter listed" },
  "data.referenceLines.laneMemberIds": { stated: "scatter listed" },
  "data.referenceLines.value": { stated: "scatter listed" },
  "data.referenceLines.labelPosition": PLACE,
  "data.referenceLines.valueAxis": { stated: "scatter listed" },
  "data.subChartTexts.id": KEY,
  "data.subChartTexts.paneMemberIds": { stated: "scatter listed" },
  "data.subChartTexts.tierMemberIds": { stated: "scatter listed" },
  "data.subChartTexts.laneMemberIds": { stated: "scatter listed" },
  "data.subChartTexts.text": { stated: "scatter listed" },
  "data.subChartTexts.alignH": PLACE,
  "data.subChartTexts.alignV": PLACE,
};

const PIE_COVERAGE: FigureCoverage<"pie"> = {
  figureType: { stated: "pie listed" },
  "data.isTransformed": FORM,
  "data.total": { stated: "pie listed" },
  "data.values": { stated: "pie listed" },
  "data.indicator.name": { stated: "pie listed" },
  "data.indicator.members.id": MEMBER_ID,
  "data.indicator.members.label": { stated: "pie listed" },
  "data.series.name": { stated: "pie listed" },
  "data.series.members.id": MEMBER_ID,
  "data.series.members.label": { stated: "pie listed" },
  "data.pane.name": { stated: "pie listed" },
  "data.pane.members.id": MEMBER_ID,
  "data.pane.members.label": { stated: "pie listed" },
  "data.tier.name": { stated: "pie listed" },
  "data.tier.members.id": MEMBER_ID,
  "data.tier.members.label": { stated: "pie listed" },
  "data.lane.name": { stated: "pie listed" },
  "data.lane.members.id": MEMBER_ID,
  "data.lane.members.label": { stated: "pie listed" },
};

const MAP_LISTED = "map listed, with areas that hold no value";

const MAP_COVERAGE: FigureCoverage<"map"> = {
  figureType: { stated: MAP_LISTED },
  "data.isTransformed": FORM,
  "data.valueMaps": { stated: MAP_LISTED },
  "data.geoFeatures.type": FORM,
  "data.geoFeatures.geometry": {
    notStated: "an area's shape and place, which is look",
  },
  "data.geoFeatures.properties": { stated: MAP_LISTED },
  "data.geoFeatures.id": { stated: MAP_LISTED },
  "data.mapArea.name": { stated: MAP_LISTED },
  "data.mapArea.matchProp": { stated: MAP_LISTED },
  "data.mapArea.nBlankRows": BLANK_ROWS,
  "data.pane.name": { stated: MAP_LISTED },
  "data.pane.members.id": MEMBER_ID,
  "data.pane.members.label": { stated: MAP_LISTED },
  "data.tier.name": { stated: MAP_LISTED },
  "data.tier.members.id": MEMBER_ID,
  "data.tier.members.label": { stated: MAP_LISTED },
  "data.lane.name": { stated: MAP_LISTED },
  "data.lane.members.id": MEMBER_ID,
  "data.lane.members.label": { stated: MAP_LISTED },
  "data.valueRange.valueMin": { stated: MAP_LISTED },
  "data.valueRange.valueMax": { stated: MAP_LISTED },
};

const TABLE_GROUPS = "table with column and row groups";

const TABLE_COVERAGE: FigureCoverage<"table"> = {
  figureType: { stated: "table listed" },
  columnWidths: SIZING,
  "data.isTransformed": FORM,
  "data.aoa": { stated: "table listed" },
  "data.liveDomainExcludeIds": {
    stated: "table summarised, with an always-stated cell",
  },
  "data.nMatrix": {
    notStated:
      "each value's sample size, which reaches a description only through a cell's or a header's formatter",
  },
  "data.cols.dimension": { stated: "table listed" },
  "data.cols.groupDimension": { stated: TABLE_GROUPS },
  "data.cols.groups.id": MEMBER_ID,
  "data.cols.groups.label": { stated: TABLE_GROUPS },
  "data.cols.groups.cols.id": MEMBER_ID,
  "data.cols.groups.cols.label": { stated: "table listed" },
  "data.cols.groups.cols.index": KEY,
  "data.rows.dimension": { stated: "table listed" },
  "data.rows.groupDimension": { stated: TABLE_GROUPS },
  "data.rows.groups.id": MEMBER_ID,
  "data.rows.groups.label": { stated: TABLE_GROUPS },
  "data.rows.groups.rows.id": MEMBER_ID,
  "data.rows.groups.rows.label": { stated: "table listed" },
  "data.rows.groups.rows.index": KEY,
};

const DIAGRAM_COVERAGE: FigureCoverage<"diagram"> = {
  figureType: { stated: "diagram" },
  build: {
    notStated:
      "draws the elements its author built, which hold no data a description reads",
  },
  "frame.w": SIZING,
  "frame.h": SIZING,
  "customNode.measure": {
    notStated:
      "sizes a box the caller draws in its own way; the box is stated by its content",
  },
  "customNode.draw": {
    notStated:
      "draws a box in the caller's own way; the box is stated by its content",
  },
  "customNode.figure": {
    notStated:
      "draws a box as a figure of the caller's; the box is stated by its content",
  },
  "data.layout": { notStated: "how the boxes are laid out, which is look" },
  "data.nodes.id": KEY,
  "data.nodes.content.title": { stated: "diagram" },
  "data.nodes.content.sub": { stated: "diagram" },
  "data.nodes.content.lines": { stated: "diagram" },
  "data.nodes.content.badges.text": { stated: "diagram" },
  "data.nodes.content.badges.kind": {
    notStated: "picks a badge's look; its text is stated",
  },
  "data.nodes.layer": PLACE,
  "data.nodes.col": PLACE,
  "data.nodes.seq": PLACE,
  "data.nodes.extraGapBefore": LOOK,
  "data.nodes.size.w": SIZING,
  "data.nodes.size.h": SIZING,
  "data.nodes.bandId": { stated: "diagram" },
  "data.nodes.groupId": { stated: "diagram" },
  "data.connectors.id": KEY,
  "data.connectors.from": { stated: "diagram" },
  "data.connectors.to": { stated: "diagram" },
  "data.connectors.fromPort": PLACE,
  "data.connectors.toPort": PLACE,
  "data.connectors.route": {
    notStated: "the path a line takes, which is look",
  },
  "data.connectors.heads": {
    notStated:
      "which ends of a line carry an arrowhead; a line is stated from its start to its end",
  },
  "data.connectors.label": { stated: "diagram" },
  "data.connectors.weight": {
    notStated:
      "how hard a line pulls on where the layout puts its boxes, which is look",
  },
  "data.connectors.thickness": LOOK,
  "data.bands.id": KEY,
  "data.bands.label": { stated: "diagram" },
  "data.bands.minSize": SIZING,
  "data.groups.id": KEY,
  "data.groups.label": { stated: "diagram" },
  "data.groups.parentId": { stated: "diagram" },
  "data.groups.shape": LOOK,
  "data.groups.side": PLACE,
  "data.groups.folded": { stated: "diagram" },
  "data.groups.span": PLACE,
  "data.groups.zone": PLACE,
  "data.groups.coherent": PLACE,
  "data.texts.id": KEY,
  "data.texts.text": { stated: "diagram" },
  "data.texts.at": { stated: "diagram" },
};

// A figure type added to FigureInputs has no key here, and a field added to
// one has no entry in its table, so the typecheck fails until the
// description says what it does with it.
export const FIGURE_COVERAGE: {
  readonly [K in FigureType]: FigureCoverage<K>;
} = {
  table: TABLE_COVERAGE,
  "chart-ov": CHART_OV_COVERAGE,
  "chart-oh": CHART_OH_COVERAGE,
  timeseries: TIMESERIES_COVERAGE,
  map: MAP_COVERAGE,
  pie: PIE_COVERAGE,
  scatter: SCATTER_COVERAGE,
  diagram: DIAGRAM_COVERAGE,
};

const ANNOTATED_BAR = "chart-ov with an annotated bar";
const DUMBBELL = "chart-oh with an annotated line joining values";

export const FIGURE_INPUTS_BASE_COVERAGE: Coverage<
  KeyPaths<FigureInputsBase, LookBlock>
> = {
  title: { stated: "chart-ov listed" },
  subtitle: { stated: "chart-ov listed" },
  footnote: { stated: "chart-ov listed" },
  legend: { stated: "chart-oh listed" },
  autofit: SIZING,
  autofitSurrounds: SIZING,
  "annotations.group": { stated: ANNOTATED_BAR },
  "annotations.rect.text": { stated: ANNOTATED_BAR },
  "annotations.rect.textStyle": {
    notStated:
      "the font, size and colour of the annotation's text, which is drawn, and stated, only where this is set",
  },
  "annotations.rect.textPlacement": PLACE,
  "annotations.rect.padding": BOX,
  "annotations.rect.rectRadius": BOX,
  "annotations.rect.fillColor": BOX,
  "annotations.rect.strokeColor": BOX,
  "annotations.rect.strokeWidth": BOX,
  "style.text": {
    notStated: "the fonts, sizes and colours of the figure's texts",
  },
  "style.seriesColorFunc": LOOK,
  "style.valuesColorFunc": LOOK,
  "style.surrounds.backgroundColor": LOOK,
  "style.surrounds.padding": LOOK,
  "style.surrounds.legendGap": LOOK,
  "style.surrounds.legendPosition": { stated: "scatter listed" },
  "style.surrounds.titleGap": LOOK,
  "style.surrounds.subtitleTopPadding": LOOK,
  "style.surrounds.footnoteGap": LOOK,
  "style.surrounds.titleAlignH": PLACE,
  "style.surrounds.subtitleAlignH": PLACE,
  "style.surrounds.footnoteAlignH": PLACE,
  "style.legend.legendNoRender": { stated: "pie listed" },
  "style.legend.reverseOrder": { stated: "chart-oh listed" },
  "style.legend.maxLegendEntriesInOneColumn": PLACE,
  "style.legend.legendColorBoxWidth": LOOK,
  "style.legend.legendEntryVerticalGap": LOOK,
  "style.legend.legendLabelGap": LOOK,
  "style.legend.legendPointRadius": LOOK,
  "style.legend.legendPointStrokeWidth": LOOK,
  "style.legend.legendLineStrokeWidth": LOOK,
  "style.legend.legendPointInnerColorStrategy": LOOK,
  "style.scaleLegend": { notStated: "the sizes and gaps of a scale legend" },
  "style.table": {
    notStated: "a table's borders, padding and header direction",
  },
  "style.grid": { notStated: "the axis and grid lines and the plot's colour" },
  "style.sankey": {
    notStated: "styles the archived sankey, which no figure type draws",
  },
  "style.idealHeight": SIZING,
  "style.tiers.hideHeaders": HEADERS_SHOWN,
  "style.tiers.paddingTop": LOOK,
  "style.tiers.paddingBottom": LOOK,
  "style.tiers.gapY": LOOK,
  "style.tiers.maxHeaderWidthFractionOfPane": LOOK,
  "style.tiers.headerAlignH": PLACE,
  "style.tiers.headerAlignV": PLACE,
  "style.tiers.headerPosition": PLACE,
  "style.tiers.headerGap": LOOK,
  "style.lanes.hideHeaders": HEADERS_SHOWN,
  "style.lanes.headerAlignH": PLACE,
  "style.lanes.headerGap": LOOK,
  "style.lanes.paddingLeft": LOOK,
  "style.lanes.paddingRight": LOOK,
  "style.lanes.gapX": LOOK,
  "style.panes.hideHeaders": HEADERS_SHOWN,
  "style.panes.backgroundColor": LOOK,
  "style.panes.padding": LOOK,
  "style.panes.gapX": LOOK,
  "style.panes.gapY": LOOK,
  "style.panes.headerAlignH": PLACE,
  "style.panes.headerGap": LOOK,
  "style.panes.nCols": PLACE,
  "style.panes.minWidth": PLACE,
  "style.xTextAxis.tickLength": LOOK,
  "style.xTextAxis.verticalTickLabels": LOOK,
  "style.xTextAxis.tickPosition": PLACE,
  "style.xTextAxis.tickLabelGap": LOOK,
  "style.xTextAxis.maxTickLabelHeightFractionOfPane": LOOK,
  "style.yTextAxis.tickLength": LOOK,
  "style.yTextAxis.tickPosition": PLACE,
  "style.yTextAxis.tickLabelGap": LOOK,
  "style.yTextAxis.maxTickLabelWidthFractionOfPane": LOOK,
  "style.xValueAxis.tickLabelFormatter": { stated: "chart-oh listed" },
  "style.xValueAxis.max": AXIS_END,
  "style.xValueAxis.min": AXIS_END,
  "style.xValueAxis.allowIndividualLaneLimits": OWN_SCALE,
  "style.xValueAxis.tickLength": LOOK,
  "style.xValueAxis.tickLabelGap": LOOK,
  "style.xValueAxis.axisLabelGap": LOOK,
  "style.xValueAxis.tickLabelAlignment": PLACE,
  "style.xValueAxis.maxOverhangClearanceFractionOfExtent": LOOK,
  "style.xValueAxis.exactAxisY": PLACE,
  "style.yValueAxis.tickLabelFormatter": { stated: "chart-ov listed" },
  "style.yValueAxis.max": AXIS_END,
  "style.yValueAxis.min": AXIS_END,
  "style.yValueAxis.allowIndividualTierLimits": OWN_SCALE,
  "style.yValueAxis.tickLength": LOOK,
  "style.yValueAxis.tickLabelGap": LOOK,
  "style.yValueAxis.axisLabelGap": LOOK,
  "style.yValueAxis.tickLabelAlignment": PLACE,
  "style.yValueAxis.maxOverhangClearanceFractionOfExtent": LOOK,
  "style.yValueAxis.exactAxisX": PLACE,
  "style.secondValueAxis.tickLabelFormatter": { stated: SECOND_AXIS },
  "style.secondValueAxis.max": AXIS_END,
  "style.secondValueAxis.min": AXIS_END,
  "style.xPeriodAxis.calendar": {
    stated: "timeseries under the Ethiopian calendar",
  },
  "style.xPeriodAxis.tickLength": LOOK,
  "style.xPeriodAxis.minYearLabelInterval": LOOK,
  "style.xPeriodAxis.tickLabelGap": LOOK,
  "style.xPeriodAxis.yearLabelGap": LOOK,
  "style.content.dataLabel": {
    notStated:
      "the look of value labels and whether they are drawn; the values are stated either way",
  },
  "style.content.bars.func": { stated: ANNOTATED_BAR },
  "style.content.bars.textFormatter": MEASURED_FORMATTER,
  "style.content.bars.stacking": { stated: "chart-oh stacked" },
  "style.content.bars.barGroupThicknessFractionOfSlot": LOOK,
  "style.content.bars.barThicknessFractionOfSeriesOuterThickness": LOOK,
  "style.content.bars.maxBarThickness": LOOK,
  "style.content.points.func": { stated: DUMBBELL },
  "style.content.points.textFormatter": MEASURED_FORMATTER,
  "style.content.lines.func": { stated: TIMESERIES_LISTED },
  "style.content.lines.textFormatter": MEASURED_FORMATTER,
  "style.content.lines.joinAcrossGaps": GAPS,
  "style.content.areas.func": { stated: "timeseries summarised" },
  "style.content.areas.joinAcrossGaps": GAPS,
  "style.content.areas.diff.enabled": {
    notStated: "shades the gap between two series; their values are stated",
  },
  "style.content.areas.diff.pairs.series": {
    notStated: "the series whose gap is shaded; their values are stated",
  },
  "style.content.areas.diff.pairs.emit": {
    notStated: "which side of a shaded gap is drawn, which is look",
  },
  "style.content.connectors.func": { stated: DUMBBELL },
  "style.content.connectors.joinAcrossGaps": {
    notStated:
      "whether a line joining values crosses a series with no value, read only for which lines an annotation can name",
  },
  "style.content.connectors.arrowheadFitFallback": LOOK,
  "style.content.connectors.arrowheadFitMinLineLength": LOOK,
  "style.content.errorBars.func": {
    notStated: "how a value's bounds are drawn; the bounds are stated",
  },
  "style.content.errorBands.func": {
    notStated: "how a series' bounds are drawn; the bounds are stated",
  },
  "style.content.cascadeArrows.func": {
    notStated:
      "arrows between bars, each with the share of the bar before it that the next keeps, which the values stated give",
  },
  "style.content.cascadeArrows.textFormatter": {
    notStated:
      "writes the share an arrow between bars marks, which the values stated give",
  },
  "style.content.referenceLines.func": {
    notStated:
      "how a reference line is drawn, and whether, which is not stated, as a value's mark is not",
  },
  "style.content.subChartTexts.padding": LOOK,
  "style.content.mapAreas.func": {
    notStated:
      "an area's colour, and whether it is drawn, which is not stated, as a value's mark is not",
  },
  "style.content.mapAreas.textFormatter": { stated: MAP_LISTED },
  "style.content.slices.func": {
    notStated:
      "a slice's colour, and whether it is drawn, which is not stated, as a value's mark is not",
  },
  "style.content.slices.textFormatter": { stated: "pie listed" },
  "style.content.scatterPoints.func": { stated: "scatter listed" },
  "style.content.scatterPoints.textFormatter": MEASURED_FORMATTER,
  "style.content.scatterPoints.labelCollision": LABEL_PLACING,
  "style.content.tableCells.func": { stated: TABLE_GROUPS },
  "style.content.tableCells.textFormatter": { stated: "table listed" },
  "style.content.tableRowHeaders.func": LOOK,
  "style.content.tableRowHeaders.textFormatter": { stated: "table listed" },
  "style.content.tableColHeaders.func": LOOK,
  "style.content.tableColHeaders.textFormatter": { stated: "table listed" },
  "style.diagram.boxes": LOOK,
  "style.diagram.badges": LOOK,
  "style.diagram.connectors": LOOK,
  "style.diagram.regions": LOOK,
  "style.diagram.maxNodeTextWidth": LOOK,
  "style.diagram.groupPad": LOOK,
  "style.diagram.nodeInfo": LOOK,
  "style.diagram.bandInfo": LOOK,
  "style.diagram.badgeInfo": LOOK,
  "style.diagram.edgeInfo": LOOK,
  "style.diagram.textInfo": LOOK,
  "style.map.projection": LOOK,
  "style.map.fit": {
    notStated:
      "how far the map is zoomed: to every area, or to those with data",
  },
  "style.map.dataLabelMode": {
    notStated:
      "whether and where an area's value is written on it; the values are stated either way",
  },
  "style.map.labelCollision": LABEL_PLACING,
  "style.map.calloutMargin": LABEL_PLACING,
  "style.map.outsideLabelPlacement": LABEL_PLACING,
  "style.map.labelClearanceFloor": LABEL_PLACING,
  "style.map.labelAlignmentSwitchAngle": LABEL_PLACING,
  "style.map.maxLabelLines": LABEL_PLACING,
  "style.map.insideFitFraction": LABEL_PLACING,
  "style.map.labelWrapFraction": LABEL_PLACING,
  "style.pie.innerRadiusRatio": LOOK,
  "style.pie.startAngle": LOOK,
  "style.pie.sweepAngle": LOOK,
  "style.pie.direction": LOOK,
  "style.pie.sliceGap": LOOK,
  "style.pie.cornerRadius": LOOK,
  "style.pie.labelMode": {
    notStated:
      "whether and where a slice's value is written on it; the values are stated either way",
  },
  "style.pie.centerLabel": {
    notStated:
      "a label at a pie's centre with its sum or its share of its set total, which its slices state",
  },
  "style.pie.labelCollision": LABEL_PLACING,
  "style.pie.calloutMargin": LABEL_PLACING,
  "style.pie.outsideLabelPlacement": LABEL_PLACING,
  "style.pie.labelClearanceFloor": LABEL_PLACING,
  "style.pie.labelAlignmentSwitchAngle": LABEL_PLACING,
  "style.pie.maxLabelLines": LABEL_PLACING,
  "style.pie.insideFitFraction": LABEL_PLACING,
  "style.pie.labelWrapFraction": LABEL_PLACING,
  "style.pie.indicators.hideHeaders": HEADERS_SHOWN,
  "style.pie.indicators.headerAlignH": PLACE,
  "style.pie.indicators.headerPosition": PLACE,
  "style.pie.indicators.headerGap": LOOK,
  "style.pie.indicators.gapX": LOOK,
  "style.pie.indicators.gapY": LOOK,
  "style.pie.indicators.nCols": PLACE,
  "style.pie.remainder.mode": {
    notStated:
      "how the part of a set total that no slice holds is drawn; the total and each slice's share of it are stated",
  },
  "style.pie.remainder.fillColor": LOOK,
};
