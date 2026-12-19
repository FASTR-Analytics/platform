// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type { MessageIntent, MessageStyle } from "../../_core/types.ts";
import { INTENT_SUBTLE } from "../../deps.ts";

export function messageBodyClasses(
  style: MessageStyle | undefined,
  defaultIntent: MessageIntent,
): string {
  if (style?.bubble === false) {
    return "w-full text-base-content [--md-pad-x:0px]";
  }
  return `w-fit max-w-full rounded py-4 ${
    INTENT_SUBTLE[style?.intent ?? defaultIntent]
  }`;
}
