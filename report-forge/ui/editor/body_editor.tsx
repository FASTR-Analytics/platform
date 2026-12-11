// ⚠️  SYNCED FROM report-forge (github.com/NicholasWillmott/report-forge)
// ⚠️  DO NOT EDIT HERE - changes are overwritten on the next sync.
//     Edit the report-forge repo, then run its ./sync.

import { createEffect, on, onCleanup, onMount } from "solid-js";
import { EditorView, keymap } from "@codemirror/view";
import {
  Annotation,
  Compartment,
  EditorState,
  Transaction,
} from "@codemirror/state";
import { basicSetup } from "codemirror";
import { markdown } from "@codemirror/lang-markdown";
import { redo as cmRedo, undo as cmUndo } from "@codemirror/commands";
import { openSearchPanel, search, searchKeymap } from "@codemirror/search";
import { yCollab, yUndoManagerKeymap } from "y-codemirror.next";
import { attachSelectionNameHover, yCaretHygiene } from "../collab.ts";
import type { Awareness } from "y-protocols/awareness";
import * as Y from "yjs";
import {
  addPageSlotEdit,
  addPageSlotItemEdit,
  applyTableCellAction,
  type EditResult,
  FASTR_TABLE_CAPTION_RE,
  type FastrAlign,
  type FastrChartPalette,
  type FastrContainerAttrs,
  fastrContainerStackUpTo,
  type FastrCoverLogoPosition,
  fastrCoverLogosEdit,
  fastrCoverLogosOf,
  type FastrFencePatch,
  type FastrFigureWidth,
  type FastrInkRole,
  type FastrLayoutHint,
  type FastrLinesEdit,
  fastrMissingSlots,
  type FastrOpenFence,
  fastrOpenFenceOnLine,
  fastrPageAtLine,
  fastrPageOfLine,
  fastrPageStartLines,
  fastrParagraphSplits,
  fastrSlotAtLine,
  type FastrSlotItemKind,
  fastrSlotItemKind,
  fastrSlotTakesItem,
  fillPageSlotEdit,
  findReportEmbeds,
  type InlineMarkState,
  inlineMarkStateAt,
  insertBlockEdit,
  insertLinkEdit,
  insertPageTemplateEdit,
  isFastrEmbedLine,
  paragraphAlignAtLine,
  parseContainerFence,
  type ReportEmbedRef,
  rewriteReportEmbedToken,
  setHeadingLevelEdit,
  setInlineColorEdit,
  setInlineHighlightEdit,
  setInlineRoleEdit,
  setInlineSizeEdit,
  setInlineUnderlineEdit,
  setParagraphAlignEdit,
  switchPageLayoutEdit,
  type TableCellAction,
  tableSnippet,
  toggleInlineDelimiters,
  toggleLinePrefixEdit,
  updateContainerFenceLine,
  updateEmbedLineAttrs,
} from "../../engine/mod.ts";
import { t3 } from "../../engine/i18n.ts";
import type { Component } from "solid-js";
import type {
  EmbedResolver,
  FigureViewProps,
  ReportImage,
} from "./embed_resolver.ts";
import type { FigureInkTheme } from "../figure_ink.ts";
import {
  blocksIdleField,
  type EditorPagination,
  FM_LIVE_SCOPE_CLASS,
  livePreviewExtensions,
  paginationField,
  redrawImages as redrawImagesEffect,
  refreshEmbedSizes as refreshEmbedSizesEffect,
  setBlocksIdle,
  setLayoutHints as setLayoutHintsEffect,
  setPagination as setPaginationEffect,
  stretchField,
} from "./live_preview_extension.tsx";
import { fastrContainerFences } from "./fastr_fence_extension.ts";
import { showMenu } from "../kit/menu.tsx";
import {
  FASTR_TEMPLATE_STATUS_EVENT,
  openNewParagraph,
  slotItemText,
  templateProblemsOf,
} from "./template_chrome.ts";
import type { SkippedRange } from "../../engine/line_ranges.ts";
import { rebaseProposedEdits } from "./rebase_edits.ts";
import {
  isTableRowText,
  tableCellIndexAt,
} from "../../engine/fastr_table_rows.ts";

// The text selection (or the caret, when nothing is selected), for a host
// that acts on what the user has highlighted: an assistant, a comment tool.
export type ReportEditorSelection = {
  // True when it is just a caret (no text selected).
  empty: boolean;
  // 1-based.
  fromLine: number;
  toLine: number;
  // The selected text ("" when empty).
  text: string;
};

const clamp = (n: number, lo: number, hi: number) =>
  Math.max(lo, Math.min(hi, n));

// Single source of truth for the editor's readable writing column and the pane
// width it needs to show that column at full size. Shared by the CM theme
// (.cm-content max-width) and the centering threshold, so they can't drift
// apart.
export const EDITOR_COLUMN_MAX_REM = 56;
// The line-number gutter adds ~4rem; the pane must be this wide for the column
// to reach EDITOR_COLUMN_MAX_REM.
export const EDITOR_PANE_MAX_REM = EDITOR_COLUMN_MAX_REM + 4; // 60

// The writing column is width-capped in every mode; this toggles whether the
// leftover space is split (centered) or kept on the right (left-aligned). When
// centered, padRight reserves space on the right *inside* the scroller (the
// scrollbar stays at the element edge), shifting the centered column left so it
// lines up with content centered in a wider container (e.g. past a sidebar).
function centerTheme(centered: boolean, padRight: number) {
  return EditorView.theme({
    ".cm-scroller": centered
      ? { justifyContent: "center", paddingRight: `${padRight}px` }
      : {},
  });
}

// The editor's page layout for print (export_report_as_paged_pdf.ts).
export type ReportPageLayoutOut = {
  body: string;
  pageStarts: number[];
  paraSplits: { line: number; rows: number[] }[];
  figureFits: { line: number; height: number }[];
  gapStretches: { line: number; marginTop: number }[];
  tocParts: { line: number; parts: number[] }[];
};

