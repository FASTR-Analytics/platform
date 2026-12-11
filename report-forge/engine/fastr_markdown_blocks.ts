// ⚠️  SYNCED FROM report-forge (github.com/NicholasWillmott/report-forge)
// ⚠️  DO NOT EDIT HERE - changes are overwritten on the next sync.
//     Edit the report-forge repo, then run its ./sync.

// =============================================================================
// FASTR Markdown container blocks — the pure syntax layer behind the format's
// `:::` blocks. No markdown-it and no DOM here, so the markdown-it block rule
// (report_fastr_markdown.ts), the AI validator and the Deno tests all read one
// definition of the syntax.
//
//   :::callout{kind=warning title="Data caveat"}   … :::
//   :::tiles{cols=3}  :::card{title="ANC4"} … :::  :::
//   :::stat{value="64%" label="ANC4" delta="+3pp" dir=up}      ← leaf, no close
//   :::columns{cols=2}  :::col{span=2} … :::      :::
//   :::quote{cite="Dr N. Kamara"} … :::
//   :::pagebreak                                    ← leaf, ends the printed page
//   :::logos{src="image:<id> image:<id>" align=center size=m} ← leaf, a logo row (size xs…xl)
//
// A container's design lives entirely in the theme stylesheet (report_fastr_css.ts)
// — the body never carries CSS, which is what makes the format hand-editable and
// the theme swappable after creation.
// =============================================================================

import { escapeReportHtml } from "./embeds.ts";
import {
  FASTR_GROUNDS,
  type FastrGround,
  hexLuminance,
} from "./report_fastr_themes.ts";
import {
  FASTR_ICONS,
  FASTR_PAGE_LAYOUTS,
  type FastrPageTemplate,
  fastrPageTemplate,
  type FastrTemplateSlot,
  isFastrIcon,
} from "./fastr_page_templates.ts";

export const FASTR_BLOCK_NAMES = [
  "callout",
  "tiles",
  "card",
  "stat",
  "columns",
  "col",
  "quote",
  "band",
  "cover",
  "steps",
  "contents",
  "pagebreak",
  "logos",
  "report",
  "page",
  "slot",
  "signoff",
  "signer",
] as const;
export type FastrBlockName = (typeof FASTR_BLOCK_NAMES)[number];

// Leaf blocks are written as ONE line and take no closing fence — a stat is its
// attributes, and `report` is the document header, so demanding a `:::` after
// either is pure friction.
export const FASTR_LEAF_BLOCK_NAMES: readonly string[] = [
  "stat",
  "contents",
  "pagebreak",
  "logos",
  "report",
];

// `break=before|after` on any block: the printed page ends before or after it.
// The paged stylesheet reads the data attribute; on screen it does nothing.
// Legacy: neither the toolbar nor the AI brief offers it any more (a page
// break is the `:::pagebreak` leaf), but documents that carry it still print
// as they did.
export const FASTR_BREAK_MODES = ["before", "after"] as const;
export type FastrBreakMode = (typeof FASTR_BREAK_MODES)[number];

export function isFastrBlockName(name: string): name is FastrBlockName {
  return (FASTR_BLOCK_NAMES as readonly string[]).includes(name);
}

export function isFastrLeafBlock(name: string): boolean {
  return FASTR_LEAF_BLOCK_NAMES.includes(name);
}

// ── Fence parsing ────────────────────────────────────────────────────────────

// Bare flags are `true`; everything else is the literal string.
export type FastrContainerAttrs = Record<string, string | true>;

export type FastrContainerFence =
  | {
    kind: "open";
    markerLength: number;
    name: string;
    attrs: FastrContainerAttrs;
  }
  | { kind: "close"; markerLength: number };

