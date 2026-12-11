// ⚠️  SYNCED FROM report-forge (github.com/NicholasWillmott/report-forge)
// ⚠️  DO NOT EDIT HERE - changes are overwritten on the next sync.
//     Edit the report-forge repo, then run its ./sync.

// =============================================================================
// FASTR Markdown stylesheets — ONE structure sheet plus a per-theme token block.
// Pure strings (no DOM), so the same builder serves the editor preview, the
// version-history preview, the .html/print export and the creation picker's
// tiles; the tiles pass a scope selector and therefore show the REAL theme
// rather than a hand-authored impression.
//
// Loaded AFTER REPORT_BASE_CSS (page box, embed placeholders, print rules), so
// these rules win. The class taxonomy is defined once in
// fastr_markdown_blocks.ts — renaming a class means changing both, plus the AI
// brief that teaches the block vocabulary.
// =============================================================================

import { t3 } from "./i18n.ts";
import {
  buildFastrIconCss,
  buildFastrTemplateCss,
} from "./report_fastr_template_css.ts";
import {
  cssColorLuminance,
  FASTR_COVER_LOGO_EM,
  FASTR_FIGURE_PAGE_CEILING,
  FASTR_FIGURE_RESERVE_VAR,
  FASTR_LOGO_ROW_EM,
  FASTR_LOGO_SIZES,
  FASTR_TEMPLATE_SLACK_PX,
  fastrFigureShare,
  safeCssColor,
} from "./fastr_markdown_blocks.ts";
import {
  deriveFastrThemeColors,
  FASTR_GROUNDS,
  FASTR_HEADING_SPACE,
  FASTR_HEADING_TAGS,
  FASTR_TEXT_ROLES,
  fastrBodyType,
  type FastrDerivedColors,
  type FastrGround,
  fastrHeadingFit,
  fastrHeadingStyle,
  type FastrReportTheme,
  fastrTextFit,
  type FastrThemeColorOverride,
  fastrThemeIds,
  type FastrThemeTokens,
  fastrThemeTokens,
} from "./report_fastr_themes.ts";
import {
  type FastrLook,
  fastrResolveThemeTokens,
} from "./report_fastr_looks.ts";

// Scope "" = the whole report document; anything else (a picker tile) roots the
// same rules at that selector.
function selectors(scope: string): { root: string; d: string; vars: string } {
  return scope === ""
    ? { root: "html, body", d: "", vars: ":root" }
    : { root: scope, d: `${scope} `, vars: scope };
}

// Callout kinds and stat deltas mean something, so they are not part of the
// palette — but a fixed light-page set is unreadable on a dark theme, and on a
// dark BAND inside a light theme. One block, emitted at the root from the
// theme's scheme and re-emitted by every rule that establishes a dark ground.
// The four status roles point at the set for a ground of the given
// darkness: the theme emits both sets (--fm-<role>-light, --fm-<role>-dark,
// see buildFastrThemeVarsCss), the page reads its own, and every rule that
// changes a ground's darkness re-points them (ON_DARK_GROUND, ON_LIGHT_GROUND).
const SEMANTIC_ROLES = ["info", "success", "warning", "danger"] as const;
function semanticVarsCss(ground: "light" | "dark"): string {
  return SEMANTIC_ROLES.map((r) => `  --fm-${r}: var(--fm-${r}-${ground});`)
    .join("\n");
}

// Grounds that ARE one of the theme's three hues. A hue-named mark on one of
// them would be pale red on red, so on these a role mark returns to the
// ground's ink. Colour the text, not the panel: if the whole panel is already
// saying "danger", the phrase inside it has nothing left to add.
//
// `accent` and `muted` are deliberately NOT neutralised: their tokens
// (--fm-accent-text, --fm-ink-muted) are re-scoped correctly by every one of
// these grounds already, so they stay useful there.
const MARK_HUE_ROLES = ["danger", "warning", "success", "info"] as const;
const MARK_FLAT_GROUNDS = ["fm-tone--accent", "fm-tone--warm"];

function markOnFlatGroundCss(d: string): string {
  const rules = MARK_FLAT_GROUNDS.flatMap((ground) =>
    MARK_HUE_ROLES.map((role) => `${d}.${ground} .fm-mark--${role}`)
  );
  // Emitted AFTER the base rules, so equal specificity resolves our way.
  return `${rules.join(",\n")} { color: var(--fm-ink); }`;
}

const ON_DARK_GROUND = semanticVarsCss("dark");
const ON_LIGHT_GROUND = semanticVarsCss("light");

// One tone: a palette colour as a panel (--fm-<tone>-ground) with the paper
// or the ink as its type, whichever stands further from it
// (--fm-<tone>-ground-ink): white on a light theme's brick, the dark paper on
// a dark theme's light coral. The rule paints the ground AND re-scopes the
// ink tokens, so descendants follow; muted ink, rules and surfaces are that
// ink at an opacity, which reads on any ground. Inside a coloured ground the
// accent is the ground's ink too (an accent on the accent has nothing left to
// add); the paper ground is the page again, so its accent returns. Doubled
// class for specificity: it must outrank a theme's own element rules.
function toneRuleCss(
  d: string,
  tone: FastrGround,
  onPaper: { accent: string; accentText: string } | undefined,
  dark: boolean,
): string {
  const ink = `var(--fm-${tone}-ground-ink)`;
  const accent = onPaper?.accent ?? ink;
  const accentText = onPaper?.accentText ?? ink;
  return `${d}.fm-tone.fm-tone--${tone} {
  background: var(--fm-${tone}-ground);
  --fm-ink: ${ink};
  --fm-accent: ${accent};
  --fm-accent-text: ${accentText};
  --fm-callout-color: ${accent};
  --fm-ink-muted: color-mix(in srgb, ${ink} 72%, transparent);
  --fm-border: color-mix(in srgb, ${ink} 26%, transparent);
  --fm-surface: color-mix(in srgb, ${ink} 10%, transparent);
  --fm-surface-alt: color-mix(in srgb, ${ink} 16%, transparent);
${dark ? ON_DARK_GROUND : ON_LIGHT_GROUND}
  color: ${ink};
}`;
}

// The five tone rules, emitted PER THEME rather than with the structure:
// which status set reads inside a ground depends on how dark the theme
// paints it (the ink ground is dark on a light theme and light on a dark
// one), and only the theme knows. Emitted after the structure so a tone
// outranks the block grounds it overrides.
export function buildFastrToneCss(
  tokens: FastrThemeTokens,
  scope = "",
  colors?: FastrThemeColorOverride,
): string {
  const { d } = selectors(scope);
  const c = fastrDerivedColorsFor(tokens, colors);
  const accentText = fastrAccentTextFor(c.accent, c.surfaceAlt, c.ink);
  return FASTR_GROUNDS.map((tone) =>
    toneRuleCss(
      d,
      tone,
      tone === "paper"
        ? { accent: "var(--fm-accent-ground)", accentText }
        : undefined,
      c.grounds[tone].ink === c.lightInk,
    )
  ).join("\n");
}

// An accent is a GROUND colour first; using it as TEXT only works when it
// separates from the surface it sits on. Brutalist's #ffff00 on a near-white
// stat tile is invisible — so the stat value and the default callout rule are
// painted with --fm-accent-text, which falls back to the ink when the accent
// cannot carry text. Computed rather than hand-judged per theme, so it also
// protects future themes and a custom style's colour override.
const MIN_TEXT_SEPARATION = 0.25;

export function fastrAccentTextFor(
  accent: string,
  surface: string,
  ink: string,
): string {
  const a = cssColorLuminance(accent);
  const s = cssColorLuminance(surface);
  if (a === undefined || s === undefined) return accent;
  return Math.abs(a - s) < MIN_TEXT_SEPARATION ? ink : accent;
}

// The derived set a custom style's colours give: the three overrides take
// the place of the theme's paper, ink and accent and everything is mixed
// again from the five (so a dark custom page gets a light muted ink and dark
// surfaces, not the light theme's). A colour that is not a 6-digit hex
// cannot be mixed: then only the three vars change and the theme's derived
// colours stand, as before.
const HEX6 = /^#[0-9a-f]{6}$/i;
export function fastrDerivedColorsFor(
  tokens: FastrThemeTokens,
  colors?: FastrThemeColorOverride,
): FastrDerivedColors & { scheme: "light" | "dark" } {
  if (!colors) return tokens;
  if ([colors.page, colors.ink, colors.accent].every((c) => HEX6.test(c))) {
    const lum = cssColorLuminance(colors.page);
    const scheme = lum !== undefined && lum < 0.5 ? "dark" : "light";
    return {
      ...deriveFastrThemeColors(
        {
          ...tokens.palette,
          paper: colors.page,
          ink: colors.ink,
          accent: colors.accent,
        },
        scheme,
        tokens,
      ),
      scheme,
    };
  }
  // These land in a <style> verbatim, so anything that is not a plain colour
  // (a `</style>` breakout, a second declaration) falls back to the theme's.
  return {
    ...tokens,
    page: safeCssColor(colors.page) ?? tokens.page,
    ink: safeCssColor(colors.ink) ?? tokens.ink,
    accent: safeCssColor(colors.accent) ?? tokens.accent,
  };
}

// A one-glyph CSS string: a code point escape, so nothing in a token can
// close the string or the rule.
function cssGlyph(glyph: string): string {
  const cp = glyph.codePointAt(0) ?? 0x2022;
  return `"\\${cp.toString(16)} "`;
}

export function buildFastrThemeVarsCss(
  tokens: FastrThemeTokens,
  scope = "",
  colors?: FastrThemeColorOverride,
): string {
  const { vars } = selectors(scope);
  const c = fastrDerivedColorsFor(tokens, colors);
  const { page, ink, accent } = c;
  const accentText = fastrAccentTextFor(accent, c.surfaceAlt, ink);
  const roles = SEMANTIC_ROLES.map((r) =>
    `  --fm-${r}-light: ${c.semanticOnLight[r]};
  --fm-${r}-dark: ${c.semanticOnDark[r]};`
  ).join("\n");
  // The four tones' panels and their type. Unlike --fm-ink and --fm-accent,
  // which are the CURRENT ink and accent inside whatever ground, these never
  // re-scope, so a rule can name the accent ground from inside an ink band.
  const grounds = FASTR_GROUNDS.map((g) =>
    `  --fm-${g}-ground: ${c.grounds[g].color};
  --fm-${g}-ground-ink: ${c.grounds[g].ink};`
  ).join("\n");
  // The heading cut, one token trio per level, read by BOTH the structure
  // sheet and the editor's cm-fm-h* lines so the two can never disagree about
  // how tall a heading is (fastrHeadingStyle's note).
  const headings = FASTR_HEADING_TAGS.map((tag) => {
    const h = fastrHeadingStyle(tokens, tag);
    return `  --fm-${tag}-size: ${h.size};
  --fm-${tag}-weight: ${
      h.weight === "heading" ? "var(--fm-heading-weight)" : h.weight
    };
  --fm-${tag}-line-height: ${h.lineHeight};
  --fm-${tag}-fit: ${fastrHeadingFit(tokens, tag)};`;
  }).join("\n");
  return `${vars} {
  --fm-page: ${page};
  --fm-paper: ${page};
  --fm-warm: ${tokens.palette.warm};
  --fm-light-ink: ${c.lightInk};
  --fm-dark-ink: ${c.darkInk};
  --fm-surface: ${c.surface};
  --fm-surface-alt: ${c.surfaceAlt};
  --fm-ink: ${ink};
  --fm-ink-muted: ${c.inkMuted};
  --fm-accent: ${accent};
  --fm-border: ${c.border};
  --fm-radius: ${tokens.radius};
  --fm-border-width: ${tokens.borderWidth};
  /* What a border at the theme's width takes beyond the default theme's
     1px: every structure rule drawn at --fm-border-width gives it back out
     of the padding beside it, so a heavier theme's boxes stand as tall and
     hold as wide a column as the default theme's (FASTR_THEME_SPECS). */
  --fm-border-give: calc(${tokens.borderWidth} - 1px);
  --fm-body-tracking: ${tokens.bodyTracking ?? "0em"};
  --fm-body-size: ${fastrBodyType(tokens).sizePx}px;
  --fm-body-leading: ${fastrBodyType(tokens).leading};
  --fm-bullet: ${cssGlyph(tokens.bullet ?? "\u2022")};
${
    FASTR_TEXT_ROLES.map((r) => `  --fm-fit-${r}: ${fastrTextFit(tokens, r)};`)
      .join("\n")
  }
  --fm-font-body: ${tokens.fontBody};
  --fm-font-heading: ${tokens.fontHeading};
  --fm-heading-weight: ${tokens.headingWeight};
  --fm-heading-tracking: ${tokens.headingTracking};
  --fm-heading-case: ${tokens.headingCase};
  --fm-measure: ${tokens.measure};
  --fm-callout-color: ${accent};
${headings}
${grounds}
  --fm-accent-text: ${accentText};
  --fm-mark-accent-weight: ${accentText === ink ? "700" : "inherit"};
${roles}
${semanticVarsCss(c.scheme)}
}`;
}

// The tallest a figure's image may stand (FASTR_FIGURE_PAGE_CEILING's note):
// the page area less the measured reserve, or, where nothing measured one,
// less the share the ceiling leaves.
const FIGURE_CAP =
  `calc(var(--fm-page-area, 100vh) - var(${FASTR_FIGURE_RESERVE_VAR}, calc(var(--fm-page-area, 100vh) * ${
    Number((1 - FASTR_FIGURE_PAGE_CEILING).toFixed(4))
  })))`;

// One rule per logo size other than the default: `prop` at that size's ems.
function logoSizeRules(
  base: string,
  ems: Record<(typeof FASTR_LOGO_SIZES)[number], number>,
  prop: string,
): string {
  return FASTR_LOGO_SIZES.filter((z) => z !== "m").map((z) =>
    `${base}--${z} { ${prop}: ${ems[z]}em; }`
  ).join("\n");
}

