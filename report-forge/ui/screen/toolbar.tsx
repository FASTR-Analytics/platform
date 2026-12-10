// ⚠️  SYNCED FROM report-forge (github.com/NicholasWillmott/report-forge)
// ⚠️  DO NOT EDIT HERE - changes are overwritten on the next sync.
//     Edit the report-forge repo, then run its ./sync.

import {
  MenuDivider,
  MenuFlyout,
  PopoverRow,
  ToolbarDivider as Divider,
  ToolbarPopover as Popover,
  ToolbarRow,
  ToolButton,
} from "../toolbar_primitives.tsx";
import {
  buildFastrCoverTileCss,
  buildFastrReportCss,
  buildFastrTemplateTileCss,
  cardTilesSnippet,
  columnsSnippet,
  coverSnippet,
  FASTR_BLOCK_SNIPPETS,
  FASTR_COVER_LAYOUTS,
  FASTR_COVER_LOGO_POSITIONS,
  FASTR_COVER_PRESETS,
  FASTR_FRAME_STYLES,
  FASTR_INK_ROLES,
  FASTR_LOGO_ALIGNS,
  FASTR_LOGO_SIZES,
  FASTR_OFFICIAL_COVER_PRESETS,
  FASTR_PAGE_TEMPLATES,
  FASTR_TOC_DEFAULT_DEPTH,
  FASTR_TONES,
  type FastrAlign,
  type FastrBlockName,
  fastrCoverAccentsOf,
  type FastrCoverColorPart,
  fastrCoverColorParts,
  type FastrCoverLogoPosition,
  fastrCoverLogosAlign,
  type FastrCoverPreset,
  type FastrFencePatch,
  fastrFrameGeometry,
  type FastrFrameStyle,
  type FastrInkRole,
  fastrLogoAlign,
  fastrLogoImageIds,
  fastrLogoSize,
  type FastrOpenFence,
  type FastrPageTemplate,
  type FastrReportTheme,
  fastrSurfaceTone,
  type FastrThemeColorOverride,
  fastrThemeIds,
  type FastrLook,
  fastrThemeTokens,
  type FastrTone,
  fastrToneOf,
  isFastrBlockName,
  isFastrBottomLogos,
  renderFastrMarkdownToHtml,
  statTilesSnippet,
  STEPS_MAX_PICK,
  stepsSnippet,
  type TableCellAction,
  TILES_MAX_COLS,
} from "../../engine/mod.ts";
import { plural, t3 } from "../../engine/i18n.ts";
import {
  createMemo,
  createSignal,
  createUniqueId,
  For,
  type JSX,
  Match,
  onCleanup,
  Show,
  Switch,
} from "solid-js";
import {
  Button,
  DraftInput,
  Icon,
  Modal,
  type ModalProps,
  openModal,
} from "../kit/mod.ts";
import { Portal } from "solid-js/web";
import { fastrThemeLabel } from "./fastr_theme_labels.ts";
import {
  fastrBlockLabel,
  fastrBlockShortLabel,
  fastrCoverLayoutLabel,
  fastrLogoAlignLabel,
  fastrLogoSizeLabel,
  fastrRoleLabel,
  fastrTemplateAddItemLabel,
  fastrTemplateAreaLabel,
  fastrTemplateLabel,
  fastrToneLabel,
} from "../editor/fastr_block_labels.ts";
import type {
  ReportBlockContext,
  ReportEditorApi,
} from "../editor/body_editor.tsx";

// The "Fixed colours" swatches. The toolbar draws its own grid (its colour
// popover is a toolbar surface, not a colour-picker control), so the palette
// lives here.
// Six per row, matching the grid below: blues, reds, greens, yellows and
// purples, then greys and the two extremes.
const FIXED_COLORS: string[] = [
  "#e3f2fd",
  "#90caf9",
  "#42a5f5",
  "#1e88e5",
  "#1565c0",
  "#0d47a1",
  "#ffcdd2",
  "#ef9a9a",
  "#ef5350",
  "#e53935",
  "#ff7043",
  "#ff9800",
  "#c8e6c9",
  "#81c784",
  "#4caf50",
  "#2e7d32",
  "#ffee58",
  "#fdd835",
  "#e1bee7",
  "#ab47bc",
  "#7b1fa2",
  "#4e342e",
  "#e0e0e0",
  "#bdbdbd",
  "#9e9e9e",
  "#757575",
  "#424242",
  "#212121",
  "#ffffff",
  "#000000",
];

// FIXED_COLORS beside a theme swatch, six to a row as there: the swatch and
// five neutrals, the three hue rows, the purples and brown with two greys.
const THEMED_FIXED_COLORS: string[] = [
  "#ffffff",
  "#e0e0e0",
  "#9e9e9e",
  "#424242",
  "#000000",
  ...FIXED_COLORS.slice(0, 18),
  "#e1bee7",
  "#ab47bc",
  "#7b1fa2",
  "#4e342e",
  "#757575",
  "#212121",
];

// The FASTR Markdown toolbar, under the report header — laid out like Google
// Docs: a MENU row (Insert and Page open dropdown menus) above ONE persistent
// toolbar row. The toolbar row adapts to what was last clicked: an embed's
// controls replace the text controls while a figure/image is selected, and a
// block segment (the fence's own attributes) appends while the caret sits
// inside a `:::` block — the text controls stay, since the caret is still in
// text.
//
// Every control writes a role name, never a colour; the one exception is the
// literal background picker, which says so. The toolbar row is Google Docs'
// PILL: one rounded tinted strip of flat buttons (hover tint, primary-subtle
// fill when active) in thin-divided groups, dropdowns marked by a chevron,
// text size as a − N + stepper. Panther has no bold/italic/heading glyph in
// its IconName union and cannot be modified here, so those buttons use
// letterforms — the same answer the slide editor's TextStylePopover reached.
// No inline-code button: reports have no use for it (backticks still render
// if typed; the toggle stays in the editor API).

type Props = {
  api: () => ReportEditorApi | undefined;
  context: () => ReportBlockContext | undefined;
  theme: () => FastrReportTheme;
  colors: () => FastrThemeColorOverride | undefined;
  // The document's own look over the theme, if it has one.
  look: () => FastrLook | undefined;
  // The `:::report` page-setup header — edited from the Page menu, since the
  // line itself is invisible in the editor (its widget is hidden and atomic).
  pageSetup: () => FastrOpenFence | undefined;
  onPatchPageSetup: (patch: FastrFencePatch) => void;
  // The document's THEME — the whole design, so it belongs in the Page menu
  // beside the background rather than in the header's crowded right slot.
  onSelectTheme: (theme: FastrReportTheme) => void;
  // The full theme picker (real stylesheet previews, and the saved custom
  // styles): the flyout below is the quick switch between built-in themes.
  onOpenThemeModal: () => void;
  // Pick or upload an image to use as the PAGE ground; resolves to its id.
  onPickPageImage: () => Promise<string | undefined>;
  documentStats: () => {
    words: number;
    headings: number;
    figures: number;
    images: number;
    lastSaved: string;
  };
  // Embeds: inserts ride the Insert menu; a selected embed's controls replace
  // the toolbar row (slot, so the toolbar stays embed-agnostic).
  embedKind: () => "figure" | "image" | undefined;
  embedControls?: JSX.Element;
  // Inserts ride the Figures menu: figures where the host has them, images
  // where it stores them (logos and a page photo are images too).
  canInsertFigure: () => boolean;
  canInsertExistingFigure: () => boolean;
  canInsertImage: () => boolean;
  onInsertFigure: () => void;
  onInsertExistingFigure: () => void;
  onInsertImage: () => void;
  // A logos row: the picker, for a new row or the one at `fence`.
  onInsertLogos: () => void;
  onEditLogos: (fence: FastrOpenFence) => void;
  // A cover with no logos at `position`: the picker, its row added there to
  // the cover whose fence is on `coverLine` (1-based).
  onAddCoverLogos: (
    coverLine: number,
    position: FastrCoverLogoPosition,
  ) => void;
  // A press on an official cover's logos on the page: its Logos menu
  // opens, once for each new count.
  coverLogosRequest?: () => number;
  // The File menu: Download is the editor's own; the rest are the host's
  // (they open its dialogs over the editor), so the toolbar only lists them.
  onDownload: () => void;
  fileMenuItems: () => {
    label: string;
    onClick: () => void;
    dividerBefore?: boolean;
  }[];
  // The trailing end of the menu row, the host's (presence, a status chip).
  menuTrailing?: JSX.Element;
  // Where the report wants the menu row: its header, under the name (the
  // slide deck's layout). The row is rendered there through a portal; it
  // stays this toolbar's. Absent, it sits above the pill as before.
  menuRowHost?: HTMLElement;
};

// Blocks whose fence the toolbar offers to edit, and the enumerated attributes
// each one carries. Text-valued attributes (title, kicker, cite, a stat's
// value) are deliberately absent: a live input would rewrite the fence — a
// Y.Text op and an undo entry — on every keystroke of a STRUCTURAL line, and
// they are easier to type in the fence itself, which is right there.
type ChoiceControl = {
  attr: string;
  label: string;
  options: { value: string; label: string }[];
  // What the block does when the attribute is absent.
  fallback: string;
};

function choiceControlsFor(name: FastrBlockName): ChoiceControl[] {
  const counts = (n: number) =>
    Array.from({ length: 4 }, (_, i) => ({
      value: String(i + 1),
      label: String(i + 1),
    })).slice(0, n);
  switch (name) {
    case "callout":
      return [
        {
          attr: "kind",
          label: t3({ en: "Kind", fr: "Type", pt: "Tipo" }),
          fallback: "note",
          options: [
            {
              value: "note",
              label: t3({ en: "Note", fr: "Remarque", pt: "Nota" }),
            },
            {
              value: "info",
              label: t3({ en: "Info", fr: "Info", pt: "Info" }),
            },
            {
              value: "success",
              label: t3({
                en: "Good news",
                fr: "Bonne nouvelle",
                pt: "Boas notícias",
              }),
            },
            {
              value: "warning",
              label: t3({ en: "Caution", fr: "Prudence", pt: "Atenção" }),
            },
            {
              value: "danger",
              label: t3({
                en: "Bad news",
                fr: "Mauvaise nouvelle",
                pt: "Más notícias",
              }),
            },
          ],
        },
      ];
    case "tiles":
      return [
        {
          attr: "cols",
          label: t3({ en: "Columns", fr: "Colonnes", pt: "Colunas" }),
          fallback: "3",
          options: counts(4),
        },
      ];
    case "columns":
      return [
        {
          attr: "cols",
          label: t3({ en: "Columns", fr: "Colonnes", pt: "Colunas" }),
          fallback: "2",
          options: counts(4),
        },
      ];
    case "col":
      return [
        {
          attr: "span",
          label: t3({ en: "Span", fr: "Étendue", pt: "Extensão" }),
          fallback: "1",
          options: counts(4),
        },
      ];
    case "stat":
      return [
        {
          attr: "dir",
          label: t3({ en: "Change", fr: "Évolution", pt: "Variação" }),
          fallback: "flat",
          options: [
            {
              value: "up",
              label: t3({ en: "Up", fr: "Hausse", pt: "Subida" }),
            },
            {
              value: "down",
              label: t3({ en: "Down", fr: "Baisse", pt: "Descida" }),
            },
            {
              value: "flat",
              label: t3({ en: "Flat", fr: "Stable", pt: "Estável" }),
            },
          ],
        },
      ];
    // `report` is unreachable here — its line is hidden and atomic, and the
    // Page menu edits it instead.
    case "cover":
      return [
        {
          attr: "layout",
          label: t3({ en: "Layout", fr: "Mise en page", pt: "Disposição" }),
          fallback: "classic",
          options: FASTR_COVER_LAYOUTS.map((l) => ({
            value: l,
            label: fastrCoverLayoutLabel(l),
          })),
        },
        {
          attr: "fill",
          label: t3({ en: "Size", fr: "Taille", pt: "Tamanho" }),
          fallback: "auto",
          options: [
            {
              value: "auto",
              label: t3({
                en: "Natural height",
                fr: "Hauteur naturelle",
                pt: "Altura natural",
              }),
            },
            {
              value: "page",
              label: t3({
                en: "Fill the page",
                fr: "Remplir la page",
                pt: "Preencher a página",
              }),
            },
          ],
        },
      ];
    case "contents":
      return [
        {
          attr: "depth",
          label: t3({ en: "Depth", fr: "Profondeur", pt: "Profundidade" }),
          fallback: String(FASTR_TOC_DEFAULT_DEPTH),
          options: counts(4),
        },
      ];
    case "logos":
      return [
        {
          attr: "align",
          label: t3({ en: "Align", fr: "Alignement", pt: "Alinhamento" }),
          fallback: "left",
          options: FASTR_LOGO_ALIGNS.map((a) => ({
            value: a,
            label: fastrLogoAlignLabel(a),
          })),
        },
        {
          attr: "size",
          label: t3({ en: "Size", fr: "Taille", pt: "Tamanho" }),
          fallback: "m",
          options: FASTR_LOGO_SIZES.map((z) => ({
            value: z,
            label: fastrLogoSizeLabel(z),
          })),
        },
      ];
    case "report":
    case "card":
    case "quote":
    case "signoff":
    case "signer":
    case "band":
    case "steps":
    case "pagebreak":
    // A page template's layout is not switchable (its slots are the
    // layout's), and its other attributes belong to one layout or another;
    // both keep the tone control every block has.
    case "page":
    case "slot":
      return [];
  }
}

// `:::report` sets the PAGE background, so its attribute is `background`.
function toneAttrFor(name: string): string {
  return name === "report" ? "background" : "tone";
}

