// ⚠️  SYNCED FROM report-forge (github.com/NicholasWillmott/report-forge)
// ⚠️  DO NOT EDIT HERE - changes are overwritten on the next sync.
//     Edit the report-forge repo, then run its ./sync.

// =============================================================================
// FASTR Markdown → Word (.docx): a plain, editable document.
//
//   • What Word has itself stays what it is: headings, paragraphs, lists,
//     tables, figures, logos, the contents field, page breaks, and the
//     callouts, quotes, steps and columns Word can express natively. The file
//     reflows, edits and pastes into a ministry's own template.
//   • The design blocks (cover, band, tiles, card, stat) have no Word
//     equivalent and are not imitated: each one contributes the text it
//     holds, in the flow, as ordinary paragraphs and headings on the page's
//     own ground (FASTR_WORD_PLAIN_BLOCKS).
//
// DOM-free, like the markdown compiler: the builder walks markdown-it's token
// stream (createFastrMarkdownIt, report_fastr_markdown.ts) rather than the
// rendered HTML, so the Deno tests build documents from fixture bodies with no
// browser, and the container attrs arrive parsed rather than scraped. Nothing
// here needs the server.
// =============================================================================

import type MarkdownIt from "markdown-it";
import {
  AlignmentType,
  BorderStyle,
  Column,
  ColumnBreak,
  Document,
  ExternalHyperlink,
  Footer,
  Header,
  HeadingLevel,
  HeightRule,
  type IBorderOptions,
  ImageRun,
  type IPageBordersOptions,
  type IParagraphOptions,
  type IPropertiesOptions,
  type ISectionPropertiesOptions,
  LevelFormat,
  LineRuleType,
  PageBorderDisplay,
  PageBorderOffsetFrom,
  PageNumber,
  PageOrientation,
  Paragraph,
  type ParagraphChild,
  SectionType,
  ShadingType,
  Tab,
  Table,
  TableCell,
  TableLayoutType,
  TableOfContents,
  TableRow,
  TabStopType,
  TextRun,
  WidthType,
} from "docx";
import {
  FASTR_FIGURE_PAGE_CEILING,
  FASTR_LOGO_ROW_EM,
  fastrBreakMode,
  type FastrContainerAttrs,
  fastrFigureShare,
  type FastrFigureWidth,
  fastrFigureWidthOfClass,
  fastrFrameGeometry,
  fastrLogoAlign,
  fastrLogoImageIds,
  fastrLogoSize,
  type FastrMarkAttrs,
  fastrPageMarginPx,
  type FastrPageSetup,
  fastrSheetPx,
  fastrSurfaceTone,
  fastrTocOptions,
  fastrReportHeaderAttrs,
  fastrSectionBarOf,
  readFastrDocumentSettings,
  rgbChannel,
} from "./fastr_markdown_blocks.ts";
import {
  fastrCaptionLabel,
  type FastrCaptionMeta,
  type FastrFigureSettings,
  fastrSourceLabel,
  readFastrFigureSettings,
} from "./fastr_figure_captions.ts";
import {
  fastrAccentTextFor,
  fastrDerivedColorsFor,
} from "./report_fastr_css.ts";
import {
  type FastrLook,
  fastrResolveThemeTokens,
} from "./report_fastr_looks.ts";
import type { FastrPagedFooter } from "./report_fastr_paged.ts";
import {
  FASTR_HEADING_SPACE,
  FASTR_HEADING_TAGS,
  fastrBodyType,
  type FastrGround,
  fastrHeadingFit,
  fastrHeadingStyle,
  type FastrHeadingTag,
  type FastrReportTheme,
  type FastrThemeColorOverride,
  type FastrThemeSemantic,
  mixFastrColor,
} from "./report_fastr_themes.ts";

type Token = ReturnType<MarkdownIt["parse"]>[number];

// The design blocks Word has no equivalent for: each one is written as the
// text it holds (Builder.plainBlock).
export const FASTR_WORD_PLAIN_BLOCKS = [
  "cover",
  "band",
  "tiles",
  "card",
  "stat",
  "page",
  "slot",
] as const;
export type FastrWordPlainBlock = (typeof FASTR_WORD_PLAIN_BLOCKS)[number];

function plainBlockOf(t: Token): FastrWordPlainBlock | undefined {
  const name = containerName(t);
  return (FASTR_WORD_PLAIN_BLOCKS as readonly string[]).includes(name)
    ? name as FastrWordPlainBlock
    : undefined;
}

function containerName(t: Token): string {
  return (t.meta as { name?: string } | undefined)?.name ?? "";
}
function containerAttrs(t: Token): FastrContainerAttrs {
  return (t.meta as { attrs?: FastrContainerAttrs } | undefined)?.attrs ?? {};
}

// Index of the fm_container_close that closes the open at `i`.
function matchingClose(tokens: readonly Token[], i: number): number {
  const level = tokens[i].level;
  for (let k = i + 1; k < tokens.length; k++) {
    const t = tokens[k];
    if (t.type === "fm_container_close" && t.level === level) return k;
  }
  return tokens.length - 1;
}

// ── Units and colours ─────────────────────────────────────────────────────────

// Half-points, twips and EMU from CSS px at 96dpi.
export function fastrWordHalfPoints(px: number): number {
  return Math.round(px * 1.5);
}
export function fastrWordTwips(px: number): number {
  return Math.round(px * 15);
}

const NAMED_HEX: Record<string, string> = {
  transparent: "ffffff",
  white: "ffffff",
  black: "000000",
  silver: "c0c0c0",
  gray: "808080",
  grey: "808080",
  red: "ff0000",
  maroon: "800000",
  orange: "ffa500",
  yellow: "ffff00",
  olive: "808000",
  lime: "00ff00",
  green: "008000",
  teal: "008080",
  aqua: "00ffff",
  cyan: "00ffff",
  blue: "0000ff",
  navy: "000080",
  purple: "800080",
  fuchsia: "ff00ff",
  magenta: "ff00ff",
  pink: "ffc0cb",
  brown: "a52a2a",
  beige: "f5f5dc",
  ivory: "fffff0",
  gold: "ffd700",
  indigo: "4b0082",
  violet: "ee82ee",
  khaki: "f0e68c",
  salmon: "fa8072",
  tan: "d2b48c",
  turquoise: "40e0d0",
  crimson: "dc143c",
};

// A CSS colour as Word's "rrggbb", or undefined when it cannot be expressed
// (a gradient, a var()).
// XML 1.0 has no place for most C0 controls: one in document.xml (a vertical
// tab from text pasted out of Office, a form feed, a stray \u0001) and Word
// refuses to open the file. Tab, newline and carriage return are legal.
// deno-lint-ignore no-control-regex
const XML_ILLEGAL_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g;

function xmlText(text: string): string {
  return text.replace(XML_ILLEGAL_RE, "");
}

export function cssColorToHex(v: string | undefined): string | undefined {
  if (v === undefined) return undefined;
  const t = v.trim().toLowerCase();
  const hex = /^#([0-9a-f]{3,8})$/.exec(t);
  if (hex) {
    const h = hex[1];
    if (h.length === 3 || h.length === 4) {
      return h.slice(0, 3).split("").map((c) => c + c).join("");
    }
    if (h.length === 6 || h.length === 8) return h.slice(0, 6);
    return undefined;
  }
  const fn = /^rgba?\(([^)]+)\)$/.exec(t);
  if (fn) {
    const p = fn[1].split(/[\s,/]+/).filter((x) => x.length > 0).map(
      rgbChannel,
    );
    if (p.length < 3 || p.slice(0, 3).some((x) => Number.isNaN(x))) {
      return undefined;
    }
    return p.slice(0, 3).map((x) =>
      Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, "0")
    ).join("");
  }
  return NAMED_HEX[t];
}

function hexOrUndefined(v: string): string | undefined {
  return cssColorToHex(v);
}

// ── Palette: the colours in scope, re-scoped by tones like the stylesheet ─────

type Palette = {
  ground: string;
  ink: string;
  inkMuted: string;
  accent: string;
  accentText: string;
  border: string;
  surface: string;
  surfaceAlt: string;
  semantic: FastrThemeSemantic;
  // On the accent and warm grounds a hue-named mark returns to the ink
  // (markOnFlatGroundCss).
  flat: boolean;
  // Whether the ground is dark: which status set reads on it.
  dark: boolean;
};

type Derived = ReturnType<typeof fastrDerivedColorsFor>;

function basePalette(c: Derived): Palette {
  const dark = c.scheme === "dark";
  return {
    ground: c.page,
    ink: c.ink,
    inkMuted: c.inkMuted,
    accent: c.accent,
    accentText: fastrAccentTextFor(c.accent, c.surfaceAlt, c.ink),
    border: c.border,
    surface: c.surface,
    surfaceAlt: c.surfaceAlt,
    semantic: dark ? c.semanticOnDark : c.semanticOnLight,
    flat: false,
    dark,
  };
}

// toneRuleCss, as colours: the ground's ink, and the muted ink, border and
// surfaces as that ink mixed into the ground at the same opacities.
function tonePalette(c: Derived, base: Palette, tone: FastrGround): Palette {
  const g = c.grounds[tone];
  const dark = g.ink === c.lightInk;
  const paper = tone === "paper";
  return {
    ground: g.color,
    ink: g.ink,
    inkMuted: mixFastrColor(g.ink, g.color, 0.28),
    accent: paper ? c.grounds.accent.color : g.ink,
    accentText: paper ? base.accentText : g.ink,
    border: mixFastrColor(g.ink, g.color, 0.74),
    surface: mixFastrColor(g.ink, g.color, 0.9),
    surfaceAlt: mixFastrColor(g.ink, g.color, 0.84),
    semantic: dark ? c.semanticOnDark : c.semanticOnLight,
    flat: tone === "accent" || tone === "warm",
    dark,
  };
}

