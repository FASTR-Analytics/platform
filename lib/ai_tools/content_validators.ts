import type {
  AiMetricQuery,
  DisaggregationOption,
  MetricWithStatus,
  ResultsValueInfoForPresentationObject,
} from "../types/mod.ts";
import { inferPeriodFormatFromValue } from "../types/period_options.ts";
import { convertPeriodValue } from "../convert_period_value.ts";
import { AIToolFailure } from "@timroberton/panther";
import type { AIToolEnv } from "./env.ts";
import { formatValueListForAI } from "./format_value_list_for_ai.ts";

// The metric-query validators both surfaces run (get_metric_data). The
// slide/report content validators are SPA-only and live in the client
// (products/copilot/_shared/content_validators.ts); the two
// primitives below are exported because that file's validatePresetOverrides
// composes them: one filter validator and one date-range validator for
// every startDate/endDate surface, never a second copy.

function isPeriodIdValid(val: number): boolean {
  const str = String(val);
  if (str.length !== 6) return false;
  const year = Math.floor(val / 100);
  const month = val % 100;
  return year >= 1900 && year <= 2100 && month >= 1 && month <= 12;
}

function isQuarterIdValid(val: number): boolean {
  const str = String(val);
  if (str.length !== 5) return false;
  const year = Math.floor(val / 10);
  const quarter = val % 10;
  return year >= 1900 && year <= 2100 && quarter >= 1 && quarter <= 4;
}

export function validateFilters(
  filters:
    | { disOpt: DisaggregationOption; values: (string | number)[] }[]
    | undefined,
  metricId: string,
  metric?: MetricWithStatus,
): void {
  if (!filters || !metric) return;

  const availableDims = metric.disaggregationOptions.map((opt) => opt.value);
  const unavailable = filters.filter(
    (f) => !availableDims.includes(f.disOpt),
  );
  if (unavailable.length > 0) {
    throw new AIToolFailure(
      `Filter dimension(s) not available for metric "${metricId}": ${
        unavailable.map((f) => f.disOpt).join(", ")
      }. Available dimensions: ${availableDims.join(", ")}`,
    );
  }
}

export function validateAiMetricQuery(
  query: AiMetricQuery,
  metric?: MetricWithStatus,
): void {
  if (query.disaggregations && metric) {
    const availableDims = metric.disaggregationOptions.map((opt) => opt.value);
    const unavailable = query.disaggregations.filter(
      (d) => !availableDims.includes(d),
    );
    if (unavailable.length > 0) {
      throw new AIToolFailure(
        `Disaggregation(s) not available for metric "${query.metricId}": ${
          unavailable.join(", ")
        }. Available dimensions: ${availableDims.join(", ")}`,
      );
    }
  }

  validateFilters(query.filters, query.metricId, metric);
  validateDateRange(query.startDate, query.endDate);
}

// One date-range validator for every startDate/endDate surface
// (get_metric_data queries AND from_metric preset overrides): the two used
// to diverge, so an invalid period id one path rejected could reach a stored
// figure config through the other.
export function validateDateRange(
  startDate: number | undefined,
  endDate: number | undefined,
): void {
  // One-sided input used to be silently ignored: the tool reported success
  // while the stored config / query carried no period filter at all (the
  // schema says "must be used together", but saying it is not enforcing it).
  if ((startDate != null) !== (endDate != null)) {
    throw new AIToolFailure(
      `startDate and endDate must be provided together. Got startDate: ${startDate}, endDate: ${endDate}. Provide both for a bounded range, or omit both for all time.`,
    );
  }
  if (startDate != null && endDate != null) {
    if (!Number.isFinite(startDate) || !Number.isFinite(endDate)) {
      throw new AIToolFailure(
        `startDate and endDate must be valid numbers. Got startDate: ${startDate}, endDate: ${endDate}`,
      );
    }
    if (startDate > endDate) {
      throw new AIToolFailure(
        `startDate (${startDate}) cannot be greater than endDate (${endDate})`,
      );
    }
    const startDigits = String(startDate).length;
    const endDigits = String(endDate).length;
    if (startDigits !== endDigits) {
      throw new AIToolFailure(
        `startDate and endDate must use the same format. Got startDate: ${startDate} (${startDigits} digits), endDate: ${endDate} (${endDigits} digits)`,
      );
    }
    if (startDigits === 6) {
      if (!isPeriodIdValid(startDate) || !isPeriodIdValid(endDate)) {
        throw new AIToolFailure(
          `Invalid YYYYMM format. Got startDate: ${startDate}, endDate: ${endDate}`,
        );
      }
    } else if (startDigits === 5) {
      if (!isQuarterIdValid(startDate) || !isQuarterIdValid(endDate)) {
        throw new AIToolFailure(
          `Invalid YYYYQ format. Got startDate: ${startDate}, endDate: ${endDate}`,
        );
      }
    } else if (startDigits <= 4) {
      if (startDate < 1900 || endDate > 2100) {
        throw new AIToolFailure(
          `Year must be between 1900 and 2100. Got startDate: ${startDate}, endDate: ${endDate}`,
        );
      }
    }
  }
}