// Each whitespace run belongs to the part it precedes, so no two runs can
// trade spaces: three adjacent optional `[ \t]*` backtracked cubically on a
// long run of spaces before a stray `{` (seconds per line).
// A quoted value may hold `}`: a `:::report` footer carries tokens like
// `{Place}`, and the first of them used to end the block, so the whole line
// fell to the paragraph rule and printed as text. The three branches start
// on different characters, so the block still matches in one pass.
const FENCE_RE =
  /^(:{3,})(?:[ \t]*([A-Za-z][A-Za-z0-9-]*))?(?:[ \t]*(\{(?:"[^"]*"|'[^']*'|[^}"'])*\}))?[ \t]*$/;
const ATTR_RE =
  /([A-Za-z_][A-Za-z0-9_-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'}]+)))?/g;

// `{kind=warning title="Data caveat" accent}` → { kind: "warning", title: "Data caveat", accent: true }
export function parseContainerAttrs(raw: string): FastrContainerAttrs {
  const inner = raw.startsWith("{") ? raw.slice(1, -1) : raw;
  const attrs: FastrContainerAttrs = {};
  const re = new RegExp(ATTR_RE.source, "g");
  let m: RegExpExecArray | null;
  while ((m = re.exec(inner)) !== null) {
    if (m[0].length === 0) {
      re.lastIndex++;
      continue;
    }
    const value = m[2] ?? m[3] ?? m[4];
    attrs[m[1].toLowerCase()] = value === undefined ? true : value;
  }
  return attrs;
}

// A `:::` line with no name closes the innermost open container.
export function parseContainerFence(
  line: string,
): FastrContainerFence | undefined {
  const m = FENCE_RE.exec(line.trim());
  if (!m) return undefined;
  const markerLength = m[1].length;
  if (m[2] === undefined) {
    // `:::{…}` with attributes but no name is not a close fence, and not a
    // container either — leave it to the paragraph rule rather than guess.
    return m[3] === undefined ? { kind: "close", markerLength } : undefined;
  }
  return {
    kind: "open",
    markerLength,
    name: m[2].toLowerCase(),
    attrs: m[3] === undefined ? {} : parseContainerAttrs(m[3]),
  };
}

export function isFastrContainerFenceLine(line: string): boolean {
  return parseContainerFence(line) !== undefined;
}

// ── Fence → markup ───────────────────────────────────────────────────────────

export type FastrContainerHtml = {
  tag: string;
  className: string;
  // Inline style — a literal `bg` colour only. A STANDARD property, never a
  // custom property: DOMPurify's style handling is the gate here, and a
  // standard declaration is what it reliably keeps.
  style: string;
  // Pre-escaped extra attributes, e.g. ` data-bg-image="image:<uuid>"`, which
  // the client resolves at materialize time like any other embed.
  extraAttrs: string;
  // Emitted immediately after the opening tag (a callout/card title).
  leadingHtml: string;
  // Emitted immediately before the closing tag (a quote's citation).
  trailingHtml: string;
  // `report` configures the document rather than rendering anything.
  silent: boolean;
};

// Grounds by ROLE, not by colour: a theme is four colours, and the four tones
// are those colours as grounds, so `tone=ink` is deep green-grey in Ministry
// and black in Swiss, and a re-theme keeps every band readable. A tone
// re-scopes the `--fm-ink*`/`--fm-border` tokens on the block, so descendants
// (headings, muted labels, rules) follow. `warm` and `accent` double as the
// meaning grounds (the bad news, the good news): they are the colours the
// callout kinds and stat deltas already carry.
export const FASTR_TONES = ["default", ...FASTR_GROUNDS] as const;
export type FastrTone = (typeof FASTR_TONES)[number];

// The older, longer tone list (muted, solid, dark, the four status names and
// more) folded into the five on 2026-09-09, and `cool` joined them when the
// cool pole went on 2026-09-18: the good news is the accent now, so that is
// where `cool` and `success` land. Bodies written with any of these spellings
// keep rendering, which is what a retired value gets instead of a rewrite of
// every stored body.
const FASTR_TONE_ALIASES: Record<string, FastrTone> = {
  muted: "paper",
  solid: "accent",
  dark: "ink",
  inverse: "ink",
  gradient: "ink",
  danger: "warm",
  warning: "warm",
  cool: "accent",
  success: "accent",
  info: "accent",
};

// The tone a value names, or undefined when it names none: the four and
// `default`, spelt any case, plus the retired spellings.
export function fastrToneOf(value: unknown): FastrTone | undefined {
  if (typeof value !== "string") return undefined;
  const v = value.toLowerCase();
  return (FASTR_TONES as readonly string[]).includes(v)
    ? v as FastrTone
    : FASTR_TONE_ALIASES[v];
}

// A run of blank lines beyond the one that separates blocks is vertical
// SPACE in the document (report_fastr_markdown's fm_spaces), which is what
// Enter means to a person editing. A model writing a report means nothing by
// it: two blank lines after a figure or before a heading are a habit, and
// they became gaps in the printed page. So a body the AI proposes is
// collapsed to single blank lines before it lands, outside code fences, and
// the model's own brief says the same. A person's spacing is never touched.
export function collapseFastrBlankRuns(body: string): string {
  const lines = body.split("\n");
  const out: string[] = [];
  let blank = false;
  for (const { text, inCode } of scanContainerLines(lines)) {
    const isBlank = !inCode && text.trim().length === 0;
    if (isBlank && blank) continue;
    blank = isBlank;
    out.push(text);
  }
  return out.join("\n");
}

// The ground a fence's attributes resolve to, as one of the four, or
// undefined for no ground: `default` means none, the card's historical
// `accent` flag is the accent tone, and an unknown tone degrades to paper,
// the mildest, so the styling visibly took (a defect says what was wrong).
export function fastrSurfaceTone(
  attrs: FastrContainerAttrs,
): FastrTone | undefined {
  const tone = attrText(attrs, "tone");
  const resolved = tone === undefined
    ? (attrs["accent"] !== undefined ? "accent" : undefined)
    : fastrToneOf(tone) ?? "paper";
  return resolved === "default" ? undefined : resolved;
}

// Inline colour roles — `[fell 12 points]{.danger}`. Same principle as the
// tones one level up: the author names a ROLE, the theme owns the colour, so a
// marked phrase survives a re-theme. `fm-mark`, NOT `fm-ink--*`: that prefix
// already belongs to the block-level ink=light|dark override.
export const FASTR_INK_ROLES = [
  "accent",
  "muted",
  "danger",
  "warning",
  "success",
  "info",
] as const;
export type FastrInkRole = (typeof FASTR_INK_ROLES)[number];

export function isFastrInkRole(v: string): v is FastrInkRole {
  return (FASTR_INK_ROLES as readonly string[]).includes(v);
}

export function inkRoleClass(role: FastrInkRole): string {
  return `fm-mark fm-mark--${role}`;
}

// The `{…}` attribute block a `[text]` span can carry: a colour role, a point
// size, an underline, in any combination and order — `{.danger}`,
// `{size=12}`, `{underline}`, `{.danger size=12 underline}`. This is THE
// parser for that block: the renderer, the editor's conceal/island layers and
// the toolbar all call it, so they cannot disagree about what is a mark.
// `undefined` means "not a mark" and the caller leaves the author's text
// literal — exactly how an unknown role behaved before sizes existed.
// Underline is a mark attribute rather than `<u>` because markdown has no
// underline and this way it inherits everything the marks already do.
export type FastrMarkAttrs = {
  role?: FastrInkRole;
  // A literal colour (`color=#c62828`) — the same trade as a literal `bg=`:
  // any colour, at the price of not following a theme switch. The toolbar
  // keeps role and colour mutually exclusive; the parser accepts both so a
  // hand-written mark never turns into literal text over it.
  color?: string;
  // A highlighter stripe behind the phrase (`highlight=#ffe08a`) — the same
  // literal-colour trade as `color=`.
  highlight?: string;
  size?: number;
  underline?: true;
};

export function isEmptyFastrMarkAttrs(a: FastrMarkAttrs): boolean {
  return a.role === undefined && a.color === undefined &&
    a.highlight === undefined && a.size === undefined && a.underline !== true;
}

export function sameFastrMarkAttrs(
  a: FastrMarkAttrs,
  b: FastrMarkAttrs,
): boolean {
  return a.role === b.role && a.color === b.color &&
    a.highlight === b.highlight && a.size === b.size &&
    (a.underline === true) === (b.underline === true);
}

// Points, like a word processor — `size=12` reads as "12pt text". Bounds are
// Google Docs' own (1–400); anything outside is not a mark.
const MARK_SIZE_RE = /^size=(\d{1,3}(?:\.\d)?)$/;

export function parseFastrMarkAttrs(
  inner: string,
): FastrMarkAttrs | undefined {
  const items = inner.trim().split(/\s+/).filter((s) => s.length > 0);
  if (items.length === 0) return undefined;
  const out: FastrMarkAttrs = {};
  for (const item of items) {
    if (item.startsWith(".")) {
      const role = item.slice(1);
      if (out.role !== undefined || !isFastrInkRole(role)) return undefined;
      out.role = role;
      continue;
    }
    if (item === "underline") {
      if (out.underline !== undefined) return undefined;
      out.underline = true;
      continue;
    }
    if (item.startsWith("highlight=")) {
      const hl = safeCssColor(item.slice("highlight=".length));
      if (hl === undefined || out.highlight !== undefined) return undefined;
      out.highlight = hl;
      continue;
    }
    if (item.startsWith("color=")) {
      // safeCssColor is the one gate for colours in a style attribute; the
      // item has no whitespace by construction, so rgb() with spaces is not
      // writable here — hex and named colours are the form the toolbar writes.
      const color = safeCssColor(item.slice("color=".length));
      if (color === undefined || out.color !== undefined) return undefined;
      out.color = color;
      continue;
    }
    const m = MARK_SIZE_RE.exec(item);
    if (!m || out.size !== undefined) return undefined;
    const size = Number(m[1]);
    if (size < 1 || size > 400) return undefined;
    out.size = size;
  }
  return out;
}

// Canonical form, role first: `{.danger size=12 underline}`. Empty attrs are
// the caller's cue to unwrap the mark entirely, never to write `{}`.
export function serializeFastrMarkAttrs(attrs: FastrMarkAttrs): string {
  const parts: string[] = [];
  if (attrs.role !== undefined) parts.push(`.${attrs.role}`);
  if (attrs.color !== undefined) parts.push(`color=${attrs.color}`);
  if (attrs.highlight !== undefined) parts.push(`highlight=${attrs.highlight}`);
  if (attrs.size !== undefined) parts.push(`size=${attrs.size}`);
  if (attrs.underline === true) parts.push("underline");
  return `{${parts.join(" ")}}`;
}

// `fm-mark--u` rides along with the inline style: the editor surface strips
// text-decoration from marks with !important (the highlighter underlines
// bracketed text), so the underline needs a class the sheet can re-assert
// at the same strength.
export function fastrMarkClass(attrs: FastrMarkAttrs): string {
  const base = attrs.role !== undefined ? inkRoleClass(attrs.role) : "fm-mark";
  const classes = [base];
  if (attrs.underline === true) classes.push("fm-mark--u");
  // The stripe needs padding and a radius, which only a class can carry.
  if (attrs.highlight !== undefined) classes.push("fm-mark--hl");
  return classes.join(" ");
}

// The colour passed safeCssColor, the size is a validated number and
// underline a fixed declaration, so the style cannot smuggle anything.
export function fastrMarkStyle(attrs: FastrMarkAttrs): string {
  const parts: string[] = [];
  if (attrs.color !== undefined) parts.push(`color:${attrs.color}`);
  if (attrs.highlight !== undefined) {
    parts.push(`background-color:${attrs.highlight}`);
  }
  if (attrs.size !== undefined) parts.push(`font-size:${attrs.size}pt`);
  if (attrs.underline === true) parts.push("text-decoration:underline");
  return parts.join(";");
}

const INK_MODES = ["light", "dark"] as const;
const OVERLAY_MODES = ["dark", "light", "none"] as const;

// Colour literals only — no `url(`, no `;`, nothing that could smuggle a second
// declaration into the style attribute. DOMPurify would also catch it; this
// keeps the compiled output predictable in the first place.
const HEX_RE = /^#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const FUNC_COLOR_RE = /^(?:rgba?|hsla?)\(\s*[0-9a-z.,%/\s]+\)$/i;
// A curated list, NOT any bare word: `background=muted` is a tone name, and
// letting it through as a CSS colour emitted `background-color: muted` — an
// invalid declaration that silently painted nothing.
const NAMED_COLORS = new Set([
  "transparent",
  "white",
  "black",
  "silver",
  "gray",
  "grey",
  "red",
  "maroon",
  "orange",
  "yellow",
  "olive",
  "lime",
  "green",
  "teal",
  "aqua",
  "cyan",
  "blue",
  "navy",
  "purple",
  "fuchsia",
  "magenta",
  "pink",
  "brown",
  "beige",
  "ivory",
  "gold",
  "indigo",
  "violet",
  "khaki",
  "salmon",
  "tan",
  "turquoise",
  "crimson",
]);

export function safeCssColor(v: string): string | undefined {
  const t = v.trim();
  return HEX_RE.test(t) || FUNC_COLOR_RE.test(t) ||
      NAMED_COLORS.has(t.toLowerCase())
    ? t
    : undefined;
}

// Gradients are the one thing html reports could paint that a tone cannot.
// Allowed conservatively: the gradient functions only, a character set that
// cannot express a second declaration, balanced parens, and an explicit ban on
// the CSS functions that fetch or indirect (url/var/image/element/attr).
const GRADIENT_RE =
  /^(?:repeating-)?(?:linear|radial|conic)-gradient\((.*)\)$/i;
const GRADIENT_CHARS_RE = /^[0-9a-z#%.,()/\s+-]*$/i;
const GRADIENT_BANNED_RE = /\b(?:url|var|image|element|attr|expression)\s*\(/i;
const GRADIENT_MAX = 400;

function parensBalanced(v: string): boolean {
  let depth = 0;
  for (const ch of v) {
    if (ch === "(") depth++;
    else if (ch === ")" && --depth < 0) return false;
  }
  return depth === 0;
}

export function safeCssGradient(v: string): string | undefined {
  const t = v.trim();
  if (t.length > GRADIENT_MAX) return undefined;
  const m = GRADIENT_RE.exec(t);
  if (!m) return undefined;
  const inner = m[1];
  return GRADIENT_CHARS_RE.test(inner) && !GRADIENT_BANNED_RE.test(inner) &&
      parensBalanced(inner)
    ? t
    : undefined;
}

// A colour or a gradient, with the CSS property each one needs.
export function safeCssBackground(
  v: string,
): { property: "background-color" | "background"; value: string } | undefined {
  const color = safeCssColor(v);
  if (color !== undefined) {
    return { property: "background-color", value: color };
  }
  const gradient = safeCssGradient(v);
  return gradient === undefined
    ? undefined
    : { property: "background", value: gradient };
}

const EMBED_BG_RE = /^image:([A-Za-z0-9_-]+)$/;

function parseColorChannels(
  v: string,
): { r: number; g: number; b: number } | undefined {
  const t = v.trim();
  if (HEX_RE.test(t)) {
    const h = t.slice(1);
    const full = h.length <= 4
      ? h.slice(0, 3).split("").map((c) => c + c).join("")
      : h.slice(0, 6);
    return {
      r: parseInt(full.slice(0, 2), 16),
      g: parseInt(full.slice(2, 4), 16),
      b: parseInt(full.slice(4, 6), 16),
    };
  }
  const m = /^rgba?\(([^)]+)\)$/i.exec(t);
  if (!m) return undefined;
  const parts = m[1].split(/[,\s/]+/).filter((x) => x.length > 0).map(
    rgbChannel,
  );
  if (parts.length < 3 || parts.some((x) => Number.isNaN(x))) return undefined;
  return { r: parts[0], g: parts[1], b: parts[2] };
}

// One rgb() channel on the 0-255 scale: `100%` is 255, not 100.
export function rgbChannel(raw: string): number {
  const n = parseFloat(raw);
  return raw.trim().endsWith("%") ? (n * 255) / 100 : n;
}

// Exported for the stylesheet builder, which has to decide at build time
// whether a theme's accent can serve as TEXT on that theme's own surface.
export function cssColorLuminance(v: string): number | undefined {
  return luminanceOf(v);
}

function luminanceOf(v: string): number | undefined {
  const c = parseColorChannels(v);
  return c === undefined
    ? undefined
    : (0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b) / 255;
}

// Same threshold as the figure ground detection, so a band's chart ink and its
// text ink agree about whether the ground is dark.
export function isDarkCssColor(v: string): boolean | undefined {
  const l = luminanceOf(v);
  return l === undefined ? undefined : l < 0.45;
}

const COLOR_STOP_RE = /#[0-9a-f]{3,8}\b|rgba?\([^)]*\)/gi;

// A gradient is judged by the MEAN of its colour stops, not its first: text
// sits across the whole sweep, and a dark-to-light fade reads either way from
// one end. `ink=` overrides when the author knows better.
export function isDarkCssBackground(v: string): boolean | undefined {
  const flat = isDarkCssColor(v);
  if (flat !== undefined) return flat;
  if (safeCssGradient(v) === undefined) return undefined;
  const stops = [...v.matchAll(COLOR_STOP_RE)]
    .map((m) => luminanceOf(m[0]))
    .filter((l): l is number => l !== undefined);
  if (stops.length === 0) return undefined;
  return stops.reduce((a, b) => a + b, 0) / stops.length < 0.45;
}

export type FastrSurface = {
  classes: string[];
  style: string;
  extraAttrs: string;
};

// `tone` / `bg` / `ink` / `overlay` — understood by every block AND by the
// document header, so they are resolved in one place.
export function surfaceFor(attrs: FastrContainerAttrs): FastrSurface {
  const classes: string[] = [];
  let style = "";
  let extraAttrs = "";

  const tone = fastrSurfaceTone(attrs);
  if (tone !== undefined) classes.push(`fm-tone fm-tone--${tone}`);

  // A literal background wins over the tone — and stops following the theme,
  // which is the documented trade of using it.
  const bg = attrText(attrs, "bg");
  let bgIsImage = false;
  let bgIsDark: boolean | undefined;
  if (bg !== undefined) {
    const embed = EMBED_BG_RE.exec(bg.trim());
    if (embed) {
      bgIsImage = true;
      classes.push("fm-has-bgimage");
      // The loose `referencedReportEmbedIds(body, "any")` prune scan reads the
      // BODY text, so the source `bg=image:<id>` is what keeps the asset alive.
      extraAttrs += ` data-bg-image="${escapeReportHtml(bg.trim())}"`;
    } else {
      const background = safeCssBackground(bg);
      if (background !== undefined) {
        style = `${background.property}: ${background.value}`;
        classes.push("fm-has-bg");
        bgIsDark = isDarkCssBackground(background.value);
      }
    }
  }

  // Ink follows the ground: explicit `ink=` wins, then a literal colour's own
  // luminance, then the assumption that a photo needs light text.
  const inkAttr = attrText(attrs, "ink")?.toLowerCase();
  const ink = (INK_MODES as readonly string[]).includes(inkAttr ?? "")
    ? inkAttr
    : bgIsImage
    ? "light"
    : bgIsDark === undefined
    ? undefined
    : bgIsDark
    ? "light"
    : "dark";
  if (ink !== undefined) classes.push(`fm-ink--${ink}`);

  if (bgIsImage) {
    const overlayAttr = attrText(attrs, "overlay")?.toLowerCase();
    const overlay = (OVERLAY_MODES as readonly string[]).includes(
        overlayAttr ?? "",
      )
      ? overlayAttr!
      : "dark";
    if (overlay !== "none") classes.push(`fm-overlay fm-overlay--${overlay}`);
  }

  return { classes, style, extraAttrs };
}

const DOC_WIDTHS = ["normal", "wide", "full"] as const;

// ── Print setup (`:::report`) ────────────────────────────────────────────────

export const FASTR_PAGE_SIZES = ["a4", "letter", "legal"] as const;
export type FastrPageSize = (typeof FASTR_PAGE_SIZES)[number];
export const FASTR_PAGE_ORIENTATIONS = ["portrait", "landscape"] as const;
export type FastrPageOrientation = (typeof FASTR_PAGE_ORIENTATIONS)[number];
export const FASTR_PAGE_MARGINS = ["narrow", "normal", "wide"] as const;
export type FastrPageMargin = (typeof FASTR_PAGE_MARGINS)[number];

export type FastrPageSetup = {
  size: FastrPageSize;
  orientation: FastrPageOrientation;
  margin: FastrPageMargin;
  // What every page carries in its margins (FastrPageFurniture). Absent:
  // the plain running footer and nothing else.
  furniture?: FastrPageFurniture;
};

// ── Page furniture ───────────────────────────────────────────────────────────
// What a bulletin prints in every page's margins, from the `:::report` header:
//
//   :::report{header="BULLETIN · SNIS · N° 04" footer="DPS Mamou"
//             footerrule="#ce1126 #fcd116 #009460" frame=double}
//
//   header       a line centred in the top margin
//   footer       replaces the document's title at the left of the running
//                footer; `footer=none` leaves the page number alone
//   pagenumbers  `none` prints no page number (with `footer=none`, the
//                foot of the page is empty)
//   footerrule   a stripe of one to four colours (literal colours or tone
//                names) across the foot of the page, the column's width
//   frame        a border round the page, inset in its margins: line, double
//                (a heavy line and a hairline inside it), bold, heavy (a
//                broad band and a fine line inside it), or mat (the sheet's
//                edge a broad band of colour round a white page, a
//                statistical book's look);
//                `framecolor=` a tone or a colour, the accent by default; a
//                second colour (`framecolor="#000080 #0070c0"`) is the
//                inner line's
//
// All of it stands in the margins, so no block's box moves and the editor's
// pages and print's stay the same. A filling cover keeps the frame (it is
// the sheet's, not the margin's) and drops the rest, as it drops the footer.
export const FASTR_FRAME_STYLES = [
  "line",
  "double",
  "bold",
  "heavy",
  "mat",
] as const;
export type FastrFrameStyle = (typeof FASTR_FRAME_STYLES)[number];

export type FastrPageFurniture = {
  header: string | undefined;
  // undefined: the document's title, as before; null: nothing.
  footer: string | null | undefined;
  // CSS colours, left to right; empty for none.
  footerRule: string[];
  // False: no page number at the foot (`pagenumbers=none`).
  pageNumbers: boolean;
  // `innerColor`: the inner line's, for a frame of two lines; absent, the
  // frame is one colour.
  frame:
    | { style: FastrFrameStyle; color: string; innerColor?: string }
    | undefined;
};

// A tone name as the colour of its ground, or a literal colour as written.
function furnitureColor(v: string): string | undefined {
  const tone = fastrToneOf(v);
  if (tone !== undefined && tone !== "default") {
    return `var(--fm-${tone}-ground)`;
  }
  return safeCssColor(v);
}

export function fastrPageFurnitureOf(
  attrs: FastrContainerAttrs,
): FastrPageFurniture | undefined {
  const text = (k: string) => {
    const v = attrs[k];
    return typeof v === "string" && v.trim().length > 0
      ? v.replace(/\s+/g, " ").trim()
      : undefined;
  };
  const header = text("header");
  const footerText = text("footer");
  const footer = footerText === "none" ? null : footerText;
  const footerRule = (text("footerrule") ?? "")
    .split(/\s+/)
    .map(furnitureColor)
    .filter((c): c is string => c !== undefined)
    .slice(0, 4);
  const style = attrs["frame"];
  const frameColors = (text("framecolor") ?? "").split(/\s+/)
    .map(furnitureColor);
  const frame = typeof style === "string" &&
      (FASTR_FRAME_STYLES as readonly string[]).includes(style)
    ? {
      style: style as FastrFrameStyle,
      color: frameColors[0] ?? "var(--fm-accent)",
      ...(frameColors[1] === undefined ? {} : { innerColor: frameColors[1] }),
    }
    : undefined;
  const pageNumbers = text("pagenumbers") !== "none";
  if (
    header === undefined && footer === undefined &&
    footerRule.length === 0 && frame === undefined && pageNumbers
  ) return undefined;
  return { header, footer, footerRule, pageNumbers, frame };
}

// Where the frame stands, px, for a page margin of `marginPx`: its inset from
// the sheet's edge and its lines, outermost first, each as the distance in
// from that inset and a width. One table for print and the editor.
export function fastrFrameGeometry(
  style: FastrFrameStyle,
  marginPx: number,
): { inset: number; lines: { at: number; width: number }[] } {
  const inset = Math.round(marginPx * 0.22);
  // A mat runs from the sheet's edge, a third of the margin in, clear of the
  // running header and footer, which stand at the margin's middle.
  if (style === "mat") {
    return {
      inset,
      lines: [{ at: -inset, width: Math.round(marginPx * 0.34) }],
    };
  }
  const lines = style === "line"
    ? [{ at: 0, width: 1 }]
    : style === "bold"
    ? [{ at: 0, width: 4 }]
    : style === "heavy"
    ? [{ at: 0, width: 9 }, { at: 12, width: 2 }]
    : [{ at: 0, width: 3 }, { at: 6, width: 1 }];
  return { inset, lines };
}

// The running footer's rule: its distance up from the sheet's foot and its
// height, px. Under the footer's text, clear of a frame.
export function fastrFooterRuleGeometry(
  marginPx: number,
  frame: FastrFrameStyle | undefined,
): { bottom: number; height: number } {
  const height = 3;
  if (frame === undefined) {
    return { bottom: Math.round(marginPx * 0.3), height };
  }
  const g = fastrFrameGeometry(frame, marginPx);
  const last = g.lines[g.lines.length - 1];
  return { bottom: g.inset + last.at + last.width + 3, height };
}

// The rule's stripes as one gradient, equal widths left to right.
export function fastrFooterRuleCss(colors: string[]): string {
  if (colors.length === 1) return colors[0];
  const step = 100 / colors.length;
  return `linear-gradient(to right, ${
    colors.map((c, i) =>
      `${c} ${(i * step).toFixed(4)}% ${((i + 1) * step).toFixed(4)}%`
    ).join(", ")
  })`;
}

export const FASTR_PAGE_MARGIN_MM: Record<FastrPageMargin, number> = {
  narrow: 10,
  normal: 18,
  wide: 28,
};

// The printed sheet, in mm — what `@page { size }` names. Portrait; the
// orientation swaps the pair (fastrSheetMm).
export const FASTR_PAGE_SIZE_MM: Record<FastrPageSize, [number, number]> = {
  a4: [210, 297],
  letter: [216, 279],
  legal: [216, 356],
};

// The sheet as printed: [width, height] in mm, orientation applied.
// CSS pixels per millimetre (96dpi): the printed sheet's size in px, which
// the editor's page boxes use 1:1 so its lines wrap exactly as print's.
export const FASTR_PX_PER_MM = 96 / 25.4;

export function fastrSheetMm(page: FastrPageSetup): [number, number] {
  const [w, h] = FASTR_PAGE_SIZE_MM[page.size];
  return page.orientation === "landscape" ? [h, w] : [w, h];
}

// The sheet and its margin in CSS px at 96dpi, whole pixels: the editor's
// page boxes and the printed page (report_fastr_paged.ts) share these, so a
// block stands on the same pixel on both. A page ruled in millimetres put
// print's column a third of a pixel wider than the editor's and its area
// half a pixel shorter.
export function fastrSheetPx(page: FastrPageSetup): [number, number] {
  const [w, h] = fastrSheetMm(page);
  return [Math.round(w * FASTR_PX_PER_MM), Math.round(h * FASTR_PX_PER_MM)];
}
export function fastrPageMarginPx(margin: FastrPageMargin): number {
  return Math.round(FASTR_PAGE_MARGIN_MM[margin] * FASTR_PX_PER_MM);
}

// The `@page` rule the .html export carries for the browser's own print
// dialog. The paged PDF (report_fastr_paged.ts) writes its own, richer rule.
export function fastrPageRuleCss(page: FastrPageSetup): string {
  const [width, height] = fastrSheetMm(page);
  return `@page { size: ${width}mm ${height}mm; margin: ${
    FASTR_PAGE_MARGIN_MM[page.margin]
  }mm; }`;
}

export type FastrDocumentSettings = {
  // Classes for <body> — the document ground, ink and column width.
  className: string;
  style: string;
  extraAttrs: string;
  // The printed sheet, and the `@page` rule that expresses it.
  page: FastrPageSetup;
  pageCss: string;
};

// The `:::report{...}` header, read straight from the body so page-level design
// is versioned and diffed with the document rather than living in config.
// First occurrence wins; fences inside code blocks are literal text.
export function readFastrDocumentSettings(body: string): FastrDocumentSettings {
  const defaultPage: FastrPageSetup = {
    size: "a4",
    orientation: "portrait",
    margin: "normal",
  };
  const empty = {
    className: "",
    style: "",
    extraAttrs: "",
    page: defaultPage,
    pageCss: fastrPageRuleCss(defaultPage),
  };
  let codeFence: string | undefined;
  for (const line of body.split("\n")) {
    const trimmed = line.trim();
    if (codeFence !== undefined) {
      if (closesCodeFence(trimmed, codeFence)) codeFence = undefined;
      continue;
    }
    codeFence = codeFenceOpening(trimmed);
    if (codeFence !== undefined) continue;
    const fence = parseContainerFence(line);
    if (fence?.kind !== "open" || fence.name !== "report") continue;
    const attrs = fence.attrs;
    // `background` is the document-level spelling, and it takes EITHER a tone
    // name or a literal colour — resolve which before handing it on, or a tone
    // name reaches the colour path and emits an invalid declaration.
    const background = attrs["background"] ?? attrs["bg"];
    const isTone = fastrToneOf(background) !== undefined;
    const surface = surfaceFor({
      ...attrs,
      ...(isTone
        ? { tone: background as string, bg: "" }
        : background !== undefined
        ? { bg: background }
        : {}),
    });
    const width = oneOf(attrs, "width", DOC_WIDTHS, "normal");
    // `numbering=sections` numbers the TOP-LEVEL headings through a CSS
    // counter — a heading inside a block is not a document section, which is
    // the format's own rule, so nesting one never disturbs the sequence.
    const numbered = oneOf(attrs, "numbering", ["none", "sections"], "none") ===
      "sections";
    // `tables=grid`: every table ruled between its columns and at its sides
    // too. The editor draws each table from its own source, so it reads the
    // root's class (fm-tables-grid); print also stamps each table
    // (fm-table--grid, report_fastr_markdown).
    const gridTables = oneOf(attrs, "tables", ["plain", "grid"], "plain") ===
      "grid";
    const page: FastrPageSetup = {
      size: oneOf(attrs, "pagesize", FASTR_PAGE_SIZES, "a4") as FastrPageSize,
      orientation: oneOf(
        attrs,
        "orientation",
        FASTR_PAGE_ORIENTATIONS,
        "portrait",
      ) as FastrPageOrientation,
      margin: oneOf(
        attrs,
        "margin",
        FASTR_PAGE_MARGINS,
        "normal",
      ) as FastrPageMargin,
    };
    const furniture = fastrPageFurnitureOf(attrs);
    if (furniture !== undefined) page.furniture = furniture;
    return {
      className: [
        "fm-doc",
        `fm-doc--${width}`,
        ...(numbered ? ["fm-doc--numbered"] : []),
        ...(gridTables ? ["fm-tables-grid"] : []),
        ...surface.classes,
      ].join(" "),
      style: surface.style,
      extraAttrs: surface.extraAttrs,
      page,
      pageCss: fastrPageRuleCss(page),
    };
  }
  return empty;
}

// The `:::report{…}` header's attributes, or undefined when the body has none.
// The same walk as readFastrDocumentSettings: the first header wins and a
// fence inside a code block is literal text.
// ── Section bars ─────────────────────────────────────────────────────────────
// `sections=bar` sets the section headings as filled bars; `barcolor=` is
// their fill: a tone name (the bar takes that ground and its type, so a
// re-theme keeps it readable) or a literal hex colour (set in white or
// near-black, whichever reads on it). Absent, or a value neither, the ink,
// as bars have always been. Print and the editor carry a tone as a class
// (fm-secbar--accent, cm-fm-secbar--accent) and a literal as inline style;
// Word shades the paragraph.
export type FastrSectionBar =
  | { kind: "tone"; tone: FastrGround }
  | { kind: "color"; fill: string; ink: string };

const BAR_HEX_RE = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

export function fastrSectionBarOf(
  attrs: FastrContainerAttrs | undefined,
): FastrSectionBar {
  const v = attrs?.["barcolor"];
  const raw = typeof v === "string" ? v.trim() : "";
  const tone = fastrToneOf(raw);
  if (tone !== undefined && tone !== "default") return { kind: "tone", tone };
  if (BAR_HEX_RE.test(raw)) {
    const fill = raw.length === 4
      ? `#${[...raw.slice(1)].map((c) => c + c).join("")}`.toLowerCase()
      : raw.toLowerCase();
    // White or near-black, whichever stands further from the fill in
    // contrast (WCAG's 0.179 crossover).
    const l = hexLuminance(fill) ?? 0;
    return { kind: "color", fill, ink: l > 0.179 ? "#1a1a1a" : "#ffffff" };
  }
  return { kind: "tone", tone: "ink" };
}

// A literal bar as the inline style print and the editor put on it. Standard
// properties only, the ones DOMPurify keeps.
export function fastrSectionBarStyle(
  bar: FastrSectionBar,
): string | undefined {
  return bar.kind === "color"
    ? `background: ${bar.fill}; box-shadow: 0 0 0 0.3em ${bar.fill}; color: ${bar.ink}`
    : undefined;
}

export function fastrReportHeaderAttrs(
  body: string,
): FastrContainerAttrs | undefined {
  for (const { inCode, fence } of scanContainerLines(body.split("\n"))) {
    if (inCode) continue;
    if (fence?.kind === "open" && fence.name === "report") return fence.attrs;
  }
  return undefined;
}

// ── Paragraph alignment ──────────────────────────────────────────────────────
// How a paragraph is aligned; written as a suffix on its last line
// (fastr_paragraph_align.ts). Left is the default and is never written.
export const FASTR_ALIGNS = ["left", "center", "right", "justify"] as const;
export type FastrAlign = (typeof FASTR_ALIGNS)[number];

// ── Figure widths ────────────────────────────────────────────────────────────
// A figure (a `figure:` or `image:` embed on its own line) is as wide as the
// text column unless its author says otherwise, and the SAME size wherever it
// falls in the report. It is never shrunk to fit the room left on a page or
// narrowed to a share of the page's height (both were automatic until
// 2026-10-01, and made one chart a different size from the next depending on
// what stood around it). The author sizes it instead, with `{width=…}`:
//   small   half the column
//   medium  three quarters of it
//   normal  the column; the default, never written to the source
//   full    edge to edge, past the column, as a band does
//   wide    the retired overhang: still accepted and classed, rendered as
//           the column (on a paged sheet an overhang read as a mistake)
// Figures keep their own list rather than sharing DOC_WIDTHS, which is the
// `:::report{width=…}` vocabulary, where small and medium mean nothing.
export const FASTR_FIGURE_WIDTHS = [
  "small",
  "medium",
  "normal",
  "wide",
  "full",
] as const;
export type FastrFigureWidth = (typeof FASTR_FIGURE_WIDTHS)[number];

// The share of the text column a figure takes at each width. One table for
// the stylesheet (--fm-fig-share), the editor's page layout (figureImageBox)
// and the Word export, so the three can never size a figure differently.
export function fastrFigureShare(width: FastrFigureWidth): number {
  return width === "small" ? 0.5 : width === "medium" ? 0.75 : 1;
}

// LOAD-BEARING. The tallest a figure's IMAGE may stand: the page's content
// area less the figure's RESERVE, which is what a section heading over the
// figure and the figure's own chrome (frame, padding, a caption line) take
// on a page they open together. Not a sizing rule: at the column's width
// almost every chart is shorter than this, so it only bites on a figure
// shaped taller than the page (a portrait map, a stack of small multiples),
// which then narrows, centred, to the tallest that still fits. Without it
// such a figure would stand taller than a page, and every block is atomic,
// so it could be placed nowhere; with a cap that left room for the caption
// but not the heading, the heading and its figure could not share a page,
// and print stranded the heading alone on one (2026-10-14).
//
// The reserve is MEASURED in the theme's own sheet at the column's width:
// FASTR_FIGURE_RESERVE_PROBE_HTML laid out as a block, from its top to the
// figure's bottom, the taller of the two probes, rounded up, plus
// FASTR_FIGURE_RESERVE_SLACK_PX. Print's runner (report_fastr_paged.ts,
// releaseOverTall) and the editor (HeightOracle.figureReserve) both measure
// it and write it as FASTR_FIGURE_RESERVE_VAR, which the stylesheet's cap
// reads; the same sheet at the same width gives both the same number.
// Where nothing measures (an .html export in a browser window, the Word
// export) the reserve falls back to the share FASTR_FIGURE_PAGE_CEILING
// leaves.
export const FASTR_FIGURE_PAGE_CEILING = 0.85;
export const FASTR_FIGURE_RESERVE_VAR = "--fm-fig-reserve";
// One line each, in a flow root so the heading's top margin (which print
// keeps at a page's top) counts and the heading's and figure's margins
// collapse between them as they do in the document. An h1 and an h2, the
// section headings. The empty div stands in for the image; it is a flow
// root too, or the caption's top margin would collapse through it (and out
// of a frame with no top padding) where an image would hold it in.
// A document whose figures carry a source line (fastr_figure_captions.ts)
// measures its probe with one too: print's runner asks whether the document
// shows one, the editor whether its figure index found one.
export function fastrFigureReserveProbeHtml(source: boolean): string {
  const line = source ? `<p class="fm-figure__source">X</p>` : "";
  return ["h1", "h2"].map((tag) =>
    `<div data-fm-reserve-probe style="display:flow-root"><${tag} class="fm-top">X</${tag}><figure class="fm-figure"><div style="display:flow-root"></div><figcaption class="fm-figure__caption">X</figcaption>${line}</figure></div>`
  ).join("");
}
export const FASTR_FIGURE_RESERVE_PROBE_HTML = fastrFigureReserveProbeHtml(
  false,
);
// Covers the editor's layout safety (the room it keeps free at every page's
// foot) and a pixel of rounding between the editor's sheet and print's.
export const FASTR_FIGURE_RESERVE_SLACK_PX = 8;

export function figureWidthClass(attrs: FastrContainerAttrs): string {
  const w = oneOf(attrs, "width", FASTR_FIGURE_WIDTHS, "normal");
  return w === "normal" ? "" : ` fm-figure--${w}`;
}

// The width an embed LINE asks for, read from its trailing `{…}` block (the
// one the compiler's fm_figures rule claims). Total: no block, no `width`, or
// a value outside the list all read as the column.
export function fastrFigureWidthOfLine(line: string): FastrFigureWidth {
  const m = /\)\s*(\{[^}]*\})\s*$/.exec(line);
  if (m === null) return "normal";
  return oneOf(
    parseContainerAttrs(m[1].slice(1, -1)),
    "width",
    FASTR_FIGURE_WIDTHS,
    "normal",
  ) as FastrFigureWidth;
}

// The same, from the compiled figure's class list (the Word export reads the
// token stream, where the `{…}` block has already been claimed).
export function fastrFigureWidthOfClass(cls: string): FastrFigureWidth {
  const m = /\bfm-figure--([a-z]+)\b/.exec(cls);
  const w = m?.[1];
  return w !== undefined &&
      (FASTR_FIGURE_WIDTHS as readonly string[]).includes(w)
    ? w as FastrFigureWidth
    : "normal";
}

function attrText(attrs: FastrContainerAttrs, key: string): string | undefined {
  const v = attrs[key];
  return typeof v === "string" && v.length > 0 ? v : undefined;
}

function oneOf(
  attrs: FastrContainerAttrs,
  key: string,
  allowed: readonly string[],
  fallback: string,
): string {
  const v = attrText(attrs, key)?.toLowerCase();
  return v !== undefined && allowed.includes(v) ? v : fallback;
}

function countAttr(
  attrs: FastrContainerAttrs,
  key: string,
  min: number,
  max: number,
  fallback: number,
): number {
  const raw = attrText(attrs, key);
  const n = raw === undefined ? NaN : Number.parseInt(raw, 10);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function titleHtml(
  cls: string,
  text: string | undefined,
  style?: string,
): string {
  return text === undefined
    ? ""
    : `<div class="${cls}"${
      style === undefined ? "" : ` style="${escapeReportHtml(style)}"`
    }>${escapeReportHtml(text)}</div>`;
}

// An official cover's own colours, literal ones, as a bulletin's green cover
// is not its theme's accent:
//   boxcolor=    the title's box (bulletin) or the band (banner)
//   issuecolor=  the issue number: its strip on a bulletin or a banner, its
//                text on a letterhead or a seal. `accent` is the theme's.
//   datecolor=   the date's text
// Unset, the issue takes the box's colour. An older `boxcolor="A B"` gives
// the box A and the issue B. A ground carries the ink that reads on it. Set
// as standard inline declarations (the sanitiser keeps those, not custom
// properties).
export type FastrCoverGround = { bg: string; ink: string };
export type FastrCoverAccents = {
  box: FastrCoverGround | undefined;
  issue: FastrCoverGround | undefined;
  date: string | undefined;
};
// The colour parts each official layout has, in the order the editor offers
// them: a letterhead and a seal have no title box.
export type FastrCoverColorPart = "box" | "issue" | "date";
export function fastrCoverColorParts(
  layout: string | undefined,
): FastrCoverColorPart[] {
  if (layout === "bulletin" || layout === "banner") {
    return ["box", "issue", "date"];
  }
  return isFastrOfficialCover(layout) ? ["issue", "date"] : [];
}
// Layouts whose issue number stands in a strip of colour.
function issueIsStrip(layout: string | undefined): boolean {
  return layout === "bulletin" || layout === "banner";
}
export function fastrCoverAccentsOf(
  attrs: FastrContainerAttrs,
): FastrCoverAccents {
  const colors = (attrText(attrs, "boxcolor") ?? "").split(/\s+/)
    .map((c) => safeCssColor(c))
    .filter((c): c is string => c !== undefined);
  const ground = (bg: string | undefined) =>
    bg === undefined
      ? undefined
      : { bg, ink: isDarkCssColor(bg) === false ? "#1a1a1a" : "#ffffff" };
  const issueAttr = attrText(attrs, "issuecolor")?.trim();
  const issue = issueAttr === undefined
    ? colors[1] ?? colors[0]
    : issueAttr === "accent"
    ? undefined
    : safeCssColor(issueAttr);
  const date = attrText(attrs, "datecolor");
  return {
    box: ground(colors[0]),
    issue: ground(issue),
    date: date === undefined ? undefined : safeCssColor(date),
  };
}
// The issue number's declarations on a cover of `layout`: its strip's
// ground, or (no strip) its text colour.
function fastrCoverIssueStyle(
  layout: string,
  attrs: FastrContainerAttrs,
): string | undefined {
  const issue = fastrCoverAccentsOf(attrs).issue;
  if (issue === undefined) return undefined;
  return issueIsStrip(layout)
    ? fastrCoverAccentStyle(issue)
    : `color: ${issue.bg}`;
}
export function fastrCoverAccentStyle(
  g: { bg: string; ink: string } | undefined,
): string | undefined {
  return g === undefined
    ? undefined
    : `background-color: ${g.bg}; color: ${g.ink}`;
}

// A stat's or a card's `icon=`, drawn by the stylesheet (fm-icon--<name>).
// An unknown name draws nothing; the validator says so.
function iconHtml(attrs: FastrContainerAttrs): string {
  const icon = attrText(attrs, "icon")?.toLowerCase();
  return icon === undefined || !isFastrIcon(icon)
    ? ""
    : `<span class="fm-icon fm-icon--${icon}" aria-hidden="true"></span>`;
}

const CALLOUT_KINDS = ["note", "info", "success", "warning", "danger"] as const;

// The cover compositions the stylesheet knows (`.fm-cover--<layout>`); the
// Insert menu's cover picker and the block segment's Layout control both read
// this list, so a layout cannot exist in one and not the other.
export const FASTR_COVER_LAYOUTS = [
  "classic",
  "centered",
  "poster",
  "spine",
  "frame",
  "split",
  "minimal",
  "block",
  "bulletin",
  "letterhead",
  "seal",
  "banner",
] as const;
export type FastrCoverLayout = (typeof FASTR_COVER_LAYOUTS)[number];
// The OFFICIAL covers: a ministry's title page, its logos and its ministry
// lines part of the cover itself. A `:::logos` line and a paragraph of lines
// (one per line) leading the cover, before its title, are its head
// (`fm-cover__head`, set by the compiler): bulletin a logo each side of the
// centred lines, the title in a filled box; letterhead the logos in a row
// across the top and the lines set left; seal the logos centred over the
// centred lines; banner the head as a coloured band across the top. Each
// carries an issue strip and a date at the foot, and each stands as well
// with no logos or no lines.
export const FASTR_OFFICIAL_COVER_LAYOUTS: readonly FastrCoverLayout[] = [
  "bulletin",
  "letterhead",
  "seal",
  "banner",
];
// Whether a logos row's align= places its logos on a cover of this layout.
// Not where the layout places them itself: a bulletin and a banner put one
// each side of the ministry lines, a seal centres them, and a centred or
// framed cover sets everything on its axis (the row is only as wide as its
// logos). Elsewhere the row runs across the cover. The toolbar offers align
// only where it does something.
const COVER_LOGOS_PLACED = ["bulletin", "banner", "seal", "centered", "frame"];
export function fastrCoverLogosAlign(layout: unknown): boolean {
  return !(typeof layout === "string" && COVER_LOGOS_PLACED.includes(layout));
}
export function isFastrOfficialCover(layout: unknown): boolean {
  return typeof layout === "string" &&
    (FASTR_OFFICIAL_COVER_LAYOUTS as readonly string[]).includes(layout);
}
// A cover is a band at the head of page 1 at its natural height, the report
// continuing below it; `fill=page` makes it a title page of its own, edge to
// edge with no footer (the stylesheets' fm-cover--fill rules).
export const FASTR_COVER_FILLS = ["page"] as const;
export type FastrCoverFill = (typeof FASTR_COVER_FILLS)[number];
const STAT_DIRS = ["up", "down", "flat"] as const;

// The blocks that take a printed page alone: a cover with fill=page (the
// whole sheet, edge to edge) and a page template (the page's content area,
// with its margins and footer). The page layout, the paged sheet and the
// editor ask this, never the attributes themselves.
export type FastrPageFill = "cover" | "template";
export function fastrBlockFillsPage(
  name: string | undefined,
  attrs: FastrContainerAttrs | undefined,
): FastrPageFill | undefined {
  if (name === "page") return "template";
  if (
    name === "cover" &&
    oneOf(attrs ?? {}, "fill", FASTR_COVER_FILLS, "auto") === "page"
  ) return "cover";
  return undefined;
}

// A page template's box is the page's content area less this, in the
// editor's layout and in print alike (fm-tpl's height): it then fits the
// room the editor's layout keeps free at a page's foot, and print's page
// with a pixel of rounding to spare, so it can never push itself over.
export const FASTR_TEMPLATE_SLACK_PX = 8;

// A row of logos: `src` lists them in order, each an entry of the report's
// image registry (an uploaded asset or one of the built-in FASTR logos,
// registered the same way), so every surface resolves a logo exactly as it
// resolves an inline image. The row's HEIGHT is the size's, whatever the
// images turn out to be, so the page layout knows the block's box before a
// logo has loaded.
export const FASTR_LOGO_ALIGNS = ["left", "center", "right", "spread"] as const;
export type FastrLogoAlign = (typeof FASTR_LOGO_ALIGNS)[number];
// Smallest to largest; the row's height, and on an official cover the
// logos' own (report_fastr_css.ts). `m` is the default.
export const FASTR_LOGO_SIZES = ["xs", "s", "m", "l", "xl"] as const;
export type FastrLogoSize = (typeof FASTR_LOGO_SIZES)[number];
// A row's height in body ems, per size: in the body (and in Word), and at
// the head of an official cover, where logos stand larger. The sheet and
// the Word export both read these.
export const FASTR_LOGO_ROW_EM: Record<FastrLogoSize, number> = {
  xs: 1.5,
  s: 2,
  m: 3,
  l: 4.5,
  xl: 6.5,
};
export const FASTR_COVER_LOGO_EM: Record<FastrLogoSize, number> = {
  xs: 2.2,
  s: 3,
  m: 4.5,
  l: 6,
  xl: 8.5,
};
const LOGO_SRC_RE = /^image:[A-Za-z0-9_-]+$/;

// The `src` tokens that name an image, in order. Anything else is dropped
// here and reported by listFastrContainerDefects.
export function fastrLogoSources(attrs: FastrContainerAttrs): string[] {
  return (attrText(attrs, "src") ?? "").split(/\s+/).filter((t) =>
    LOGO_SRC_RE.test(t)
  );
}

// The image ids of a logos fence, in order.
export function fastrLogoImageIds(attrs: FastrContainerAttrs): string[] {
  return fastrLogoSources(attrs).map((t) => t.slice("image:".length));
}

// Set (never written) by the compiler on the logos row of a bulletin's or a
// banner's head: its logos are split either side of the ministry lines.
export const FASTR_LOGO_SIDES_ATTR = "_fm_sides";
// Set (never written) by the compiler on a cover with a bottom logos row.
export const FASTR_COVER_FOOT_ATTR = "_fm_foot";

export function fastrLogoAlign(attrs: FastrContainerAttrs): FastrLogoAlign {
  return oneOf(attrs, "align", FASTR_LOGO_ALIGNS, "left") as FastrLogoAlign;
}

export function fastrLogoSize(attrs: FastrContainerAttrs): FastrLogoSize {
  return oneOf(attrs, "size", FASTR_LOGO_SIZES, "m") as FastrLogoSize;
}

export function fastrLogoSrcAttr(imageIds: readonly string[]): string {
  return imageIds.map((id) => `image:${id}`).join(" ");
}

export function logosSnippet(
  imageIds: readonly string[],
  size?: FastrLogoSize,
): string {
  const z = size === undefined || size === "m" ? "" : ` size=${size}`;
  return `:::logos{src="${fastrLogoSrcAttr(imageIds)}"${z}}`;
}

// ── An official cover's head, in the source ──────────────────────────────
// What the compiler wraps as the head (report_fastr_markdown.ts,
// fm_cover_head): the run straight after an official cover's fence of
// `:::logos` rows, paragraphs and blank lines: the ministry lines, typed on
// the page, and the logos row, which the cover's toolbar sets.
export type FastrCoverHead = {
  // 0-based document lines.
  logosLine: number | undefined;
  logos: FastrContainerAttrs | undefined;
  lines: string[];
  // The span of the lines' paragraphs, inclusive, when there are any.
  linesFrom: number | undefined;
  linesTo: number | undefined;
};

// A line markdown reads as something other than paragraph text (a heading,
// quote, list item, fence, embed, setext rule, block fence): it ends the
// head. One escaped with a backslash is text, and reads back without it.
const COVER_LINE_SYNTAX_RE =
  /^(#{1,6}(\s|$)|>|[-+*](\s|$)|\d{1,9}[.)](\s|$)|```|~~~|!\[|:::|=+\s*$|-+\s*$)/;

export function fastrCoverHeadOf(
  docLines: readonly string[],
  coverLine: number,
): FastrCoverHead {
  const head: FastrCoverHead = {
    logosLine: undefined,
    logos: undefined,
    lines: [],
    linesFrom: undefined,
    linesTo: undefined,
  };
  for (let i = coverLine + 1; i < docLines.length; i++) {
    const raw = docLines[i];
    const text = raw.trim();
    if (text.length === 0) continue;
    const fence = parseContainerFence(text);
    if (fence !== undefined) {
      if (
        fence.kind === "open" && fence.name === "logos" &&
        head.logosLine === undefined && !isFastrBottomLogos(fence.attrs)
      ) {
        head.logosLine = i;
        head.logos = fence.attrs;
        continue;
      }
      break;
    }
    if (COVER_LINE_SYNTAX_RE.test(text)) break;
    head.lines.push(
      text.replace(/\\$/, "").trimEnd()
        .replace(/^\\(?=[^A-Za-z0-9\s])/, "")
        .replace(/^(\d{1,9})\\([.)])/, "$1$2"),
    );
    head.linesFrom ??= i;
    head.linesTo = i;
  }
  return head;
}

// A change to the head as a 0-based line range [from, to) and the lines
// that replace it.
export type FastrLinesEdit = { from: number; to: number; insert: string[] };

// ── A cover's title, in the source ───────────────────────────────────────
// The title is the cover's `# ` line. Emptied on the page, its line goes
// (as any heading in a block does), so a cover without one offers a ghost
// title to type into; the first keystroke writes the line back here.
// Undefined when the cover already has a heading among its own lines.
//
// Where it goes: after the top logos row, and on an official cover after
// the FIRST paragraph of ministry lines too. Not after the whole head: with
// the title gone, the compiler's head run (fm_cover_head) runs on into the
// paragraphs that stood below the title, and only the first one is the
// ministry lines' (coverSnippet writes them as one).
export function fastrCoverTitleEdit(
  docLines: readonly string[],
  coverLine: number,
  title: string,
): FastrLinesEdit | undefined {
  let depth = 0;
  for (let i = coverLine + 1; i < docLines.length; i++) {
    const text = docLines[i].trim();
    const fence = parseContainerFence(text);
    if (fence !== undefined) {
      if (fence.kind === "close") {
        if (depth === 0) break;
        depth--;
      } else if (!isFastrLeafBlock(fence.name)) depth++;
      continue;
    }
    if (depth === 0 && /^#{1,6}(\s|$)/.test(text)) return undefined;
  }
  const open = parseContainerFence(docLines[coverLine]?.trim() ?? "");
  const head = fastrCoverHeadOf(docLines, coverLine);
  let at = head.logosLine !== undefined ? head.logosLine + 1 : coverLine + 1;
  if (
    open?.kind === "open" && isFastrOfficialCover(open.attrs["layout"]) &&
    head.linesFrom !== undefined
  ) {
    let end = head.linesFrom;
    while (
      end + 1 < docLines.length && docLines[end + 1].trim().length > 0 &&
      end + 1 <= (head.linesTo ?? end)
    ) end++;
    at = end + 1;
  }
  return { from: at, to: at, insert: [`# ${title}`] };
}

// ── A cover's logos, by position ──────────────────────────────────────────
// A cover's logos stand at its TOP (the logos row leading it: on an official
// cover its head, where the layout places them) or at its BOTTOM (a row with
// `at=bottom`, across the foot of the cover, its own align and size). Each
// position holds one row. The cover's toolbar sets them.
export const FASTR_COVER_LOGO_POSITIONS = ["top", "bottom"] as const;
export type FastrCoverLogoPosition =
  (typeof FASTR_COVER_LOGO_POSITIONS)[number];

export function isFastrBottomLogos(attrs: FastrContainerAttrs): boolean {
  return attrs["at"] === "bottom";
}

export type FastrCoverLogoRow = {
  // 0-based document line of the row's fence.
  line: number;
  attrs: FastrContainerAttrs;
};

export type FastrCoverLogos = {
  top: FastrCoverLogoRow | undefined;
  bottom: FastrCoverLogoRow | undefined;
  // The cover's closing fence (0-based), when it has one.
  end: number | undefined;
};

export function fastrCoverLogosOf(
  docLines: readonly string[],
  coverLine: number,
): FastrCoverLogos {
  const head = fastrCoverHeadOf(docLines, coverLine);
  const out: FastrCoverLogos = {
    top: head.logosLine === undefined || head.logos === undefined
      ? undefined
      : { line: head.logosLine, attrs: head.logos },
    bottom: undefined,
    end: undefined,
  };
  // The cover's own children: a container inside it is skipped whole.
  let depth = 0;
  for (let i = coverLine + 1; i < docLines.length; i++) {
    const fence = parseContainerFence(docLines[i].trim());
    if (fence === undefined) continue;
    if (fence.kind === "close") {
      if (depth === 0) {
        out.end = i;
        break;
      }
      depth--;
      continue;
    }
    if (isFastrLeafBlock(fence.name)) {
      if (
        depth === 0 && fence.name === "logos" && out.bottom === undefined &&
        isFastrBottomLogos(fence.attrs)
      ) out.bottom = { line: i, attrs: fence.attrs };
      continue;
    }
    depth++;
  }
  return out;
}

// The cover's row at `position` set to `fence` (a `:::logos{…}` line), or
// removed. A new top row leads the cover; a new bottom row closes it.
export function fastrCoverLogosEdit(
  docLines: readonly string[],
  coverLine: number,
  position: FastrCoverLogoPosition,
  fence: string | undefined,
): FastrLinesEdit {
  const logos = fastrCoverLogosOf(docLines, coverLine);
  const insert = fence === undefined ? [] : [fence];
  const row = logos[position];
  if (row !== undefined) return { from: row.line, to: row.line + 1, insert };
  const at = position === "top"
    ? coverLine + 1
    : (logos.end ?? docLines.length);
  return { from: at, to: at, insert };
}

// A cover's logos row at `position`: logosSnippet, with `at=bottom` for the
// bottom.
export function coverLogosSnippet(
  imageIds: readonly string[],
  size: FastrLogoSize | undefined,
  position: FastrCoverLogoPosition,
): string {
  const fence = logosSnippet(imageIds, size);
  return position === "bottom" ? fence.replace(/\}$/, " at=bottom}") : fence;
}

// Per-block markup, BEFORE the shared surface attributes are folded in.
function blockShapeFor(
  name: string,
  attrs: FastrContainerAttrs,
): Pick<
  FastrContainerHtml,
  "tag" | "className" | "leadingHtml" | "trailingHtml"
> {
  switch (name) {
    case "callout": {
      const kind = oneOf(attrs, "kind", CALLOUT_KINDS, "note");
      return {
        tag: "div",
        className: `fm-callout fm-callout--${kind}`,
        leadingHtml: titleHtml("fm-callout__title", attrText(attrs, "title")),
        trailingHtml: "",
      };
    }
    case "tiles": {
      const cols = countAttr(attrs, "cols", 1, 4, 3);
      return {
        tag: "div",
        className: `fm-tiles fm-tiles--${cols}`,
        leadingHtml: "",
        trailingHtml: "",
      };
    }
    case "card": {
      // The historical `accent` flag is the old spelling of `tone=accent`;
      // fastrSurfaceTone resolves it, so existing bodies keep rendering.
      // `progress` and `progress-label`: where a target stands today, under
      // a rule at the card's foot (the target board's cards).
      const progress = attrText(attrs, "progress");
      const progressLabel = attrText(attrs, "progress-label");
      return {
        tag: "div",
        className: "fm-card",
        leadingHtml: iconHtml(attrs) +
          titleHtml("fm-card__title", attrText(attrs, "title")),
        trailingHtml: progress === undefined && progressLabel === undefined
          ? ""
          : `<div class="fm-card__progress">${
            titleHtml("fm-card__progress-label", progressLabel)
          }${titleHtml("fm-card__progress-value", progress)}</div>`,
      };
    }
    case "stat": {
      const value = attrText(attrs, "value");
      const label = attrText(attrs, "label");
      const delta = attrText(attrs, "delta");
      const dir = oneOf(attrs, "dir", STAT_DIRS, "flat");
      const parts = [
        iconHtml(attrs),
        value === undefined
          ? ""
          : `<div class="fm-stat__value">${escapeReportHtml(value)}</div>`,
        label === undefined
          ? ""
          : `<div class="fm-stat__label">${escapeReportHtml(label)}</div>`,
        delta === undefined
          ? ""
          : `<div class="fm-stat__delta fm-stat__delta--${dir}">${
            escapeReportHtml(delta)
          }</div>`,
      ];
      return {
        tag: "div",
        className: "fm-stat",
        leadingHtml: parts.join(""),
        trailingHtml: "",
      };
    }
    case "columns": {
      const cols = countAttr(attrs, "cols", 1, 4, 2);
      return {
        tag: "div",
        className: `fm-columns fm-columns--${cols}`,
        leadingHtml: "",
        trailingHtml: "",
      };
    }
    case "col": {
      const span = countAttr(attrs, "span", 1, 4, 1);
      return {
        tag: "div",
        className: span > 1 ? `fm-col fm-col--span${span}` : "fm-col",
        leadingHtml: "",
        trailingHtml: "",
      };
    }
    case "quote": {
      const cite = attrText(attrs, "cite");
      return {
        tag: "blockquote",
        className: "fm-quote",
        leadingHtml: "",
        trailingHtml: cite === undefined
          ? ""
          : `<cite class="fm-quote__cite">${escapeReportHtml(cite)}</cite>`,
      };
    }
    // A full-bleed section: it escapes the text column entirely, which is the
    // single device that most makes a report read as designed. `kicker` and
    // `sub` are the masthead lines above and below the title — the small
    // letterspaced line and the rule-topped standfirst.
    case "band":
      return {
        tag: "section",
        className: "fm-band",
        leadingHtml: titleHtml("fm-kicker", attrText(attrs, "kicker")),
        trailingHtml: titleHtml("fm-dek", attrText(attrs, "sub")),
      };
    // The title band: full bleed, tall, at the head of the report; with
    // fill=page a whole title page. `layout` picks its composition (the
    // stylesheet's fm-cover--* rules); classic is the bare class, so existing
    // covers render byte-identically.
    case "cover": {
      const layout = oneOf(attrs, "layout", FASTR_COVER_LAYOUTS, "classic");
      const fill = oneOf(attrs, "fill", FASTR_COVER_FILLS, "auto");
      // An official cover's own lines: the issue number in a strip under
      // the title, and the date at the foot of the page.
      const bulletin = isFastrOfficialCover(layout)
        ? titleHtml(
          "fm-cover__issue",
          attrText(attrs, "issue"),
          fastrCoverIssueStyle(layout, attrs),
        ) +
          titleHtml(
            "fm-cover__date",
            attrText(attrs, "date"),
            ((d) => d === undefined ? undefined : `color: ${d}`)(
              fastrCoverAccentsOf(attrs).date,
            ),
          )
        : "";
      return {
        tag: "section",
        className: [
          layout === "classic"
            ? "fm-band fm-cover"
            : `fm-band fm-cover fm-cover--${layout}`,
          fill === "page" ? "fm-cover--fill" : "",
          // Logos at its foot (the stylesheet's fm-logos--at-bottom), under
          // a date when it draws one.
          attrs[FASTR_COVER_FOOT_ATTR] === true ? "fm-cover--foot" : "",
          isFastrOfficialCover(layout) && attrText(attrs, "date") !== undefined
            ? "fm-cover--dated"
            : "",
        ].filter((c) => c.length > 0).join(" "),
        leadingHtml: titleHtml("fm-kicker", attrText(attrs, "kicker")),
        trailingHtml: titleHtml("fm-dek", attrText(attrs, "sub")) + bulletin,
      };
    }
    // A sign-off: its signers side by side, and the place and date the
    // document is signed at under them, to the right.
    case "signoff": {
      const place = attrText(attrs, "place");
      const date = attrText(attrs, "date");
      const at = [place, date].filter((v): v is string => v !== undefined)
        .join(", ");
      return {
        tag: "div",
        className: attrs["align"] === "right"
          ? "fm-signoff fm-signoff--right"
          : "fm-signoff",
        leadingHtml: "",
        trailingHtml: at.length === 0
          ? ""
          : `<p class="fm-signoff__at">${escapeReportHtml(at)}</p>`,
      };
    }
    // One signer: a small label ("Prepared by"), the name and role written
    // inside it, and room left to sign.
    case "signer":
      return {
        tag: "div",
        className: "fm-signer",
        leadingHtml: titleHtml("fm-signer__label", attrText(attrs, "label")),
        trailingHtml: `<div class="fm-signer__space" aria-hidden="true"></div>`,
      };
    // A page template: a whole printed page whose composition `layout` picks
    // (fastr_page_templates.ts; the stylesheet's fm-tpl--* grids). An unknown
    // layout still renders, as a plain page, and the validator says so.
    case "page": {
      const layout = fastrPageTemplate(attrText(attrs, "layout"))?.layout;
      const media = oneOf(attrs, "media", ["bottom", "top"], "bottom");
      const number = attrText(attrs, "number");
      const delta = attrText(attrs, "delta");
      return {
        tag: "section",
        className: [
          "fm-tpl",
          layout === undefined ? "" : `fm-tpl--${layout}`,
          media === "top" ? "fm-tpl--media-top" : "",
        ].filter((c) => c.length > 0).join(" "),
        leadingHtml: titleHtml("fm-kicker", attrText(attrs, "kicker")) +
          titleHtml("fm-tpl__number", number) +
          titleHtml("fm-tpl__delta", delta),
        trailingHtml: "",
      };
    }
    // One named area of a page template. The renderer marks an empty one
    // (fm-tpl-slot--empty), which the editor draws as a place to add a photo.
    case "slot": {
      const slot = (attrText(attrs, "name") ?? "").toLowerCase().replace(
        /[^a-z0-9-]/g,
        "",
      );
      const cite = attrText(attrs, "cite");
      return {
        tag: "div",
        className: slot === ""
          ? "fm-tpl-slot"
          : `fm-tpl-slot fm-tpl-slot--${slot}`,
        leadingHtml: titleHtml("fm-tpl-slot__label", attrText(attrs, "label")) +
          titleHtml("fm-tpl-slot__title", attrText(attrs, "title")),
        trailingHtml: cite === undefined
          ? ""
          : `<cite class="fm-quote__cite">${escapeReportHtml(cite)}</cite>`,
      };
    }
    // A table of contents. The renderer replaces the empty nav with the
    // document's own outline (fastrDocumentOutline + renderFastrTocHtml); an
    // author's `:::contents` line carries nothing but its attributes.
    case "contents":
      return {
        tag: "nav",
        className: "fm-toc",
        leadingHtml: "",
        trailingHtml: "",
      };
    // A numbered process list. The numbers come from a CSS counter, so the
    // author writes plain paragraphs and never renumbers by hand.
    case "steps":
      return {
        tag: "div",
        className: "fm-steps",
        leadingHtml: "",
        trailingHtml: "",
      };
    case "logos": {
      const align = fastrLogoAlign(attrs);
      const size = fastrLogoSize(attrs);
      const logos = fastrLogoSources(attrs);
      const img = (src: string) =>
        `<img class="fm-logo" src="${escapeReportHtml(src)}" alt="">`;
      // On a bulletin's or banner's head (FASTR_LOGO_SIDES_ATTR, set by the
      // compiler) the logos stand either side of the lines: the first half
      // (the odd one included) left, the rest right.
      const half = Math.ceil(logos.length / 2);
      const sided = attrs[FASTR_LOGO_SIDES_ATTR] === true && logos.length > 1;
      return {
        tag: "div",
        className: [
          `fm-logos fm-logos--${align} fm-logos--${size}`,
          logos.length === 0 ? "fm-logos--empty" : "",
          isFastrBottomLogos(attrs) ? "fm-logos--at-bottom" : "",
        ].filter((c) => c.length > 0).join(" "),
        leadingHtml: sided
          ? `<span class="fm-logos__side fm-logos__side--start">${
            logos.slice(0, half).map(img).join("")
          }</span><span class="fm-logos__side fm-logos__side--end">${
            logos.slice(half).map(img).join("")
          }</span>`
          : logos.map(img).join(""),
        trailingHtml: "",
      };
    }
    // A forced page break. Renders as an empty marker: on screen the theme
    // sheet hides it, in the paged PDF it ends the page, and the editor draws
    // it as a labelled divider so the author can see and delete it.
    case "pagebreak":
      return {
        tag: "div",
        className: "fm-pagebreak",
        leadingHtml: "",
        trailingHtml: "",
      };
    default:
      // An unknown name still renders (as a plain grouping div) so a typo never
      // swallows the author's content; listFastrContainerDefects flags it.
      return {
        tag: "div",
        className: `fm-block fm-block--${
          escapeReportHtml(name).replace(/[^a-z0-9-]/gi, "")
        }`,
        leadingHtml: "",
        trailingHtml: "",
      };
  }
}

// The class taxonomy here is the contract between this renderer, the theme
// stylesheets and the AI brief — renaming a class means updating all three.
export function containerHtmlFor(
  name: string,
  attrs: FastrContainerAttrs,
): FastrContainerHtml {
  // `report` is a document header, not content: it is read separately by
  // readFastrDocumentSettings and emits nothing here.
  if (name === "report") {
    return {
      tag: "div",
      className: "",
      style: "",
      extraAttrs: "",
      leadingHtml: "",
      trailingHtml: "",
      silent: true,
    };
  }
  const shape = blockShapeFor(name, attrs);
  const surface = surfaceFor(attrs);
  // `break=before|after` rides on the element as a data attribute: the paged
  // stylesheet turns it into a page break, and nothing else reads it.
  const breakMode = fastrBreakMode(attrs);
  const breakAttr = breakMode === undefined ? "" : ` data-break="${breakMode}"`;
  return {
    ...shape,
    className: [shape.className, ...surface.classes].join(" "),
    style: surface.style,
    extraAttrs: surface.extraAttrs + breakAttr,
    silent: false,
  };
}

// The block's `break=` attribute, if it names a mode the sheet knows.
export function fastrBreakMode(
  attrs: FastrContainerAttrs,
): FastrBreakMode | undefined {
  const v = attrText(attrs, "break")?.toLowerCase();
  return v !== undefined && (FASTR_BREAK_MODES as readonly string[]).includes(v)
    ? (v as FastrBreakMode)
    : undefined;
}

// ── Table of contents ────────────────────────────────────────────────────────

export type FastrTocItem = {
  // 1..6, as written.
  level: number;
  // The heading's words, with inline syntax removed.
  text: string;
  // The anchor the heading carries and the entry links to.
  slug: string;
  // 1-based source line, so the editor can put the caret on the heading.
  line: number;
};

// The deepest heading level a table of contents shows unless asked otherwise.
export const FASTR_TOC_DEFAULT_DEPTH = 3;

// A heading's words without the inline syntax: emphasis and code delimiters
// go, a `[phrase]{…}` mark keeps its phrase, a link keeps its label.
export function fastrPlainInlineText(text: string): string {
  return fastrStripInlineSyntax(text).trim();
}

// The same, edges kept: what a PREFIX of a line renders as, so a source
// column maps to a rendered text offset (a trailing space is a real column).
export function fastrStripInlineSyntax(text: string): string {
  return text
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]*)\]\{[^}]*\}/g, "$1")
    .replace(/(\*{1,3}|_{1,3}|`+)/g, "");
}

// A stable anchor. `seen` makes repeated headings unique in document order,
// so two "Findings" sections never link to the same place.
export function fastrTocSlug(text: string, seen: Map<string, number>): string {
  const base = fastrPlainInlineText(text)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  const stem = base.length > 0 ? base : "section";
  const n = (seen.get(stem) ?? 0) + 1;
  seen.set(stem, n);
  return n === 1 ? `fm-${stem}` : `fm-${stem}-${n}`;
}

// The outline itself (fastrDocumentOutline) is read off the renderer's
// tokens, in report_fastr_markdown.ts, so it lists exactly the headings the
// document draws.

// A contents list longer than this runs in two columns (report_fastr_css.ts):
// one column of that many entries would not fit a page, and a block taller
// than a page cannot keep whole.
export const FASTR_TOC_COLUMNS_FROM = 14;

// The markup both the renderer and the editor widget emit. An empty outline
// still renders the frame, so an author who inserts the block before writing
// any headings sees something rather than nothing.
// `parts`: a contents too long for one page, cut into pages: the index of
// the entry each page after the first opens on (ascending). Each part is a
// box of its own (fm-toc__part), every one but the last a page tall; the
// editor decides the cuts from its measures and hands them to print
// (fastrTocPartsOf in the editor, ReportPageLayout.tocParts), so the two
// cut the list at the same entries. The block carrying the parts takes
// fm-toc--parts. Without parts, the one box it always was.
export function renderFastrTocHtml(
  items: FastrTocItem[],
  opts: { title?: string; empty?: string; parts?: readonly number[] } = {},
): string {
  const title = opts.title === undefined || opts.title.length === 0
    ? ""
    : `<div class="fm-toc__title">${escapeReportHtml(opts.title)}</div>`;
  if (items.length === 0) {
    return `${title}<div class="fm-toc__empty">${
      escapeReportHtml(opts.empty ?? "No headings yet")
    }</div>`;
  }
  // Two columns from the WHOLE list's length, in every part alike.
  const listOpen = `<ol class="fm-toc__list${
    items.length > FASTR_TOC_COLUMNS_FROM ? " fm-toc__list--columns" : ""
  }">`;
  const entry = (it: FastrTocItem) =>
    `<li class="fm-toc__item fm-toc__item--${it.level}"><a href="#${
      escapeReportHtml(it.slug)
    }" data-toc-line="${it.line}">${escapeReportHtml(it.text)}</a></li>`;
  const cuts = fastrTocCuts(items.length, opts.parts);
  if (cuts.length === 0) {
    return `${title}${listOpen}${items.map(entry).join("")}</ol>`;
  }
  const bounds = [0, ...cuts, items.length];
  const out: string[] = [];
  for (let k = 0; k + 1 < bounds.length; k++) {
    out.push(
      `<div class="fm-toc__part" data-toc-part="${k}">${
        k === 0 ? title : ""
      }${listOpen}${
        items.slice(bounds[k], bounds[k + 1]).map(entry).join("")
      }</ol></div>`,
    );
  }
  return out.join("");
}

// The usable cuts of a contents of `count` entries: ascending, each inside
// the list, none repeated. A stale cut (the outline shrank since) drops out.
export function fastrTocCuts(
  count: number,
  parts: readonly number[] | undefined,
): number[] {
  const out: number[] = [];
  for (const p of parts ?? []) {
    if (
      Number.isInteger(p) && p > 0 && p < count &&
      (out.length === 0 || p > out[out.length - 1])
    ) out.push(p);
  }
  return out;
}

// `:::contents{title="Contents" depth=3}` — what the block asked for.
export function fastrTocOptions(
  attrs: FastrContainerAttrs,
): { title: string | undefined; depth: number } {
  const depthText = attrText(attrs, "depth");
  const depth = depthText !== undefined && /^[1-6]$/.test(depthText)
    ? Number(depthText)
    : FASTR_TOC_DEFAULT_DEPTH;
  return { title: attrText(attrs, "title"), depth };
}

// ── The shared walk ──────────────────────────────────────────────────────────

// CommonMark's fenced code rules, on a trimmed line. An opening fence is
// three or more backticks or tildes; a backtick fence's info string may not
// hold a backtick (that line is inline code). A closing fence is the same
// character, at least as long, with nothing after it: "```js" inside a code
// block is content, not its end.
const CODE_FENCE_OPEN_RE = /^(`{3,}(?=[^`]*$)|~{3,})/;
const CODE_FENCE_CLOSE_RE = /^(`{3,}|~{3,})$/;

// The fence a trimmed line opens, or undefined.
export function codeFenceOpening(trimmed: string): string | undefined {
  return CODE_FENCE_OPEN_RE.exec(trimmed)?.[1];
}

// Whether a trimmed line closes the code block `open` began.
export function closesCodeFence(trimmed: string, open: string): boolean {
  const m = CODE_FENCE_CLOSE_RE.exec(trimmed);
  return m !== null && m[1][0] === open[0] && m[1].length >= open.length;
}

// One step of the walk: whether this line is code (its fence lines included)
// and the fence still open after it.
export function stepCodeFence(
  trimmed: string,
  open: string | undefined,
): { inCode: boolean; open: string | undefined } {
  if (open !== undefined) {
    return {
      inCode: true,
      open: closesCodeFence(trimmed, open) ? undefined : open,
    };
  }
  const opened = codeFenceOpening(trimmed);
  return { inCode: opened !== undefined, open: opened };
}

export type FastrScannedLine = {
  // 0-based index into the input.
  index: number;
  text: string;
  // Inside a fenced code block — INCLUDING the opening and closing fence lines
  // themselves. A `:::` in there is literal text, not a container.
  inCode: boolean;
  // Parsed only when the line is not in a code block.
  fence: FastrContainerFence | undefined;
};

// The one code-fence-aware walk over a body. Three consumers need the same
// "is this line literal text?" answer and the same fence parse — the defect
// lister, the top-level line mask (report_sections.ts) and the container stack.
// They keep their own depth/stack/defect logic, which genuinely differs; what
// they must NOT keep is a private copy of this loop, because a drifting copy
// mis-nests an entire document in silence.
//
// `Iterable<string>` rather than `string[]` so CodeMirror can pass
// `doc.iterLines(1, n)` and never materialise the document as a string.
export function* scanContainerLines(
  lines: Iterable<string>,
): Generator<FastrScannedLine> {
  let codeFence: string | undefined;
  let index = 0;
  for (const text of lines) {
    const trimmed = text.trim();
    if (codeFence !== undefined) {
      if (closesCodeFence(trimmed, codeFence)) codeFence = undefined;
      yield { index, text, inCode: true, fence: undefined };
    } else if ((codeFence = codeFenceOpening(trimmed)) !== undefined) {
      yield { index, text, inCode: true, fence: undefined };
    } else {
      yield { index, text, inCode: false, fence: parseContainerFence(text) };
    }
    index++;
  }
}

// ── Defects ──────────────────────────────────────────────────────────────────

export type FastrContainerDefect = {
  // 1-based.
  line: number;
  message: string;
};

// Unclosed containers, stray closes and unknown block names. Fences inside a
// fenced code block are literal text and are skipped.
// A `:::stat` inside a card or a column: the format wants stats as a bare
// row of tiles (a stat IS a tile), and a stat wrapped in a card renders as a
// box within a box. The editor never writes one; the AI used to, until its
// brief said otherwise (2026-09-23), and its proposals are refused on this.
export function listFastrNestedStats(
  body: string,
): { line: number; parent: string }[] {
  const out: { line: number; parent: string }[] = [];
  const open: string[] = [];
  for (const { index, inCode, fence } of scanContainerLines(body.split("\n"))) {
    if (inCode || fence === undefined) continue;
    if (fence.kind === "close") {
      open.pop();
      continue;
    }
    if (fence.name === "stat") {
      const parent = open[open.length - 1];
      if (parent === "card" || parent === "col") {
        out.push({ line: index + 1, parent });
      }
      continue;
    }
    if (!isFastrLeafBlock(fence.name)) open.push(fence.name);
  }
  return out;
}

export function listFastrContainerDefects(
  body: string,
): FastrContainerDefect[] {
  const defects: FastrContainerDefect[] = [];
  const open: { name: string; line: number }[] = [];
  for (
    const { index: i, inCode, fence } of scanContainerLines(body.split("\n"))
  ) {
    if (inCode || !fence) continue;
    if (fence.kind === "close") {
      if (open.length === 0) {
        defects.push({
          line: i + 1,
          message: "A `:::` close has no matching open block.",
        });
        continue;
      }
      open.pop();
      continue;
    }
    if (!isFastrBlockName(fence.name)) {
      defects.push({
        line: i + 1,
        message: `Unknown block \`${fence.name}\`. Available blocks: ${
          FASTR_BLOCK_NAMES.join(", ")
        }.`,
      });
    }
    // A background value that is neither an image, a colour nor a gradient used
    // to be dropped in silence — the author sees no background and no reason
    // why, which is worse than not supporting it.
    const bgAttr = fence.attrs["bg"] ?? fence.attrs["background"];
    if (
      typeof bgAttr === "string" && bgAttr.length > 0 &&
      !EMBED_BG_RE.test(bgAttr.trim()) &&
      safeCssBackground(bgAttr) === undefined &&
      fastrToneOf(bgAttr) === undefined
    ) {
      defects.push({
        line: i + 1,
        message:
          `\`${bgAttr}\` is not a background. Use a colour (#0b3d2e, rgb(…)), a gradient (linear-gradient(…)), an uploaded image (image:<id>), or a tone name.`,
      });
    }
    // A misspelt tone renders as the mildest one, which reads as "my styling
    // was ignored" rather than as a mistake — so say so.
    const tone = fence.attrs["tone"];
    if (typeof tone === "string" && fastrToneOf(tone) === undefined) {
      defects.push({
        line: i + 1,
        message: `Unknown tone \`${tone}\`. Available tones: ${
          FASTR_GROUNDS.join(", ")
        }.`,
      });
    }
    // A `break=` the sheet does not know would silently do nothing.
    const brk = fence.attrs["break"];
    if (
      typeof brk === "string" &&
      !(FASTR_BREAK_MODES as readonly string[]).includes(brk.toLowerCase())
    ) {
      defects.push({
        line: i + 1,
        message: `Unknown break \`${brk}\`. Use break=before or break=after.`,
      });
    }
    // A logo is an uploaded image; anything else in `src` would vanish.
    if (fence.name === "logos") {
      const src = fence.attrs["src"];
      const bad = (typeof src === "string" ? src : "").split(/\s+/).filter(
        (t) => t.length > 0 && !LOGO_SRC_RE.test(t),
      );
      if (bad.length > 0) {
        defects.push({
          line: i + 1,
          message: `\`${
            bad[0]
          }\` is not a logo. Each logo is an image the user placed: src="image:<id> image:<id>".`,
        });
      }
    }
    // A cover's `fill=` the sheet does not know would leave it a band.
    const fill = fence.attrs["fill"];
    if (
      fence.name === "cover" && typeof fill === "string" &&
      !(FASTR_COVER_FILLS as readonly string[]).includes(fill.toLowerCase())
    ) {
      defects.push({
        line: i + 1,
        message:
          `Unknown fill \`${fill}\`. Use fill=page for a cover that fills its page.`,
      });
    }
    if (!isFastrLeafBlock(fence.name)) {
      open.push({ name: fence.name, line: i + 1 });
    }
  }
  for (const o of open) {
    defects.push({
      line: o.line,
      message: `Block \`${o.name}\` is never closed with \`:::\`.`,
    });
  }
  defects.push(...listFastrPageDefects(body));
  return defects.sort((a, b) => a.line - b.line);
}

