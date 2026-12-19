// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { onCleanup } from "solid-js";
import type {
  AIToolWithMetadata,
  AnthropicModelConfig,
  EphemeralSection,
  MessageParam,
} from "../deps.ts";
import type { DisplayItem } from "../_core/types.ts";

// Getters only: the page is the write path, and whoever reaches the console
// already drives the page.
export type AIChatConsoleObject = {
  messages: () => MessageParam[];
  displayItems: () => DisplayItem[];
  nextTurn: () => { system: string; sections: EphemeralSection[] };
  tools: () => Array<{
    name: string;
    description: string;
    inputSchema: AIToolWithMetadata["sdkTool"]["input_schema"];
  }>;
  config: () => AnthropicModelConfig;
  view: () => { id: string; label: string; params: unknown } | null;
  conversationId: () => string;
  isLoading: () => boolean;
};

// On globalThis, never window, which Deno lacks: the engine's graph stays
// browser-free at source, and tests_ai reads the object. The owner's cleanup
// removes it only while it is still this engine's, so an engine's disposal
// never removes a newer engine's.
export function installConsoleObject(
  consoleObject: AIChatConsoleObject,
): void {
  Reflect.set(globalThis, CONSOLE_OBJECT_KEY, consoleObject);
  onCleanup(() => {
    if (Reflect.get(globalThis, CONSOLE_OBJECT_KEY) === consoleObject) {
      Reflect.deleteProperty(globalThis, CONSOLE_OBJECT_KEY);
    }
  });
}

const CONSOLE_OBJECT_KEY = "__aiChat";
