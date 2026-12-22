// Typing directly on the slide canvas.
//
// The canvas stays the only thing drawn: a hidden, focused CodeMirror holds the
// text (bound to the block's or title's Y.Text through yCollab, so merge,
// remote carets and the slide's shared undo stack all work unchanged), and this
// component paints the caret, selection and collaborators' carets on top of
// the canvas from text_geometry.ts. Every keystroke is mirrored into the
// editor's working slide (onText), which re-renders the canvas; the caret then
// follows the new geometry.
//
// Markdown body blocks are pure WYSIWYG: syntax is never shown. Every edit of
// one is panther's, of the block's markdown source, so formatting survives it,
// and the caret only ever rests on rendered positions.
// Title fields are plain text, drawn by panther's plain text measurer.

import {
  caretAt,
  type CaretBox,
  type DuRect,
  findNodeMap,
  findRootTextField,
  lineEdgeOffset,
  offsetAt,
  PAGE_WIDTH_DU,
  selectionRects,
  stepOffset,
  t3,
  type TextGeometry,
  verticalOffset,
} from "lib";
import type {
  MarkdownEdit,
  MarkdownLineMarks,
  MarkdownSelection,
  MarkdownSourceMap,
  MarkdownTypingStyle,
  MeasuredPage,
} from "panther";
import {
  deleteMarkdownBackward,
  deleteMarkdownForward,
  deleteMarkdownSelection,
  indentMarkdownList,
  insertMarkdownLineBreak,
  insertMarkdownText,
  mapMarkdownSource,
  markdownLineMarks,
  markdownSelectedText,
  markdownSelectionHasStyle,
  markdownWordAt,
  setMarkdownHeadingLevel,
  toggleMarkdownList,
  toggleMarkdownQuote,
  toggleMarkdownStyle,
} from "panther";
import { defaultKeymap } from "@codemirror/commands";
import { markdown } from "@codemirror/lang-markdown";
import { EditorSelection, EditorState, Prec } from "@codemirror/state";
import { EditorView, keymap } from "@codemirror/view";
import { yCollab, yUndoManagerKeymap } from "y-codemirror.next";
import * as Y from "yjs";
import {
  createEffect,
  createMemo,
  createSignal,
  For,
  onCleanup,
  onMount,
  Show,
  untrack,
} from "solid-js";
import { Portal } from "solid-js/web";
import { yCaretHygiene } from "report-forge";
import type { SlideSession } from "~/state/instance/collab";
import { buildBlockGeometry, buildTitleGeometry } from "./text_geometry";

export type InlineEditTarget =
  | { kind: "block"; id: string }
  | { kind: "title"; field: string; primitiveId: string };

type Props = {
  target: InlineEditTarget;
  measured: MeasuredPage | undefined;
  /** DOM id of the slide canvas (page DU → screen px). */
  canvasId: string;
  session: SlideSession | null;
  collabReady: boolean;
  /** The text as the working slide has it: seeds the editor when collab is
   *  not live (no Y.Text to bind). */
  initialText: string;
  /** Where the double-click landed (page DU): the first caret goes there. */
  initialPoint?: { x: number; y: number };
  /** Mirror the text into the working slide so the canvas re-renders. */
  onText: (text: string) => void;
  onExit: () => void;
  /** A modal covers the canvas: hide everything painted over it. */
  covered: boolean;
  /** Start with the whole text selected (a just-added field's placeholder). */
  selectAll?: boolean;
  /** Receives the formatting commands and state, for the toolbar. */
  onApi?: (api: InlineTextApi | undefined) => void;
};

/** Bold/italic at the caret (or over the whole selection), and the list,
 *  heading level and quote of the caret's line. */
export type InlineTextMarks =
  & { bold: boolean; italic: boolean }
  & MarkdownLineMarks;

/** What the slide toolbar drives while text is being edited on the canvas. */
export type InlineTextApi = {
  isMarkdown: boolean;
  toggleStyle: (style: "bold" | "italic") => void;
  toggleList: (listType: "bullet" | "numbered") => void;
  /** The caret's lines become a heading of this level (0: normal text). */
  setHeadingLevel: (level: MarkdownLineMarks["headingLevel"]) => void;
  toggleQuote: () => void;
  marks: () => InlineTextMarks;
  focus: () => void;
};