// ── Page templates ───────────────────────────────────────────────────────────

// What a page template asks of its contents (fastr_page_templates.ts), one
// issue per thing a page gets wrong. `message` is the model-facing sentence
// the AI validator returns; the editor reads `kind` and the fields beside it
// to say the same thing in the user's language.
export type FastrPageIssue =
  & { line: number; message: string }
  & (
    | { kind: "main-split" }
    | { kind: "missing-slot"; layout: string; slot: string }
    | { kind: "missing-main"; layout: string }
    | {
      kind: "count";
      slot: string;
      counted: "stats" | "cards" | "paragraphs";
      min: number | undefined;
      max: number | undefined;
      n: number;
    }
    | { kind: "embeds"; slot: string; n: number }
    | { kind: "slot-twice"; slot: string }
    | { kind: "slot-unknown"; layout: string; slot: string | undefined }
    | { kind: "other" }
  );

// One slot of a scanned page: its fence line and close line (1-based; the
// close is undefined while unclosed), its layout's declaration, and what it
// holds, counted as the validator counts it.
export type FastrSlotScan = {
  name: string | undefined;
  line: number;
  endLine: number | undefined;
  spec: FastrTemplateSlot | undefined;
  items: number;
  embeds: number;
  // Nothing but blank lines in it.
  empty: boolean;
};

