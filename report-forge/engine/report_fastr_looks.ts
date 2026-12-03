// ⚠️  SYNCED FROM report-forge (github.com/NicholasWillmott/report-forge)
// ⚠️  DO NOT EDIT HERE - changes are overwritten on the next sync.
//     Edit the report-forge repo, then run its ./sync.

// =============================================================================
// A report's own LOOK: a few choices laid over a theme (its four colours, a
// typeface pairing, the headings' case, weight, colour, alignment and scale,
// its corners) without a theme of its own. A look belongs to one document and is resolved on the
// fly into the theme's tokens, so it never enters the registry (which is read
// once, at module load) and a document on a look still names its base theme.
//
// GEOMETRY: a look is a skin exactly as a built-in theme is (the rule at
// FASTR_THEME_SPECS). Its colours and corners move nothing. Its type would,
// so a look may only name faces from the curated pairs below, and only at a
// case and weight the width-fit harness has measured on that base theme
// (`harness/theme_fit.ts --looks` writes FASTR_LOOK_FITS): a heading is set
// at its cut divided by the measured fit, the body at the measured tracking,
// and the report wraps where the default theme wraps. A type choice with no
// measured fit is dropped, never set unfitted (fastrLookProblems says so to a
// host or a tool before it is stored).
//
// The headings' colour and alignment move nothing either. Their SCALE does,
// and is the one choice here that is meant to: "compact" re-cuts the section
// headings near the body size (a Word-style bulletin), so a report set on it
// re-paginates, as a switch to or from a theme on its own body does. It needs
// no measured fit: a fit is a ratio of widths at one size, and a width is
// linear in the size, so the fits measured at the default cut hold at any.
// =============================================================================

import type { ReportForgeText } from "./i18n.ts";
import { FASTR_LOOK_FITS, type FastrLookFit } from "./report_fastr_look_fits.ts";
import {
  deriveFastrThemeColors,
  FASTR_HEADING_TAGS,
  type FastrHeadingStyle,
  type FastrHeadingTag,
  type FastrReportTheme,
  type FastrThemePalette,
  type FastrThemeTokens,
  fastrThemeHasOwnGeometry,
  fastrThemeTokens,
} from "./report_fastr_themes.ts";

export type { FastrLookFit } from "./report_fastr_look_fits.ts";

function googleFonts(spec: string): string {
  return `@import url('https://fonts.googleapis.com/css2?${spec}&display=swap');`;
}

const SANS_FALLBACK =
  `system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif`;
const SERIF_FALLBACK = `Georgia, "Times New Roman", serif`;

export type FastrFontPair = {
  label: ReportForgeText;
  // What the pair stands in for, in words a model reading an example
  // document matches against ("like Calibri"). English only: it is read by
  // the AI and shown as a hint, never as a label.
  likeness: string;
  fontImport: string;
  fontBody: string;
  fontHeading: string;
  // A heading's letter-spacing in each case: capitals want air.
  tracking: { none: string; uppercase: string };
  // A factor on the measured heading fit, for a face whose fit, averaged
  // over the corpus, still wraps a real heading where the default theme
  // does not (the geometry test names it). Absent is 1.
  headingFitBias?: number;
};

