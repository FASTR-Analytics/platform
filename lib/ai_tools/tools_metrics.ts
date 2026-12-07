import { createAITool } from "@timroberton/panther";
import { z } from "zod";
import type {
  AiDimensionValuesQuery,
  AiMetricQueryInput,
  HfaTaxonomyForAI,
  MetricWithStatus,
} from "../types/mod.ts";
import {
  AiDimensionValuesQuerySchema,
  AiMetricQuerySchema,
  normalizeAiMetricQuery,
} from "../types/ai_input.ts";
import { getMetricDataForAI } from "./format_metric_data_for_ai.ts";
import {
  formatMetricsListForAI,
  type ModuleForAI,
} from "./format_metrics_list_for_ai.ts";
import {
  getDimensionValuesForAI,
  type IndicatorFactsForAI,
} from "./format_dimension_values_for_ai.ts";
import { t3 } from "../translate/mod.ts";
import { validateAiMetricQuery } from "./content_validators.ts";
import {
  AI_DATA_ROWS_MAX,
  AI_INLINE_LIST_MAX,
  AI_VALUE_PAGE_MAX,
} from "./read_bounds.ts";
import type { AIToolEnv } from "./env.ts";

export function getSharedToolsForMetrics(
  env: AIToolEnv,
  metrics: MetricWithStatus[],
  modules: ModuleForAI[],
  hmisIndicators: IndicatorFactsForAI["hmisIndicators"],
  icehIndicators: IndicatorFactsForAI["icehIndicators"],
  hfaTaxonomy: HfaTaxonomyForAI,
) {
  const indicatorFacts: IndicatorFactsForAI = {
    hmisIndicators,
    icehIndicators,
    hfaIndicators: hfaTaxonomy.indicators,
  };
  return [
    createAITool({
      name: "get_available_metrics",
      description:
        "Get all available metrics from installed modules. Returns metric IDs, labels, summaries, disaggregation options, and visualization presets. Use get_metric_data for detailed information about a specific metric.",
      inputSchema: z.strictObject({}),
      handler: async () => {
        return formatMetricsListForAI(metrics, modules, hfaTaxonomy);
      },
      inProgressLabel: t3({
        en: "Getting the available metrics...",
        fr: "Récupération des métriques disponibles...",
        pt: "A obter as métricas disponíveis...",
      }),
      successMessage: t3({
        en: "Retrieved the available metrics",
        fr: "Métriques disponibles récupérées",
        pt: "Métricas disponíveis obtidas",
      }),
      kind: "read",
      headless: true,
    }),

    createAITool({
      name: "get_dimension_values",
      description:
        `List the values of a metric's dimensions: the ids a filter, selectedReplicant or a disaggregated read takes. Without disOpt, every dimension of the metric with its count, and its values when it has at most ${AI_INLINE_LIST_MAX}. With disOpt, that dimension's values, ${AI_VALUE_PAGE_MAX} a call: offset is how many to skip, and each page names the next offset. search finds values by one or more terms, in every dimension without disOpt. An indicator's value is written with its facts: an HMIS indicator's format, direction, thresholds, target and formula, an HFA indicator's measure, categories and variant group, an ICEH indicator's category. Values are read under the scope with no filter, so a figure's own filters can leave fewer.`,
      inputSchema: AiDimensionValuesQuerySchema,
      handler: async (input: AiDimensionValuesQuery) =>
        await getDimensionValuesForAI(env, metrics, indicatorFacts, input),
      inProgressLabel: (input: AiDimensionValuesQuery) =>
        t3({
          en: `Getting the values of metric ${input.metricId}...`,
          fr: `Récupération des valeurs de la métrique ${input.metricId}...`,
          pt: `A obter os valores da métrica ${input.metricId}...`,
        }),
      successMessage: (input: AiDimensionValuesQuery) =>
        t3({
          en: `Retrieved the values of metric ${input.metricId}`,
          fr: `Valeurs de la métrique ${input.metricId} récupérées`,
          pt: `Valores da métrica ${input.metricId} obtidos`,
        }),
      kind: "read",
      headless: true,
    }),

    createAITool({
      name: "get_metric_data",
      description:
        `Query data from a metric WITHOUT creating a visualization. Returns CSV data with dimension summary, plus detailed metric context (methodology, interpretation, typical ranges, caveats). Required disaggregations are automatically included. A read writes at most ${AI_DATA_ROWS_MAX} rows: a read that holds more returns its row count and its dimension summary and no rows, so narrow it with a filter, a shorter period or fewer disaggregations. Use for: (1) answering data questions directly, (2) exploring data before visualizing. To find the values a filter takes, use get_dimension_values.`,
      inputSchema: AiMetricQuerySchema,
      handler: async (input: AiMetricQueryInput) => {
        const query = normalizeAiMetricQuery(input);
        const metric = metrics.find((m) => m.id === query.metricId);
        validateAiMetricQuery(query, metric);
        return await getMetricDataForAI(
          env,
          query,
          metrics,
          query.valuesFilter,
          metric?.aiDescription,
          undefined,
          { dropUnknownFilterValues: true },
        );
      },
      inProgressLabel: (input: AiMetricQueryInput) =>
        t3({
          en: `Getting the data of metric ${input.metricId}...`,
          fr: `Récupération des données de la métrique ${input.metricId}...`,
          pt: `A obter os dados da métrica ${input.metricId}...`,
        }),
      successMessage: (input: AiMetricQueryInput) =>
        t3({
          en: `Retrieved the data of metric ${input.metricId}`,
          fr: `Données de la métrique ${input.metricId} récupérées`,
          pt: `Dados da métrica ${input.metricId} obtidos`,
        }),
      kind: "read",
      headless: true,
    }),
  ];
}
