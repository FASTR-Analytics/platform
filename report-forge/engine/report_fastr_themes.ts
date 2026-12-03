// ⚠️  SYNCED FROM report-forge (github.com/NicholasWillmott/report-forge)
// ⚠️  DO NOT EDIT HERE - changes are overwritten on the next sync.
//     Edit the report-forge repo, then run its ./sync.

// =============================================================================
// FASTR Markdown themes: the design tokens behind the format's REAL
// stylesheets. They drive a deterministic renderer: report_fastr_css.ts
// projects one token set into `--fm-*` custom properties that the single
// structure sheet reads.
//
// A theme is therefore swappable at any time: a FASTR Markdown body carries no
// CSS of its own. Adding a theme is safe; REMOVING a built-in strands every
// document stored on it (it falls back to the default theme's tokens), so a
// host with stored documents migrates them first.
// =============================================================================

import type { ReportForgeText } from "./i18n.ts";

// The BUILT-IN themes only, in the order a picker lists them. A host adds its
// own with registerFastrTheme, so this is not every theme a document may be
// on: fastrThemeIds() is the full list and isFastrReportTheme the test. Use
// this one only where a static list is needed.
export const FASTR_REPORT_THEMES = [
  "default",
  "minimal",
  "corporate",
  "ministry",
  "executive",
  "clinical",
  "editorial",
  "swiss",
  // The artistic pair, matching the html style briefs of the same names.
  "bauhaus",
  "broadsheet",
  // A national survey report's house style, after the Somalia HHFA results.
  "assessment",
] as const;
type FastrBuiltInTheme = (typeof FASTR_REPORT_THEMES)[number];
// A theme's id: a built-in or one a host registered, so any string.
// isFastrReportTheme tells whether one is known.
export type FastrReportTheme = string;

// The FOUR colours a theme is. Everything else the stylesheet needs (surfaces,
// borders, the muted ink, the dark band, the chart cycle, the status colours)
// is mixed from these by deriveFastrThemeColors, so a theme never has more
// than four colours and a tint of one of them is still that colour.
//   paper  the page
//   ink    the text
//   accent the theme's own colour: headings' rules, info, success, the
//          rising delta, a chart's "good"
//   warm   the theme's warm pole: danger, a chart's "bad", the falling delta
// There were five until the cool pole went (Nick, 2026-09-18). It had been a
// green on every theme whatever else the theme was made of, and re-cutting it
// as each theme's own cool colour only moved the problem: on the slate and
// navy themes the cool pole and the accent were two blues doing one job. So
// the accent does that job. A theme now has ONE hue plus its warm, and the
// pair still says what it means by TEMPERATURE: the accent is the cooler of
// the two and carries the good news, the warm pole the hotter and carries the
// bad. Warning is neither: it is the theme's gold, derived from the warm pole
// (see deriveFastrThemeColors), which is why the caution tier survives having
// no colour of its own.
//
// The catch, kept in the open: on a theme whose accent IS warm (Editorial's
// ochre, Swiss's and Bauhaus's red, Broadsheet's maroon) the
// good news and the bad news are two warm tones, told apart by depth rather
// than by hue. Those themes lean on the lightness gap, which the theme tests
// hold them to.
//
// The four are also the four TONES a block can take as its ground
// (`tone=ink`, `tone=warm`): FASTR_GROUNDS, each with the type that reads on
// it. Only four, so the picker shows four (Nick, 2026-09-18). `cool` is a
// retired spelling and renders as the accent (FASTR_TONE_ALIASES).
export type FastrThemePalette = {
  paper: string;
  ink: string;
  accent: string;
  warm: string;
};

// Callout kinds, stat deltas and role marks carry MEANING. Their colours are
// the theme's own (danger is its warm pole, success and info its accent, the
// warning its gold), so they read as what they mean ON THAT PAGE. Success and
// info share the accent: with four colours the theme's hue is both its note
// and its good news, and the two callouts differ by their title and icon.
export type FastrColorScheme = "light" | "dark";
export type FastrThemeSemantic = {
  info: string;
  success: string;
  warning: string;
  danger: string;
};

// What a theme lends to charts, all derived from the four: `series` is the
// cycle (accent, warm, then shades and tints of the two) behind the two
// discrete colour scales; good is the accent, bad the warm pole and warn the
// theme's gold, so they read as what they mean ON THE THEME'S OWN PAGE
// rather than borrowing the app's red and green.
export type FastrThemeChart = {
  series: string[];
  // Reference / no-signal: the single-grey scale, a roll-up total series, an
  // unchanged bar in a percent-change chart.
  neutral: string;
  good: string;
  bad: string;
  // The caution tier between good and bad: the middle traffic light of a
  // thresholds table. An amber the theme would use (gold on Art Deco, the
  // yellow ink on Risograph, a khaki on Minimal).
  warn: string;
  // The sequential scale's ends (the blue-green option), [from, to]: `to` is
  // the emphatic end — the one a lone series takes — and `from` the receding
  // one, so a light theme runs tint → shade and a dark theme dim → bright.
  ramp: [string, string];
};

// The six heading levels, as a theme may re-cut them. LOAD-BEARING: a
// heading's SIZE, WEIGHT and LEADING decide its box height, and three sheets
// have to agree on that box or the editor's page boxes break where print does
// not — the structure sheet (report_fastr_css), the editor's own cm-fm-h*
// lines (same file) and the Word export (report_fastr_word). Every one of
// them reads these tokens, which is why a theme re-cuts a heading HERE and
// never with a `h1 { font-size }` rule in its extraCss: margins and paddings
// are measured off the live sheet at layout time (measurePrintMetrics) and so
// may be overridden freely, but a font metric is not measured, it is read.
export const FASTR_HEADING_TAGS = ["h1", "h2", "h3", "h4", "h5", "h6"] as const;
export type FastrHeadingTag = (typeof FASTR_HEADING_TAGS)[number];
// The space around a heading, in the heading's own em: the structure sheet's
// margins (which the editor measures, so its flow follows) and the Word
// export's paragraph spacing. Professionally set reports leave three to five
// times as much space above a heading as below it, so a heading reads as the
// start of what follows instead of floating between two blocks. A section
// (h1) is set larger, so its smaller em still gives it a little more room
// above than a subheading.
export const FASTR_HEADING_SPACE = {
  sectionTop: 1.5,
  top: 1.8,
  bottom: 0.4,
} as const;
// The house body type: the size and leading every built-in theme sets its body
// text at, which every em in the structure sheet is relative to. A theme may
// name its own (FastrThemeSpec.bodySize/bodyLeading); the built-ins do not, so
// one number moves them all. LOAD-BEARING like the heading cut: print reads it
// as --fm-body-size/--fm-body-leading on <body>, the editor reads the same two
// on .cm-content (live_preview_extension's livePreviewTheme), the Word export
// and the page map read fastrBodyLinePx, so all of them set one rhythm.
export const FASTR_BODY_SIZE_PX = 16;
export const FASTR_BODY_LEADING = 1.55;

// A theme's body size in px and its leading: the house body where it names
// none.
export function fastrBodyType(
  tokens: Pick<FastrThemeSpec, "bodySize" | "bodyLeading">,
): { sizePx: number; leading: number } {
  const size = tokens.bodySize;
  const leading = tokens.bodyLeading;
  return {
    sizePx: size !== undefined && size > 0 ? size : FASTR_BODY_SIZE_PX,
    leading: leading !== undefined && leading > 0
      ? leading
      : FASTR_BODY_LEADING,
  };
}

// Whether a theme lays a report out on its OWN geometry: it names its body
// type, so its lines are not the house's and it cannot be a skin of the
// default theme's boxes (the geometry rule at FASTR_THEME_SPECS). The
// geometry test and the width-fit harness pass it by.
export function fastrThemeHasOwnGeometry(
  tokens: Pick<FastrThemeSpec, "bodySize" | "bodyLeading">,
): boolean {
  return tokens.bodySize !== undefined || tokens.bodyLeading !== undefined;
}