// The typefaces a look may name. Office-document faces first (the
// metric-compatible clones of Calibri, Cambria, Arial and Times, which is
// what most documents a country team sends are set in), then the pairings
// the built-in themes already use. Every family is on Google Fonts (the PDF
// printer reaches fonts there only) and under the SIL Open Font License,
// which permits the Word export to embed it (assets/fonts/word).
//
// Adding a pair: list it here, ship its Word faces, and run the width-fit
// harness with --looks so every base theme has its fits. Removing one
// strands every look stored on it (its type part is dropped and the theme's
// faces return), so keep ids forever.
export const FASTR_FONT_PAIRS = {
  house: {
    label: { en: "Inter", fr: "Inter", pt: "Inter" },
    likeness: "a clean modern sans for body and headings (Inter)",
    fontImport: googleFonts("family=Inter:wght@400;500;600;700"),
    fontBody: `Inter, ${SANS_FALLBACK}`,
    fontHeading: `Inter, ${SANS_FALLBACK}`,
    tracking: { none: "-0.01em", uppercase: "0.04em" },
  },
  office: {
    label: { en: "Calibri style", fr: "Style Calibri", pt: "Estilo Calibri" },
    likeness:
      "Calibri, the Microsoft Office default sans (body and headings), set as Carlito",
    fontImport: googleFonts("family=Carlito:ital,wght@0,400;0,700;1,400;1,700"),
    fontBody: `Carlito, Calibri, ${SANS_FALLBACK}`,
    fontHeading: `Carlito, Calibri, ${SANS_FALLBACK}`,
    tracking: { none: "0em", uppercase: "0.04em" },
  },
  "word-classic": {
    label: {
      en: "Calibri and Cambria",
      fr: "Calibri et Cambria",
      pt: "Calibri e Cambria",
    },
    likeness:
      "Calibri body text with Cambria serif headings (older Word default), set as Carlito + Caladea",
    fontImport: googleFonts(
      "family=Carlito:ital,wght@0,400;0,700;1,400;1,700&family=Caladea:wght@400;700",
    ),
    fontBody: `Carlito, Calibri, ${SANS_FALLBACK}`,
    fontHeading: `Caladea, Cambria, ${SERIF_FALLBACK}`,
    tracking: { none: "0em", uppercase: "0.04em" },
  },
  arial: {
    label: { en: "Arial style", fr: "Style Arial", pt: "Estilo Arial" },
    likeness: "Arial or Helvetica (body and headings), set as Arimo",
    fontImport: googleFonts("family=Arimo:ital,wght@0,400..700;1,400..700"),
    fontBody: `Arimo, Arial, ${SANS_FALLBACK}`,
    fontHeading: `Arimo, Arial, ${SANS_FALLBACK}`,
    tracking: { none: "0em", uppercase: "0.04em" },
  },
  times: {
    label: {
      en: "Times style",
      fr: "Style Times",
      pt: "Estilo Times",
    },
    likeness: "Times New Roman (body and headings), set as Tinos",
    fontImport: googleFonts("family=Tinos:ital,wght@0,400;0,700;1,400;1,700"),
    fontBody: `Tinos, "Times New Roman", ${SERIF_FALLBACK}`,
    fontHeading: `Tinos, "Times New Roman", ${SERIF_FALLBACK}`,
    tracking: { none: "0em", uppercase: "0.04em" },
    // Its narrow capitals: at the averaged fit "Facility-Level Data Quality
    // by Region" (the AI report fixture) took a second h1 line.
    headingFitBias: 1.015,
  },
  plex: {
    label: { en: "IBM Plex", fr: "IBM Plex", pt: "IBM Plex" },
    likeness: "a technical sans body with slab-like serif headings (IBM Plex)",
    fontImport: googleFonts(
      "family=IBM+Plex+Sans:wght@400;500;600;700&family=IBM+Plex+Serif:wght@400;600;700",
    ),
    fontBody: `"IBM Plex Sans", ${SANS_FALLBACK}`,
    fontHeading: `"IBM Plex Serif", ${SERIF_FALLBACK}`,
    tracking: { none: "0em", uppercase: "0.04em" },
  },
  "serif-display": {
    label: {
      en: "Book serif",
      fr: "Sérif de livre",
      pt: "Serifa de livro",
    },
    likeness:
      "a book serif body with high-contrast display headings (Source Serif + Playfair Display)",
    fontImport: googleFonts(
      "family=Source+Serif+4:wght@400;600;700&family=Playfair+Display:wght@400;700",
    ),
    fontBody: `"Source Serif 4", ${SERIF_FALLBACK}`,
    fontHeading: `"Playfair Display", ${SERIF_FALLBACK}`,
    tracking: { none: "0em", uppercase: "0.04em" },
  },
  humanist: {
    label: {
      en: "Humanist sans",
      fr: "Sans humaniste",
      pt: "Sem serifa humanista",
    },
    likeness:
      "a friendly humanist sans body (like Myriad or Segoe) with sturdy serif headings (Source Sans + Merriweather)",
    fontImport: googleFonts(
      "family=Source+Sans+3:wght@400;600;700&family=Merriweather:wght@400;700",
    ),
    fontBody: `"Source Sans 3", ${SANS_FALLBACK}`,
    fontHeading: `Merriweather, ${SERIF_FALLBACK}`,
    tracking: { none: "0em", uppercase: "0.04em" },
  },
} as const satisfies Record<string, FastrFontPair>;