export function buildFastrStructureCss(scope = ""): string {
  const { root, d } = selectors(scope);
  return `
${root} {
  background: var(--fm-page);
  color: var(--fm-ink);
  font-family: var(--fm-font-body);
  letter-spacing: var(--fm-body-tracking, 0em);
  /* Full-bleed geometry, defined ONCE: a band cancels the centred column with
     a viewport-width negative margin, then insets its own content back to the
     measure. Print and the scoped picker tiles have no viewport to bleed into,
     so they neutralise the pair here rather than resetting each selector. */
  --fm-bleed-margin: calc(50% - 50vw);
  --fm-bleed-pad: max(1.5rem, calc((100vw - var(--fm-measure)) / 2 + 1.5rem));
}
/* The PAGE ground lives on <html>, not <body>: a full-bleed band is a body
   child that escapes the column with a viewport-width negative margin, and
   document-level settings (:::report) are applied to <html> so they cover the
   whole page rather than just the text column. overflow-x on the root absorbs
   the scrollbar width that 100vw would otherwise overflow by. */
${d}body { max-width: var(--fm-measure); background: transparent; }
/* The theme's body type (fastrBodyType). On <body>, never <html>: a rem
   is the root's, and the column and cover lengths are written in rem. A
   scoped sheet sets nothing here: the editor's lines read the same two
   vars on .cm-content (livePreviewTheme), and a picker tile sets its own. */
${
    scope === ""
      ? `body { font-size: var(--fm-body-size); line-height: var(--fm-body-leading); }`
      : ""
  }
${d}h1, ${d}h2, ${d}h3, ${d}h4, ${d}h5, ${d}h6 {
  font-family: var(--fm-font-heading);
  letter-spacing: var(--fm-heading-tracking);
  text-transform: var(--fm-heading-case);
  color: var(--fm-ink);
  margin: calc(${FASTR_HEADING_SPACE.top}em * var(--fm-h-fit, 1)) 0 calc(${FASTR_HEADING_SPACE.bottom}em * var(--fm-h-fit, 1));
}
/* An h1 is a SECTION (the cover carries the title): its own larger em
   gives it a little more room above than an h2 (FASTR_HEADING_SPACE). The
   document's first block has none (below, and the paged sheet's title
   rule); a cover's title sits where its layout puts it. --fm-h-fit is the
   level's width fit (FastrThemeSpec.headingFit): the size var is already
   divided by it, so every em a heading rule writes for its box (a margin, a
   rule's padding, a template's own size) multiplies by it to keep the
   default theme's box. */
${
    FASTR_HEADING_TAGS.map((tag) =>
      `${d}${tag} { --fm-h-fit: var(--fm-${tag}-fit, 1); font-size: var(--fm-${tag}-size); font-weight: var(--fm-${tag}-weight); line-height: var(--fm-${tag}-line-height); }`
    ).join("\n")
  }
${d}h1 { margin-top: calc(${FASTR_HEADING_SPACE.sectionTop}em * var(--fm-h-fit, 1)); }
/* The default theme's h2 rule, as every theme's box: a theme recolours it,
   restyles it, or draws a heavier one by giving the extra width back out of
   the padding (the geometry rule at FASTR_THEME_SPECS). */
${d}h2 {
  padding-bottom: calc(0.25em * var(--fm-h-fit, 1));
  border-bottom: 1px solid transparent;
}
${d}body > :first-child { margin-top: 0; }
${d}p { margin: 0 0 1em; }
/* A paragraph's or heading's own alignment ({align=…},
   fastr_paragraph_align.ts); a class beats a theme's own heading rule. */
${d}.fm-align-left { text-align: left; }
${d}.fm-align-center { text-align: center; }
${d}.fm-align-right { text-align: right; }
${d}.fm-align-justify { text-align: justify; }
/* A blank source line beyond the paragraph separator (report_fastr_markdown's
   fm_spaces): one line of the body's height, empty, exactly the height the
   editor gives that line, so Enter moves the page the same way on both. */
${d}.fm-space { height: 1lh; margin: 0; }
${d}a { color: var(--fm-accent); }
${d}strong { font-weight: 700; }
${d}ul, ${d}ol { margin: 0 0 1em; --fm-mt: 0px; --fm-mb: 1em; padding-left: 1.4em; list-style: none; }
${d}li { margin: 0.25em 0; position: relative; }
/* The markers as glyphs at the left of the list's own indent, as the editor
   draws them on its lines (cm-fm-bullet), so an item's text starts where the
   editor's does. The contents block is an ol of its own. */
${d}ul > li::before { content: var(--fm-bullet, "\\2022"); position: absolute; left: -1.4em; width: 1.4em; }
${d}ol:not(.fm-toc__list) { counter-reset: fm-ol; }
${d}ol:not(.fm-toc__list) > li { counter-increment: fm-ol; }
${d}ol:not(.fm-toc__list) > li::before { content: counter(fm-ol) "."; position: absolute; left: -1.4em; width: 1.4em; }
${d}hr { border: 0; border-top: 1px solid var(--fm-border); margin: 2em 0; }
${d}code {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 0.9em;
  background: var(--fm-surface-alt);
  padding: 0.1em 0.3em;
  border-radius: min(var(--fm-radius), 3px);
}
/* The browser's own 1em margins, declared: the editor measures print's
   margins under the app's base sheet, which zeroes a pre's. */
${d}pre {
  margin: 1em 0;
  background: var(--fm-surface-alt);
  border-radius: var(--fm-radius);
  padding: 0.9em 1.1em;
  overflow-x: auto;
}
${d}pre code { background: none; padding: 0; }
${d}table { width: 100%; margin: 0 0 1.4em; --fm-mt: 0px; --fm-mb: 1.4em; font-size: 0.94em; }
${d}th, ${d}td {
  border-bottom: 1px solid var(--fm-border);
  padding: 0.5em 0.7em;
  text-align: left;
  vertical-align: top;
}
/* tr.fm-page-gutter-repeat is the editor's copy of a table's header rows on
   a page the table continues on, which print's runner clones into a real
   thead (live_preview_extension): it takes the header treatment too, or the
   continuation stands a pixel short of print's. */
/* tables=grid: a line between every two columns and at the table's sides,
   in the rows' own hairline. A side border takes width, not height, so no row
   and no page moves. The editor draws a table from its own source and reads
   the root's class; print stamps the table itself. */
${d}table.fm-table--grid th, ${d}table.fm-table--grid td,
${d}.fm-tables-grid table th, ${d}.fm-tables-grid table td {
  border-left: 1px solid var(--fm-border);
  border-right: 1px solid var(--fm-border);
}
/* The scorecard template's cells are separate tiles (border-spacing), not a
   ruled grid: the side lines would box each one. */
${d}.fm-tpl--scorecard table th, ${d}.fm-tpl--scorecard table td {
  border-left: 0;
  border-right: 0;
}
${d}thead th, ${d}tr.fm-page-gutter-repeat > th {
  border-bottom: 2px solid var(--fm-ink);
  font-weight: 700;
  font-size: calc(1em / var(--fm-fit-th, 1));
  line-height: calc(var(--fm-body-leading, 1.55) * var(--fm-fit-th, 1));
  padding: calc(0.5em * var(--fm-fit-th, 1)) calc(0.7em * var(--fm-fit-th, 1));
}
${d}blockquote {
  margin: 1.4em 0;
  --fm-mt: 1.4em;
  --fm-mb: 1.4em;
  padding: 0.2em 0 0.2em 1.1em;
  border-left: 3px solid var(--fm-border);
  color: var(--fm-ink-muted);
}
/* The quote's own padding sets it off; its paragraphs bring no margin of
   their own to the box (the editor draws the quote as lines and has none). */
${d}blockquote > :first-child { margin-top: 0; }
${d}blockquote > :last-child { margin-bottom: 0; }
/* A word longer than the column (a URL) breaks rather than run past the
   page; the editor's lines wrap the same way. */
${d}p, ${d}li, ${d}td, ${d}th, ${d}h1, ${d}h2, ${d}h3, ${d}h4, ${d}h5, ${d}h6 { overflow-wrap: break-word; }

/* ── Figures (an embed on its own line becomes a captioned figure) ────────── */
${d}.fm-figure { margin: 1.6em 0; --fm-mt: 1.6em; --fm-mb: 1.6em; }
/* A figure is the width its author gave it, the same wherever it falls
   (fastr_markdown_blocks.ts, "Figure widths"): the text column by default,
   a share of it at width=small|medium (--fm-fig-share). Its height is its
   own aspect at that width. The ONLY height limit is the page ceiling
   (FIGURE_CAP: --fm-page-area, which the paged sheet and the editor's page
   boxes set, less the measured figure reserve, so a section heading and the
   figure always share a page; a browser window falls back to its own
   height), which only a figure shaped taller than the page ever meets; it
   then narrows, centred, to the tallest that fits. An image is never
   stretched past its own pixels (width: auto). */
${d}.fm-figure--small { --fm-fig-share: ${fastrFigureShare("small")}; }
${d}.fm-figure--medium { --fm-fig-share: ${fastrFigureShare("medium")}; }
${d}.fm-figure img {
  display: block;
  width: auto;
  max-width: calc(100% * var(--fm-fig-share, 1));
  max-height: ${FIGURE_CAP};
  margin-inline: auto;
}
/* The editor's stand-in while a figure renders (report_html.ts): the same
   width and ceiling, so the page flow does not move when the raster
   replaces it. */
${d}.fm-figure .report-embed-pending {
  width: calc(100% * var(--fm-fig-share, 1));
  max-height: ${FIGURE_CAP};
  margin-inline: auto;
}
/* The editor's LIVE chart mount (live_preview_extension applyFigureSize):
   the raster's aspect (--fm-fig-w/h) at the figure's share of the column,
   under the same ceiling, narrowed and centred exactly as the img above,
   sized before the chart draws; the canvas inside is cut to the box (it lays
   out to the same aspect, give or take a pixel of rounding). */
${d}.fm-figure [data-embed-kind="figure"][data-fm-sized] {
  --fm-fig-cap: ${FIGURE_CAP};
  aspect-ratio: var(--fm-fig-w) / var(--fm-fig-h);
  width: min(calc(100% * var(--fm-fig-share, 1)), calc(var(--fm-fig-cap) * var(--fm-fig-w) / var(--fm-fig-h)));
  margin-inline: auto;
  overflow: hidden;
}
/* A mount still waiting for its size draws its chart at the chart's own
   height meanwhile: under the ceiling like a printed figure, so a figure can
   never stand a page tall while it waits (the editor sizes the mount from
   the drawn canvas itself a frame later). */
${d}.fm-figure [data-embed-kind="figure"][data-fm-pending] {
  max-height: ${FIGURE_CAP};
  overflow: hidden;
}
/* A restyled text role (a caption, a callout's title, a stat's value…) is
   set at its size divided by the theme's width fit for it (--fm-fit-<role>,
   FastrThemeSpec.textFit) on leading multiplied by it, and every em its box
   writes multiplies by it: the role wraps where the default theme's does and
   stands as tall, whatever face, case or tracking the theme gives it. */
${d}.fm-figure__caption {
  margin-top: calc(0.5em * var(--fm-fit-caption, 1));
  font-size: calc(0.85em / var(--fm-fit-caption, 1));
  color: var(--fm-ink-muted);
  line-height: calc(1.4 * var(--fm-fit-caption, 1));
}
/* The figure conventions (fastr_figure_captions.ts). A caption above its
   figure takes the figure's first grid row, as a theme's figureCaption does;
   its number is set in the accent. The source line closes the figure, so it
   keeps with the chart on any page. A native table's caption is the table's
   own <caption>, set as a figure's (the table's type is 0.94em of the body,
   so the caption divides it back out). */
${d}.fm-figure--capabove { display: grid; }
${d}.fm-figure--capabove > .fm-figure__caption { grid-row: 1; margin: 0 0 calc(0.5em * var(--fm-fit-caption, 1)); }
${d}.fm-caption-label { font-weight: 700; color: var(--fm-accent-text); }
/* captionstyle=bold: the whole caption bold in the accent, its number
   underlined, as a ministry bulletin sets it. */
${d}.fm-caption--bold { font-weight: 700; color: var(--fm-accent-text); }
${d}.fm-caption--bold > .fm-caption-label {
  text-decoration: underline;
  text-underline-offset: 0.15em;
}
${d}.fm-figure__source {
  margin: calc(0.4em * var(--fm-fit-caption, 1)) 0 0;
  font-size: calc(0.75em / var(--fm-fit-caption, 1));
  color: var(--fm-ink-muted);
  line-height: calc(1.4 * var(--fm-fit-caption, 1));
}
${d}caption.fm-table__caption {
  caption-side: top;
  text-align: left;
  margin: 0 0 calc(0.5em * var(--fm-fit-caption, 1));
  font-size: calc(0.85em / 0.94 / var(--fm-fit-caption, 1));
}

/* ── Callouts ─────────────────────────────────────────────────────────────── */
${d}.fm-callout {
  margin: 1.5em 0;
  --fm-mt: 1.5em;
  --fm-mb: 1.5em;
  padding: 1em 1.2em;
  background: var(--fm-surface);
  border-left: 4px solid var(--fm-callout-color);
  border-radius: var(--fm-radius);
}
${d}.fm-callout > :last-child { margin-bottom: 0; }
${d}.fm-callout__title {
  font-family: var(--fm-font-heading);
  font-weight: 700;
  font-size: calc(1em / var(--fm-fit-callout-title, 1));
  line-height: calc(var(--fm-body-leading, 1.55) * var(--fm-fit-callout-title, 1));
  color: var(--fm-callout-color);
  margin-bottom: calc(0.35em * var(--fm-fit-callout-title, 1));
}
${d}.fm-callout--note { --fm-callout-color: var(--fm-accent-text); }
${d}.fm-callout--info { --fm-callout-color: var(--fm-info); }
${d}.fm-callout--success { --fm-callout-color: var(--fm-success); }
${d}.fm-callout--warning { --fm-callout-color: var(--fm-warning); }
${d}.fm-callout--danger { --fm-callout-color: var(--fm-danger); }

/* ── Inline role marks — [fell 12 points]{.danger} ────────────────────────── */
/* The token is read HERE, on the span, never through a --fm-mark-* alias: a
   --fm-mark-danger: var(--fm-danger) declared on :root would substitute at
   computed-value time and inherit the SUBSTITUTED colour, so re-scoping
   --fm-danger inside a dark band would not move the mark. Reading it on the
   span means every ground rule that re-scopes the semantic tokens already
   works for marks, with no rule of its own. Doubled class for the same reason
   the tones double theirs — a theme's extraCss must not outrank a role. */
/* An accent mark must never be a no-op. In a theme whose accent cannot carry
   text on the page (Brutalist's yellow) or IS the ink (Minimal),
   --fm-accent-text degrades to ink by design — so those themes, and only
   those, mark the phrase with weight instead. */
${d}.fm-mark.fm-mark--accent {
  color: var(--fm-accent-text);
  font-weight: var(--fm-mark-accent-weight, inherit);
}
${d}.fm-mark.fm-mark--hl { padding: 0.05em 0.2em; border-radius: min(var(--fm-radius), 3px); }
${d}.fm-mark.fm-mark--muted { color: var(--fm-ink-muted); }
${d}.fm-mark.fm-mark--danger { color: var(--fm-danger); }
${d}.fm-mark.fm-mark--warning { color: var(--fm-warning); }
${d}.fm-mark.fm-mark--success { color: var(--fm-success); }
${d}.fm-mark.fm-mark--info { color: var(--fm-info); }
${markOnFlatGroundCss(d)}

/* ── Tiles & cards ────────────────────────────────────────────────────────── */
${d}.fm-tiles {
  display: grid;
  gap: 1em;
  margin: 1.6em 0;
  --fm-mt: 1.6em;
  --fm-mb: 1.6em;
  grid-template-columns: repeat(3, minmax(0, 1fr));
}
${d}.fm-tiles--1 { grid-template-columns: minmax(0, 1fr); }
${d}.fm-tiles--2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
${d}.fm-tiles--3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
${d}.fm-tiles--4 { grid-template-columns: repeat(4, minmax(0, 1fr)); }
/* A grid has no padding, so a tone on the ROW would show only through the gaps.
   Give it room and the ground reads as a panel holding the tiles. */
${d}.fm-tiles.fm-tone, ${d}.fm-tiles.fm-has-bg,
${d}.fm-columns.fm-tone, ${d}.fm-columns.fm-has-bg {
  padding: 1.2em;
  border-radius: var(--fm-radius);
}
${d}.fm-card {
  /* A card on its own in the flow keeps its distance like a callout; in a
     tiles grid the gap is the grid's. The editor shows a card as a widget
     with a blank line and 0.2em of box gap on each side, which is this. */
  margin: 1.2em 0;
  --fm-mt: 1.2em;
  --fm-mb: 1.2em;
  background: var(--fm-surface);
  border: var(--fm-border-width) solid var(--fm-border);
  border-radius: var(--fm-radius);
  padding: calc(1em - var(--fm-border-give, 0px)) calc(1.1em - var(--fm-border-give, 0px));
}
${d}.fm-tiles > .fm-card { margin: 0; }
${d}.fm-card > :last-child { margin-bottom: 0; }
${d}.fm-card__title {
  font-family: var(--fm-font-heading);
  font-weight: 700;
  font-size: calc(0.95em / var(--fm-fit-card-title, 1));
  line-height: calc(var(--fm-body-leading, 1.55) * var(--fm-fit-card-title, 1));
  margin-bottom: calc(0.4em * var(--fm-fit-card-title, 1));
}

/* ── Stats ────────────────────────────────────────────────────────────────── */
${d}.fm-stat {
  background: var(--fm-surface-alt);
  border: 1px solid transparent;
  border-radius: var(--fm-radius);
  padding: 1em 1.1em;
  margin: 1.2em 0;
  --fm-mt: 1.2em;
  --fm-mb: 1.2em;
}
${d}.fm-tiles .fm-stat, ${d}.fm-columns .fm-stat { margin: 0; }
${d}.fm-stat > :last-child { margin-bottom: 0; }
${d}.fm-stat__value {
  font-family: var(--fm-font-heading);
  font-size: calc(2.1em / var(--fm-fit-stat-value, 1));
  font-weight: var(--fm-heading-weight);
  letter-spacing: var(--fm-heading-tracking);
  line-height: calc(1.05 * var(--fm-fit-stat-value, 1));
  color: var(--fm-accent-text);
}
${d}.fm-stat__label {
  font-size: calc(0.85em / var(--fm-fit-stat-label, 1));
  line-height: calc(var(--fm-body-leading, 1.55) * var(--fm-fit-stat-label, 1));
  color: var(--fm-ink-muted);
  margin-top: calc(0.25em * var(--fm-fit-stat-label, 1));
}
/* Top-aligned: on the baseline, the line box around the pill took the body
   face's ascent and descent, and a stat stood a fraction of a pixel taller
   on one theme than another. */
${d}.fm-stat__delta {
  display: inline-block;
  vertical-align: top;
  margin-top: 0.5em;
  font-size: 0.8em;
  font-weight: 700;
  padding: 0.1em 0.45em;
  border-radius: calc(var(--fm-radius) * 999);
}
${d}.fm-stat__delta--up {
  color: var(--fm-success);
  background: color-mix(in srgb, var(--fm-success) 16%, transparent);
}
${d}.fm-stat__delta--down {
  color: var(--fm-danger);
  background: color-mix(in srgb, var(--fm-danger) 16%, transparent);
}
${d}.fm-stat__delta--flat {
  color: var(--fm-ink-muted);
  background: color-mix(in srgb, var(--fm-ink) 8%, transparent);
}

/* ── Columns ──────────────────────────────────────────────────────────────── */
${d}.fm-columns {
  display: grid;
  gap: 1.5em;
  margin: 1.6em 0;
  --fm-mt: 1.6em;
  --fm-mb: 1.6em;
  align-items: start;
  grid-template-columns: repeat(2, minmax(0, 1fr));
}
${d}.fm-columns--1 { grid-template-columns: minmax(0, 1fr); }
${d}.fm-columns--2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
${d}.fm-columns--3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
${d}.fm-columns--4 { grid-template-columns: repeat(4, minmax(0, 1fr)); }
${d}.fm-col > :last-child { margin-bottom: 0; }
/* A column's first block (its heading, mostly) never carries its own top
   margin: the row has one, and a heading's would drop the column's text
   below its neighbour's the moment one column is coloured and the other not. */
${d}.fm-col > :first-child, ${d}.fm-col > .cm-fm-col-ghost + * { margin-top: 0; }
/* A row with ANY coloured column is a set of panels: every column takes the
   panel inset, coloured or not, so the text of the two sides stays aligned
   and colouring one column never reflows the others'
   (fm-columns--panels, set by the renderer). */
${d}.fm-columns--panels > .fm-col {
  padding: 1em 1.2em;
  border-radius: var(--fm-radius);
  align-self: stretch;
}
/* A toned or painted column is a panel: text flush with a coloured edge reads
   as a mistake, so it takes the same inset a toned grid does, and its first
   block sits at the top of the panel rather than under its own margin.
   Panels in one row are also read as a SET (the two sides of a comparison,
   which is what the brief asks a toned columns pair to be), so each takes
   the row's full height however its text wraps: two panels an inch apart
   read as a mistake where two columns of plain text simply end where they
   end, which is why the row itself still aligns to the start. */
${d}.fm-col.fm-tone, ${d}.fm-col.fm-has-bg {
  padding: 1em 1.2em;
  border-radius: var(--fm-radius);
  align-self: stretch;
}
${d}.fm-col.fm-tone > :first-child, ${d}.fm-col.fm-has-bg > :first-child { margin-top: 0; }
${d}.fm-col--span2 { grid-column: span 2; }
${d}.fm-col--span3 { grid-column: span 3; }
${d}.fm-col--span4 { grid-column: span 4; }

/* ── Pull quote ───────────────────────────────────────────────────────────── */
${d}.fm-quote {
  margin: 1.8em 0;
  --fm-mt: 1.8em;
  --fm-mb: 1.8em;
  padding: 0.2em 0 0.2em 1.2em;
  border-left: 4px solid var(--fm-accent);
  font-family: var(--fm-font-heading);
  font-size: 1.1em;
  line-height: 1.45;
  color: var(--fm-ink);
}
/* The quote's fit is its words' (its box keeps its own em, which the
   editor reads its margins in). */
${d}.fm-quote > p {
  font-size: calc(1em / var(--fm-fit-quote, 1));
  line-height: calc(1.45 * var(--fm-fit-quote, 1));
  margin-bottom: calc(1em * var(--fm-fit-quote, 1));
}
${d}.fm-quote > p:last-of-type { margin-bottom: 0; }
${d}.fm-quote__cite {
  display: block;
  margin-top: calc(0.6em * var(--fm-fit-cite, 1));
  font-family: var(--fm-font-body);
  font-size: calc(0.72em / var(--fm-fit-cite, 1));
  line-height: calc(1.45 * var(--fm-fit-cite, 1));
  font-style: normal;
  color: var(--fm-ink-muted);
}

/* Unknown block name — still groups its content rather than swallowing it. */
${d}.fm-block { margin: 1.2em 0; }

/* ── Tones: grounds by ROLE ───────────────────────────────────────────────── */
/* A tone re-scopes the ink TOKENS rather than setting color directly, so every
   descendant that reads --fm-ink (headings, muted labels, borders, rules)
   follows the ground automatically. That is also why a dark band re-inks its
   charts: the raster ground probe reads the computed background behind the
   figure, which these rules paint. */
/* The colour must be re-declared here, not just the token: an element inherits
   its parent's COMPUTED colour, which was resolved against the root ink before
   this block re-scoped --fm-ink. Headings re-resolve it (they set colour
   explicitly); paragraphs would otherwise stay dark on a dark band. */
/* Doubled for specificity, like the variants below: this rule re-declares the
   COLOUR (a child inherits its parent's computed colour, so re-scoping the ink
   token alone is not enough) and must outrank a theme's own element rules. */
${d}.fm-tone.fm-tone { background: var(--fm-paper-ground); color: var(--fm-ink); }
/* The tone rules themselves are per theme: buildFastrToneCss. */
/* A theme may paint a heading WITH the accent (a highlighter mark). On a ground
   that is already a hue, that renders the heading invisible or garish, so the
   two hue grounds clear it. Discovered as a blank yellow cover. */
${d}.fm-tone--accent h1, ${d}.fm-tone--accent h2, ${d}.fm-tone--accent h3,
${d}.fm-tone--warm h1, ${d}.fm-tone--warm h2, ${d}.fm-tone--warm h3 {
  background: none;
  padding-inline: 0;
}

/* ── Literal ink (a bg colour's luminance decides it when not given) ──────── */
${d}.fm-ink--light {
  --fm-ink: var(--fm-light-ink);
  --fm-accent: var(--fm-light-ink);
  --fm-accent-text: var(--fm-light-ink);
  --fm-callout-color: var(--fm-light-ink);
  --fm-ink-muted: color-mix(in srgb, var(--fm-light-ink) 72%, transparent);
  --fm-border: color-mix(in srgb, var(--fm-light-ink) 26%, transparent);
  --fm-surface: color-mix(in srgb, var(--fm-light-ink) 10%, transparent);
  --fm-surface-alt: color-mix(in srgb, var(--fm-light-ink) 16%, transparent);
  color: var(--fm-light-ink);
${ON_DARK_GROUND}
}
${d}.fm-ink--dark {
  --fm-ink: var(--fm-dark-ink);
  --fm-accent: var(--fm-dark-ink);
  --fm-accent-text: var(--fm-dark-ink);
  --fm-callout-color: var(--fm-dark-ink);
  --fm-ink-muted: color-mix(in srgb, var(--fm-dark-ink) 68%, transparent);
  --fm-border: color-mix(in srgb, var(--fm-dark-ink) 22%, transparent);
  --fm-surface: color-mix(in srgb, var(--fm-dark-ink) 5%, transparent);
  --fm-surface-alt: color-mix(in srgb, var(--fm-dark-ink) 9%, transparent);
  color: var(--fm-dark-ink);
${ON_LIGHT_GROUND}
}

/* ── Full-bleed sections ──────────────────────────────────────────────────── */
/* The band spans the viewport (its own margins cancel the centred column) and
   then insets its CONTENT back to the column, so text stays aligned with the
   rest of the document while the ground runs edge to edge. */
${d}.fm-band {
  display: block;
  margin: 2.5em var(--fm-bleed-margin);
  --fm-mt: 2.5em;
  --fm-mb: 2.5em;
  padding: 2.5em var(--fm-bleed-pad);
}
${d}.fm-band > :first-child { margin-top: 0; }
/* A ticker strip under a masthead is one device, not two: consecutive bands
   sit flush rather than showing the page between them. */
${d}.fm-band + .fm-band { margin-top: 0; }
${d}.fm-band > :last-child { margin-bottom: 0; }
${d}.fm-cover {
  min-height: min(72vh, 34rem);
  display: flex;
  flex-direction: column;
  justify-content: center;
  margin-top: -2.5rem;
  container-type: inline-size;
}
/* fill=page: a title page of its own; the report continues on the next. */
${d}.fm-cover.fm-cover--fill { break-after: page; }
/* A cover's title is set at its layout's size (--fm-cover-title-size), or
   smaller when its longest word (--fm-title-chars, which the renderer
   stamps) would not fit the title's column at that size: a title word broken
   across two lines reads as a mistake. The column is the cover's own width
   (cqi) unless the layout narrows it (--fm-cover-title-col); 0.62em is a
   generous average glyph for a bold heading face. Both divide by the h1's
   width fit, so a theme's title sets as wide as the default theme's. A
   theme's rule over a heading (its ::after, set in the margin above it)
   would strike the kicker here, where the title has no margin: on a cover
   the heading keeps only the rule under it. */
${d}.fm-cover :is(h1, h2, h3)::after { border-top: none; }
${d}.fm-cover h1 {
  font-size: calc(min(
    var(--fm-cover-title-size, 3em),
    calc(var(--fm-cover-title-col, 100cqi) / (var(--fm-title-chars, 1) * 0.62))
  ) / var(--fm-h-fit, 1));
  margin-top: 0;
}
/* Masthead lines: the kicker sits above the title, the dek below a rule. */
${d}.fm-kicker {
  font-family: var(--fm-font-heading);
  font-size: calc(0.75em / var(--fm-fit-kicker, 1));
  line-height: calc(var(--fm-body-leading, 1.55) * var(--fm-fit-kicker, 1));
  font-weight: 700;
  letter-spacing: 0.22em;
  text-transform: uppercase;
  color: var(--fm-ink-muted);
  margin-bottom: calc(0.9em * var(--fm-fit-kicker, 1));
}
${d}.fm-dek {
  margin-top: 1em;
  padding-top: calc(0.7em - var(--fm-border-give, 0px));
  border-top: var(--fm-border-width) solid currentColor;
  font-size: 0.95em;
  font-weight: 700;
}

/* ── Cover layouts (layout=) ──────────────────────────────────────────────── */
/* The layout is the cover's COMPOSITION; the tone is its ground, so every
   layout works on every tone. Each keeps the masthead lines as DIRECT children
   of the cover (the editor's kicker/dek islands depend on that) and is written
   in em, so the Insert menu's thumbnails shrink it faithfully. Two classes
   outrank a theme's own .fm-cover { text-align } whatever the sheet order. */

${d}.fm-cover.fm-cover--poster h1, ${d}.fm-cover.fm-cover--spine h1,
${d}.fm-cover.fm-cover--split h1, ${d}.fm-cover.fm-cover--minimal h1,
${d}.fm-cover.fm-cover--block h1 { text-align: left; }
${d}.fm-cover.fm-cover--centered h1, ${d}.fm-cover.fm-cover--frame h1 {
  text-align: center;
}

/* Centred: everything on the axis; the sub's rule becomes a short centred bar. */
${d}.fm-cover.fm-cover--centered {
  align-items: center;
  text-align: center;
}
${d}.fm-cover.fm-cover--centered h1 { --fm-cover-title-size: 3.6em; max-width: calc(14em * var(--fm-h-fit, 1)); }
${d}.fm-cover.fm-cover--centered .fm-dek {
  border-top: none;
  padding-top: 0;
  max-width: 34em;
}
${d}.fm-cover.fm-cover--centered .fm-dek::before {
  content: "";
  display: block;
  width: 3em;
  height: 0.2em;
  margin: 0 auto 1em;
  background: currentColor;
}

/* Poster: an accent bar at the head, the title set huge and pushed to the foot. */
${d}.fm-cover.fm-cover--poster {
  justify-content: flex-end;
  text-align: left;
}
${d}.fm-cover.fm-cover--poster::before {
  content: "";
  display: block;
  width: 5em;
  height: 0.6em;
  margin-bottom: auto;
  background: var(--fm-accent);
}
${d}.fm-cover.fm-cover--poster h1 {
  --fm-cover-title-size: 4.4em;
  line-height: calc(0.98 * var(--fm-h-fit, 1));
  letter-spacing: -0.02em;
  max-width: calc(11em * var(--fm-h-fit, 1));
  margin-top: calc(0.4em * var(--fm-h-fit, 1));
}
${d}.fm-cover.fm-cover--poster .fm-dek { max-width: 40em; }

/* Spine: a bound edge — an accent rule down the whole left side, the text
   hanging off it. The rule sits OUTSIDE the column so the text stays aligned. */
${d}.fm-cover.fm-cover--spine {
  text-align: left;
  border-left: 0.6em solid var(--fm-accent);
  padding-left: calc(var(--fm-bleed-pad) - 0.6em);
}
${d}.fm-cover.fm-cover--spine .fm-kicker { color: var(--fm-accent-text); }
${d}.fm-cover.fm-cover--spine .fm-dek {
  border-top: none;
  padding-top: 0;
  border-left: 0.15em solid currentColor;
  padding-left: 1em;
  max-width: 36em;
}

/* Frame: a double hairline rule inset from the edges, the words centred in
   it — the printed report cover. The frame follows the theme's rule weight. */
${d}.fm-cover.fm-cover--frame {
  position: relative;
  align-items: center;
  text-align: center;
  padding-block: 4.5em;
}
${d}.fm-cover.fm-cover--frame::before {
  content: "";
  position: absolute;
  inset: 1.4em max(1.4em, calc(var(--fm-bleed-pad) - 1.6em));
  border: var(--fm-border-width) solid currentColor;
  outline: var(--fm-border-width) solid currentColor;
  outline-offset: 0.35em;
  pointer-events: none;
}
${d}.fm-cover.fm-cover--frame h1 { max-width: calc(14em * var(--fm-h-fit, 1)); }
${d}.fm-cover.fm-cover--frame .fm-dek {
  border-top: none;
  padding-top: 0;
  font-size: 0.8em;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  max-width: 34em;
}

/* ── Official covers (FASTR_OFFICIAL_COVER_LAYOUTS) ─────────────────────── */
/* A ministry's title page: its logos row and its ministry lines lead the
   cover as its HEAD (fm-cover__head, wrapped by the compiler), which each
   layout composes; then the title, the sub, the issue and the date at the
   foot (fill=page pushes it there). Every layout stands with no logos and no
   lines. An empty logos row keeps its box but prints nothing (the editor
   shows its slot there to click), so the editor's page is print's. */
${d}.fm-cover__head { align-self: stretch; margin: 0 0 2.6em; }
${d}.fm-cover__lines { margin: 0; line-height: 1.5; font-size: 0.95em; }
${d}.fm-cover__lines::first-line { font-weight: 700; }
/* A head's logos stand at their size's height (--fm-logo-h, which each
   layout scales), and a wide one grows with it, to twice that across. */
${d}.fm-cover__head > .fm-logos { margin: 0; --fm-logo-h: ${FASTR_COVER_LOGO_EM.m}em; }
${
    logoSizeRules(
      `${d}.fm-cover__head > .fm-logos`,
      FASTR_COVER_LOGO_EM,
      "--fm-logo-h",
    )
  }
${d}.fm-cover__head > .fm-logos--empty { visibility: hidden; }
${d}.fm-cover__head > .fm-logos .fm-logo {
  height: var(--fm-logo-h);
  width: auto;
  /* Never past its own column (a bulletin's side of the lines), where a
     large wide logo shrinks rather than run over the lines. */
  max-width: min(100%, calc(2 * var(--fm-logo-h)));
  object-fit: contain;
}
/* Bulletin and banner: the row's logos either side of the lines (the
   compiler splits two or more into a start and an end side, the first half
   left), the lines centred between two equal columns whatever stands in
   them. The row stands aside (display: contents) so a logo, or a side, is
   the grid's own item. */
${d}.fm-cover.fm-cover--bulletin > .fm-cover__head,
${d}.fm-cover.fm-cover--banner > .fm-cover__head {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, max-content) minmax(0, 1fr);
  align-items: center;
  column-gap: 1.4em;
  text-align: center;
}
${d}.fm-cover--bulletin > .fm-cover__head > .fm-logos:not(.fm-logos--empty),
${d}.fm-cover--banner > .fm-cover__head > .fm-logos:not(.fm-logos--empty) {
  display: contents;
}
${d}.fm-cover--bulletin > .fm-cover__head > .fm-logos > *,
${d}.fm-cover--banner > .fm-cover__head > .fm-logos > *,
${d}.fm-cover--bulletin > .fm-cover__head > .fm-logos--empty,
${d}.fm-cover--banner > .fm-cover__head > .fm-logos--empty {
  grid-column: 1;
  grid-row: 1 / span 12;
  justify-self: start;
}
${d}.fm-cover--bulletin > .fm-cover__head > .fm-logos--empty,
${d}.fm-cover--banner > .fm-cover__head > .fm-logos--empty { width: 7em; }
${d}.fm-cover--bulletin > .fm-cover__head > .fm-logos > .fm-logos__side--end,
${d}.fm-cover--banner > .fm-cover__head > .fm-logos > .fm-logos__side--end {
  grid-column: 3;
  justify-self: end;
}
${d}.fm-cover__head .fm-logos__side {
  display: flex;
  align-items: center;
  gap: 1em;
  min-width: 0;
}
${d}.fm-cover__head .fm-logos__side > .fm-logo { min-width: 0; }

/* A cover's bottom logos: a row across its foot, after everything else (a
   date too), at a cover logo's sizes. With no date to push the foot down
   the row takes the room above it, and a cover that centres its words keeps
   them centred in what is left; a poster's words already stand at its foot,
   a letterhead's and a minimal cover's at its top. */
${d}.fm-cover > .fm-logos--at-bottom {
  order: 1;
  align-self: stretch;
  margin: 2em 0 0;
  --fm-mt: 2em;
  --fm-mb: 0;
  height: ${FASTR_COVER_LOGO_EM.m}em;
}
${
    logoSizeRules(
      `${d}.fm-cover > .fm-logos--at-bottom.fm-logos`,
      FASTR_COVER_LOGO_EM,
      "height",
    )
  }
${d}.fm-cover.fm-cover--foot:not(.fm-cover--dated):not(.fm-cover--poster) > .fm-logos--at-bottom {
  margin-top: auto;
}
${d}.fm-cover.fm-cover--foot:not(.fm-cover--dated):not(.fm-cover--poster):not(.fm-cover--letterhead):not(.fm-cover--minimal) > :first-child {
  margin-top: auto;
}
${d}.fm-cover--bulletin > .fm-cover__head > :not(.fm-logos),
${d}.fm-cover--banner > .fm-cover__head > :not(.fm-logos) { grid-column: 2; }

/* Bulletin: everything on the axis, the title set in a filled box of the
   accent, the issue number in a strip under it. */
${d}.fm-cover.fm-cover--bulletin {
  align-items: center;
  text-align: center;
}
${d}.fm-cover.fm-cover--bulletin > .fm-logos { align-self: stretch; }
${d}.fm-cover.fm-cover--bulletin h1 {
  --fm-cover-title-size: 3em;
  text-align: center;
  max-width: calc(14em * var(--fm-h-fit, 1));
  padding: calc(0.3em * var(--fm-h-fit, 1)) calc(0.7em * var(--fm-h-fit, 1));
  border-radius: 0.25em;
  background: var(--fm-accent-ground);
  color: var(--fm-accent-ground-ink);
}
${d}.fm-cover__issue {
  align-self: stretch;
  margin-top: 1.6em;
  padding: 0.4em 1em;
  /* The accent GROUND, which never re-scopes: inside an ink-toned cover
     --fm-accent is the ground's ink, and the strip went white on white. */
  background: var(--fm-accent-ground);
  color: var(--fm-accent-ground-ink);
  font-weight: 700;
  letter-spacing: 0.04em;
}
${d}.fm-cover__date {
  margin-top: auto;
  padding-top: 2em;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

/* Letterhead: the logos in a row across the top and the ministry lines set
   left under them, closed by a rule; the title, sub, issue and date set
   left below. */
${d}.fm-cover.fm-cover--letterhead {
  align-items: flex-start;
  justify-content: flex-start;
  text-align: left;
}
${d}.fm-cover.fm-cover--letterhead > .fm-cover__head {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 1em;
  /* A theme's heavier rule is given back from the room above it. */
  padding-bottom: calc(1.4em - var(--fm-border-give, 0px));
  border-bottom: var(--fm-border-width) solid currentColor;
  margin-bottom: 4em;
}
${d}.fm-cover--letterhead > .fm-cover__head > .fm-logos {
  height: var(--fm-logo-h);
  gap: 1.6em;
  /* The page's width, so its align= places the logos across the page. */
  align-self: stretch;
}
${d}.fm-cover--letterhead > .fm-cover__head > .fm-logos--empty { width: 12em; }
${d}.fm-cover--letterhead > .fm-cover__head > .fm-logos > .fm-logo { height: 100%; }
${d}.fm-cover.fm-cover--letterhead h1 {
  --fm-cover-title-size: 2.8em;
  text-align: left;
}
${d}.fm-cover.fm-cover--letterhead .fm-dek { border-top: none; padding-top: 0; }
${d}.fm-cover.fm-cover--letterhead .fm-cover__issue {
  align-self: flex-start;
  padding: 0;
  background: none;
  color: var(--fm-accent-text);
}

/* Seal: the logos centred over the centred ministry lines, the title on the
   axis under them with no box, the issue in the accent. */
${d}.fm-cover.fm-cover--seal {
  align-items: center;
  text-align: center;
}
${d}.fm-cover.fm-cover--seal > .fm-cover__head {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1.2em;
  margin-bottom: 3.4em;
}
${d}.fm-cover--seal > .fm-cover__head > .fm-logos {
  height: calc(var(--fm-logo-h) * 4 / 3);
  justify-content: center;
  gap: 2em;
}
${d}.fm-cover--seal > .fm-cover__head > .fm-logos--empty { width: 8em; }
${d}.fm-cover--seal > .fm-cover__head > .fm-logos > .fm-logo { height: 100%; }
${d}.fm-cover.fm-cover--seal h1 {
  --fm-cover-title-size: 2.8em;
  text-align: center;
  max-width: calc(16em * var(--fm-h-fit, 1));
}
${d}.fm-cover.fm-cover--seal .fm-dek { max-width: 28em; }
${d}.fm-cover.fm-cover--seal .fm-cover__issue {
  align-self: center;
  padding: 0;
  background: none;
  color: var(--fm-accent-text);
  letter-spacing: 0.12em;
}

/* Banner: the head is a band of the accent across the top of the page, edge
   to edge (its own boxcolor= colours it), the logos either side of the
   lines; the title on the page below, on the axis. */
${d}.fm-cover.fm-cover--banner {
  align-items: center;
  text-align: center;
  padding-top: 0;
}
${d}.fm-cover.fm-cover--banner > .fm-cover__head {
  margin: 0 calc(-1 * var(--fm-bleed-pad)) 4em;
  /* From the sheet's top edge: the cover's own top padding, then the band's. */
  padding: 3.2em var(--fm-bleed-pad) 2em;
  background: var(--fm-accent-ground);
  color: var(--fm-accent-ground-ink);
  align-self: stretch;
}
${d}.fm-cover.fm-cover--banner h1 {
  --fm-cover-title-size: 3em;
  text-align: center;
  max-width: calc(14em * var(--fm-h-fit, 1));
}

/* Split: the kicker across the head, then the title left and the sub right
   on a vertical rule, both at the foot — an editorial spread. */
${d}.fm-cover.fm-cover--split {
  display: grid;
  grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
  column-gap: 3em;
  align-items: end;
  align-content: space-between;
  text-align: left;
}
${d}.fm-cover.fm-cover--split .fm-kicker {
  grid-column: 1 / -1;
  align-self: start;
  margin-bottom: calc(3em * var(--fm-fit-kicker, 1));
}
${d}.fm-cover.fm-cover--split h1 {
  grid-column: 1;
  margin: 0;
  --fm-cover-title-size: 3.4em;
  --fm-cover-title-col: calc((100cqi - 3em) * 0.6);
  line-height: calc(1.02 * var(--fm-h-fit, 1));
}
${d}.fm-cover.fm-cover--split > p { grid-column: 1; }
${d}.fm-cover.fm-cover--split .fm-dek {
  grid-column: 2;
  margin-top: 0;
  border-top: none;
  padding-top: 0;
  border-left: var(--fm-border-width) solid currentColor;
  padding-left: calc(1.2em - var(--fm-border-give, 0px));
  font-weight: 400;
}

/* Minimal: top-set and quiet — a smaller title, the sub in muted ink, a
   hairline foot instead of a ground. */
${d}.fm-cover.fm-cover--minimal {
  justify-content: flex-start;
  text-align: left;
  padding-top: 5em;
  padding-bottom: calc(2.5em - var(--fm-border-give, 0px));
  border-bottom: var(--fm-border-width) solid var(--fm-border);
}
${d}.fm-cover.fm-cover--minimal h1 { --fm-cover-title-size: 2.6em; max-width: calc(18em * var(--fm-h-fit, 1)); }
${d}.fm-cover.fm-cover--minimal .fm-kicker { color: var(--fm-accent-text); }
${d}.fm-cover.fm-cover--minimal .fm-dek {
  border-top: none;
  padding-top: 0;
  font-weight: 400;
  color: var(--fm-ink-muted);
  max-width: 36em;
}

/* Block: the title set as a solid block of the accent. On the accent ground
   the block would vanish into it, so that tone keeps the plain title. */
${d}.fm-cover.fm-cover--block { text-align: left; }
${d}.fm-cover.fm-cover--block:not(.fm-tone--accent) h1 {
  align-self: flex-start;
  background: var(--fm-accent-ground);
  color: var(--fm-accent-ground-ink);
  border-radius: var(--fm-radius);
  padding: calc(0.18em * var(--fm-h-fit, 1)) calc(0.45em * var(--fm-h-fit, 1));
  max-width: calc(14em * var(--fm-h-fit, 1));
  box-decoration-break: clone;
  -webkit-box-decoration-break: clone;
}
${d}.fm-cover.fm-cover--block .fm-dek { max-width: 36em; }

/* ── Steps: a numbered process list ───────────────────────────────────────── */
/* The numbers are a CSS counter, so the author writes plain paragraphs and
   never renumbers by hand when a step is inserted. */
${d}.fm-steps {
  counter-reset: fm-step;
  margin: 1.6em 0;
  --fm-mt: 1.6em;
  --fm-mb: 1.6em;
  border: var(--fm-border-width) solid var(--fm-border);
  border-radius: var(--fm-radius);
  background: var(--fm-surface);
}
${d}.fm-steps > * {
  counter-increment: fm-step;
  position: relative;
  margin: 0;
  padding: 1em calc(1.2em - var(--fm-border-give, 0px)) 1em calc(4.2em - var(--fm-border-give, 0px));
  border-bottom: 1px solid var(--fm-border);
}
/* The container's border at the theme's width comes out of the items it
   frames (--fm-border-give): the first item's top, the last item's bottom. */
${d}.fm-steps > :first-child { padding-top: calc(1em - var(--fm-border-give, 0px)); }
${d}.fm-steps > :last-child { border-bottom: none; padding-bottom: calc(1em - var(--fm-border-give, 0px)); }
${d}.fm-steps > *::before {
  content: counter(fm-step, decimal-leading-zero);
  position: absolute;
  left: 1.2em;
  top: 1em;
  font-family: var(--fm-font-heading);
  font-weight: 700;
  font-size: 0.85em;
  line-height: 1.5;
  color: var(--fm-accent-text);
}

/* ── Numbered sections (report numbering=sections) ────────────────────────── */
/* Only TOP-LEVEL headings are numbered: a heading inside a block is not a
   document section (the format's own rule), so a band or a card can hold one
   without disturbing the sequence. The counters live on the document root,
   which is where readFastrDocumentSettings puts the class. */
${d}.fm-doc--numbered { counter-reset: fm-sec 0; }
${d}.fm-doc--numbered body > .fm-numbered--sec {
  counter-increment: fm-sec;
  counter-reset: fm-sub 0;
}
${d}.fm-doc--numbered body > .fm-numbered--sec::before {
  content: counter(fm-sec) ". ";
  color: var(--fm-accent-text);
}
${d}.fm-doc--numbered body > .fm-numbered--sub { counter-increment: fm-sub; }
${d}.fm-doc--numbered body > .fm-numbered--sub::before {
  content: counter(fm-sec) "." counter(fm-sub) " ";
  color: var(--fm-accent-text);
}

/* sections=bar: a section heading set as a filled bar, its number (when the
   document numbers its sections) in an accent tab at its head. The bar is a
   shadow spread round the heading's box and the tab is inline: neither
   changes the box, so every theme still lays the page out to the default's
   geometry and the editor's heading line (cm-fm-secbar, its number
   cm-fm-secnum) stands where print's does. */
${d}.fm-secbar, ${d}.cm-line.cm-fm-secbar {
  background: var(--fm-ink);
  color: var(--fm-page);
  box-shadow: 0 0 0 0.3em var(--fm-ink);
  border-radius: 1px;
}
${d}.fm-secbar.fm-numbered--sec::before, ${d}.cm-fm-secbar .cm-fm-secnum {
  display: inline;
  padding: 0 0.35em;
  margin-right: 0.4em;
  background: var(--fm-accent-ground);
  color: var(--fm-accent-ground-ink);
  box-decoration-break: clone;
}
/* barcolor=<tone>: the bar on that ground, in its type (fastrSectionBarOf).
   An accent bar's number tab goes to the ink, or it would vanish into it. */
${
    FASTR_GROUNDS.filter((g) => g !== "ink").map((g) =>
      `${d}.fm-secbar--${g}, ${d}.cm-line.cm-fm-secbar--${g} {
  background: var(--fm-${g}-ground);
  color: var(--fm-${g}-ground-ink);
  box-shadow: 0 0 0 0.3em var(--fm-${g}-ground);
}`
    ).join("\n")
  }
${d}.fm-secbar--accent.fm-numbered--sec::before, ${d}.cm-fm-secbar--accent .cm-fm-secnum {
  background: var(--fm-ink-ground);
  color: var(--fm-ink-ground-ink);
}

/* ── Table of contents ────────────────────────────────────────────────────── */
/* The list is the document's own outline (the renderer fills it in), so the
   only job here is to make it read as a contents page: a quiet panel, the
   levels stepped by indent, the entries as plain ink rather than links. */
${d}.fm-toc {
  display: block;
  margin: 1.6em 0;
  --fm-mt: 1.6em;
  --fm-mb: 1.6em;
  padding: calc(1.2em - var(--fm-border-give, 0px)) calc(1.4em - var(--fm-border-give, 0px));
  border: var(--fm-border-width) solid var(--fm-border);
  border-radius: var(--fm-radius);
  background: var(--fm-surface);
}
/* A contents too long for one page, cut into pages (fm-toc--parts): the
   block keeps none of the box, each part is one, and every part but the
   last is a page tall, as a page template is (the page's content area less
   the template slack), its columns filled top to bottom so the entries
   stand where the editor's cut counted them. No margins: like a template,
   a part is its page. */
${d}.fm-toc.fm-toc--parts {
  margin: 0;
  --fm-mt: 0px;
  --fm-mb: 0px;
  padding: 0;
  border: none;
  border-radius: 0;
  background: none;
}
${d}.fm-toc__part {
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  padding: calc(1.2em - var(--fm-border-give, 0px)) calc(1.4em - var(--fm-border-give, 0px));
  border: var(--fm-border-width) solid var(--fm-border);
  border-radius: var(--fm-radius);
  background: var(--fm-surface);
}
${d}.fm-toc__part:not(:last-child) {
  height: calc(var(--fm-page-area, 245mm) - ${FASTR_TEMPLATE_SLACK_PX}px);
  overflow: hidden;
}
${d}.fm-toc__part > .fm-toc__list { flex: 1 1 auto; min-height: 0; }
${d}.fm-toc__part:not(:last-child) > .fm-toc__list--columns { column-fill: auto; }
${d}.fm-toc__title {
  font-family: var(--fm-font-heading);
  font-weight: var(--fm-heading-weight);
  letter-spacing: var(--fm-heading-tracking);
  text-transform: var(--fm-heading-case);
  font-size: 0.85em;
  margin-bottom: 0.7em;
  color: var(--fm-accent-text);
}
${d}.fm-toc__list {
  list-style: none;
  margin: 0;
  padding: 0;
}
${d}.fm-toc__item {
  margin: 0;
  padding: 0.25em 0;
  border-bottom: 1px solid var(--fm-border);
}
${d}.fm-toc__item:last-child { border-bottom: none; }
/* A long contents list (FASTR_TOC_COLUMNS_FROM entries and more) runs in two
   columns, so the block stays under a page's height. */
${d}.fm-toc__list--columns { columns: 2; column-gap: 2em; }
${d}.fm-toc__list--columns .fm-toc__item { break-inside: avoid; }
${d}.fm-toc__item--2 { padding-left: 1.2em; }
${d}.fm-toc__item--3 { padding-left: 2.4em; font-size: 0.95em; }
${d}.fm-toc__item--4, ${d}.fm-toc__item--5, ${d}.fm-toc__item--6 {
  padding-left: 3.6em;
  font-size: 0.95em;
}
${d}.fm-toc__item a {
  color: var(--fm-ink);
  text-decoration: none;
  border-bottom: none;
}
${d}.fm-toc__item a:hover { color: var(--fm-accent-text); }
${d}.fm-toc__empty {
  color: var(--fm-ink-muted);
  font-style: italic;
}

/* A top-level h1 is deliberately NOT special: the title page is :::cover's
   job, and an opening # heading is just a heading. The only concession is
   standard typography — the document's first element drops its top margin.
   :where() keeps the rule at zero specificity so a first-child cover/band
   still wins with its own negative bleed margin. */
${d}body > :where(:first-child) { margin-top: 0; }

/* ── Image backgrounds (resolved from the image registry at render time) ──── */
${d}.fm-has-bgimage {
  position: relative;
  background-size: cover;
  background-position: center;
  background-repeat: no-repeat;
  isolation: isolate;
}
${d}.fm-has-bgimage > * { position: relative; z-index: 1; }
${d}.fm-overlay::before {
  content: "";
  position: absolute;
  inset: 0;
  z-index: 0;
  pointer-events: none;
}
${d}.fm-overlay--dark::before { background: rgba(0, 0, 0, 0.55); }
${d}.fm-overlay--light::before { background: rgba(255, 255, 255, 0.72); }

/* ── Figure widths ────────────────────────────────────────────────────────── */
/* small and medium are shares of the column (--fm-fig-share, with the figure
   rules above). width=wide (accepted, still classed fm-figure--wide) once
   overhung the column by up to 4rem a side: on a paged sheet that crosses
   the margin line and reads as a mistake, not a design (Nick, 2026-09-10),
   so it is the column now. width=full bleeds edge to edge, as a band does. */
${d}.fm-figure--full {
  margin: 2em var(--fm-bleed-margin);
}
${d}.fm-figure--full .fm-figure__caption {
  padding-inline: var(--fm-bleed-pad);
}

/* ── Logos (:::logos) ─────────────────────────────────────────────────────── */
/* A row of logos at ONE height: the size sets the row's box, each logo takes
   the height and its own width, so the block's height is known before any
   image has loaded (the page layout measures it straight away). A logo that
   would overflow the row shrinks with its aspect kept. */
${d}.fm-logos {
  display: flex;
  align-items: center;
  justify-content: flex-start;
  gap: 1.6em;
  box-sizing: content-box;
  height: ${FASTR_LOGO_ROW_EM.m}em;
  margin: 1.2em 0;
  --fm-mt: 1.2em;
  --fm-mb: 1.2em;
}
${logoSizeRules(`${d}.fm-logos`, FASTR_LOGO_ROW_EM, "height")}
${d}.fm-logos--center { justify-content: center; }
${d}.fm-logos--right { justify-content: flex-end; }
${d}.fm-logos--spread { justify-content: space-between; }
${d}.fm-logos > .fm-logo {
  display: block;
  flex: 0 1 auto;
  min-width: 0;
  width: auto;
  max-width: 100%;
  height: 100%;
  margin: 0;
  object-fit: contain;
}
${d}.fm-logos.fm-tone, ${d}.fm-logos.fm-has-bg, ${d}.fm-logos.fm-has-bgimage {
  padding: 0.9em 1.1em;
  border-radius: var(--fm-radius);
}
${d}.fm-tiles .fm-logos, ${d}.fm-columns .fm-logos { margin: 0; }


/* ── Sign-off (:::signoff, :::signer) ─────────────────────────────────────── */
/* The signers side by side, each a label over the name and role written in
   it and room to sign; the place and date under them, to the right. */
${d}.fm-signoff {
  display: flex;
  flex-wrap: wrap;
  column-gap: 2.4em;
  margin: 2.4em 0 1.2em;
  --fm-mt: 2.4em;
  --fm-mb: 1.2em;
}
${d}.fm-signer { flex: 1 1 0; min-width: 10em; }
${d}.fm-signer > * { margin: 0 0 0.15em; }
${d}.fm-signer__label {
  font-weight: 700;
  text-decoration: underline;
  text-underline-offset: 0.2em;
  margin-bottom: 0.5em;
}
${d}.fm-signer__space { height: 3.5em; }
/* align=right: the signers stand at the right, as a bulletin closes with
   its officer's title and name. */
${d}.fm-signoff--right { justify-content: flex-end; }
${d}.fm-signoff--right > .fm-signer { flex: 0 1 auto; text-align: right; }
${d}.fm-signoff__at {
  flex: 0 0 100%;
  text-align: right;
  margin: 0.4em 0 0;
  font-weight: 700;
}

${buildFastrTemplateCss(d)}
${buildFastrIconCss(d)}
/* ── Page break (:::pagebreak) ────────────────────────────────────────────── */
/* Nothing on screen: the paged sheet (report_fastr_paged.ts) ends the page
   there, and the editor draws its own labelled divider. */
${d}.fm-pagebreak { display: block; height: 0; margin: 0; padding: 0; overflow: hidden; }

/* ── Document header (:::report) — applied to <html> ──────────────────────── */
${d}.fm-doc--wide { --fm-measure: 74rem; }
${d}.fm-doc--full { --fm-measure: 100rem; }
${
    scope === "" ? "" : `
/* Scoped context (a picker tile): the viewport is not the page, so nothing may
   bleed to it — the geometry is neutralised at the root and every band, cover
   and full-width figure follows. */
${scope} { --fm-bleed-margin: 0; --fm-bleed-pad: 1.4em; }
${d}.fm-cover { min-height: 0; }
`
  }
`;
}

