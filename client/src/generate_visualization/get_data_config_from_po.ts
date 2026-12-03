import {
  BLANK_LABEL,
  BLANK_SENTINEL,
  ChartOHJsonDataConfig,
  ChartOVJsonDataConfig,
  type JsonArrayRow,
  MemberSortConfig,
  PieJsonDataConfig,
  TableJsonDataConfig,
  TimeseriesJsonDataConfig,
} from "panther";
import {
  type AxisProp,
  CATALOG_ORDERED_DISAGGREGATION_OPTIONS,
  CountryCodes,
  FigureLocalization,
  type FigureScope,
  figureValueColumns,
  formatNigeriaAdminAreaLabel,
  getDisaggregatorDisplayProp,
  getRollupDimension,
  getRollupLabelContext,
  getRollupPosition,
  type IndicatorFormat,
  isPieCompletionMode,
  isRollupActive,
  type Language,
  PERIOD_DISAGGREGATION_OPTIONS,
  periodOptionToPeriodType,
  pickLang,
  PIE_COMPLETION_TOTAL,
  PresentationObjectConfig,
  ResultsValueForVisualization,
  ROLLUP_PIN_IDS,
  TC,
  VALUE_PROPS,
} from "lib";
import { getDateLabelReplacements } from "./get_date_label_replacements";
import { getNigeriaAdminAreaLabelReplacements } from "./format_admin_area_labels";

// The scope a bundle was resolved under, threaded through the data-config
// builders for one reason: the roll-up row's label (getRollupRowLabel).

function getNigeriaLabelReplacements(
  countryIso3: string | undefined,
  jsonArray: JsonArrayRow[],
): Record<string, string> {
  if (countryIso3 === CountryCodes.Nigeria) {
    return getNigeriaAdminAreaLabelReplacements(jsonArray);
  }
  return {};
}

// The blank member's label in the figure's own language: panther's default
// reads the ambient language, which a figure never does. Placed first in the
// merge so a metric's own valueLabelReplacements can still override it.
export function getBlankLabelReplacements(
  language: Language,
): Record<string, string> {
  return { [BLANK_SENTINEL]: pickLang(language, BLANK_LABEL) };
}

// Merges the previously-split `labelReplacementsBeforeSorting` +
// `labelReplacementsAfterSorting` into panther's single `labelReplacements` map.
// Order matters: later entries override earlier ones on key collision (matches
// the previous display behavior, since "after" was applied last).
//
// When the roll-up is active, the sentinel (plus the legacy sentinel still
// present in stored figure grids from a prior release) maps to the roll-up
// label; positioning is handled by `getRollupAwareSort` below.
function buildLabelReplacements(
  resultsValue: ResultsValueForVisualization,
  config: PresentationObjectConfig,
  indicatorLabelReplacements: Record<string, string>,
  dateLabelReplacements: Record<string, string>,
  localization: Pick<FigureLocalization, "language" | "countryIso3">,
  scope: FigureScope,
  jsonArray: JsonArrayRow[],
): Record<string, string> {
  const base = {
    ...getBlankLabelReplacements(localization.language),
    ...(resultsValue.valueLabelReplacements ?? {}),
    ...indicatorLabelReplacements,
    ...dateLabelReplacements,
    ...getNigeriaLabelReplacements(localization.countryIso3, jsonArray),
  };
  if (!isRollupActive(config)) {
    return base;
  }
  // All pin ids (current admin + facility sentinels + render-compat legacy)
  // map to the one active roll-up's label: only one roll-up can be active,
  // and a grid only ever carries the sentinel its own dimension emitted.
  const rollupLabel = getRollupRowLabel(
    config,
    localization.language,
    localization.countryIso3,
    scope,
  );
  return {
    ...base,
    ...Object.fromEntries(ROLLUP_PIN_IDS.map((id) => [id, rollupLabel])),
  };
}

