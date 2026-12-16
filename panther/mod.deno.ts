// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

////////////////////////
//                    //
//    Core modules    //
//                    //
////////////////////////

export * from "./_000_sizing/mod.ts";
export * from "./_000_utils/mod.ts";
export * from "./_001_color/mod.ts";
export * from "./_001_font/mod.ts";
export * from "./_001_geometry/mod.ts";
export * from "./_001_motion/mod.ts";
export * from "./_001_render_system/mod.ts";
export * from "./_002_canvas/mod.ts";
export * from "./_002_pattern/mod.ts";
export * from "./_003_figure_style/mod.ts";
export * from "./_004_markdown_style/mod.ts";
export * from "./_005_page_style/mod.ts";
export * from "./_006_page_presets/mod.ts";
export * from "./_006_scene/mod.ts";
export * from "./_006_style/mod.ts";
export * from "./_007_figure_core/mod.ts";
export * from "./_008_layouter/mod.ts";
export * from "./_009_vizgraph/mod.ts";
export * from "./_010_chartoh/mod.ts";
export * from "./_010_chartov/mod.ts";
export * from "./_010_diagram/mod.ts";
export * from "./_010_maps/mod.ts";
export * from "./_010_pie/mod.ts";
export * from "./_010_scatter/mod.ts";
export * from "./_010_table/mod.ts";
export * from "./_010_timeseries/mod.ts";
export * from "./_011_figure_renderer/mod.ts";
export * from "./_011_uncertainty_client/mod.ts";
// _012_figure_description: curated, since its mod.ts also exports the sentence
// builders _122_page_description takes, which are not panther's public API.
export {
  describeFigure,
  describeFigureFit,
  type FigureDescriptionOptions,
  getFigureAltText,
} from "./_012_figure_description/mod.ts";
export * from "./_012_image_renderer/mod.ts";
export * from "./_012_sequence/mod.ts";
export * from "./_013_docs_core/mod.ts";
export * from "./_014_long_table/mod.ts";
export * from "./_100_csv/mod.ts";
export * from "./_101_csv_query/mod.ts";
export * from "./_105_markdown/mod.ts";
export * from "./_106_markdown_to_word/mod.ts";
// _110_ai_types: CURATED re-export. Model
// consts/capabilities and message/config types are package-public; the
// engine logic (turn_logic, view_logic, request_shaping — wire rendering,
// digest reduction, cache shaping) is internal to the vendored engine and
// deliberately NOT re-exported, so its formats can evolve without consumer
// breakage. Add a symbol here only when a consumer should see it.
export {
  BETA_HEADERS,
  BUILTIN_TOOL_TYPES,
  getMaxOutputTokens,
  getSupportedEffortLevels,
  IMAGE_LIMITS,
  MAX_OUTPUT_TOKENS,
  MODEL_MAX_OUTPUT_TOKENS,
  MODEL_OPTIONS,
  RETIRED_MODEL_IDS,
  SERVER_TOOL_LABELS,
  supportsAdaptiveThinking,
  supportsDisabledThinking,
  supportsDynamicWebTools,
  supportsManualThinking,
  TOOL_DISPLAY_LIMITS,
} from "./_110_ai_types/mod.ts";
export type {
  AnthropicModel,
  AnthropicModelConfig,
  AssistantMessageParam,
  CacheControl,
  ContentBlock,
  DocumentContentBlock,
  DocumentSource,
  EffortLevel,
  EphemeralSection,
  MessageParam,
  MessagePayload,
  OutputConfig,
  RedactedThinkingBlock,
  ThinkingBlock,
  ThinkingConfig,
  ToolDefinition,
  Usage,
  UserMessageParam,
} from "./_110_ai_types/mod.ts";
export * from "./_111_api_contract/mod.ts";
export * from "./_112_ai_tool_core/mod.ts";
export * from "./_113_identity/mod.ts";
export * from "./_114_ops/mod.ts";
export * from "./_115_clerk_identity/mod.ts";
export * from "./_116_ai_one_shot/mod.ts";
export * from "./_121_page/mod.ts";
export * from "./_122_page_description/mod.ts";
export * from "./_122_pdf/mod.ts";
export * from "./_122_pptx/mod.ts";
export * from "./_123_tool_image/mod.ts";
export * from "./_150_figure_schema/mod.ts";
export * from "./_151_long_table_schema/mod.ts";

////////////////////////
//                    //
//    Deno modules    //
//                    //
////////////////////////

export * from "./_220_mcp_http/mod.ts";
export * from "./_221_ai_proxy/mod.ts";
export * from "./_222_ops_mcp/mod.ts";
export * from "./_230_file_utils/mod.ts";
export * from "./_231_font_paths/mod.ts";
export * from "./_231_temp/mod.ts";
export * from "./_232_csv/mod.ts";
export * from "./_232_docs_manifest/mod.ts";
export * from "./_232_json/mod.ts";
export * from "./_232_skia_canvas/mod.ts";
export * from "./_233_pdf/mod.ts";
export * from "./_234_word/mod.ts";
export * from "./_235_pptx/mod.ts";
export * from "./_236_video/mod.ts";
export * from "./_239_script_run/mod.ts";

/////////////////////
//                 //
//    Protocols    //
//                 //
/////////////////////

// @protocol README.md
// @protocol PROTOCOL_ALL_TYPESCRIPT.md
// @protocol PROTOCOL_ALL_STRUCTURE.md
// @protocol PROTOCOL_ALL_SIZING.md
// @protocol PROTOCOL_ALL_TRANSLATION.md
// @protocol PROTOCOL_ALL_PLANS.md
// @protocol PROTOCOL_DENO_API.md
