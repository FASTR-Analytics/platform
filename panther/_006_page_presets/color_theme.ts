// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { Color, contrastColor } from "./deps.ts";
import {
  type ColorPreset,
  type ColorPresetId,
  getColorPreset,
} from "./color_presets.ts";

export type ColorTheme =
  | { type: "preset"; id: ColorPresetId }
  | { type: "custom"; primary: string };

export type BrandColorValidation =
  | { valid: true }
  | { valid: false; reason: string };

function isValidHex(hex: string): boolean {
  return /^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/.test(hex);
}

function hsl(h: number, s: number, l: number): string {
  return new Color({ h, s, l }).css();
}

export function validateBrandColor(hex: string): BrandColorValidation {
  if (!hex) {
    return { valid: false, reason: "No color provided" };
  }
  if (!isValidHex(hex)) {
    return { valid: false, reason: "Invalid hex color" };
  }
  const { l } = new Color(hex).hsl();
  if (l > 40) {
    return {
      valid: false,
      reason: "Color is too light — use a darker variant",
    };
  }
  return { valid: true };
}

function buildPresetFromCustomColor(primary: string): ColorPreset {
  const primaryColor = new Color(primary);
  const { h } = primaryColor.hsl();
  const baseContent = hsl(h, 30, 15);
  const baseContentMuted = hsl(h, 15, 45);
  const primaryContent = contrastColor(primary, [baseContent, "#ffffff"]);
  // The muted content takes primaryContent's side of the primary, so a title
  // and its subtitle on one fill are both dark or both light.
  const contentIsDarker =
    new Color(primaryContent).luminance() < primaryColor.luminance();
  return {
    id: "custom",
    name: "Custom",
    hue: h,
    swatch: primary,
    base100: "#ffffff",
    base200: hsl(h, 25, 95),
    base300: hsl(h, 30, 90),
    baseContent,
    baseContentMuted,
    primary: primary,
    primaryContent,
    primaryContentMuted: contentIsDarker ? baseContentMuted : hsl(h, 20, 80),
  };
}

export function resolveColorTheme(theme: ColorTheme): ColorPreset {
  if (theme.type === "preset") {
    return getColorPreset(theme.id);
  }
  return buildPresetFromCustomColor(theme.primary);
}