// The roll-up row's label, from getRollupLabelContext (shared with the editor
// checkbox). Scope words, not operation words ("Total" would imply SUM, but
// the row can be an AVG or a recomputed ratio): "National", "{Area}: All
// areas" for a pinned parent, "All facilities" for a facility dimension.
// Filters never change the label: see getRollupLabelContextForDimension.
function getRollupRowLabel(
  config: PresentationObjectConfig,
  language: Language,
  countryIso3: string | undefined,
  scope: FigureScope,
): string {
  const ctx = getRollupLabelContext(config);
  if (ctx?.kind === "pinned" && ctx.value) {
    return `${resolveAdminAreaLabel(ctx.value, countryIso3)} — ${
      pickLang(language, {
        en: "All areas",
        fr: "Toutes les zones",
        pt: "Todas as áreas",
      })
    }`;
  }
  if (ctx?.kind === "all_facilities") {
    return pickLang(language, {
      en: "All facilities",
      fr: "Tous les établissements",
      pt: "Todos os estabelecimentos",
    });
  }
  // AA2 scope: the scope filter is server-injected and never in the PO
  // config, so the context still reads national while the row totals one
  // area: render the pinned form instead. Display-only; the scope is never
  // pushed into the config (that would reach the fetch config and cache hash).
  //
  // Read from the bundle, never a global store: a stored figure carries the
  // scope it was resolved under, so an export, a thumbnail or a version
  // preview labels the row correctly outside any authoring shell.
  if (scope.adminArea2 !== null) {
    return `${resolveAdminAreaLabel(scope.adminArea2, countryIso3)} — ${
      pickLang(language, {
        en: "All areas",
        fr: "Toutes les zones",
        pt: "Todas as áreas",
      })
    }`;
  }
  return pickLang(language, TC.national);
}

// Display label for a raw admin-area value. Nigeria has a dedicated cleaner; every
// other country uses the raw value as-is (the existing replacement maps don't carry
// admin_area_2 names).
function resolveAdminAreaLabel(
  value: string,
  countryIso3: string | undefined,
): string {
  return countryIso3 === CountryCodes.Nigeria
    ? formatNigeriaAdminAreaLabel(value)
    : value;
}

// Alphabetical-by-label sort that, when the roll-up is active, pins the sentinel
// (and the legacy sentinel from stored figure grids) to the configured position.
// Declarative so it stays structuredClone-safe inside stored FigureInputs.
// Pinning by raw id is a no-op on axes without these ids.
function getRollupAwareSort(
  config: PresentationObjectConfig,
): MemberSortConfig {
  if (!isRollupActive(config)) {
    return "by-label";
  }
  return getRollupPosition(config) === "top"
    ? { base: "by-label", first: ROLLUP_PIN_IDS }
    : { base: "by-label", last: ROLLUP_PIN_IDS };
}

// User-defined order for the dimension occupying an axis
// (config.s.customValueOrder: style layer, never in the fetch config or
// cache hash). The value props' axis carries the module-defined valueProps
// order and is never custom-ordered.
function getCustomOrderForAxis(
  config: PresentationObjectConfig,
  axisProp: AxisProp | undefined,
): string[] | undefined {
  if (!axisProp || axisProp === VALUE_PROPS) {
    return undefined;
  }
  const entry = config.s.customValueOrder?.find((o) => o.disOpt === axisProp);
  return entry && entry.orderedIds.length > 0 ? entry.orderedIds : undefined;
}

// Custom order composed with the roll-up pin. `byIdOrder` can't also carry
// first/last, so when the rolled-up dimension sits on this axis the sentinel
// ids are folded into the id order at the pinned end. Unranked ids (values the
// data gained after the user ordered) sink to the end alphabetically: with a
// bottom pin they land below the sentinel, accepted until the user re-orders.
// Duplicate disOpt entries read the same grid column, so a duplicate axis
// carries the sentinel too and the fold pins it there as well: matching the
// pre-custom-order behavior, where getRollupAwareSort pinned on every axis.
function getCustomOrderSort(
  config: PresentationObjectConfig,
  customOrder: string[],
  axisProp: AxisProp | undefined,
): MemberSortConfig {
  if (isRollupActive(config) && getRollupDimension(config) === axisProp) {
    return getRollupPosition(config) === "top"
      ? { byIdOrder: [...ROLLUP_PIN_IDS, ...customOrder] }
      : { byIdOrder: [...customOrder, ...ROLLUP_PIN_IDS] };
  }
  return { byIdOrder: customOrder };
}

