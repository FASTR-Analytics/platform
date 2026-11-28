// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { createSignal, Icon, Show, t3 } from "../../deps.ts";

// A tool display stored before the engine kept its result has none, and its
// details show the input alone.
export function ToolDetails(p: {
  label: string;
  toolName: string;
  input: unknown;
  result: string | undefined;
}) {
  const [expanded, setExpanded] = createSignal(false);

  return (
    <div class="my-1">
      <button
        type="button"
        onClick={() => setExpanded(!expanded())}
        class="text-success-subtle-content hover:text-success flex w-full cursor-pointer items-start gap-1 text-left text-sm transition-colors"
      >
        <div class="mt-0.5">
          <Icon
            iconName={expanded() ? "chevronDown" : "chevronRight"}
            class="h-4 w-4"
          />
        </div>
        <span class="italic">{p.label}</span>
      </button>

      <Show when={expanded()}>
        <div class="ml-5 mt-1 space-y-2">
          <div>
            <div class="text-success-subtle-content mb-1 text-xs font-700">
              {t3({
                en: `Input (${p.toolName}):`,
                fr: `Entrée (${p.toolName}) :`,
                pt: `Entrada (${p.toolName}):`,
                th: `อินพุต (${p.toolName}):`,
              })}
            </div>
            <div class="text-success-subtle-content bg-success-subtle whitespace-pre-wrap rounded p-2 font-mono text-xs">
              {JSON.stringify(p.input, null, 2)}
            </div>
          </div>
          <Show when={p.result !== undefined}>
            <div>
              <div class="text-success-subtle-content mb-1 text-xs font-700">
                {t3({
                  en: "Result:",
                  fr: "Résultat :",
                  pt: "Resultado:",
                  th: "ผลลัพธ์:",
                })}
              </div>
              <div class="text-success-subtle-content bg-success-subtle whitespace-pre-wrap rounded p-2 font-mono text-xs">
                {p.result}
              </div>
            </div>
          </Show>
        </div>
      </Show>
    </div>
  );
}
