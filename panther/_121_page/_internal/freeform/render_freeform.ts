// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  getColor,
  isPatternConfig,
  type RenderContext,
  renderPattern,
} from "../../deps.ts";
import { renderContent } from "./content.ts";
import type { MeasuredFreeformPage } from "../../types.ts";
import { renderPagePrimitives } from "../render_primitives.ts";

export function renderFreeform(
  rc: RenderContext,
  measured: MeasuredFreeformPage,
): void {
  const bg = measured.style.content.background;
  if (isPatternConfig(bg)) {
    rc.rRect(measured.bounds, { fillColor: getColor(bg.baseColor) });
    renderPattern(rc, measured.bounds, bg);
  } else {
    rc.rRect(measured.bounds, { fillColor: getColor(bg) });
  }

  renderPagePrimitives(rc, measured.primitives);

  renderContent(rc, measured.mLayout, measured.mItems);
}