export type FastrFontPairId = keyof typeof FASTR_FONT_PAIRS;
export const FASTR_FONT_PAIR_IDS = Object.keys(
  FASTR_FONT_PAIRS,
) as FastrFontPairId[];

export const FASTR_LOOK_HEADING_CASES = ["none", "uppercase"] as const;
export const FASTR_LOOK_HEADING_WEIGHTS = ["regular", "bold"] as const;
export const FASTR_LOOK_CORNERS = ["sharp", "soft", "round"] as const;
// The headings' colour: the page's ink, or the accent (as legible on the
// ground the heading stands on: --fm-accent-text, the colour a numbered
// document's section numbers already take).
export const FASTR_LOOK_HEADING_COLORS = ["ink", "accent"] as const;
export const FASTR_LOOK_HEADING_ALIGNS = ["left", "center"] as const;
// The headings' size: the theme's cut, or section headings a little over the
// body text (FASTR_LOOK_COMPACT_HEADINGS).
export const FASTR_LOOK_HEADING_SCALES = ["normal", "compact"] as const;
export type FastrLookHeadingColor = (typeof FASTR_LOOK_HEADING_COLORS)[number];
export type FastrLookHeadingAlign = (typeof FASTR_LOOK_HEADING_ALIGNS)[number];
export type FastrLookHeadingScale = (typeof FASTR_LOOK_HEADING_SCALES)[number];
export type FastrLookHeadingCase = (typeof FASTR_LOOK_HEADING_CASES)[number];
export type FastrLookHeadingWeight =
  (typeof FASTR_LOOK_HEADING_WEIGHTS)[number];
export type FastrLookCorners = (typeof FASTR_LOOK_CORNERS)[number];

const WEIGHT_CSS: Record<FastrLookHeadingWeight, string> = {
  regular: "400",
  bold: "700",
};
const CORNER_CSS: Record<FastrLookCorners, string> = {
  sharp: "0px",
  soft: "4px",
  round: "10px",
};
// The compact cut, in em of the body text (the default is 2.15, 1.55, 1.2):
// at the house body, 12pt, a section heading of about 16pt, a subsection of
// 14pt and a sub-subsection of 13pt. Levels four to six are the body's size
// on every cut. A level keeps its weight and its leading.
export const FASTR_LOOK_COMPACT_HEADINGS: Readonly<
  Partial<Record<FastrHeadingTag, string>>
> = { h1: "1.35em", h2: "1.18em", h3: "1.06em" };

// Every field optional: an absent one is the base theme's own.
export type FastrLook = {
  // 6-digit hex colours over the theme's four.
  palette?: Partial<FastrThemePalette>;
  fonts?: FastrFontPairId;
  headingCase?: FastrLookHeadingCase;
  headingWeight?: FastrLookHeadingWeight;
  // Every heading outside a cover: its colour, its alignment (a heading's
  // own {align=…} still wins) and its size. Absent, the theme's own.
  headingColor?: FastrLookHeadingColor;
  headingAlign?: FastrLookHeadingAlign;
  headingScale?: FastrLookHeadingScale;
  corners?: FastrLookCorners;
};

const HEX6 = /^#[0-9a-f]{6}$/i;
const PALETTE_KEYS = ["paper", "ink", "accent", "warm"] as const;

function isOneOf<T extends string>(
  list: readonly T[],
  v: unknown,
): v is T {
  return typeof v === "string" && (list as readonly string[]).includes(v);
}