export type ReportEditorApi = {
  // Insert text as its own block at the current cursor — an embed token, or
  // a FASTR Markdown block snippet from the format guide.
  insertBlockOnNewLine: (token: string) => void;
  // The page the caret is on, 1-based; undefined without page boxes.
  caretPage: () => number | undefined;
  // A page template as its own page above or below the caret's page
  // (insertPageTemplateEdit).
  insertPageTemplate: (token: string, side: "above" | "below") => void;
  // The page template whose fence is on `line` (1-based) rewritten in
  // `layout`, its content carried over (switchPageLayoutEdit).
  switchPageLayout: (line: number, layout: string) => void;
  // An empty `name` area added to that page (addPageSlotEdit).
  addPageSlot: (line: number, name: string) => void;
  // One more item (a stat, a card, a paragraph) in the area whose fence is
  // on `line`, up to its layout's max (addPageSlotItemEdit). A paragraph
  // opens to type over.
  addPageSlotItem: (line: number) => void;
  // Apply an accepted AI proposal by REBASING it over whatever changed while
  // it was under review: the proposal's hunks (baseBody -> newBody) are mapped
  // onto the live doc; hunks whose text a collaborator concurrently edited are
  // skipped (returned with their current-doc line ranges) so nobody's typing
  // is overwritten. With no concurrent edits this degenerates to a plain
  // minimal replace.
  applyRebasedBody: (
    baseBody: string,
    newBody: string,
  ) => {
    applied: number;
    skipped: SkippedRange[];
    // 0-based line of the first applied change (current-doc coordinates,
    // pre-transaction): the caller scrolls there; undefined if nothing
    // applied.
    firstAppliedLine: number | undefined;
  };
  // Remove an embed's token line (used when deleting a figure/image).
  removeEmbedToken: (kind: "figure" | "image", id: string) => void;
  // Change an embed's caption (the token's caption/alt; the token's other
  // attributes survive).
  setEmbedCaption: (
    kind: "figure" | "image",
    id: string,
    caption: string,
  ) => void;
  // FASTR Markdown: the figure's `{width=…}` ("normal" clears it).
  setEmbedWidth: (
    kind: "figure" | "image",
    id: string,
    width: FastrFigureWidth,
  ) => void;
  // FASTR Markdown: any of the figure's own `{…}` attributes (`source`,
  // `as`); undefined or "" deletes a key.
  setEmbedAttrs: (
    kind: "figure" | "image",
    id: string,
    patch: FastrFencePatch,
  ) => void;
  // Current text selection / cursor (surfaced to the AI).
  getSelection: () => ReportEditorSelection;
  // ── FASTR Markdown toolbar ────────────────────────────────────────────────
  // Rewrite the open fence at `line` (1-based); undefined or "" deletes a key.
  // The line is explicit rather than "wherever the cursor is" so the toolbar
  // can tone an OUTER block while the caret sits inside one of its cards.
  setBlockAttrs: (line: number, patch: FastrFencePatch) => void;
  // An official cover's logos row, from the cover's toolbar: the cover whose
  // fence is on `coverLine` (1-based) takes this row (a `:::logos{…}` line;
  // undefined removes it).
  setCoverLogos: (
    coverLine: number,
    position: FastrCoverLogoPosition,
    fence: string | undefined,
  ) => void;
  // That cover's row at `from` moved to the other position, when free.
  moveCoverLogos: (coverLine: number, from: FastrCoverLogoPosition) => void;
  // Create the `:::report` page-setup header (first line) when the document
  // lacks one — the toolbar's Page setup control targets it from anywhere.
  insertPageSetup: (patch: FastrFencePatch) => void;
  // Wrap/unwrap the selection: ("**","**"), ("*","*"), ("`","`").
  toggleInlineMark: (before: string, after: string) => void;
  // `[phrase]{.danger}`; undefined clears the mark around the selection.
  setInlineRole: (role: FastrInkRole | undefined) => void;
  // `[phrase]{color=#c62828}` — a literal that does not re-theme; replaces
  // any role. undefined clears role and colour alike.
  setInlineColor: (color: string | undefined) => void;
  // `[phrase]{size=12}` (points); undefined clears the size. Role and size
  // share the wrapper, so setting one preserves the other.
  setInlineSize: (size: number | undefined) => void;
  // `[phrase]{underline}` on/off — markdown has no underline of its own.
  setInlineUnderline: (on: boolean) => void;
  // `[phrase]{highlight=#ffe08a}`; undefined clears the stripe.
  setInlineHighlight: (color: string | undefined) => void;
  // 0 = paragraph, 1..6 = heading, across every line the selection touches.
  setHeadingLevel: (level: number) => void;
  // Every paragraph the selection touches takes `align` (left = the default).
  setParagraphAlign: (align: FastrAlign) => void;
  toggleLinePrefix: (kind: "bullet" | "ordered" | "quote") => void;
  // The caret's table's caption ("" removes it).
  setTableCaption: (caption: string) => void;
  // Rows and columns around the caret's table cell.
  applyTableAction: (action: TableCellAction) => void;
  // CodeMirror's own find/replace panel, over the SOURCE — so it reaches
  // text inside collapsed blocks, which the browser's Ctrl+F cannot see.
  openFind: () => void;
  insertLink: () => void;
  insertTable: (cols: number, rows: number) => void;
  // Undo/redo the body — the toolbar's counterpart to the editor's own
  // Ctrl+Z/Ctrl+Shift+Z (per-user under collab, local history otherwise).
  undo: () => void;
  redo: () => void;
  // Re-measure (e.g. after the editor was hidden during a diff review).
  refresh: () => void;
  // Resolves once CodeMirror is neither updating nor measuring: await before
  // a dispatch that must be synchronous (applyRebasedBody).
  whenIdle: () => Promise<void>;
  // Switch the page boxes on (a pagination with no pages: the editor lays
  // the document out itself, live_preview_extension's pageBoxPlugin) or
  // off (undefined). Live preview only; a no-op in the raw-source view.
  setPagination: (pagination: EditorPagination | undefined) => void;
  // Print's height for every block, by source text (the host's background
  // layout): the estimates for blocks the editor has not rendered.
  setLayoutHints: (hints: Map<string, FastrLayoutHint>) => void;
  // An embed's size landed in the host's caches (see EmbedResolver): the
  // rendered embeds still waiting for one take their box now.
  refreshEmbedSizes: () => void;
  // The file behind these image ids changed in the host's records: the
  // blocks showing them draw again.
  redrawImages: (ids: string[]) => void;
  // The page starts the editor laid out, with the body they belong to, for
  // the PDF export to force; undefined without page boxes.
  getPageLayout: () => ReportPageLayoutOut | undefined;
  // Fractional 0-based source line at the viewport top (for scroll sync), or
  // undefined if it can't be read (no view / zero height / off-screen).
  getTopLine: () => number | undefined;
  // Scroll so a fractional 0-based source line sits at the viewport top.
  scrollToLine: (line: number) => void;
  // The 1-based source line `offsetPx` below the viewport top, or undefined
  // if it can't be read (the outline's "where am I").
  getLineAt: (offsetPx: number) => number | undefined;
  // Jump to a 1-based line: caret at its start, the line scrolled to the
  // viewport top (not merely into view), editor focused.
  goToLine: (line: number) => void;
  // True only when the editor is scrollable AND scrolled to its end (for
  // bottom-edge sync; a non-scrollable editor returns false).
  isAtBottom: () => boolean;
  // Scroll to the very bottom.
  scrollToBottom: () => void;
};

type Props = {
  body: string;
  // Figures are the host's: whether an id exists, and the component that
  // draws one (absent in a host with no figures). See EmbedResolver.
  hasFigure: (id: string) => boolean;
  FigureView?: Component<FigureViewProps>;
  images: Record<string, ReportImage>;
  assetUrl: (imgFile: string) => string;
  // Ink for a figure on the ground behind an element (see EmbedResolver).
  figureInkFor: (el: Element) => FigureInkTheme | undefined;
  // The report theme's series palette for its figures (undefined = default).
  figureChartPalette: () => FastrChartPalette | undefined;
  // Embed boxes known ahead of drawing (see EmbedResolver).
  figureSize?: (id: string) => { width: number; height: number } | undefined;
  imageSize?: (id: string) => { width: number; height: number } | undefined;
  onBodyChange: (body: string) => void;
  onSelectEmbed: (kind: "figure" | "image", id: string) => void;
  // A `:::logos` row asked for its picker.
  onEditLogos?: (fence: FastrOpenFence) => void;
  // A cover's logos were pressed (EmbedResolver.onCoverLogosPress).
  onCoverLogosPress?: () => void;
  // A cover's empty logo position asked for logos (EmbedResolver).
  onAddCoverLogos?: (
    coverLine: number,
    position: FastrCoverLogoPosition,
  ) => void;
  // A page template's empty photo slot asked for a photo: the host picks
  // one and hands back its embed token (undefined when the user cancels).
  pickPhoto?: () => Promise<string | undefined>;
  // An empty map or chart slot of a page template: a new visualization, or
  // one the report already has, as its embed token. Absent in a host with
  // no figures; "existing" only where canPickExistingFigure says so.
  pickFigure?: (source: "new" | "existing") => Promise<string | undefined>;
  canPickExistingFigure?: () => boolean;
  selectedId: () => string | undefined;
  // rAF-throttled notification that the editor's scroll position changed.
  onScroll?: () => void;
  // Center the writing column (live preview); left-align it otherwise (the
  // raw-source view).
  centered: () => boolean;
  // When centered, px reserved on the right so the column lines up with content
  // centered past the left sidebar (matches the View preview placement).
  centerPadRight?: () => number;
  // Live-collab binding: when present, the editor binds CodeMirror to the
  // shared Y.Text via yCollab (remote carets/selections, character merging,
  // per-user undo). The view is rebuilt once when this appears.
  collab?: () => { yText: Y.Text; awareness: Awareness } | undefined;
  // Edit permission: false renders the editor read-only (in BOTH modes). Under
  // collab this is required: a view-only user's keystrokes would otherwise
  // enter the shared doc, be rejected server-side, and silently diverge them.
  canEdit: () => boolean;
  // FASTR Markdown only: where the caret is, structurally, so the toolbar can
  // show the block it is inside and that block's own controls. Fires on cursor
  // moves as well as edits, but only when something the toolbar renders has
  // actually changed.
  onContextChange?: (ctx: ReportBlockContext) => void;
  // The Obsidian-style surface: regions render as their true themed HTML,
  // inline syntax conceals, the editor paints the document page. On unless
  // this reads false, which leaves the raw source. Toggled at runtime via a
  // compartment, so flipping it preserves undo, scroll, selection and the
  // collab binding.
  livePreview?: () => boolean;
  ref?: (api: ReportEditorApi) => void;
};

// How far down from a cover's fence its rows are looked for: a cover is a
// title page, a few lines long.
const COVER_SCAN_LINES = 400;

export type ReportBlockContext = {
  // Blocks ENCLOSING the caret line, innermost last.
  stack: FastrOpenFence[];
  // The open fence ON the caret line itself. Leaf blocks (`stat`, `report`)
  // carry no closing fence and so never appear on the stack — this is the only
  // way the toolbar can reach them.
  fenceHere: FastrOpenFence | undefined;
  // 1-based.
  line: number;
  hasSelection: boolean;
  marks: InlineMarkState;
  // The RENDERED font size at the caret, in points, measured from the DOM —
  // the theme's own rule for that line or island, whatever it is (an h1 is
  // ~26pt in the default theme, 2.8em in Swiss) — so the toolbar's size box
  // always shows a number and its stepper steps from the real size, never
  // from an assumed body size. Undefined only when nothing is measurable.
  fontSizePt: number | undefined;
  // Where the caret sits in a TABLE, so the toolbar can offer rows and
  // columns without the reader having to find the right-click menu. Undefined
  // when the caret is not in one.
  // `caption` is the table's `Table:` caption (fastr_figure_captions.ts),
  // when it has one.
  table:
    | { rowLine: number; cellIndex: number; caption: string | undefined }
    | undefined;
  // The caret line is a figure or image embed line.
  embed: boolean;
  // The alignment of the paragraph the caret is in; undefined when the caret
  // is not in one (a heading, a list, a fence, an embed line).
  align: FastrAlign | undefined;
  // The cover the caret is in (on its fence, or anywhere in it): its fence
  // line and layout, and its logos rows by position (fastrCoverLogosOf),
  // lines 1-based, which the cover's toolbar sets.
  coverLogos:
    | {
      coverLine: number;
      layout: string | undefined;
      top: { line: number; attrs: FastrContainerAttrs } | undefined;
      bottom: { line: number; attrs: FastrContainerAttrs } | undefined;
    }
    | undefined;
  // The page template the caret is in: its fence line (1-based), what it
  // gets wrong in the user's words (the template chrome's list, validator
  // and measured), the areas of its layout it does not have, and the area
  // the caret is in (its fence line, how many items it holds and takes).
  template:
    | {
      line: number;
      problems: string[];
      missing: string[];
      area:
        | {
          name: string;
          line: number;
          kind: FastrSlotItemKind | undefined;
          items: number;
          min: number | undefined;
          max: number | undefined;
          full: boolean;
        }
        | undefined;
    }
    | undefined;
};

