// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { resolveMaxTurnContinuations } from "../deps.ts";
import type { AIChatConfig } from "./types.ts";
import { buildToolRegistry } from "./tool_engine.ts";

// One-line committed-test guard for consumers: runs the chat's
// construction-time checks (the continuation cap, duplicate tool names, a
// reserved tool name, availableIn↔viewController consistency, and the
// approval policy: requireForKind/requireKind) without mounting anything.
// createAITool's own checks (empty availableIn, handler/approval XOR,
// session×modal) already threw when the tools array was built, and
// controller construction ran its own fallback checks, so passing here means
// createAIChat construction cannot throw for this config's tools or its cap.
export function validateAIChatConfig(
  config: Pick<
    AIChatConfig,
    | "tools"
    | "viewController"
    | "textEditorHandler"
    | "approvalPolicy"
    | "maxTurnContinuations"
  >,
): void {
  resolveMaxTurnContinuations(config.maxTurnContinuations);
  buildToolRegistry(config);
}