// ── The build ─────────────────────────────────────────────────────────────────

export type FastrWordFigure = {
  bytes: Uint8Array;
  width: number;
  height: number;
  type: "png" | "jpg" | "gif" | "bmp";
};

export type FastrWordFont = {
  // The family name the CSS uses ("Inter", "IBM Plex Sans").
  name: string;
  // TrueType bytes.
  data: Uint8Array;
  // The face's weight: a heading family embedded at 700 must not be bolded
  // again by Word on top of the face.
  weight: number;
};

export type FastrWordBuildInput = {
  tokens: readonly Token[];
  body: string;
  title: string;
  theme: FastrReportTheme;
  colors?: FastrThemeColorOverride;
  // The document's own look over the theme (report_fastr_looks.ts).
  look?: FastrLook;
  footer: FastrPagedFooter;
  figure: (id: string) => FastrWordFigure | undefined;
  image: (id: string) => FastrWordFigure | undefined;
  fonts?: readonly FastrWordFont[];
};

type Block = Paragraph | Table | TableOfContents;

type SectionDraft = {
  kind: "normal" | "columns";
  column?: { count: number; widths: number[]; space: number };
  children: Block[];
};

// The run formatting in scope: a base per block, modified by inline tokens.
type RunStyle = {
  font: string;
  size: number;
  color: string | undefined;
  bold?: boolean;
  italics?: boolean;
  strike?: boolean;
  underline?: boolean;
  allCaps?: boolean;
  characterSpacing?: number;
  shading?: string;
};

// What a containing block lends to the paragraphs inside it.
type Decoration = {
  borderLeft?: IBorderOptions;
  borderBottom?: IBorderOptions;
  indentLeft?: number;
  run?: Partial<RunStyle>;
  shading?: string;
  line?: number;
  align?: (typeof AlignmentType)[keyof typeof AlignmentType];
};

type ListFrame = {
  reference: "fm-bullets" | "fm-numbers";
  instance: number;
  level: number;
  // The first paragraph of the current item carries the number.
  itemFresh: boolean;
};

// The theme's heading cut, in the numbers Word needs: the size as a multiple
// of the body text, the weight as a number and the width fit the spacing
// multiplies by (the stylesheets' --fm-h-fit). Same source as both
// stylesheets (fastrHeadingStyle), so a re-cut heading travels into Word.
type HeadingCut = { em: number; weight: number; fit: number };
function headingCuts(
  tokens: Parameters<typeof fastrHeadingStyle>[0],
  headingWeight: number,
): Record<FastrHeadingTag, HeadingCut> {
  const out = {} as Record<FastrHeadingTag, HeadingCut>;
  for (const tag of FASTR_HEADING_TAGS) {
    const h = fastrHeadingStyle(tokens, tag);
    out[tag] = {
      em: Number.parseFloat(h.size) || 1,
      fit: fastrHeadingFit(tokens, tag),
      weight: h.weight === "heading"
        ? headingWeight
        : Number.parseInt(h.weight, 10) || headingWeight,
    };
  }
  return out;
}
const HEADING_LEVELS = [
  HeadingLevel.HEADING_1,
  HeadingLevel.HEADING_2,
  HeadingLevel.HEADING_3,
  HeadingLevel.HEADING_4,
  HeadingLevel.HEADING_5,
  HeadingLevel.HEADING_6,
];
const MONO_FONT = "Consolas";
const COLUMN_GAP_PX = 24;