// Marks the transaction that brings the host's own body in (see
// followHostBody).
const fromHost = Annotation.define<boolean>();

// The edit that turns `from` into `to`, as one trimmed replace on the shared
// text: the common prefix and suffix stay put, so a peer's concurrent edits
// outside it merge.
function pushDiffIntoYText(yText: Y.Text, from: string, to: string): void {
  let start = 0;
  const max = Math.min(from.length, to.length);
  while (start < max && from[start] === to[start]) start++;
  let end = 0;
  while (
    end < max - start &&
    from[from.length - 1 - end] === to[to.length - 1 - end]
  ) end++;
  const run = () => {
    const del = from.length - start - end;
    if (del > 0) yText.delete(start, del);
    const ins = to.slice(start, to.length - end);
    if (ins.length > 0) yText.insert(start, ins);
  };
  if (yText.doc) yText.doc.transact(run);
  else run();
}

export function ReportBodyEditor(p: Props) {
  let parent!: HTMLDivElement;
  let view: EditorView | undefined;
  let detachSelectionHover: (() => void) | undefined;
  let scrollRAF = 0;
  let lastCenterKey = "";
  let ro: ResizeObserver | undefined;
  let bindKey = "";
  // The per-user undo manager driving the collab view (set only while bound).
  // yCollab would create this itself; we pass our own so the toolbar buttons
  // can pop the SAME stack the Ctrl+Z keymap does. The yUndoManager plugin
  // registers the sync origin on it, so it tracks this user's typing only.
  // Without collab the view falls back to basicSetup's local history.
  let yUndoMgr: Y.UndoManager | undefined;
  // Whether the current view is bound to a Y.Text, and the body a plain view
  // was loaded with (or last handed by the host): the base the plain-to-collab
  // upgrade compares against (buildView).
  let boundToCollab = false;
  let plainBase = "";
  // The embed token last clicked, by position (mapped through every change):
  // a document may show one figure twice, and the toolbar's caption, width
  // and delete act on the copy that was clicked (findToken).
  let selectedToken:
    | { kind: "figure" | "image"; id: string; pos: number }
    | undefined;
  const centerCompartment = new Compartment();
  const livePreviewCompartment = new Compartment();
  let lastLiveKey = "";

  // Pad the centered column to the right by the sidebar width so it lines up with
  // the View preview, but only when the pane is wide enough to fit the column
  // plus that pad; below that threshold drop the pad to 0 so a tight pane uses
  // its full width. Reconfigures the compartment only when the value changes.
  function applyCenterTheme() {
    if (!view) return;
    const centered = p.centered();
    const padMax = p.centerPadRight?.() ?? 0;
    let pad = 0;
    if (centered && padMax > 0) {
      const remPx =
        parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
      const columnMax = EDITOR_COLUMN_MAX_REM * remPx;
      pad = view.scrollDOM.clientWidth >= columnMax + padMax ? padMax : 0;
    }
    const key = `${centered}:${pad}`;
    if (key === lastCenterKey) return;
    lastCenterKey = key;
    view.dispatch({
      effects: centerCompartment.reconfigure(centerTheme(centered, pad)),
    });
    // The live-preview sheet ignores the scroller padding (it would shrink the
    // sheet's content area and paint the ground asymmetrically) and instead
    // re-centres itself shifted left by half the pad — same final position.
    view.scrollDOM.style.setProperty("--fm-center-pad", `${pad}px`);
  }

  // Read the registries/selection live (Solid props are reactive getters) so a
  // newly inserted figure resolves immediately and the selected ring stays live.
  const resolver: EmbedResolver = {
    hasFigure: (id) => p.hasFigure(id),
    get FigureView() {
      return p.FigureView;
    },
    getImage: (id) => p.images[id],
    assetUrl: (imgFile) => p.assetUrl(imgFile),
    onSelectEmbed: (kind, id, at) => {
      selectedToken = at === undefined ? undefined : { kind, id, pos: at };
      p.onSelectEmbed(kind, id);
    },
    onEditLogos: (fence) => p.onEditLogos?.(fence),
    onCoverLogosPress: () => p.onCoverLogosPress?.(),
    onAddCoverLogos: (line, position) => p.onAddCoverLogos?.(line, position),
    onAddPhoto: (line) => void addPhoto(line),
    onAddFigure: p.pickFigure === undefined
      ? undefined
      : (line, anchor) => addFigure(line, anchor),
    getSelectedId: () => p.selectedId(),
    inkFor: (el) => p.figureInkFor(el),
    chartPalette: () => p.figureChartPalette(),
    figureSize: (id) => p.figureSize?.(id),
    imageSize: (id) => p.imageSize?.(id),
  };

  // The pane's scrollbar (live preview). The sheet's own scroller is only as
  // wide as the sheet and draws no bar (livePreviewTheme), so a bar at the
  // pane's edge stands in for it: a thin native scroller whose spacer is the
  // sheet's scroll height, its scrollTop mirrored both ways. The wheel is
  // forwarded from anywhere in the pane (paneWheel), so the ground beside the
  // sheet scrolls it too.
  let paneBar!: HTMLDivElement;
  let paneBarSpacer!: HTMLDivElement;
  const barShown = () => p.livePreview?.() ?? true;
  const syncPaneBar = () => {
    if (!view || !paneBar) return;
    const s = view.scrollDOM;
    paneBarSpacer.style.height = `${s.scrollHeight}px`;
    if (Math.abs(paneBar.scrollTop - s.scrollTop) >= 1) {
      paneBar.scrollTop = s.scrollTop;
    }
  };
  // The bar and the sheet are both the pane's height, so the same scrollTop
  // is the same place; a write that already matches is not echoed back.
  const onPaneBarScroll = () => {
    if (!view) return;
    const s = view.scrollDOM;
    if (Math.abs(paneBar.scrollTop - s.scrollTop) >= 1) {
      s.scrollTop = paneBar.scrollTop;
    }
  };
  const paneWheel = (e: WheelEvent) => {
    if (!view || !barShown() || e.ctrlKey || e.defaultPrevented) return;
    const target = e.target as Node | null;
    // Over the sheet the scroller scrolls itself; over the bar, the bar.
    if (
      target && (view.scrollDOM.contains(target) || paneBar.contains(target))
    ) return;
    const unit = e.deltaMode === 1
      ? 16
      : e.deltaMode === 2
      ? view.scrollDOM.clientHeight
      : 1;
    view.scrollDOM.scrollBy({ top: e.deltaY * unit });
  };
  // Shown again after the raw-source view: its spacer and position were not
  // tracked while hidden.
  createEffect(() => {
    if (barShown()) requestAnimationFrame(syncPaneBar);
  });

  // rAF-throttle scroll events so getTopLine reads at most once per frame.
  const onScroll = () => {
    syncPaneBar();
    if (scrollRAF) return;
    scrollRAF = requestAnimationFrame(() => {
      scrollRAF = 0;
      p.onScroll?.();
    });
  };

  // (Re)build the EditorView. Called on mount (plain or collab, whichever the
  // props say) and again when the collab binding appears or the edit permission
  // flips: preserving scroll position and (clamped) selection across the swap.
  // Known cost: the local undo history resets on a rebuild.
  function liveExtensions(
    on: boolean,
    collab: { yText: Y.Text; awareness: Awareness } | undefined,
  ) {
    return on ? livePreviewExtensions(resolver, collab) : [];
  }

  // Runtime live-preview flip, mirroring applyCenterTheme: reconfigure the
  // compartment and toggle the document-surface scope class, never rebuild.
  function applyLivePreview(on: boolean) {
    const key = String(on);
    if (!view || key === lastLiveKey) return;
    lastLiveKey = key;
    parent.classList.toggle(FM_LIVE_SCOPE_CLASS, on);
    const collab = p.collab?.();
    view.dispatch({
      effects: livePreviewCompartment.reconfigure(liveExtensions(on, collab)),
    });
    if (on) reapplyPagination();
  }

  function buildView(
    collab: { yText: Y.Text; awareness: Awareness } | undefined,
  ) {
    const prevScroll = view?.scrollDOM.scrollTop;
    const prevSel = view?.state.selection.main;
    // Typing in the plain editor before the collab binding arrived: the
    // shared text takes it when nobody else has changed it since this editor
    // was loaded (the host's first-sync rule); otherwise the shared text wins.
    if (view && collab && !boundToCollab) {
      const typed = view.state.doc.toString();
      const shared = collab.yText.toString();
      if (typed !== plainBase && shared === plainBase) {
        pushDiffIntoYText(collab.yText, shared, typed);
      }
    }
    detachSelectionHover?.();
    detachSelectionHover = undefined;
    // The observer holds the old view's elements until told otherwise.
    if (view) {
      ro?.unobserve(view.scrollDOM);
      ro?.unobserve(view.contentDOM);
    }
    // Destroy the view BEFORE its undo manager: the plugin's destroy hook
    // deregisters itself from the manager it was built with.
    view?.destroy();
    yUndoMgr?.destroy();
    const undoMgr = collab ? new Y.UndoManager(collab.yText) : undefined;
    yUndoMgr = undoMgr;
    // What a plain editor was loaded with; a plain-to-plain rebuild (the
    // permission flipped) keeps the load it already had.
    if (!collab && (view === undefined || boundToCollab)) plainBase = p.body;
    boundToCollab = collab !== undefined;
    view = new EditorView({
      doc: collab ? collab.yText.toString() : p.body,
      parent,
      extensions: [
        // yCollab's per-user undo takes precedence over basicSetup's keymap.
        ...(collab ? [keymap.of([...yUndoManagerKeymap])] : []),
        // Find/replace over the SOURCE, so a phrase inside a collapsed block
        // is reachable — the browser's own Ctrl+F sees only rendered text.
        // The panel sits at the TOP, where a document editor's does.
        search({ top: true }),
        keymap.of([
          ...searchKeymap,
          // Google Docs' link shortcut, the one key binding the pill's link
          // button doubles.
          {
            key: "Mod-k",
            preventDefault: true,
            run: () => {
              insertLink();
              return true;
            },
          },
        ]),
        basicSetup,
        // FASTR Markdown is markdown to CodeMirror; the `:::` fences get
        // their own line decoration on top.
        markdown(),
        ...fastrContainerFences(),
        ...(p.canEdit()
          ? []
          : [EditorState.readOnly.of(true), EditorView.editable.of(false)]),
        EditorView.lineWrapping,
        // Fill the container so the editor (and its line-number gutter) extends
        // the full height even when the document is short.
        EditorView.theme({
          "&.cm-editor": { height: "100%" },
          // Fixed editor text size, independent of page size.
          "&": { fontSize: "1rem" },
          // Code-editor idiom: gutter on the left, text left-aligned full-width,
          // scrollbar at the pane edge. The gutter anchors the column so it
          // doesn't float.
          ".cm-scroller": { overflow: "auto" },
          ".cm-content, .cm-gutter": { minHeight: "100%" },
          // Cap the writing column (text + figure widgets, which render inside
          // .cm-content) at a readable max width, left-aligned after the gutter:
          // leftover space falls on the right; the scrollbar stays at the pane
          // edge. flexGrow:0 stops CM stretching it; flexShrink:1 lets it narrow
          // in a tight split pane.
          ".cm-content": {
            paddingTop: "1rem",
            paddingBottom: "1rem",
            flexGrow: 0,
            flexShrink: 1,
            width: "100%",
            maxWidth: `${EDITOR_COLUMN_MAX_REM}rem`,
          },
        }),
        centerCompartment.of(centerTheme(p.centered(), 0)),
        // This slot toggles between the live-preview surface and the classic
        // source view via a compartment, so a flip preserves undo, scroll,
        // selection and the collab binding.
        livePreviewCompartment.of(
          liveExtensions(p.livePreview?.() ?? true, collab),
        ),
        EditorView.updateListener.of((u) => {
          // A body the host handed in is not reported back to it.
          if (u.docChanged) {
            if (selectedToken) {
              selectedToken.pos = u.changes.mapPos(selectedToken.pos, 1);
            }
            if (u.transactions.some((tr) => tr.annotation(fromHost) === true)) {
              plainBase = u.state.doc.toString();
            } else {
              p.onBodyChange(u.state.doc.toString());
            }
          }
          // Push, not poll: a timer would still be wrong between ticks, and
          // this is exact and free. Guarded inside emitContext.
          if (u.docChanged || u.selectionSet) {
            emitContext(u.state, u.docChanged);
          }
        }),
        ...(collab && undoMgr
          ? [
            yCollab(collab.yText, collab.awareness, { undoManager: undoMgr }),
            // Clears the caret on blur/teardown — yCollab alone never does
            // (see yCaretHygiene).
            yCaretHygiene(collab.yText, collab.awareness),
          ]
          : []),
      ],
    });
    lastCenterKey = "";
    applyCenterTheme();
    // Hovering a peer's selection highlight names them (caret-flag style).
    if (collab) {
      detachSelectionHover = attachSelectionNameHover(
        view.dom,
        collab.awareness,
      );
    }
    // Select all inside an in-place editor (a title, a label, a stat, a
    // paragraph, a cell) selects that editor's text. CodeMirror's own
    // select-all would take the whole document, and the typing that
    // follows replaced it. Heard in the capture phase, before CodeMirror.
    view.contentDOM.addEventListener(
      "keydown",
      (e) => {
        if (
          !(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey ||
          e.key.toLowerCase() !== "a"
        ) return;
        const island = e.target as HTMLElement | null;
        if (
          island === null || island === view?.contentDOM ||
          !island.isContentEditable
        ) return;
        e.preventDefault();
        e.stopPropagation();
        const sel = island.ownerDocument.getSelection();
        const range = island.ownerDocument.createRange();
        range.selectNodeContents(island);
        sel?.removeAllRanges();
        sel?.addRange(range);
      },
      true,
    );
    // A template's measured problems change after the edit that caused
    // them (its boxes settle later): the toolbar hears it then.
    view.contentDOM.addEventListener(FASTR_TEMPLATE_STATUS_EVENT, () => {
      if (!view) return;
      ctxKey = "";
      emitContext(view.state, false);
    });
    view.scrollDOM.addEventListener("scroll", onScroll, { passive: true });
    ro?.observe(view.scrollDOM);
    // The sheet's height changes with every edit and layout pass: the bar's
    // spacer follows the content box.
    ro?.observe(view.contentDOM);
    if (prevScroll !== undefined) view.scrollDOM.scrollTop = prevScroll;
    if (prevSel) {
      const len = view.state.doc.length;
      view.dispatch({
        selection: {
          anchor: Math.min(prevSel.anchor, len),
          head: Math.min(prevSel.head, len),
        },
      });
    }
    // So the toolbar has a context on first paint and after every rebuild —
    // the selection dispatch above does not always produce a selectionSet.
    const liveOn = p.livePreview?.() ?? true;
    lastLiveKey = String(liveOn);
    parent.classList.toggle(FM_LIVE_SCOPE_CLASS, liveOn);
    ctxKey = "";
    emitContext(view.state, true);
    if (liveOn) reapplyPagination();
  }

  // A read-only editor (a viewer, a dead room) is not edited through its
  // handle either: CodeMirror's readOnly stops typing, not a dispatch, and a
  // host's collaboration room may refuse a viewer's update.
  function editableView(): EditorView | undefined {
    return view && !view.state.readOnly ? view : undefined;
  }

  // The photo goes on the line under the slot's fence, if the slot is still
  // there and still empty once the user has picked one.
  async function addPhoto(lineNumber: number) {
    fillSlot(lineNumber, await p.pickPhoto?.());
  }

  // New or existing, where the host has both: a menu under the slot.
  function addFigure(lineNumber: number, anchor: DOMRect) {
    const pick = async (source: "new" | "existing") =>
      fillSlot(lineNumber, await p.pickFigure?.(source));
    if (!(p.canPickExistingFigure?.() ?? false)) {
      void pick("new");
      return;
    }
    showMenu({
      anchor: {
        x: anchor.left,
        y: anchor.top,
        width: anchor.width,
        height: anchor.height,
      },
      items: [
        {
          label: t3({
            en: "New visualization…",
            fr: "Nouvelle visualisation…",
            pt: "Nova visualização…",
          }),
          onClick: () => void pick("new"),
        },
        {
          label: t3({
            en: "Existing visualization…",
            fr: "Visualisation existante…",
            pt: "Visualização existente…",
          }),
          onClick: () => void pick("existing"),
        },
      ],
    });
  }

  // An embed token into the empty slot whose fence is on `lineNumber`, as
  // the document stands once the picker closes (nothing when a collaborator
  // filled or moved it meanwhile).
  function fillSlot(lineNumber: number, token: string | undefined) {
    const view = editableView();
    if (token === undefined || !view) return;
    const r = fillPageSlotEdit(view.state.doc.toString(), lineNumber, token);
    if (r.changes.length > 0) view.dispatch({ changes: r.changes });
  }

  function insertBlockOnNewLine(token: string) {
    const view = editableView();
    if (!view) return;
    // The token as a block of its own, and never INSIDE another block: a
    // caret parked in a card or a callout puts it after that whole region
    // (insertBlockEdit), then leaves the caret on a blank line to type on.
    const r = insertBlockEdit(
      view.state.doc.toString(),
      view.state.selection.main.from,
      token,
    );
    view.dispatch({
      changes: r.changes,
      selection: r.selection,
      scrollIntoView: true,
    });
    view.focus();
  }

  // Each page's first source line, as the editor laid the pages out.
  function pageFirstLines(): (number | undefined)[] | undefined {
    const pag = view?.state.field(paginationField, false)?.pagination;
    if (pag === undefined || pag.result.total === 0) return undefined;
    return pag.result.pages.map((pg) => pg.firstLine);
  }

  function caretPage(): number | undefined {
    const firsts = pageFirstLines();
    if (view === undefined || firsts === undefined) return undefined;
    const pos = view.state.selection.main.from;
    return fastrPageOfLine(firsts, view.state.doc.lineAt(pos).number - 1);
  }

  function insertPageTemplate(token: string, side: "above" | "below") {
    const view = editableView();
    const firsts = pageFirstLines();
    if (!view) return;
    if (firsts === undefined) {
      insertBlockOnNewLine(token);
      return;
    }
    applyEdit(
      insertPageTemplateEdit(
        view.state.doc.toString(),
        view.state.selection.main.from,
        token,
        firsts,
        side,
      ),
    );
  }

  function switchPageLayout(lineNumber: number, layout: string) {
    const view = editableView();
    if (!view) return;
    const r = switchPageLayoutEdit(
      view.state.doc.toString(),
      lineNumber,
      layout,
    );
    if (r.changes.length === 0) return;
    view.dispatch({ changes: r.changes, selection: r.selection });
  }

  function addPageSlot(lineNumber: number, name: string) {
    const view = editableView();
    if (!view) return;
    applyEdit(addPageSlotEdit(view.state.doc.toString(), lineNumber, name));
  }

  function addPageSlotItem(lineNumber: number) {
    const view = editableView();
    if (!view) return;
    const doc = view.state.doc.toString();
    const r = addPageSlotItemEdit(doc, lineNumber, slotItemText());
    if (r.changes.length === 0) return;
    const page = fastrPageAtLine(doc, lineNumber);
    view.dispatch({ changes: r.changes });
    const at = r.selection?.anchor;
    const kind = fastrSlotAtLine(doc, lineNumber)?.slot.spec?.accepts;
    if (page !== undefined && at !== undefined && kind === "paragraphs") {
      openNewParagraph(view, page.line - 1, at);
    }
  }

  // ── FASTR Markdown toolbar ─────────────────────────────────────────────────

  function setBlockAttrs(lineNumber: number, patch: FastrFencePatch) {
    const view = editableView();
    if (!view || lineNumber < 1 || lineNumber > view.state.doc.lines) return;
    const line = view.state.doc.line(lineNumber);
    const next = updateContainerFenceLine(line.text, patch);
    if (next === undefined || next === line.text) return;
    // One line, one transaction — under yCollab this becomes a delete+insert
    // confined to that line, so it merges with a peer typing anywhere else.
    // Deliberately no view.focus(): the user is still inside a popover picking
    // a second option, and pulling focus back mid-interaction closes it.
    view.dispatch({ changes: { from: line.from, to: line.to, insert: next } });
  }

  // A head edit (0-based [from, to) replaced by whole lines) as one
  // transaction on the live doc.
  function applyLinesEdit(coverLine: number, e: FastrLinesEdit) {
    const view = editableView();
    if (!view) return;
    const doc = view.state.doc;
    // In the document's lines, the cover's fence at `coverLine`.
    const from0 = coverLine - 1 + e.from;
    const to0 = coverLine - 1 + e.to;
    if (from0 < 0 || to0 > doc.lines) return;
    let change: { from: number; to: number; insert: string };
    if (from0 === to0) {
      if (e.insert.length === 0) return;
      change = from0 < doc.lines
        ? {
          from: doc.line(from0 + 1).from,
          to: doc.line(from0 + 1).from,
          insert: e.insert.map((l) => `${l}\n`).join(""),
        }
        : {
          from: doc.length,
          to: doc.length,
          insert: e.insert.map((l) => `\n${l}`).join(""),
        };
    } else if (e.insert.length === 0) {
      // The lines go with their line breaks.
      const end = doc.line(to0);
      change = end.number < doc.lines
        ? { from: doc.line(from0 + 1).from, to: end.to + 1, insert: "" }
        : {
          from: Math.max(0, doc.line(from0 + 1).from - 1),
          to: end.to,
          insert: "",
        };
    } else {
      change = {
        from: doc.line(from0 + 1).from,
        to: doc.line(to0).to,
        insert: e.insert.join("\n"),
      };
      if (doc.sliceString(change.from, change.to) === change.insert) return;
    }
    view.dispatch({ changes: change });
  }

  function coverLinesFrom(coverLine: number): string[] | undefined {
    const view = editableView();
    if (!view || coverLine < 1 || coverLine > view.state.doc.lines) {
      return undefined;
    }
    const lines: string[] = [];
    for (const text of view.state.doc.iterLines(coverLine)) {
      lines.push(text);
      if (lines.length > COVER_SCAN_LINES) break;
    }
    // Still a cover there (a collaborator may have moved it meanwhile).
    const fence = parseContainerFence(lines[0]);
    return fence?.kind === "open" && fence.name === "cover" ? lines : undefined;
  }

  function setCoverLogos(
    coverLine: number,
    position: FastrCoverLogoPosition,
    fence: string | undefined,
  ) {
    const doc = coverLinesFrom(coverLine);
    if (doc === undefined) return;
    applyLinesEdit(coverLine, fastrCoverLogosEdit(doc, 0, position, fence));
  }

  function moveCoverLogos(coverLine: number, from: FastrCoverLogoPosition) {
    const doc = coverLinesFrom(coverLine);
    if (doc === undefined) return;
    const logos = fastrCoverLogosOf(doc, 0);
    const to = from === "top" ? "bottom" : "top";
    const row = logos[from];
    if (row === undefined || logos[to] !== undefined) return;
    const moved = updateContainerFenceLine(doc[row.line], {
      at: to === "bottom" ? "bottom" : undefined,
    });
    if (moved === undefined) return;
    setCoverLogos(coverLine, from, undefined);
    setCoverLogos(coverLine, to, moved.trim());
  }

  function insertPageSetup(patch: FastrFencePatch) {
    const view = editableView();
    if (!view) return;
    const line = updateContainerFenceLine(":::report", patch) ?? ":::report";
    view.dispatch({ changes: { from: 0, to: 0, insert: `${line}\n` } });
  }

  // Every text action lands as ONE transaction, which is what makes the
  // offsets (all measured pre-transaction) valid and the collab ops minimal.
  function applyEdit(r: EditResult) {
    const view = editableView();
    if (!view || r.changes.length === 0) return;
    view.dispatch({
      changes: r.changes,
      selection: r.selection,
      scrollIntoView: true,
    });
    view.focus();
  }

  function selectionRange():
    | { doc: string; from: number; to: number }
    | undefined {
    if (!view) return undefined;
    const sel = view.state.selection.main;
    return { doc: view.state.doc.toString(), from: sel.from, to: sel.to };
  }

  function toggleInlineMark(before: string, after: string) {
    const s = selectionRange();
    if (s) {
      applyEdit(toggleInlineDelimiters(s.doc, s.from, s.to, before, after));
    }
  }

  function setInlineRole(role: FastrInkRole | undefined) {
    const s = selectionRange();
    if (s) applyEdit(setInlineRoleEdit(s.doc, s.from, s.to, role));
  }

  function setInlineColor(color: string | undefined) {
    const s = selectionRange();
    if (s) applyEdit(setInlineColorEdit(s.doc, s.from, s.to, color));
  }

  function setInlineSize(size: number | undefined) {
    const s = selectionRange();
    if (s) applyEdit(setInlineSizeEdit(s.doc, s.from, s.to, size));
  }

  function setInlineUnderline(on: boolean) {
    const s = selectionRange();
    if (s) applyEdit(setInlineUnderlineEdit(s.doc, s.from, s.to, on));
  }

  function setInlineHighlight(color: string | undefined) {
    const s = selectionRange();
    if (s) applyEdit(setInlineHighlightEdit(s.doc, s.from, s.to, color));
  }

  // The table around the caret, rebuilt by the same pure function the cell
  // context menu uses — one dispatch over the table's own lines.
  function applyTableAction(action: TableCellAction) {
    const view = editableView();
    if (!view) return;
    const state = view.state;
    const sel = state.selection.main;
    const line = state.doc.lineAt(sel.from);
    const here = tableAt(state, line.number, sel.from - line.from);
    if (!here) return;
    let start = here.rowLine;
    while (start > 1 && isTableRowText(state.doc.line(start - 1).text)) {
      start--;
    }
    let end = here.rowLine;
    while (
      end < state.doc.lines && isTableRowText(state.doc.line(end + 1).text)
    ) {
      end++;
    }
    const lines: string[] = [];
    for (let l = start; l <= end; l++) lines.push(state.doc.line(l).text);
    const next = applyTableCellAction(
      lines,
      here.rowLine - start,
      here.cellIndex,
      action,
      t3({ en: "New column", fr: "Nouvelle colonne", pt: "Nova coluna" }),
    );
    if (next === undefined) return;
    view.dispatch({
      changes: {
        from: state.doc.line(start).from,
        to: state.doc.line(end).to,
        insert: next.join("\n"),
      },
    });
    view.focus();
  }

  function openFind() {
    if (!view) return;
    view.focus();
    openSearchPanel(view);
  }

  function setParagraphAlign(align: FastrAlign) {
    const s = selectionRange();
    if (s) applyEdit(setParagraphAlignEdit(s.doc, s.from, s.to, align));
  }

  function setHeadingLevel(level: number) {
    const s = selectionRange();
    if (s) applyEdit(setHeadingLevelEdit(s.doc, s.from, s.to, level));
  }

  function toggleLinePrefix(kind: "bullet" | "ordered" | "quote") {
    const s = selectionRange();
    if (s) applyEdit(toggleLinePrefixEdit(s.doc, s.from, s.to, kind));
  }

  function insertLink() {
    const s = selectionRange();
    if (s) applyEdit(insertLinkEdit(s.doc, s.from, s.to));
  }

  function insertTable(cols: number, rows: number) {
    insertBlockOnNewLine(tableSnippet(cols, rows));
  }

  // The stack walk is cheap (a regex per line, and iterLines never
  // materialises the document) but the SIGNAL write downstream is not: a fresh
  // context object per arrow key re-renders the toolbar continuously while
  // typing and can close an open popover. So cache the walk by line, and emit
  // only when something the toolbar actually renders has changed.
  let ctxStackLine = -1;
  let ctxStack: FastrOpenFence[] = [];
  let ctxKey = "";

  // The element whose computed font-size IS the caret's rendered size: the
  // focused text island when one is active (its DOM selection node, so a
  // styled span inside it counts), else CodeMirror's own node at the
  // position — a mark span, or the line with its theme class. 1pt = 4/3 px.
  function measureFontSizePt(pos: number): number | undefined {
    const v = view;
    if (!v) return undefined;
    let el: Element | null = null;
    const active = document.activeElement;
    if (
      active instanceof HTMLElement && active.isContentEditable &&
      active.classList.contains("cm-fm-text-edit") && v.dom.contains(active)
    ) {
      const sel = window.getSelection();
      const node = sel && sel.rangeCount > 0 && active.contains(sel.anchorNode)
        ? sel.anchorNode
        : active;
      el = node instanceof Element ? node : node?.parentElement ?? active;
    } else {
      try {
        const { node } = v.domAtPos(pos);
        el = node instanceof Element ? node : node.parentElement;
      } catch {
        return undefined;
      }
    }
    if (!el) return undefined;
    const px = parseFloat(getComputedStyle(el).fontSize);
    return Number.isFinite(px) && px > 0 ? px * 0.75 : undefined;
  }

  // Which cell the caret is in, counting the separator pipes before it (the
  // live preview's cell menus use the same row heuristic, fastr_table_rows.ts).
  function tableAt(
    state: EditorState,
    line1: number,
    col: number,
  ):
    | { rowLine: number; cellIndex: number; caption: string | undefined }
    | undefined {
    const text = state.doc.line(line1).text;
    if (!isTableRowText(text)) return undefined;
    // A one-line pipe paragraph is not a table: a delimiter row must sit
    // directly above or below the run.
    const isDelimiter = (t: string) =>
      /^\|?[ \t]*:?-+:?[ \t]*(\|[ \t]*:?-+:?[ \t]*)*\|?$/.test(t.trim()) &&
      t.includes("|");
    let start = line1;
    while (start > 1 && isTableRowText(state.doc.line(start - 1).text)) {
      start--;
    }
    let end = line1;
    while (
      end < state.doc.lines && isTableRowText(state.doc.line(end + 1).text)
    ) {
      end++;
    }
    let hasRule = false;
    for (let l = start; l <= end; l++) {
      if (isDelimiter(state.doc.line(l).text)) hasRule = true;
    }
    if (!hasRule || isDelimiter(text)) return undefined;
    const above = start > 1 ? state.doc.line(start - 1).text : "";
    return {
      rowLine: line1,
      cellIndex: tableCellIndexAt(text, col),
      caption: FASTR_TABLE_CAPTION_RE.exec(above)?.[1],
    };
  }

  // The caret's table's `Table:` caption line: rewritten, written over the
  // table (a blank line first when prose stands directly above it, or the
  // caption would join that paragraph), or removed when emptied.
  function setTableCaption(caption: string) {
    const view = editableView();
    if (!view) return;
    const state = view.state;
    const sel = state.selection.main;
    const line = state.doc.lineAt(sel.from);
    if (!tableAt(state, line.number, sel.from - line.from)) return;
    let start = line.number;
    while (start > 1 && isTableRowText(state.doc.line(start - 1).text)) {
      start--;
    }
    const text = caption.replace(/\s+/g, " ").trim();
    const head = state.doc.line(start);
    const above = start > 1 ? state.doc.line(start - 1) : undefined;
    if (above !== undefined && FASTR_TABLE_CAPTION_RE.test(above.text)) {
      view.dispatch({
        changes: text.length > 0
          ? { from: above.from, to: above.to, insert: `Table: ${text}` }
          : { from: above.from, to: head.from },
      });
      return;
    }
    if (text.length === 0) return;
    const gap = above !== undefined && above.text.trim().length > 0 ? "\n" : "";
    view.dispatch({
      changes: { from: head.from, insert: `${gap}Table: ${text}\n` },
    });
  }

  function emitContext(state: EditorState, docChanged: boolean) {
    if (!p.onContextChange) return;
    const sel = state.selection.main;
    // A selection is described by where it STARTS: a triple-clicked heading
    // runs to the start of the next line, and describing that head would
    // report the blank line below — "Normal text", body size — for a heading.
    const pos = sel.empty ? sel.head : sel.from;
    const line = state.doc.lineAt(pos);
    if (docChanged || line.number !== ctxStackLine) {
      ctxStackLine = line.number;
      ctxStack = fastrContainerStackUpTo(state.doc.iterLines(1, line.number));
    }
    const fenceHere = fastrOpenFenceOnLine(line.text, line.number);
    const table = tableAt(state, line.number, pos - line.from);
    const marks = inlineMarkStateAt(
      line.text,
      sel.from - line.from,
      // Clamped to this line: the selection may run on past its end.
      Math.min(sel.to, line.to) - line.from,
    );
    // The stack's ATTRS are part of the key, not just its shape: re-toning an
    // enclosing block while the caret sits in one of its children changes only
    // that outer fence, so a name+line key would suppress the update and leave
    // the toolbar showing the tone you just replaced.
    // The paragraph's alignment lives on its LAST line, which the caret's
    // line need not be, so it is part of the key in its own right.
    const align = paragraphAlignAtLine(
      (i) => i < state.doc.lines ? state.doc.line(i + 1).text : undefined,
      line.number - 1,
    );
    const template = templateContext(state, fenceHere, line.number);
    const coverLogos = coverLogosContext(state, fenceHere);
    const key = `${line.number}|${align ?? "-"}|${!sel.empty}|${line.text}|${
      JSON.stringify(template)
    }|${JSON.stringify(coverLogos)}|${JSON.stringify(marks)}|${
      JSON.stringify(table)
    }|${measureFontSizePt(pos) ?? "?"}|${
      ctxStack
        .map((f) => `${f.name}${f.line}${JSON.stringify(f.attrs)}`)
        .join(">")
    }`;
    // Every block left (a press beside the page): the toolbar shows none.
    const idle = state.field(blocksIdleField, false);
    if (`${idle}|${key}` === ctxKey) return;
    ctxKey = `${idle}|${key}`;
    const ctx: ReportBlockContext = idle
      ? {
        stack: [],
        fenceHere: undefined,
        line: line.number,
        hasSelection: false,
        marks,
        fontSizePt: undefined,
        table: undefined,
        embed: false,
        align: undefined,
        template: undefined,
        coverLogos: undefined,
      }
      : {
        stack: ctxStack,
        fenceHere,
        line: line.number,
        hasSelection: !sel.empty,
        marks,
        fontSizePt: measureFontSizePt(pos),
        table,
        embed: isFastrEmbedLine(line.text),
        align,
        template,
        coverLogos,
      };
    // Out of the CodeMirror update. A synchronous signal write here re-renders
    // the toolbar mid-update, and anything in that render that touches the
    // view throws "Calls to EditorView.update are not allowed while an update
    // is in progress".
    queueMicrotask(() => p.onContextChange?.(ctx));
  }

  // The cover around the caret (on its fence, or anywhere in it).
  function coverLogosContext(
    state: EditorState,
    fenceHere: FastrOpenFence | undefined,
  ): ReportBlockContext["coverLogos"] {
    const fence = fenceHere?.name === "cover"
      ? fenceHere
      : ctxStack.findLast((f) => f.name === "cover");
    if (fence === undefined) return undefined;
    const lines: string[] = [];
    for (const text of state.doc.iterLines(fence.line)) {
      lines.push(text);
      if (lines.length > COVER_SCAN_LINES) break;
    }
    // Read from the cover's own line: shifted to the document's 1-based lines.
    const logos = fastrCoverLogosOf(lines, 0);
    const row = (r: typeof logos.top) =>
      r === undefined
        ? undefined
        : { line: r.line + fence.line, attrs: r.attrs };
    const layout = fence.attrs["layout"];
    return {
      coverLine: fence.line,
      layout: typeof layout === "string" ? layout : undefined,
      top: row(logos.top),
      bottom: row(logos.bottom),
    };
  }

  // The template around the caret (on its fence, or anywhere in it).
  function templateContext(
    state: EditorState,
    fenceHere: FastrOpenFence | undefined,
    caretLine: number,
  ): ReportBlockContext["template"] {
    const fence = fenceHere?.name === "page"
      ? fenceHere
      : ctxStack.find((f) => f.name === "page");
    if (fence === undefined) return undefined;
    const page = fastrPageAtLine(state.doc.toString(), fence.line);
    if (page === undefined) return undefined;
    const widget = view?.contentDOM.querySelector(
      `[data-region-line="${fence.line - 1}"]`,
    );
    const slot = page.slots.find((s) =>
      s.name !== undefined && s.endLine !== undefined && s.line <= caretLine &&
      caretLine <= s.endLine
    );
    return {
      line: fence.line,
      problems: widget ? templateProblemsOf(widget) : [],
      missing: fastrMissingSlots(page).map((s) => s.name),
      area: slot?.name === undefined ? undefined : {
        name: slot.name,
        line: slot.line,
        kind: fastrSlotItemKind(slot.spec?.accepts),
        items: slot.items,
        min: slot.spec?.min,
        max: slot.spec?.max,
        full: !fastrSlotTakesItem(slot),
      },
    };
  }

  // See the ReportEditorApi doc comment. Reads the LIVE doc (not the body
  // signal) so the rebase is correct even if the mirror momentarily lags; all
  // surviving hunks land in one atomic transaction (positions pre-transaction),
  // which under yCollab becomes small mergeable Y.Text ops.
  function applyRebasedBody(baseBody: string, newBody: string) {
    const view = editableView();
    if (!view) {
      return {
        applied: 0,
        skipped: [] as SkippedRange[],
        firstAppliedLine: undefined,
      };
    }
    const currentBody = view.state.doc.toString();
    const { changes, skipped } = rebaseProposedEdits(
      baseBody,
      newBody,
      currentBody,
    );
    // Changes are disjoint + ascending, so [0] is the topmost applied hunk.
    // Read the line BEFORE dispatching: coordinates are pre-transaction.
    const firstAppliedLine = changes.length > 0
      ? view.state.doc.lineAt(changes[0].from).number - 1
      : undefined;
    if (changes.length > 0) view.dispatch({ changes });
    return { applied: changes.length, skipped, firstAppliedLine };
  }

  // The token of (kind, id) in the live doc, with its line: the copy that was
  // clicked when one was (selectedToken), else the first. A clicked copy that
  // has since gone is not swapped for another.
  function findToken(
    kind: "figure" | "image",
    id: string,
  ): { ref: ReportEmbedRef; ownsLine: boolean } | undefined {
    if (!view) return undefined;
    const doc = view.state.doc;
    const refs = findReportEmbeds(doc.toString()).filter(
      (r) => r.kind === kind && r.id === id,
    );
    const clicked = selectedToken?.kind === kind && selectedToken.id === id
      ? selectedToken.pos
      : undefined;
    const ref = clicked === undefined
      ? refs[0]
      : refs.find((r) => r.start === clicked);
    if (!ref) return undefined;
    const line = doc.lineAt(ref.start);
    // The token alone, or the token and its `{…}` block: a sized figure's
    // line is still the figure's, so it goes whole.
    const ownsLine = (line.text.trim() === ref.raw.trim() ||
      isFastrEmbedLine(line.text)) &&
      doc.lineAt(ref.end).number === line.number;
    return { ref, ownsLine };
  }

  // A token that owns its line goes with the line; an inline token goes alone.
  function removeEmbedToken(kind: "figure" | "image", id: string) {
    const view = editableView();
    if (!view) return;
    const found = findToken(kind, id);
    if (!found) return;
    if (found.ownsLine) {
      const line = view.state.doc.lineAt(found.ref.start);
      const to = Math.min(view.state.doc.length, line.to + 1);
      view.dispatch({ changes: { from: line.from, to } });
      return;
    }
    view.dispatch({ changes: { from: found.ref.start, to: found.ref.end } });
  }

  function setEmbedCaption(
    kind: "figure" | "image",
    id: string,
    caption: string,
  ) {
    const view = editableView();
    if (!view) return;
    const found = findToken(kind, id);
    if (!found) return;
    view.dispatch({
      changes: {
        from: found.ref.start,
        to: found.ref.end,
        insert: rewriteReportEmbedToken(found.ref, { caption }),
      },
    });
  }

  // Only a lone embed line is a figure, so only it takes a width. The column
  // is the default and is never written: choosing it deletes the key, and an
  // emptied `{…}` block goes with it (updateEmbedLineAttrs).
  function setEmbedWidth(
    kind: "figure" | "image",
    id: string,
    width: FastrFigureWidth,
  ) {
    const view = editableView();
    if (!view) return;
    const found = findToken(kind, id);
    if (!found?.ownsLine) return;
    const line = view.state.doc.lineAt(found.ref.start);
    const next = updateEmbedLineAttrs(line.text, {
      width: width === "normal" ? undefined : width,
    });
    if (next === undefined || next === line.text) return;
    view.dispatch({ changes: { from: line.from, to: line.to, insert: next } });
  }

  // Only a lone embed line is a figure, so only it takes attributes.
  function setEmbedAttrs(
    kind: "figure" | "image",
    id: string,
    patch: FastrFencePatch,
  ) {
    const view = editableView();
    if (!view) return;
    const found = findToken(kind, id);
    if (!found?.ownsLine) return;
    const line = view.state.doc.lineAt(found.ref.start);
    const next = updateEmbedLineAttrs(line.text, patch);
    if (next === undefined || next === line.text) return;
    view.dispatch({ changes: { from: line.from, to: line.to, insert: next } });
  }

  function getSelection() {
    if (!view) return { empty: true, fromLine: 1, toLine: 1, text: "" };
    const sel = view.state.selection.main;
    const doc = view.state.doc;
    return {
      empty: sel.empty,
      fromLine: doc.lineAt(sel.from).number,
      toLine: doc.lineAt(sel.to).number,
      text: view.state.sliceDoc(sel.from, sel.to),
    };
  }

  // Pops the same stack as Ctrl+Z: the collab manager when bound (this user's
  // ops only), basicSetup's local history otherwise. Focus follows so the next
  // keystroke continues in the editor (the click moved focus to the button).
  // Covers the body text only: figure/image registry changes aren't in either
  // history: same as the keyboard.
  function undo() {
    const view = editableView();
    if (!view) return;
    if (yUndoMgr) yUndoMgr.undo();
    else cmUndo(view);
    view.focus();
  }

  function redo() {
    const view = editableView();
    if (!view) return;
    if (yUndoMgr) yUndoMgr.redo();
    else cmRedo(view);
    view.focus();
  }

  function refresh() {
    view?.requestMeasure();
  }

  // The page boxes and the layout hints the host last asked for. The host
  // asks once, when it decides page boxes are wanted, which can be before
  // the view exists (first open) and is not repeated when the view is
  // rebuilt (a collab or permission change) or the live preview is
  // reconfigured, both of which start the pagination field empty. So the
  // wish is kept and re-applied at each of those points; on first open the
  // page boxes were missing until a mode switch asked again (Nick,
  // 2026-09-10).
  let wantedPagination: EditorPagination | undefined;
  let wantedHints: Map<string, FastrLayoutHint> | undefined;

  function setPagination(pagination: EditorPagination | undefined) {
    wantedPagination = pagination;
    dispatchWhenIdle({ effects: setPaginationEffect.of(pagination) });
  }

  function setLayoutHints(hints: Map<string, FastrLayoutHint>) {
    wantedHints = hints;
    dispatchWhenIdle({ effects: setLayoutHintsEffect.of(hints) });
  }

  // CodeMirror refuses a dispatch while it is updating or measuring ("Calls
  // to EditorView.update are not allowed while an update is in progress").
  // The host-driven dispatches below have "eventually" semantics (page boxes,
  // layout hints, embed sizes), so one that lands re-entrantly waits for the
  // next tick instead of throwing. updateState is CodeMirror's own flag,
  // 0 = idle.
  function viewBusy(): boolean {
    return view !== undefined &&
      (view as unknown as { updateState: number }).updateState !== 0;
  }
  function dispatchWhenIdle(
    spec: Parameters<EditorView["dispatch"]>[0],
    attempt = 0,
  ) {
    if (!view) return;
    if (viewBusy() && attempt < 50) {
      setTimeout(() => dispatchWhenIdle(spec, attempt + 1), 0);
      return;
    }
    view.dispatch(spec);
  }
  function whenIdle(): Promise<void> {
    return new Promise((resolve) => {
      const tick = (attempt: number) => {
        if (!viewBusy() || attempt >= 50) resolve();
        else setTimeout(() => tick(attempt + 1), 0);
      };
      tick(0);
    });
  }

  function refreshEmbedSizes() {
    dispatchWhenIdle({ effects: refreshEmbedSizesEffect.of(null) });
  }

  function redrawImages(ids: string[]) {
    if (ids.length === 0) return;
    dispatchWhenIdle({ effects: redrawImagesEffect.of(ids) });
  }

  function reapplyPagination() {
    if (!view) return;
    const effects = [];
    if (wantedPagination !== undefined) {
      effects.push(setPaginationEffect.of(wantedPagination));
    }
    if (wantedHints !== undefined) {
      effects.push(setLayoutHintsEffect.of(wantedHints));
    }
    if (effects.length > 0) dispatchWhenIdle({ effects });
  }

  function getPageLayout(): ReportPageLayoutOut | undefined {
    const pag = view?.state.field(paginationField, false)?.pagination;
    if (view === undefined || pag === undefined) return undefined;
    const figureFits: { line: number; height: number }[] = [];
    for (const [line, height] of pag.figureFits ?? []) {
      figureFits.push({ line, height });
    }
    const gapStretches: { line: number; marginTop: number }[] = [];
    for (
      const [line, marginTop] of view.state.field(stretchField, false)?.print ??
        []
    ) {
      gapStretches.push({ line, marginTop });
    }
    const tocParts: { line: number; parts: number[] }[] = [];
    for (const [line, parts] of pag.tocParts ?? []) {
      if (parts.length > 0) tocParts.push({ line, parts: [...parts] });
    }
    return {
      body: view.state.doc.toString(),
      pageStarts: fastrPageStartLines(pag.result),
      paraSplits: fastrParagraphSplits(pag.result),
      figureFits,
      gapStretches,
      tocParts,
    };
  }

  // Fractional 0-based source line at the viewport top. Coordinate spaces must
  // not be mixed: BlockInfo.top is in *document* space, while getBoundingClientRect
  // and posAtCoords are *screen* space. view.documentTop bridges them
  // (screen Y of document top), so block screen-top = documentTop + block.top.
  function getTopLine(): number | undefined {
    if (!view) return undefined;
    const scroller = view.scrollDOM;
    const rect = scroller.getBoundingClientRect();
    if (rect.height === 0) return undefined;
    const topY = rect.top;
    // x at the content's horizontal centre avoids the line-number gutter (where
    // posAtCoords can return null). `false` => estimated, never-null position.
    const x = rect.left + scroller.clientWidth / 2;
    const pos = view.posAtCoords({ x, y: topY + 1 }, false);
    const block = view.lineBlockAt(pos);
    const blockTopClient = view.documentTop + block.top;
    const frac = block.height > 0
      ? clamp((topY - blockTopClient) / block.height, 0, 1)
      : 0;
    // Line from the block (not raw pos): robust when a tall figure widget makes
    // posAtCoords snap to a neighbouring line.
    const line0 = view.state.doc.lineAt(block.from).number - 1;
    return line0 + frac;
  }

  // Inverse of getTopLine: scroll so the fractional 0-based line sits at the
  // viewport top. documentPadding.top is added so this round-trips with
  // getTopLine (scrollTop 0 shows the content padding, not the first line).
  function scrollToLine(line: number) {
    if (!view) return;
    // Line 0 → the editor's very top (scrollTop 0), past its own top padding,
    // so it sits at the top together with the preview (not paddingTop down).
    if (line <= 0) {
      view.scrollDOM.scrollTop = 0;
      return;
    }
    const doc = view.state.doc;
    const floor = Math.floor(line);
    const lineNum = clamp(floor + 1, 1, doc.lines);
    const block = view.lineBlockAt(doc.line(lineNum).from);
    const frac = line - floor;
    view.scrollDOM.scrollTop = view.documentPadding.top + block.top +
      frac * block.height;
  }

  function getLineAt(offsetPx: number): number | undefined {
    if (!view) return undefined;
    const rect = view.scrollDOM.getBoundingClientRect();
    if (rect.height === 0) return undefined;
    const x = rect.left + view.scrollDOM.clientWidth / 2;
    const y = rect.top + Math.min(offsetPx, rect.height - 1);
    const pos = view.posAtCoords({ x, y }, false);
    return view.state.doc.lineAt(view.lineBlockAt(pos).from).number;
  }

  function goToLine(line: number) {
    if (!view) return;
    const doc = view.state.doc;
    const from = doc.line(clamp(Math.round(line), 1, doc.lines)).from;
    view.dispatch({
      selection: { anchor: from },
      effects: EditorView.scrollIntoView(from, { y: "start", yMargin: 32 }),
    });
    view.focus();
  }

  function isAtBottom(): boolean {
    if (!view) return false;
    const s = view.scrollDOM;
    // Scrollable AND at the end (a non-scrollable editor isn't "at bottom").
    return s.scrollHeight > s.clientHeight + 1 &&
      s.scrollTop + s.clientHeight >= s.scrollHeight - 2;
  }

  function scrollToBottom() {
    if (view) view.scrollDOM.scrollTop = view.scrollDOM.scrollHeight;
  }

  onMount(() => {
    // Re-evaluate the centering pad threshold whenever the scroller resizes.
    ro = new ResizeObserver(() => {
      applyCenterTheme();
      syncPaneBar();
    });
    const collab = p.collab?.();
    bindKey = bindKeyOf(collab);
    buildView(collab);

    p.ref?.({
      insertBlockOnNewLine,
      caretPage,
      insertPageTemplate,
      switchPageLayout,
      addPageSlot,
      addPageSlotItem,
      applyRebasedBody,
      removeEmbedToken,
      setEmbedCaption,
      setEmbedWidth,
      setEmbedAttrs,
      getSelection,
      setBlockAttrs,
      setCoverLogos,
      moveCoverLogos,
      insertPageSetup,
      toggleInlineMark,
      setInlineRole,
      setInlineColor,
      setInlineSize,
      setInlineUnderline,
      setInlineHighlight,
      applyTableAction,
      openFind,
      setHeadingLevel,
      setParagraphAlign,
      toggleLinePrefix,
      insertLink,
      insertTable,
      setTableCaption,
      undo,
      redo,
      refresh,
      whenIdle,
      setPagination,
      setLayoutHints,
      refreshEmbedSizes,
      redrawImages,
      getPageLayout,
      getTopLine,
      scrollToLine,
      getLineAt,
      goToLine,
      isAtBottom,
      scrollToBottom,
    });
  });

  // Flipping live preview swaps the surface without a rebuild.
  createEffect(() => {
    const on = p.livePreview?.() ?? true;
    applyLivePreview(on);
  });

  // Rebuild when the collab binding appears (plain -> live upgrade shortly
  // after open) or the edit permission flips (permissions can arrive late).
  // The key names the DOC the view is bound to (its Y.Doc guid), not just
  // "collab": a lineage reset (collab.ts) swaps the session's doc for a
  // fresh one of the server's lineage, and the view must rebind to it.
  function bindKeyOf(collab: { yText: Y.Text } | undefined): string {
    return `${
      collab ? `collab:${collab.yText.doc?.guid ?? ""}` : "plain"
    }:${p.canEdit()}`;
  }
  createEffect(() => {
    const collab = p.collab?.();
    const key = bindKeyOf(collab);
    if (!view) return; // pre-mount; onMount builds with current values
    if (key === bindKey) return;
    bindKey = key;
    buildView(collab);
  });

  // Controlled: a body the host hands in that is not what the editor holds
  // (it switched documents, or reverted one) replaces the editor's text. The
  // editor's own changes come back equal and do nothing here. Under collab
  // the shared text is the document and the host's body only follows it, so
  // it is left alone. Not undoable: undo must not walk back into the other
  // document.
  function followHostBody() {
    if (!view || p.collab?.()) return;
    if (viewBusy()) {
      // The host answered from inside the editor's own update.
      setTimeout(followHostBody, 0);
      return;
    }
    const current = view.state.doc.toString();
    if (p.body === current) return;
    view.dispatch({
      changes: { from: 0, to: current.length, insert: p.body },
      annotations: [Transaction.addToHistory.of(false), fromHost.of(true)],
    });
  }
  createEffect(on(() => p.body, followHostBody, { defer: true }));

  // A press beside the page (left or right of the sheet, in the pane) leaves
  // whatever block the caret was in: its ring and editing slots go, the
  // toolbar shows no block, until the next press in the document. Heard in
  // the capture phase, before CodeMirror would put the caret back in the
  // block nearest the press. Not on the pane's scrollbar.
  function onPressBeside(e: MouseEvent) {
    if (e.button !== 0 || view === undefined) return;
    if (!(p.livePreview?.() ?? true)) return;
    const scroller = view.scrollDOM.getBoundingClientRect();
    if (
      e.clientX >= scroller.left + view.scrollDOM.clientWidth &&
      e.clientX <= scroller.right
    ) return;
    const content = view.contentDOM.getBoundingClientRect();
    const sheetPx = parseFloat(
      getComputedStyle(view.dom).getPropertyValue("--fm-sheet"),
    );
    const width = Number.isFinite(sheetPx) && sheetPx > 0
      ? sheetPx
      : content.width;
    const left = content.left + (content.width - width) / 2;
    if (e.clientX >= left && e.clientX <= left + width) return;
    e.preventDefault();
    e.stopPropagation();
    if (view.state.field(blocksIdleField, false)) return;
    view.dispatch({ effects: setBlocksIdle.of(true) });
    view.contentDOM.blur();
    emitContext(view.state, false);
  }
  onMount(() => parent.addEventListener("mousedown", onPressBeside, true));
  onCleanup(() => parent.removeEventListener("mousedown", onPressBeside, true));

  // Re-evaluate centering when the mode (centered) or pad prop changes; the
  // ResizeObserver handles width changes.
  createEffect(() => {
    p.centered();
    p.centerPadRight?.();
    applyCenterTheme();
  });

  onCleanup(() => {
    detachSelectionHover?.();
    if (scrollRAF) cancelAnimationFrame(scrollRAF);
    ro?.disconnect();
    view?.destroy(); // removes scrollDOM (and its listener) with it
    yUndoMgr?.destroy(); // after the view: see buildView
    yUndoMgr = undefined;
  });

  return (
    <div class="rf:relative rf:h-full rf:w-full" onWheel={paneWheel}>
      <div
        ref={parent}
        class="rf:h-full rf:w-full"
        classList={{
          // The live-preview sheet's base-200 ground is painted by the live
          // surface CSS (buildFastrEditorSurfaceCss); the plain code editor
          // stays on the editor white.
          "rf:bg-base-100": !(p.livePreview?.() ?? true),
        }}
      />
      <div
        ref={paneBar}
        class="rf:absolute rf:inset-y-0 rf:right-0 rf:w-4 rf:overflow-y-scroll"
        classList={{ "rf:hidden": !barShown() }}
        onScroll={onPaneBarScroll}
      >
        <div ref={paneBarSpacer} class="rf:w-px" />
      </div>
    </div>
  );
}
