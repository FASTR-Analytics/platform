// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type { DisplayItem } from "../../_core/types.ts";
import { ToolDetails } from "./_tool_details.tsx";

export function AIChatToolSuccess(p: {
  item: Extract<DisplayItem, { type: "tool_success" }>;
}) {
  return (
    <ToolDetails
      label={p.item.message}
      toolName={p.item.toolName}
      input={p.item.toolInput}
      result={p.item.result}
    />
  );
}