function firstFamily(stack: string): string {
  return stack.split(",")[0].replace(/["']/g, "").trim();
}

function noBorder(): IBorderOptions {
  return { style: BorderStyle.NONE, size: 0, color: "auto" };
}

function noBorders() {
  return {
    top: noBorder(),
    bottom: noBorder(),
    left: noBorder(),
    right: noBorder(),
    insideHorizontal: noBorder(),
    insideVertical: noBorder(),
  };
}

// A paragraph's or heading's own alignment (`{align=…}`), off the class the
// compiler gave it (fm-align-*).
function alignOfClass(cls: string | null): string | undefined {
  return /\bfm-align-(left|center|right|justify)\b/.exec(cls ?? "")?.[1];
}

// The compiler's paragraph alignments as Word's.
const WORD_ALIGN: Record<
  string,
  (typeof AlignmentType)[keyof typeof AlignmentType]
> = {
  left: AlignmentType.LEFT,
  center: AlignmentType.CENTER,
  right: AlignmentType.RIGHT,
  justify: AlignmentType.JUSTIFIED,
};

class Builder {
  private readonly tokens: readonly Token[];
  private readonly input: FastrWordBuildInput;
  private readonly c: Derived;
  // sections=bar's fill and type (`barcolor=`): the ink and the page, as
  // bars have always been, unless the header names another.
  private readonly secBar: { fill: string; ink: string } | undefined;
  // `tables=grid`: every table ruled between its columns and at its sides.
  private readonly gridTables: boolean;
  private readonly page: FastrPageSetup;
  private readonly figureSettings: FastrFigureSettings;
  private readonly sheetPx: [number, number];
  private readonly marginPx: number;
  private readonly columnPx: number;
  private readonly bodyFont: string;
  private readonly headingFont: string;
  private readonly headingWeight: number;
  private readonly headingCuts: Record<FastrHeadingTag, HeadingCut>;
  // A cover's TITLE keeps the theme's cut where a look sets the section
  // headings compact: the title is not a section (in the stylesheets it has
  // a size of its own, --fm-cover-title-size, which a look leaves alone).
  private readonly coverTitleCut: HeadingCut;
  private readonly headingTracking: string;
  private readonly headingCaps: boolean;
  // A look's heading colour and alignment (FastrThemeSpec.headingColor):
  // every heading outside a cover, under a heading's own {align=…}.
  private readonly headingAccent: boolean;
  private readonly headingAlign: "left" | "center" | undefined;
  private readonly numbered: boolean;
  private readonly pageGround: { color: string; palette: Palette } | undefined;
  private readonly embeddedWeight = new Map<string, number>();

  private sections: SectionDraft[] = [];
  private sinks: Block[][] = [];
  private palettes: Palette[] = [];
  private decorations: Decoration[] = [];
  private widths: number[] = [];
  private lists: ListFrame[] = [];
  private instances = { bullets: 0, numbers: 0, steps: 0 };
  private steps: { instance: number; level: number }[] = [];
  private depth = 0;
  private sec = 0;
  private sub = 0;
  private pendingBreak = false;
  private emitted = false;
  private hasToc = false;
  // Inside a `:::cover`: its headings are the title page, not sections.
  private coverDepth = 0;
  // Inside a page template (see heading: only its own heading is a section).
  // The theme's body size, px, and its leading as an "auto" line value
  // (fastrBodyType): every block's size and spacing is a multiple of these.
  private readonly bodyPx: number;
  private readonly bodyLine: number;
  // The theme's list marker (FastrThemeSpec.bullet) for a top-level item.
  private readonly bullet: string;
  // Whether a figure's caption comes before it (FastrThemeSpec.figureCaption).
  private readonly captionAbove: boolean;
  private pageDepth = 0;
  // The figures drawn so far that sit on a dark ground (fastrWordDarkFigures).
  readonly darkFigures = new Set<string>();

  constructor(input: FastrWordBuildInput) {
    this.tokens = input.tokens;
    this.input = input;
    const tokens = fastrResolveThemeTokens(input.theme, input.look);
    const body = fastrBodyType(tokens);
    this.bodyPx = body.sizePx;
    // Word's "auto" line rule counts 240ths of the font's own line.
    this.bodyLine = Math.round(body.leading * 240);
    this.bullet = tokens.bullet ?? "\u2022";
    this.captionAbove = tokens.figureCaption === "above";
    this.c = fastrDerivedColorsFor(tokens, input.colors);
    const settings = readFastrDocumentSettings(input.body);
    this.page = settings.page;
    this.figureSettings = readFastrFigureSettings(input.body);
    this.sheetPx = fastrSheetPx(this.page);
    this.marginPx = fastrPageMarginPx(this.page.margin);
    this.columnPx = this.sheetPx[0] - 2 * this.marginPx;
    this.bodyFont = firstFamily(tokens.fontBody);
    this.headingFont = firstFamily(tokens.fontHeading);
    this.headingWeight = Number.parseInt(tokens.headingWeight, 10) || 700;
    this.headingCuts = headingCuts(tokens, this.headingWeight);
    this.coverTitleCut = input.look?.headingScale === "compact"
      ? headingCuts(
        fastrResolveThemeTokens(input.theme, {
          ...input.look,
          headingScale: undefined,
        }),
        this.headingWeight,
      ).h1
      : this.headingCuts.h1;
    this.headingTracking = tokens.headingTracking;
    this.headingCaps = tokens.headingCase === "uppercase";
    this.headingAccent = tokens.headingColor === "accent";
    this.headingAlign = tokens.headingAlign;
    this.numbered = settings.className.includes("fm-doc--numbered");
    const reportAttrs = fastrReportHeaderAttrs(input.body);
    this.gridTables = reportAttrs?.["tables"] === "grid";
    const bar = fastrSectionBarOf(reportAttrs);
    if (bar.kind === "color") this.secBar = { fill: bar.fill, ink: bar.ink };
    else if (bar.tone !== "ink") {
      const g = this.c.grounds[bar.tone];
      this.secBar = { fill: g.color, ink: g.ink };
    }
    for (const f of input.fonts ?? []) {
      this.embeddedWeight.set(f.name, f.weight);
    }
    const base = basePalette(this.c);
    this.pageGround = this.readPageGround(
      settings.className,
      settings.style,
      base,
    );
    this.palettes.push(this.pageGround?.palette ?? base);
    this.widths.push(this.columnPx);
    this.openSection("normal");
  }

  // `background=ink|accent|warm` (a tone class on the document root) or a
  // literal colour: Word's page colour, with the ink the sheet would use.
  private readPageGround(
    className: string,
    style: string,
    base: Palette,
  ): { color: string; palette: Palette } | undefined {
    const tone = /fm-tone--(paper|ink|accent|warm)/.exec(className)?.[1] as
      | FastrGround
      | undefined;
    if (tone !== undefined && tone !== "paper") {
      const palette = tonePalette(this.c, base, tone);
      return { color: palette.ground, palette };
    }
    const literal = /background-color:\s*([^;]+)/.exec(style)?.[1];
    const hex = cssColorToHex(literal);
    if (hex === undefined) return undefined;
    const light = className.includes("fm-ink--light");
    const dark = className.includes("fm-ink--dark");
    const ink = light ? this.c.lightInk : dark ? this.c.darkInk : base.ink;
    const ground = `#${hex}`;
    return {
      color: ground,
      palette: {
        ...base,
        ground,
        ink,
        inkMuted: mixFastrColor(ink, ground, 0.28),
        border: mixFastrColor(ink, ground, 0.74),
        surface: mixFastrColor(ink, ground, 0.9),
        surfaceAlt: mixFastrColor(ink, ground, 0.84),
        dark: light,
      },
    };
  }

  // ── Output plumbing ───────────────────────────────────────────────────────

  private get pal(): Palette {
    return this.palettes[this.palettes.length - 1];
  }
  private get width(): number {
    return this.widths[this.widths.length - 1];
  }
  private get sink(): Block[] {
    return this.sinks[this.sinks.length - 1];
  }
  private get section(): SectionDraft {
    return this.sections[this.sections.length - 1];
  }

  private openSection(
    kind: SectionDraft["kind"],
    column?: SectionDraft["column"],
  ): void {
    const current = this.sections[this.sections.length - 1];
    // An empty section is replaced rather than left as a blank page.
    if (
      current !== undefined && current.children.length === 0 &&
      this.sinks.length <= 1
    ) {
      this.sections.pop();
    }
    const draft: SectionDraft = { kind, column, children: [] };
    this.sections.push(draft);
    this.sinks = [draft.children];
  }

  private push(block: Block): void {
    this.sink.push(block);
    this.emitted = true;
  }

  private takeBreak(): boolean {
    const b = this.pendingBreak;
    this.pendingBreak = false;
    return b;
  }

  private baseRun(): RunStyle {
    const p = this.pal;
    return {
      font: this.bodyFont,
      size: fastrWordHalfPoints(this.bodyPx),
      color: hexOrUndefined(p.ink),
    };
  }

  // The run base and paragraph properties the enclosing blocks lend.
  private decorated(): {
    run: RunStyle;
    opts: Record<string, unknown>;
    line: number | undefined;
  } {
    let run = this.baseRun();
    const opts: Record<string, unknown> = {};
    let indent = 0;
    let line: number | undefined;
    const borders: Record<string, IBorderOptions> = {};
    for (const d of this.decorations) {
      if (d.run) run = { ...run, ...d.run };
      if (d.indentLeft) indent += d.indentLeft;
      if (d.borderLeft) borders.left = d.borderLeft;
      if (d.borderBottom) borders.bottom = d.borderBottom;
      if (d.shading) {
        opts.shading = {
          type: ShadingType.CLEAR,
          fill: d.shading,
          color: "auto",
        };
      }
      if (d.line) line = d.line;
      if (d.align) opts.alignment = d.align;
    }
    if (indent > 0) opts.indent = { left: indent };
    if (Object.keys(borders).length > 0) opts.border = borders;
    return { run, opts, line };
  }

  private paragraph(
    children: ParagraphChild[],
    extra: Partial<IParagraphOptions> = {},
    spacing: { before?: number; after?: number; line?: number } = {},
  ): Paragraph {
    const { opts, line } = this.decorated();
    const list = this.lists[this.lists.length - 1];
    let numbering: IParagraphOptions["numbering"];
    if (list !== undefined) {
      if (list.itemFresh) {
        numbering = {
          reference: list.reference,
          level: list.level,
          instance: list.instance,
        };
        list.itemFresh = false;
      } else {
        opts.indent = { left: 336 * (list.level + 1) };
      }
    }
    const steps = this.steps[this.steps.length - 1];
    if (
      steps !== undefined && this.depth === steps.level + 1 &&
      numbering === undefined
    ) {
      numbering = { reference: "fm-steps", level: 0, instance: steps.instance };
    }
    return new Paragraph({
      ...(opts as Partial<IParagraphOptions>),
      ...extra,
      numbering: extra.numbering ?? numbering,
      pageBreakBefore: extra.pageBreakBefore ?? this.takeBreak(),
      spacing: {
        before: spacing.before ?? 0,
        after: spacing.after ?? fastrWordTwips(this.bodyPx),
        line: spacing.line ?? line ?? this.bodyLine,
        ...(extra.spacing ?? {}),
      },
      children,
    });
  }

  // ── Inline ────────────────────────────────────────────────────────────────

  private textRun(text: string, s: RunStyle): TextRun {
    return new TextRun({
      text: xmlText(text),
      font: s.font,
      size: s.size,
      color: s.color,
      bold: s.bold === true && !this.embeddedIsBold(s.font),
      italics: s.italics === true,
      strike: s.strike === true,
      underline: s.underline === true ? {} : undefined,
      allCaps: s.allCaps === true,
      characterSpacing: s.characterSpacing,
      shading: s.shading === undefined
        ? undefined
        : { type: ShadingType.CLEAR, fill: s.shading, color: "auto" },
    });
  }

  // A family embedded at a bold weight is already bold: Word must not
  // synthesize a second bold on top of the face.
  private embeddedIsBold(font: string): boolean {
    return (this.embeddedWeight.get(font) ?? 400) >= 600;
  }

  private markStyle(s: RunStyle, m: FastrMarkAttrs): RunStyle {
    const p = this.pal;
    const out: RunStyle = { ...s };
    if (m.role !== undefined) {
      switch (m.role) {
        case "accent":
          out.color = hexOrUndefined(p.accentText);
          if (p.accentText === p.ink) out.bold = true;
          break;
        case "muted":
          out.color = hexOrUndefined(p.inkMuted);
          break;
        default:
          out.color = hexOrUndefined(p.flat ? p.ink : p.semantic[m.role]);
      }
    }
    if (m.color !== undefined) out.color = cssColorToHex(m.color) ?? out.color;
    if (m.highlight !== undefined) out.shading = cssColorToHex(m.highlight);
    if (m.size !== undefined) out.size = Math.round(m.size * 2);
    if (m.underline === true) out.underline = true;
    return out;
  }

  private inline(children: readonly Token[], base: RunStyle): ParagraphChild[] {
    const out: ParagraphChild[] = [];
    const stack: RunStyle[] = [base];
    const cur = () => stack[stack.length - 1];
    let link: { href: string; children: ParagraphChild[] } | undefined;
    const emit = (r: ParagraphChild) => (link ? link.children : out).push(r);
    for (let i = 0; i < children.length; i++) {
      const t = children[i];
      switch (t.type) {
        case "text":
          emit(this.textRun(t.content, cur()));
          break;
        case "softbreak":
        case "hardbreak":
          emit(new TextRun({ break: 1 }));
          break;
        case "strong_open":
          stack.push({ ...cur(), bold: true });
          break;
        case "em_open":
          stack.push({ ...cur(), italics: true });
          break;
        case "s_open":
          stack.push({ ...cur(), strike: true });
          break;
        case "fm_mark_open":
          stack.push(this.markStyle(cur(), (t.meta ?? {}) as FastrMarkAttrs));
          break;
        case "strong_close":
        case "em_close":
        case "s_close":
        case "fm_mark_close":
          if (stack.length > 1) stack.pop();
          break;
        case "code_inline":
          emit(this.textRun(t.content, {
            ...cur(),
            font: MONO_FONT,
            size: Math.round(cur().size * 0.9),
            shading: hexOrUndefined(this.pal.surfaceAlt),
          }));
          break;
        case "link_open": {
          const href = t.attrGet("href") ?? "";
          link = { href, children: [] };
          stack.push({
            ...cur(),
            color: hexOrUndefined(this.pal.accent),
            underline: true,
          });
          break;
        }
        case "link_close": {
          if (stack.length > 1) stack.pop();
          if (link !== undefined) {
            const l = link;
            link = undefined;
            if (/^https?:|^mailto:/i.test(l.href)) {
              out.push(
                new ExternalHyperlink({
                  link: xmlText(l.href),
                  children: l.children,
                }),
              );
            } else {
              out.push(...l.children);
            }
          }
          break;
        }
        case "image": {
          const run = this.inlineImage(t);
          if (run !== undefined) emit(run);
          else emit(this.textRun(inlineText(t.children ?? []), cur()));
          break;
        }
        case "html_inline":
          if (/^<br\s*\/?>$/i.test(t.content.trim())) {
            emit(new TextRun({ break: 1 }));
          } else {
            const text = stripTags(t.content);
            if (text.length > 0) emit(this.textRun(text, cur()));
          }
          break;
        default:
          break;
      }
    }
    if (link !== undefined) out.push(...link.children);
    return out;
  }

  // ── Figures ───────────────────────────────────────────────────────────────

  private resolveEmbed(src: string): FastrWordFigure | undefined {
    const m = /^(figure|image):(.+)$/.exec(src);
    if (!m) return undefined;
    if (m[1] === "image") return this.input.image(m[2]);
    if (this.pal.dark) this.darkFigures.add(m[2]);
    return this.input.figure(m[2]);
  }

  private imageSize(
    fig: FastrWordFigure,
    width: FastrFigureWidth = "normal",
  ): { width: number; height: number } {
    // The figure's share of the column under the page ceiling, exactly as
    // the sheet sizes it (fastr_markdown_blocks.ts, "Figure widths"); a
    // figure taller than the ceiling narrows with its aspect kept, and an
    // image is never stretched past its own pixels. Word has no bleed, so
    // width=full is the column here.
    const maxW = this.width * fastrFigureShare(width);
    const maxH = FASTR_FIGURE_PAGE_CEILING *
      (this.sheetPx[1] - 2 * this.marginPx);
    let w = Math.min(maxW, fig.width);
    let h = w * fig.height / fig.width;
    if (h > maxH) {
      h = maxH;
      w = h * fig.width / fig.height;
    }
    return { width: Math.round(w), height: Math.round(h) };
  }

  private inlineImage(
    t: Token,
    width: FastrFigureWidth = "normal",
  ): ImageRun | undefined {
    const fig = this.resolveEmbed(t.attrGet("src") ?? "");
    if (fig === undefined) return undefined;
    return new ImageRun({
      type: fig.type,
      data: fig.bytes,
      transformation: this.imageSize(fig, width),
    });
  }

  // `cls` is the compiled figure's class list, which carries its width
  // (fm-figure--small etc.): the `{…}` block itself was claimed by the
  // compiler before the token stream got here.
  private figure(
    inline: Token,
    cls = "",
    meta: FastrCaptionMeta | undefined = undefined,
  ): void {
    const img = (inline.children ?? []).find((k) => k.type === "image");
    if (img === undefined) return;
    const caption = inlineText(img.children ?? []).trim();
    const run = this.inlineImage(img, fastrFigureWidthOfClass(cls));
    const p = this.pal;
    if (run === undefined) {
      this.push(this.paragraph([
        this.textRun(`[Missing visualization: ${img.attrGet("src") ?? ""}]`, {
          ...this.baseRun(),
          color: hexOrUndefined(p.semantic.danger),
          size: fastrWordHalfPoints(this.bodyPx * 0.85),
        }),
      ]));
      return;
    }
    const hasCaption = caption.length > 0;
    // The caption placement: the document's `captions=above`, or the
    // theme's (FastrThemeSpec.figureCaption). Above, it opens the figure
    // and is kept with the chart below it.
    const above = hasCaption && (this.captionAbove || meta?.above === true);
    const captionParagraph = () =>
      this.paragraph(
        [
          ...this.captionLabelRuns(meta),
          this.textRun(caption, {
            ...this.baseRun(),
            size: fastrWordHalfPoints(this.bodyPx * 0.85),
            // captionstyle=bold: the whole caption bold in the accent.
            ...(this.figureSettings.strong
              ? {
                bold: true,
                color: hexOrUndefined(this.pal.accentText) ??
                  hexOrUndefined(this.pal.ink),
              }
              : { color: hexOrUndefined(p.inkMuted) }),
          }),
        ],
        above ? { style: "Caption", keepNext: true } : { style: "Caption" },
        above
          ? {
            before: fastrWordTwips(this.bodyPx * 0.6),
            after: fastrWordTwips(this.bodyPx * 0.5),
            line: 336,
          }
          : {
            after: fastrWordTwips(
              this.bodyPx * (meta?.source !== undefined ? 0.3 : 1.6),
            ),
            line: 336,
          },
      );
    const source = meta?.source;
    if (above) this.push(captionParagraph());
    this.push(this.paragraph([run], {
      alignment: AlignmentType.CENTER,
      keepNext: (hasCaption && !above) || source !== undefined,
      keepLines: true,
    }, {
      before: above ? 0 : fastrWordTwips(this.bodyPx * 0.6),
      after: (hasCaption && !above) || source !== undefined
        ? fastrWordTwips(this.bodyPx * 0.5)
        : fastrWordTwips(this.bodyPx * 1.6),
      line: 240,
    }));
    if (hasCaption && !above) this.push(captionParagraph());
    if (source !== undefined) this.push(this.sourceParagraph(source));
  }

  // "Figure 3 :" in bold accent ahead of a caption, when the document
  // numbers its figures (fastr_figure_captions.ts).
  private captionLabelRuns(meta: FastrCaptionMeta | undefined): TextRun[] {
    if (meta?.n === undefined) return [];
    return [
      this.textRun(
        `${fastrCaptionLabel(meta.kind, meta.n, this.figureSettings.lang)} `,
        {
          ...this.baseRun(),
          size: fastrWordHalfPoints(this.bodyPx * 0.85),
          bold: true,
          underline: this.figureSettings.strong,
          color: hexOrUndefined(this.pal.accentText) ??
            hexOrUndefined(this.pal.ink),
        },
      ),
    ];
  }

  // "Source : DHIS2 SNIS", small and muted, closing a figure.
  private sourceParagraph(source: string): Paragraph {
    return this.paragraph(
      [this.textRun(`${fastrSourceLabel(this.figureSettings.lang)} ${source}`, {
        ...this.baseRun(),
        size: fastrWordHalfPoints(this.bodyPx * 0.75),
        color: hexOrUndefined(this.pal.inkMuted),
      })],
      {},
      { after: fastrWordTwips(this.bodyPx * 1.6), line: 336 },
    );
  }

  // A native table's `Table:` caption, opening the table and kept with it.
  private tableCaption(meta: FastrCaptionMeta): void {
    if (meta.caption.length === 0) return;
    this.push(this.paragraph(
      [
        ...this.captionLabelRuns(meta),
        this.textRun(meta.caption, {
          ...this.baseRun(),
          size: fastrWordHalfPoints(this.bodyPx * 0.85),
          color: hexOrUndefined(this.pal.inkMuted),
        }),
      ],
      { style: "Caption", keepNext: true },
      {
        before: fastrWordTwips(this.bodyPx * 0.6),
        after: fastrWordTwips(this.bodyPx * 0.5),
        line: 336,
      },
    ));
  }

  // ── Design blocks, as their text ──────────────────────────────────────────

  // A design block is not imitated. The text it holds joins the flow as
  // ordinary paragraphs and headings, in the ink of whatever it sits in: its
  // own tone goes with its surface. The attribute text comes where the block
  // shows it (kicker above, standfirst below, a card's title first).
  private plainBlock(
    i: number,
    close: number,
    kind: FastrWordPlainBlock,
    attrs: FastrContainerAttrs,
  ): void {
    switch (kind) {
      case "stat":
        this.stat(attrs);
        return;
      case "tiles":
        this.walk(i + 1, close);
        return;
      case "card":
        this.plainLine(attrs["title"], { bold: true }, true);
        this.walk(i + 1, close);
        return;
      case "band":
        this.plainLine(attrs["kicker"], {}, true);
        this.walk(i + 1, close);
        this.plainLine(attrs["sub"]);
        return;
      case "cover":
        this.plainLine(attrs["kicker"], {}, true);
        this.coverDepth++;
        try {
          this.walk(i + 1, close);
        } finally {
          this.coverDepth--;
        }
        this.plainLine(attrs["sub"]);
        // The bulletin layout's issue number and date.
        this.plainLine(attrs["issue"], { bold: true });
        this.plainLine(attrs["date"]);
        // A cover that fills its page is a title page: what follows it
        // starts the next one.
        if (String(attrs["fill"] ?? "").toLowerCase() === "page") {
          this.pendingBreak = true;
        }
        return;
      // A page template is a page of its own: its text, in source order
      // (its reading order), between two page breaks. Its composition and
      // icons stay on screen and in the PDF.
      case "page":
        this.pendingBreak = true;
        this.plainLine(attrs["kicker"], {}, true);
        this.plainLine(attrs["number"], { bold: true }, true);
        this.pageDepth++;
        try {
          this.walk(i + 1, close);
        } finally {
          this.pageDepth--;
        }
        this.plainLine(attrs["delta"], { bold: true });
        this.pendingBreak = true;
        return;
      case "slot":
        this.plainLine(attrs["label"], {}, true);
        this.plainLine(attrs["title"], { bold: true }, true);
        this.walk(i + 1, close);
        this.plainLine(attrs["cite"]);
        return;
    }
  }

  // One line of a block's attribute text, as a paragraph.
  private plainLine(
    value: string | true | undefined,
    style: Partial<RunStyle> = {},
    keepNext = false,
  ): void {
    if (typeof value !== "string" || value.trim().length === 0) return;
    const { run } = this.decorated();
    this.push(
      this.paragraph([this.textRun(value.trim(), { ...run, ...style })], {
        keepNext,
      }),
    );
  }

  // A stat is one line: the value in bold, its label, the change in brackets.
  private stat(attrs: FastrContainerAttrs): void {
    const text = (key: string) => {
      const v = attrs[key];
      return typeof v === "string" && v.trim().length > 0
        ? v.trim()
        : undefined;
    };
    const { run } = this.decorated();
    const value = text("value");
    const label = text("label");
    const delta = text("delta");
    const children: ParagraphChild[] = [];
    if (value !== undefined) {
      children.push(this.textRun(value, { ...run, bold: true }));
    }
    if (label !== undefined) {
      children.push(
        this.textRun(children.length > 0 ? ` ${label}` : label, run),
      );
    }
    if (delta !== undefined) {
      children.push(
        this.textRun(children.length > 0 ? ` (${delta})` : delta, run),
      );
    }
    if (children.length > 0) this.push(this.paragraph(children));
  }

  // ── Block walk ────────────────────────────────────────────────────────────

  build(): Document {
    this.walk(0, this.tokens.length, false);
    return this.document();
  }

  private container(i: number): number {
    const open = this.tokens[i];
    const name = containerName(open);
    const attrs = containerAttrs(open);
    const close = matchingClose(this.tokens, i);
    if (name === "report") return close;
    const breakMode = fastrBreakMode(attrs);
    if (breakMode === "before") this.pendingBreak = true;
    const plain = plainBlockOf(open);
    if (plain !== undefined) {
      this.plainBlock(i, close, plain, attrs);
      if (breakMode === "after") this.pendingBreak = true;
      return close;
    }
    switch (name) {
      case "pagebreak":
        this.pendingBreak = true;
        return close;
      case "contents":
        // A page of its own, as in print (the paged sheet's .fm-toc).
        this.pendingBreak = true;
        this.contents(attrs);
        this.pendingBreak = true;
        break;
      case "callout":
        this.callout(i, close, attrs);
        break;
      case "quote":
        this.quote(i, close, attrs);
        break;
      case "steps":
        this.stepsBlock(i, close, attrs);
        break;
      case "columns":
        this.columns(i, close);
        break;
      case "logos":
        this.logos(attrs);
        break;
      // A sign-off, plainly: each signer's label over what it holds, then
      // the place and date.
      case "signer":
        this.plainLine(attrs["label"], { bold: true }, true);
        this.walk(i + 1, close);
        break;
      case "signoff": {
        this.walk(i + 1, close);
        const at = [attrs["place"], attrs["date"]]
          .filter((v): v is string => typeof v === "string" && v.length > 0)
          .join(", ");
        this.plainLine(at.length > 0 ? at : undefined, { bold: true });
        break;
      }
      default:
        // col outside columns, or an unknown name: its content, plainly.
        this.walk(i + 1, close);
        break;
    }
    if (breakMode === "after") this.pendingBreak = true;
    return close;
  }

  // Walk the tokens strictly between an open and its close, at one more
  // container depth (the document itself is depth 0).
  private walk(from: number, to: number, nested = true): void {
    if (nested) this.depth++;
    const tokens = this.tokens;
    for (let i = from; i < to; i++) {
      const t = tokens[i];
      switch (t.type) {
        case "fm_container_open":
          i = this.container(i);
          break;
        case "heading_open":
          i = this.heading(i);
          break;
        case "paragraph_open":
          i = this.paragraphToken(i);
          break;
        case "table_open":
          i = this.table(i);
          break;
        default:
          // Lists, quotes, spaces, rules and code share the top-level
          // handling: re-dispatch through a one-token view.
          i = this.simple(i);
          break;
      }
    }
    if (nested) this.depth--;
  }

  private simple(i: number): number {
    const t = this.tokens[i];
    switch (t.type) {
      case "fm_space":
        this.push(this.paragraph([], {}, { after: 0, line: this.bodyLine }));
        return i;
      case "bullet_list_open":
      case "ordered_list_open": {
        const bullets = t.type === "bullet_list_open";
        const key = bullets ? "bullets" : "numbers";
        const parentLevel = this.lists.length;
        this.lists.push({
          reference: bullets ? "fm-bullets" : "fm-numbers",
          instance: parentLevel === 0
            ? ++this.instances[key]
            : this.lists[parentLevel - 1].instance,
          level: Math.min(2, parentLevel),
          itemFresh: false,
        });
        return i;
      }
      case "bullet_list_close":
      case "ordered_list_close":
        this.lists.pop();
        return i;
      case "list_item_open": {
        const list = this.lists[this.lists.length - 1];
        if (list) list.itemFresh = true;
        return i;
      }
      case "blockquote_open":
        this.decorations.push({
          borderLeft: {
            style: BorderStyle.SINGLE,
            size: 18,
            color: hexOrUndefined(this.pal.border) ?? "auto",
            space: 12,
          },
          indentLeft: fastrWordTwips(this.bodyPx * 1.1),
          run: { color: hexOrUndefined(this.pal.inkMuted) },
        });
        return i;
      case "blockquote_close":
        this.decorations.pop();
        return i;
      case "hr":
        this.push(this.paragraph([], {
          border: {
            bottom: {
              style: BorderStyle.SINGLE,
              size: 6,
              color: hexOrUndefined(this.pal.border) ?? "auto",
              space: 1,
            },
          },
        }, {
          before: fastrWordTwips(this.bodyPx),
          after: fastrWordTwips(this.bodyPx * 2),
          line: 240,
        }));
        return i;
      case "fence":
      case "code_block":
        this.code(t.content);
        return i;
      case "html_block": {
        const text = stripTags(t.content).trim();
        if (text.length > 0) {
          this.push(this.paragraph([this.textRun(text, this.baseRun())]));
        }
        return i;
      }
      default:
        return i;
    }
  }

  private heading(i: number): number {
    const open = this.tokens[i];
    const inline = this.tokens[i + 1];
    const level = Math.max(
      1,
      Math.min(6, Number.parseInt(open.tag.slice(1), 10) || 1),
    );
    const cut = this.coverDepth > 0 && open.tag === "h1"
      ? this.coverTitleCut
      : this.headingCuts[open.tag as FastrHeadingTag] ??
        { em: 1, weight: this.headingWeight, fit: 1 };
    const px = this.bodyPx * cut.em;
    const p = this.pal;
    const base: RunStyle = {
      font: this.headingFont,
      size: fastrWordHalfPoints(px),
      color: hexOrUndefined(p.ink),
      bold: cut.weight >= 600,
      allCaps: this.headingCaps,
      characterSpacing: trackingTwips(this.headingTracking, px),
    };
    const children: ParagraphChild[] = [];
    // The renderer stamps the numbered ones and their rank (fm-numbered--sec,
    // fm-numbered--sub): a numbered document's sections and subsections, at
    // whatever level it writes them, and a page template's own heading.
    const classes = (open.attrGet("class") ?? "").split(/\s+/);
    // sections=bar: the bar is the paragraph's shading, the heading set in
    // the page's colour on the ink, its number in the accent's ink.
    const bar = classes.includes("fm-secbar");
    const barFill = this.secBar?.fill ?? p.ink;
    const barInk = this.secBar?.ink ?? p.ground;
    if (bar) base.color = hexOrUndefined(barInk);
    else if (this.headingAccent && this.coverDepth === 0) {
      base.color = hexOrUndefined(p.accentText);
    }
    if (this.numbered && classes.includes("fm-numbered")) {
      let prefix: string;
      if (classes.includes("fm-numbered--sec")) {
        this.sec++;
        this.sub = 0;
        prefix = `${this.sec}. `;
      } else {
        this.sub++;
        prefix = `${this.sec}.${this.sub} `;
      }
      children.push(
        this.textRun(prefix, {
          ...base,
          color: bar ? hexOrUndefined(barInk) : hexOrUndefined(p.accentText),
        }),
      );
    }
    children.push(...this.inline(inline?.children ?? [], base));
    const before = px * cut.fit *
      (open.tag === "h1"
        ? FASTR_HEADING_SPACE.sectionTop
        : FASTR_HEADING_SPACE.top);
    // A cover's headings are the title page: its h1 is Word's Title, and
    // none of them is a section the contents field would list.
    // In a page template only its own heading (fm-top) is a section.
    const style = this.coverDepth > 0
      ? (level === 1 ? HeadingLevel.TITLE : undefined)
      : this.pageDepth > 0 &&
          !(open.attrGet("class") ?? "").split(/\s+/).includes("fm-top")
      ? undefined
      : HEADING_LEVELS[level - 1];
    const align = alignOfClass(open.attrGet("class")) ??
      (this.coverDepth === 0 ? this.headingAlign : undefined);
    this.push(this.paragraph(children, {
      heading: style,
      keepNext: true,
      keepLines: true,
      ...(align ? { alignment: WORD_ALIGN[align] } : {}),
      ...(bar
        ? {
          shading: {
            type: ShadingType.CLEAR,
            fill: hexOrUndefined(barFill),
            color: "auto",
          },
        }
        : {}),
    }, {
      before: this.emitted ? fastrWordTwips(before) : 0,
      after: fastrWordTwips(px * cut.fit * FASTR_HEADING_SPACE.bottom),
      line: 288,
    }));
    return i + 2;
  }

  private paragraphToken(i: number): number {
    const open = this.tokens[i];
    const inline = this.tokens[i + 1];
    let end = i + 2;
    if (open.tag === "figure") {
      if (inline?.type === "inline") {
        this.figure(
          inline,
          open.attrGet("class") ?? "",
          (open.meta as { fmCaption?: FastrCaptionMeta } | null)?.fmCaption,
        );
      }
      // The caption and source lines the compiler inserted before the
      // close: the figure above has already written them.
      while (this.tokens[end]?.type === "html_block") end++;
      return end;
    }
    const { run } = this.decorated();
    const children = inline?.type === "inline"
      ? this.inline(inline.children ?? [], run)
      : [];
    const inList = this.lists.length > 0;
    const align = alignOfClass(open.attrGet("class"));
    this.push(
      this.paragraph(children, align ? { alignment: WORD_ALIGN[align] } : {}, {
        after: inList ? fastrWordTwips(this.bodyPx * 0.25) : undefined,
      }),
    );
    return end;
  }

  private code(content: string): void {
    const lines = content.replace(/\n$/, "").split("\n");
    const style: RunStyle = {
      ...this.baseRun(),
      font: MONO_FONT,
      size: fastrWordHalfPoints(this.bodyPx * 0.9),
    };
    lines.forEach((line, k) => {
      this.push(this.paragraph([this.textRun(line, style)], {
        shading: {
          type: ShadingType.CLEAR,
          fill: hexOrUndefined(this.pal.surfaceAlt),
          color: "auto",
        },
        indent: {
          left: fastrWordTwips(this.bodyPx * 1.1),
          right: fastrWordTwips(this.bodyPx * 1.1),
        },
      }, {
        before: k === 0 ? fastrWordTwips(this.bodyPx) : 0,
        after: k === lines.length - 1 ? fastrWordTwips(this.bodyPx) : 0,
        line: 300,
      }));
    });
  }

  // ── Containers ────────────────────────────────────────────────────────────

  private withTone(attrs: FastrContainerAttrs, fn: () => void): void {
    const tone = fastrSurfaceTone(attrs);
    const pushed = tone !== undefined && tone !== "default";
    if (pushed) {
      this.palettes.push(tonePalette(this.c, basePalette(this.c), tone));
    }
    try {
      fn();
    } finally {
      if (pushed) this.palettes.pop();
    }
  }

  private collect(from: number, to: number): Block[] {
    const out: Block[] = [];
    this.sinks.push(out);
    try {
      this.walk(from, to);
    } finally {
      this.sinks.pop();
    }
    return out;
  }

  // A shaded one-cell table: the callout's panel and the steps' frame.
  private panel(
    children: Block[],
    o: {
      fill: string;
      left?: IBorderOptions;
      frame?: IBorderOptions;
      padX: number;
      padY: number;
    },
  ): Table {
    const width = fastrWordTwips(this.width);
    const b = o.frame ?? noBorder();
    return new Table({
      width: { size: width, type: WidthType.DXA },
      columnWidths: [width],
      layout: TableLayoutType.FIXED,
      borders: noBorders(),
      rows: [
        new TableRow({
          cantSplit: true,
          children: [
            new TableCell({
              width: { size: width, type: WidthType.DXA },
              shading: { type: ShadingType.CLEAR, fill: o.fill, color: "auto" },
              margins: {
                top: fastrWordTwips(o.padY),
                bottom: fastrWordTwips(o.padY),
                left: fastrWordTwips(o.padX),
                right: fastrWordTwips(o.padX),
              },
              borders: { top: b, bottom: b, right: b, left: o.left ?? b },
              children: children.length > 0
                ? children as (Paragraph | Table)[]
                : [new Paragraph({})],
            }),
          ],
        }),
      ],
    });
  }

  private callout(i: number, close: number, attrs: FastrContainerAttrs): void {
    const kindRaw = String(attrs["kind"] ?? "note").toLowerCase();
    const kind =
      ["note", "info", "success", "warning", "danger"].includes(kindRaw)
        ? kindRaw
        : "note";
    this.withTone(attrs, () => {
      const p = this.pal;
      const toned = fastrSurfaceTone(attrs) !== undefined;
      const color = toned
        ? p.accent
        : kind === "note"
        ? p.accentText
        : p.semantic[kind as keyof FastrThemeSemantic];
      const padX = this.bodyPx * 1.2;
      const padY = this.bodyPx;
      this.widths.push(this.width - 2 * padX - 4);
      const children: Block[] = [];
      const title = attrs["title"];
      this.sinks.push(children);
      try {
        if (typeof title === "string" && title.length > 0) {
          this.push(this.paragraph(
            [this.textRun(title, {
              font: this.headingFont,
              size: fastrWordHalfPoints(this.bodyPx),
              color: hexOrUndefined(color),
              bold: true,
            })],
            { keepNext: true },
            { after: fastrWordTwips(this.bodyPx * 0.35), line: 300 },
          ));
        }
        this.walk(i + 1, close);
      } finally {
        this.sinks.pop();
        this.widths.pop();
      }
      // The last paragraph inside a panel brings no bottom margin to it.
      const fill = hexOrUndefined(toned ? p.ground : p.surface) ?? "auto";
      this.push(this.panel(children, {
        fill,
        left: {
          style: BorderStyle.SINGLE,
          size: 24,
          color: hexOrUndefined(color) ?? "auto",
        },
        padX,
        padY,
      }));
      this.spaceAfter(this.bodyPx * 1.5);
    });
  }

  // A table cannot carry spacing after it; a slim empty paragraph does.
  private spaceAfter(px: number): void {
    this.push(
      new Paragraph({
        spacing: {
          before: 0,
          after: 0,
          line: fastrWordTwips(px),
          lineRule: LineRuleType.EXACT,
        },
      }),
    );
  }

  private quote(i: number, close: number, attrs: FastrContainerAttrs): void {
    this.withTone(attrs, () => {
      const p = this.pal;
      const size = this.bodyPx * 1.2;
      this.decorations.push({
        borderLeft: {
          style: BorderStyle.SINGLE,
          size: 24,
          color: hexOrUndefined(p.accent) ?? "auto",
          space: 14,
        },
        indentLeft: fastrWordTwips(this.bodyPx * 1.2),
        run: {
          font: this.headingFont,
          size: fastrWordHalfPoints(size),
          color: hexOrUndefined(p.ink),
        },
        line: 348,
        shading: fastrSurfaceTone(attrs) !== undefined
          ? hexOrUndefined(p.ground)
          : undefined,
      });
      try {
        this.walk(i + 1, close);
        const cite = attrs["cite"];
        if (typeof cite === "string" && cite.length > 0) {
          this.push(this.paragraph(
            [this.textRun(cite, {
              font: this.bodyFont,
              size: fastrWordHalfPoints(size * 0.72),
              color: hexOrUndefined(p.inkMuted),
            })],
            {},
            { before: 0, line: 300 },
          ));
        }
      } finally {
        this.decorations.pop();
      }
    });
  }

  private stepsBlock(
    i: number,
    close: number,
    attrs: FastrContainerAttrs,
  ): void {
    this.withTone(attrs, () => {
      const p = this.pal;
      const instance = ++this.instances.steps;
      const padX = this.bodyPx * 1.2;
      this.widths.push(this.width - 2 * padX - 2);
      this.steps.push({ instance, level: this.depth });
      this.decorations.push({
        borderBottom: {
          style: BorderStyle.SINGLE,
          size: 6,
          color: hexOrUndefined(p.border) ?? "auto",
          space: 8,
        },
      });
      let children: Block[];
      try {
        children = this.collect(i + 1, close);
      } finally {
        this.decorations.pop();
        this.steps.pop();
        this.widths.pop();
      }
      const toned = fastrSurfaceTone(attrs) !== undefined;
      this.push(this.panel(children, {
        fill: hexOrUndefined(toned ? p.ground : p.surface) ?? "auto",
        frame: {
          style: BorderStyle.SINGLE,
          size: 6,
          color: hexOrUndefined(p.border) ?? "auto",
        },
        padX,
        padY: this.bodyPx * 0.5,
      }));
      this.spaceAfter(this.bodyPx * 1.6);
    });
  }

  // A logos row: its logos side by side at the row's height, as the sheet
  // lays them out (report_fastr_css.ts .fm-logos). A row wider than the
  // column scales down whole, aspects kept.
  private logos(attrs: FastrContainerAttrs): void {
    const heightEm = FASTR_LOGO_ROW_EM[fastrLogoSize(attrs)];
    const gap = this.bodyPx * 1.6;
    const figs = fastrLogoImageIds(attrs)
      .map((id) => this.input.image(id))
      .filter((f): f is FastrWordFigure =>
        f !== undefined && f.width > 0 && f.height > 0
      );
    if (figs.length === 0) return;
    let h = this.bodyPx * heightEm;
    const widths = () => figs.map((f) => h * f.width / f.height);
    const total = widths().reduce((a, b) => a + b, 0) + gap * (figs.length - 1);
    if (total > this.width) {
      h *= (this.width - gap * (figs.length - 1)) /
        (total - gap * (figs.length - 1));
    }
    const children: ParagraphChild[] = [];
    figs.forEach((f, k) => {
      if (k > 0) {
        children.push(
          new TextRun({
            text: "\u00a0".repeat(6),
            size: fastrWordHalfPoints(this.bodyPx),
          }),
        );
      }
      children.push(
        new ImageRun({
          type: f.type,
          data: f.bytes,
          transformation: {
            width: Math.round(h * f.width / f.height),
            height: Math.round(h),
          },
        }),
      );
    });
    const align = fastrLogoAlign(attrs);
    this.push(this.paragraph(children, {
      alignment: align === "center"
        ? AlignmentType.CENTER
        : align === "right"
        ? AlignmentType.RIGHT
        : align === "spread"
        ? AlignmentType.DISTRIBUTE
        : AlignmentType.LEFT,
      keepLines: true,
    }, {
      before: fastrWordTwips(this.bodyPx * 1.2),
      after: fastrWordTwips(this.bodyPx * 1.2),
      line: 240,
    }));
  }

  private contents(attrs: FastrContainerAttrs): void {
    const { title, depth } = fastrTocOptions(attrs);
    const p = this.pal;
    if (title !== undefined && title.length > 0) {
      this.push(this.paragraph(
        [this.textRun(title, {
          font: this.headingFont,
          size: fastrWordHalfPoints(this.bodyPx * 0.85),
          color: hexOrUndefined(p.accentText),
          bold: this.headingWeight >= 600,
          allCaps: this.headingCaps,
        })],
        { keepNext: true },
        {
          before: fastrWordTwips(this.bodyPx * 1.6),
          after: fastrWordTwips(this.bodyPx * 0.7),
          line: 300,
        },
      ));
    }
    this.hasToc = true;
    // The field cannot carry the page break itself: an empty paragraph
    // takes it when no title line did.
    if (this.pendingBreak) {
      this.push(this.paragraph([], {}, { before: 0, after: 0 }));
    }
    this.push(
      new TableOfContents(xmlText(title ?? "Contents"), {
        hyperlink: true,
        headingStyleRange: `1-${depth}`,
      }),
    );
    this.spaceAfter(this.bodyPx * 1.6);
  }

  private columns(i: number, close: number): void {
    // The direct col children and their spans.
    const cols: { open: number; close: number; span: number }[] = [];
    for (let k = i + 1; k < close; k++) {
      const t = this.tokens[k];
      if (t.type !== "fm_container_open") continue;
      const end = matchingClose(this.tokens, k);
      if (containerName(t) === "col") {
        const span = Number.parseInt(
          String(containerAttrs(t)["span"] ?? "1"),
          10,
        );
        cols.push({
          open: k,
          close: end,
          span: Number.isFinite(span) ? Math.min(4, Math.max(1, span)) : 1,
        });
      }
      k = end;
    }
    // Only a top-level columns block becomes Word columns; nested, its cols
    // simply follow one another.
    if (
      cols.length < 2 || this.sinks.length !== 1 ||
      this.section.kind === "columns"
    ) {
      this.walk(i + 1, close);
      return;
    }
    const spans = cols.reduce((a, c) => a + c.span, 0);
    const gapPx = COLUMN_GAP_PX;
    const usable = this.width - gapPx * (cols.length - 1);
    const widthsPx = cols.map((c) => usable * c.span / spans);
    this.openSection("columns", {
      count: cols.length,
      widths: widthsPx.map((w) => fastrWordTwips(w)),
      space: fastrWordTwips(gapPx),
    });
    cols.forEach((c, k) => {
      if (k > 0) {
        this.push(
          new Paragraph({
            spacing: {
              before: 0,
              after: 0,
              line: 20,
              lineRule: LineRuleType.EXACT,
            },
            children: [new ColumnBreak()],
          }),
        );
      }
      this.widths.push(widthsPx[k]);
      try {
        this.walk(c.open + 1, c.close);
      } finally {
        this.widths.pop();
      }
    });
    this.openSection("normal");
  }

  private table(i: number): number {
    const tokens = this.tokens;
    const caption = (tokens[i].meta as { fmCaption?: FastrCaptionMeta } | null)
      ?.fmCaption;
    if (caption !== undefined) this.tableCaption(caption);
    let end = i;
    for (let k = i + 1; k < tokens.length; k++) {
      if (
        tokens[k].type === "table_close" && tokens[k].level === tokens[i].level
      ) {
        end = k;
        break;
      }
    }
    type Cell = {
      children: readonly Token[];
      header: boolean;
      align: string | null;
    };
    const rows: { header: boolean; cells: Cell[] }[] = [];
    let inHead = false;
    let row: { header: boolean; cells: Cell[] } | undefined;
    for (let k = i + 1; k < end; k++) {
      const t = tokens[k];
      if (t.type === "thead_open") inHead = true;
      else if (t.type === "thead_close") inHead = false;
      else if (t.type === "tr_open") row = { header: inHead, cells: [] };
      else if (t.type === "tr_close" && row) {
        rows.push(row);
        row = undefined;
      } else if ((t.type === "th_open" || t.type === "td_open") && row) {
        const inline = tokens[k + 1];
        const style = t.attrGet("style") ?? "";
        const align = /text-align:\s*(left|center|right)/.exec(style)?.[1] ??
          null;
        row.cells.push({
          children: inline?.type === "inline" ? inline.children ?? [] : [],
          header: t.type === "th_open",
          align,
        });
      }
    }
    if (rows.length === 0) return end;
    const colCount = Math.max(...rows.map((r) => r.cells.length));
    const weights = Array.from(
      { length: colCount },
      (_, c) =>
        Math.max(
          4,
          Math.min(
            60,
            ...rows.map((r) => inlineText(r.cells[c]?.children ?? []).length),
          ),
        ),
    );
    const sum = weights.reduce((a, b) => a + b, 0);
    const total = fastrWordTwips(this.width);
    const widths = weights.map((w) => Math.round(total * w / sum));
    const p = this.pal;
    const fontPx = this.bodyPx * 0.94;
    const hair: IBorderOptions = {
      style: BorderStyle.SINGLE,
      size: 6,
      color: hexOrUndefined(p.border) ?? "auto",
    };
    const heavy: IBorderOptions = {
      style: BorderStyle.SINGLE,
      size: 12,
      color: hexOrUndefined(p.ink) ?? "auto",
    };
    const docRows = rows.map((r) =>
      new TableRow({
        cantSplit: true,
        tableHeader: r.header,
        children: Array.from({ length: colCount }, (_, c) => {
          const cell = r.cells[c] ??
            { children: [], header: r.header, align: null };
          const base: RunStyle = {
            ...this.baseRun(),
            size: fastrWordHalfPoints(fontPx),
            bold: cell.header,
          };
          return new TableCell({
            width: { size: widths[c], type: WidthType.DXA },
            shading: cell.header
              ? {
                type: ShadingType.CLEAR,
                fill: hexOrUndefined(p.surfaceAlt),
                color: "auto",
              }
              : undefined,
            margins: {
              top: fastrWordTwips(fontPx * 0.5),
              bottom: fastrWordTwips(fontPx * 0.5),
              left: fastrWordTwips(fontPx * 0.7),
              right: fastrWordTwips(fontPx * 0.7),
            },
            borders: {
              top: noBorder(),
              left: this.gridTables ? hair : noBorder(),
              right: this.gridTables ? hair : noBorder(),
              bottom: cell.header ? heavy : hair,
            },
            children: [
              new Paragraph({
                alignment: cell.align === "center"
                  ? AlignmentType.CENTER
                  : cell.align === "right"
                  ? AlignmentType.RIGHT
                  : AlignmentType.LEFT,
                spacing: { before: 0, after: 0, line: 336 },
                children: this.inline(cell.children, base),
              }),
            ],
          });
        }),
      })
    );
    if (this.pendingBreak) {
      // A table cannot break the page before itself; the slim paragraph can.
      this.push(
        new Paragraph({
          pageBreakBefore: this.takeBreak(),
          spacing: {
            before: 0,
            after: 0,
            line: 20,
            lineRule: LineRuleType.EXACT,
          },
        }),
      );
    }
    this.push(
      new Table({
        width: { size: total, type: WidthType.DXA },
        columnWidths: widths,
        layout: TableLayoutType.FIXED,
        borders: noBorders(),
        rows: docRows,
      }),
    );
    this.spaceAfter(this.bodyPx * 1.4);
    return end;
  }

  // ── The document ──────────────────────────────────────────────────────────

  // A furniture colour (FastrPageFurniture): a tone's ground by the palette,
  // a literal as written.
  private furnitureHex(css: string): string | undefined {
    const p = this.pageGround?.palette ?? basePalette(this.c);
    const tone = /^var\(--fm-([a-z]+)(?:-ground)?\)$/.exec(css)?.[1];
    if (tone === "accent") return hexOrUndefined(p.accent);
    if (tone === "ink") return hexOrUndefined(p.ink);
    if (tone === "paper") return hexOrUndefined(p.surface);
    if (tone === "warm") return hexOrUndefined(p.semantic.danger);
    return hexOrUndefined(css);
  }

  // The running header, centred, when the document sets one.
  private header(): Header | undefined {
    const text = this.page.furniture?.header;
    if (text === undefined) return undefined;
    const p = this.pageGround?.palette ?? basePalette(this.c);
    return new Header({
      children: [
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: 0, after: 0, line: 240 },
          children: [
            this.textRun(text, {
              font: this.bodyFont,
              size: 17,
              color: hexOrUndefined(p.inkMuted),
            }),
          ],
        }),
      ],
    });
  }

  // The footer's rule: a one-row table of equal cells, one per colour, the
  // column's width, three pixels tall (Word draws no multi-coloured rule).
  private footerRule(): Table | undefined {
    const colors = (this.page.furniture?.footerRule ?? [])
      .map((c) => this.furnitureHex(c))
      .filter((c): c is string => c !== undefined);
    if (colors.length === 0) return undefined;
    const total = fastrWordTwips(this.columnPx);
    const none = { style: BorderStyle.NONE, size: 0, color: "auto" };
    return new Table({
      layout: TableLayoutType.FIXED,
      width: { size: total, type: WidthType.DXA },
      columnWidths: colors.map(() => Math.round(total / colors.length)),
      borders: {
        top: none,
        bottom: none,
        left: none,
        right: none,
        insideHorizontal: none,
        insideVertical: none,
      },
      rows: [
        new TableRow({
          height: { value: fastrWordTwips(3), rule: HeightRule.EXACT },
          children: colors.map((fill) =>
            new TableCell({
              width: {
                size: Math.round(total / colors.length),
                type: WidthType.DXA,
              },
              shading: { type: ShadingType.CLEAR, fill, color: "auto" },
              margins: { top: 0, bottom: 0, left: 0, right: 0 },
              children: [
                new Paragraph({
                  spacing: { before: 0, after: 0, line: 20 },
                  children: [],
                }),
              ],
            })
          ),
        }),
      ],
    });
  }

  private footer(): Footer {
    const p = this.pageGround?.palette ?? basePalette(this.c);
    const furniture = this.page.furniture;
    const style: RunStyle = {
      font: this.bodyFont,
      size: 17,
      color: hexOrUndefined(p.inkMuted),
    };
    const rule = this.footerRule();
    return new Footer({
      children: [
        new Paragraph({
          tabStops: [{
            type: TabStopType.RIGHT,
            position: fastrWordTwips(this.columnPx),
          }],
          spacing: { before: 0, after: 0, line: 240 },
          children: [
            this.textRun(
              furniture?.footer === null
                ? ""
                : furniture?.footer ?? this.input.title,
              style,
            ),
            new TextRun({
              font: style.font,
              size: style.size,
              color: style.color,
              children: furniture?.pageNumbers === false ? [] : [
                new Tab(),
                `${xmlText(this.input.footer.pageWord)} `,
                PageNumber.CURRENT,
                ` ${xmlText(this.input.footer.ofWord)} `,
                PageNumber.TOTAL_PAGES,
              ],
            }),
          ],
        }),
        ...(rule === undefined ? [] : [rule]),
      ],
    });
  }

  // The frame (FastrPageFurniture) as Word's own page borders, inset from
  // the page's edge as the sheet insets it.
  private pageBorders(): IPageBordersOptions | undefined {
    const frame = this.page.furniture?.frame;
    if (frame === undefined) return undefined;
    const color = this.furnitureHex(frame.color) ?? "auto";
    const g = fastrFrameGeometry(frame.style, this.marginPx);
    const side = {
      style: frame.style === "double"
        ? BorderStyle.THICK_THIN_SMALL_GAP
        : frame.style === "heavy"
        ? BorderStyle.THICK_THIN_MEDIUM_GAP
        : BorderStyle.SINGLE,
      // Word's broadest border is 12pt: a mat is that, at the page's edge.
      size: frame.style === "line"
        ? 6
        : frame.style === "heavy"
        ? 48
        : frame.style === "mat"
        ? 96
        : 24,
      color,
      space: frame.style === "mat"
        ? 0
        : Math.min(31, Math.round(g.inset * 0.75)),
    };
    return {
      pageBorders: {
        display: PageBorderDisplay.ALL_PAGES,
        offsetFrom: PageBorderOffsetFrom.PAGE,
      },
      pageBorderTop: side,
      pageBorderRight: side,
      pageBorderBottom: side,
      pageBorderLeft: side,
    };
  }

  private pageProperties(): NonNullable<ISectionPropertiesOptions["page"]> {
    const [w, h] = this.sheetPx;
    const m = fastrWordTwips(this.marginPx);
    return {
      size: {
        width: fastrWordTwips(w),
        height: fastrWordTwips(h),
        orientation: this.page.orientation === "landscape"
          ? PageOrientation.LANDSCAPE
          : PageOrientation.PORTRAIT,
      },
      margin: {
        top: m,
        right: m,
        bottom: m,
        left: m,
        header: this.page.furniture?.header === undefined
          ? 0
          : Math.round(m / 2),
        footer: Math.round(m / 2),
      },
      ...(this.pageBorders() === undefined
        ? {}
        : { borders: this.pageBorders() }),
    };
  }

  private document(): Document {
    const drafts = this.sections.filter((s, k) =>
      s.children.length > 0 || k === 0
    );
    const p = this.pageGround?.palette ?? basePalette(this.c);
    const sections = drafts.map((s, k) => {
      const prev = drafts[k - 1];
      const continuous = s.kind === "columns" || prev?.kind === "columns";
      const properties: ISectionPropertiesOptions = {
        page: this.pageProperties(),
        type: k === 0
          ? undefined
          : continuous
          ? SectionType.CONTINUOUS
          : SectionType.NEXT_PAGE,
        column: s.column === undefined ? { count: 1 } : {
          count: s.column.count,
          space: s.column.space,
          equalWidth: false,
          children: s.column.widths.map((w) =>
            new Column({ width: w, space: s.column!.space })
          ),
        },
      };
      return {
        properties,
        footers: { default: this.footer() },
        ...(this.header() === undefined
          ? {}
          : { headers: { default: this.header()! } }),
        children: s.children,
      };
    });
    const headingStyles = HEADING_LEVELS.map((id, k) => {
      const tag = `h${k + 1}` as FastrHeadingTag;
      const cut = this.headingCuts[tag];
      const px = this.bodyPx * cut.em;
      return {
        id,
        name: `Heading ${k + 1}`,
        basedOn: "Normal",
        next: "Normal",
        quickFormat: true,
        run: {
          font: this.headingFont,
          size: fastrWordHalfPoints(px),
          bold: cut.weight >= 600 && !this.embeddedIsBold(this.headingFont),
          color: hexOrUndefined(this.headingAccent ? p.accentText : p.ink),
          allCaps: this.headingCaps,
          characterSpacing: trackingTwips(this.headingTracking, px),
        },
        paragraph: {
          ...(this.headingAlign !== undefined
            ? { alignment: WORD_ALIGN[this.headingAlign] }
            : {}),
          spacing: {
            before: fastrWordTwips(
              px * cut.fit *
                (tag === "h1"
                  ? FASTR_HEADING_SPACE.sectionTop
                  : FASTR_HEADING_SPACE.top),
            ),
            after: fastrWordTwips(px * cut.fit * FASTR_HEADING_SPACE.bottom),
            line: 288,
          },
          keepNext: true,
          keepLines: true,
          outlineLevel: k,
        },
      };
    });
    const bulletLevels = [0, 1, 2].map((level) => ({
      level,
      format: LevelFormat.BULLET,
      text: level === 0 ? this.bullet : level === 1 ? "◦" : "▪",
      alignment: AlignmentType.LEFT,
      style: {
        paragraph: { indent: { left: 336 * (level + 1), hanging: 336 } },
      },
    }));
    const numberLevels = [0, 1, 2].map((level) => ({
      level,
      format: LevelFormat.DECIMAL,
      text: `%${level + 1}.`,
      alignment: AlignmentType.LEFT,
      style: {
        paragraph: { indent: { left: 336 * (level + 1), hanging: 336 } },
      },
    }));
    return new Document({
      creator: "FASTR Analytics",
      title: xmlText(this.input.title),
      features: { updateFields: this.hasToc },
      // docx types the bytes as a Node Buffer; a Uint8Array is what it reads.
      fonts: (this.input.fonts ?? []).map((f) => ({
        name: f.name,
        data: f.data,
      })) as unknown as IPropertiesOptions["fonts"],
      background: this.pageGround === undefined
        ? undefined
        : { color: hexOrUndefined(this.pageGround.color) },
      styles: {
        default: {
          document: {
            run: {
              font: this.bodyFont,
              size: fastrWordHalfPoints(this.bodyPx),
              color: hexOrUndefined(p.ink),
            },
            paragraph: {
              spacing: {
                line: this.bodyLine,
                after: fastrWordTwips(this.bodyPx),
              },
            },
          },
        },
        paragraphStyles: [
          ...headingStyles,
          {
            id: "Caption",
            name: "Caption",
            basedOn: "Normal",
            next: "Normal",
            quickFormat: true,
            run: {
              size: fastrWordHalfPoints(this.bodyPx * 0.85),
              color: hexOrUndefined(p.inkMuted),
            },
            paragraph: {
              spacing: {
                before: 0,
                after: fastrWordTwips(this.bodyPx * 1.6),
                line: 336,
              },
            },
          },
        ],
      },
      numbering: {
        config: [
          { reference: "fm-bullets", levels: bulletLevels },
          { reference: "fm-numbers", levels: numberLevels },
          {
            reference: "fm-steps",
            levels: [{
              level: 0,
              format: LevelFormat.DECIMAL_ZERO,
              text: "%1",
              alignment: AlignmentType.LEFT,
              style: {
                run: {
                  font: this.headingFont,
                  size: fastrWordHalfPoints(this.bodyPx * 0.85),
                  bold: !this.embeddedIsBold(this.headingFont),
                  color: hexOrUndefined(p.accentText),
                },
                paragraph: {
                  indent: {
                    left: fastrWordTwips(this.bodyPx * 3),
                    hanging: fastrWordTwips(this.bodyPx * 3),
                  },
                },
              },
            }],
          },
        ],
      },
      sections,
    });
  }
}

