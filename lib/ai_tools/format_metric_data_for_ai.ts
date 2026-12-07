import type {
  AiMetricQuery,
  DisaggregationOption,
  GenericLongFormFetchConfig,
  IndicatorFormat,
  IndicatorMetadata,
  ItemsHolderPresentationObject,
  JsonArrayItem,
  MetricAIDescription,
  MetricFormatAs,
  MetricWithStatus,
  PeriodBounds,
  PresentationObjectConfig,
} from "../types/mod.ts";
import type { TranslatableString } from "../translate/types.ts";
import { ICEH_STRAT_INFO } from "../types/iceh_strats.ts";
import {
  bucketLabels,
  isSymmetricAroundZero,
  legendBucketOrder,
  type ThresholdsRule,
} from "../types/conditional_formatting.ts";
import { scaleValueForFormat } from "../indicator_value_scale.ts";
import { INDICATOR_DISAGGREGATION_OPTIONS } from "../types/disaggregation_options.ts";
import {
  inferPeriodFormatFromValue,
  periodOption,
} from "../types/period_options.ts";
import { getFiltersWithReplicant } from "../get_fetch_config_from_po.ts";
import { isSampleNProp, sampleNProp } from "../sample_n.ts";
import { csvCell } from "../utils.ts";
import { AIToolFailure } from "@timroberton/panther";
import type { AIToolEnv } from "./env.ts";
import {
  resolveReadFilters,
  validateMetricInputsAgainstValueInfo,
} from "./content_validators.ts";
import { AI_DATA_ROWS_MAX } from "./read_bounds.ts";

export function inferPeriodFilter(
  startDate: number | undefined,
  endDate: number | undefined,
): { filterType: "custom"; min: number; max: number } | undefined {
  if (startDate == null || endDate == null) return undefined;
  // The value self-identifies its format downstream: no periodOption needed.
  return { filterType: "custom", min: startDate, max: endDate };
}