export type FastrPageScan = {
  line: number;
  endLine: number | undefined;
  template: FastrPageTemplate | undefined;
  slots: FastrSlotScan[];
  // Any main text (text in no slot) at all.
  hasMain: boolean;
};

type PageFrame = {
  name: string;
  line: number;
  template?: FastrPageTemplate;
  // A page: the slots it has, and its main text (text in no slot), which
  // must be one run: "none" before it starts, "open" while it runs, "closed"
  // once a slot has interrupted it.
  slots?: Set<string>;
  main?: "none" | "open" | "closed";
  page?: FastrPageScan;
  // A slot: its name in the page's layout, and the items it holds.
  slot?: FastrSlotScan;
  counts?: "stats" | "cards" | "paragraphs";
  lastBlank?: boolean;
};

function listFastrPageDefects(body: string): FastrContainerDefect[] {
  return scanFastrPages(body).issues.map((i) => ({
    line: i.line,
    message: i.message,
  }));
}

// Every page template in `body`, and what each gets wrong: its layout
// exists, it stands at the top level, its slots are its layout's and sit
// directly in it, each once, the required ones present and each holding as
// many items as it takes, and its main text is one run. The AI validator
// (listFastrContainerDefects) and the editor's template chrome both read it.
export function scanFastrPages(
  body: string,
): { issues: FastrPageIssue[]; pages: FastrPageScan[] } {
  const issues: FastrPageIssue[] = [];
  const pages: FastrPageScan[] = [];
  const other = (line: number, message: string) =>
    issues.push({ line, message, kind: "other" });
  const stack: PageFrame[] = [];
  const pageOf = () => stack.find((f) => f.name === "page");
  const top = () => stack[stack.length - 1];
  // A line of the page's own main text.
  const mainLine = (line: number) => {
    const t = top();
    if (t === undefined || t.name !== "page") return;
    if (t.main === "closed") {
      issues.push({
        line,
        kind: "main-split",
        message:
          "The text outside a page's slots is its main text and must be one run, but this line continues it after a slot. Move it next to the rest of the main text.",
      });
    }
    t.main = "open";
    if (t.page !== undefined) t.page.hasMain = true;
  };
  const closePage = (f: PageFrame, line: number) => {
    if (f.page !== undefined) f.page.endLine = line;
    const t = f.template;
    if (t === undefined) return;
    for (const s of t.slots) {
      if (s.required && !f.slots?.has(s.name)) {
        issues.push({
          line: f.line,
          kind: "missing-slot",
          layout: t.layout,
          slot: s.name,
          message:
            `Layout \`${t.layout}\` needs a \`${s.name}\` slot: ${s.purpose}.`,
        });
      }
    }
    if (t.main.required && f.main === "none") {
      issues.push({
        line: f.line,
        kind: "missing-main",
        layout: t.layout,
        message:
          `Layout \`${t.layout}\` needs main text outside its slots: ${t.main.purpose}.`,
      });
    }
  };
  const closeSlot = (f: PageFrame, line: number) => {
    const scan = f.slot;
    if (scan === undefined) return;
    scan.endLine = line;
    const spec = scan.spec;
    if (spec === undefined) return;
    const counted = f.counts;
    const n = scan.items;
    if (
      counted !== undefined &&
      ((spec.min !== undefined && n < spec.min) ||
        (spec.max !== undefined && n > spec.max))
    ) {
      issues.push({
        line: f.line,
        kind: "count",
        slot: spec.name,
        counted,
        min: spec.min,
        max: spec.max,
        n,
        message: `The \`${spec.name}\` slot takes ${spec.min ?? 0} to ${
          spec.max ?? "any number of"
        } ${counted}; it has ${n}.`,
      });
    }
    if (
      (spec.accepts === "media" || spec.accepts === "figure") &&
      scan.embeds > 1
    ) {
      issues.push({
        line: f.line,
        kind: "embeds",
        slot: spec.name,
        n: scan.embeds,
        message:
          `The \`${spec.name}\` slot holds one image or figure; it has ${scan.embeds}.`,
      });
    }
  };
  for (
    const { index: i, text, inCode, fence } of scanContainerLines(
      body.split("\n"),
    )
  ) {
    const line = i + 1;
    const t = top();
    if (inCode || fence === undefined) {
      const blank = !inCode && text.trim().length === 0;
      if (t?.name === "slot" && t.slot !== undefined) {
        if (!blank) t.slot.empty = false;
        if (
          t.counts === "paragraphs" && !blank && !inCode &&
          t.lastBlank !== false
        ) {
          t.slot.items++;
        }
        if (!blank && /^\s*!\[[^\]]*\]\((figure|image):/.test(text)) {
          t.slot.embeds++;
        }
        t.lastBlank = blank;
      } else if (!blank) {
        mainLine(line);
      }
      continue;
    }
    if (fence.kind === "close") {
      const f = stack.pop();
      if (f?.name === "page") closePage(f, line);
      if (f?.name === "slot") closeSlot(f, line);
      continue;
    }
    if (t?.name === "slot" && t.slot !== undefined) t.slot.empty = false;
    const icon = fence.attrs["icon"];
    if (typeof icon === "string" && !isFastrIcon(icon.toLowerCase())) {
      other(
        line,
        `Unknown icon \`${icon}\`. Icons: ${FASTR_ICONS.join(", ")}.`,
      );
    }
    const leaf = isFastrLeafBlock(fence.name);
    if (fence.name === "page") {
      if (stack.length > 0) {
        other(
          line,
          "A `:::page` is a page of its own: it stands at the top level, never inside another block.",
        );
      }
      const layout = fence.attrs["layout"];
      const template = fastrPageTemplate(
        typeof layout === "string" ? layout : undefined,
      );
      if (template === undefined) {
        other(
          line,
          `${
            typeof layout === "string"
              ? `Unknown page layout \`${layout}\``
              : "A `:::page` needs a layout"
          }. Layouts: ${FASTR_PAGE_LAYOUTS.join(", ")}.`,
        );
      }
      for (const a of template?.attrs ?? []) {
        const v = fence.attrs[a.name];
        if (
          a.values !== undefined && typeof v === "string" &&
          !a.values.includes(v.toLowerCase())
        ) {
          other(
            line,
            `Unknown ${a.name} \`${v}\`. Use ${
              a.values.map((x) => `${a.name}=${x}`).join(" or ")
            }.`,
          );
        }
      }
      const page: FastrPageScan = {
        line,
        endLine: undefined,
        template,
        slots: [],
        hasMain: false,
      };
      pages.push(page);
      stack.push({
        name: "page",
        line,
        template,
        slots: new Set(),
        main: "none",
        page,
      });
      continue;
    }
    if (fence.name === "slot") {
      const page = t?.name === "page" ? t : undefined;
      const raw = fence.attrs["name"];
      const name = typeof raw === "string" ? raw.toLowerCase() : undefined;
      if (page === undefined) {
        other(line, "A `:::slot` belongs directly inside a `:::page`.");
      } else if (page.template !== undefined) {
        const layout = page.template.layout;
        const names = page.template.slots.map((s) => s.name);
        const known = names.join(", ");
        if (name === undefined) {
          issues.push({
            line,
            kind: "slot-unknown",
            layout,
            slot: undefined,
            message: `A \`:::slot\` needs a name. Layout \`${layout}\` has ${
              names.length === 0 ? "no slots" : `the slots ${known}`
            }.`,
          });
        } else if (!names.includes(name)) {
          issues.push({
            line,
            kind: "slot-unknown",
            layout,
            slot: name,
            message: `Layout \`${layout}\` has no \`${name}\` slot. ${
              names.length === 0
                ? "It has no slots: write its content as main text."
                : `Its slots: ${known}.`
            }`,
          });
        } else if (page.slots?.has(name)) {
          issues.push({
            line,
            kind: "slot-twice",
            slot: name,
            message: `The \`${name}\` slot appears twice in this page.`,
          });
        }
        if (name !== undefined) page.slots?.add(name);
        if (page.main === "open") page.main = "closed";
      }
      const spec = page?.template?.slots.find((s) => s.name === name);
      const accepts = spec?.accepts;
      const scan: FastrSlotScan = {
        name,
        line,
        endLine: undefined,
        spec,
        items: 0,
        embeds: 0,
        empty: true,
      };
      page?.page?.slots.push(scan);
      stack.push({
        name: "slot",
        line,
        slot: scan,
        counts: accepts === "stats" || accepts === "cards" ||
            accepts === "paragraphs"
          ? accepts
          : undefined,
      });
      continue;
    }
    if (
      (fence.name === "band" || fence.name === "cover") &&
      pageOf() !== undefined
    ) {
      other(
        line,
        `A \`:::${fence.name}\` cannot stand inside a \`:::page\`: the page already fills the sheet.`,
      );
    }
    // A block opening in a page's main text, or an item in a slot.
    if (t?.name === "page") mainLine(line);
    if (t?.name === "slot" && t.slot !== undefined) {
      if (
        (t.counts === "stats" && fence.name === "stat") ||
        (t.counts === "cards" && fence.name === "card")
      ) {
        t.slot.items++;
      }
      t.lastBlank = false;
    }
    if (!leaf) stack.push({ name: fence.name, line });
  }
  return { issues, pages };
}