// Period axes are ordered chronologically, always, never by display label, and
// never by an indicator `byIdOrder`. Both of the sorts this overrides get a
// period axis wrong:
//   - "by-label" compares the text getDateLabelReplacements produced, so a
//     month axis reads Apr, Feb, Jan, Jun.
//   - { byIdOrder: indicatorIds } matches no period id, so every member ties
//     at POSITIVE_INFINITY and falls through to sortByIdOrder's
//     localeCompare(label) tie-break: identically alphabetical.
//
// The order is a RULE, not an id list derived from the rows. Stored figures are
// FigureBundles rebuilt through buildFigureInputs at every render (nothing
// persists a sort config any more: the legacy stored figureInputs were
// converted away by data_transforms/_figure_block.ts), so a derived order would
// not go stale. It is simply worse: it rescans every row on each build, and it
// is only correct for the periods that happened to be present. A rule is
// total, and declarative, so it survives the structuredClone in the export
// path, same as getRollupAwareSort.
//
// Every period id is FIXED-WIDTH, so panther's "by-id" string compare is
// already chronological and no per-dimension order list is needed:
//
//   period_id   6-digit YYYYMM     quarter_id  5-digit YYYYQ
//   year        4-digit YYYY       month       2-digit, ZERO-PADDED "01".."12"
//
// `month` is zero-padded because it is derived, not stored:
// PERIOD_COLUMN_EXPRESSIONS.month is `LPAD((period_id % 100)::text, 2, '0')`
// (server_only_funcs_presentation_objects/period_helpers.ts: the single
// source; computeResultsObjectColumnsToExclude drops any physical `month`
// column from results tables). Do
// not "fix" this to an explicit 1..12 order list: those ids do not exist, and
// such a list matches only "10".."12", pinning Q4 to the front and dropping
// "01".."09" onto the very label tie-break this code exists to avoid. The
// comment in get_date_label_replacements.ts claiming values are 1-12 is wrong;
// it is harmless only because that path uses parseInt.
function getPeriodAxisSort(
  prop: string | undefined,
): MemberSortConfig | undefined {
  return prop !== undefined && PERIOD_DISAGGREGATION_OPTIONS.has(prop)
    ? "by-id"
    : undefined;
}

// THE axis-sort dispatcher: the one authoritative home for the ordering
// precedence. Ordering is a property of the dimension, not of the axis;
// every figure axis routes through here. Precedence:
//
//   1. An absent axis gets NO sort. Load-bearing for tables: panther's group
//      promotion carries `memberSort ?? groupSort`, so a sort supplied for an
//      absent member axis would discard the group's own sort.
//   2. The value props' axis (VALUE_PROPS) gets NO sort: the unpivot makes
//      its members in declared order, and the module author's declared order
//      IS the natural order of the value-props dimension. The band chart also
//      pairs its series by position, so a sort there would pair the wrong
//      series without an error.
//   3. The user's customValueOrder wins (an explicit choice beats every rule,
//      chronology included), with the roll-up sentinel folded in by
//      getCustomOrderSort.
//   4. Period dims are chronological, always: see getPeriodAxisSort for why
//      fixed-width ids make plain "by-id" chronological.
//   5. The rolled-up dimension is alphabetical with the sentinel pinned.
//      Dimension-keyed, so a duplicate disOpt entry on another axis pins
//      there too (it reads the same grid column, sentinel included).
//   6. A catalog-ordered dimension (CATALOG_ORDERED_DISAGGREGATION_OPTIONS:
//      HMIS, HFA and ICEH indicators, the HFA taxonomies, ICEH strata) gets
//      the catalog order on whichever axis it occupies.
//   7. Everything else is alphabetical by displayed label, sentinel-pinned
//      when the roll-up is active (the pins are id-keyed no-ops on axes
//      without sentinel rows).
// `catalogIdOrder` is the ATTACHED PACKAGE's catalog: every entry's id in its
// stamped order (HMIS dictionary order, HFA workbook and category-manager
// order, ICEH_STRAT_INFO order). Unconditional: a package always carries a
// catalog, so there is no fallback.
export function getAxisSort(
  config: PresentationObjectConfig,
  axisProp: AxisProp | undefined,
  catalogIdOrder: string[],
): MemberSortConfig | undefined {
  if (axisProp === undefined || axisProp === VALUE_PROPS) {
    return undefined;
  }
  const customOrder = getCustomOrderForAxis(config, axisProp);
  if (customOrder) {
    return getCustomOrderSort(config, customOrder, axisProp);
  }
  const periodSort = getPeriodAxisSort(axisProp);
  if (periodSort) {
    return periodSort;
  }
  if (isRollupActive(config) && getRollupDimension(config) === axisProp) {
    return getRollupAwareSort(config);
  }
  if (CATALOG_ORDERED_DISAGGREGATION_OPTIONS.has(axisProp)) {
    return { byIdOrder: catalogIdOrder };
  }
  return getRollupAwareSort(config);
}