export async function getMetricDataForAI(
  env: AIToolEnv,
  query: AiMetricQuery,
  metrics: MetricWithStatus[],
  valuesFilter?: string[],
  aiDescription?: MetricAIDescription,
  periodFilterOverride?: GenericLongFormFetchConfig["periodFilter"],
  // dropUnknownFilterValues: see resolveReadFilters. The model's own reads
  // set it; a figure's excerpt reads a stored config and does not.
  options?: { dropUnknownFilterValues?: boolean },
): Promise<string> {
  const {
    metricId,
    disaggregations: inputDisaggregations,
    filters: inputFilters,
    startDate,
    endDate,
  } = query;
  const disaggregations = (inputDisaggregations ??
    []) as DisaggregationOption[];
  let filters = (inputFilters ?? []) as {
    disOpt: DisaggregationOption;
    values: (string | number)[];
  }[];
  const notes: string[] = [];
  const dateRangeFilter = inferPeriodFilter(startDate, endDate);
  const periodFilter = periodFilterOverride ?? dateRangeFilter;

  const metric = metrics.find((m) => m.id === metricId);
  if (!metric) throw new AIToolFailure(`Metric "${metricId}" not found`);

  // ONE value-info read serves two purposes: validating the query's filters
  // and date range against the metric's real dimensions and bounds (fail
  // fast, before the items query: a caller-supplied periodFilterOverride is
  // engine-typed, not a model input, and is not checked), and the "Period
  // coverage" line: the metric's FULL range, independent of this query's
  // filters, which lets the model tell "the data ends here" from "I didn't
  // ask for later periods". Context, not data: a failed read skips both
  // rather than failing the tool.
  const valueInfoRes = await env.getResultsValueInfo(metricId);
  if (valueInfoRes.success) {
    const resolved = resolveReadFilters(
      valueInfoRes.data,
      metricId,
      filters,
      options?.dropUnknownFilterValues === true,
    );
    filters = resolved.filters;
    notes.push(...resolved.notes);
    validateMetricInputsAgainstValueInfo(
      valueInfoRes.data,
      metricId,
      filters,
      dateRangeFilter,
    );
  }
  const periodCoverage = valueInfoRes.success
    ? valueInfoRes.data.periodBounds ?? null
    : undefined;

  // Auto-merge required disaggregations (AI doesn't need to specify them)
  const requiredDisaggregationOptions = metric.disaggregationOptions
    .filter((opt) => opt.isRequired)
    .map((opt) => opt.value);
  const allDisaggregations = [
    ...requiredDisaggregationOptions,
    ...disaggregations,
  ];
  const uniqueDisaggregations = [
    ...new Set(allDisaggregations),
  ] as DisaggregationOption[];

  // Determine which value properties to fetch
  const valuePropsToFetch = valuesFilter && valuesFilter.length > 0
    ? valuesFilter.filter((vf) => metric.valueProps.includes(vf))
    : metric.valueProps;

  // Build fetchConfig. The admin-area roll-up row is DELIBERATELY excluded from
  // AI data: a total row mixed into the long-form rows would invite double
  // counting in the model's sums. Callers that mirror a viz with the roll-up
  // enabled must say so in the context text (see format_viz_editor_for_ai).
  const fetchConfig: GenericLongFormFetchConfig = metric
      .catalogExpressionEvaluation
    // A catalog-evaluated metric: the wire carries the declared ingredient
    // columns, SUMmed, and the server returns one computed `value`. Its
    // valueProps are ["value"], which is NOT a column of the results object,
    // so without this branch every query is rejected by the server guard that
    // admits only the declared ingredient props. Same wire/display split as
    // the PAE branch below.
    ? {
      values: metric.catalogExpressionEvaluation.ingredientProps.map(
        (prop) => ({ prop, func: "SUM" as const }),
      ),
      groupBys: uniqueDisaggregations,
      filters: filters,
      periodFilter,
      postAggregationExpression: undefined,
      rollupDim: undefined,
    }
    : metric.postAggregationExpression
    ? {
      values: metric.postAggregationExpression.ingredientValues,
      groupBys: uniqueDisaggregations,
      filters: filters,
      periodFilter,
      postAggregationExpression: metric.postAggregationExpression.expression,
      rollupDim: undefined,
    }
    : {
      values: valuePropsToFetch.map((prop) => ({
        prop,
        func: metric.valueFunc,
      })),
      groupBys: uniqueDisaggregations,
      filters: filters,
      periodFilter,
      postAggregationExpression: undefined,
      rollupDim: undefined,
    };

  const res = await env.getItems({
    resultsObjectId: metric.resultsObjectId,
    fetchConfig,
  });
  if (!res.success) {
    throw new AIToolFailure(res.err);
  }
  const itemsHolder = res.data;

  const indicatorMetadata = itemsHolder.status === "ok"
    ? itemsHolder.indicatorMetadata
    : [];

  // uniqueDisaggregations, not the model's own list: the required options were
  // merged into the QUERY, so they are real columns of the rows below. The
  // model's own list would leave the indicator dimension out of the Dimension
  // Summary and write its ids as value cells.
  return formatItemsAsMarkdown(
    itemsHolder,
    metric,
    uniqueDisaggregations,
    filters,
    periodFilter,
    aiDescription,
    indicatorMetadata,
    periodCoverage,
    notes,
  );
}

// The finest period column the rows carry, and its extent over them.
function periodRangeOfRows(
  items: JsonArrayItem[],
): { column: string; min: number; max: number } | undefined {
  const first = items[0];
  if (first === undefined) return undefined;
  const column = periodOption.options.find((c) => c in first);
  if (column === undefined) return undefined;
  let min = Infinity;
  let max = -Infinity;
  for (const item of items) {
    const value = Number(item[column]);
    if (!Number.isFinite(value)) continue;
    min = Math.min(min, value);
    max = Math.max(max, value);
  }
  return min <= max ? { column, min, max } : undefined;
}

function toStr(val: TranslatableString): string {
  if (typeof val === "string") return val;
  return val.en;
}

export function metricIdentityLines(metric: MetricWithStatus): string[] {
  return [
    `**Metric ID (metricId):** ${metric.id}`,
    `**Metric Label:** ${metric.label}${
      metric.variantLabel ? ` [${metric.variantLabel}]` : ""
    }`,
  ];
}

// The metric's full range, whatever a read's own filters: null = the metric
// is not time-indexed.
export function periodCoverageLine(
  periodCoverage: PeriodBounds | null,
): string {
  return periodCoverage === null
    ? "**Period coverage (all data for this metric):** not time-indexed"
    : `**Period coverage (all data for this metric):** ${
      inferPeriodFormatFromValue(periodCoverage.min) ?? "unknown"
    } ${periodCoverage.min} to ${periodCoverage.max}`;
}

