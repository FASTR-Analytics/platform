// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type { JSX } from "solid-js";

// A canvas attached to the page measures and draws its text with text CSS it
// inherits from the page, though its context's font sets none of it:
// font-variant-numeric, font-feature-settings and font-variant-ligatures in
// Chromium and WebKit, letter-spacing and word-spacing in Chromium. No other
// surface a figure is measured on sees page CSS (a canvas never attached, the
// PDF writer, skia), so a canvas attached to the page takes this style to
// measure as they do.
export const CANVAS_INHERITED_TEXT_RESET = {
  "font-variant-numeric": "normal",
  "font-feature-settings": "normal",
  "font-variant-ligatures": "normal",
  "letter-spacing": "normal",
  "word-spacing": "normal",
} as const satisfies JSX.CSSProperties;
