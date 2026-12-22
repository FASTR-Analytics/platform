// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type { JSX } from "solid-js";

// The UI kit's tokens the overlay is drawn in, as the browser computes them.
export type OverlayTokens = {
  primary: string;
  border: string;
  base100: string;
  baseContent: string;
  sansFamily: string;
};

// A canvas cannot read a CSS variable, so the tokens are read from elements that
// use them. `Elements` is rendered in the holder, so a palette set on an
// ancestor of it reaches them, and they are light whatever the app's scheme, as
// the picture under the overlay is.
export function createOverlayTokens(): {
  Elements: () => JSX.Element;
  read: () => OverlayTokens;
} {
  let primary!: HTMLSpanElement;
  let border!: HTMLSpanElement;
  let base100!: HTMLSpanElement;
  let baseContent!: HTMLSpanElement;
  let sans!: HTMLSpanElement;
  const colorOf = (el: HTMLElement) => getComputedStyle(el).color;
  return {
    Elements: () => (
      <div class="ui-scheme-light hidden">
        <span ref={primary} class="text-primary" />
        <span ref={border} class="text-border" />
        <span ref={base100} class="text-base-100" />
        <span ref={baseContent} class="text-base-content" />
        <span ref={sans} class="font-sans" />
      </div>
    ),
    read: () => ({
      primary: colorOf(primary),
      border: colorOf(border),
      base100: colorOf(base100),
      baseContent: colorOf(baseContent),
      sansFamily: getComputedStyle(sans).fontFamily,
    }),
  };
}