// Words a line of the house body holds at the print column (measured: 14.2
// on the fixtures' prose), which the format guide's page budget is written
// for ("a line of prose, about 14 words, costs 3 units").
export const FASTR_HOUSE_WORDS_PER_LINE = 14;
// What a line of prose costs in that budget, paragraph spacing included.
const HOUSE_LINE_UNITS = 3;

// How a theme on its own body reads the format guide's page budget, or
// undefined for a theme on the house body (the guide is written for it):
// what a line of prose holds and costs, what type set blocks cost against
// the guide's figures, and how much more prose a page holds. The AI's
// editing brief states these for the report it edits.
export function fastrThemeProse(
  tokens: Pick<
    FastrThemeSpec,
    "bodySize" | "bodyLeading" | "proseWordsPerLine"
  >,
): {
  wordsPerLine: number;
  lineUnits: number;
  typeScale: number;
  capacity: number;
} | undefined {
  if (!fastrThemeHasOwnGeometry(tokens)) return undefined;
  const typeScale = fastrBodyLinePx(tokens) / fastrBodyLinePx({});
  const wordsPerLine = tokens.proseWordsPerLine ?? FASTR_HOUSE_WORDS_PER_LINE;
  return {
    wordsPerLine,
    lineUnits: HOUSE_LINE_UNITS * typeScale,
    typeScale,
    capacity: wordsPerLine / FASTR_HOUSE_WORDS_PER_LINE / typeScale,
  };
}

// The height of one line of a theme's body text, px.
export function fastrBodyLinePx(
  tokens: Pick<FastrThemeSpec, "bodySize" | "bodyLeading">,
): number {
  const { sizePx, leading } = fastrBodyType(tokens);
  return sizePx * leading;
}

export type FastrHeadingStyle = {
  // em of the body text.
  size: string;
  // A CSS font-weight, or "heading" for the theme's own headingWeight.
  weight: string;
  lineHeight: string;
};

const FASTR_HEADING_DEFAULTS: Record<FastrHeadingTag, FastrHeadingStyle> = {
  h1: { size: "2.15em", weight: "heading", lineHeight: "1.2" },
  h2: { size: "1.55em", weight: "heading", lineHeight: "1.2" },
  h3: { size: "1.2em", weight: "heading", lineHeight: "1.2" },
  h4: { size: "1em", weight: "heading", lineHeight: "1.2" },
  h5: { size: "1em", weight: "heading", lineHeight: "1.2" },
  h6: { size: "1em", weight: "heading", lineHeight: "1.2" },
};

// The text roles a theme may restyle (face, case, tracking, weight), each
// fitted to the default theme's width (FastrThemeSpec.textFit) and read by
// the structure sheet as --fm-fit-<role>:
//   caption        a figure's caption
//   callout-title  a callout's title line
//   card-title     a card's title line
//   stat-value     a stat's number
//   stat-label     a stat's label
//   kicker         the letterspaced line above a heading or a cover title
//   th             a table's header cells
//   quote          a pull quote's words
//   cite           a pull quote's attribution
export const FASTR_TEXT_ROLES = [
  "caption",
  "callout-title",
  "card-title",
  "stat-value",
  "stat-label",
  "kicker",
  "th",
  "quote",
  "cite",
] as const;
export type FastrTextRole = (typeof FASTR_TEXT_ROLES)[number];

// A role's width fit: 1 where the theme names none.
export function fastrTextFit(
  tokens: Pick<FastrThemeSpec, "textFit">,
  role: FastrTextRole,
): number {
  const f = tokens.textFit?.[role];
  return f !== undefined && f > 0 ? f : 1;
}

// A level's width fit (FastrThemeSpec.headingFit): 1 where the theme names
// none.
export function fastrHeadingFit(
  tokens: Pick<FastrThemeSpec, "headingFit">,
  tag: FastrHeadingTag,
): number {
  const fit = tokens.headingFit;
  const f = typeof fit === "number" ? fit : fit?.[tag];
  return f !== undefined && f > 0 ? f : 1;
}

// Total: a theme that says nothing about a level gets the default cut. The
// cut is returned FITTED (headingFit): the size divided by the level's fit and
// the leading multiplied by it, so the line box is the cut's whatever the face.
export function fastrHeadingStyle(
  tokens: Pick<FastrThemeSpec, "headings" | "headingFit">,
  tag: FastrHeadingTag,
): FastrHeadingStyle {
  const cut = { ...FASTR_HEADING_DEFAULTS[tag], ...tokens.headings?.[tag] };
  const fit = fastrHeadingFit(tokens, tag);
  if (fit === 1) return cut;
  const round = (n: number) => Number(n.toFixed(4));
  return {
    size: `${round(Number.parseFloat(cut.size) / fit)}em`,
    weight: cut.weight,
    lineHeight: String(round(Number.parseFloat(cut.lineHeight) * fit)),
  };
}

// A theme as written: its four colours, its type and its extra rules.
export type FastrThemeSpec = {
  // Whether the PAGE is light or dark: which way the derived tints run.
  scheme: FastrColorScheme;
  palette: FastrThemePalette;
  // Full `@import url(...)` line, or "" for a system-font theme. <link> is
  // stripped by the sanitizer, so webfonts can only arrive this way.
  fontImport: string;
  fontBody: string;
  fontHeading: string;
  // The theme's ONE corner: every printed box takes it (callouts, cards,
  // figure panels, template panels, toned slots), small marks take it up to
  // 3px (min(var(--fm-radius), 3px)) and pills and discs scale it
  // (calc(var(--fm-radius) * 999): a full pill on a rounded theme, a square
  // on a sharp one), so a report never mixes rounded and square corners.
  // "0px" is a sharp theme. Never a literal radius in a rule.
  radius: string;
  borderWidth: string;
  headingWeight: string;
  headingTracking: string;
  // "none" | "uppercase"
  headingCase: string;
  // Body column width.
  measure: string;
  // The body text's size, px, and its leading (a unitless multiple), for a
  // theme that must keep another document's rhythm: absent, the house body
  // (FASTR_BODY_SIZE_PX, FASTR_BODY_LEADING). No built-in names one.
  bodySize?: number;
  bodyLeading?: number;
  // How many words a line of this theme's body holds at the print column,
  // on real report prose (measured in headless Chrome, as theme_fit.ts
  // measures widths): what the AI's page budget is read with on a theme
  // that names its own body (fastrThemeProse). Absent, the house figure
  // the format guide is written for (FASTR_HOUSE_WORDS_PER_LINE).
  proseWordsPerLine?: number;
  // An unordered list's marker, one glyph: absent, a bullet (\u2022).
  bullet?: string;
  // The chart colours, for a theme whose charts must keep another
  // document's: the series cycle and the sequential ramp ([from, to], as
  // FastrThemeChart.ramp). Absent, both are mixed from the four colours
  // (deriveFastrThemeColors), which is what every theme but one does.
  chartSeries?: string[];
  chartRamp?: [string, string];
  // The family a figure's own text (titles, axes, legends) is set in, for a
  // theme whose charts must match its body. The host draws figures on a
  // canvas, so it must have the family loaded itself (the platform
  // self-hosts it); absent, figures keep the host's own face.
  chartFont?: string;
  // Where a figure's caption sits: "below" (absent) or "above" the chart.
  // A token, not an extraCss rule, because the Word export places it too.
  figureCaption?: "above" | "below";
  // Per-level heading cuts, for the levels this theme does not take as they
  // come (FASTR_HEADING_DEFAULTS). Read through fastrHeadingStyle. No
  // built-in theme re-cuts a level (the geometry rule at FASTR_THEME_SPECS); a host
  // theme that must reproduce another document's look may.
  headings?: Partial<Record<FastrHeadingTag, Partial<FastrHeadingStyle>>>;
  // The headings' colour and alignment where a document's LOOK names them
  // (report_fastr_looks.ts sets these two, with the rules that draw them
  // appended to extraCss; the Word export reads them here). No theme names
  // either: a theme colours or centres a heading in its own extraCss.
  headingColor?: "ink" | "accent";
  headingAlign?: "left" | "center";
  // How much wider than the default theme's this theme's headings set at the
  // same cut, per level: its face, weight, case and tracking, measured on a
  // corpus of report headings (harness/theme_fit.ts writes the numbers).
  // A heading is set at its cut divided by the fit, on leading multiplied by
  // it, and its margins hold their size (--fm-h-fit): it wraps where the
  // default theme's heading wraps and stands exactly as tall, so a theme
  // switch moves no page break. One number fits every level; absent levels
  // are 1.
  headingFit?: number | Partial<Record<FastrHeadingTag, number>>;
  // The same fit for the text roles a theme restyles (FASTR_TEXT_ROLES): a
  // role is set at the structure sheet's size divided by it, on leading
  // multiplied by it. Measured by the same harness. Absent roles are 1.
  textFit?: Partial<Record<FastrTextRole, number>>;
  // Letter-spacing for body text, so a body face narrower or wider than the
  // default theme's sets its lines to the same width and wraps them where
  // the default theme does (measured by the same harness). Absent is 0.
  bodyTracking?: string;
  // Rules the token model cannot express. They may name the five as
  // --fm-paper, --fm-ink, --fm-accent and --fm-warm (and a
  // ground's type as --fm-<tone>-ground-ink), and never a literal colour.
  extraCss: string;
};