function formatItemsAsMarkdown(
  itemsHolder: ItemsHolderPresentationObject,
  metric: MetricWithStatus,
  disaggregations: DisaggregationOption[],
  filters?: { disOpt: DisaggregationOption; values: (string | number)[] }[],
  periodFilter?: GenericLongFormFetchConfig["periodFilter"],
  aiDescription?: MetricAIDescription,
  indicatorMetadata?: IndicatorMetadata[],
  // null = the metric is not time-indexed; undefined = unknown (value info
  // could not be read), which prints nothing.
  periodCoverage?: PeriodBounds | null,
  // What the read changed about the query it was given.
  notes?: string[],
): string {
  const lines: string[] = [];
  const metadataById = new Map(indicatorMetadata?.map((m) => [m.id, m]) ?? []);
  const formatFor = resolveItemFormat(metric.formatAs, metadataById);
  const rowFormats = itemsHolder.status === "ok"
    ? [...new Set(itemsHolder.items.map(formatFor))]
    : [];
  const overCeiling = itemsHolder.status === "ok" &&
    itemsHolder.items.length > AI_DATA_ROWS_MAX;

  lines.push("# METRIC DATA");
  lines.push("=".repeat(80));
  lines.push("");
  lines.push(...metricIdentityLines(metric));
  lines.push(
    formatLine(
      metric.formatAs === "indicator" ? rowFormats : [metric.formatAs],
      overCeiling,
    ),
  );

  for (const note of notes ?? []) {
    lines.push("");
    lines.push(`**NOTE:** ${note}`);
  }

  if (metric.valueProps.length > 0) {
    lines.push("");
    lines.push("**Value properties:**");
    for (const prop of metric.valueProps) {
      const propLabel = metric.valueLabelReplacements?.[prop] || prop;
      lines.push(`  - ${prop}: ${propLabel}`);
    }
  }

  if (metric.importantNotes) {
    lines.push("");
    lines.push(`**IMPORTANT:** ${metric.importantNotes}`);
  }

  if (aiDescription) {
    lines.push("");
    if (aiDescription.methodology) {
      lines.push(`**Methodology:** ${toStr(aiDescription.methodology)}`);
    }
    if (aiDescription.interpretation) {
      lines.push(`**Interpretation:** ${toStr(aiDescription.interpretation)}`);
    }
    if (aiDescription.typicalRange) {
      lines.push(`**Typical range:** ${toStr(aiDescription.typicalRange)}`);
    }
    if (aiDescription.caveats) {
      lines.push(`**Caveats:** ${toStr(aiDescription.caveats)}`);
    }
    if (aiDescription.disaggregationGuidance) {
      lines.push(
        `**Disaggregation guidance:** ${
          toStr(aiDescription.disaggregationGuidance)
        }`,
      );
    }
  }

  lines.push("");

  if (itemsHolder.status === "too_many_items") {
    lines.push(
      "**STATUS: Too many items - add filters, narrow the period, or remove disaggregations to narrow results**",
    );
    return lines.join("\n");
  }

  if (itemsHolder.status === "no_data_available") {
    lines.push("**STATUS: No data available**");
    return lines.join("\n");
  }

  const items = itemsHolder.items;

  if (disaggregations.length > 0) {
    lines.push("**Disaggregated by:** " + disaggregations.join(", "));
    lines.push("");
  }

  if (periodCoverage !== undefined) {
    lines.push(periodCoverageLine(periodCoverage));
    lines.push("");
  }

  if (filters && filters.length > 0) {
    lines.push("**Filtered by:**");
    for (const f of filters) {
      lines.push(`- ${f.disOpt}: ${f.values.join(", ")}`);
    }
    lines.push("");
  }

  if (periodFilter) {
    if (periodFilter.filterType === "custom") {
      lines.push(
        `**Period filter:** ${
          inferPeriodFormatFromValue(periodFilter.min) ?? "unknown"
        } from ${periodFilter.min} to ${periodFilter.max}`,
      );
    } else if (periodFilter.filterType === "from_month") {
      // from_month's stored max is ignored at query time ("to present").
      lines.push(
        `**Period filter:** from ${periodFilter.min} to present (extends automatically as new data lands)`,
      );
    } else if (periodFilter.filterType === "last_n_months") {
      lines.push(`**Period filter:** last ${periodFilter.nMonths} months`);
    } else if (periodFilter.filterType === "last_calendar_year") {
      lines.push(`**Period filter:** last calendar year`);
    } else if (periodFilter.filterType === "last_n_calendar_years") {
      lines.push(
        `**Period filter:** last ${periodFilter.nYears} calendar years`,
      );
    } else if (periodFilter.filterType === "last_calendar_quarter") {
      lines.push(`**Period filter:** last calendar quarter`);
    } else if (periodFilter.filterType === "last_n_calendar_quarters") {
      lines.push(
        `**Period filter:** last ${periodFilter.nQuarters} calendar quarters`,
      );
    }
    lines.push("");
  }

  // dateRange is the period window the query resolved to, which a custom
  // filter sets to the requested bounds whatever the data holds; the rows'
  // own period column gives the range the data actually covers.
  const rowsRange = periodRangeOfRows(items);
  if (rowsRange !== undefined) {
    lines.push(
      `**Time range in data:** ${rowsRange.column} (${rowsRange.min} to ${rowsRange.max})`,
    );
    lines.push("");
  } else if (itemsHolder.dateRange) {
    lines.push(
      `**Period window:** ${
        inferPeriodFormatFromValue(itemsHolder.dateRange.min) ?? "unknown"
      } (${itemsHolder.dateRange.min} to ${itemsHolder.dateRange.max}); each row aggregates the periods in this window that hold data`,
    );
    lines.push("");
  }

  lines.push(`**Total rows:** ${items.length}`);
  lines.push("");

  if (items.length === 0) {
    lines.push("*No data available*");
    return lines.join("\n");
  }

  // Dimension summary (only for disaggregation dimensions, not value columns).
  // Sample-size columns are not columns of their own: each is written into
  // its value's cell below, so the n is read beside the value it qualifies.
  const columns = Object.keys(items[0]).filter((col) => !isSampleNProp(col));
  const hasSampleN = Object.keys(items[0]).some(isSampleNProp);
  const dimensionColumns = columns.filter((col) =>
    disaggregations.includes(col as DisaggregationOption)
  );
  const valueColumns = columns.filter((col) => !dimensionColumns.includes(col));

  if (dimensionColumns.length > 0) {
    const dimensionStats = getDimensionStats(items, dimensionColumns);
    lines.push("## Dimension Summary");
    lines.push("");
    for (const col of dimensionColumns) {
      const stats = dimensionStats[col];
      if (stats && stats.uniqueCount > 0) {
        lines.push(
          `**${col}:** ${stats.uniqueCount} unique value${
            stats.uniqueCount === 1 ? "" : "s"
          }`,
        );
        if (stats.uniqueCount <= 20) {
          const valuesWithLabels = stats.uniqueValues.map((val) => {
            const meta = metadataById.get(val);
            // Direction and thresholds, where the indicator declares them,
            // are what "good"/"bad" means for that row.
            const notes = meta ? describeIndicatorFacts(meta) : [];
            if (meta?.label && meta.label !== val) {
              return notes.length > 0
                ? `${val} (${meta.label} — ${notes.join("; ")})`
                : `${val} (${meta.label})`;
            }
            if (notes.length > 0) {
              return `${val} (${notes.join("; ")})`;
            }
            if (col === "strat") {
              const stratInfo =
                ICEH_STRAT_INFO[val as keyof typeof ICEH_STRAT_INFO];
              if (stratInfo) return `${val} (${stratInfo.label})`;
            }
            return val;
          });
          lines.push(`  ${valuesWithLabels.join(", ")}`);
        }
      }
    }
    lines.push("");
  }

  // No partial rows: a comparison over some of the rows would be read as a
  // claim about all of them.
  if (overCeiling) {
    lines.push(
      `**STATUS: ${items.length} rows, more than the ${AI_DATA_ROWS_MAX} a read writes, so no rows are written.** Add a filter, narrow the period or remove a disaggregation to read fewer rows. get_dimension_values with metricId "${metric.id}" lists a dimension's values to filter by.`,
    );
    return lines.join("\n");
  }

  lines.push("## Data (CSV)");
  lines.push("");
  if (hasSampleN) {
    lines.push(
      "Values are followed by `(n=…)`: the number of surveyed facilities contributing to that value. Only survey (HFA) metrics carry it.",
    );
    lines.push("");
  }
  lines.push(
    formatLongCSV(
      items,
      dimensionColumns,
      valueColumns,
      formatFor,
      rowFormats.length > 1,
    ),
  );

  return lines.join("\n");
}