// The Insert menu's cover thumbnails: real fm-cover markup under the toolbar's
// scoped sheet, shrunk by a small font-size (the sheet is em throughout) and
// made to FILL a fixed tile — under a scope the cover has no page to bleed
// into and no height, and the tile is its page.
export function buildFastrCoverTileCss(scope: string): string {
  // The tile element carries BOTH the scope class and fm-cover-tile, so these
  // are compound selectors on one element, not descendant ones.
  const d = `${scope}.fm-cover-tile`;
  return `
${d} {
  position: relative;
  height: 0;
  padding-bottom: 75%;
  overflow: hidden;
  font-size: 5px;
  line-height: 1.4;
  border-radius: 4px;
  background: var(--fm-page);
  color: var(--fm-ink);
  font-family: var(--fm-font-body);
  pointer-events: none;
}
${d} .fm-cover {
  position: absolute;
  inset: 0;
  box-sizing: border-box;
  height: 100%;
  min-height: 0;
  margin: 0;
  padding: 2.4em 2.6em;
  break-after: auto;
}
${d} .fm-cover.fm-cover--spine { padding-left: 2em; }
${d} .fm-cover.fm-cover--frame::before { inset: 1.2em; }
${d} .fm-cover.fm-cover--minimal { padding-top: 3em; }
/* An official cover holds a page's worth (logos, ministry lines, title,
   issue): drawn smaller and from the top, so the tile shows all of it. */
${d} .fm-cover.fm-cover--bulletin, ${d} .fm-cover.fm-cover--letterhead,
${d} .fm-cover.fm-cover--seal, ${d} .fm-cover.fm-cover--banner {
  font-size: 0.66em;
  justify-content: flex-start;
}
${d} .fm-cover.fm-cover--banner { padding-top: 0; }
${d} .fm-cover.fm-cover--banner > .fm-cover__head { margin-inline: -2.6em; padding: 2em 2.6em 1.6em; }
`;
}