// A stored or proposed look made safe: unknown fields, non-hex colours and
// values outside the lists are dropped (colours lower-cased), and a look with
// nothing left is undefined. Total over any input.
export function normalizeFastrLook(v: unknown): FastrLook | undefined {
  if (v === null || typeof v !== "object" || Array.isArray(v)) return undefined;
  const o = v as Record<string, unknown>;
  const out: FastrLook = {};
  if (o.palette !== null && typeof o.palette === "object") {
    const p = o.palette as Record<string, unknown>;
    const palette: Partial<FastrThemePalette> = {};
    for (const k of PALETTE_KEYS) {
      const c = p[k];
      if (typeof c === "string" && HEX6.test(c.trim())) {
        palette[k] = c.trim().toLowerCase();
      }
    }
    if (Object.keys(palette).length > 0) out.palette = palette;
  }
  if (isOneOf(FASTR_FONT_PAIR_IDS, o.fonts)) out.fonts = o.fonts;
  if (isOneOf(FASTR_LOOK_HEADING_CASES, o.headingCase)) {
    out.headingCase = o.headingCase;
  }
  if (isOneOf(FASTR_LOOK_HEADING_WEIGHTS, o.headingWeight)) {
    out.headingWeight = o.headingWeight;
  }
  if (isOneOf(FASTR_LOOK_HEADING_COLORS, o.headingColor)) {
    out.headingColor = o.headingColor;
  }
  if (isOneOf(FASTR_LOOK_HEADING_ALIGNS, o.headingAlign)) {
    out.headingAlign = o.headingAlign;
  }
  if (isOneOf(FASTR_LOOK_HEADING_SCALES, o.headingScale)) {
    out.headingScale = o.headingScale;
  }
  if (isOneOf(FASTR_LOOK_CORNERS, o.corners)) out.corners = o.corners;
  return Object.keys(out).length > 0 ? out : undefined;
}

// A stable string for a look (keys in one order), for memo keys and change
// detection: two looks that say the same thing give the same key.
export function fastrLookKey(look: FastrLook | undefined): string {
  const n = normalizeFastrLook(look);
  if (n === undefined) return "";
  return JSON.stringify([
    n.palette
      ? PALETTE_KEYS.map((k) => n.palette?.[k] ?? "")
      : null,
    n.fonts ?? null,
    n.headingCase ?? null,
    n.headingWeight ?? null,
    n.corners ?? null,
    n.headingColor ?? null,
    n.headingAlign ?? null,
    n.headingScale ?? null,
  ]);
}

// Whether a look changes the type (and so needs measured fits).
function changesType(look: FastrLook): boolean {
  return look.fonts !== undefined || look.headingCase !== undefined ||
    look.headingWeight !== undefined;
}

// The type a look sets on a theme: the faces, the heading case, weight and
// tracking. Undefined when the look leaves the type alone.
type LookType = {
  fontImport: string;
  fontBody: string;
  fontHeading: string;
  headingCase: FastrLookHeadingCase;
  headingWeight: string;
  headingTracking: string;
};

function lookType(
  base: FastrThemeTokens,
  look: FastrLook,
): LookType | undefined {
  if (!changesType(look)) return undefined;
  const pair = look.fonts !== undefined
    ? FASTR_FONT_PAIRS[look.fonts] as FastrFontPair
    : undefined;
  const baseCase: FastrLookHeadingCase = base.headingCase === "uppercase"
    ? "uppercase"
    : "none";
  const headingCase = look.headingCase ?? baseCase;
  const headingWeight = look.headingWeight !== undefined
    ? WEIGHT_CSS[look.headingWeight]
    : pair !== undefined
    ? WEIGHT_CSS.bold
    : base.headingWeight;
  const headingTracking = pair !== undefined
    ? pair.tracking[headingCase]
    : headingCase === baseCase
    ? base.headingTracking
    : headingCase === "uppercase"
    ? "0.04em"
    : "0em";
  return {
    fontImport: pair?.fontImport ?? base.fontImport,
    fontBody: pair?.fontBody ?? base.fontBody,
    fontHeading: pair?.fontHeading ?? base.fontHeading,
    headingCase,
    headingWeight,
    headingTracking,
  };
}