const FORMAT_UNITS: Partial<Record<IndicatorFormat, string>> = {
  percent: "written as 0-1 fractions",
  rate_per_10k: "written already scaled to counts per 10,000",
};

// An "indicator" metric with no rows has no format to state.
function formatLine(
  formats: IndicatorFormat[],
  rowsOmitted: boolean,
): string {
  if (formats.length === 0) {
    return "**Format:** varies by indicator";
  }
  if (formats.length === 1) {
    const unit = FORMAT_UNITS[formats[0]];
    return `**Format:** ${formats[0]}${
      unit === undefined ? "" : ` (values are ${unit})`
    }`;
  }
  if (rowsOmitted) {
    return `**Format:** varies by indicator (${formats.join(", ")})`;
  }
  const notes = formats.flatMap((f) => {
    const unit = FORMAT_UNITS[f];
    return unit === undefined ? [] : [`${f} values are ${unit}`];
  });
  return `**Format:** varies by indicator: the format column gives each row's${
    notes.length > 0 ? ` (${notes.join("; ")})` : ""
  }`;
}

// A stored value in DISPLAY units, a percent with its sign.
export function formatIndicatorValue(
  value: number,
  formatAs: IndicatorFormat,
): string {
  const scaled = scaleValueForFormat(value, formatAs);
  return formatAs === "percent" ? `${scaled}%` : String(scaled);
}

