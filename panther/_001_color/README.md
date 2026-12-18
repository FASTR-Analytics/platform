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
setKeyColors(colors: Partial<KeyColors> | KeyColorThemeName): void
getColor(key: string): Color
getColorAsRgb(key: string): string
generateKeyColorsFromPrimary(primary: ColorOptions, mode: "light" | "dark"): KeyColors
KEY_COLOR_THEMES: Record<KeyColorThemeName, KeyColorTheme>
KEY_COLOR_THEME_OPTIONS: KeyColorThemeOption[]
RECOMMENDED_PALETTES: Record<KeyColorThemeName, { qualitative; sequential; diverging }>
```

### Pre-defined Colors (`tim_colors.ts`)

```typescript
PANTHER_COLORS: Record<string, string>;
```

## Usage Example

```typescript
import { Color, getColor, PANTHER_COLORS } from "@timroberton/panther";

// Create colors
const red = Color.fromRgb(255, 0, 0);
const blue = Color.fromHex("#0000FF");

// Manipulate colors
const lightBlue = blue.lighten(0.2);
const transparent = blue.withAlpha(0.5);

// Use pre-defined colors
const primary = PANTHER_COLORS.teal;

// Use key colors
const brandColor = getColor("primary");
```

## Module Dependencies

None - pure color manipulation with no external dependencies.