// The fetching form, for callers that hold only an env (the edit paths). The
// get_metric_data read already holds the value info for its coverage line and
// calls validateMetricInputsAgainstValueInfo directly: one fetch, not two.
export async function validateMetricInputs(
  env: AIToolEnv,
  metricId: string,
  filters?: { disOpt: DisaggregationOption; values: (string | number)[] }[],
  periodFilter?: { min: number; max: number },
): Promise<void> {
  if (!filters?.length && !periodFilter) return;

  const metricInfoRes = await env.getResultsValueInfo(metricId);
  if (!metricInfoRes.success) return;
  validateMetricInputsAgainstValueInfo(
    metricInfoRes.data,
    metricId,
    filters,
    periodFilter,
  );
}

type FilterForAI = {
  disOpt: DisaggregationOption;
  values: (string | number)[];
};

// A value written as a number where the id is zero-padded (month 4 for "04")
// names exactly one id, so it is read as that id instead of refused.
function canonicalValueId(
  value: string | number,
  ids: { id: string }[],
): string | undefined {
  const text = String(value);
  if (ids.some((dv) => dv.id === text)) return text;
  if (!/^\d+$/.test(text)) return undefined;
  const numeric = ids.filter((dv) =>
    /^\d+$/.test(dv.id) && Number(dv.id) === Number(text)
  );
  return numeric.length === 1 ? numeric[0].id : undefined;
}

// A READ's filters, resolved against the metric's real values: each value
// becomes the id the data holds. With dropUnknown, a value the metric holds
// no data for is left out and named in a note, as long as the filter keeps at
// least one value: the indicator list in the system prompt is the instance's,
// and one metric's data often holds fewer, so refusing the whole read cost a
// round in most conversations. A filter left with no value, and every unknown
// value without dropUnknown, is refused as before. Reads only: an edit path
// stores what it is given, so it keeps the strict validator below.
export function resolveReadFilters(
  valueInfo: ResultsValueInfoForPresentationObject,
  metricId: string,
  filters: FilterForAI[],
  dropUnknown: boolean,
): { filters: FilterForAI[]; notes: string[] } {
  const notes: string[] = [];
  const resolved = filters.map((filter): FilterForAI => {
    const dimValues = valueInfo.disaggregationPossibleValues[filter.disOpt];
    if (dimValues === undefined || dimValues.status !== "ok") return filter;
    const kept: (string | number)[] = [];
    const unknown: (string | number)[] = [];
    for (const value of filter.values) {
      const id = canonicalValueId(value, dimValues.values);
      if (id === undefined) unknown.push(value);
      else kept.push(id === String(value) ? value : id);
    }
    if (unknown.length === 0) return { ...filter, values: kept };
    if (!dropUnknown || kept.length === 0) {
      // The strict validator writes the refusal, with the valid values.
      return filter;
    }
    notes.push(
      `Filter "${filter.disOpt}": this metric holds no data for ${
        unknown.join(", ")
      }, so the read left ${unknown.length === 1 ? "it" : "them"} out. Read: ${
        kept.join(", ")
      }. The metric holds: ${
        formatValueListForAI(dimValues.values, unknown.map(String), {
          metricId,
          disOpt: filter.disOpt,
        })
      }`,
    );
    return { ...filter, values: kept };
  });
  return { filters: resolved, notes };
}

export function validateMetricInputsAgainstValueInfo(
  valueInfo: ResultsValueInfoForPresentationObject,
  metricId: string,
  filters?: { disOpt: DisaggregationOption; values: (string | number)[] }[],
  periodFilter?: { min: number; max: number },
): void {
  if (!filters?.length && !periodFilter) return;

  // getResultsValueInfo writes one entry per real dimension of the metric
  // (whatever its value status), so an ABSENT key means the dimension is not in
  // this metric's results file at all. Fail closed here rather than at the call
  // sites: the edit paths (update_figure, update_report_figure,
  // update_viz_config) run this validator and nothing else, so a filter on a
  // non-existent column would otherwise pass and build a broken fetch config.
  // The create paths already reject it earlier via validateFilters.
  const availableDims = Object.keys(valueInfo.disaggregationPossibleValues);
  for (const filter of filters ?? []) {
    const dimValues = valueInfo.disaggregationPossibleValues[filter.disOpt];
    if (dimValues === undefined) {
      throw new AIToolFailure(
        `Filter dimension "${filter.disOpt}" is not available for metric "${metricId}". ` +
          `Available dimensions: ${
            availableDims.length > 0 ? availableDims.join(", ") : "none"
          }`,
      );
    }
    if (dimValues.status === "ok") {
      const invalid = filter.values.filter((v) =>
        !dimValues.values.some((dv) => dv.id === String(v))
      );
      if (invalid.length > 0) {
        throw new AIToolFailure(
          `Invalid filter value(s) for "${filter.disOpt}": ${
            invalid.join(", ")
          }. ` +
            `Valid: ${
              formatValueListForAI(dimValues.values, invalid.map(String), {
                metricId,
                disOpt: filter.disOpt,
              })
            }`,
        );
      }
    }
  }

  if (periodFilter && valueInfo.periodBounds) {
    const bounds = valueInfo.periodBounds;
    const boundsFmt = inferPeriodFormatFromValue(bounds.min);
    if (boundsFmt !== undefined) {
      const filterMin = convertPeriodValue(periodFilter.min, boundsFmt, false);
      const filterMax = convertPeriodValue(periodFilter.max, boundsFmt, true);
      if (filterMax < bounds.min || filterMin > bounds.max) {
        throw new AIToolFailure(
          `Date range ${periodFilter.min}-${periodFilter.max} is outside available data ` +
            `${bounds.min}-${bounds.max} (${boundsFmt} format).`,
        );
      }
    }
  }
}