// Build the Word document for a FASTR Markdown report; the caller packs the
// Document with docx's Packer.
export function buildFastrWordDocument(input: FastrWordBuildInput): Document {
  return new Builder(input).build();
}

// The figures that stand on a dark ground in the Word document (a dark page
// ground, or a toned callout, quote or steps block): the ones to draw in
// light ink. Asked before the figures are drawn, so the walk resolves none.
// A figure inside a design block stands on the page here, whatever ground
// the block gives it on screen.
export function fastrWordDarkFigures(
  input: Omit<FastrWordBuildInput, "figure" | "image" | "fonts">,
): Set<string> {
  const builder = new Builder({
    ...input,
    figure: () => undefined,
    image: () => undefined,
  });
  builder.build();
  return builder.darkFigures;
}

// ── Small helpers ─────────────────────────────────────────────────────────────

// A heading's tracking (`-0.01em`) in twentieths of a point at its size.
function trackingTwips(tracking: string, px: number): number | undefined {
  const m = /^(-?[\d.]+)em$/.exec(tracking.trim());
  if (!m) return undefined;
  const v = Number.parseFloat(m[1]);
  if (!Number.isFinite(v) || v === 0) return undefined;
  return fastrWordTwips(v * px);
}

function inlineText(children: readonly Token[]): string {
  let out = "";
  for (const t of children) {
    if (t.type === "text" || t.type === "code_inline") out += t.content;
    else if (t.type === "softbreak" || t.type === "hardbreak") out += " ";
    else if (t.type === "image") out += inlineText(t.children ?? []);
  }
  return out;
}

function stripTags(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[ \t]+/g, " ");
}

function decodeBase64Bytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

// A data URL's bytes and image type for docx, or undefined for a type Word
// cannot embed.
export function dataUrlToWordImage(
  dataUrl: string,
  width: number,
  height: number,
): FastrWordFigure | undefined {
  const m = /^data:image\/(\w+);base64,(.+)$/s.exec(dataUrl);
  if (!m) return undefined;
  const raw = m[1].toLowerCase();
  const type = raw === "jpeg" ? "jpg" : raw;
  if (type !== "png" && type !== "jpg" && type !== "gif" && type !== "bmp") {
    return undefined;
  }
  return { bytes: decodeBase64Bytes(m[2]), width, height, type };
}