export const FASTR_GROUNDS = ["paper", "ink", "accent", "warm"] as const;
export type FastrGround = (typeof FASTR_GROUNDS)[number];
// A palette colour as a GROUND: the panel colour and the type on it.
export type FastrGroundColors = { color: string; ink: string };

// The colours the stylesheet reads, mixed from a palette.
export type FastrDerivedColors = {
  page: string;
  // Card / callout ground.
  surface: string;
  // Subtle secondary ground (stat tiles, table stripes).
  surfaceAlt: string;
  ink: string;
  inkMuted: string;
  accent: string;
  border: string;
  // The four tones: each palette colour as a ground, with the paper or the
  // ink as its type, whichever stands further from it. The paper ground
  // carries a hint of ink, or a paper panel on the paper page would be
  // invisible; the ink ground is the dark band on a light theme and the
  // light one on a dark theme.
  grounds: Record<FastrGround, FastrGroundColors>;
  // The status colours as they read on the page, and the same four for a
  // ground of the other darkness (a dark band on a light theme, a light
  // panel on a dark one), faded toward the paper.
  semantic: FastrThemeSemantic;
  semanticOnDark: FastrThemeSemantic;
  semanticOnLight: FastrThemeSemantic;
  // The lighter and the darker of paper and ink: the literal inks a custom
  // bg colour picks between.
  lightInk: string;
  darkInk: string;
  chart: FastrThemeChart;
};

export type FastrThemeTokens = FastrThemeSpec & FastrDerivedColors;

const SYSTEM_SANS =
  `system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif`;

function googleFonts(spec: string): string {
  return `@import url('https://fonts.googleapis.com/css2?${spec}&display=swap');`;
}

