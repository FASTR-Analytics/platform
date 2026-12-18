// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

export {
  type ColorAdjustmentStrategy,
  getAdjustedColor,
} from "./adjusted_color.ts";
export * from "./color_class.ts";
export type {
  ContinuousScaleConfig,
  ScaleConfig,
} from "./color_scale_funcs.ts";
export {
  KEY_COLOR_THEME_OPTIONS,
  KEY_COLOR_THEMES,
  type KeyColorThemeCategory,
  type KeyColorThemeName,
  type KeyColorThemeOption,
  RECOMMENDED_PALETTES,
} from "./key_color_themes.ts";
export {
  contrastColor,
  generateKeyColorsFromPrimary,
  getColor,
  getColorAsRgb,
  getDarkKeyColors,
  getKeyColorsFromPrimaryColor,
  runWithDarkKeyColors,
  runWithKeyColors,
  setKeyColors,
} from "./key_colors.ts";
export {
  type ContinuousPaletteName,
  type DivergingPaletteName,
  PALETTE_OPTIONS,
  type PaletteCategory,
  type PaletteName,
  type PaletteOption,
  PANTHER_PALETTES,
  type QualitativePaletteName,
  type ResolvedScale,
  resolveScale,
  type SequentialPaletteName,
} from "./palettes.ts";
export { PANTHER_COLORS } from "./tim_colors.ts";
export type { ColorKeyOrString, KeyColors } from "./types.ts";
export {
  type ThresholdBoundary,
  thresholdColorFunc,
  type ThresholdColorFuncOptions,
  type ValuesColorFunc,
} from "./value_color_funcs.ts";