// The key a look's measured fits are filed under on a base theme. The
// weight is the CSS weight it resolves to, so "bold" on a theme whose
// headings are already 700 files with the theme's own.
export function fastrLookFitKey(
  theme: FastrReportTheme,
  look: FastrLook,
): string | undefined {
  const base = fastrThemeTokens(theme);
  const t = lookType(base, look);
  if (t === undefined) return undefined;
  return [theme, look.fonts ?? "-", t.headingCase, t.headingWeight].join("|");
}

// Whether the look's type, on this theme, is the theme's own type exactly
// (no face, case or weight actually changes): then the theme's fits stand.
function isThemeOwnType(base: FastrThemeTokens, t: LookType): boolean {
  return t.fontBody === base.fontBody && t.fontHeading === base.fontHeading &&
    t.headingCase === (base.headingCase === "uppercase" ? "uppercase" : "none") &&
    t.headingWeight === base.headingWeight &&
    t.headingTracking === base.headingTracking;
}

// Why a look cannot be set as asked on this theme, in sentences a host or a
// model can act on; empty when every part of it applies.
export function fastrLookProblems(
  theme: FastrReportTheme,
  look: FastrLook,
): string[] {
  const base = fastrThemeTokens(theme);
  const t = lookType(base, look);
  if (t === undefined || isThemeOwnType(base, t)) return [];
  if (fastrThemeHasOwnGeometry(base)) {
    return [
      `The "${theme}" theme sets its own body size, so its typefaces, heading case and heading weight cannot be changed. Choose another base theme, or change only colours and corners.`,
    ];
  }
  const key = fastrLookFitKey(theme, look);
  if (key === undefined || FASTR_LOOK_FITS[key] === undefined) {
    return [
      `This typeface, case and weight have not been measured on the "${theme}" theme, so they would move page breaks. Choose another pairing or base theme.`,
    ];
  }
  return [];
}

const UNIT_FIT: FastrLookFit = { headingFit: {}, textFit: {}, bodyTracking: "0em" };

const resolved = new Map<string, FastrThemeTokens>();

// The theme's tokens with a look laid over them. Without a look (or with an
// empty one) this is fastrThemeTokens(theme), the same object. The type part
// of a look applies only with measured fits (see the file note); `measuring`
// is for the width-fit harness alone, which sets a look's type with no fits
// in order to measure them.
export function fastrResolveThemeTokens(
  theme: FastrReportTheme,
  look?: FastrLook | null,
  opts?: { measuring?: boolean },
): FastrThemeTokens {
  const base = fastrThemeTokens(theme);
  const n = normalizeFastrLook(look);
  if (n === undefined) return base;
  const memo = `${theme}\u0000${fastrLookKey(n)}\u0000${
    opts?.measuring ? 1 : 0
  }`;
  const hit = resolved.get(memo);
  if (hit !== undefined) return hit;

  let spec: FastrThemeTokens = { ...base };
  const t = lookType(base, n);
  if (t !== undefined && !isThemeOwnType(base, t)) {
    const key = fastrLookFitKey(theme, n);
    const measured = key !== undefined ? FASTR_LOOK_FITS[key] : undefined;
    const fit = opts?.measuring ? (measured ?? UNIT_FIT) : measured;
    if (fit !== undefined && !fastrThemeHasOwnGeometry(base)) {
      const bias = (n.fonts !== undefined
        ? (FASTR_FONT_PAIRS[n.fonts] as FastrFontPair).headingFitBias ?? 1
        : 1);
      spec = {
        ...spec,
        fontImport: t.fontImport,
        fontBody: t.fontBody,
        fontHeading: t.fontHeading,
        headingCase: t.headingCase,
        headingWeight: t.headingWeight,
        headingTracking: t.headingTracking,
        headingFit: Object.fromEntries(
          Object.entries(fit.headingFit).map(([tag, f]) => [
            tag,
            Number((f * bias).toFixed(4)),
          ]),
        ),
        textFit: { ...fit.textFit },
        bodyTracking: fit.bodyTracking,
      };
    }
  }
  if (n.corners !== undefined) spec.radius = CORNER_CSS[n.corners];
  if (n.headingScale === "compact") {
    const headings: Partial<
      Record<FastrHeadingTag, Partial<FastrHeadingStyle>>
    > = { ...spec.headings };
    for (const tag of FASTR_HEADING_TAGS) {
      const size = FASTR_LOOK_COMPACT_HEADINGS[tag];
      if (size !== undefined) headings[tag] = { ...headings[tag], size };
    }
    spec.headings = headings;
  }
  if (n.headingColor !== undefined || n.headingAlign !== undefined) {
    spec.headingColor = n.headingColor;
    spec.headingAlign = n.headingAlign;
    const rules = headingLookCss(n.headingColor, n.headingAlign);
    spec.extraCss = spec.extraCss.trim().length === 0
      ? rules
      : `${spec.extraCss.trimEnd()}\n${rules}`;
  }
  if (n.palette !== undefined) {
    const palette = { ...base.palette, ...n.palette };
    // Which way the tints run follows the page the look actually sets.
    const scheme = luminance(palette.paper) < 0.5 ? "dark" : "light";
    spec = {
      ...spec,
      palette,
      scheme,
      ...deriveFastrThemeColors(palette, scheme, base),
    };
  }
  resolved.set(memo, spec);
  return spec;
}

