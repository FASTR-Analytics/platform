// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { Match, Show, Switch } from "solid-js";

export type HolderNoticeProps = {
  error?: string;
  overflow: boolean;
  simple?: boolean;
};

// The notice lets the pointer through, so a click on the canvas beneath it
// still reaches the canvas.
export function HolderNotice(p: HolderNoticeProps) {
  return (
    <Show when={p.error || p.overflow}>
      <Switch>
        <Match when={p.simple}>
          <div class="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div class="bg-danger text-base-100 p-1 text-xs">
              {p.error ? "Config error" : "Layout overflow"}
            </div>
          </div>
        </Match>
        <Match when={!p.simple}>
          <div class="ui-pad pointer-events-none absolute left-0 top-0">
            <div class="ui-pad ui-spy-sm bg-danger text-base-100 text-xs">
              <div>{p.error || "Content exceeds available space"}</div>
            </div>
          </div>
        </Match>
      </Switch>
    </Show>
  );
}