export function getTimeseriesJsonDataConfigFromPresentationObjectConfig(
  resultsValue: ResultsValueForVisualization,
  config: PresentationObjectConfig,
  effectiveValueProps: string[],
  indicatorLabelReplacements: Record<string, string>,
  catalogIdOrder: string[],
  localization: Pick<FigureLocalization, "language" | "countryIso3">,
  scope: FigureScope,
  jsonArray: JsonArrayRow[],
): TimeseriesJsonDataConfig {
  if (config.d.type !== "timeseries") {
    throw new Error("Bad config type");
  }
  if (!config.d.timeseriesGrouping) {
    throw new Error("Timeseries config missing timeseriesGrouping");
  }

  const periodType = periodOptionToPeriodType(config.d.timeseriesGrouping);

  const seriesProp = getDisaggregatorDisplayProp(resultsValue, config, [
    "series",
  ], effectiveValueProps) ?? VALUE_PROPS;
  const paneProp = getDisaggregatorDisplayProp(
    resultsValue,
    config,
    ["cell"],
    effectiveValueProps,
  );
  const laneProp = getDisaggregatorDisplayProp(resultsValue, config, [
    "col",
    "colGroup",
  ], effectiveValueProps);
  const tierProp = getDisaggregatorDisplayProp(resultsValue, config, [
    "row",
    "rowGroup",
  ], effectiveValueProps);
  const { unpivot, valueProp } = figureValueColumns({
    type: "timeseries",
    valueProps: effectiveValueProps,
    valuePropsOnSlot: [seriesProp, paneProp, laneProp, tierProp].includes(
      VALUE_PROPS,
    ),
    showSampleSizes: false,
    rows: jsonArray,
  });

  return {
    unpivot,
    valueProp,
    periodProp: config.d.timeseriesGrouping,
    periodType,
    seriesProp,
    paneProp,
    laneProp,
    tierProp,
    sort: {
      series: getAxisSort(config, seriesProp, catalogIdOrder),
      lane: getAxisSort(config, laneProp, catalogIdOrder),
      tier: getAxisSort(config, tierProp, catalogIdOrder),
      pane: getAxisSort(config, paneProp, catalogIdOrder),
    },
    labelReplacements: buildLabelReplacements(
      resultsValue,
      config,
      indicatorLabelReplacements,
      {},
      localization,
      scope,
      jsonArray,
    ),
  };
}

export function getTableJsonDataConfigFromPresentationObjectConfig(
  resultsValue: ResultsValueForVisualization,
  config: PresentationObjectConfig,
  effectiveValueProps: string[],
  indicatorLabelReplacements: Record<string, string>,
  catalogIdOrder: string[],
  localization: FigureLocalization,
  scope: FigureScope,
  jsonArray: JsonArrayRow[],
): TableJsonDataConfig {
  if (config.d.type !== "table") {
    throw new Error("Bad config type");
  }

  // Only force the value-prop axis onto columns when there's more than one value
  // prop to differentiate: otherwise this created a column header even when the
  // user configured no col/row disaggregator at all.
  const colProp = getDisaggregatorDisplayProp(
    resultsValue,
    config,
    ["col"],
    effectiveValueProps,
  ) ??
    (effectiveValueProps.length > 1 ? VALUE_PROPS : undefined);
  const rowProp = getDisaggregatorDisplayProp(
    resultsValue,
    config,
    ["row"],
    effectiveValueProps,
  );
  const colGroupProp = getDisaggregatorDisplayProp(resultsValue, config, [
    "colGroup",
  ], effectiveValueProps);
  const rowGroupProp = getDisaggregatorDisplayProp(resultsValue, config, [
    "rowGroup",
  ], effectiveValueProps);

  const dateLabelReplacements = getDateLabelReplacements(jsonArray, [
    colProp,
    rowProp,
    colGroupProp,
    rowGroupProp,
  ], localization.calendar);

  // No eligibility check: the server only emits __n_* for HFA facility-level
  // fetches, and the sample sizes are read only from the n columns the rows
  // hold. Stored figures from before the feature therefore render exactly as
  // they did.
  const valueColumns = figureValueColumns({
    type: "table",
    valueProps: effectiveValueProps,
    valuePropsOnSlot: [colProp, rowProp, colGroupProp, rowGroupProp].includes(
      VALUE_PROPS,
    ),
    showSampleSizes: config.s.showNValues === true,
    rows: jsonArray,
  });

  return {
    ...valueColumns,
    colProp,
    rowProp,
    colGroupProp,
    rowGroupProp,
    sort: {
      colGroup: getAxisSort(config, colGroupProp, catalogIdOrder),
      col: getAxisSort(config, colProp, catalogIdOrder),
      rowGroup: getAxisSort(config, rowGroupProp, catalogIdOrder),
      row: getAxisSort(config, rowProp, catalogIdOrder),
    },
    // The total row must not stretch auto conditional-formatting domains.
    liveDomainExcludeIds: isRollupActive(config) ? ROLLUP_PIN_IDS : undefined,
    labelReplacements: buildLabelReplacements(
      resultsValue,
      config,
      indicatorLabelReplacements,
      dateLabelReplacements,
      localization,
      scope,
      jsonArray,
    ),
  };
}