// Every `bg=`/`background=` whose value is a LITERAL — a colour, gradient or
// image, anything but a tone name. Literals deliberately do not follow a theme
// switch, so the AI write tools gate on this list: a model that reaches for
// one without the user having asked for an exact colour is steered back to
// tones. (Whether a literal value is a VALID background is
// listFastrContainerDefects' business, not this one's.)
export type FastrLiteralBackground = {
  // 1-based.
  line: number;
  // Which attribute carries it: a block's ground, or a phrase's colour or
  // highlight stripe — all three are literals that stop following the theme.
  attr: "bg" | "color" | "highlight";
  value: string;
};

const LITERAL_MARK_RE = /\[([^\]]*)\]\{([^}]*)\}/g;

export function listFastrLiteralBackgrounds(
  body: string,
): FastrLiteralBackground[] {
  const literals: FastrLiteralBackground[] = [];
  for (
    const { index: i, text, inCode, fence } of scanContainerLines(
      body.split("\n"),
    )
  ) {
    if (inCode) continue;
    if (fence?.kind === "open") {
      const bgAttr = fence.attrs["bg"] ?? fence.attrs["background"];
      if (
        typeof bgAttr === "string" && bgAttr.length > 0 &&
        fastrToneOf(bgAttr) === undefined
      ) {
        literals.push({ line: i + 1, attr: "bg", value: bgAttr });
      }
      continue;
    }
    // Phrase marks on a prose line: `[x]{color=…}` and `[x]{highlight=…}`.
    LITERAL_MARK_RE.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = LITERAL_MARK_RE.exec(text)) !== null) {
      const attrs = parseFastrMarkAttrs(m[2]);
      if (!attrs) continue;
      if (attrs.color !== undefined) {
        literals.push({ line: i + 1, attr: "color", value: attrs.color });
      }
      if (attrs.highlight !== undefined) {
        literals.push({
          line: i + 1,
          attr: "highlight",
          value: attrs.highlight,
        });
      }
    }
  }
  return literals;
}