// The interpretation facts an indicator declares, for a model reading its
// values: direction, then thresholds, then target. Direction is stated on its
// own, whatever the rule: a rule symmetric around zero prints "within"
// wording with no better side, yet which side is good is still the
// indicator's fact. A package written before the indicator carried its own
// direction has it only in the rule's key.
export function describeIndicatorFacts(
  meta: Pick<
    IndicatorMetadata,
    "format_as" | "thresholds" | "direction" | "target"
  >,
): string[] {
  const formatAs = meta.format_as ?? "number";
  const direction = meta.direction ?? meta.thresholds?.direction;
  return [
    ...(direction ? [direction.replaceAll("-", " ")] : []),
    ...(meta.thresholds
      ? [formatIndicatorThresholds(meta.thresholds, formatAs)]
      : []),
    ...(meta.target !== undefined
      ? [`target ${formatIndicatorValue(meta.target, formatAs)}`]
      : []),
  ];
}

// "On track ≥ 80%; Progress needed ≥ 70%; Not on track < 70%" from the
// indicator's own CF rule: every bucket, best first, with the bound that
// admits it under THE boundary rule (thresholdBucketIndex: an authored label
// gets its operator and cutoff appended; an unlabelled bucket prints the
// derived wording, which already carries them). Cutoffs are printed in
// DISPLAY units: percent points, counts per 10,000, while the CSV prints
// percent values as 0-1 fractions, so the unit is spelled out. The direction
// is not restated here: describeIndicatorFacts prints it once.
export function formatIndicatorThresholds(
  rule: ThresholdsRule,
  formatAs: IndicatorFormat,
): string {
  const fmt = (v: number) => formatIndicatorValue(v, formatAs);
  const labels = bucketLabels(rule, fmt, "en");
  const direction = rule.direction ?? "higher-is-better";
  const symmetric = isSymmetricAroundZero(rule.cutoffs);
  const n = rule.buckets.length;
  const bandText = (i: number): string => {
    const authored = rule.buckets[i].label;
    if (authored === undefined || symmetric) return labels[i];
    if (direction === "lower-is-better") {
      return i === n - 1
        ? `${authored} > ${fmt(rule.cutoffs[i - 1])}`
        : `${authored} ≤ ${fmt(rule.cutoffs[i])}`;
    }
    return i === 0
      ? `${authored} < ${fmt(rule.cutoffs[0])}`
      : `${authored} ≥ ${fmt(rule.cutoffs[i - 1])}`;
  };
  const bands = legendBucketOrder(rule).map(bandText);
  const unit = formatAs === "percent"
    ? " (the CSV shows 0-1 fractions)"
    : formatAs === "rate_per_10k"
    ? " (per 10,000)"
    : "";
  return bands.join("; ") + unit;
}

function getDimensionStats(
  items: JsonArrayItem[],
  columns: string[],
): Record<string, { uniqueCount: number; uniqueValues: string[] }> {
  const stats: Record<string, { uniqueCount: number; uniqueValues: string[] }> =
    {};

  for (const col of columns) {
    const uniqueValues = new Set<string>();
    for (const item of items) {
      const val = item[col];
      if (val !== undefined && val !== null && val !== "") {
        uniqueValues.add(String(val));
      }
    }
    stats[col] = {
      uniqueCount: uniqueValues.size,
      uniqueValues: Array.from(uniqueValues).sort(),
    };
  }

  return stats;
}