// GEOMETRY: a built-in theme is a SKIN. It lays every body out to the default
// theme's boxes, so a report fitted to its pages on one theme fits on all of
// them (a theme switch moved whole sections to other pages, and clipped page
// templates, until 2026-11-03). What a theme may change: faces, case,
// tracking, weights, colours, grounds and how a rule is drawn. What it may
// not: a box's height or a text column's width. Concretely:
//   • headings keep the default cut; a wider or narrower face is fitted by
//     headingFit, never re-cut;
//   • an h2's bottom rule is the structure sheet's 0.25em + 1px: a heavier
//     rule gives the difference back out of the padding;
//   • any other rule on a heading is its ::after, set in the heading's
//     margin, out of the flow;
//   • a block's borders and padding add up to the default theme's on every
//     side (a heavier rule takes its width out of the padding next to it).
// tests/report_theme_geometry_test.ts holds every theme to it, except one
// that names its own body (fastrThemeHasOwnGeometry): Assessment is a
// different density by design, and a switch to or from it re-paginates.
const FASTR_THEME_SPECS: Record<FastrBuiltInTheme, FastrThemeSpec> = {
  default: {
    scheme: "light",
    palette: {
      paper: "#fcfcfb",
      ink: "#24292e",
      accent: "#4e6f94",
      warm: "#936653",
    },
    // Inter, not the system stack this theme used to name. A system font is
    // whatever the MACHINE has, and the PDF is printed by a headless Chrome
    // on a server whose only face is Liberation: the author's page
    // was set in Segoe UI or SF and the PDF came back in something else, with
    // every line wrapping at a different word. Inter is inlined into the
    // printed document like every other theme's face (inline_theme_fonts.ts),
    // so both sides set the same type. It is also what the app itself uses,
    // and the nearest free relative of the UI faces this theme used to borrow.
    fontImport: googleFonts("family=Inter:wght@400;500;600;700"),
    fontBody: `Inter, ${SYSTEM_SANS}`,
    fontHeading: `Inter, ${SYSTEM_SANS}`,
    radius: "6px",
    borderWidth: "1px",
    headingWeight: "700",
    headingTracking: "-0.01em",
    headingCase: "none",
    measure: "56rem",
    extraCss: `
h2 { border-bottom-color: var(--fm-border); }
.fm-stat { border-color: var(--fm-border); }
.fm-quote { border-left-color: var(--fm-accent); }
.fm-steps > *::before { color: var(--fm-accent-text); }
thead th { background: var(--fm-surface-alt); }
`,
  },
  minimal: {
    scheme: "light",
    palette: {
      paper: "#fafaf8",
      ink: "#2b2b2b",
      accent: "#6b7280",
      warm: "#8c6e63",
    },
    fontImport: googleFonts("family=Inter:wght@400;500;600;700"),
    fontBody: `Inter, ${SYSTEM_SANS}`,
    fontHeading: `Inter, ${SYSTEM_SANS}`,
    radius: "0px",
    borderWidth: "1px",
    headingWeight: "600",
    headingTracking: "-0.02em",
    headingCase: "none",
    measure: "44rem",
    headingFit: 0.969,
    textFit: {
      "stat-value": 0.962,
      "kicker": 1.098,
      "th": 0.989,
    },
    extraCss: `
.fm-callout { border-left-width: 2px; background: none; padding-left: calc(1.2em + 2px); }
.fm-card { box-shadow: none; }
h2 { border-bottom-color: var(--fm-border); }
/* Hairlines instead of fills: nothing is boxed unless it has to be. A
   flush-left box keeps its column by moving its inset to the right. */
.fm-stat { background: none; border-top: 2px solid var(--fm-ink); padding-top: calc(1em - 1px); border-radius: 0; padding-left: 0; padding-right: 2.2em; }
.fm-stat__value { font-weight: 600; }
.fm-figure { position: relative; }
.fm-figure::after { content: ""; position: absolute; left: 0; right: 0; bottom: calc(-0.8em - 1px); border-bottom: 1px solid var(--fm-border); pointer-events: none; }
.fm-quote { padding-left: 0; padding-right: calc(1.2em + 4px); border-left-width: 0; font-weight: 300; color: var(--fm-ink); }
.fm-steps { border-color: transparent; background: none; }
.fm-steps > * { border-bottom: 1px solid var(--fm-border); padding-left: 3.4em; padding-right: calc(2em - 2 * var(--fm-border-give, 0px)); }
thead th { border-bottom-width: 1px; padding-bottom: calc(0.5em * var(--fm-fit-th, 1) + 1px); font-weight: 600; }
.fm-kicker { letter-spacing: 0.3em; }
`,
  },
  corporate: {
    scheme: "light",
    palette: {
      paper: "#f7f8fa",
      ink: "#1f2a37",
      accent: "#3d5a80",
      warm: "#8e5f48",
    },
    fontImport: googleFonts("family=Inter:wght@400;600;700;800"),
    fontBody: `Inter, ${SYSTEM_SANS}`,
    fontHeading: `Inter, ${SYSTEM_SANS}`,
    radius: "8px",
    borderWidth: "1px",
    headingWeight: "800",
    headingTracking: "-0.015em",
    headingCase: "none",
    measure: "56rem",
    headingFit: 1.003,
    textFit: {
      "stat-value": 1.011,
    },
    extraCss: `
h1 { position: relative; }
h1::after { content: ""; position: absolute; left: 0; right: 0; bottom: calc(-0.12em * var(--fm-h-fit, 1) - 3px); border-bottom: 3px solid var(--fm-accent); pointer-events: none; }
h2 { color: var(--fm-accent-text); }
.fm-card { box-shadow: 0 1px 3px color-mix(in srgb, var(--fm-ink) 8%, transparent); }
/* A consultancy deck's devices: capped tiles, soft shadow, ruled tables. */
.fm-stat { border-top: 4px solid var(--fm-accent); padding-top: calc(1em - 3px); box-shadow: 0 1px 3px color-mix(in srgb, var(--fm-ink) 8%, transparent); }
.fm-callout { box-shadow: 0 1px 3px color-mix(in srgb, var(--fm-ink) 8%, transparent); }
.fm-quote { position: relative; z-index: 0; }
.fm-quote { border-left-color: transparent; }
.fm-quote::before { content: ""; position: absolute; inset: -0.8em -0.6em; z-index: -1; pointer-events: none; background: var(--fm-surface); border-left: 4px solid var(--fm-accent); border-radius: var(--fm-radius); }
.fm-steps { box-shadow: 0 1px 3px color-mix(in srgb, var(--fm-ink) 8%, transparent); }
.fm-steps > *::before { color: var(--fm-accent-text); }
thead th { background: var(--fm-accent); color: var(--fm-accent-ground-ink); }
`,
  },
  ministry: {
    scheme: "light",
    palette: {
      paper: "#f7f6f1",
      ink: "#22302a",
      accent: "#3e6b58",
      warm: "#855847",
    },
    fontImport: googleFonts(
      "family=Merriweather:wght@700;900&family=Source+Sans+3:wght@400;600",
    ),
    fontBody: `"Source Sans 3", ${SYSTEM_SANS}`,
    fontHeading: `Merriweather, Georgia, serif`,
    radius: "4px",
    borderWidth: "1px",
    headingWeight: "900",
    headingTracking: "0",
    headingCase: "none",
    measure: "54rem",
    headingFit: 1.04,
    textFit: {
      "caption": 1.189,
      "callout-title": 1.13,
      "card-title": 1.129,
      "stat-value": 1.065,
      "kicker": 1.117,
      "th": 0.983,
      "quote": 1.155,
      "cite": 1.013,
    },
    bodyTracking: "0.059em",
    extraCss: `
h1 { text-align: center; }
h2 { color: var(--fm-accent-text); border-bottom: 2px solid var(--fm-border); padding-bottom: calc(0.25em * var(--fm-h-fit, 1) - 1px); }
.fm-stat__value { font-family: var(--fm-font-heading); }
/* Official-document furniture: ruled tables, serif plates. */
.fm-figure { position: relative; }
.fm-figure::before { content: ""; position: absolute; left: 0; right: 0; top: calc(-0.8em - 1px); border-top: 1px solid var(--fm-border); pointer-events: none; }
.fm-figure__caption { font-family: var(--fm-font-heading); }
.fm-quote { border-left-color: var(--fm-accent); }
.fm-steps > *::before { font-family: var(--fm-font-heading); color: var(--fm-accent-text); }
thead th { background: var(--fm-surface-alt); }
.fm-cover { text-align: center; }
.fm-kicker { letter-spacing: 0.3em; }
`,
  },
  executive: {
    scheme: "light",
    palette: {
      paper: "#f6f7f9",
      ink: "#1e232b",
      accent: "#4b5d78",
      warm: "#85515c",
    },
    fontImport: googleFonts(
      "family=Playfair+Display:wght@700;900&family=Inter:wght@400;600",
    ),
    fontBody: `Inter, ${SYSTEM_SANS}`,
    fontHeading: `"Playfair Display", Georgia, serif`,
    radius: "0px",
    borderWidth: "1px",
    headingWeight: "900",
    headingTracking: "-0.01em",
    headingCase: "none",
    measure: "52rem",
    headingFit: 0.948,
    textFit: {
      "caption": 0.961,
      "callout-title": 0.935,
      "card-title": 0.929,
      "stat-value": 0.886,
      "kicker": 1.147,
      "th": 0.929,
      "quote": 0.961,
    },
    extraCss: `
h2 { border-bottom-color: var(--fm-accent); }
.fm-stat__value { font-family: var(--fm-font-heading); }
/* Gold hairlines and display serif carry the whole theme. */
.fm-stat { background: none; border-color: var(--fm-accent) transparent; border-radius: 0; }
.fm-figure { position: relative; }
.fm-figure::before { content: ""; position: absolute; left: 0; right: 0; top: calc(-0.8em - 1px); border-top: 1px solid var(--fm-accent); pointer-events: none; }
.fm-figure::after { content: ""; position: absolute; left: 0; right: 0; bottom: calc(-0.8em - 1px); border-bottom: 1px solid var(--fm-accent); pointer-events: none; }
.fm-figure__caption { font-family: var(--fm-font-heading); font-style: italic; }
.fm-quote { position: relative; z-index: 0; }
.fm-quote { padding-left: calc(0.6em + 2px); padding-right: calc(0.6em + 2px); border-left-width: 0; font-style: italic; text-align: center; }
.fm-quote::before { content: ""; position: absolute; inset: -0.8em 0; z-index: -1; pointer-events: none; border-top: 1px solid var(--fm-accent); border-bottom: 1px solid var(--fm-accent); }
.fm-steps { border-color: transparent; background: none; }
.fm-steps > * { border-bottom: 1px solid var(--fm-accent); }
.fm-steps > *::before { font-family: var(--fm-font-heading); font-size: 1.1em; color: var(--fm-accent-text); }
thead th { border-bottom-width: 1px; border-bottom-color: var(--fm-accent); padding-bottom: calc(0.5em * var(--fm-fit-th, 1) + 1px); font-family: var(--fm-font-heading); }
.fm-kicker { letter-spacing: 0.35em; }
`,
  },
  clinical: {
    scheme: "light",
    palette: {
      paper: "#f9fbfb",
      ink: "#1f2d33",
      accent: "#3f7c86",
      warm: "#96614a",
    },
    fontImport: googleFonts("family=IBM+Plex+Sans:wght@400;500;600;700"),
    fontBody: `"IBM Plex Sans", ${SYSTEM_SANS}`,
    fontHeading: `"IBM Plex Sans", ${SYSTEM_SANS}`,
    radius: "4px",
    borderWidth: "1px",
    headingWeight: "600",
    headingTracking: "-0.01em",
    headingCase: "none",
    measure: "56rem",
    headingFit: 0.957,
    textFit: {
      "caption": 1.006,
      "callout-title": 1.015,
      "card-title": 1.025,
      "stat-value": 1.206,
      "stat-label": 1.006,
      "kicker": 0.98,
      "th": 1.026,
      "quote": 0.992,
      "cite": 1.011,
    },
    bodyTracking: "0.027em",
    extraCss: `
/* A data theme: the table and the stat tile are the primary devices. */
h2 { color: var(--fm-accent-text); }
thead th { background: var(--fm-accent); color: var(--fm-accent-ground-ink); border-bottom-color: transparent; }
tbody tr:nth-child(even) { background: var(--fm-surface-alt); }
.fm-stat { border-left: 4px solid var(--fm-accent); padding-left: calc(1.1em - 3px); }
.fm-quote { position: relative; z-index: 0; }
.fm-quote { border-left-color: transparent; }
.fm-quote::before { content: ""; position: absolute; inset: -0.8em -0.6em; z-index: -1; pointer-events: none; background: var(--fm-surface); border-left: 4px solid var(--fm-accent); }
.fm-steps { background: var(--fm-surface); }
.fm-steps > *::before { color: var(--fm-accent-text); }
`,
  },
  editorial: {
    scheme: "light",
    palette: {
      paper: "#fbf9f5",
      ink: "#262421",
      accent: "#b0774d",
      warm: "#7f4347",
    },
    fontImport: googleFonts(
      "family=IBM+Plex+Serif:wght@400;600;700&family=IBM+Plex+Sans:wght@400;600",
    ),
    fontBody: `"IBM Plex Serif", Georgia, serif`,
    fontHeading: `"IBM Plex Sans", ${SYSTEM_SANS}`,
    radius: "0px",
    borderWidth: "1px",
    headingWeight: "700",
    headingTracking: "-0.02em",
    headingCase: "none",
    measure: "50rem",
    headingFit: {
      h1: 0.936,
      h2: 1.323,
      h3: 0.936,
      h4: 0.936,
      h5: 0.936,
      h6: 0.936,
    },
    textFit: {
      "callout-title": 1.361,
      "card-title": 0.972,
      "stat-value": 1.186,
      "kicker": 1.072,
      "th": 1.378,
      "quote": 0.956,
      "cite": 1.485,
    },
    bodyTracking: "0.007em",
    extraCss: `
h1 { position: relative; }
h1::after { content: ""; position: absolute; left: 0; right: 0; top: calc(-0.2em * var(--fm-h-fit, 1) - 4px); bottom: calc(-0.15em * var(--fm-h-fit, 1) - 1px); border-top: 4px solid var(--fm-ink); border-bottom: 1px solid var(--fm-ink); pointer-events: none; }
h2 { text-transform: uppercase; letter-spacing: 0.08em; border-bottom-color: var(--fm-ink); }
.fm-callout__title { text-transform: uppercase; letter-spacing: 0.1em; }
/* Magazine furniture: a big centred pull quote and ruled plates. */
.fm-quote { position: relative; z-index: 0; }
.fm-quote { padding-left: calc(0.6em + 2px); padding-right: calc(0.6em + 2px); border-left-width: 0; text-align: center; color: var(--fm-ink); }
.fm-quote::before { content: ""; position: absolute; inset: -0.8em 0; z-index: -1; pointer-events: none; border-top: 3px solid var(--fm-ink); border-bottom: 3px solid var(--fm-ink); }
.fm-quote__cite { text-transform: uppercase; letter-spacing: 0.12em; }
.fm-figure { position: relative; }
.fm-figure::before { content: ""; position: absolute; left: 0; right: 0; top: calc(-0.8em - 1px); border-top: 1px solid var(--fm-ink); pointer-events: none; }
.fm-figure__caption { font-style: italic; }
.fm-stat { background: none; border-top: 3px solid var(--fm-ink); padding-top: calc(1em - 2px); border-radius: 0; padding-left: 0; padding-right: 2.2em; }
.fm-steps { border-color: transparent; background: none; }
.fm-steps > * { border-bottom: 1px solid var(--fm-ink); }
.fm-steps > *::before { font-family: var(--fm-font-heading); }
thead th { text-transform: uppercase; letter-spacing: 0.08em; }
.fm-kicker { letter-spacing: 0.3em; }
`,
  },
  swiss: {
    scheme: "light",
    palette: {
      paper: "#f9f9f9",
      ink: "#141414",
      accent: "#b5493e",
      warm: "#652e25",
    },
    fontImport: googleFonts("family=Inter:wght@400;500;700;900"),
    fontBody: `Inter, ${SYSTEM_SANS}`,
    fontHeading: `Inter, ${SYSTEM_SANS}`,
    radius: "0px",
    borderWidth: "2px",
    headingWeight: "900",
    headingTracking: "-0.03em",
    headingCase: "uppercase",
    measure: "54rem",
    headingFit: 1.158,
    textFit: {
      "caption": 1.419,
      "callout-title": 1.38,
      "stat-label": 1.419,
      "kicker": 1.098,
      "th": 1.34,
      "quote": 1.028,
      "cite": 1.028,
    },
    extraCss: `
h1 { text-transform: uppercase; }
/* Grid, weight and silence: rules do the work, nothing is filled. */
h2 { position: relative; text-transform: uppercase; }
h2::after { content: ""; position: absolute; left: 0; right: 0; top: calc(-0.25em * var(--fm-h-fit, 1) - 4px); border-top: 4px solid var(--fm-ink); pointer-events: none; }
.fm-stat { background: none; border-top: 4px solid var(--fm-ink); padding-top: calc(1em - 3px); border-radius: 0; padding-left: 0; padding-right: 2.2em; }
.fm-stat__label { text-transform: uppercase; letter-spacing: 0.08em; font-weight: 700; }
.fm-figure { position: relative; }
.fm-figure::before { content: ""; position: absolute; left: 0; right: 0; top: calc(-0.8em - 4px); border-top: 4px solid var(--fm-ink); pointer-events: none; }
.fm-figure__caption { text-transform: uppercase; letter-spacing: 0.08em; font-weight: 700; }
.fm-callout { background: none; border-left-width: 0; border-top: 4px solid var(--fm-callout-color); padding-top: calc(1em - 4px); padding-left: 0; padding-right: calc(2.4em + 4px); border-radius: 0; }
.fm-callout__title { text-transform: uppercase; letter-spacing: 0.08em; }
.fm-quote { position: relative; z-index: 0; }
.fm-quote { padding-left: 0; padding-right: calc(1.2em + 4px); border-left-width: 0; font-weight: 700; color: var(--fm-ink); }
.fm-quote::before { content: ""; position: absolute; inset: -0.8em 0 0 0; z-index: -1; pointer-events: none; border-top: 4px solid var(--fm-accent); }
.fm-steps { border-color: transparent; background: none; }
.fm-steps > * { border-bottom: 1px solid var(--fm-ink); padding-left: 3.6em; padding-right: calc(1.8em - 2 * var(--fm-border-give, 0px)); }
.fm-steps > *::before { color: var(--fm-accent-text); }
table { box-shadow: 0 -4px 0 var(--fm-ink), 0 4px 0 var(--fm-ink); }
thead th { text-transform: uppercase; letter-spacing: 0.08em; }
.fm-kicker { letter-spacing: 0.3em; }
`,
  },
  bauhaus: {
    scheme: "light",
    palette: {
      paper: "#f3efe6",
      ink: "#1c1c1c",
      accent: "#b6433a",
      warm: "#6b2b24",
    },
    fontImport: googleFonts(
      "family=Archivo:wght@700;900&family=Space+Grotesk:wght@400;500;700",
    ),
    fontBody: `"Space Grotesk", ${SYSTEM_SANS}`,
    fontHeading: `Archivo, ${SYSTEM_SANS}`,
    radius: "0px",
    borderWidth: "3px",
    headingWeight: "900",
    headingTracking: "-0.02em",
    headingCase: "uppercase",
    measure: "54rem",
    headingFit: 1.279,
    textFit: {
      "caption": 1.385,
      "callout-title": 0.927,
      "card-title": 0.943,
      "stat-value": 1.314,
      "stat-label": 0.992,
      "kicker": 1.007,
      "th": 0.962,
      "quote": 0.956,
      "cite": 0.99,
    },
    bodyTracking: "-0.014em",
    extraCss: `
h2 { color: var(--fm-ink); }
.fm-band { box-shadow: inset 0 5px 0 var(--fm-ink), inset 0 -5px 0 var(--fm-ink); }
.fm-stat__value { font-family: var(--fm-font-heading); }
/* Primary blocks, circles and heavy rules — the shapes are the design. A
   heavy rule takes its width out of the padding beside it. */
.fm-stat { border: 3px solid var(--fm-ink); border-top-width: 10px; border-radius: 0; padding: calc(1em - 9px) calc(1.1em - 2px) calc(1em - 2px); }
.fm-figure { position: relative; }
.fm-figure::before { content: ""; position: absolute; left: 0; right: 0; top: calc(-0.8em - 3px); border-top: 3px solid var(--fm-ink); pointer-events: none; }
.fm-figure__caption { font-family: var(--fm-font-heading); text-transform: uppercase; letter-spacing: 0.06em; }
.fm-callout { border: 3px solid var(--fm-ink); border-left-width: 10px; border-radius: 0; padding: calc(1em - 3px) calc(1.2em - 3px) calc(1em - 3px) calc(1.2em - 6px); }
.fm-quote { position: relative; z-index: 0; }
.fm-quote { border-left-color: transparent; color: var(--fm-ink); }
.fm-quote::before { content: ""; position: absolute; inset: -0.8em -0.6em; z-index: -1; pointer-events: none; border: 3px solid var(--fm-ink); border-left: 10px solid var(--fm-accent); }
.fm-steps > * { border-bottom-width: 3px; padding-bottom: calc(1em - 2px); padding-left: 4.4em; padding-right: calc(1em - 2 * var(--fm-border-give, 0px)); }
.fm-steps > *::before { background: var(--fm-accent); color: var(--fm-accent-ground-ink); border-radius: var(--fm-radius); width: 2em; height: 2em; display: grid; place-items: center; left: 1em; top: 0.85em; }
thead th { background: var(--fm-accent); color: var(--fm-accent-ground-ink); }
th, td { border-bottom-color: var(--fm-ink); box-shadow: inset 0 0 0 1px var(--fm-ink); }
`,
  },
  broadsheet: {
    scheme: "light",
    palette: {
      paper: "#f7f4ee",
      ink: "#1c1c1c",
      accent: "#6e3b36",
      warm: "#9b684b",
    },
    fontImport: googleFonts(
      "family=Playfair+Display:wght@700;900&family=Source+Serif+4:opsz,wght@8..60,400;8..60,600",
    ),
    fontBody: `"Source Serif 4", Georgia, serif`,
    fontHeading: `"Playfair Display", Georgia, serif`,
    radius: "0px",
    borderWidth: "1px",
    headingWeight: "900",
    headingTracking: "-0.01em",
    headingCase: "none",
    measure: "52rem",
    headingFit: 0.948,
    textFit: {
      "caption": 1.027,
      "callout-title": 0.954,
      "card-title": 0.949,
      "stat-value": 0.886,
      "stat-label": 1.027,
      "kicker": 1.147,
      "th": 0.877,
      "quote": 0.98,
      "cite": 1.04,
    },
    bodyTracking: "0.01em",
    extraCss: `
h1 { text-align: center; position: relative; }
h1::after { content: ""; position: absolute; left: 0; right: 0; top: calc(-0.15em * var(--fm-h-fit, 1) - 1px); bottom: calc(-0.15em * var(--fm-h-fit, 1) - 1px); border-top: 1px solid var(--fm-ink); border-bottom: 1px solid var(--fm-ink); pointer-events: none; }
/* Front-page furniture: centred double rules, plates with cutlines. */
h2 { text-align: center; border-bottom: 3px double var(--fm-ink); padding-bottom: calc(0.25em * var(--fm-h-fit, 1) - 2px); }
.fm-stat { background: none; border-color: var(--fm-ink) transparent; border-radius: 0; text-align: center; }
.fm-figure { position: relative; }
.fm-figure::after { content: ""; position: absolute; left: 0; right: 0; bottom: calc(-0.8em - 1px); border-bottom: 1px solid var(--fm-ink); pointer-events: none; }
.fm-figure__caption { font-style: italic; text-align: center; }
.fm-quote { position: relative; z-index: 0; }
.fm-quote { padding-left: calc(0.6em + 2px); padding-right: calc(0.6em + 2px); border-left-width: 0; text-align: center; color: var(--fm-ink); }
.fm-quote::before { content: ""; position: absolute; inset: -0.8em 0; z-index: -1; pointer-events: none; border-top: 3px double var(--fm-ink); border-bottom: 3px double var(--fm-ink); }
.fm-steps { border-color: transparent; background: none; }
.fm-steps > * { border-bottom: 1px solid var(--fm-border); }
.fm-steps > *::before { font-family: var(--fm-font-heading); }
thead th { border-bottom: 3px double var(--fm-ink); padding-bottom: calc(0.5em * var(--fm-fit-th, 1) - 1px); font-variant: small-caps; }
.fm-cover { text-align: center; }
.fm-kicker { letter-spacing: 0.35em; }
`,
  },
  // The look of a national health facility assessment report (the Somalia
  // HHFA 2022-2023 national results): Roboto Condensed set small and close,
  // navy ink, a navy rule under each section, figures on pale panels with
  // the caption above, key points on the periwinkle ground (tone=accent) and
  // dash bullets. Its OWN GEOMETRY: the one built-in that names its body
  // (10pt on 1.15, about twice the words a page of the house body holds),
  // so it is not a skin of the default theme's boxes and the geometry rule
  // above does not hold it; a switch to or from it re-paginates the report.
  assessment: {
    scheme: "light",
    palette: {
      paper: "#f7fbff",
      ink: "#1f2b4a",
      accent: "#6b7eb7",
      warm: "#b0644e",
    },
    fontImport: googleFonts(
      "family=Roboto+Condensed:ital,wght@0,400;0,700;1,400",
    ),
    fontBody: `"Roboto Condensed", ${SYSTEM_SANS}`,
    fontHeading: `"Roboto Condensed", ${SYSTEM_SANS}`,
    radius: "0px",
    borderWidth: "1px",
    headingWeight: "700",
    headingTracking: "0",
    headingCase: "none",
    measure: "60rem",
    bodySize: 40 / 3,
    bodyLeading: 1.15,
    // Measured on the fixtures' prose at the A4 column: 21.0 (the house
    // body sets 14.2 there).
    proseWordsPerLine: 21,
    headings: {
      h1: { size: "2.4em", lineHeight: "1.15" },
      h2: { size: "1.8em", lineHeight: "1.2" },
      h3: { size: "1.1em", lineHeight: "1.25" },
    },
    bullet: "-",
    // Categorical: the source's hues stepped apart for CVD (navy-blue,
    // green, gold, purple, coral, sky; checked with the dataviz validator).
    // Its blue ramp by facility level is the SEQUENTIAL scale.
    chartSeries: [
      "#32509f",
      "#13946c",
      "#c98f1c",
      "#8e5cc4",
      "#d06a3a",
      "#3b9bd4",
    ],
    chartRamp: ["#c5cde8", "#0b1560"],
    chartFont: "Roboto Condensed",
    figureCaption: "above",
    extraCss: `
/* A section opens on a full-width navy rule, drawn in the heading's margin. */
h1 { position: relative; margin-bottom: 0.75em; }
h1::after { content: ""; position: absolute; left: 0; right: 0; bottom: -0.3em; border-bottom: 1px solid var(--fm-ink); pointer-events: none; }
h2 { margin-bottom: 0.3em; }
h3 { margin-top: 1.1em; margin-bottom: 0.45em; }
p { margin-bottom: 0.8em; }
li { margin: 0.55em 0; }
/* A figure is a pale panel, its caption (above it: figureCaption) in ink. */
.fm-figure { background: var(--fm-surface); border-radius: var(--fm-radius); padding: 0.8em 1em 1em; }
.fm-figure__caption { font-size: 1.15em; line-height: 1.3; color: var(--fm-ink); }
/* Tables on the same panel: a rule under the header and after the row
   labels, light rules between rows. */
table { background: var(--fm-surface); border-radius: var(--fm-radius); font-size: 1em; }
thead th { border-bottom: 1px solid var(--fm-ink); padding-bottom: calc(0.5em + 1px); vertical-align: bottom; }
th:first-child, td:first-child { border-right: 1px solid var(--fm-ink); }
tbody tr:last-child td { border-bottom-color: transparent; }
/* Key points: the accent ground, no rule of its own. */
.fm-callout.fm-tone--accent { border-left-color: transparent; }
.fm-callout__title { font-weight: 700; }
/* Contents as a page, not a panel: section entries bold. */
.fm-toc { background: none; border-color: transparent; padding-left: 0; padding-right: 0; }
.fm-toc__item--1 { font-weight: 700; }
.fm-stat__value { font-weight: 700; }
.fm-quote { border-left-color: var(--fm-accent); }
`,
  },
};