// Narrow panes (the split-view preview) and print both need the grids to
// collapse; scoped tiles keep their layout at any size.
// Only for a real document: a band's 100vw would otherwise overflow by the
// scrollbar width, and the page ground has to reach past the text column.
const DOCUMENT_ROOT_CSS = `
html { overflow-x: hidden; }
`;

const RESPONSIVE_CSS = `
@media (max-width: 640px) {
  .fm-tiles, .fm-columns { grid-template-columns: minmax(0, 1fr) !important; }
  .fm-col--span2, .fm-col--span3, .fm-col--span4 { grid-column: auto; }
}
`;

// The BROWSER's own print of the HTML download. Never part of a paged
// document (buildFastrPagedCss owns its breaks): Paged.js applies print
// rules while it lays the pages out, and Chrome applies them again when it
// prints the finished pages, so a rule that changes a size here would move
// content off pages that are already fixed.
const BROWSER_PRINT_CSS = `
@media print {
  .fm-card, .fm-callout, .fm-stat, .fm-figure { break-inside: avoid; }
  /* The print box has no viewport to bleed into; keep bands on the page. */
  :root { --fm-bleed-margin: 0; --fm-bleed-pad: 1.5rem; }
  .fm-cover { min-height: 0; padding-block: 6em; }
}
`;