// ── Container stack + fence rewriting ────────────────────────────────────────
// What the editor toolbar stands on: "which block is my cursor in", and
// "change one attribute on that block's opening fence without disturbing
// anything else the author wrote on that line".

export type FastrOpenFence = {
  name: string;
  attrs: FastrContainerAttrs;
  // 1-based.
  line: number;
  markerLength: number;
  // Leading whitespace, so a rewrite can put the line back where it was.
  indent: string;
};

function openFenceFrom(
  text: string,
  fence: FastrContainerFence,
  line: number,
): FastrOpenFence | undefined {
  if (fence.kind !== "open") return undefined;
  return {
    name: fence.name,
    attrs: fence.attrs,
    line,
    markerLength: fence.markerLength,
    indent: text.slice(0, text.length - text.trimStart().length),
  };
}

// The open fence ON this line, if it is one. Leaf blocks never appear on the
// stack below, so this is the only way `:::stat` and `:::report` are reachable.
export function fastrOpenFenceOnLine(
  text: string,
  line: number,
): FastrOpenFence | undefined {
  const fence = parseContainerFence(text);
  return fence === undefined ? undefined : openFenceFrom(text, fence, line);
}

// The blocks still OPEN after walking `lines` — innermost last. Pass the
// document prefix you care about (lines 1..N-1 to ask what encloses line N).
// Leaf blocks are never pushed, exactly as listFastrContainerDefects treats
// them: they carry no closing fence, so pushing one mis-nests the rest of the
// document.
export function fastrContainerStackUpTo(
  lines: Iterable<string>,
): FastrOpenFence[] {
  const open: FastrOpenFence[] = [];
  for (const { index, text, inCode, fence } of scanContainerLines(lines)) {
    if (inCode || fence === undefined) continue;
    if (fence.kind === "close") {
      open.pop();
      continue;
    }
    if (isFastrLeafBlock(fence.name)) continue;
    open.push(openFenceFrom(text, fence, index + 1)!);
  }
  return open;
}

