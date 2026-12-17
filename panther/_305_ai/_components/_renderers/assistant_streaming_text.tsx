// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type { CustomMarkdownStyleOptions } from "../../deps.ts";
import type { MessageStyle } from "../../_core/types.ts";
import { deriveMarkdownCssVars, markdownClasses } from "../../deps.ts";
import { md } from "./_markdown_utils.ts";
import { messageBodyClasses } from "./_message_body.ts";

type Props = {
  text: string;
  messageStyle?: MessageStyle;
  markdownStyle?: CustomMarkdownStyleOptions;
};

export function AIChatAssistantStreamingText(p: Props) {
  const body = messageBodyClasses(p.messageStyle, "primary");

  return (
    <div
      class={`text-sm ${body} ${
        markdownClasses(p.markdownStyle)
      } ui-streaming-cursor`}
      style={deriveMarkdownCssVars(p.markdownStyle)}
      innerHTML={md.render(p.text)}
    />
  );
}