// The complete stylesheet for a FASTR Markdown report. `@import` must lead the
// sheet (CSS requires it before any other rule), so the font import comes first.
// Every theme's font import, deduped. A stylesheet that concatenates several
// scoped themes (the creation picker) must lead with these — CSS drops an
// @import that follows any other rule, so per-theme imports would silently
// leave every theme but the first without its typeface.
export function fastrAllFontImportsCss(): string {
  const seen = new Set<string>();
  for (const theme of fastrThemeIds()) {
    const { fontImport } = fastrThemeTokens(theme);
    if (fontImport.length > 0) seen.add(fontImport);
  }
  return [...seen].join("\n");
}

export function buildFastrReportCss(
  theme: FastrReportTheme,
  colors?: FastrThemeColorOverride,
  scope = "",
  opts?: {
    omitFontImport?: boolean;
    omitPrintRules?: boolean;
    // The document's own look over the theme (report_fastr_looks.ts).
    look?: FastrLook | null;
    // The width-fit harness only: set a look's type before it has fits.
    measuringLook?: boolean;
  },
): string {
  const tokens = fastrResolveThemeTokens(theme, opts?.look, {
    measuring: opts?.measuringLook,
  });
  const { d } = selectors(scope);
  const extra = tokens.extraCss.trim().length === 0
    ? ""
    : scope === ""
    ? tokens.extraCss
    // Scoped tiles need the theme's own rules scoped too; extraCss is written
    // one selector-list per line, which keeps this rewrite honest. The class
    // excludes a NEWLINE as well as a brace: `[^{]` matches newlines, so a
    // comment line swallowed the selector on the line after it and left that
    // rule unscoped — caught by the leak test, invisible in the output.
    : tokens.extraCss.replace(/^([^@\s][^{\n]*)\{/gm, (_m, sel: string) =>
      `${
        sel
          .split(",")
          .map((s: string) => {
            const t = s.trim();
            // A theme's page-level rule targets the tile root, not a <body>
            // that does not exist inside the tile.
            return t === "body" || t === "html" ? scope : `${d}${t}`;
          })
          .join(", ")
      } {`);
  // A caption above its figure (FastrThemeSpec.figureCaption): the figure
  // becomes a grid so the caption can take the first row without the
  // renderer reordering anything. A grid, not a flex column: a replaced
  // element in a grid keeps its own width (justify-self: normal is start for
  // it) and its auto inline margins still centre it.
  const captionAbove = tokens.figureCaption === "above"
    ? `${d}.fm-figure { display: grid; }
${d}.fm-figure__caption { grid-row: 1; margin: 0 0 calc(0.5em * var(--fm-fit-caption, 1)); }`
    : "";
  return [
    opts?.omitFontImport ? "" : tokens.fontImport,
    buildFastrThemeVarsCss(tokens, scope, colors),
    buildFastrStructureCss(scope),
    buildFastrToneCss(tokens, scope, colors),
    captionAbove,
    extra,
    scope === "" ? DOCUMENT_ROOT_CSS : "",
    scope === "" ? RESPONSIVE_CSS : "",
    scope === "" && !opts?.omitPrintRules ? BROWSER_PRINT_CSS : "",
  ].filter((s) => s.trim().length > 0).join("\n");
}

// ── Live-preview editor surface ──────────────────────────────────────────────
// Edit mode paints the EDITOR as the themed document page. The widgets inside
// it are styled by the scoped structure sheet (buildFastrReportCss with the
// same scope); this builder covers the part that sheet cannot reach — the
// editor's own text, which CodeMirror renders as .cm-line divs rather than
// semantic elements. The conceal layer tags lines and spans with cm-fm-*
// classes, and these rules map the theme's tokens onto them, mirroring the
// structure sheet's heading scale so a heading in Edit is the size it will
// print at. Values are token references, so a theme switch re-renders one
// style element and never touches the editor.
// Revealed-box geometry, in PIXELS: the layer that draws the boxes computes
// rectangles, and the padding rules below are emitted from the same numbers so
// the box and the lines it sits behind cannot drift apart.
export const FM_BOX_GAP = 16;
export const FM_BOX_PAD_BOTTOM = 10;
export const FM_BOX_INSET = 14;
// The sheet's horizontal page padding (the preview body's 1.5rem), shared with
// the box layer so blocks sit inside the page edge exactly as in View.
export const FM_PAGE_PAD_X = 24;

export function buildFastrEditorSurfaceCss(scope: string): string {
  const d = `${scope} `;
  // The SHEET: the page ground lives on the content column only. Around it
  // the pane is the app's base-200 ground, exactly like View's bounded page,
  // painted on the scope root over the theme's own structure background
  // (this sheet is appended last, so the tie resolves here).
  const sheet = `${scope} { background: var(--forge-surface-2, #f2f2f2); }
/* The EDITOR is the sheet: the printed sheet at 96dpi (the host sets
   --fm-sheet, 794px for A4, and --fm-measure so the column below is the
   printed column, 1:1, so lines wrap here exactly as they wrap in print),
   centered on the ground. Capping the editor element itself, not just its
   scroller, keeps the ground beside the sheet outside CodeMirror: a click
   there lands on the pane, not on the document. */
${d}.cm-editor {
  background: transparent;
  width: 100%;
  max-width: var(--fm-sheet, 896px);
  margin-inline: auto;
}
/* CodeMirror's dotted focus outline would ring the whole sheet. */
${d}.cm-editor.cm-focused { outline: none; }
/* The scroller paints the page ground. It must live HERE and not on
   .cm-content: the box layer draws at negative z, and an in-flow element's
   background would paint OVER it — a scroller's own background paints below
   its negative-z children. */
${d}.cm-scroller {
  background: var(--fm-page);
  /* The sheet's edge on the pane's base-200: a hairline in the app's border
     colour, as a slide deck frames its slides, and no drop shadow. INSET and
     on the sides only: the sheet runs the pane's full height, and a seam's
     gap (.fm-page-gutter__band, an in-flow child) paints over an inset
     shadow, so each sheet's side edges stop at the gap instead of running
     on through it. */
  box-shadow: inset 1px 0 0 var(--forge-surface-3, #d9d9d9),
    inset -1px 0 0 var(--forge-surface-3, #d9d9d9);
  /* The scroller is a flex item: without an explicit width it would shrink
     to fit content. */
  width: 100%;
  /* The centering theme pads the scroller right to align the column past the
     app's floating sidebar. On the SHEET that padding would shrink the content
     area and paint the ground under the sidebar — neutralise it and take the
     same final position by shifting the centred sheet left by half the pad
     (the host mirrors the pad into --fm-center-pad). */
  padding-right: 0 !important;
  position: relative;
  left: calc(var(--fm-center-pad, 0px) / -2);
}
/* CodeMirror puts a zero-width <img class="cm-widgetBuffer"> beside every
   inline widget (its fix for Chrome's cursor placement). A replaced box is
   laid out by its own margin box, and at CodeMirror's vertical-align of
   text-top its top sits at the font's content-area top, which is ABOVE the
   strut whenever the line's line-height is tighter than that content area:
   every heading line (line-height 1.2) then stands up to 2px taller than
   print's heading, and the rest of the page follows it down. Aligned to the
   line box instead, the buffer keeps its place in the flow (and its purpose)
   and can never grow the line. Prose lines were never affected, their
   line-height being the looser of the two. */
${d}.cm-widgetBuffer { vertical-align: top; }
/* The app sets tabular numerals on html/body/#app for its data tables; they
   inherit into the live preview, where print has proportional figures. In a
   font with both sets (every theme with a web font) that makes any line with
   digits measurably wider in Edit than in print, and it wraps a line early.
   The seam's footer and the contents page numbers set tabular-nums again for
   themselves, as the paged sheet does for print's margin boxes. */
${d}.cm-content { font-variant-numeric: normal; }
${d}.cm-content {
  background: transparent;
  box-sizing: border-box;
  width: 100%;
  /* The base editor theme caps the writing column at 56rem; on the sheet the
     column is the measure, owned by the padding formula below — a wide/full
     document must outgrow that cap. */
  max-width: none;
  /* View's bleed-pad formula, with the sheet standing in for the viewport:
     % resolves against the scroller, so narrow windows match View too. The
     column is therefore --fm-measure less 48px; the host sets the var
     accordingly. */
  padding: 0 max(24px, calc((100% - var(--fm-measure)) / 2 + 24px)) 4rem;
}
/* With page boxes drawn the sheet ENDS at the last page's foot. The pad above
   is a flowing surface's room to scroll past its last line; under page boxes
   it is a strip of paper below the last page's bottom edge, which reads as
   the document running on past its own end. The class is on the SCROLLER
   while a pagination has pages (pageBoxPlugin, which explains why it may not
   be on the content). */
${d}.cm-scroller.cm-fm-paged .cm-content { padding-bottom: 0; }
/* No line insets: the base theme's 6px/2px would narrow the text by 8px
   against print, and against the rendered blocks beside it. */
${d}.cm-line { padding-left: 0; padding-right: 0; }
/* An aligned paragraph's source lines, as print aligns the paragraph: each
   source line is a line break in print, so a justified line's last row
   stays ragged in both. */
${d}.cm-line.cm-fm-align-left { text-align: left; }
${d}.cm-line.cm-fm-align-center { text-align: center; }
${d}.cm-line.cm-fm-align-right { text-align: right; }
${d}.cm-line.cm-fm-align-justify { text-align: justify; }
/* buildFastrReportCss neutralises all bleed under a scope (a picker tile has
   no page to bleed into). The editor DOES have a page — the sheet — so these
   later rules re-aim the two bleed properties at the sheet's edges: a band or
   cover runs edge to edge of the sheet and its text returns to the measure,
   View's exact geometry with the sheet standing in for the viewport. */
${scope} {
  --fm-bleed-margin: calc((var(--fm-measure) - var(--fm-sheet, 896px)) / 2 - 24px);
  --fm-bleed-pad: calc((var(--fm-sheet, 896px) - var(--fm-measure)) / 2 + 24px);
}
/* A cover's height is print's: 34rem at the 16px root, in px so the editor
   and the layout frame agree whatever their roots and viewports (the screen
   sheet's 72vh cap would make it depend on the window). With fill=page it
   fills its page: the host sets --fm-page-h to the printed page's height,
   its padding inside it, as print's border box (report_fastr_paged.ts). */
${d}.fm-cover { min-height: 544px; }
${d}.fm-cover.fm-cover--fill { min-height: var(--fm-page-h, 544px); box-sizing: border-box; }
/* A page template is its page: a ground it takes is the whole sheet's, as
   print paints it (the runner's afterPageLayout), drawn here as shadows out
   to the sheet's edges (the widget's own overflow clips everything else). */
${d}.fm-tpl.fm-tpl { --fm-tpl-pad: 0; }
${
    FASTR_GROUNDS.map((g) => {
      const ground = `var(--fm-${g}-ground)`;
      const m = "var(--fm-page-margin, 0px)";
      const side =
        `calc((var(--fm-sheet, 896px) - var(--fm-measure)) / 2 - ${m})`;
      return `${d}.fm-tpl.fm-tone--${g} { box-shadow: 0 0 0 ${m} ${ground}, ${side} 0 0 ${m} ${ground}, calc(-1 * ${side}) 0 0 ${m} ${ground}; }`;
    }).join("\n")
  }
/* The page's margins, which the editor draws in its seams: painted with the
   ground of a page template that takes the page, the footer in its ink. */
${
    FASTR_GROUNDS.map((g) => {
      const ground = `var(--fm-${g}-ground)`;
      return `${d}.fm-page-gutter.fm-page-gutter[data-end-ground="${g}"] {
  background: linear-gradient(${ground}, ${ground}) top / 100% calc(var(--fm-seam-fill, 0px) + var(--fm-page-margin, 77px)) no-repeat;
}
${d}.fm-page-gutter[data-end-ground="${g}"] .fm-page-gutter__foot {
  color: color-mix(in srgb, var(--fm-${g}-ground-ink) 72%, transparent);
}
${d}.fm-page-gutter[data-start-ground="${g}"] .fm-page-gutter__head,
${d}.cm-fm-page-head[data-start-ground="${g}"] .fm-page-gutter__head {
  background: ${ground};
}`;
    }).join("\n")
  }
/* An empty photo slot: where the author adds one (print leaves it out). */
${d}.fm-tpl-slot--empty.fm-tpl-slot--media {
  display: grid;
  place-items: center;
  min-height: 9em;
  border: 2px dashed var(--fm-border);
  border-radius: var(--fm-radius);
  color: var(--fm-ink-muted);
  cursor: pointer;
}
${d}.fm-tpl-slot--empty.fm-tpl-slot--media::after {
  content: ${
    JSON.stringify(t3({
      en: "Add a photo",
      fr: "Ajouter une photo",
      pt: "Adicionar uma fotografia",
    }))
  };
}
/* An area holding more than it shows: hatched at its foot. */
${d}.fm-tpl .is-overfull { position: relative; }
${d}.fm-tpl .is-overfull::after {
  content: "";
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 1.6em;
  background: repeating-linear-gradient(-45deg, color-mix(in srgb, var(--fm-danger) 55%, transparent) 0 0.35em, transparent 0.35em 0.7em);
}
/* Any other empty area: a dashed box to fill (print leaves it out). Text
   areas hold a ghost line to type on; the rest start on a press and say
   what they take. In the area's own ink, so it reads on any ground. */
${d}.fm-tpl > .fm-tpl-slot--empty:not(.fm-tpl-slot--media) {
  display: block;
  min-height: 3.2em;
  padding: 0.5em 0.7em;
  border: 1.5px dashed color-mix(in srgb, currentColor 35%, transparent);
  border-radius: var(--fm-radius);
}
${d}.fm-tpl > .fm-tpl-slot--empty[data-fm-placeholder]:not(:has(.cm-fm-slot-ghost)) { display: grid; place-items: center; }
${d}.fm-tpl > .fm-tpl-slot--start { cursor: pointer; }
${d}.fm-tpl > .fm-tpl-slot--empty[data-fm-placeholder]:not(:has(.cm-fm-slot-ghost))::after {
  content: attr(data-fm-placeholder);
  color: color-mix(in srgb, currentColor 60%, transparent);
  font-size: 0.85em;
}
${d}.cm-fm-slot-ghost { margin: 0; }
${d}.cm-fm-slot-ghost:empty::before { color: color-mix(in srgb, currentColor 55%, transparent); }
/* With the caret in a template, each area is outlined: the toolbar names
   the one the caret is in. */
${d}.fm-live-region--active .fm-tpl > .fm-tpl-main,
${d}.fm-live-region--active .fm-tpl > .fm-tpl-slot:not(.fm-tpl-slot--empty) {
  outline: 1px dashed color-mix(in srgb, var(--fm-accent) 45%, transparent);
  outline-offset: -1px;
}
`;
  // The same token trio the structure sheet reads, so an editor line and the
  // printed heading are the same box whatever the theme cuts them at.
  const headings = FASTR_HEADING_TAGS.map((tag) =>
    `${d}.cm-fm-${tag} {
  font-family: var(--fm-font-heading);
  font-weight: var(--fm-${tag}-weight);
  letter-spacing: var(--fm-heading-tracking);
  text-transform: var(--fm-heading-case);
  font-size: var(--fm-${tag}-size);
  line-height: var(--fm-${tag}-line-height);
}`
  ).join("\n");
  return `${sheet}
${headings}
${d}.cm-fm-code {
  font-family: ui-monospace, monospace;
  font-size: 0.9em;
  background: var(--fm-surface-alt);
  border-radius: var(--fm-radius);
  padding: 0.05em 0.3em;
}
/* The markdown highlight style underlines anything Lezer tokenizes as a
   link — including bare [bracketed text] the renderer leaves literal. Only
   REAL links (given cm-fm-link by the conceal layer) may underline. */
${d}.cm-line * { text-decoration: none; }
${d}.cm-line .cm-fm-link, ${d}.cm-fm-link {
  color: var(--fm-accent-text);
  text-decoration: underline;
  text-underline-offset: 2px;
}
/* A list line's marker sits in the indent the line's padding makes, as
   print's li::before does; the depth (from the source's indentation) is the
   number of indents. */
${d}.cm-fm-bullet { position: absolute; left: calc(var(--fm-li-indent, 1.4em) * (var(--fm-li-depth, 1) - 1)); width: var(--fm-li-indent, 1.4em); color: var(--fm-ink); }
${d}.cm-fm-bullet--glyph::before { content: var(--fm-bullet, "\\2022"); }
/* A revealed region keeps LOOKING like the block while its source is edited:
   the lines carry the block's ground (a tone class, a callout accent, or the
   default surface wash) and the fence lines drop to dimmed syntax. Only
   layout-free sheet classes are reused per line — never the structural block
   classes, whose margins would repeat on every line. */
/* The revealed box model: the LAYER draws each block's box with the block's
   real sheet classes (borders, radius, shadow — the preview's own look); the
   lines only inset their text into it. Backgrounds live on the box, not the
   lines, so nothing ever paints over a border. */
${d}.cm-fm-revealed-first { padding-top: 0.35rem; }
${d}.cm-fm-revealed-last { padding-bottom: 0.35rem; }
${d}.cm-fm-d1, ${d}.cm-fm-d2, ${d}.cm-fm-d3, ${d}.cm-fm-d4 { padding-inline: 0.9rem; }
${d}.cm-fm-d2 { padding-inline: calc(0.9rem + ${FM_BOX_INSET}px); }
${d}.cm-fm-d3 { padding-inline: calc(0.9rem + ${FM_BOX_INSET * 2}px); }
${d}.cm-fm-d4 { padding-inline: calc(0.9rem + ${FM_BOX_INSET * 3}px); }
${d}.cm-fm-quote-line { font-style: italic; font-size: 1.1em; }
/* View's vertical rhythm, rebuilt from line boxes (live_preview_extension's
   docRhythmOf writes the px, from print's margins measured in this very
   sheet): two blocks a blank source line apart stand max(margin-bottom,
   margin-top) apart in print, their margins collapsed, so the blank line
   is exactly that tall (--fm-gap). A heading or a quote line carries no
   margin of its own (line decorations may never carry margins; the theme's
   own heading padding and rules reach the line through the host's
   retargeting, untouched). Without a blank line between two blocks (a
   paragraph straight under its heading) the collapsed gap stands above the
   second block's first line (--fm-gap-top, a block-level ::before). */
${d}.cm-fm-blank { font-size: 0.65em; line-height: var(--fm-gap-end, var(--fm-gap, var(--fm-separator))); padding-bottom: var(--fm-stretch, 0px); }
/* --fm-gap-end: at a page's foot the blank line takes the room left for
   it (stretchField's ends), as print drops a margin past the foot. */
${d}.cm-content { --fm-separator: var(--fm-p-margin, calc(0.65 * 1lh)); }
${d}.cm-line.cm-fm-gap::before { content: ""; display: block; height: var(--fm-gap-top, 0px); }
/* --fm-stretch: the page layout's share of a page's leftover for this
   separator (live_preview_extension stretchField), so a page that ends
   because its next block moved reads as set rather than cut short. */
/* Further blank lines in a run are lines of space in the document (the
   renderer's .fm-space, one line tall). Margins do not collapse through a
   line of space: the run's first blank line is the previous block's whole
   bottom margin, and the last line of space carries the next block's whole
   top margin under it (--fm-gap-bottom). */
${d}.cm-fm-space { font-size: 1em; padding-bottom: var(--fm-gap-bottom, 0px); }
/* Print's list items carry 0.25em margins that collapse to one between
   items (and through the list's ends into the gaps around it): the second
   item onward takes that as padding (a class from the source, never a
   sibling selector: CodeMirror stands a placeholder in for an unrendered
   neighbour), so a list stands the same height. */
${d}.cm-fm-li.cm-fm-li-next { padding-top: var(--fm-li-gap, 0.25em); }
/* View's document opens flush with its first block: leading blank lines are
   not content there, and the body first-child rule drops its top margin (a cover
   even pulls itself up). The editor's page must open the same way, or every
   report starts with a strip of bare page ground above its cover. */
${d}.cm-line.cm-fm-lead { height: 0; font-size: 0; line-height: 0; overflow: hidden; }
${d}.cm-line.cm-fm-first { margin-top: 0 !important; }
/* Section numbers on the editor's own heading lines (the rendered document
   uses a CSS counter; a cm-line is not a real heading). */
${d}.cm-fm-secnum { color: var(--fm-accent-text); }
/* A peer's caret inside a rendered block — the same bar, dot and name flag
   yCollab draws in a paragraph (its .cm-ySelectionCaret), positioned by the
   presence plugin since the text layer cannot reach into a widget. */
${d}.fm-peer-caret {
  position: absolute;
  width: 2px;
  margin-left: -1px;
  pointer-events: auto;
  z-index: 4;
}
${d}.fm-peer-caret::before {
  content: "";
  position: absolute;
  left: -2px;
  top: -3px;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: inherit;
}
${d}.fm-peer-caret::after {
  content: "";
  position: absolute;
  left: -6px;
  right: -6px;
  top: -8px;
  bottom: 0;
}
${d}.fm-peer-caret__name {
  position: absolute;
  left: -1px;
  bottom: 100%;
  padding: 1px 4px;
  border-radius: 3px 3px 3px 0;
  font: 11px/1.3 system-ui, sans-serif;
  color: #fff;
  white-space: nowrap;
  opacity: 0;
  transition: opacity 0.2s ease-in-out;
  pointer-events: none;
}
${d}.fm-peer-caret:hover > .fm-peer-caret__name { opacity: 1; }
/* CodeMirror's find panel is app chrome sitting on a themed document sheet:
   give it the app's own surface rather than letting the report's typography
   reach it. */
${d}.cm-panels {
  background: #ffffff;
  color: #111111;
  border-color: rgba(17, 17, 17, 0.15);
  font-family: system-ui, sans-serif;
  font-size: 13px;
}
${d}.cm-panels input, ${d}.cm-panels button, ${d}.cm-panels label {
  font-family: inherit;
  font-size: 12px;
}
${d}.cm-panels .cm-textfield {
  border: 1px solid rgba(17, 17, 17, 0.2);
  border-radius: 4px;
  padding: 2px 6px;
}
${d}.cm-panels .cm-button {
  border-radius: 4px;
  background-image: none;
  background: rgba(17, 17, 17, 0.06);
  border: 1px solid rgba(17, 17, 17, 0.12);
}
/* Two classes: the general first-child clamp below is a later rule of equal
   weight, and would otherwise win the tie. The first block of the document
   has no top margin in print either (the paged sheet's title rule). */
${d}.fm-live-region.fm-live-region--first > .fm-peer-layer + :not(.fm-page-gutter, .fm-page-split),
${d}.fm-live-region.fm-live-region--first > .fm-page-gutter--inner + :not(.fm-page-split),
${d}.fm-live-region.fm-live-region--first > .fm-page-split + * { margin-top: 0 !important; }
/* Widgets render REAL html inside .cm-content, which is white-space:pre-wrap
   (CodeMirror needs it for the text). Inherited into a widget, every newline
   the renderer emits between tags becomes a phantom line box — two extra
   lines in every callout, one after every grid. Rendered content collapses
   whitespace exactly like the preview does. */
${d}.fm-live-region, ${d}.cm-fm-chrome { white-space: normal; }
/* CodeMirror's line wrapping (overflow-wrap: anywhere, word-break:
   break-word) inherited into a widget makes every character a break
   opportunity, and a table's columns then shrink to single letters.
   Rendered content wraps at words, as print does. */
${d}.fm-live-region, ${d}.cm-fm-chrome { overflow-wrap: break-word; word-break: normal; }
/* The editor's own lines wrap as print's paragraphs do: pre-wrap lets a
   space at a line's end hang, where break-spaces (CodeMirror's choice for
   its line wrapping) gives it room and wraps the word before it a line
   early, one line taller than print for the same paragraph. */
${d}.cm-content.cm-lineWrapping { white-space: pre-wrap; overflow-wrap: break-word; word-break: normal; }
/* A quote's lines carry the box's own padding (print's 0.2em, measured as
   --fm-bq-pad) on the run's first and last line and nothing between; the
   quote's margins are the blank lines' beside it (the rhythm). The classes
   come from the source, never from a sibling selector. */
${d}.cm-line.cm-fm-bq { padding-top: 0; padding-bottom: 0; }
${d}.cm-line.cm-fm-bq.cm-fm-bq-first { padding-top: var(--fm-bq-pad, 0.2em); }
${d}.cm-line.cm-fm-bq.cm-fm-bq-last { padding-bottom: var(--fm-bq-pad, 0.2em); }
/* A heading line carries no margin of its own: the blank line above it is
   the whole collapsed gap (the rhythm), and the theme's own heading padding
   and rules (an h2's 0.25em under-rule) reach the line through the host's
   retargeting. */
${d}.cm-fm-li { --fm-li-depth: 1; position: relative; padding-left: calc(var(--fm-li-indent, 1.4em) * var(--fm-li-depth)); }
${d}.cm-fm-li.cm-fm-li-d2 { --fm-li-depth: 2; }
${d}.cm-fm-li.cm-fm-li-d3 { --fm-li-depth: 3; }
${d}.cm-fm-li.cm-fm-li-d4 { --fm-li-depth: 4; }
/* A plain markdown blockquote takes the theme's own blockquote treatment —
   the host retargets those rules onto this class, margins neutralised. */
/* A concealed role mark's label can sit inside what Lezer tokenized as a
   shortcut-reference link; the highlight style's underline is noise there. */
${d}.fm-mark { text-decoration: none !important; }
/* …except an explicit underline mark, which must survive that strip (and
   the heading strip the host adds) at the same strength. */
${d}.fm-mark.fm-mark--u { text-decoration: underline !important; text-underline-offset: 2px; }
${d}.fm-mark.fm-mark--hl { padding: 0.05em 0.2em; border-radius: min(var(--fm-radius), 3px); }
/* Syntax hidden inside an ACTIVE text island (the leading heading marker,
   role-mark wrappers): display:none keeps it out of the visual flow while
   textContent still carries it, so a commit round-trips byte-identically. */
${d}.cm-fm-island-syntax { display: none; }
/* The box layer carries a NEGATIVE z-index (CodeMirror's below-text layers
   all do). A negative-z child only paints above its ancestor's background
   when that ancestor is a stacking context — isolate the scroller so the
   boxes can never fall behind the page ground. */
${d}.cm-scroller { isolation: isolate; }
${d}.cm-fm-box {
  position: absolute;
  box-sizing: border-box;
  pointer-events: none;
  /* The structural classes carry flow margins; an absolutely positioned box
     must not let them shift it off its measured rectangle. Important, because
     the retargeted theme rules land later in the sheet. */
  margin: 0 !important;
}
/* A collapsed widget's render carries the preview's own block margins
   (--fm-mt/--fm-mb, declared by each block's rule in the structure sheet).
   In the editor the blank source line beside the block IS the gap (the
   rhythm rules above), so the widget keeps none of them: its first CONTENT
   child (the child after the peer layer, or after the page seam and the
   "continues" flag that stand before it when the block opens a page or
   runs past one) takes only --fm-gap-top, the collapsed gap of a block with
   no blank line above it, and its last child no margin at all. The box is
   the same wherever the block stands, seam or no seam: the page layout
   takes every block's box from the height map, and a seam that changed the
   box would make the layout that placed it find another height and move it
   away, then back, every frame (the flicker of 2026-09-10). Print keeps a
   block's whole top margin at the top of a page: the SEAM carries it there
   as its padding-bottom (pageBoxPlugin writes it), so the page reads as
   print's and the block's box does not change. */
${d}.fm-live-region > .fm-peer-layer + :not(.fm-page-gutter, .fm-page-split),
${d}.fm-live-region > .fm-page-gutter--inner + :not(.fm-page-split),
${d}.fm-live-region > .fm-page-split + * { margin-top: var(--fm-gap-top, 0px) !important; }
${d}.fm-live-region > *:last-child { margin-bottom: 0 !important; }
/* A leaf rendered by its own widget (contents, a page break marker) is one
   block too: the same clamp. */
${d}.cm-fm-leaf > :first-child { margin-top: var(--fm-gap-top, 0px) !important; }
${d}.cm-fm-leaf > :last-child { margin-bottom: 0 !important; }
/* A fenced code block as print's pre: the fence lines are the pre's 0.9em
   padding rows (their text a small label), the code lines its rows at the
   body's line height with the code in an inline span at print's 0.9em
   monospace (pre > code), unwrapped as print's overflow-x: auto leaves
   them. */
${d}.cm-line.cm-fm-code-fence {
  font-size: 0.7em; line-height: calc(0.9em / 0.7); color: var(--fm-ink-muted);
  background: var(--fm-surface-alt); padding-left: calc(1.1em / 0.7); padding-right: calc(1.1em / 0.7);
  white-space: pre; overflow: hidden;
}
${d}.cm-line.cm-fm-code-open { border-radius: var(--fm-radius) var(--fm-radius) 0 0; }
${d}.cm-line.cm-fm-code-close { border-radius: 0 0 var(--fm-radius) var(--fm-radius); }
${d}.cm-line.cm-fm-code-line {
  background: var(--fm-surface-alt); padding-left: 1.1em; padding-right: 1.1em;
  white-space: pre; overflow: hidden;
}
${d}.cm-fm-codetext { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 0.9em; }
/* A thematic break is print's hr: its margins are the blank lines' beside
   it (the rhythm); the widget's box is the rule alone, with a click target
   around it that takes no room (negative margins against its padding). */
${d}.cm-fm-hr { padding: 12px 0; margin: -12px 0; }
${d}.cm-fm-hr > hr { margin-top: 0; margin-bottom: 0; }
/* The contents block's entries carry their page numbers in the editor as
   in print (pageBoxPlugin writes data-fm-page from the page layout, where
   print uses target-counter), laid out the same way. */
${d}.cm-fm-leaf .fm-toc__item a { display: flex; justify-content: space-between; align-items: baseline; gap: 1em; }
${d}.cm-fm-leaf .fm-toc__item a[data-fm-page]::after {
  content: attr(data-fm-page); color: var(--fm-ink-muted); font-variant-numeric: tabular-nums;
}
/* A cover that fills its page ends it: the sheet is its box, and its
   bottom margin would stand the page box that much over the sheet. */
${d}.fm-live-region > .fm-cover.fm-cover--fill { margin-top: 0 !important; margin-bottom: 0 !important; }
/* The blank source line after a filling cover has no page to stand on
   (the cover is the whole sheet): a line of no height. */
${d}.fm-live-region:has(> .fm-cover.fm-cover--fill) + .cm-line.cm-fm-blank { height: 0; padding: 0 !important; line-height: 0; overflow: hidden; }
/* The page break marker takes no room, as in print: the labelled rule is
   laid over the foot of the page it ends. */
${d}.cm-fm-leaf.cm-fm-leaf--marker { position: relative; height: 0; }
${d}.cm-fm-leaf--marker > .fm-pagebreak.fm-pagebreak--editor { position: absolute; top: 0; left: 0; right: 0; margin: 0 !important; }
/* The seam and the flag inside a widget are chrome, not the block: no
   margin of their own. */
${d}.fm-live-region > .fm-page-gutter--inner, ${d}.fm-live-region > .fm-page-split { margin-top: 0 !important; }
/* The peer layer (carets, presence) sits first in every widget and covers
   it; it is not content, so the clamp above addresses the child after it. */
${d}.fm-peer-layer {
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: 4;
}
/* GAP above the box is page-side; the extra 8px is interior headroom so the
   title clears the box's own top border (the box starts at +GAP exactly). */
${d}.cm-fm-chrome-open { padding-top: ${
    FM_BOX_GAP + 8
  }px; padding-bottom: 0.2rem; }
${d}.cm-fm-chrome-cap {
  height: ${FM_BOX_PAD_BOTTOM}px;
  padding-bottom: ${FM_BOX_GAP}px;
  box-sizing: content-box;
}
/* Chrome widgets replace the fence lines entirely: the block's real header
   (title bar, kicker) on the block's own ground, and a thin end cap. The
   syntax never shows in Edit mode — attrs are toolbar territory. */
${d}.cm-fm-chrome { cursor: pointer; }
/* An in-place text editor keeps its element's rendered box; the dotted
   underline marks the editable surface, as on the labels. */
${d}.cm-fm-text-edit { cursor: text; }
${d}.cm-fm-text-edit:hover { text-decoration: underline dotted; text-underline-offset: 3px; }
${d}.cm-fm-text-edit:focus { outline: 1px dashed var(--fm-accent-text); outline-offset: 2px; text-decoration: none; }
/* No ring on the active region: blocks look exactly as View renders them even
   with the caret inside (the class still drives ghost placeholders). */
/* Click-to-edit labels in chrome: a text cursor and a quiet dotted underline
   on hover say "this is editable"; an empty label shows its placeholder so a
   cleared title can always be brought back. */
${d}.cm-fm-attr { cursor: text; }
${d}.cm-fm-attr:hover { text-decoration: underline dotted; text-underline-offset: 3px; }
${d}.cm-fm-attr:focus {
  outline: none;
  text-decoration: underline dotted;
  text-underline-offset: 3px;
}
${d}.cm-fm-attr:empty::before {
  content: attr(data-placeholder);
  color: var(--fm-ink-muted);
  font-style: italic;
}
/* The centred cover draws its sub's bar with ::before, which outranks the
   rule above: an empty sub's placeholder goes under the bar instead. */
${d}.fm-cover.fm-cover--centered .fm-dek.cm-fm-attr:empty::after {
  content: attr(data-placeholder);
  color: var(--fm-ink-muted);
  font-style: italic;
}
/* ── Page boxes ─────────────────────────────────────────────────────────── */
/* The paginator says where each printed page starts; the editor draws the
   seam there: the ending page's running footer, then a strip of app chrome
   running edge to edge of the sheet (the bleed vars), then the next page
   begins. Inside a rendered block the same element is injected before the
   child that starts the page; between plain lines it is a block widget. */
${d}.fm-page-gutter {
  display: block;
  /* No block margins: the seam's padding-top is the page filler, measured
     exactly (pageBoxPlugin), so nothing else may add to the page's height. */
  margin: 0 var(--fm-bleed-margin);
  padding: 0;
  font-family: var(--fm-font-body);
  font-weight: 400;
  font-style: normal;
  text-transform: none;
  letter-spacing: 0;
  white-space: normal;
  pointer-events: none;
  user-select: none;
}
/* The printed page's bottom margin (--fm-page-margin: 18mm at the sheet's
   scale, set by the host), with the running footer sitting in it as the
   PDF's margin box does. A page's content area is the sheet less its top
   and bottom margins, exactly as in print, so the editor and the paginator
   agree on what fits on a page. */
${d}.fm-page-gutter__foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1em;
  box-sizing: border-box;
  height: var(--fm-page-margin, 77px);
  padding: 0 var(--fm-bleed-pad);
  /* Print's margin boxes: 8.5pt in the body face at the document's own
     line height (inherited, as the margin box inherits it), centred in
     the margin (report_fastr_paged.ts). */
  font-size: 8.5pt;
  color: var(--fm-ink-muted);
  font-variant-numeric: tabular-nums;
}
/* The gap between two sheets: the app's own ground, the same colour as the
   pane either side of it, so it reads as the pane showing between two sheets
   (in dark mode too). The sheets' cut edges are the same hairline as their
   side edges (the scroller's), in the app's border colour; no shadow, which
   tinted the gap darker than the pane beside it. */
${d}.fm-page-gutter__band {
  display: block;
  height: 30px;
  background: var(--forge-surface-2, #f2f2f2);
  box-shadow:
    inset 0 1px 0 var(--forge-surface-3, #d9d9d9),
    inset 0 -1px 0 var(--forge-surface-3, #d9d9d9);
}
/* The next page's top margin. Before the document's first line too, when
   page 1 is not a cover (a cover has no margins). */
${d}.fm-page-gutter__head {
  display: block;
  height: var(--fm-page-margin, 77px);
}
/* The running header (FastrPageFurniture), centred in the top margin as
   print's @top-center box sets it, in the footer's type. */
${d}.fm-page-gutter__head:has(> .fm-page-gutter__header) {
  display: flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  padding: 0 var(--fm-bleed-pad);
  font-size: 8.5pt;
  color: var(--fm-ink-muted);
}
${d}.fm-page-gutter__header { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
/* The footer's rule, placed in px by the editor (print's geometry). */
${d}.fm-page-gutter__foot { position: relative; }
${d}.fm-page-gutter__rule { position: absolute; pointer-events: none; }
${d}.cm-fm-page-head { display: block; }
/* A seam INSIDE a rendered block (a callout, band or steps block that
   continues on the next page, or one that opens a page): centred on the
   block's content box, which sits centred on the sheet, and as wide as the
   sheet, painted with the DOCUMENT's ground (--fm-page-ground, the tone or
   colour the :::report line sets, put on the scroller by the editor's
   ground plugin; the theme's page colour when there is none) so the
   block's box visibly stops above it and resumes below, as print draws
   it. It must not read as one of the block's children: no padding, border,
   counter or generated number. */
${d}.fm-page-gutter--inner:not(.fm-page-gutter--cell), ${d}.fm-page-gutter--cell .fm-page-gutter__sheet {
  position: relative;
  left: 50%;
  width: var(--fm-sheet, 794px);
  /* The estimate; pageBoxPlugin measures the strip against the sheet and
     writes the exact margin and width inline (a block's own left border
     puts its content box off centre). */
  margin: 0 0 0 calc(-0.5 * var(--fm-sheet, 794px));
}
/* Inside a table the seam is a row of its own (seamRow): the cell carries
   the padding and the ground, its strip reaches the sheet from a box with
   no intrinsic inline size, so the table's columns are not widened. */
${d}tr.fm-page-gutter-row { border: 0 !important; background: none !important; }
/* A table's header rows repeated after an in-table seam (the host retargets
   the theme's thead th rules onto them): inert copies. */
${d}tr.fm-page-gutter-repeat { pointer-events: none; user-select: none; }
${d}td.fm-page-gutter--cell {
  /* A cell, whatever the seam's own display; no margins on a cell. It is
     only as wide as the table, so it takes no sheet edges: the scroller's
     show beside the table. */
  box-shadow: none !important;
  display: table-cell;
  margin: 0;
  padding-top: 0;
  padding-bottom: 0;
  vertical-align: top;
  height: auto;
}
${d}.fm-page-gutter--cell > .fm-page-gutter__contain { contain: inline-size; }
${d}.fm-page-gutter--inner {
  padding-left: 0 !important;
  padding-right: 0 !important;
  border: 0 !important;
  border-radius: 0 !important;
  /* The block's own shadow never, but the SHEET's side edges (the scroller's
     inset hairlines, which this strip paints over). */
  box-shadow: inset 1px 0 0 var(--forge-surface-3, #d9d9d9),
    inset -1px 0 0 var(--forge-surface-3, #d9d9d9) !important;
  background: var(--fm-page-ground, var(--fm-page));
  color: var(--fm-ink-muted);
  counter-increment: none !important;
  z-index: 1;
}
${d}.fm-page-gutter--inner::before, ${d}.fm-page-gutter--inner::after { content: none !important; }
/* A seam INSIDE a wrapped line, before the row that opens the page (a
   paragraph running on: PageRowSeamWidget). A float whose margin box is as
   wide as the line box never fits beside text, so it is set down between
   two rows and the paragraph wraps exactly as it would without it. */
${d}.cm-line > .fm-page-gutter.fm-page-gutter--row {
  float: left;
  clear: both;
  box-sizing: border-box;
  width: calc(100% + 2 * var(--fm-bleed-pad));
  margin: 0 var(--fm-bleed-margin);
  text-indent: 0;
  line-height: var(--fm-body-leading, 1.55);
}
/* Between plain lines the gutter is a block widget: no line box of its own,
   the same seam geometry as inside a block. After the last line, the last
   page's foot and filler. */
${d}.cm-fm-page-gutter, ${d}.cm-fm-page-end { display: block; }
/* A :::pagebreak line: invisible on the page, a labelled rule in the editor
   so the author can see where they forced a break (and delete it). */
${d}.fm-pagebreak.fm-pagebreak--editor {
  display: flex;
  align-items: center;
  gap: 0.8em;
  height: auto;
  margin: 0.6em 0;
  overflow: visible;
  color: var(--fm-ink-muted);
  font-family: var(--fm-font-body);
  font-size: 0.7em;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  cursor: pointer;
}
${d}.fm-pagebreak.fm-pagebreak--editor::before, ${d}.fm-pagebreak.fm-pagebreak--editor::after {
  content: "";
  flex: 1;
  border-top: 1px dashed var(--fm-ink-muted);
}
/* A logos row with nothing in it yet: a dashed slot the author clicks to
   choose the logos (the widget adds the label). Border-box, so the slot is
   print's box to the pixel. */
${d}.fm-cover__head > .fm-logos--empty { visibility: visible; }
${d}.fm-logos--empty {
  justify-content: center;
  border: 1px dashed var(--fm-ink-muted);
  border-radius: var(--fm-radius);
  box-sizing: border-box;
  color: var(--fm-ink-muted);
  font-family: var(--fm-font-body);
  cursor: pointer;
}
${d}.fm-logos__empty {
  font-size: 0.8em;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
/* A cover's logos open the cover's Logos menu. An empty row there shows
   its slot only while the cover is being edited (the widget marks it
   quiet otherwise: print's box, nothing drawn), and an active cover's empty
   positions are ghost slots to press for logos. */
${d}.fm-cover .fm-logos { cursor: pointer; }
${d}.fm-logos--quiet { border-color: transparent; }
${d}.fm-cover__head > .fm-logos--quiet { visibility: hidden; }
/* Outside a head a ghost needs a width of its own; in a head it takes the
   layout's slot (a bulletin's side of the lines, a letterhead's row). */
${d}.fm-cover > .fm-logos--ghost:not(.fm-logos--at-bottom) { min-width: 12em; }
/* On a banner's band, in the band's own ink. */
${d}.fm-cover--banner > .fm-cover__head > .fm-logos--empty:not(.fm-logos--quiet) {
  color: inherit;
  border-color: currentColor;
  opacity: 0.75;
}
/* A block the paginator had to split because it is taller than a page: a
   chip laid over the block's top corner, out of the flow, so the block's
   box is print's box and the layout that placed the seam is not moved by
   its own flag. */
${d}.fm-live-region--split { position: relative; }
${d}.fm-page-split {
  position: absolute;
  top: 0.4em;
  right: 0.4em;
  z-index: 3;
  margin: 0;
  padding: 0.15em 0.6em;
  border-radius: 999px;
  background: var(--fm-warning, #b45309);
  color: #ffffff;
  font-family: var(--fm-font-body);
  font-size: 0.68em;
  font-weight: 600;
  letter-spacing: 0.02em;
  text-transform: none;
  pointer-events: none;
  user-select: none;
}
${d}.cm-line.cm-fm-split { box-shadow: inset 3px 0 0 var(--fm-warning, #b45309); }
/* The document is the ground; the code-editor affordances step back. */
${d}.cm-cursor, ${d}.cm-dropCursor { border-left-color: var(--fm-ink); }
${d}.cm-activeLine { background: transparent; }
${d}.cm-content ::selection { background: color-mix(in srgb, var(--fm-accent) 25%, transparent); }
${d}.cm-selectionBackground { background: color-mix(in srgb, var(--fm-accent) 25%, transparent) !important; }`;
}
