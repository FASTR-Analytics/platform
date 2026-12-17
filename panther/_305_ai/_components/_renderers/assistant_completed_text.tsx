// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type { CustomMarkdownStyleOptions } from "../../deps.ts";
import type { DisplayItem, MessageStyle } from "../../_core/types.ts";
import { deriveMarkdownCssVars, markdownClasses } from "../../deps.ts";
import { md } from "./_markdown_utils.ts";
import { messageBodyClasses } from "./_message_body.ts";

export function AIChatAssistantCompletedText(p: {
  item: Extract<DisplayItem, { type: "assistant_text" }>;
  markdownStyle?: CustomMarkdownStyleOptions;
  messageStyle?: MessageStyle;
}) {
  const body = messageBodyClasses(p.messageStyle, "primary");

  return (
    <div
      class={`text-sm ${body} ${markdownClasses(p.markdownStyle)}`}
      style={deriveMarkdownCssVars(p.markdownStyle)}
      innerHTML={md.render(p.item.text)}
    />
  );
}