// Values that need no quoting. Deliberately narrow: it covers every value the
// blocks actually take (`3`, `up`, `wide`, `#0b3d2e`, `50%`) and quotes the
// rest rather than guessing.
const BARE_ATTR_VALUE_RE = /^[A-Za-z0-9_.:#%+\-\/]+$/;

// `braces`: the value may keep `}` (a fence's quoted value; FENCE_RE reads
// past it). An embed's `{…}` block cannot, so there it is dropped.
export function serializeAttrValue(value: string, braces = false): string {
  // A fence is one line.
  const clean = value.replace(braces ? /[\r\n]/g : /[}\r\n]/g, "");
  if (BARE_ATTR_VALUE_RE.test(clean)) return clean;
  if (!clean.includes('"')) return `"${clean}"`;
  if (!clean.includes("'")) return `'${clean}'`;
  // ATTR_RE has no escape mechanism, so a value carrying both quote characters
  // cannot round-trip. A substituted curly quote beats a fence that no longer
  // parses — that would swallow the author's whole block.
  return `"${clean.replace(/"/g, "”")}"`;
}

function attrPairText(
  key: string,
  value: string | true,
  braces = false,
): string {
  return value === true ? key : `${key}=${serializeAttrValue(value, braces)}`;
}

// `{kind=warning title="Data caveat" accent}` — "" when nothing survives.
// A bare `true` emits the flag alone; an empty string drops the key, so
// clearing a title is "delete the attribute", not `title=""`.
export function serializeContainerAttrs(attrs: FastrContainerAttrs): string {
  const parts: string[] = [];
  for (const [key, value] of Object.entries(attrs)) {
    if (value === "") continue;
    parts.push(attrPairText(key, value, true));
  }
  return parts.length === 0 ? "" : `{${parts.join(" ")}}`;
}