export function ReportToolbar(p: Props) {
  // The block the block segment acts on: the fence on the caret's own line
  // when there is one (that is the only way a leaf block like `:::stat` is
  // ever reachable), otherwise the innermost block enclosing it. The
  // `:::report` header is NEVER a target — its line is hidden (the caret can
  // sit at doc start beside it) and the Page menu owns it.
  const target = createMemo<FastrOpenFence | undefined>(() => {
    const ctx = p.context();
    if (!ctx) return undefined;
    const fence = ctx.fenceHere ?? ctx.stack[ctx.stack.length - 1];
    return fence?.name === "report" ? undefined : fence;
  });

  const targetName = createMemo<FastrBlockName | undefined>(() => {
    const name = target()?.name;
    return name !== undefined && isFastrBlockName(name) ? name : undefined;
  });

  // The page template the caret is in, from anywhere inside it (a slot, a
  // stat in a slot): its layout is switchable from the whole page.
  // The block's choices, less one that does nothing where the block is: a
  // logos row's align inside a cover whose layout places its logos itself
  // (fastrCoverLogosAlign).
  function liveChoiceControls(name: FastrBlockName): ChoiceControl[] {
    const controls = choiceControlsFor(name);
    if (name !== "logos") return controls;
    // A cover's bottom row runs across its foot: its align always places.
    const row = target();
    if (row !== undefined && isFastrBottomLogos(row.attrs)) return controls;
    const cover = p.context()?.stack.findLast((f) => f.name === "cover");
    if (cover === undefined || fastrCoverLogosAlign(cover.attrs["layout"])) {
      return controls;
    }
    return controls.filter((c) => c.attr !== "align");
  }

  const pageFence = createMemo<FastrOpenFence | undefined>(() => {
    const ctx = p.context();
    if (ctx?.fenceHere?.name === "page") return ctx.fenceHere;
    return ctx?.stack.find((f) => f.name === "page");
  });

  // What that template gets wrong (the editor's template chrome measures
  // it): counted on the Layout control, listed in its popover.
  const templateProblems = () => p.context()?.template?.problems ?? [];
  // The template area the caret is in, named with its item count.
  const templateArea = () => p.context()?.template?.area;
  const areaText = () => {
    const a = templateArea();
    if (a === undefined) return "";
    const label = fastrTemplateAreaLabel(a.name);
    if (a.kind === undefined) return label;
    return `${label} ${a.items}${a.max === undefined ? "" : `/${a.max}`}`;
  };
  const areaOutOfRange = () => {
    const a = templateArea();
    if (a?.kind === undefined) return false;
    return (a.min !== undefined && a.items < a.min) ||
      (a.max !== undefined && a.items > a.max);
  };

  const marks = () => p.context()?.marks;

  // What the text controls can act on here. A caret parked on a block's own
  // line (a stat, a block title, a cover's kicker, contents, a page break,
  // logos: every in-place attribute editor parks it there) or on a figure
  // or image line has no text for them, so the formatting controls go
  // (Nick, 2026-09-30: "change font size in a statistics tile"). In a table
  // or a steps block the text is formatted but a line may not change KIND:
  // a heading, list or quote would break the table or the numbering.
  const textOk = () => {
    const c = p.context();
    return c === undefined || (c.fenceHere === undefined && !c.embed);
  };
  const blockStylesOk = () => {
    const c = p.context();
    if (!textOk()) return false;
    if (c?.table !== undefined) return false;
    return c?.stack[c.stack.length - 1]?.name !== "steps";
  };

  function patch(attr: string, value: string | undefined) {
    const t = target();
    if (t) p.api()?.setBlockAttrs(t.line, { [attr]: value });
  }

  // Ground changes touch BOTH attrs (tone and bg are mutually exclusive — a
  // literal wins over a tone in the renderer, so a stale one must not linger)
  // in ONE fence rewrite: one Y.Text op, one undo entry.
  function patchGround(attrs: FastrFencePatch) {
    const t = target();
    if (t) p.api()?.setBlockAttrs(t.line, attrs);
  }

  function attrValue(attr: string): string | undefined {
    const v = target()?.attrs[attr];
    return typeof v === "string" ? v : v === true ? "" : undefined;
  }

  // The swatches render the REAL stylesheet under a private scope, so a tone
  // preview is the rule that will actually paint the report rather than a
  // colour guessed in JS (fm-tone--accent is a color-mix, which JS cannot
  // reproduce). The scope root also paints --fm-page and --fm-ink, so every
  // swatch shows the DOCUMENT's colours whatever the app's own theme is doing.
  const scopeClass = `fm-tb-${createUniqueId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const swatchCss = createMemo(
    () =>
      buildFastrReportCss(p.theme(), p.colors(), `.${scopeClass}`, {
        omitFontImport: true,
        look: p.look(),
      }) + buildFastrCoverTileCss(`.${scopeClass}`) +
      buildFastrTemplateTileCss(`.${scopeClass}`),
  );

  // Page-setup attribute accessors — the `:::report` fence's attrs, with the
  // tone/literal duality resolved (`background` takes either; `bg` a literal).
  const psAttr = (k: string): string | undefined => {
    const v = p.pageSetup()?.attrs[k];
    return typeof v === "string" ? v : v === true ? "" : undefined;
  };
  const psTone = (): string => {
    const v = psAttr("background") ?? psAttr("bg");
    if (v === undefined) return "default";
    return fastrToneOf(v) ?? "literal";
  };
  const psLiteral = (): string | undefined => {
    const bg = psAttr("bg");
    if (bg !== undefined && fastrToneOf(bg) === undefined) return bg;
    const background = psAttr("background");
    return background !== undefined && fastrToneOf(background) === undefined
      ? background
      : undefined;
  };

  // The page ground as an image: `bg=image:<id>`.
  const psImageId = (): string | undefined => {
    const bg = psAttr("bg") ?? psAttr("background");
    const m = bg === undefined ? null : /^image:(.+)$/.exec(bg.trim());
    return m ? m[1] : undefined;
  };

  // The size the box shows: an explicit mark's size, else the RENDERED size
  // measured at the caret (rounded, as Google Docs shows whole points).
  const shownSize = (): number | undefined => {
    const explicit = marks()?.size;
    if (explicit !== undefined) return explicit;
    const measured = p.context()?.fontSizePt;
    return measured === undefined ? undefined : Math.round(measured);
  };
  // Step from what the box shows, so + on a 26pt heading gives 27, never 13.
  const stepSize = (delta: number) => {
    const cur = shownSize() ?? 12;
    const next = Math.max(
      1,
      Math.min(400, Math.round((cur + delta) * 10) / 10),
    );
    p.api()?.setInlineSize(next);
  };

  const headingStyleFace = () => {
    const level = marks()?.headingLevel ?? 0;
    return level === 0
      ? t3({ en: "Normal text", fr: "Texte normal", pt: "Texto normal" })
      : `${t3({ en: "Heading", fr: "Titre", pt: "Título" })} ${level}`;
  };

  // ── Menu row, Google Docs style: the menus, portaled into the report
  //    header's MenuRow.
  const menuRow = () => (
    <>
      {
        /* File: the whole-document operations, as in Google Docs' File
            menu. Download moved here from the header. */
      }
      <Popover
        menu
        attrs={{ "data-rf-part": "file-menu" }}
        label={t3({ en: "File", fr: "Fichier", pt: "Ficheiro" })}
        title={t3({ en: "File", fr: "Fichier", pt: "Ficheiro" })}
      >
        {(close) => (
          <div class="rf:ui-spy-sm rf:flex rf:w-56 rf:flex-col">
            <PopoverRow
              active={false}
              onClick={() => {
                p.onDownload();
                close();
              }}
            >
              {t3({ en: "Download…", fr: "Télécharger…", pt: "Transferir…" })}
            </PopoverRow>
            <For each={p.fileMenuItems()}>
              {(item) => (
                <>
                  <Show when={item.dividerBefore}>
                    <MenuDivider />
                  </Show>
                  <PopoverRow
                    active={false}
                    onClick={() => {
                      item.onClick();
                      close();
                    }}
                  >
                    {item.label}
                  </PopoverRow>
                </>
              )}
            </For>
          </div>
        )}
      </Popover>
      <Popover
        menu
        label={t3({ en: "Widgets", fr: "Widgets", pt: "Widgets" })}
        title={t3({ en: "Widgets", fr: "Widgets", pt: "Widgets" })}
      >
        {(close) => (
          <div class="rf:ui-spy-sm rf:flex rf:w-56 rf:flex-col">
            <For each={FASTR_BLOCK_SNIPPETS.filter((r) => r.name !== "report")}>
              {(row) => (
                <Switch
                  fallback={
                    <PopoverRow
                      active={false}
                      onClick={() => {
                        p.api()?.insertBlockOnNewLine(row.snippet);
                        close();
                      }}
                    >
                      {fastrBlockLabel(row.name)}
                    </PopoverRow>
                  }
                >
                  {
                    /* Logos opens the picker: the FASTR logos and the
                      instance's images, in the order they will sit. */
                  }
                  <Match when={row.name === "logos"}>
                    <Show when={p.canInsertImage()}>
                      <PopoverRow
                        active={false}
                        onClick={() => {
                          p.onInsertLogos();
                          close();
                        }}
                      >
                        {`${fastrBlockLabel(row.name)}…`}
                      </PopoverRow>
                    </Show>
                  </Match>
                  {
                    /* Cover page opens a flyout of the cover compositions,
                      each thumbnail the REAL cover under the current theme. */
                  }
                  <Match when={row.name === "cover"}>
                    <MenuFlyout label={fastrBlockLabel(row.name)}>
                      <CoverPicker
                        scopeClass={scopeClass}
                        onPick={(preset) => {
                          p.api()?.insertBlockOnNewLine(
                            coverSnippet(preset, {
                              kicker: t3({
                                en: "Organisation · Period",
                                fr: "Organisation · Période",
                                pt: "Organização · Período",
                              }),
                              title: t3({
                                en: "Report title",
                                fr: "Titre du rapport",
                                pt: "Título do relatório",
                              }),
                              sub: t3({
                                en: "What this report covers, and for whom",
                                fr: "Ce que couvre ce rapport, et pour qui",
                                pt: "O que este relatório cobre, e para quem",
                              }),
                              ...officialCoverText(),
                            }),
                          );
                          close();
                        }}
                      />
                    </MenuFlyout>
                  </Match>
                  {
                    /* Page template opens a gallery of the layouts, each
                      thumbnail its REAL example under the current theme. */
                  }
                  <Match when={row.name === "page"}>
                    <MenuFlyout label={fastrBlockLabel(row.name)}>
                      <TemplatePicker
                        scopeClass={scopeClass}
                        onPick={async (template) => {
                          const snippet = template.placeholder;
                          // The menu closes first: it sits above any dialog.
                          close();
                          const api = p.api();
                          const page = api?.caretPage();
                          if (api === undefined || page === undefined) {
                            api?.insertBlockOnNewLine(snippet);
                            return;
                          }
                          const side = await openModal({
                            element: PageSideModal,
                            props: { page },
                          });
                          if (side !== undefined) {
                            api.insertPageTemplate(snippet, side);
                          }
                        }}
                      />
                    </MenuFlyout>
                  </Match>
                  <Match
                    when={row.name === "stat" ||
                      row.name === "tiles" ||
                      row.name === "columns" ||
                      row.name === "steps"}
                  >
                    {
                      /* Stat, the card grid, Columns and Steps open a count
                        flyout, like Table's grid: hover picks how many
                        (across, or steps down), a click inserts the block. */
                    }
                    <MenuFlyout label={fastrBlockLabel(row.name)}>
                      <TilesPicker
                        max={row.name === "steps" ? STEPS_MAX_PICK : undefined}
                        caption={row.name === "steps"
                          ? (n) =>
                            `${n} ${
                              plural(n, {
                                one: t3({
                                  en: "step",
                                  fr: "étape",
                                  pt: "passo",
                                }),
                                other: t3({
                                  en: "steps",
                                  fr: "étapes",
                                  pt: "passos",
                                }),
                              })
                            }`
                          : undefined}
                        onPick={(n) => {
                          p.api()?.insertBlockOnNewLine(
                            row.name === "stat"
                              ? statTilesSnippet(
                                n,
                                t3({
                                  en: "Stat",
                                  fr: "Chiffre",
                                  pt: "Indicador",
                                }),
                              )
                              : row.name === "tiles"
                              ? cardTilesSnippet(
                                n,
                                t3({
                                  en: "Text",
                                  fr: "Texte",
                                  pt: "Texto",
                                }),
                              )
                              : row.name === "columns"
                              ? columnsSnippet(
                                n,
                                t3({
                                  en: "Text",
                                  fr: "Texte",
                                  pt: "Texto",
                                }),
                                t3({
                                  en: "Heading",
                                  fr: "Titre",
                                  pt: "Título",
                                }),
                              )
                              : stepsSnippet(
                                n,
                                t3({
                                  en: "Step",
                                  fr: "Étape",
                                  pt: "Passo",
                                }),
                              ),
                          );
                          close();
                        }}
                      />
                    </MenuFlyout>
                  </Match>
                </Switch>
              )}
            </For>
            <MenuDivider />
            {
              /* Table opens a grid picker flyout, Google Docs style: hover
                  sets the size, a click inserts. (Link is not a widget: it
                  lives on the toolbar row and Ctrl+K.) */
            }
            <MenuFlyout
              label={t3({ en: "Table", fr: "Tableau", pt: "Tabela" })}
            >
              <TableGridPicker
                onPick={(cols, rows) => {
                  p.api()?.insertTable(cols, rows);
                  close();
                }}
              />
            </MenuFlyout>
          </div>
        )}
      </Popover>
      {/* Visualizations and images: the embeds, beside the widgets. */}
      <Show when={p.canInsertFigure() || p.canInsertImage()}>
        <Popover
          menu
          label={t3({ en: "Figures", fr: "Figures", pt: "Figuras" })}
          title={t3({
            en: "Visualizations and images",
            fr: "Visualisations et images",
            pt: "Visualizações e imagens",
          })}
        >
          {(close) => (
            <div class="rf:ui-spy-sm rf:flex rf:w-56 rf:flex-col">
              <Show when={p.canInsertFigure()}>
                <PopoverRow
                  active={false}
                  onClick={() => {
                    p.onInsertFigure();
                    close();
                  }}
                >
                  {p.canInsertExistingFigure()
                    ? t3({
                      en: "New visualization…",
                      fr: "Nouvelle visualisation…",
                      pt: "Nova visualização…",
                    })
                    : t3({
                      en: "Visualization…",
                      fr: "Visualisation…",
                      pt: "Visualização…",
                    })}
                </PopoverRow>
              </Show>
              <Show when={p.canInsertExistingFigure()}>
                <PopoverRow
                  active={false}
                  onClick={() => {
                    p.onInsertExistingFigure();
                    close();
                  }}
                >
                  {t3({
                    en: "Existing visualization…",
                    fr: "Visualisation existante…",
                    pt: "Visualização existente…",
                  })}
                </PopoverRow>
              </Show>
              <Show when={p.canInsertImage()}>
                <PopoverRow
                  active={false}
                  onClick={() => {
                    p.onInsertImage();
                    close();
                  }}
                >
                  {t3({ en: "Image…", fr: "Image…", pt: "Imagem…" })}
                </PopoverRow>
              </Show>
            </div>
          )}
        </Popover>
      </Show>

      <Popover
        menu
        label={t3({ en: "Page", fr: "Page", pt: "Página" })}
        title={t3({
          en: "Page setup",
          fr: "Mise en page",
          pt: "Configuração da página",
        })}
      >
        {(close) => (
          <div class="rf:ui-spy-sm rf:flex rf:w-56 rf:flex-col">
            <MenuGroupLabel
              first={true}
              label={t3({
                en: "Look",
                fr: "Apparence",
                pt: "Aspeto",
              })}
            />
            {
              /* Theme and Background open flyouts, the way Insert's pickers
                  do: the menu stays one short list of names. */
            }
            <MenuFlyout label={t3({ en: "Theme", fr: "Thème", pt: "Tema" })}>
              {
                /* A FASTR body carries no CSS, so re-theming is safe at any
                    time. Each tile is the theme's own palette and heading
                    face, drawn straight from its tokens. */
              }
              <div class="rf:bg-base-100 rf:ui-pad-sm rf:shadow-floating rf:max-h-80 rf:w-64 rf:overflow-y-auto rf:rounded rf:border">
                <div class="rf:grid rf:grid-cols-2 rf:gap-1">
                  <For each={fastrThemeIds()}>
                    {(theme) => (
                      <button
                        type="button"
                        class="rf:ui-hoverable-base-200 rf:flex rf:flex-col rf:gap-1 rf:rounded rf:p-1 rf:text-left"
                        classList={{
                          // A custom look is none of these tiles.
                          "rf:bg-primary-subtle": p.theme() === theme &&
                            p.look() === undefined,
                        }}
                        onClick={() => {
                          p.onSelectTheme(theme);
                          close();
                        }}
                      >
                        <ThemeChip theme={theme} />
                        <span class="rf:truncate rf:text-xs">
                          {fastrThemeLabel(theme)}
                        </span>
                      </button>
                    )}
                  </For>
                </div>
                <PopoverRow
                  active={false}
                  onClick={() => {
                    close();
                    p.onOpenThemeModal();
                  }}
                >
                  {t3({
                    en: "All themes and saved styles…",
                    fr: "Tous les thèmes et styles enregistrés…",
                    pt: "Todos os temas e estilos guardados…",
                  })}
                </PopoverRow>
              </div>
            </MenuFlyout>
            <MenuFlyout
              label={t3({ en: "Background", fr: "Fond", pt: "Fundo" })}
            >
              <div class="rf:bg-base-100 rf:ui-pad-sm rf:shadow-floating rf:rounded rf:border">
                <GroundPanel
                  scopeClass={scopeClass}
                  tone={psTone()}
                  literal={psLiteral()}
                  onTone={(tone) =>
                    p.onPatchPageSetup({
                      background: tone === "default" ? undefined : tone,
                      bg: undefined,
                    })}
                  onLiteral={(color) =>
                    p.onPatchPageSetup({ bg: color, background: undefined })}
                  onPick={close}
                />
                {
                  /* A PHOTO as the page ground, with the overlay that keeps
                      text legible on it — the format's `bg=image:<id>`. */
                }
                <Show when={p.canInsertImage()}>
                  <div class="rf:border-base-300 rf:mt-2 rf:border-t rf:pt-2">
                    <div class="rf:text-base-content-muted rf:pb-1 rf:text-xs">
                      {t3({ en: "Image", fr: "Image", pt: "Imagem" })}
                    </div>
                    <div class="rf:ui-gap-sm rf:flex rf:items-center">
                      <Button
                        size="sm"
                        outline
                        iconName="photo"
                        onClick={async () => {
                          // The menu closes first: it sits above any dialog.
                          close();
                          const id = await p.onPickPageImage();
                          if (id === undefined) return;
                          p.onPatchPageSetup({
                            bg: `image:${id}`,
                            background: undefined,
                          });
                        }}
                      >
                        {t3({ en: "Choose…", fr: "Choisir…", pt: "Escolher…" })}
                      </Button>
                      <Show when={psImageId() !== undefined}>
                        <Button
                          size="sm"
                          outline
                          intent="danger"
                          iconName="trash"
                          onClick={() => {
                            p.onPatchPageSetup({
                              bg: undefined,
                              overlay: undefined,
                            });
                            close();
                          }}
                        />
                      </Show>
                    </div>
                    <Show when={psImageId() !== undefined}>
                      <div class="rf:text-base-content-muted rf:pt-2 rf:pb-1 rf:text-xs">
                        {t3({ en: "Overlay", fr: "Voile", pt: "Sobreposição" })}
                      </div>
                      <For each={["dark", "light", "none"] as const}>
                        {(mode) => (
                          <PopoverRow
                            active={(psAttr("overlay") ?? "dark") === mode}
                            onClick={() =>
                              p.onPatchPageSetup({ overlay: mode })}
                          >
                            {mode === "dark"
                              ? t3({
                                en: "Darken",
                                fr: "Assombrir",
                                pt: "Escurecer",
                              })
                              : mode === "light"
                              ? t3({
                                en: "Lighten",
                                fr: "Éclaircir",
                                pt: "Clarear",
                              })
                              : t3({ en: "None", fr: "Aucun", pt: "Nenhuma" })}
                          </PopoverRow>
                        )}
                      </For>
                    </Show>
                  </div>
                </Show>
              </div>
            </MenuFlyout>
            <MenuFlyout
              label={t3({
                en: "Page frame",
                fr: "Cadre de page",
                pt: "Moldura da página",
              })}
            >
              <FramePanel
                scopeClass={scopeClass}
                style={psAttr("frame")}
                colors={psAttr("framecolor")}
                onPatch={p.onPatchPageSetup}
              />
            </MenuFlyout>
            <MenuGroupLabel
              first={false}
              label={t3({
                en: "Page",
                fr: "Page",
                pt: "Página",
              })}
            />
            {
              /* The printed sheet is A4 (the page-size choice was removed
                2026-09-30; a report that already names another size keeps
                it). Orientation is the one sheet choice; margins stay at
                their default. */
            }
            <MenuFlyout
              label={t3({
                en: "Orientation",
                fr: "Orientation",
                pt: "Orientação",
              })}
            >
              <div class="rf:bg-base-100 rf:ui-spy-sm rf:shadow-floating rf:flex rf:w-40 rf:flex-col rf:rounded rf:border rf:p-1">
                <For
                  each={[
                    {
                      value: "portrait",
                      label: t3({
                        en: "Portrait",
                        fr: "Portrait",
                        pt: "Vertical",
                      }),
                    },
                    {
                      value: "landscape",
                      label: t3({
                        en: "Landscape",
                        fr: "Paysage",
                        pt: "Horizontal",
                      }),
                    },
                  ]}
                >
                  {(opt) => (
                    <PopoverRow
                      active={(psAttr("orientation") ?? "portrait") ===
                        opt.value}
                      onClick={() =>
                        p.onPatchPageSetup({
                          orientation: opt.value === "portrait"
                            ? undefined
                            : opt.value,
                        })}
                    >
                      <span class="rf:flex-1">{opt.label}</span>
                      <Show
                        when={(psAttr("orientation") ?? "portrait") ===
                          opt.value}
                      >
                        <Icon name="check" class="rf:h-3.5 rf:w-3.5" />
                      </Show>
                    </PopoverRow>
                  )}
                </For>
              </div>
            </MenuFlyout>
            {
              /* Page furniture (FastrPageFurniture): what every page carries
                in its margins. Text fields are written when the menu closes. */
            }
            <MenuFlyout
              label={t3({
                en: "Header and footer",
                fr: "En-tête et pied de page",
                pt: "Cabeçalho e rodapé",
              })}
            >
              <div class="rf:bg-base-100 rf:ui-pad-sm rf:ui-spy-sm rf:shadow-floating rf:flex rf:w-72 rf:flex-col rf:rounded rf:border">
                <DraftInput
                  label={t3({
                    en: "Header on every page",
                    fr: "En-tête de chaque page",
                    pt: "Cabeçalho de cada página",
                  })}
                  value={psAttr("header") ?? ""}
                  placeholder={t3({
                    en: "e.g. Monthly bulletin · N° 07",
                    fr: "ex. Bulletin mensuel · N° 07",
                    pt: "ex. Boletim mensal · N.º 07",
                  })}
                  onCommit={(v) =>
                    p.onPatchPageSetup({
                      header: v.length > 0 ? v : undefined,
                    })}
                />
                <DraftInput
                  label={t3({
                    en: "Footer text (instead of the title)",
                    fr: "Texte du pied de page (au lieu du titre)",
                    pt: "Texto do rodapé (em vez do título)",
                  })}
                  value={psAttr("footer") === "none"
                    ? ""
                    : psAttr("footer") ?? ""}
                  placeholder={t3({
                    en: "The report's title",
                    fr: "Le titre du rapport",
                    pt: "O título do relatório",
                  })}
                  onCommit={(v) =>
                    p.onPatchPageSetup({
                      footer: v.length > 0 ? v : undefined,
                    })}
                />
                {
                  /* The footer's two parts, each on by default: the page
                    number (`pagenumbers=none` takes it away) and the report's
                    title, or the footer text above (`footer=none`). */
                }
                <PopoverRow
                  active={psAttr("pagenumbers") !== "none"}
                  onClick={() =>
                    p.onPatchPageSetup({
                      pagenumbers: psAttr("pagenumbers") === "none"
                        ? undefined
                        : "none",
                    })}
                >
                  <span class="rf:flex-1">
                    {t3({
                      en: "Page number",
                      fr: "Numéro de page",
                      pt: "Número da página",
                    })}
                  </span>
                  <Show when={psAttr("pagenumbers") !== "none"}>
                    <Icon name="check" class="rf:h-3.5 rf:w-3.5" />
                  </Show>
                </PopoverRow>
                <PopoverRow
                  active={psAttr("footer") !== "none"}
                  onClick={() =>
                    p.onPatchPageSetup({
                      footer: psAttr("footer") === "none" ? undefined : "none",
                    })}
                >
                  <span class="rf:flex-1">
                    {t3({
                      en: "Report title",
                      fr: "Titre du rapport",
                      pt: "Título do relatório",
                    })}
                  </span>
                  <Show when={psAttr("footer") !== "none"}>
                    <Icon name="check" class="rf:h-3.5 rf:w-3.5" />
                  </Show>
                </PopoverRow>
                <DraftInput
                  label={t3({
                    en: "Rule under the footer (colours)",
                    fr: "Filet sous le pied de page (couleurs)",
                    pt: "Filete sob o rodapé (cores)",
                  })}
                  value={psAttr("footerrule") ?? ""}
                  placeholder="#ce1126 #fcd116 #009460"
                  onCommit={(v) =>
                    p.onPatchPageSetup({
                      footerrule: v.length > 0 ? v : undefined,
                    })}
                />
              </div>
            </MenuFlyout>
            <MenuGroupLabel
              first={false}
              label={t3({
                en: "Headings",
                fr: "Titres",
                pt: "Títulos",
              })}
            />
            <PopoverRow
              active={psAttr("numbering") === "sections"}
              onClick={() =>
                p.onPatchPageSetup({
                  numbering: psAttr("numbering") === "sections"
                    ? undefined
                    : "sections",
                })}
            >
              <span class="rf:flex-1">
                {t3({
                  en: "Numbered sections",
                  fr: "Sections numérotées",
                  pt: "Secções numeradas",
                })}
              </span>
              <Show when={psAttr("numbering") === "sections"}>
                <Icon name="check" class="rf:h-3.5 rf:w-3.5" />
              </Show>
            </PopoverRow>
            <PopoverRow
              active={psAttr("sections") === "bar"}
              onClick={() =>
                p.onPatchPageSetup(
                  psAttr("sections") === "bar"
                    ? { sections: undefined, barcolor: undefined }
                    : { sections: "bar" },
                )}
            >
              <span class="rf:flex-1">
                {t3({
                  en: "Section headings as bars",
                  fr: "Titres de section en bandeaux",
                  pt: "Títulos de secção em faixas",
                })}
              </span>
              <Show when={psAttr("sections") === "bar"}>
                <Icon name="check" class="rf:h-3.5 rf:w-3.5" />
              </Show>
            </PopoverRow>
            {/* The bars' fill (`barcolor=`, fastrSectionBarOf): a theme tone
                or a fixed colour; "default" is the ink, as bars have been. */}
            <Show when={psAttr("sections") === "bar"}>
              <MenuFlyout
                label={t3({
                  en: "Bar colour",
                  fr: "Couleur des bandeaux",
                  pt: "Cor das faixas",
                })}
              >
                <div class="rf:bg-base-100 rf:ui-pad-sm rf:shadow-floating rf:rounded rf:border">
                  <GroundPanel
                    scopeClass={scopeClass}
                    tone={barToneOf(psAttr("barcolor"))}
                    literal={barToneOf(psAttr("barcolor")) === "literal"
                      ? psAttr("barcolor")
                      : undefined}
                    onTone={(tone) =>
                      p.onPatchPageSetup({
                        barcolor: tone === "default" || tone === "ink"
                          ? undefined
                          : tone,
                      })}
                    onLiteral={(c) => p.onPatchPageSetup({ barcolor: c })}
                  />
                </div>
              </MenuFlyout>
            </Show>
            <MenuGroupLabel
              first={false}
              label={t3({
                en: "Figures and tables",
                fr: "Figures et tableaux",
                pt: "Figuras e tabelas",
              })}
            />
            {
              /* The figure conventions (fastr_figure_captions.ts): numbered
                captions, captions over the figure, and the source line every
                figure carries unless it says otherwise. */
            }
            <PopoverRow
              active={psAttr("figures") === "numbered"}
              onClick={() =>
                p.onPatchPageSetup({
                  figures: psAttr("figures") === "numbered"
                    ? undefined
                    : "numbered",
                })}
            >
              <span class="rf:flex-1">
                {t3({
                  en: "Numbered figures and tables",
                  fr: "Figures et tableaux numérotés",
                  pt: "Figuras e tabelas numeradas",
                })}
              </span>
              <Show when={psAttr("figures") === "numbered"}>
                <Icon name="check" class="rf:h-3.5 rf:w-3.5" />
              </Show>
            </PopoverRow>
            <PopoverRow
              active={psAttr("captions") === "above"}
              onClick={() =>
                p.onPatchPageSetup({
                  captions: psAttr("captions") === "above"
                    ? undefined
                    : "above",
                })}
            >
              <span class="rf:flex-1">
                {t3({
                  en: "Captions above figures",
                  fr: "Légendes au-dessus des figures",
                  pt: "Legendas acima das figuras",
                })}
              </span>
              <Show when={psAttr("captions") === "above"}>
                <Icon name="check" class="rf:h-3.5 rf:w-3.5" />
              </Show>
            </PopoverRow>
            {/* `tables=grid`: every table ruled between its columns too. */}
            <PopoverRow
              active={psAttr("tables") === "grid"}
              onClick={() =>
                p.onPatchPageSetup({
                  tables: psAttr("tables") === "grid" ? undefined : "grid",
                })}
            >
              <span class="rf:flex-1">
                {t3({
                  en: "Vertical lines in tables",
                  fr: "Lignes verticales dans les tableaux",
                  pt: "Linhas verticais nas tabelas",
                })}
              </span>
              <Show when={psAttr("tables") === "grid"}>
                <Icon name="check" class="rf:h-3.5 rf:w-3.5" />
              </Show>
            </PopoverRow>
            <MenuFlyout
              label={t3({
                en: "Figure source",
                fr: "Source des figures",
                pt: "Fonte das figuras",
              })}
            >
              <div class="rf:bg-base-100 rf:ui-pad-sm rf:shadow-floating rf:w-72 rf:rounded rf:border">
                <DraftInput
                  label={t3({
                    en: "Source line under every figure",
                    fr: "Ligne de source sous chaque figure",
                    pt: "Linha de fonte sob cada figura",
                  })}
                  value={psAttr("source") ?? ""}
                  placeholder={t3({
                    en: "e.g. DHIS2 SNIS",
                    fr: "ex. DHIS2 SNIS",
                    pt: "ex. DHIS2 SNIS",
                  })}
                  onCommit={(v) => p.onPatchPageSetup({
                    source: v.length > 0 ? v : undefined,
                  })}
                />
              </div>
            </MenuFlyout>
            <div class="rf:border-base-300 rf:my-1 rf:border-t" />
            <MenuFlyout
              label={t3({
                en: "Document details",
                fr: "Détails du document",
                pt: "Detalhes do documento",
              })}
            >
              <div class="rf:bg-base-100 rf:ui-pad-sm rf:shadow-floating rf:w-56 rf:rounded rf:border">
                <DetailRows stats={p.documentStats()} />
              </div>
            </MenuFlyout>
          </div>
        )}
      </Popover>
      <Show when={p.menuTrailing}>
        <div class="rf:ml-auto rf:flex rf:items-center rf:gap-2">
          {p.menuTrailing}
        </div>
      </Show>
    </>
  );

  return (
    <ToolbarRow data-rf-part="toolbar">
      <style>{swatchCss()}</style>

      <Show when={p.menuRowHost} fallback={menuRow()}>
        {(host) => (
          <Portal
            mount={host()}
            ref={(el) => el.classList.add("rf:contents")}
          >
            {menuRow()}
          </Portal>
        )}
      </Show>

      {
        /* ── The toolbar row: text controls, block segment, or the selected
             embed's controls (which replace the text controls, as selecting
             an image does in Google Docs) ─────────────────────────────────── */
      }
      <Show
        when={p.embedKind() === undefined}
        fallback={
          <div class="rf:ui-gap-sm rf:flex rf:flex-wrap rf:items-center">
            {p.embedControls}
          </div>
        }
      >
        {
          /* Undo / redo lead the pill, as in Google Docs. The report
              header carries its own pair for the other formats only. */
        }
        <div class="rf:flex rf:items-center rf:gap-0.5">
          <ToolButton
            label={t3({ en: "Undo", fr: "Annuler", pt: "Anular" })}
            onClick={() => p.api()?.undo()}
          >
            <Icon name="undo" class="rf:h-4 rf:w-4" />
          </ToolButton>
          <ToolButton
            label={t3({ en: "Redo", fr: "Rétablir", pt: "Refazer" })}
            onClick={() => p.api()?.redo()}
          >
            <Icon name="redo" class="rf:h-4 rf:w-4" />
          </ToolButton>
        </div>

        <Show when={blockStylesOk()}>
          <Divider />

          <div class="rf:flex rf:items-center rf:gap-0.5">
            <Popover
              label={
                <span class="rf:w-24 rf:truncate rf:text-left">
                  {headingStyleFace()}
                </span>
              }
              title={t3({
                en: "Text style",
                fr: "Style de texte",
                pt: "Estilo de texto",
              })}
            >
              {(close) => (
                <div class="rf:ui-spy-sm rf:flex rf:flex-col">
                  <For each={[0, 1, 2, 3, 4]}>
                    {(level) => (
                      <PopoverRow
                        active={(marks()?.headingLevel ?? 0) === level}
                        onClick={() => {
                          p.api()?.setHeadingLevel(level);
                          close();
                        }}
                      >
                        {level === 0
                          ? t3({
                            en: "Normal text",
                            fr: "Texte normal",
                            pt: "Texto normal",
                          })
                          : `${
                            t3({ en: "Heading", fr: "Titre", pt: "Título" })
                          } ${level}`}
                      </PopoverRow>
                    )}
                  </For>
                </div>
              )}
            </Popover>
          </div>
        </Show>

        <Show when={textOk()}>
          <Divider />

          <div class="rf:flex rf:items-center rf:gap-0.5">
            <ToolButton
              active={() => marks()?.bold === true}
              onClick={() => p.api()?.toggleInlineMark("**", "**")}
              label={t3({ en: "Bold", fr: "Gras", pt: "Negrito" })}
            >
              <span class="rf:font-700">B</span>
            </ToolButton>
            <ToolButton
              active={() => marks()?.italic === true}
              onClick={() => p.api()?.toggleInlineMark("*", "*")}
              label={t3({ en: "Italic", fr: "Italique", pt: "Itálico" })}
            >
              <span class="rf:italic">I</span>
            </ToolButton>
            <ToolButton
              active={() => marks()?.underline === true}
              onClick={() =>
                p.api()?.setInlineUnderline(marks()?.underline !== true)}
              label={t3({ en: "Underline", fr: "Souligné", pt: "Sublinhado" })}
            >
              <span class="rf:underline">U</span>
            </ToolButton>
            {
              /* Text size — `[phrase]{size=N}`, points like a word processor,
                as Google Docs' − N + stepper. With no explicit mark the box
                shows the size the text actually RENDERS at (measured from the
                DOM by the editor, so a theme's heading scale is honoured), and
                the stepper steps from that. */
            }
            <div class="rf:flex rf:items-center">
              <ToolButton
                label={t3({
                  en: "Decrease text size",
                  fr: "Réduire la taille du texte",
                  pt: "Diminuir o tamanho do texto",
                })}
                onClick={() => stepSize(-1)}
              >
                <Icon name="minus" class="rf:h-3.5 rf:w-3.5" />
              </ToolButton>
              <Popover
                chevron={false}
                label={
                  <span class="rf:bg-base-100 rf:inline-block rf:w-8 rf:rounded rf:border rf:text-center rf:text-xs rf:leading-5">
                    {shownSize() ?? "–"}
                  </span>
                }
                title={t3({
                  en: "Text size",
                  fr: "Taille du texte",
                  pt: "Tamanho do texto",
                })}
              >
                {(close) => {
                  const apply = (raw: string) => {
                    const n = Number(raw);
                    if (!Number.isFinite(n) || n < 1 || n > 400) return;
                    p.api()?.setInlineSize(Math.round(n * 10) / 10);
                    close();
                  };
                  return (
                    <div class="rf:ui-spy-sm rf:flex rf:w-28 rf:flex-col">
                      <PopoverRow
                        active={marks()?.size === undefined}
                        onClick={() => {
                          p.api()?.setInlineSize(undefined);
                          close();
                        }}
                      >
                        {t3({
                          en: "Default",
                          fr: "Par défaut",
                          pt: "Predefinido",
                        })}
                      </PopoverRow>
                      <For each={[8, 9, 10, 11, 12, 14, 18, 24, 36]}>
                        {(n) => (
                          <PopoverRow
                            active={marks()?.size === n}
                            onClick={() => {
                              p.api()?.setInlineSize(n);
                              close();
                            }}
                          >
                            {String(n)}
                          </PopoverRow>
                        )}
                      </For>
                      <input
                        type="number"
                        min="1"
                        max="400"
                        step="0.5"
                        class="rf:mt-1 rf:w-full rf:rounded rf:border rf:px-2 rf:py-1 rf:text-sm"
                        placeholder={t3({
                          en: "Custom",
                          fr: "Autre",
                          pt: "Outro",
                        })}
                        value={shownSize() ?? ""}
                        // Enter only — a blur-apply would fire (and close the
                        // panel) before a preset row's own click could land.
                        onKeyDown={(e) => {
                          if (e.key === "Enter") apply(e.currentTarget.value);
                        }}
                      />
                    </div>
                  );
                }}
              </Popover>
              <ToolButton
                label={t3({
                  en: "Increase text size",
                  fr: "Augmenter la taille du texte",
                  pt: "Aumentar o tamanho do texto",
                })}
                onClick={() => stepSize(1)}
              >
                <Icon name="plus" class="rf:h-3.5 rf:w-3.5" />
              </ToolButton>
            </div>
            {
              /* Highlight: the same panel shape as the ground and ink
                pickers, but only literal colours — a stripe IS the colour. */
            }
            <Popover
              chevron={false}
              label={
                <span
                  class="rf:font-700 rf:rounded rf:px-1 rf:leading-none"
                  style={marks()?.highlight !== undefined
                    ? { "background-color": marks()?.highlight }
                    : { "border-bottom": "3px solid #ffe08a" }}
                >
                  H
                </span>
              }
              title={t3({ en: "Highlight", fr: "Surlignage", pt: "Realce" })}
            >
              {(close) => (
                <div class="rf:flex rf:w-56 rf:flex-col">
                  <PopoverRow
                    active={marks()?.highlight === undefined}
                    onClick={() => {
                      p.api()?.setInlineHighlight(undefined);
                      close();
                    }}
                  >
                    {t3({ en: "None", fr: "Aucun", pt: "Nenhum" })}
                  </PopoverRow>
                  <LiteralColours
                    literal={marks()?.highlight}
                    onLiteral={(c) => p.api()?.setInlineHighlight(c)}
                    onPick={close}
                  />
                </div>
              )}
            </Popover>
            <ToolButton
              label={`${
                t3({ en: "Link", fr: "Lien", pt: "Ligação" })
              } (Ctrl+K)`}
              onClick={() => p.api()?.insertLink()}
            >
              {
                /* The link button uses a letterform, like B/I/U do. */
              }
              <span class="rf:underline">↗</span>
            </ToolButton>
            <Popover
              chevron={false}
              label={
                <span class={scopeClass}>
                  {
                    /* border-current: the bar under the A takes the role's
                      own colour — or the literal — as Google Docs' colour
                      button does. */
                  }
                  <span
                    class={`${
                      roleClassOf(
                        marks()?.role,
                      )
                    } rf:font-700 rf:border-b-2 rf:border-current rf:px-0.5 rf:leading-none`}
                    style={marks()?.color !== undefined
                      ? { color: marks()?.color }
                      : undefined}
                  >
                    A
                  </span>
                </span>
              }
              title={t3({
                en: "Text colour",
                fr: "Couleur du texte",
                pt: "Cor do texto",
              })}
            >
              {(close) => (
                <InkPanel
                  scopeClass={scopeClass}
                  role={marks()?.role}
                  literal={marks()?.color}
                  onRole={(role) => p.api()?.setInlineRole(role)}
                  onLiteral={(color) => p.api()?.setInlineColor(color)}
                  onPick={close}
                />
              )}
            </Popover>
          </div>
        </Show>

        <Show when={blockStylesOk()}>
          <Divider />

          <div class="rf:flex rf:items-center rf:gap-0.5">
            <ToolButton
              active={() => marks()?.list === "bullet"}
              onClick={() => p.api()?.toggleLinePrefix("bullet")}
              label={t3({
                en: "Bulleted list",
                fr: "Liste à puces",
                pt: "Lista com marcas",
              })}
            >
              <span>•</span>
            </ToolButton>
            <ToolButton
              active={() => marks()?.list === "ordered"}
              onClick={() => p.api()?.toggleLinePrefix("ordered")}
              label={t3({
                en: "Numbered list",
                fr: "Liste numérotée",
                pt: "Lista numerada",
              })}
            >
              <span class="rf:text-xs">1.</span>
            </ToolButton>
            <ToolButton
              active={() => marks()?.quote === true}
              onClick={() => p.api()?.toggleLinePrefix("quote")}
              label={t3({ en: "Quote", fr: "Citation", pt: "Citação" })}
            >
              <span class="rf:font-700">"</span>
            </ToolButton>
          </div>
        </Show>

        {
          /* Paragraph alignment: every paragraph the selection touches.
              Greyed with the caret outside a paragraph (a heading, a list)
              and nothing selected. */
        }
        <Show when={blockStylesOk()}>
          <Divider />
          <div class="rf:flex rf:items-center rf:gap-0.5">
            <For each={ALIGN_BUTTONS()}>
              {(b) => (
                <ToolButton
                  active={() => p.context()?.align === b.align}
                  disabled={p.context()?.align === undefined &&
                    p.context()?.hasSelection !== true}
                  onClick={() => p.api()?.setParagraphAlign(b.align)}
                  label={b.label}
                >
                  <Icon name={b.icon} class="rf:h-4 rf:w-4" />
                </ToolButton>
              )}
            </For>
          </div>
        </Show>

        {
          /* The caret is in a TABLE: rows and columns, in the pill rather
              than only behind a right-click. */
        }
        <Show when={p.context()?.table !== undefined}>
          <Divider />
          <div class="rf:flex rf:items-center rf:gap-0.5">
            <Popover
              label={t3({ en: "Table", fr: "Tableau", pt: "Tabela" })}
              title={t3({ en: "Table", fr: "Tableau", pt: "Tabela" })}
            >
              {(close) => (
                <div class="rf:ui-spy-sm rf:flex rf:w-56 rf:flex-col">
                  {
                    /* The table's caption: a `Table:` line over it, which a
                      numbered document numbers "Tableau N". Written when the
                      menu closes. */
                  }
                  <DraftInput
                    label={t3({
                      en: "Caption",
                      fr: "Légende",
                      pt: "Legenda",
                    })}
                    value={p.context()?.table?.caption ?? ""}
                    placeholder={t3({
                      en: "A title over the table",
                      fr: "Un titre au-dessus du tableau",
                      pt: "Um título sobre a tabela",
                    })}
                    onCommit={(v) => p.api()?.setTableCaption(v)}
                  />
                  <MenuDivider />
                  <For each={TABLE_ACTIONS()}>
                    {(row) => (
                      <>
                        <Show when={row.divider}>
                          <MenuDivider />
                        </Show>
                        <PopoverRow
                          active={false}
                          onClick={() => {
                            p.api()?.applyTableAction(row.action);
                            close();
                          }}
                        >
                          {row.label}
                        </PopoverRow>
                      </>
                    )}
                  </For>
                </div>
              )}
            </Popover>
          </div>
        </Show>

        {/* The block under the cursor — its fence attributes append here. */}
        <Show when={target()}>
          {(block) => (
            <>
              <Divider />
              <div class="rf:flex rf:flex-wrap rf:items-center rf:gap-0.5">
                <span
                  class="rf:bg-base-100 rf:shrink-0 rf:rounded-full rf:border rf:px-2 rf:py-0.5 rf:text-xs"
                  classList={{
                    "rf:text-danger": block().name === "slot" &&
                      areaOutOfRange(),
                    "rf:text-base-content-muted": block().name !== "slot" ||
                      !areaOutOfRange(),
                  }}
                >
                  {block().name === "slot" && templateArea() !== undefined
                    ? areaText()
                    : isFastrBlockName(block().name)
                    ? fastrBlockShortLabel(block().name as FastrBlockName)
                    : block().name}
                </span>

                {
                  /* A page template's layout, as the Insert gallery shows
                      them: the page is rewritten in the one picked, its
                      content carried over (switchPageLayoutEdit). */
                }
                <Show when={pageFence()}>
                  {(page) => (
                    <Popover
                      label={
                        <>
                          {`${
                            t3({
                              en: "Layout",
                              fr: "Mise en page",
                              pt: "Disposição",
                            })
                          }: ${
                            fastrTemplateLabel(
                              String(page().attrs["layout"] ?? ""),
                            )
                          }`}
                          <Show when={templateProblems().length > 0}>
                            <span class="rf:bg-danger rf:rounded-full rf:px-1.5 rf:text-xs rf:text-white">
                              {templateProblems().length}
                            </span>
                          </Show>
                        </>
                      }
                      title={t3({
                        en: "Change the page's layout",
                        fr: "Changer la mise en page",
                        pt: "Alterar a disposição da página",
                      })}
                    >
                      {(close) => (
                        <TemplatePicker
                          scopeClass={scopeClass}
                          header={
                            <TemplateStatus
                              problems={templateProblems()}
                              missing={p.context()?.template?.missing ?? []}
                              onAddArea={(name) => {
                                p.api()?.addPageSlot(page().line, name);
                                close();
                              }}
                            />
                          }
                          current={String(page().attrs["layout"] ?? "")}
                          onPick={(template) => {
                            p.api()?.switchPageLayout(
                              page().line,
                              template.layout,
                            );
                            close();
                          }}
                        />
                      )}
                    </Popover>
                  )}
                </Show>

                {
                  /* The area the caret is in (named here when the caret is
                      on something inside it), and its Add item, greyed at
                      the layout's max. */
                }
                <Show when={templateArea()}>
                  {(area) => (
                    <>
                      <Show when={block().name !== "slot"}>
                        <span
                          class="rf:bg-base-100 rf:shrink-0 rf:rounded-full rf:border rf:px-2 rf:py-0.5 rf:text-xs"
                          classList={{
                            "rf:text-danger": areaOutOfRange(),
                            "rf:text-base-content-muted": !areaOutOfRange(),
                          }}
                        >
                          {areaText()}
                        </span>
                      </Show>
                      <Show when={area().kind}>
                        {(kind) => (
                          <ToolButton
                            disabled={area().full}
                            label={area().full
                              ? t3({
                                en: `This area holds up to ${area().max}`,
                                fr: `Cette zone accepte au plus ${area().max}`,
                                pt: `Esta área aceita no máximo ${area().max}`,
                              })
                              : fastrTemplateAddItemLabel(area().name, kind())}
                            onClick={() =>
                              p.api()?.addPageSlotItem(area().line)}
                          >
                            + {fastrTemplateAddItemLabel(area().name, kind())}
                          </ToolButton>
                        )}
                      </Show>
                    </>
                  )}
                </Show>

                <Show when={targetName()}>
                  {(name) => (
                    <For each={liveChoiceControls(name())}>
                      {(control) => (
                        <Popover
                          label={`${control.label}: ${
                            control.options.find(
                              (o) =>
                                o.value ===
                                  (attrValue(control.attr) ?? control.fallback),
                            )?.label ?? control.fallback
                          }`}
                          title={control.label}
                        >
                          {(close) => (
                            <div class="rf:ui-spy-sm rf:flex rf:flex-col">
                              <For each={control.options}>
                                {(option) => (
                                  <PopoverRow
                                    active={(attrValue(control.attr) ??
                                      control.fallback) === option.value}
                                    onClick={() => {
                                      patch(
                                        control.attr,
                                        option.value === control.fallback
                                          ? undefined
                                          : option.value,
                                      );
                                      close();
                                    }}
                                  >
                                    {option.label}
                                  </PopoverRow>
                                )}
                              </For>
                            </div>
                          )}
                        </Popover>
                      )}
                    </For>
                  )}
                </Show>

                <Show when={block().name === "logos" && p.canInsertImage()}>
                  <ToolButton
                    onClick={() => p.onEditLogos(block())}
                    label={t3({
                      en: "Choose the logos",
                      fr: "Choisir les logos",
                      pt: "Escolher os logótipos",
                    })}
                  >
                    {t3({
                      en: "Edit logos…",
                      fr: "Modifier les logos…",
                      pt: "Editar logótipos…",
                    })}
                  </ToolButton>
                </Show>

                {
                  /* One background menu: tone presets over literal colours.
                      The trigger swatch shows whichever ground is active. Not
                      on a tiles or columns GRID: a ground behind the whole row
                      reads as a mistake (the cards and columns inside take
                      their own), so the grid offers none. */
                }
                <Show
                  when={block().name !== "tiles" && block().name !== "columns"}
                >
                  <Popover
                    label={
                      <span class="rf:flex rf:items-center rf:gap-1.5">
                        <Show
                          when={attrValue("bg")}
                          fallback={
                            <span class={scopeClass}>
                              <span
                                class={`fm-tone fm-tone--${
                                  attrValue(toneAttrFor(block().name)) ??
                                    "default"
                                } rf:inline-block rf:h-3.5 rf:w-3.5 rf:rounded-full`}
                              />
                            </span>
                          }
                        >
                          {(bg) => (
                            <span
                              class="rf:inline-block rf:h-3.5 rf:w-3.5 rf:rounded-full rf:border"
                              style={{ "background-color": bg() }}
                            />
                          )}
                        </Show>
                        {t3({ en: "Background", fr: "Fond", pt: "Fundo" })}
                      </span>
                    }
                    title={t3({ en: "Background", fr: "Fond", pt: "Fundo" })}
                  >
                    {(close) => (
                      <GroundPanel
                        scopeClass={scopeClass}
                        tone={attrValue("bg") !== undefined
                          ? "literal"
                          : (fastrSurfaceTone(block().attrs) ?? "default")}
                        literal={attrValue("bg")}
                        onTone={(tone) =>
                          patchGround({
                            [toneAttrFor(block().name)]: tone === "default"
                              ? undefined
                              : tone,
                            bg: undefined,
                          })}
                        onLiteral={(color) =>
                          patchGround({
                            [toneAttrFor(block().name)]: undefined,
                            bg: color,
                          })}
                        onPick={close}
                      />
                    )}
                  </Popover>
                </Show>

                {
                  /* A cover's logos, at its top and at its bottom: set from
                    here; a press on them on the page opens this menu. */
                }
                <Show
                  when={block().name === "cover" && p.canInsertImage()
                    ? p.context()?.coverLogos
                    : undefined}
                >
                  {(logos) => (
                    <Popover
                      openRequest={() => p.coverLogosRequest?.() ?? 0}
                      label={t3({ en: "Logos", fr: "Logos", pt: "Logótipos" })}
                      title={t3({ en: "Logos", fr: "Logos", pt: "Logótipos" })}
                    >
                      {(close) => (
                        <CoverLogosPanel
                          logos={logos()}
                          onChoose={(position) => {
                            close();
                            const l = logos();
                            const row = l[position];
                            if (row === undefined) {
                              p.onAddCoverLogos(l.coverLine, position);
                            } else {
                              p.onEditLogos({
                                name: "logos",
                                attrs: row.attrs,
                                line: row.line,
                                markerLength: 3,
                                indent: "",
                              });
                            }
                          }}
                          onPatch={(position, patch) => {
                            const row = logos()[position];
                            if (row !== undefined) {
                              p.api()?.setBlockAttrs(row.line, patch);
                            }
                          }}
                          onMove={(position) =>
                            p.api()?.moveCoverLogos(
                              logos().coverLine,
                              position,
                            )}
                          onRemove={(position) =>
                            p.api()?.setCoverLogos(
                              logos().coverLine,
                              position,
                              undefined,
                            )}
                        />
                      )}
                    </Popover>
                  )}
                </Show>

                {
                  /* An official cover's own colours: its title box or band,
                    its issue number, its date. */
                }
                <Show
                  when={block().name === "cover" &&
                    fastrCoverColorParts(attrValue("layout")).length > 0}
                >
                  <Popover
                    label={
                      <span class="rf:flex rf:items-center rf:gap-1.5">
                        <CoverColorDots attrs={block().attrs} />
                        {t3({ en: "Colours", fr: "Couleurs", pt: "Cores" })}
                      </span>
                    }
                    title={t3({
                      en: "Cover colours",
                      fr: "Couleurs de la couverture",
                      pt: "Cores da capa",
                    })}
                  >
                    {() => (
                      <CoverColorsPanel
                        attrs={block().attrs}
                        scopeClass={scopeClass}
                        onPatch={patchGround}
                      />
                    )}
                  </Popover>
                </Show>
              </div>
            </>
          )}
        </Show>
      </Show>
    </ToolbarRow>
  );
}

// The Google-Docs table size picker: a grid of cells, hover extends the
// highlighted block from the top-left, click inserts that many columns and
// (body) rows. Columns cap at 6 — tableSnippet clamps there, since a report
// column can't usefully hold more.
const TABLE_PICKER_COLS = 6;
const TABLE_PICKER_ROWS = 8;

// The count picker (stat tiles, cards, columns — or steps): one row of
// cells, hover extends the highlighted run from the left, click inserts that
// many. Grids read "N across"; a caller with another noun passes `caption`.
function TilesPicker(p: {
  onPick: (n: number) => void;
  max?: number;
  caption?: (n: number) => string;
}) {
  const [hover, setHover] = createSignal(1);
  const caption = (n: number) =>
    p.caption
      ? p.caption(n)
      : `${n} ${t3({ en: "across", fr: "en largeur", pt: "lado a lado" })}`;
  return (
    <div class="rf:bg-base-100 rf:ui-pad-sm rf:shadow-floating rf:rounded rf:border">
      <div class="rf:flex rf:gap-0.5">
        <For
          each={Array.from(
            { length: p.max ?? TILES_MAX_COLS },
            (_, i) => i + 1,
          )}
        >
          {(n) => (
            <button
              type="button"
              class="rf:h-6 rf:w-6 rf:rounded-[2px] rf:border"
              classList={{
                "rf:bg-primary-subtle rf:border-primary": n <= hover(),
                "rf:bg-base-200 rf:border-base-300": n > hover(),
              }}
              onMouseEnter={() => setHover(n)}
              onClick={() => p.onPick(n)}
            />
          )}
        </For>
      </div>
      <div class="rf:text-base-content-muted rf:pt-1 rf:text-center rf:text-xs">
        {caption(hover())}
      </div>
    </div>
  );
}

// Word count and the rest — what people open a File or Page menu looking for.
function DetailRows(p: {
  stats: {
    words: number;
    headings: number;
    figures: number;
    images: number;
    lastSaved: string;
  };
}) {
  const rows = () => [
    {
      label: t3({ en: "Words", fr: "Mots", pt: "Palavras" }),
      value: String(p.stats.words),
    },
    {
      label: t3({ en: "Headings", fr: "Titres", pt: "Títulos" }),
      value: String(p.stats.headings),
    },
    {
      label: t3({
        en: "Visualizations",
        fr: "Visualisations",
        pt: "Visualizações",
      }),
      value: String(p.stats.figures),
    },
    {
      label: t3({ en: "Images", fr: "Images", pt: "Imagens" }),
      value: String(p.stats.images),
    },
    ...(p.stats.lastSaved
      ? [
        {
          label: t3({
            en: "Last saved",
            fr: "Dernier enregistrement",
            pt: "Última gravação",
          }),
          value: p.stats.lastSaved,
        },
      ]
      : []),
  ];
  return (
    <div class="rf:flex rf:flex-col rf:gap-1 rf:text-xs">
      <For each={rows()}>
        {(row) => (
          <div class="rf:flex rf:items-center rf:gap-3">
            <span class="rf:text-base-content-muted rf:flex-1">
              {row.label}
            </span>
            <span class="rf:font-mono">{row.value}</span>
          </div>
        )}
      </For>
    </div>
  );
}

// The paragraph alignment buttons, in Google Docs' order.
function ALIGN_BUTTONS(): {
  align: FastrAlign;
  icon: "alignLeft" | "alignCenter" | "alignRight" | "alignJustified";
  label: string;
}[] {
  return [
    {
      align: "left",
      icon: "alignLeft",
      label: t3({
        en: "Align left",
        fr: "Aligner à gauche",
        pt: "Alinhar à esquerda",
      }),
    },
    {
      align: "center",
      icon: "alignCenter",
      label: t3({ en: "Center", fr: "Centrer", pt: "Centrar" }),
    },
    {
      align: "right",
      icon: "alignRight",
      label: t3({
        en: "Align right",
        fr: "Aligner à droite",
        pt: "Alinhar à direita",
      }),
    },
    {
      align: "justify",
      icon: "alignJustified",
      label: t3({ en: "Justify", fr: "Justifier", pt: "Justificar" }),
    },
  ];
}

// The table set, in the order Google Docs uses.
function TABLE_ACTIONS(): {
  action: TableCellAction;
  label: string;
  divider?: boolean;
}[] {
  return [
    {
      action: "insertRowAbove",
      label: t3({
        en: "Insert row above",
        fr: "Insérer une ligne au-dessus",
        pt: "Inserir linha acima",
      }),
    },
    {
      action: "insertRowBelow",
      label: t3({
        en: "Insert row below",
        fr: "Insérer une ligne en dessous",
        pt: "Inserir linha abaixo",
      }),
    },
    {
      action: "insertColLeft",
      label: t3({
        en: "Insert column left",
        fr: "Insérer une colonne à gauche",
        pt: "Inserir coluna à esquerda",
      }),
      divider: true,
    },
    {
      action: "insertColRight",
      label: t3({
        en: "Insert column right",
        fr: "Insérer une colonne à droite",
        pt: "Inserir coluna à direita",
      }),
    },
    {
      action: "deleteRow",
      label: t3({
        en: "Delete row",
        fr: "Supprimer la ligne",
        pt: "Eliminar linha",
      }),
      divider: true,
    },
    {
      action: "deleteCol",
      label: t3({
        en: "Delete column",
        fr: "Supprimer la colonne",
        pt: "Eliminar coluna",
      }),
    },
  ];
}

// A theme at a glance: its page, ink and accent, in its own heading face.
// Drawn from the tokens rather than the stylesheet, so the flyout costs no
// scoped copy of every theme's CSS.
function ThemeChip(p: { theme: FastrReportTheme }) {
  const tok = () => fastrThemeTokens(p.theme);
  return (
    <span
      class="rf:border-base-300 rf:flex rf:h-10 rf:w-full rf:items-center rf:gap-1 rf:overflow-hidden rf:rounded rf:border rf:px-1.5"
      style={{ background: tok().page, color: tok().ink }}
    >
      <span
        class="rf:text-sm rf:leading-none"
        style={{
          "font-family": tok().fontHeading,
          "font-weight": tok().headingWeight,
        }}
      >
        Aa
      </span>
      <span class="rf:flex rf:flex-1 rf:flex-col rf:gap-0.5">
        <span
          class="rf:block rf:h-1 rf:w-full rf:rounded-full"
          style={{ background: tok().accent }}
        />
        <span
          class="rf:block rf:h-1 rf:w-3/4 rf:rounded-full"
          style={{ background: tok().inkMuted }}
        />
      </span>
      <span
        class="rf:h-5 rf:w-2"
        style={{ background: tok().grounds.ink.color }}
      />
    </span>
  );
}

// The cover picker: one tile per composition, each the real cover markup
// rendered under the toolbar's scoped theme sheet (buildFastrCoverTileCss
// shrinks and fills it), so a tile IS what the insert will look like in the
// current theme — a re-theme re-renders the tiles with everything else.
function CoverPicker(p: {
  scopeClass: string;
  onPick: (preset: FastrCoverPreset) => void;
}) {
  const tileText = () => ({
    kicker: t3({
      en: "Ministry · 2026",
      fr: "Ministère · 2026",
      pt: "Ministério · 2026",
    }),
    title: t3({ en: "Report title", fr: "Titre du rapport", pt: "Título" }),
    sub: t3({
      en: "What this report covers",
      fr: "Ce que couvre ce rapport",
      pt: "O que este relatório cobre",
    }),
    ...officialCoverText(),
  });
  // One group of tiles, each the real cover under the current theme.
  const tiles = (presets: readonly FastrCoverPreset[]) => (
    <div class="rf:grid rf:grid-cols-2 rf:gap-2">
      <For each={presets}>
        {(preset) => (
          <button
            type="button"
            class="rf:ui-hoverable-base-200 rf:flex rf:flex-col rf:gap-1 rf:rounded rf:p-1 rf:text-left"
            onClick={() => p.onPick(preset)}
          >
            <div
              class={`fm-cover-tile rf:border-base-300 rf:w-full rf:border ${p.scopeClass}`}
              innerHTML={renderFastrMarkdownToHtml(
                coverSnippet(preset, tileText()),
                { lineAnchors: false },
              )}
            />
            <div class="rf:text-xs">
              {fastrCoverLayoutLabel(preset.layout)}
            </div>
          </button>
        )}
      </For>
    </div>
  );
  return (
    <div class="rf:bg-base-100 rf:ui-pad-sm rf:ui-spy-sm rf:shadow-floating rf:w-80 rf:rounded rf:border">
      {tiles(FASTR_COVER_PRESETS)}
      <div class="rf:text-base-content-muted rf:text-xs rf:font-700">
        {t3({
          en: "Official covers: logos and ministry lines",
          fr: "Couvertures officielles : logos et en-tête du ministère",
          pt: "Capas oficiais: logótipos e cabeçalho do ministério",
        })}
      </div>
      {tiles(FASTR_OFFICIAL_COVER_PRESETS)}
    </div>
  );
}

// An official cover's starting words: its ministry lines, issue and date.
function officialCoverText() {
  return {
    lines: [
      t3({
        en: "REPUBLIC OF EXAMPLE",
        fr: "RÉPUBLIQUE D'EXEMPLE",
        pt: "REPÚBLICA DE EXEMPLO",
      }),
      t3({
        en: "Ministry of Health",
        fr: "Ministère de la Santé",
        pt: "Ministério da Saúde",
      }),
      t3({
        en: "Regional health directorate",
        fr: "Direction régionale de la santé",
        pt: "Direção regional de saúde",
      }),
    ],
    issue: t3({ en: "No. 01/2026", fr: "N°01/2026", pt: "N.º 01/2026" }),
    date: t3({ en: "January 2026", fr: "Janvier 2026", pt: "Janeiro 2026" }),
  };
}

function TemplatePicker(p: {
  scopeClass: string;
  onPick: (template: FastrPageTemplate) => void;
  // The layout already in use (the Layout control), marked.
  current?: string;
  // Above the gallery (the Layout control's page status).
  header?: JSX.Element;
}) {
  return (
    <div class="rf:bg-base-100 rf:ui-pad-sm rf:shadow-floating rf:max-h-[70vh] rf:w-96 rf:overflow-y-auto rf:rounded rf:border">
      {p.header}
      <div class="rf:grid rf:grid-cols-3 rf:gap-2">
        <For each={FASTR_PAGE_TEMPLATES}>
          {(template) => (
            <button
              type="button"
              class={`rf:ui-hoverable-base-200 rf:flex rf:flex-col rf:items-center rf:gap-1 rf:rounded rf:p-1 ${
                p.current === template.layout ? "rf:bg-base-200" : ""
              }`}
              aria-pressed={p.current === undefined
                ? undefined
                : p.current === template.layout}
              onClick={() => p.onPick(template)}
            >
              <div
                class={`fm-tpl-tile rf:border-base-300 rf:border ${p.scopeClass}`}
                innerHTML={renderFastrMarkdownToHtml(template.placeholder, {
                  lineAnchors: false,
                })}
              />
              <div class="rf:w-24 rf:text-center rf:text-xs">
                {fastrTemplateLabel(template.layout)}
              </div>
            </button>
          )}
        </For>
      </div>
    </div>
  );
}

// The Layout control's head: what the page gets wrong, and the areas of
// its layout it could add. Nothing when the page is whole.
function TemplateStatus(p: {
  problems: string[];
  missing: string[];
  onAddArea: (name: string) => void;
}) {
  return (
    <Show when={p.problems.length > 0 || p.missing.length > 0}>
      <div class="rf:mb-2 rf:flex rf:flex-col rf:gap-2 rf:border-b rf:pb-2">
        <Show when={p.problems.length > 0}>
          <ul class="rf:text-danger rf:flex rf:flex-col rf:gap-0.5 rf:text-xs">
            <For each={p.problems}>{(problem) => <li>{problem}</li>}</For>
          </ul>
        </Show>
        <Show when={p.missing.length > 0}>
          <div class="rf:flex rf:flex-wrap rf:items-center rf:gap-1 rf:text-xs">
            <span class="rf:text-base-content-muted">
              {t3({
                en: "Add area:",
                fr: "Ajouter une zone :",
                pt: "Adicionar área:",
              })}
            </span>
            <For each={p.missing}>
              {(name) => (
                <button
                  type="button"
                  class="rf:ui-hoverable-base-200 rf:rounded-full rf:border rf:px-2 rf:py-0.5"
                  onClick={() => p.onAddArea(name)}
                >
                  + {fastrTemplateAreaLabel(name)}
                </button>
              )}
            </For>
          </div>
        </Show>
      </div>
    </Show>
  );
}

// A page template takes a page of its own: above the caret's page or below it.
function PageSideModal(
  p: ModalProps<{ page: number }, "above" | "below">,
): JSX.Element {
  return (
    <Modal
      title={t3({
        en: "Where should the page go?",
        fr: "Où placer la page ?",
        pt: "Onde colocar a página?",
      })}
      width="sm"
      onCancel={() => p.close(undefined)}
      actions={[
        {
          label: t3({
            en: `Above page ${p.page}`,
            fr: `Au-dessus de la page ${p.page}`,
            pt: `Acima da página ${p.page}`,
          }),
          onClick: () => p.close("above"),
          outline: true,
        },
        {
          label: t3({
            en: `Below page ${p.page}`,
            fr: `Au-dessous de la page ${p.page}`,
            pt: `Abaixo da página ${p.page}`,
          }),
          onClick: () => p.close("below"),
        },
      ]}
    >
      {t3({
        en: `A page template takes a whole page. You are on page ${p.page}.`,
        fr:
          `Un modèle de page occupe une page entière. Vous êtes à la page ${p.page}.`,
        pt:
          `Um modelo de página ocupa uma página inteira. Está na página ${p.page}.`,
      })}
    </Modal>
  );
}

function TableGridPicker(p: { onPick: (cols: number, rows: number) => void }) {
  const [hover, setHover] = createSignal({ c: 1, r: 1 });
  const cells = Array.from(
    { length: TABLE_PICKER_COLS * TABLE_PICKER_ROWS },
    (_, i) => ({
      c: (i % TABLE_PICKER_COLS) + 1,
      r: Math.floor(i / TABLE_PICKER_COLS) + 1,
    }),
  );
  return (
    <div class="rf:bg-base-100 rf:ui-pad-sm rf:shadow-floating rf:rounded rf:border">
      <div
        class="rf:grid rf:gap-0.5"
        style={{
          "grid-template-columns": `repeat(${TABLE_PICKER_COLS}, 1rem)`,
        }}
      >
        <For each={cells}>
          {(cell) => (
            <button
              type="button"
              class="rf:h-4 rf:w-4 rf:rounded-[2px] rf:border"
              classList={{
                "rf:bg-primary-subtle rf:border-primary": cell.c <= hover().c &&
                  cell.r <= hover().r,
                "rf:bg-base-200 rf:border-base-300": cell.c > hover().c ||
                  cell.r > hover().r,
              }}
              onMouseEnter={() => setHover({ c: cell.c, r: cell.r })}
              onClick={() => p.onPick(cell.c, cell.r)}
            />
          )}
        </For>
      </div>
      <div class="rf:text-base-content-muted rf:pt-1 rf:text-center rf:text-xs">
        {hover().c} × {hover().r}
      </div>
    </div>
  );
}

function roleClassOf(role: FastrInkRole | undefined): string {
  return role === undefined ? "" : `fm-mark fm-mark--${role}`;
}

// The combined ground panel: the theme's four TONES as preset swatches on
// top (roles, so they re-theme with the document) above the literal colour
// grid (the "standard" set of fixed colours) and a hex field
// for anything else. Tone swatches paint the REAL scoped rule, so a swatch is
// the ground the report will get; the "default" tone is the clear, drawn as a
// struck-through chip so the row reads as four colours and a none. `onPick`
// fires after any swatch click so a popover caller can close; live hex typing
// deliberately does not fire it.
// `barcolor=` as GroundPanel reads a slot: "default" (absent, the ink), a
// tone name, or "literal".
function barToneOf(v: string | undefined): string {
  if (v === undefined || v.trim() === "") return "default";
  const tone = fastrToneOf(v);
  return tone === "ink" ? "default" : tone ?? "literal";
}

function GroundPanel(p: {
  scopeClass: string;
  tone: string; // "default" | a tone name | "literal"
  literal: string | undefined;
  onTone: (tone: FastrTone) => void;
  onLiteral: (color: string) => void;
  onPick?: () => void;
}) {
  return (
    <div class="rf:flex rf:w-56 rf:flex-col">
      <div class="rf:text-base-content-muted rf:pb-1 rf:text-xs">
        {t3({ en: "Theme tones", fr: "Tons du thème", pt: "Tons do tema" })}
      </div>
      <div class="rf:grid rf:grid-cols-6 rf:gap-1">
        <For each={FASTR_TONES}>
          {(tone) => (
            <button
              type="button"
              class="rf:ui-focusable rf:h-6 rf:cursor-pointer rf:overflow-hidden rf:rounded"
              classList={{
                "rf:ring-2 rf:ring-primary": p.literal === undefined &&
                  p.tone === tone,
              }}
              title={fastrToneLabel(tone)}
              onClick={() => {
                p.onTone(tone);
                p.onPick?.();
              }}
            >
              <Show
                when={tone !== "default"}
                fallback={
                  <span
                    class="rf:text-base-content-muted rf:flex rf:h-full rf:w-full rf:items-center rf:justify-center rf:border"
                    style={{
                      background:
                        "linear-gradient(to top right, transparent 46%, currentColor 46%, currentColor 54%, transparent 54%)",
                    }}
                  />
                }
              >
                <span class={`${p.scopeClass} rf:block rf:h-full rf:w-full`}>
                  <span
                    class={`fm-tone fm-tone--${tone} rf:flex rf:h-full rf:w-full rf:items-center rf:justify-center rf:text-xs`}
                  >
                    Aa
                  </span>
                </span>
              </Show>
            </button>
          )}
        </For>
      </div>
      <LiteralColours
        literal={p.literal}
        onLiteral={p.onLiteral}
        onPick={p.onPick}
      />
    </div>
  );
}

// The text colour panel — the same shape as the ground panel: the theme's
// INK ROLES as preset swatches on top (they re-theme with the document; the
// first swatch is "none", the ground's own ink), the literal grid and hex
// field below. Role swatches paint the REAL scoped rule.
function InkPanel(p: {
  scopeClass: string;
  role: FastrInkRole | undefined;
  literal: string | undefined;
  onRole: (role: FastrInkRole | undefined) => void;
  onLiteral: (color: string) => void;
  onPick?: () => void;
}) {
  const presets: (FastrInkRole | undefined)[] = [undefined, ...FASTR_INK_ROLES];
  return (
    <div class="rf:flex rf:w-56 rf:flex-col">
      <div class="rf:text-base-content-muted rf:pb-1 rf:text-xs">
        {t3({
          en: "Theme colours",
          fr: "Couleurs du thème",
          pt: "Cores do tema",
        })}
      </div>
      <div class="rf:grid rf:grid-cols-7 rf:gap-1">
        <For each={presets}>
          {(role) => (
            <button
              type="button"
              class="rf:ui-focusable rf:h-6 rf:cursor-pointer rf:overflow-hidden rf:rounded rf:border"
              classList={{
                "rf:ring-2 rf:ring-primary": p.literal === undefined &&
                  p.role === role,
              }}
              title={role === undefined
                ? t3({ en: "None", fr: "Aucune", pt: "Nenhuma" })
                : fastrRoleLabel(role)}
              onClick={() => {
                p.onRole(role);
                p.onPick?.();
              }}
            >
              <span
                class={`${p.scopeClass} rf:flex rf:h-full rf:w-full rf:items-center rf:justify-center rf:text-xs`}
              >
                <span class={`${roleClassOf(role)} rf:font-700`}>Aa</span>
              </span>
            </button>
          )}
        </For>
      </div>
      <LiteralColours
        literal={p.literal}
        onLiteral={p.onLiteral}
        onPick={p.onPick}
      />
    </div>
  );
}

// An official cover's colours (fastrCoverAccentsOf), one part at a time:
// the parts its layout has, each a fixed colour or the theme's. Every change
// writes all three attributes in one fence rewrite, in their plain form (an
// older two-colour boxcolor= comes apart into boxcolor= and issuecolor=).
function coverColorNow(attrs: FastrOpenFence["attrs"]) {
  const a = fastrCoverAccentsOf(attrs);
  return { box: a.box?.bg, issue: a.issue?.bg, date: a.date };
}

function coverColorPartLabel(
  part: FastrCoverColorPart,
  layout: string | undefined,
): string {
  switch (part) {
    case "box":
      return layout === "banner"
        ? t3({ en: "Band", fr: "Bandeau", pt: "Faixa" })
        : t3({ en: "Title box", fr: "Cadre du titre", pt: "Caixa do título" });
    case "issue":
      return t3({ en: "Issue number", fr: "Numéro", pt: "Número" });
    case "date":
      return t3({ en: "Date", fr: "Date", pt: "Data" });
  }
}

function CoverColorDots(p: { attrs: FastrOpenFence["attrs"] }) {
  const layout = () => {
    const v = p.attrs["layout"];
    return typeof v === "string" ? v : undefined;
  };
  return (
    <span class="rf:flex rf:-space-x-1">
      <For each={fastrCoverColorParts(layout())}>
        {(part) => {
          const c = () => coverColorNow(p.attrs)[part];
          return (
            <span
              class="rf:bg-base-100 rf:inline-block rf:h-3.5 rf:w-3.5 rf:rounded-full rf:border"
              style={c() === undefined
                ? undefined
                : { "background-color": c() }}
            />
          );
        }}
      </For>
    </span>
  );
}

function CoverColorsPanel(p: {
  attrs: FastrOpenFence["attrs"];
  scopeClass: string;
  onPatch: (patch: FastrFencePatch) => void;
}) {
  const layout = () => {
    const v = p.attrs["layout"];
    return typeof v === "string" ? v : undefined;
  };
  const parts = () => fastrCoverColorParts(layout());
  const [part, setPart] = createSignal<FastrCoverColorPart>(parts()[0]);
  const current = () => coverColorNow(p.attrs)[part()];
  function set(color: string | undefined) {
    const now = { ...coverColorNow(p.attrs), [part()]: color };
    p.onPatch({
      boxcolor: now.box,
      // Unset, the issue would take the box's colour: the theme's is said.
      issuecolor: now.issue === undefined
        ? now.box === undefined ? undefined : "accent"
        : now.issue === now.box
        ? undefined
        : now.issue,
      datecolor: now.date,
    });
  }
  return (
    <div class="rf:flex rf:w-60 rf:flex-col">
      {/* Which part the colours below paint: tabs, not ticked choices. */}
      <div class="rf:border-base-300 rf:flex rf:border-b">
        <For each={parts()}>
          {(k) => (
            <button
              type="button"
              class="rf:ui-focusable rf:-mb-px rf:flex rf:flex-1 rf:cursor-pointer rf:items-center rf:justify-center rf:gap-1 rf:border-b-2 rf:px-1 rf:py-1.5 rf:text-xs rf:whitespace-nowrap"
              classList={{
                "rf:border-primary rf:font-700": part() === k,
                "rf:border-transparent rf:text-base-content-muted":
                  part() !== k,
              }}
              onClick={() => setPart(k)}
            >
              <span
                class="rf:inline-block rf:h-3 rf:w-3 rf:shrink-0 rf:rounded-full rf:border"
                classList={{
                  [p.scopeClass]: coverColorNow(p.attrs)[k] === undefined,
                }}
                style={{
                  background: coverColorNow(p.attrs)[k] ??
                    coverThemePaint(k),
                }}
              />
              <span>{coverColorPartLabel(k, layout())}</span>
            </button>
          )}
        </For>
      </div>
      <LiteralColours
        literal={current()}
        onLiteral={(c) => set(c)}
        theme={{
          scopeClass: p.scopeClass,
          paint: coverThemePaint(part()),
          active: current() === undefined,
          onPick: () => set(undefined),
        }}
      />
    </div>
  );
}

// What a cover part takes from the theme when it has no colour of its own:
// the box, band and issue strip the accent ground, the date the ink.
function coverThemePaint(part: FastrCoverColorPart): string {
  return part === "date" ? "var(--fm-ink)" : "var(--fm-accent-ground)";
}

// A cover's logos, position by position (its top, its bottom): for a
// position with a row, the picker, its alignment (where it places anything:
// fastrCoverLogosAlign for the top, always at the bottom), its size, a move
// to the other position when that is free, and taking it away; for an
// empty one, the picker.
type CoverLogosContext = NonNullable<ReportBlockContext["coverLogos"]>;
function CoverLogosPanel(p: {
  logos: CoverLogosContext;
  onChoose: (position: FastrCoverLogoPosition) => void;
  onPatch: (position: FastrCoverLogoPosition, patch: FastrFencePatch) => void;
  onMove: (position: FastrCoverLogoPosition) => void;
  onRemove: (position: FastrCoverLogoPosition) => void;
}) {
  const label = (position: FastrCoverLogoPosition) =>
    position === "top"
      ? t3({ en: "At the top", fr: "En haut", pt: "Em cima" })
      : t3({ en: "At the bottom", fr: "En bas", pt: "Em baixo" });
  const canAlign = (position: FastrCoverLogoPosition) =>
    position === "bottom" || fastrCoverLogosAlign(p.logos.layout);
  return (
    <div class="rf:flex rf:w-60 rf:flex-col rf:gap-0.5">
      <For each={FASTR_COVER_LOGO_POSITIONS}>
        {(position, i) => {
          const row = () => p.logos[position];
          const other = position === "top" ? "bottom" : "top";
          return (
            <>
              <MenuGroupLabel label={label(position)} first={i() === 0} />
              <Show
                when={row()}
                fallback={
                  <PopoverRow
                    active={false}
                    onClick={() => p.onChoose(position)}
                  >
                    {t3({
                      en: "Add logos…",
                      fr: "Ajouter des logos…",
                      pt: "Adicionar logótipos…",
                    })}
                  </PopoverRow>
                }
              >
                {(r) => (
                  <>
                    <PopoverRow
                      active={false}
                      onClick={() => p.onChoose(position)}
                    >
                      {fastrLogoImageIds(r().attrs).length > 0
                        ? t3({
                          en: "Change logos…",
                          fr: "Changer les logos…",
                          pt: "Mudar os logótipos…",
                        })
                        : t3({
                          en: "Choose logos…",
                          fr: "Choisir des logos…",
                          pt: "Escolher logótipos…",
                        })}
                    </PopoverRow>
                    <Show when={canAlign(position)}>
                      <div class="rf:flex rf:gap-1 rf:px-2 rf:py-1">
                        <For each={FASTR_LOGO_ALIGNS}>
                          {(align) => (
                            <button
                              type="button"
                              class="rf:ui-focusable rf:flex-1 rf:cursor-pointer rf:rounded rf:border rf:py-1 rf:text-xs"
                              classList={{
                                "rf:bg-base-200 rf:font-700":
                                  fastrLogoAlign(r().attrs) === align,
                              }}
                              title={fastrLogoAlignLabel(align)}
                              onClick={() =>
                                p.onPatch(position, {
                                  align: align === "left" ? undefined : align,
                                })}
                            >
                              {align === "spread"
                                ? t3({
                                  en: "Spread",
                                  fr: "Étaler",
                                  pt: "Espalhar",
                                })
                                : fastrLogoAlignLabel(align)}
                            </button>
                          )}
                        </For>
                      </div>
                    </Show>
                    <div class="rf:flex rf:gap-1 rf:px-2 rf:py-1">
                      <For each={FASTR_LOGO_SIZES}>
                        {(size) => (
                          <button
                            type="button"
                            class="rf:ui-focusable rf:flex-1 rf:cursor-pointer rf:rounded rf:border rf:py-1 rf:text-xs"
                            classList={{
                              "rf:bg-base-200 rf:font-700":
                                fastrLogoSize(r().attrs) === size,
                            }}
                            title={fastrLogoSizeLabel(size)}
                            onClick={() =>
                              p.onPatch(position, {
                                size: size === "m" ? undefined : size,
                              })}
                          >
                            {size.toUpperCase()}
                          </button>
                        )}
                      </For>
                    </div>
                    <Show when={p.logos[other] === undefined}>
                      <PopoverRow
                        active={false}
                        onClick={() => p.onMove(position)}
                      >
                        {other === "bottom"
                          ? t3({
                            en: "Move to the bottom",
                            fr: "Déplacer en bas",
                            pt: "Mover para baixo",
                          })
                          : t3({
                            en: "Move to the top",
                            fr: "Déplacer en haut",
                            pt: "Mover para cima",
                          })}
                      </PopoverRow>
                    </Show>
                    <PopoverRow
                      active={false}
                      onClick={() => p.onRemove(position)}
                    >
                      {t3({
                        en: "Remove these logos",
                        fr: "Retirer ces logos",
                        pt: "Retirar estes logótipos",
                      })}
                    </PopoverRow>
                  </>
                )}
              </Show>
            </>
          );
        }}
      </For>
    </div>
  );
}

// A group's heading in a menu: the Page menu's settings stand in groups
// (look, page, headings, figures), each named, ruled off from the one above.
function MenuGroupLabel(p: { label: string; first?: boolean }) {
  return (
    <div
      class="rf:text-base-content-muted rf:px-2 rf:pb-0.5 rf:text-xs rf:font-700"
      classList={{
        "rf:border-base-300 rf:mt-1 rf:border-t rf:pt-2": p.first !== true,
        "rf:pt-1": p.first === true,
      }}
    >
      {p.label}
    </div>
  );
}

// The page frame (FastrPageFurniture): its style as tiles that draw it on a
// small page (the real geometry, scaled), then its colours, the outer line's
// and, on a frame of two lines, the inner line's, each a theme tone or a fixed
// colour. `framecolor=` holds them in that order; the accent by default.
function frameStyleLabel(style: FastrFrameStyle | undefined): string {
  switch (style) {
    case undefined:
      return t3({ en: "None", fr: "Aucun", pt: "Nenhuma" });
    case "line":
      return t3({ en: "Line", fr: "Filet", pt: "Linha" });
    case "double":
      return t3({ en: "Double", fr: "Double", pt: "Dupla" });
    case "bold":
      return t3({ en: "Bold", fr: "Épais", pt: "Grossa" });
    case "heavy":
      return t3({ en: "Heavy", fr: "Lourd", pt: "Pesada" });
    case "mat":
      return t3({
        en: "Coloured edge",
        fr: "Bord coloré",
        pt: "Margem colorida",
      });
  }
}

function FrameTile(p: {
  style: FastrFrameStyle | undefined;
  color: string;
  innerColor: string;
  active: boolean;
  onClick: () => void;
}) {
  // A sheet of 44 × 60 with a 12px margin, the frame at the geometry's own
  // proportions.
  const W = 44;
  const H = 60;
  const g = () =>
    p.style === undefined ? undefined : fastrFrameGeometry(p.style, 12);
  return (
    <button
      type="button"
      class="rf:ui-focusable rf:flex rf:flex-col rf:items-center rf:gap-1 rf:rounded rf:p-1 rf:text-xs"
      classList={{
        "rf:ring-2 rf:ring-primary rf:bg-primary-subtle": p.active,
        "rf:ui-hoverable-base-100": !p.active,
      }}
      title={frameStyleLabel(p.style)}
      onClick={p.onClick}
    >
      <span
        class="rf:relative rf:block rf:border rf:bg-white"
        style={{ width: `${W}px`, height: `${H}px` }}
      >
        <For each={g()?.lines ?? []}>
          {(line, i) => (
            <span
              class="rf:absolute rf:block"
              style={{
                inset: `${Math.max(0, g()!.inset + line.at)}px`,
                border: `${Math.max(1, Math.round(line.width * 0.6))}px solid ${
                  i() > 0 ? p.innerColor : p.color
                }`,
              }}
            />
          )}
        </For>
        {/* The text column, so the frame reads as round a page. */}
        <span
          class="rf:absolute rf:block rf:bg-base-300"
          style={{ left: "14px", right: "14px", top: "16px", height: "3px" }}
        />
        <span
          class="rf:absolute rf:block rf:bg-base-200"
          style={{ left: "14px", right: "14px", top: "23px", bottom: "16px" }}
        />
      </span>
      <span class="rf:max-w-16 rf:truncate">{frameStyleLabel(p.style)}</span>
    </button>
  );
}

function FramePanel(p: {
  scopeClass: string;
  style: string | undefined;
  colors: string | undefined;
  onPatch: (patch: FastrFencePatch) => void;
}) {
  const style = () =>
    (FASTR_FRAME_STYLES as readonly string[]).includes(p.style ?? "")
      ? p.style as FastrFrameStyle
      : undefined;
  const tokens = () =>
    (p.colors ?? "").split(/\s+/).filter((t) => t.length > 0);
  const twoLines = () => {
    const s = style();
    return s !== undefined && fastrFrameGeometry(s, 12).lines.length > 1;
  };
  const [which, setWhich] = createSignal<0 | 1>(0);
  const slot = () => (twoLines() ? which() : 0);
  // A slot's colour for a swatch: its literal, its tone's real ground (the
  // tile previews take it from the scope's stylesheet), or the accent.
  const shown = (k: 0 | 1) => {
    const t = tokens()[k] ?? (k === 1 ? tokens()[0] : undefined);
    if (t === undefined) return "var(--fm-accent)";
    const tone = fastrToneOf(t);
    return tone !== undefined && tone !== "default"
      ? `var(--fm-${tone}-ground)`
      : t;
  };
  const toneOf = (k: 0 | 1) => {
    const t = tokens()[k];
    if (t === undefined) return "default";
    const tone = fastrToneOf(t);
    return tone !== undefined ? tone : "literal";
  };
  const literalOf = (k: 0 | 1) =>
    toneOf(k) === "literal" ? tokens()[k] : undefined;
  function setColor(k: 0 | 1, value: string | undefined) {
    const next: (string | undefined)[] = [tokens()[0], tokens()[1]];
    next[k] = value;
    // The outer slot holds the place of an inner colour: the accent, said.
    if (next[1] !== undefined && next[0] === undefined) next[0] = "accent";
    if (!twoLines()) next[1] = undefined;
    const out = next.filter((c): c is string => c !== undefined);
    p.onPatch({ framecolor: out.length > 0 ? out.join(" ") : undefined });
  }
  const styles: (FastrFrameStyle | undefined)[] = [
    undefined,
    ...FASTR_FRAME_STYLES,
  ];
  return (
    <div class="rf:bg-base-100 rf:ui-pad-sm rf:shadow-floating rf:flex rf:w-72 rf:flex-col rf:gap-2 rf:rounded rf:border">
      <div
        class={`${p.scopeClass} rf:grid rf:grid-cols-3 rf:gap-1`}
      >
        <For each={styles}>
          {(s) => (
            <FrameTile
              style={s}
              color={shown(0)}
              innerColor={shown(1)}
              active={style() === s}
              onClick={() =>
                p.onPatch({
                  frame: s,
                  ...(s === undefined ? { framecolor: undefined } : {}),
                })}
            />
          )}
        </For>
      </div>
      <Show when={style() !== undefined}>
        <div class="rf:border-base-300 rf:flex rf:flex-col rf:gap-1 rf:border-t rf:pt-2">
          <Show
            when={twoLines()}
            fallback={
              <div class="rf:text-base-content-muted rf:text-xs">
                {t3({ en: "Colour", fr: "Couleur", pt: "Cor" })}
              </div>
            }
          >
            <div class="rf:flex rf:gap-1">
              <For
                each={[
                  {
                    k: 0 as const,
                    label: t3({
                      en: "Outer line",
                      fr: "Filet extérieur",
                      pt: "Linha exterior",
                    }),
                  },
                  {
                    k: 1 as const,
                    label: t3({
                      en: "Inner line",
                      fr: "Filet intérieur",
                      pt: "Linha interior",
                    }),
                  },
                ]}
              >
                {(opt) => (
                  <PopoverRow
                    active={slot() === opt.k}
                    onClick={() => setWhich(opt.k)}
                  >
                    <span class="rf:flex rf:items-center rf:gap-1.5">
                      <span class={p.scopeClass}>
                        <span
                          class="rf:inline-block rf:h-3.5 rf:w-3.5 rf:rounded-full rf:border"
                          style={{ "background-color": shown(opt.k) }}
                        />
                      </span>
                      <span>{opt.label}</span>
                    </span>
                  </PopoverRow>
                )}
              </For>
            </div>
          </Show>
          <GroundPanel
            scopeClass={p.scopeClass}
            tone={toneOf(slot())}
            literal={literalOf(slot())}
            onTone={(tone) =>
              setColor(slot(), tone === "default" ? undefined : tone)}
            onLiteral={(c) => setColor(slot(), c)}
          />
        </div>
      </Show>
    </div>
  );
}

// The literal half of both panels. The caption says outright that these
// stop re-theming. With `theme`, the grid's first swatch is "the theme's
// colour" (painted with the scoped theme variable, so it shows the colour
// the part gets): the neutrals move up into its row, one light grey steps
// out, and the hue rows stay rows (THEMED_FIXED_COLORS).
function LiteralColours(p: {
  literal: string | undefined;
  onLiteral: (color: string) => void;
  onPick?: () => void;
  theme?: {
    scopeClass: string;
    paint: string;
    active: boolean;
    onPick: () => void;
  };
}) {
  const colors = () =>
    p.theme === undefined ? FIXED_COLORS : THEMED_FIXED_COLORS;
  const [hexInput, setHexInput] = createSignal<string | null>(null);
  const displayHex = () => hexInput() ?? p.literal ?? "";
  const hexIsValid = () => {
    const h = hexInput();
    return h === null || h === "" || isValidHex(h);
  };
  return (
    <>
      <Show when={p.theme === undefined}>
        <div class="rf:text-base-content-muted rf:pt-2 rf:pb-1 rf:text-xs">
          {t3({
            en: "Fixed colours",
            fr: "Couleurs fixes",
            pt: "Cores fixas",
          })}
        </div>
      </Show>
      <div
        class="rf:grid rf:grid-cols-6 rf:gap-1"
        classList={{ "rf:pt-2": p.theme !== undefined }}
      >
        <Show when={p.theme}>
          {(th) => (
            <button
              type="button"
              class={`${th().scopeClass} rf:ui-focusable rf:relative rf:h-6 rf:cursor-pointer rf:rounded rf:border`}
              classList={{ "rf:ring-2 rf:ring-primary": th().active }}
              style={{ background: th().paint }}
              title={t3({
                en: "The theme's colour",
                fr: "La couleur du thème",
                pt: "A cor do tema",
              })}
              onClick={() => {
                th().onPick();
                p.onPick?.();
              }}
            >
              <span class="rf:absolute rf:right-0.5 rf:bottom-0.5 rf:h-1.5 rf:w-1.5 rf:rounded-full rf:border rf:border-white rf:bg-white/60" />
            </button>
          )}
        </Show>
        <For each={colors()}>
          {(color) => (
            <button
              type="button"
              class="rf:ui-focusable rf:h-6 rf:cursor-pointer rf:rounded rf:border"
              classList={{
                "rf:ring-2 rf:ring-primary": p.literal !== undefined &&
                  p.literal.toLowerCase() === color.toLowerCase(),
              }}
              style={{ "background-color": color }}
              title={color}
              onClick={() => {
                p.onLiteral(color);
                p.onPick?.();
              }}
            />
          )}
        </For>
      </div>
      <input
        type="text"
        class="rf:mt-2 rf:w-full rf:rounded rf:border rf:px-2 rf:py-1 rf:font-mono rf:text-xs"
        classList={{ "rf:border-danger": !hexIsValid() }}
        placeholder="#hex"
        value={displayHex()}
        // Applied on Enter or on leaving the box, never per keystroke: "#123"
        // is already a colour, and applying it moves focus to the document,
        // so the rest of "#123456" would be typed over the selected text.
        onInput={(e) => setHexInput(e.currentTarget.value)}
        onKeyDown={(e) => {
          if (e.key !== "Enter") return;
          e.preventDefault();
          const v = hexInput();
          if (v !== null && isValidHex(v)) {
            setHexInput(null);
            p.onLiteral(normalizeHex(v));
            p.onPick?.();
          }
        }}
        onFocus={() => setHexInput(p.literal ?? "")}
        onBlur={() => {
          const v = hexInput();
          setHexInput(null);
          if (
            v !== null && isValidHex(v) &&
            normalizeHex(v).toLowerCase() !== (p.literal ?? "").toLowerCase()
          ) {
            p.onLiteral(normalizeHex(v));
          }
        }}
      />
    </>
  );
}

function isValidHex(hex: string): boolean {
  return /^#?([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/.test(hex);
}

function normalizeHex(hex: string): string {
  let h = hex.trim();
  if (!h.startsWith("#")) h = "#" + h;
  if (h.length === 4) h = "#" + h[1] + h[1] + h[2] + h[2] + h[3] + h[3];
  return h.toLowerCase();
}