function getChartJsonDataConfig(
  resultsValue: ResultsValueForVisualization,
  config: PresentationObjectConfig,
  effectiveValueProps: string[],
  indicatorLabelReplacements: Record<string, string>,
  catalogIdOrder: string[],
  localization: FigureLocalization,
  scope: FigureScope,
  jsonArray: JsonArrayRow[],
): ChartOVJsonDataConfig {
  if (config.d.type !== "chart") {
    throw new Error("Bad config type");
  }

  const indicatorProp = getDisaggregatorDisplayProp(resultsValue, config, [
    "indicator",
  ], effectiveValueProps) ?? VALUE_PROPS;
  const seriesProp = getDisaggregatorDisplayProp(resultsValue, config, [
    "series",
  ], effectiveValueProps);
  const paneProp = getDisaggregatorDisplayProp(
    resultsValue,
    config,
    ["cell"],
    effectiveValueProps,
  );
  const laneProp = getDisaggregatorDisplayProp(resultsValue, config, [
    "col",
    "colGroup",
  ], effectiveValueProps);
  const tierProp = getDisaggregatorDisplayProp(resultsValue, config, [
    "row",
    "rowGroup",
  ], effectiveValueProps);

  const dateLabelReplacements = getDateLabelReplacements(jsonArray, [
    indicatorProp,
    seriesProp,
    paneProp,
    laneProp,
    tierProp,
  ], localization.calendar);
  const { unpivot, valueProp } = figureValueColumns({
    type: "chart",
    valueProps: effectiveValueProps,
    valuePropsOnSlot: [indicatorProp, seriesProp, paneProp, laneProp, tierProp]
      .includes(VALUE_PROPS),
    showSampleSizes: false,
    rows: jsonArray,
  });

  return {
    unpivot,
    valueProp,
    indicatorProp,
    seriesProp,
    paneProp,
    laneProp,
    tierProp,
    sort: {
      indicator: getAxisSort(config, indicatorProp, catalogIdOrder),
      series: getAxisSort(config, seriesProp, catalogIdOrder),
      lane: getAxisSort(config, laneProp, catalogIdOrder),
      tier: getAxisSort(config, tierProp, catalogIdOrder),
      pane: getAxisSort(config, paneProp, catalogIdOrder),
    },
    sortIndicatorValues: config.s.sortIndicatorValues,
    labelReplacements: buildLabelReplacements(
      resultsValue,
      config,
      indicatorLabelReplacements,
      dateLabelReplacements,
      localization,
      scope,
      jsonArray,
    ),
  };
}

export function getChartOVJsonDataConfigFromPresentationObjectConfig(
  resultsValue: ResultsValueForVisualization,
  config: PresentationObjectConfig,
  effectiveValueProps: string[],
  indicatorLabelReplacements: Record<string, string>,
  catalogIdOrder: string[],
  localization: FigureLocalization,
  scope: FigureScope,
  jsonArray: JsonArrayRow[],
): ChartOVJsonDataConfig {
  return {
    ...getChartJsonDataConfig(
      resultsValue,
      config,
      effectiveValueProps,
      indicatorLabelReplacements,
      catalogIdOrder,
      localization,
      scope,
      jsonArray,
    ),
    membership: { indicator: "unbalanced", lane: "unbalanced" },
    proportional: { lanes: true, panes: true },
  };
}

