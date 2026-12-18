// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { assert } from "./deps.ts";
import { Color, type ColorOptions, type ColorRgb } from "./color_class.ts";
import {
  KEY_COLOR_THEMES,
  type KeyColorThemeName,
} from "./key_color_themes.ts";
import type { ColorKeyOrString, KeyColors, KeyColorsKey } from "./types.ts";

const _defaultTheme = KEY_COLOR_THEMES["panther-default"].colors;

const _KEY_COLORS = new Map<KeyColorsKey, string>([
  ["base100", _defaultTheme.base100],
  ["base200", _defaultTheme.base200],
  ["base300", _defaultTheme.base300],
  ["baseContent", _defaultTheme.baseContent],
  ["primary", _defaultTheme.primary],
  ["primaryContent", _defaultTheme.primaryContent],
  ["neutral", _defaultTheme.neutral],
  ["neutralContent", _defaultTheme.neutralContent],
  ["success", _defaultTheme.success],
  ["successContent", _defaultTheme.successContent],
  ["warning", _defaultTheme.warning],
  ["warningContent", _defaultTheme.warningContent],
  ["danger", _defaultTheme.danger],
  ["dangerContent", _defaultTheme.dangerContent],
]);

let _keyColorsHaveBeenSet = false;

let _darkKeyColors: KeyColors = {
  ...KEY_COLOR_THEMES["panther-default-dark"].colors,
};
let _remapNearBlackOnDark = false;

type KeyColorScope = {
  colors: Map<KeyColorsKey, string>;
  remapNearBlack: boolean;
};

// Scoped resolution set, consulted before the foundation map. Only ever
// non-null inside a runWithKeyColors() call — the try/finally keeps the
// scope strictly synchronous, so the wrapped fn must not defer resolution
// (the figure measure/render path is synchronous by contract).
let _scope: KeyColorScope | null = null;

// Foundation setter: call once at init (a partial merges over the defaults).
// Per-render overrides go through CustomStyle, not this. `dark` merges over
// the panther-default-dark companion, used by runWithDarkKeyColors() for
// on-screen dark rendering — exports and stored snapshots stay on the light
// foundation. `remapNearBlackOnDark` opts the dark render path into flipping
// near-black LITERAL colors (data colors, not {key} tokens) to the dark
// baseContent — for module-authored near-black series lines that would
// otherwise vanish on dark bases.
export function setKeyColors(
  kc: Partial<KeyColors> | KeyColorThemeName,
  dark?: Partial<KeyColors> | KeyColorThemeName,
  options?: { remapNearBlackOnDark?: boolean },
) {
  assert(!_keyColorsHaveBeenSet, "Key colors have already been set");
  _keyColorsHaveBeenSet = true;
  const colors = typeof kc === "string" ? KEY_COLOR_THEMES[kc].colors : kc;
  for (
    const [key, value] of Object.entries(colors) as [KeyColorsKey, string][]
  ) {
    _KEY_COLORS.set(key, value);
  }
  if (dark !== undefined) {
    const darkColors = typeof dark === "string"
      ? KEY_COLOR_THEMES[dark].colors
      : dark;
    _darkKeyColors = { ..._darkKeyColors, ...darkColors };
  }
  _remapNearBlackOnDark = options?.remapNearBlackOnDark ?? false;
}

export function getDarkKeyColors(): KeyColors {
  return { ..._darkKeyColors };
}

export function runWithKeyColors<T>(
  colors: KeyColors,
  fn: () => T,
  options?: { remapNearBlack?: boolean },
): T {
  const prev = _scope;
  _scope = {
    colors: new Map(Object.entries(colors) as [KeyColorsKey, string][]),
    remapNearBlack: options?.remapNearBlack ?? false,
  };
  try {
    return fn();
  } finally {
    _scope = prev;
  }
}

export function runWithDarkKeyColors<T>(fn: () => T): T {
  return runWithKeyColors(_darkKeyColors, fn, {
    remapNearBlack: _remapNearBlackOnDark,
  });
}

// The prototype-validated threshold: perceptual-weighted sRGB mean below 10%.
// Catches authored blacks/near-blacks; leaves dark chromatic colors alone.
function isNearBlackLiteral(color: string): boolean {
  if (color === "none" || color === "transparent") {
    return false;
  }
  const { r, g, b } = new Color(color).rgb();
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 < 0.1;
}

