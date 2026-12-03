export {
  copilotViewController,
  copilotViews,
  figureEditorKeepLineFor,
  holdCopilotView,
  productViewContext,
  restoreCopilotView,
  setFigureEditorView,
} from "./ai_views.ts";
export type {
  CopilotViewState,
  DataContext,
  DataPageId,
  EditingReportContext,
  EditingSlideDeckContext,
  ExploreContext,
  FigureEditorContext,
  FigureEditorPreview,
  FigureEditorPreviewText,
  FigureEditorView,
  HfaIndicatorEditorContext,
  HfaIndicatorsContext,
  OpenSlide,
  PackagePageContext,
  PackageViewContext,
  ReportFigureDraw,
} from "./ai_views.ts";
export type {
  DataRowStatus,
  DataSectionForAI,
  ExploreSelection,
} from "./build_system_prompt.ts";
export { createCopilotAIToolEnv } from "./client_env.ts";
export type { ClientAIToolEnv, ModuleInternalsEnv } from "./client_env.ts";
export { bindPackageTools } from "./bind_package_tools.ts";
export type { PackageToolsBuilder } from "./bind_package_tools.ts";
export { SPA_REFERENCE_DOCS } from "./client_reference_docs.ts";
export type {
  ReportEditorSelection,
  ReportEditProposal,
  ReportEditProposalResult,
  ReportLookProposalResult,
} from "./types.ts";
export { getClientToolsForModules } from "./tools/mod.ts";
export { guardCopilotTools } from "./tool_guard.ts";
export { CopilotPanel } from "./panel.tsx";
export { confirmReloadUnderTurn } from "./turn_guard.ts";
export {
  registerCopilotMenuAction,
  requestCopilotPrompt,
} from "./prompt_bridge.ts";