// Pie: slices are the series axis and `indicator` is the repeat dimension
// (one pie per indicator, tiled inside each sub-chart, costing no
// disaggregation axis); no roll-up (a total slice inside its own parts would
// double the whole: the gate in isRollupCandidateDimension keeps rollup off
// pie, so plain sorts suffice) and no date label replacements (time dims are
// never offered for pie). Slot lookups are single-slot: pie's slot set has no
// group slots and convertVisualizationType remaps rowGroup/colGroup on the way
// in. No value-props fallback on seriesProp: with values defaulting to "cell",
// that would put the value props on two axes; an empty Slices slot rendering
// one full circle per pie is the accepted degenerate case, and the normal one
// in completion mode.
//
// `total` is set only in completion mode: panther otherwise defaults to "sum",
// normalizing each pie by its own slice sum.
export function getPieJsonDataConfigFromPresentationObjectConfig(
  resultsValue: ResultsValueForVisualization,
  config: PresentationObjectConfig,
  effectiveValueProps: string[],
  indicatorLabelReplacements: Record<string, string>,
  catalogIdOrder: string[],
  localization: Pick<FigureLocalization, "language" | "countryIso3">,
  scope: FigureScope,
  effectiveFormatAs: IndicatorFormat,
  jsonArray: JsonArrayRow[],
): PieJsonDataConfig {
  if (config.d.type !== "pie") {
    throw new Error("Bad config type");
  }
  const seriesProp = getDisaggregatorDisplayProp(resultsValue, config, [
    "series",
  ], effectiveValueProps);
  const indicatorProp = getDisaggregatorDisplayProp(resultsValue, config, [
    "indicator",
  ], effectiveValueProps);
  const paneProp = getDisaggregatorDisplayProp(
    resultsValue,
    config,
    ["cell"],
    effectiveValueProps,
  );
  const laneProp = getDisaggregatorDisplayProp(
    resultsValue,
    config,
    ["col"],
    effectiveValueProps,
  );
  const tierProp = getDisaggregatorDisplayProp(
    resultsValue,
    config,
    ["row"],
    effectiveValueProps,
  );
  const { unpivot, valueProp } = figureValueColumns({
    type: "pie",
    valueProps: effectiveValueProps,
    valuePropsOnSlot: [seriesProp, indicatorProp, paneProp, laneProp, tierProp]
      .includes(VALUE_PROPS),
    showSampleSizes: false,
    rows: jsonArray,
  });
  return {
    unpivot,
    valueProp,
    seriesProp,
    indicatorProp,
    paneProp,
    laneProp,
    tierProp,
    total: isPieCompletionMode(config, effectiveFormatAs)
      ? PIE_COMPLETION_TOTAL
      : undefined,
    sort: {
      // Slices sort applies under "none" only (panther gates sort.series on
      // sortSeriesValues); the Pies repeat axis is always sorted.
      series: getAxisSort(config, seriesProp, catalogIdOrder),
      indicator: getAxisSort(config, indicatorProp, catalogIdOrder),
      pane: getAxisSort(config, paneProp, catalogIdOrder),
      tier: getAxisSort(config, tierProp, catalogIdOrder),
      lane: getAxisSort(config, laneProp, catalogIdOrder),
    },
    sortSeriesValues: config.s.sortIndicatorValues,
    groupSmallSlices: config.s.pieGroupSmallSlices
      ? {
        threshold: config.s.pieGroupSmallSlices,
        label: pickLang(localization.language, {
          en: "Other",
          fr: "Autre",
          pt: "Outro",
        }),
      }
      : undefined,
    labelReplacements: buildLabelReplacements(
      resultsValue,
      config,
      indicatorLabelReplacements,
      {},
      localization,
      scope,
      jsonArray,
    ),
  };
}

export function getChartOHJsonDataConfigFromPresentationObjectConfig(
  resultsValue: ResultsValueForVisualization,
  config: PresentationObjectConfig,
  effectiveValueProps: string[],
  indicatorLabelReplacements: Record<string, string>,
  catalogIdOrder: string[],
  localization: FigureLocalization,
  scope: FigureScope,
  jsonArray: JsonArrayRow[],
): ChartOHJsonDataConfig {
  return {
    ...getChartJsonDataConfig(
      resultsValue,
      config,
      effectiveValueProps,
      indicatorLabelReplacements,
      catalogIdOrder,
      localization,
      scope,
      jsonArray,
    ),
    membership: { indicator: "unbalanced", tier: "unbalanced" },
    proportional: { tiers: true, panes: true },
  };
}