// Where a look's heading rules do not reach: a cover's title is its layout's
// (its colour the cover ground's ink, its alignment the composition's). The
// suffix adds no specificity (:where), so the rule ranks as a theme's own
// `h1 { … }` does: after it in the sheet, and under a class (a heading's own
// {align=…}, a section bar). The editor's heading LINES are never in a
// cover: the live surface drops the suffix when it re-targets the rule at
// them (FASTR_HEADING_OUTSIDE_COVER_RE).
function outsideCover(tag: FastrHeadingTag): string {
  return `${tag}:where(:not(.fm-cover ${tag}))`;
}
export const FASTR_HEADING_OUTSIDE_COVER_RE =
  /:where\(:not\(\.fm-cover h[1-6]\)\)/g;

// The rules a look's heading colour and alignment are drawn with, written as
// a theme's extraCss is (one selector list per line, unscoped) and appended
// to it, so they follow the theme's own heading rules in every sheet.
function headingLookCss(
  color: FastrLookHeadingColor | undefined,
  align: FastrLookHeadingAlign | undefined,
): string {
  const sel = FASTR_HEADING_TAGS.map(outsideCover).join(", ");
  const out: string[] = [];
  if (color !== undefined) {
    out.push(
      `${sel} { color: var(${
        color === "accent" ? "--fm-accent-text" : "--fm-ink"
      }); }`,
    );
  }
  if (align !== undefined) out.push(`${sel} { text-align: ${align}; }`);
  return out.join("\n");
}

// The font import a look's document needs (the pair's, or the theme's).
export function fastrLookFontImport(
  theme: FastrReportTheme,
  look?: FastrLook | null,
): string {
  return fastrResolveThemeTokens(theme, look).fontImport;
}

// Relative luminance of a #rrggbb colour (WCAG), 0-1.
function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  const ch = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * ch((n >> 16) & 255) + 0.7152 * ch((n >> 8) & 255) +
    0.0722 * ch(n & 255);
}

// Every look the width-fit harness measures on a theme: each pairing (and
// the theme's own faces) in each case and weight, one per distinct fit key,
// leaving out the theme's own type (its fits are the theme's).
export function fastrLookMatrix(theme: FastrReportTheme): FastrLook[] {
  const base = fastrThemeTokens(theme);
  if (fastrThemeHasOwnGeometry(base)) return [];
  const out: FastrLook[] = [];
  const seen = new Set<string>();
  for (const fonts of [undefined, ...FASTR_FONT_PAIR_IDS]) {
    for (const headingCase of FASTR_LOOK_HEADING_CASES) {
      for (const headingWeight of FASTR_LOOK_HEADING_WEIGHTS) {
        const look: FastrLook = {
          ...(fonts !== undefined ? { fonts } : {}),
          headingCase,
          headingWeight,
        };
        const t = lookType(base, look);
        if (t === undefined || isThemeOwnType(base, t)) continue;
        const key = fastrLookFitKey(theme, look);
        if (key === undefined || seen.has(key)) continue;
        seen.add(key);
        out.push(look);
      }
    }
  }
  return out;
}