// Colour-only skin taken from a custom report_styles row (its reference_css
// targets AI-generated class names, not fm-*, so only the palette transfers).
// sRGB mix of two #rrggbb colours, `t` of the way from a to b; a itself when
// either is not a 6-digit hex (a custom page may be any CSS colour).
export function mixFastrColor(a: string, b: string, t: number): string {
  return mixHex(a, b, t) ?? a;
}

// WCAG relative luminance of a #rrggbb colour; undefined otherwise.
export function hexLuminance(v: string): number | undefined {
  const c = parseHex6(v);
  if (!c) return undefined;
  const ch = (n: number) => {
    const x = n / 255;
    return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * ch(c[0]) + 0.7152 * ch(c[1]) + 0.0722 * ch(c[2]);
}

// The hue a caution tier reads as, and the theme's own gold at it: the warm
// pole's chroma and lightness carried to that hue, so Minimal's warning is
// a whisper of gold and Bauhaus's is a real yellow. A warm pole that is
// already golden (Broadsheet's sepia) would collide, so the gold steps
// lighter to stay a tier of its own.
const CAUTION_HUE = 45;

// Every colour the stylesheet reads, from the five. `scheme` says which way
// the tints run: toward the paper is toward light on a light theme and
// toward dark on a dark one, which is what each derived role wants.
export function deriveFastrThemeColors(
  p: FastrThemePalette,
  scheme: FastrColorScheme,
  // A theme's own chart colours (FastrThemeSpec.chartSeries/chartRamp).
  chart?: Pick<FastrThemeSpec, "chartSeries" | "chartRamp">,
): FastrDerivedColors {
  const mix = mixFastrColor;
  const light = scheme === "light";
  const lum = (c: string) => hexLuminance(c) ?? (light ? 0 : 1);
  const paperLum = hexLuminance(p.paper) ?? (light ? 1 : 0);
  const inkLum = hexLuminance(p.ink) ?? (light ? 0 : 1);
  // Text on a colour: the paper or the ink, whichever stands further from it.
  const on = (c: string) =>
    Math.abs(lum(c) - paperLum) >= Math.abs(lum(c) - inkLum) ? p.paper : p.ink;
  // The caution tier is the theme's GOLD, no longer the mix of the other two.
  // A mix only made an amber while the pair WAS a red and a green; now that
  // they are the theme's poles it lands wherever the arithmetic falls, a grey
  // for one theme and a magenta for the next. Amber is what a middle light
  // reads as, so warn is built at the caution hue out of the warm pole's own
  // chroma and lightness (the theme's gold, not a stock one) and is lifted
  // clear of that pole when the theme's warm is itself golden.
  const warn = cautionGold(p.warm, p.accent);
  const semantic: FastrThemeSemantic = {
    info: p.accent,
    success: p.accent,
    warning: warn,
    danger: p.warm,
  };
  const faded: FastrThemeSemantic = {
    info: mix(semantic.info, p.paper, 0.45),
    success: mix(semantic.success, p.paper, 0.45),
    warning: mix(semantic.warning, p.paper, 0.45),
    danger: mix(semantic.danger, p.paper, 0.45),
  };
  return {
    // A light theme prints on a white page whatever its paper tone; the
    // paper still sets the theme's panels, borders and muted inks.
    page: light ? "#ffffff" : p.paper,
    surface: mix(p.paper, p.ink, 0.04),
    surfaceAlt: mix(p.paper, p.ink, 0.08),
    ink: p.ink,
    inkMuted: mix(p.ink, p.paper, 0.38),
    accent: p.accent,
    border: mix(p.paper, p.ink, 0.18),
    grounds: {
      paper: { color: mix(p.paper, p.ink, 0.08), ink: p.ink },
      ink: { color: p.ink, ink: p.paper },
      accent: { color: p.accent, ink: on(p.accent) },
      warm: { color: p.warm, ink: on(p.warm) },
    },
    semantic,
    semanticOnDark: light ? faded : semantic,
    semanticOnLight: light ? semantic : faded,
    lightInk: paperLum >= inkLum ? p.paper : p.ink,
    darkInk: paperLum >= inkLum ? p.ink : p.paper,
    chart: {
      // A theme's own cycle where it names one (chartSeries). Otherwise two
      // hues, so the cycle is built from their shades and tints: the
      // third series colour used to be the cool pole and is now the gold the
      // caution tier already uses, which keeps six distinct colours without a
      // fifth palette entry.
      series: chart?.chartSeries !== undefined &&
          chart.chartSeries.length > 0
        ? [...chart.chartSeries]
        : [
          p.accent,
          p.warm,
          warn,
          mix(p.accent, p.ink, 0.5),
          mix(p.accent, p.paper, 0.45),
          mix(p.warm, p.paper, 0.45),
          mix(p.warm, p.ink, 0.45),
        ],
      neutral: mix(p.ink, p.paper, 0.38),
      good: p.accent,
      bad: p.warm,
      warn,
      ramp: chart?.chartRamp !== undefined
        ? [chart.chartRamp[0], chart.chartRamp[1]]
        : light
        ? [mix(p.accent, p.paper, 0.55), mix(p.accent, p.ink, 0.45)]
        : [mix(p.accent, p.paper, 0.6), p.accent],
    },
  };
}

const themeTokens: Record<string, FastrThemeTokens> = Object.fromEntries(
  (Object.keys(FASTR_THEME_SPECS) as FastrBuiltInTheme[]).map((name) => {
    const spec = FASTR_THEME_SPECS[name];
    return [name, {
      ...spec,
      ...deriveFastrThemeColors(spec.palette, spec.scheme, spec),
    }];
  }),
);

// Every theme's tokens by id: the built-ins, plus each theme a host has
// registered from the moment it registers. Index it only with an id known to
// be a theme; fastrThemeTokens is the accessor that is total.
export const FASTR_THEME_TOKENS: Readonly<Record<string, FastrThemeTokens>> =
  themeTokens;

// ── The registry ─────────────────────────────────────────────────────────────

// What a host hands registerFastrTheme: the theme as it is written and the
// two strings a picker shows for it.
export type FastrThemeRegistration = {
  label: ReportForgeText;
  // One line on the theme's character, under its tile.
  caption: ReportForgeText;
  // The theme as written: its four colours, its type and its extra rules.
  // The derived half of FastrThemeTokens is always mixed from the four, as it
  // is for a built-in, so a theme may start from another's tokens
  // (`{ ...fastrThemeTokens("default"), palette }`) and still be its own
  // colours throughout.
  tokens: FastrThemeSpec;
};

// Insertion-ordered, which is the order fastrThemeIds lists them in.
const registeredThemes = new Map<string, FastrThemeRegistration>();

function isBuiltInTheme(id: string): boolean {
  return (FASTR_REPORT_THEMES as readonly string[]).includes(id);
}

// Adds a theme to every list and lookup in the package, after the built-ins.
// Call it at module load, before an editor mounts or a stored theme is
// validated: nothing re-reads the registry reactively. Registering an id a
// second time replaces its spec and keeps its place in the order.
//
// Throws on an id that is not letters, digits, `-` and `_` starting with a
// letter (the id is stored on documents and becomes a CSS class in the theme
// picker), and on a built-in's id: the built-ins are fixed, `default` being
// what an unknown id falls back to.
export function registerFastrTheme(
  id: string,
  spec: FastrThemeRegistration,
): void {
  if (!/^[A-Za-z][A-Za-z0-9_-]*$/.test(id)) {
    throw new Error(`registerFastrTheme: "${id}" is not a usable theme id`);
  }
  if (isBuiltInTheme(id)) {
    throw new Error(`registerFastrTheme: "${id}" is a built-in theme`);
  }
  const t = spec.tokens;
  themeTokens[id] = {
    ...t,
    ...deriveFastrThemeColors(t.palette, t.scheme, t),
  };
  registeredThemes.set(id, spec);
}

// Every theme a document may be on: the built-ins, then the registered ones
// in the order they were first registered.
export function fastrThemeIds(): FastrReportTheme[] {
  return [...FASTR_REPORT_THEMES, ...registeredThemes.keys()];
}

// The registration behind a registered theme (its label and caption are what
// a picker shows); undefined for a built-in or an unknown id.
export function fastrRegisteredTheme(
  id: string,
): FastrThemeRegistration | undefined {
  return registeredThemes.get(id);
}

// Total: the default theme's tokens for an id that is not a theme, so a
// document stored on a theme this build does not have still renders.
export function fastrThemeTokens(theme: FastrReportTheme): FastrThemeTokens {
  return isFastrReportTheme(theme) ? themeTokens[theme] : themeTokens.default;
}

export type FastrThemeColorOverride = {
  page: string;
  ink: string;
  accent: string;
};

// Whether `v` names a theme: a built-in or a registered one.
export function isFastrReportTheme(v: unknown): v is FastrReportTheme {
  return typeof v === "string" &&
    (isBuiltInTheme(v) || registeredThemes.has(v));
}

// What a report hands every figure it embeds (see getStandardSeriesColorFunc
// and the special-chart builders): the theme's chart colours plus the two a
// coverage chart needs, derived from the page the figure actually sits on.
export type FastrChartPalette = FastrThemeChart & {
  // The principal (observed) series line: the document's ink, so it reads on
  // a dark page where the dashboard's black would vanish.
  strong: string;
  // The de-emphasised series behind it: the neutral faded toward the page.
  faint: string;
  // The theme's chart face (FastrThemeSpec.chartFont); absent, the host's.
  font?: string;
};

export function fastrChartPalette(
  theme: FastrReportTheme,
  // A creation-time style's colours: its accent leads the series cycle, its
  // ink and page tune the derived pair. Any subset may be given.
  colors?: { accent?: string; page?: string; ink?: string } | null,
  // The document's own look, already resolved over the theme
  // (fastrResolveThemeTokens): its colours replace the theme's throughout.
  // Never its face: figures are drawn on the host's canvas, which only has
  // the faces the host loaded itself (FastrThemeSpec.chartFont).
  resolved?: FastrThemeTokens,
): FastrChartPalette {
  const tokens = resolved ?? fastrThemeTokens(theme);
  const chart = tokens.chart;
  const accent = colors?.accent?.toLowerCase();
  const series = accent
    ? [accent, ...chart.series.filter((c) => c.toLowerCase() !== accent)]
    : chart.series;
  const page = colors?.page ?? tokens.page;
  const ink = colors?.ink ?? tokens.ink;
  const tint = (c: string) => mixHex(c, page, 0.6) ?? c;
  // The good news is the accent, so a custom style's accent carries it: the
  // page's own success colour is re-derived from that accent (derivedFor in
  // report_fastr_css), and a chart that kept the theme's would disagree with
  // the callout beside it. The bad news is the warm pole, which a custom
  // style does not name, so it stays the theme's.
  const good = accent ?? chart.good;
  return {
    ...chart,
    good,
    series,
    strong: ink,
    faint: tint(chart.neutral),
    ...(tokens.chartFont !== undefined ? { font: tokens.chartFont } : {}),
  };
}

function cautionGold(warm: string, accent: string): string {
  const hsl = hexToHsl(warm);
  if (!hsl) return warm;
  const [h, s, l] = hsl;
  const golden = (v: number) => {
    const dh = Math.abs(v - CAUTION_HUE);
    return Math.min(dh, 360 - dh) < 20;
  };
  // Clear of the warm pole first: Broadsheet's sepia is nearly this hue.
  let lightness = Math.min(0.56, l + (golden(h) ? 0.1 : 0.02));
  // Then clear of the accent, for a theme whose own colour is a gold
  // (none today; the retired Classic was one). The hue cannot give way here, the caution hue being the whole
  // point, so the gold steps DOWN into a bronze: type still reads on it,
  // which it would not on a paler gold.
  const a = hexToHsl(accent);
  if (a && golden(a[0]) && Math.abs(lightness - a[2]) < 0.12) {
    lightness = Math.max(0.24, a[2] - 0.14);
  }
  return hslToHex(CAUTION_HUE, s * 0.95, lightness);
}

// HSL of a #rrggbb colour as [hue 0-360, saturation 0-1, lightness 0-1];
// undefined when it is not a 6-digit hex.
function hexToHsl(v: string): [number, number, number] | undefined {
  const c = parseHex6(v);
  if (!c) return undefined;
  const [r, g, b] = c.map((n) => n / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = d / (1 - Math.abs(2 * l - 1));
  let h = max === r
    ? 60 * (((g - b) / d) % 6)
    : max === g
    ? 60 * ((b - r) / d + 2)
    : 60 * ((r - g) / d + 4);
  if (h < 0) h += 360;
  return [h, s, l];
}

function hslToHex(h: number, s: number, l: number): string {
  const a = s * Math.min(l, 1 - l);
  const k = (n: number) => (n + h / 30) % 12;
  const ch = (n: number) =>
    l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return "#" + [ch(0), ch(8), ch(4)]
    .map((x) => Math.round(x * 255).toString(16).padStart(2, "0")).join("");
}

// sRGB mix of two #rrggbb colours, `t` of the way from a to b; undefined when
// either is not a 6-digit hex (a custom page may be any CSS colour).
function mixHex(a: string, b: string, t: number): string | undefined {
  const pa = parseHex6(a);
  const pb = parseHex6(b);
  if (!pa || !pb) return undefined;
  const ch = (i: number) => Math.round(pa[i] + (pb[i] - pa[i]) * t);
  return "#" +
    [ch(0), ch(1), ch(2)].map((v) => v.toString(16).padStart(2, "0")).join("");
}

function parseHex6(v: string): [number, number, number] | undefined {
  const m = /^#([0-9a-f]{6})$/i.exec(v.trim());
  if (!m) return undefined;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
