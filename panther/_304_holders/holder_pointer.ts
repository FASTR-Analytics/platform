// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type { Hit } from "./deps.ts";

export type HolderPointerKind = "move" | "leave" | "click" | "contextmenu";

// What a holder tells its consumer each time the pointer moves over what it
// shows, leaves it, clicks it or asks for its context menu.
export type HolderPointer = {
  kind: HolderPointerKind;
  // Undefined on a miss, on "leave" and while the holder shows nothing.
  hit: Hit | undefined;
  // For its client position, and for preventDefault: the holder never prevents
  // a context menu's default, since only its consumer knows whether it shows a
  // menu of its own.
  event: PointerEvent | MouseEvent;
};
