// The AI tools BOTH surfaces expose (the SPA copilot and the /mcp endpoint)
// over one package-bound env (env.ts), and the chat's catalogue as data
// (copilot_catalogue.ts), here so the server tests pin it and the typecheck
// builds each tool's contract (contracts_*.ts). The SPA-only formatters the
// server tests pin live here too. The handlers of the SPA-only tools and
// their other formatters live in client/src/components/instance/copilot/tools/
// (module internals) and client/src/components/products/copilot/ai_tools/
// (the product tools).
export * from "./env.ts";
export * from "./copilot_catalogue.ts";
export type { BlueprintOutlineToolInput } from "./contracts_deck.ts";
export {
  type ReportOutlineDecision,
  reportOutlineDecisionSchema,
  type ReportPagesRange,
  type ReportPlanDecision,
  reportPlanDecisionSchema,
} from "./contracts_report.ts";
export {
  AI_HFA_DETAILS_MAX,
  type HfaCodeRoundInput,
  type HfaIndicatorUpdateInput,
  type HfaTaxonomyDelete,
  type HfaTaxonomyWrite,
  type HfaVariantRowInput,
} from "./contracts_hfa.ts";
export * from "./build_system_prompt.ts";
export * from "./reference_catalog.ts";
export * from "./source_header.ts";
export * from "./content_validators.ts";
export * from "./figure_for_ai.ts";
export * from "./format_deck_settings_for_ai.ts";
export * from "./format_dimension_values_for_ai.ts";
export * from "./format_hfa_indicators_for_ai.ts";
export * from "./format_metric_data_for_ai.ts";
export * from "./format_metrics_list_for_ai.ts";
export * from "./format_products_list_for_ai.ts";
export * from "./format_text_window_for_ai.ts";
export * from "./format_value_list_for_ai.ts";
export * from "./hfa_taxonomy_writes.ts";
export * from "./hfa_time_points_for_ai.ts";
export * from "./hfa_write_checks.ts";
export * from "./new_figures_for_ai.ts";
export * from "./read_bounds.ts";
export * from "./slide_for_ai.ts";
export * from "./slide_text_for_ai.ts";
export * from "./tools_metrics.ts";
export * from "./tools_reference_docs.ts";