// The format of ONE row's value. A "percent"/"number" metric owns its format
// and every row shares it; an "indicator" metric's rows are each in their own
// indicator's format, read off the row's indicator dimension. Rows whose
// indicator declares nothing fall back to "number": the same honest answer
// the renderer's collapse gives.
function resolveItemFormat(
  metricFormatAs: MetricFormatAs,
  metadataById: Map<string, IndicatorMetadata>,
): (item: JsonArrayItem) => IndicatorFormat {
  if (metricFormatAs !== "indicator") {
    return () => metricFormatAs;
  }
  return (item) => {
    for (const disOpt of INDICATOR_DISAGGREGATION_OPTIONS) {
      const val = item[disOpt];
      if (typeof val !== "string") continue;
      const format = metadataById.get(val)?.format_as;
      if (format !== undefined) return format;
    }
    return "number";
  };
}

// A CSV cell, in the units the model is told to read. percent stays a 0-1
// fraction (3 decimals, so a sub-1% value survives); rate_per_10k is scaled to
// its per-10,000 count, because a bare rate at ANY shared decimal count rounds
// to 0.000: the whole column read as zeros.
function formatIndicatorValueForCsv(
  val: unknown,
  formatAs: IndicatorFormat,
): string {
  if (val === undefined || val === null || val === "") return "";
  const num = parseFloat(String(val));
  if (isNaN(num)) return csvCell(String(val));
  if (formatAs === "rate_per_10k") return (num * 10000).toFixed(2);
  return num.toFixed(formatAs === "number" ? 2 : 3);
}

// One row per combination of dimension values: every dimension cell as
// written, so an id, a label or a period such as 202301 reads as the data
// holds it, then the row's format when the rows hold more than one, then the
// value cells.
function formatLongCSV(
  items: JsonArrayItem[],
  dimensionColumns: string[],
  valueColumns: string[],
  formatFor: (item: JsonArrayItem) => IndicatorFormat,
  withFormatColumn: boolean,
): string {
  const header = [
    ...dimensionColumns,
    ...(withFormatColumn ? ["format"] : []),
    ...valueColumns,
  ].map(csvCell).join(",");
  const rows = items.map((item) => {
    const format = formatFor(item);
    return [
      ...dimensionColumns.map((col) => csvCell(String(item[col] ?? ""))),
      ...(withFormatColumn ? [format] : []),
      ...valueColumns.map((col) => formatValueWithN(item, col, format)),
    ].join(",");
  });
  return [header, ...rows].join("\n");
}

// A value plus its sample size, as one cell: "0.453 (n=120)". The count is
// written plain: a thousands separator would put a comma in the cell.
function formatValueWithN(
  item: JsonArrayItem,
  col: string,
  formatAs: IndicatorFormat,
): string {
  const formatted = formatIndicatorValueForCsv(item[col], formatAs);
  if (formatted === "") {
    return formatted;
  }
  const raw = item[sampleNProp(col)];
  const n = typeof raw === "number"
    ? raw
    : typeof raw === "string" && raw.trim() !== ""
    ? Number(raw)
    : NaN;
  if (!Number.isFinite(n) || n <= 0) {
    return formatted;
  }
  return `${formatted} (n=${n})`;
}

export async function getDataFromConfig(
  env: AIToolEnv,
  metricId: string,
  metrics: MetricWithStatus[],
  config: PresentationObjectConfig,
  aiDescription?: MetricAIDescription,
): Promise<string> {
  const disaggregations = config.d.disaggregateBy.map((d) => d.disOpt);
  if (config.d.type === "timeseries") {
    if (!config.d.timeseriesGrouping) {
      throw new Error("Timeseries config missing timeseriesGrouping");
    }
    disaggregations.push(config.d.timeseriesGrouping);
  }

  // Fold in the replicant pin so the excerpt matches what the figure renders
  // (the figure's items are filtered to selectedReplicantValue). Only when a
  // value is actually selected: otherwise getFiltersWithReplicant would pin the
  // "UNSELECTED" sentinel and return no rows (the viz editor's live config may
  // leave the replicant unresolved).
  const filters = config.d.selectedReplicantValue
    ? getFiltersWithReplicant(config)
    : config.d.filterBy;

  const query: AiMetricQuery = {
    metricId,
    disaggregations,
    filters,
  };
  return await getMetricDataForAI(
    env,
    query,
    metrics,
    config.d.valuesFilter,
    aiDescription,
    config.d.periodFilter,
  );
}