/** Elements carrying this attribute (the slide toolbar) do not end editing
 *  when clicked. */
export const INLINE_EDIT_KEEP_ATTR = "data-inline-edit-keep";

type PeerMark = {
  key: string;
  name: string;
  color: string;
  colorLight: string;
  caret: CaretBox;
  rects: DuRect[];
};

const CARET_CSS =
  "@keyframes slide-inline-caret-blink{0%,55%{opacity:1}56%,100%{opacity:0}}" +
  ".slide-inline-caret{animation:slide-inline-caret-blink 1.1s step-end infinite}";

export function InlineTextEditor(p: Props) {
  const isMarkdown = p.target.kind === "block";
  let view: EditorView | undefined;
  let host!: HTMLDivElement;
  let yText: Y.Text | undefined;

  const [docText, setDocText] = createSignal(p.initialText);
  const [sel, setSel] = createSignal({ anchor: 0, head: 0 });
  const [focused, setFocused] = createSignal(false);
  const [blinkKey, setBlinkKey] = createSignal(0);
  const [tick, setTick] = createSignal(0);
  const [peers, setPeers] = createSignal<PeerMark[]>([]);
  // The typing state: what Bold/Italic toggled with nothing selected, which
  // the next typed text takes instead of the style it would inherit (bold
  // off at the end of a bold word). Cleared when the caret moves on its own.
  const [pending, setPending] = createSignal<MarkdownTypingStyle>({});
  // Up/down keep the column they started from.
  let goalX: number | undefined;

  // The newest geometry, and the newest one that matches the doc: while the
  // canvas catches up with a keystroke, the caret stays where it was drawn
  // rather than jumping through a stale layout.
  const geometry = createMemo<TextGeometry | undefined>(() => {
    const m = p.measured;
    if (!m) return undefined;
    const t = p.target;
    return t.kind === "block"
      ? buildBlockGeometry(m, t.id)
      : buildTitleGeometry(m, t.primitiveId, docText());
  });
  const [liveGeom, setLiveGeom] = createSignal<TextGeometry>();
  createEffect(() => {
    const g = geometry();
    const text = docText();
    if (g && g.inSync && (g.kind === "plain" || g.source === text)) {
      setLiveGeom(g);
    } else if (!g && text === "") {
      // An emptied title draws nothing (no primitive): keep a caret where
      // its text began.
      const last = untrack(liveGeom);
      if (last) {
        setLiveGeom({ ...last, source: "", stops: [], boxes: [], lines: [] });
      }
    }
  });

  function sourceMap(): MarkdownSourceMap {
    const g = liveGeom();
    return g?.sourceMap && g.source === docText()
      ? g.sourceMap
      : mapMarkdownSource(docText());
  }

  const marks = createMemo((): InlineTextMarks => {
    if (!isMarkdown) {
      return { bold: false, italic: false, headingLevel: 0, quote: false };
    }
    const s = sel();
    const map = sourceMap();
    const typing = s.anchor === s.head ? pending() : {};
    return {
      bold: typing.bold ?? markdownSelectionHasStyle(map, s, "bold"),
      italic: typing.italic ?? markdownSelectionHasStyle(map, s, "italic"),
      ...markdownLineMarks(map, s.head),
    };
  });

  // ── Screen mapping ─────────────────────────────────────────────────────────

  function canvasRect(): DOMRect | undefined {
    tick();
    const c = document.getElementById(p.canvasId);
    const r = c?.getBoundingClientRect();
    return r && r.width > 0 ? r : undefined;
  }
  function toPx(r: DOMRect, x: number, y: number) {
    const s = r.width / PAGE_WIDTH_DU;
    return { x: r.left + x * s, y: r.top + y * s, s };
  }
  function toDu(clientX: number, clientY: number) {
    const r = canvasRect();
    if (!r) return undefined;
    const s = r.width / PAGE_WIDTH_DU;
    return { x: (clientX - r.left) / s, y: (clientY - r.top) / s };
  }

  // ── Editor ────────────────────────────────────────────────────────────────

  function dispatchEdit(edit: MarkdownEdit | undefined, userEvent = "input") {
    if (!view || !edit) return;
    view.dispatch({
      changes: edit.changes,
      selection: edit.selection,
      userEvent,
      scrollIntoView: false,
    });
    goalX = undefined;
  }

  // False in a title, whose keys CodeMirror handles.
  function editMarkdown(
    edit: (
      map: MarkdownSourceMap,
      selection: MarkdownSelection,
    ) => MarkdownEdit | undefined,
    userEvent?: string,
  ): boolean {
    if (!view || !isMarkdown) return false;
    dispatchEdit(edit(sourceMap(), view.state.selection.main), userEvent);
    return true;
  }

  function setSelection(anchor: number, head: number) {
    if (!view) return;
    const len = view.state.doc.length;
    view.dispatch({
      selection: EditorSelection.single(
        Math.max(0, Math.min(len, anchor)),
        Math.max(0, Math.min(len, head)),
      ),
      userEvent: "select",
      scrollIntoView: false,
    });
  }

  // The drawn chars in source order, for word-wise moves: a text ends in a
  // break.
  function drawnChars(): { char: string; from: number }[] {
    if (isMarkdown) {
      return sourceMap().texts.flatMap(({ chars, to }) => [
        ...chars,
        { char: "\n", from: to },
      ]);
    }
    const text = docText();
    return (liveGeom()?.boxes ?? [])
      .map((b) => ({ char: text[b.from] ?? " ", from: b.from }))
      .sort((a, b) => a.from - b.from);
  }

  function wordStep(head: number, dir: -1 | 1): number {
    const chars = drawnChars();
    const ws = (i: number) => /\s/.test(chars[i].char);
    if (dir < 0) {
      let i = chars.length - 1;
      while (i >= 0 && chars[i].from >= head) i--;
      while (i >= 0 && ws(i)) i--;
      while (i > 0 && !ws(i - 1)) i--;
      return i >= 0 ? chars[i].from : 0;
    }
    let i = 0;
    while (i < chars.length && chars[i].from < head) i++;
    while (i < chars.length && !ws(i)) i++;
    while (i < chars.length && ws(i)) i++;
    return i < chars.length ? chars[i].from : (view?.state.doc.length ?? head);
  }

  function move(
    fn: (g: TextGeometry, head: number) => number,
    extend: boolean,
  ): boolean {
    const g = liveGeom();
    if (!view || !g) return true;
    const s = view.state.selection.main;
    const head = fn(g, s.head);
    setSelection(extend ? s.anchor : head, head);
    return true;
  }

  function horizontal(dir: -1 | 1, extend: boolean): boolean {
    goalX = undefined;
    const s = view?.state.selection.main;
    if (s && !extend && !s.empty) {
      setSelection(dir < 0 ? s.from : s.to, dir < 0 ? s.from : s.to);
      return true;
    }
    return move((g, head) => stepOffset(g, head, dir), extend);
  }

  function vertical(dir: -1 | 1, extend: boolean): boolean {
    return move((g, head) => {
      goalX ??= caretAt(g, head).x;
      return verticalOffset(g, head, dir, goalX);
    }, extend);
  }

  // Typed or pasted text in place of the selection.
  function insertText(text: string, userEvent: string) {
    const inserted = editMarkdown(
      (map, selection) => insertMarkdownText(map, selection, text, pending()),
      userEvent,
    );
    if (inserted || !view) return;
    view.dispatch({
      ...view.state.replaceSelection(text),
      userEvent,
      scrollIntoView: false,
    });
  }

  // Like a word processor: a selection is restyled; a caret inside a word
  // or at its start restyles that word; a caret at a word's END (what was
  // just typed) or on nothing sets what typing does next.
  function toggleStyle(style: "bold" | "italic"): boolean {
    if (!view || !isMarkdown) return true;
    const selection = view.state.selection.main;
    const edit = toggleMarkdownStyle(sourceMap(), selection, style);
    if (selection.empty && !edit) {
      setPending({ ...pending(), [style]: !marks()[style] });
      return true;
    }
    setPending({});
    dispatchEdit(edit);
    return true;
  }

  function enter(): boolean {
    if (!editMarkdown(insertMarkdownLineBreak)) p.onExit();
    return true;
  }

  function indentList(direction: "in" | "out"): boolean {
    editMarkdown((map, selection) =>
      indentMarkdownList(map, selection, direction)
    );
    return true;
  }

  const keys = [
    {
      key: "ArrowLeft",
      run: () => horizontal(-1, false),
      shift: () => horizontal(-1, true),
    },
    {
      key: "ArrowRight",
      run: () => horizontal(1, false),
      shift: () => horizontal(1, true),
    },
    {
      key: "ArrowUp",
      run: () => vertical(-1, false),
      shift: () => vertical(-1, true),
    },
    {
      key: "ArrowDown",
      run: () => vertical(1, false),
      shift: () => vertical(1, true),
    },
    {
      key: "Home",
      run: () => move((g, h) => lineEdgeOffset(g, h, false), false),
      shift: () => move((g, h) => lineEdgeOffset(g, h, false), true),
    },
    {
      key: "End",
      run: () => move((g, h) => lineEdgeOffset(g, h, true), false),
      shift: () => move((g, h) => lineEdgeOffset(g, h, true), true),
    },
    {
      key: "Mod-ArrowLeft",
      run: () => move((_g, h) => wordStep(h, -1), false),
      shift: () => move((_g, h) => wordStep(h, -1), true),
    },
    {
      key: "Mod-ArrowRight",
      run: () => move((_g, h) => wordStep(h, 1), false),
      shift: () => move((_g, h) => wordStep(h, 1), true),
    },
    { key: "Backspace", run: () => editMarkdown(deleteMarkdownBackward) },
    { key: "Delete", run: () => editMarkdown(deleteMarkdownForward) },
    {
      key: "Mod-Backspace",
      run: () =>
        editMarkdown((map, selection) => {
          const { anchor, head } = selection;
          return deleteMarkdownSelection(
            map,
            anchor === head ? { anchor: wordStep(head, -1), head } : selection,
          );
        }),
    },
    { key: "Enter", run: enter },
    {
      key: "Shift-Enter",
      run: () => {
        insertText("\n", "input");
        return true;
      },
    },
    { key: "Tab", run: () => indentList("in") },
    { key: "Shift-Tab", run: () => indentList("out") },
    { key: "Mod-b", run: () => toggleStyle("bold") },
    { key: "Mod-i", run: () => toggleStyle("italic") },
    {
      key: "Mod-a",
      run: () => {
        setSelection(0, view?.state.doc.length ?? 0);
        return true;
      },
    },
    {
      key: "Escape",
      run: () => {
        p.onExit();
        return true;
      },
    },
  ];

  onMount(() => {
    const session = p.session;
    if (p.collabReady && session) {
      const t = p.target;
      if (t.kind === "block") {
        const m = findNodeMap(session.doc, t.id);
        if (m && m.get("blockType") === "text") {
          yText = m.get("markdown") as Y.Text | undefined;
        }
      } else {
        yText = findRootTextField(session.doc, t.field) ?? undefined;
      }
    }
    const initial = yText ? yText.toString() : p.initialText;
    setDocText(initial);

    view = new EditorView({
      parent: host,
      state: EditorState.create({
        doc: initial,
        extensions: [
          Prec.highest(keymap.of(keys)),
          keymap.of([...yUndoManagerKeymap, ...defaultKeymap]),
          ...(isMarkdown ? [markdown()] : []),
          ...(yText && session
            ? [
              yCollab(yText, session.awareness, {
                undoManager: session.undoManager,
              }),
              yCaretHygiene(yText, session.awareness),
            ]
            : []),
          EditorView.inputHandler.of((v, from, to, text) => {
            // A second space in a row would never be drawn (panther
            // collapses whitespace runs): keep the one rather than add
            // invisible text.
            if (
              text === " " && from === to &&
              v.state.doc.sliceString(from - 1, from) === " "
            ) {
              return true;
            }
            if (!isMarkdown) return false;
            dispatchEdit(
              insertMarkdownText(
                sourceMap(),
                { anchor: from, head: to },
                text,
                pending(),
              ),
              "input.type",
            );
            return true;
          }),
          EditorView.domEventHandlers({
            copy: (e) => clip(e, false),
            cut: (e) => clip(e, true),
            paste: (e) => {
              const text = e.clipboardData?.getData("text/plain");
              if (!view || text == null) return false;
              e.preventDefault();
              insertText(text, "input.paste");
              return true;
            },
            focus: () => {
              setFocused(true);
              return false;
            },
            blur: () => {
              setFocused(false);
              return false;
            },
          }),
          EditorView.updateListener.of((u) => {
            if (u.docChanged) {
              const text = u.state.doc.toString();
              setDocText(text);
              p.onText(text);
            }
            if (u.selectionSet || u.docChanged) {
              const m = u.state.selection.main;
              setSel({ anchor: m.anchor, head: m.head });
              setBlinkKey((k) => k + 1);
            }
            // A caret that moved on its own (click, arrows) leaves the
            // typing state behind; typing carries it along.
            if (u.selectionSet && !u.docChanged) setPending({});
          }),
        ],
      }),
    });

    // First caret: where the double-click landed, else the end.
    const g = liveGeom();
    const at = g && p.initialPoint
      ? offsetAt(g, p.initialPoint.x, p.initialPoint.y)
      : initial.length;
    view.dispatch({
      selection: p.selectAll
        ? EditorSelection.single(0, initial.length)
        : EditorSelection.cursor(Math.min(at, initial.length)),
    });
    view.focus();

    p.onApi?.({
      isMarkdown,
      toggleStyle: (style) => {
        toggleStyle(style);
        view?.focus();
      },
      toggleList: (listType) => {
        editMarkdown((map, selection) =>
          toggleMarkdownList(map, selection, listType)
        );
        view?.focus();
      },
      setHeadingLevel: (level) => {
        editMarkdown((map, selection) =>
          setMarkdownHeadingLevel(map, selection, level)
        );
        view?.focus();
      },
      toggleQuote: () => {
        editMarkdown(toggleMarkdownQuote);
        view?.focus();
      },
      marks,
      focus: () => view?.focus(),
    });

    const onMove = () => setTick((t) => t + 1);
    window.addEventListener("resize", onMove);
    window.addEventListener("scroll", onMove, true);
    document.addEventListener("pointerdown", onOutside, true);
    let detachPeers: (() => void) | undefined;
    if (yText && session) {
      const aw = session.awareness;
      const refresh = () => setPeers(readPeers());
      aw.on("change", refresh);
      yText.observe(refresh);
      detachPeers = () => {
        aw.off("change", refresh);
        yText?.unobserve(refresh);
      };
    }
    onCleanup(() => {
      window.removeEventListener("resize", onMove);
      window.removeEventListener("scroll", onMove, true);
      document.removeEventListener("pointerdown", onOutside, true);
      detachPeers?.();
      p.onApi?.(undefined);
      view?.destroy();
      view = undefined;
    });
  });

  function clip(e: ClipboardEvent, cut: boolean): boolean {
    const s = view?.state.selection.main;
    if (!view || !s || s.empty || !e.clipboardData) return false;
    e.preventDefault();
    e.clipboardData.setData(
      "text/plain",
      isMarkdown
        ? markdownSelectedText(sourceMap(), s)
        : view.state.sliceDoc(s.from, s.to),
    );
    if (cut) insertText("", "input");
    return true;
  }

  let captureEl: HTMLDivElement | undefined;
  function onOutside(e: PointerEvent) {
    const t = e.target as Node | null;
    if (!t) return;
    if (captureEl?.contains(t) || host.contains(t)) return;
    // The toolbar (and its popovers) acts on this editor: not "outside".
    if ((t as Element).closest?.(`[${INLINE_EDIT_KEEP_ATTR}]`)) return;
    p.onExit();
  }

  // ── Pointer ───────────────────────────────────────────────────────────────

  let dragAnchor: number | undefined;
  let dragRange: MarkdownSelection | undefined;

  function rangeForClick(
    g: TextGeometry,
    at: number,
    detail: number,
  ): MarkdownSelection {
    const caret = { anchor: at, head: at };
    if (detail === 2 && isMarkdown) {
      return markdownWordAt(sourceMap(), at) ?? caret;
    }
    if (detail === 2) {
      const text = docText();
      let a = at;
      let b = at;
      while (a > 0 && !/\s/.test(text[a - 1])) a--;
      while (b < text.length && !/\s/.test(text[b])) b++;
      return { anchor: a, head: b };
    }
    if (detail >= 3) {
      // The whole paragraph / list item / title under the pointer.
      const text = isMarkdown
        ? sourceMap().texts.find(({ from, to }) => at >= from && at <= to)
        : undefined;
      return text
        ? { anchor: text.from, head: text.to }
        : { anchor: 0, head: g.source.length };
    }
    return caret;
  }

  function onPointerDown(e: PointerEvent) {
    if (e.button !== 0) return;
    const g = liveGeom();
    const du = toDu(e.clientX, e.clientY);
    if (!g || !du || !view) return;
    e.preventDefault();
    e.stopPropagation();
    view.focus();
    goalX = undefined;
    const at = offsetAt(g, du.x, du.y);
    if (e.shiftKey) {
      setSelection(view.state.selection.main.anchor, at);
      dragAnchor = view.state.selection.main.anchor;
      dragRange = undefined;
    } else {
      const r = rangeForClick(g, at, e.detail);
      setSelection(r.anchor, r.head);
      dragAnchor = r.anchor;
      dragRange = r.anchor !== r.head ? r : undefined;
    }
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  }

  function onPointerMove(e: PointerEvent) {
    if (dragAnchor === undefined) return;
    const g = liveGeom();
    const du = toDu(e.clientX, e.clientY);
    if (!g || !du) return;
    const at = offsetAt(g, du.x, du.y);
    if (dragRange) {
      // Word/paragraph drag: extend by whole units.
      if (at < dragRange.anchor) setSelection(dragRange.head, at);
      else setSelection(dragRange.anchor, Math.max(at, dragRange.head));
      return;
    }
    setSelection(dragAnchor, at);
  }

  function onPointerUp(e: PointerEvent) {
    dragAnchor = undefined;
    dragRange = undefined;
    try {
      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {
      // Already released.
    }
  }

  // ── Collaborators ─────────────────────────────────────────────────────────

  function readPeers(): PeerMark[] {
    const session = p.session;
    const g = liveGeom();
    if (!session || !yText || !yText.doc || !g) return [];
    const aw = session.awareness;
    const me = aw.getLocalState()?.user as { email?: string } | undefined;
    const out: PeerMark[] = [];
    aw.getStates().forEach((state, clientId) => {
      if (clientId === aw.clientID) return;
      const user = state.user as
        | { name?: string; color?: string; colorLight?: string; email?: string }
        | undefined;
      if (!user || (me?.email && user.email === me.email)) return;
      const cur = state.cursor as
        | { anchor?: unknown; head?: unknown }
        | null
        | undefined;
      if (!cur?.anchor || !cur.head) return;
      const abs = (rel: unknown) => {
        try {
          const a = Y.createAbsolutePositionFromRelativePosition(
            Y.createRelativePositionFromJSON(rel as Y.RelativePosition),
            yText!.doc!,
          );
          return a && a.type === yText ? a.index : undefined;
        } catch {
          return undefined;
        }
      };
      const a = abs(cur.anchor);
      const h = abs(cur.head);
      if (a === undefined || h === undefined) return;
      out.push({
        key: String(clientId),
        name: user.name ?? "",
        color: user.color ?? "#888",
        colorLight: user.colorLight ?? "#8883",
        caret: caretAt(g, h),
        rects: a === h ? [] : selectionRects(g, Math.min(a, h), Math.max(a, h)),
      });
    });
    return out;
  }
  createEffect(() => {
    liveGeom();
    setPeers(readPeers());
  });

  // ── Paint ─────────────────────────────────────────────────────────────────

  const paint = createMemo(() => {
    const r = canvasRect();
    const g = liveGeom();
    if (!r || !g || p.covered) return undefined;
    const s = sel();
    const px = (x: number, y: number) => toPx(r, x, y);
    const b = px(g.bounds.x, g.bounds.y);
    const caret = caretAt(g, s.head);
    const c = px(caret.x, caret.top);
    return {
      bounds: {
        left: b.x,
        top: b.y,
        width: g.bounds.w * b.s,
        height: g.bounds.h * b.s,
      },
      caret: {
        left: c.x,
        top: c.y,
        height: Math.max(8, (caret.bottom - caret.top) * c.s),
      },
      rects: s.anchor === s.head ? [] : selectionRects(
        g,
        Math.min(s.anchor, s.head),
        Math.max(s.anchor, s.head),
      ).map((q) => {
        const o = px(q.x, q.y);
        return { left: o.x, top: o.y, width: q.w * o.s, height: q.h * o.s };
      }),
      editable: g.editable,
      scale: b.s,
    };
  });

  // Keep the hidden editor under the caret so IME candidate windows open there.
  createEffect(() => {
    const pt = paint();
    if (!pt || !host) return;
    host.style.left = `${pt.caret.left}px`;
    host.style.top = `${pt.caret.top}px`;
  });

  // A block this editor cannot address (a table, a code fence) goes back to
  // the side panel rather than half-working.
  createEffect(() => {
    const g = geometry();
    if (g && g.inSync && !g.editable) p.onExit();
  });

  const peerPaint = createMemo(() => {
    const r = canvasRect();
    if (!r || p.covered) return [];
    return peers().map((peer) => {
      const c = toPx(r, peer.caret.x, peer.caret.top);
      return {
        ...peer,
        left: c.x,
        top: c.y,
        height: Math.max(8, (peer.caret.bottom - peer.caret.top) * c.s),
        boxes: peer.rects.map((q) => {
          const o = toPx(r, q.x, q.y);
          return { left: o.x, top: o.y, width: q.w * o.s, height: q.h * o.s };
        }),
      };
    });
  });

  return (
    <Portal mount={document.body}>
      <style>{CARET_CSS}</style>
      {/* The hidden editor: focused, invisible, parked under the caret. */}
      <div
        ref={host}
        aria-label={t3({
          en: "Slide text",
          fr: "Texte de la diapositive",
          pt: "Texto do diapositivo",
        })}
        style={{
          position: "fixed",
          width: "1px",
          height: "1px",
          overflow: "hidden",
          opacity: "0",
          "pointer-events": "none",
          "z-index": "81",
        }}
      />
      <Show when={paint()}>
        {(pt) => (
          <div class="pointer-events-none fixed inset-0 z-[82]">
            <For each={pt().rects}>
              {(q) => (
                <div
                  class="absolute"
                  style={{
                    left: `${q.left}px`,
                    top: `${q.top}px`,
                    width: `${q.width}px`,
                    height: `${q.height}px`,
                    "background-color": "rgba(0, 112, 243, 0.28)",
                  }}
                />
              )}
            </For>
            <For each={peerPaint()}>
              {(peer) => (
                <>
                  <For each={peer.boxes}>
                    {(q) => (
                      <div
                        class="absolute"
                        style={{
                          left: `${q.left}px`,
                          top: `${q.top}px`,
                          width: `${q.width}px`,
                          height: `${q.height}px`,
                          "background-color": peer.colorLight,
                        }}
                      />
                    )}
                  </For>
                  <div
                    class="absolute"
                    style={{
                      left: `${peer.left - 1}px`,
                      top: `${peer.top}px`,
                      width: "2px",
                      height: `${peer.height}px`,
                      "background-color": peer.color,
                    }}
                  >
                    <div
                      class="font-700 absolute -top-[16px] left-0 rounded px-1 text-xs leading-4 whitespace-nowrap text-white"
                      style={{ "background-color": peer.color }}
                    >
                      {peer.name}
                    </div>
                  </div>
                </>
              )}
            </For>
            <Show when={focused() && pt().rects.length === 0}>
              {/* Keyed on blinkKey so every move restarts the blink visible. */}
              <For each={[blinkKey()]}>
                {() => (
                  <div
                    class="slide-inline-caret absolute"
                    style={{
                      left: `${pt().caret.left - 1}px`,
                      top: `${pt().caret.top}px`,
                      width: "2px",
                      height: `${pt().caret.height}px`,
                      "background-color": "#111",
                      "box-shadow": "0 0 0 1px rgba(255,255,255,0.7)",
                    }}
                  />
                )}
              </For>
            </Show>
            {/* Pointer capture over the block: caret placement and drag. */}
            <div
              ref={captureEl}
              class="pointer-events-auto absolute cursor-text"
              style={{
                left: `${pt().bounds.left - 4}px`,
                top: `${pt().bounds.top - 4}px`,
                width: `${pt().bounds.width + 8}px`,
                height: `${pt().bounds.height + 8}px`,
                outline: "2px dashed rgba(0, 112, 243, 0.7)",
                "outline-offset": "0px",
              }}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onDblClick={(e) => e.stopPropagation()}
              onContextMenu={(e) => e.stopPropagation()}
            />
          </div>
        )}
      </Show>
    </Portal>
  );
}