function resolveKey(key: KeyColorsKey): string {
  const finalColor = (_scope?.colors ?? _KEY_COLORS).get(key);
  if (!finalColor) {
    throw new Error("No color for this color key");
  }
  return finalColor;
}

export function getColor(colorKey: ColorKeyOrString): string {
  if (colorKey === "none") {
    return "none";
  }
  if (typeof colorKey === "string") {
    if (_scope?.remapNearBlack && isNearBlackLiteral(colorKey)) {
      return normalizeToHex(resolveKey("baseContent"));
    }
    return normalizeToHex(colorKey);
  }
  return normalizeToHex(resolveKey(colorKey.key));
}

function normalizeToHex(color: string): string {
  if (color === "none" || color === "transparent" || color.at(0) === "#") {
    return color;
  }
  return new Color(color).css();
}

export function getColorAsRgb(colorKey: ColorKeyOrString): ColorRgb {
  if (colorKey === "none") {
    throw new Error("Cannot use 'none' when getting rgba");
  }
  if (typeof colorKey === "string") {
    if (_scope?.remapNearBlack && isNearBlackLiteral(colorKey)) {
      return new Color(resolveKey("baseContent")).rgb();
    }
    return new Color(colorKey).rgb();
  }
  return new Color(resolveKey(colorKey.key)).rgb();
}

// A translucent background is read as opaque, since only the caller knows what
// lies under it and so composites it first.
export function contrastColor(
  background: ColorKeyOrString,
  candidates: readonly ColorKeyOrString[],
): string {
  assert(candidates.length > 0, "contrastColor needs a candidate");
  const backdrop = new Color(getColor(background));
  return candidates
    .map((candidate) => {
      const color = getColor(candidate);
      const seen = new Color(color).compositeOver(backdrop);
      return { color, ratio: seen.contrastRatio(backdrop) };
    })
    .reduce((best, next) => next.ratio > best.ratio ? next : best)
    .color;
}

export function getKeyColorsFromPrimaryColor(primary: ColorOptions): KeyColors {
  const primaryColor = new Color(primary);
  const { h } = primaryColor.hsl();

  const base100 = new Color(Color.hslToRgb({ h, s: 2, l: 99 })).css();
  const base200 = new Color(Color.hslToRgb({ h, s: 3, l: 94 })).css();
  const base300 = new Color(Color.hslToRgb({ h, s: 5, l: 83 })).css();
  const baseContent = new Color(Color.hslToRgb({ h, s: 8, l: 12 })).css();

  return {
    base100,
    base200,
    base300,
    baseContent,
    primary: primaryColor.css(),
    primaryContent: contrastColor(primaryColor.css(), [baseContent, base100]),
    neutral: new Color(Color.hslToRgb({ h, s: 5, l: 50 })).css(),
    neutralContent: base100,
    success: "#059669",
    successContent: "#ffffff",
    warning: "#d97706",
    warningContent: "#ffffff",
    danger: "#dc2626",
    dangerContent: "#ffffff",
  };
}

export function generateKeyColorsFromPrimary(
  primary: ColorOptions,
  mode: "light" | "dark",
): KeyColors {
  const n = 20;
  const primaryColor = new Color(primary);

  if (mode === "light") {
    const scaleFromWhite = Color.scale("#fff", primaryColor, n);
    const scaleFromBlack = Color.scale("#000", primaryColor, n);
    return {
      base100: scaleFromWhite[0],
      base200: scaleFromWhite[1],
      base300: scaleFromWhite[2],
      baseContent: scaleFromBlack[4],
      primary: primaryColor.css(),
      primaryContent: scaleFromWhite[0],
      neutral: "#6b7280",
      neutralContent: "#ffffff",
      success: "#059669",
      successContent: "#ffffff",
      warning: "#d97706",
      warningContent: "#ffffff",
      danger: "#dc2626",
      dangerContent: "#ffffff",
    };
  }

  const scaleToDark = Color.scale(primaryColor, "#000", n);
  const scaleToLight = Color.scale(primaryColor, "#fff", n);
  return {
    base100: scaleToDark[n - 3],
    base200: scaleToDark[n - 4],
    base300: scaleToDark[n - 6],
    baseContent: scaleToLight[n - 1],
    primary: scaleToLight[n - 3],
    primaryContent: scaleToDark[n - 2],
    neutral: "#a1a1aa",
    neutralContent: "#18181b",
    success: "#4ade80",
    successContent: "#052e16",
    warning: "#facc15",
    warningContent: "#422006",
    danger: "#f87171",
    dangerContent: "#450a0a",
  };
}