export function serializeContainerFence(
  name: string,
  attrs: FastrContainerAttrs = {},
  markerLength = 3,
): string {
  return `${":".repeat(Math.max(3, markerLength))}${name}${
    serializeContainerAttrs(attrs)
  }`;
}

type RawAttr = { key: string; start: number; end: number };

// Each attribute's key and its span within the `{…}` interior, in source order.
function rawAttrSpans(inner: string): RawAttr[] {
  const out: RawAttr[] = [];
  const re = new RegExp(ATTR_RE.source, "g");
  let m: RegExpExecArray | null;
  while ((m = re.exec(inner)) !== null) {
    if (m[0].length === 0) {
      re.lastIndex++;
      continue;
    }
    out.push({
      key: m[1].toLowerCase(),
      start: m.index,
      end: m.index + m[0].length,
    });
  }
  return out;
}

export type FastrFencePatch = Record<string, string | true | undefined>;

// Rewrite ONE open-fence line. Untouched attributes keep their exact source
// spelling and position; `undefined` or "" deletes a key; a new key is
// appended. Returns undefined when the line is not an open fence.
//
// This is what keeps the format hand-editable under a GUI: a patch of `{}` is
// byte-identical to its input, so a toolbar click never rewrites the author's
// quoting, never churns the version-history diff, and never turns a one-word
// change into a whole-line replacement in a collab session.
export function updateContainerFenceLine(
  line: string,
  patch: FastrFencePatch,
): string | undefined {
  const trimmed = line.trim();
  const m = FENCE_RE.exec(trimmed);
  if (!m || m[2] === undefined) return undefined;
  const indent = line.slice(0, line.length - line.trimStart().length);
  const raw = m[3] ?? "";
  const head = raw.length === 0
    ? trimmed
    : trimmed.slice(0, trimmed.indexOf("{"));
  const inner = raw.length === 0 ? "" : raw.slice(1, -1);
  const body = patchAttrBody(inner, patch, true);
  // Nothing to do — hand back the author's exact line. This is the guarantee
  // the toolbar rests on: a click that changes nothing rewrites nothing, so
  // no diff, no Y.Text op, no churn in anyone else's collab session.
  if (body === undefined) return line;
  return `${indent}${head.trimEnd()}${body.length === 0 ? "" : `{${body}}`}`;
}

// A lone embed line split into the token and its optional `{…}` block (the
// predicate form is isFastrEmbedLine, fastr_live_regions.ts).
const EMBED_LINE_RE =
  /^(\s*!\[[^\]]*\]\((?:figure|image):[^)\s]+\))\s*(\{[^}]*\})?\s*$/;

// The same for ONE embed line (`![caption](figure:<id>){…}`) and its trailing
// attribute block, the one the compiler's fm_figures rule claims, with the
// same guarantees: untouched attributes keep their exact spelling and place,
// an emptied block goes whole rather than leaving `{}` behind, and a patch
// that changes nothing hands back the author's exact line. Undefined when the
// line is not a lone embed, which is the only place the block means anything.
export function updateEmbedLineAttrs(
  line: string,
  patch: FastrFencePatch,
): string | undefined {
  const m = EMBED_LINE_RE.exec(line);
  if (m === null) return undefined;
  const body = patchAttrBody(
    m[2] === undefined ? "" : m[2].slice(1, -1),
    patch,
  );
  if (body === undefined) return line;
  return `${m[1]}${body.length === 0 ? "" : `{${body}}`}`;
}

// The patch itself, on the `{…}` interior: the new interior, or undefined
// when the patch changes nothing (so the caller can return its input
// byte-identical).
function patchAttrBody(
  inner: string,
  patch: FastrFencePatch,
  braces = false,
): string | undefined {
  const spans = rawAttrSpans(inner);
  const seen = new Set(spans.map((s) => s.key));
  let changed = false;
  let next = inner;
  // Back to front, so earlier spans keep their offsets.
  for (let i = spans.length - 1; i >= 0; i--) {
    const span = spans[i];
    if (!(span.key in patch)) continue;
    const value = patch[span.key];
    if (value === undefined || value === "") {
      // Swallow the separator in front of the attribute too, or the removal
      // leaves a double space behind.
      const from = i === 0 ? span.start : spans[i - 1].end;
      next = next.slice(0, from) + next.slice(span.end);
      changed = true;
      continue;
    }
    const replacement = attrPairText(span.key, value, braces);
    if (replacement === next.slice(span.start, span.end)) continue;
    next = next.slice(0, span.start) + replacement + next.slice(span.end);
    changed = true;
  }
  const added: string[] = [];
  for (const [key, value] of Object.entries(patch)) {
    const k = key.toLowerCase();
    if (seen.has(k) || value === undefined || value === "") continue;
    added.push(attrPairText(k, value, braces));
    changed = true;
  }
  if (!changed) return undefined;
  return [next.trim(), ...added].filter((s) => s.length > 0).join(" ");
}
