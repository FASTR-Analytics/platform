# _001_color

Comprehensive color system with RGB, HSL, and LCH support, color manipulation, and palette management.

## Purpose

Provides a complete color system for data visualization including:

- Color class with multiple color space support (RGB, HSL, LCH)
- Color adjustment strategies (opacity, brighten, darken, desaturate, tint, tone, a plain colour, and the candidate of greatest contrast)
- Pre-defined color palettes and sets
- Key color management system

## Key Exports

### Color Class (`color_class.ts`)

```typescript
class Color {
  // From a CSS string (hex, rgb(), rgba(), oklch() or a named colour), an
  // { r, g, b, a? }, { h, s, l } or { l, c, h } object, an [r, g, b, a?] array,
  // or another Color
  constructor(opts: ColorOptions);

  // Read
  rgb(): ColorRgb;
  rgba(): ColorRgba;
  hsl(): ColorHsl;
  lch(): ColorLch;
  css(): string; // "#rrggbb", or "rgba(r,g,b,a)" where translucent
  hexNoHash(): string;
  luminance(): number; // WCAG 2.1 relative luminance, alpha ignored
  isLight(): boolean;
  contrastRatio(other: ColorOptions): number; // WCAG 2.1, from 1 to 21
  compositeOver(backdrop: ColorOptions): Color; // as seen on the opaque backdrop

  // Adjust, each into a new Color
  opacity(opacity: number): Color;
  lighten(amount0To1: number): Color;
  darken(amount0To1: number): Color;
  desaturate(amount0To1: number): Color;
  tint(amount0To1: number): Color;
  tone(amount0To1: number): Color;
  rotateHue(rot360: number): Color;
  matchHue(colorOpts: ColorOptions): Color;

  // Scales
  static scale(a: ColorOptions, b: ColorOptions, n: number): string[];
  static qualScale(a: ColorOptions, n: number, rot360?: number): string[];
}
```

### Color Adjustment (`adjusted_color.ts`, `key_colors.ts`)

```typescript
type ColorAdjustmentStrategy =
  | { opacity: number }
  | { brighten: number }
  | { darken: number }
  | { desaturate: number }
  | { tint: number }
  | { tone: number }
  | { contrastColor: readonly ColorKeyOrString[] }
  | ColorKeyOrString;

getAdjustedColor(color: ColorKeyOrString, strategy: ColorAdjustmentStrategy): string

contrastColor(background: ColorKeyOrString, candidates: readonly ColorKeyOrString[]): string
```

`getAdjustedColor` resolves the colour and adjusts it by the strategy; a plain colour replaces it, and `{ contrastColor }` picks among its candidates against it through `contrastColor`. `contrastColor`, after CSS `contrast-color()`, returns the resolved candidate with the greatest WCAG 2.1 contrast ratio against the background, the earlier on a tie, each candidate composited onto the background first. A translucent background is read as opaque.

### Key Colors System (`key_colors.ts`, `key_color_themes.ts`)

Manage a global palette of named colors:

```typescript
setKeyColors(
  kc: Partial<KeyColors> | KeyColorThemeName,
  dark?: Partial<KeyColors> | KeyColorThemeName,
  options?: { remapNearBlackOnDark?: boolean },
): void
getDarkKeyColors(): KeyColors
getColor(colorKey: ColorKeyOrString): string
getColorAsRgb(colorKey: ColorKeyOrString): ColorRgb
runWithKeyColors<T>(colors: KeyColors, fn: () => T, options?: { remapNearBlack?: boolean }): T
runWithDarkKeyColors<T>(fn: () => T): T
getKeyColorsFromPrimaryColor(primary: ColorOptions): KeyColors
generateKeyColorsFromPrimary(primary: ColorOptions, mode: "light" | "dark"): KeyColors
KEY_COLOR_THEMES: Record<KeyColorThemeName, KeyColorTheme>
KEY_COLOR_THEME_OPTIONS: KeyColorThemeOption[]
RECOMMENDED_PALETTES: Record<KeyColorThemeName, { qualitative: PaletteName; sequential: PaletteName; diverging: PaletteName }>
```

A `ColorKeyOrString` is a colour string or a `{ key }` naming one of the `KeyColors`. `setKeyColors` sets the key colours once, and throws if called again: `kc` merges over the `panther-default` theme, and `dark` over the `panther-default-dark` companion that `getDarkKeyColors` returns. `getColor` resolves a `{ key }` to its key colour, and returns a hex colour, `"none"` and `"transparent"` as given and any other colour as its `css()`; `getColorAsRgb` resolves the same way to a `ColorRgb`, and throws on `"none"`. `runWithKeyColors` resolves keys from `colors` for the synchronous run of `fn`, and with `remapNearBlack` resolves a near-black colour string to `colors.baseContent`; `runWithDarkKeyColors` runs `fn` with the dark key colours, remapping near-black colour strings when `setKeyColors` was given `remapNearBlackOnDark`. `getKeyColorsFromPrimaryColor` builds light key colours on the primary colour's hue, and `generateKeyColorsFromPrimary` light or dark ones from scales between it and white and between it and black.

### Pre-defined Colors (`tim_colors.ts`)

```typescript
PANTHER_COLORS: {
  DarkBlue: string;
  Black: string;
  White: string;
  UWABlue: string;
  UWAGold: string;
  UWAYellow: string;
  UWAOrange: string;
  UWATeal: string;
}
```

## Usage Example

```typescript
import { Color, getColor, PANTHER_COLORS } from "./mod.ts";

// Create colors
const red = new Color("#ff0000");
const blue = new Color("#0000ff");

// Adjust colors, each into a new Color
const lightBlue = blue.lighten(0.2);
const translucentBlue = blue.opacity(0.5);

// Use pre-defined colors
const teal = new Color(PANTHER_COLORS.UWATeal);

// Use key colors
const primary = getColor({ key: "primary" });
```

## Module Dependencies

- `_000_utils`: `assert`, `assertNumberBetween0And1`, `clamp`, `createArray`, `divideOrZero`, `normalizeTo01`
