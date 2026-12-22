// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  type Accessor,
  batch,
  createMemo,
  createSignal,
  untrack,
} from "solid-js";
import {
  caretAt,
  EditorSelection,
  EditorView,
  history,
  historyKeymap,
  indentMarkdownList,
  insertMarkdownLineBreak,
  keymap,
  lineEdgeOffset,
  mapMarkdownSource,
  markdownLineMarks,
  markdownSelectionHasStyle,
  offsetAt,
  Prec,
  setMarkdownHeadingLevel,
  stepOffset,
  toggleMarkdownList,
  toggleMarkdownQuote,
  toggleMarkdownStyle,
  verticalOffset,
} from "../deps.ts";
import type {
  ChangeDesc,
  Extension,
  KeyBinding,
  MarkdownEdit,
  MarkdownSelection,
  MarkdownSourceMap,
  MarkdownTypingStyle,
  Pt,
  TextGeometry,
  ViewUpdate,
} from "../deps.ts";
import type { HolderTextEditor, HolderTextMarks } from "../editing_types.ts";
import {
  type ComposedText,
  followComposedText,
  settleComposedText,
} from "./composed_text.ts";
import {
  type EditRule,
  MARKDOWN_RULES,
  PLAIN_RULES,
  type SpanRule,
  stepWord,
} from "./text_rules.ts";

export type TextEditorConfig = {
  // The document, its line breaks "\n": what the editor starts with, and then
  // what `onChange` was last given.
  source: Accessor<string>;
  // Where the caret starts.
  caret: number;
  isMarkdown: boolean;
  // What the document is bound by, with an undo of its own. CodeMirror's history
  // when absent.
  extensions?: Extension[];
  label: () => string;
  // Where the picture has the document, once what waits to be drawn is drawn.
  // Undefined where the document cannot be drawn.
  geometry: () => TextGeometry | undefined;
  onChange: (source: string) => void;
  // Enter in a plain text.
  onEnter: () => void;
};

// A hidden CodeMirror whose document a picture draws. It holds the document, the
// selection and the focus, and every place it needs is the geometry's.
export type TextEditor = {
  dom: HTMLElement;
  // What the holder's consumer is given of it, with the target it is of.
  handle: Omit<HolderTextEditor, "target" | "isMarkdown">;
  // Whether it hears the keyboard, as it does not once the window has lost the
  // focus.
  hasFocus: () => boolean;
  // Whether it is the element of its page that has the focus.
  isActive: () => boolean;
  // The `count`th press in a row at a point of the picture: it places the caret
  // there, selects the word or the text there, or extends the selection to it.
  press: (point: Pt, count: number, isExtending: boolean) => void;
  // Extends the selection by what was pressed, a char, a word or a text.
  dragTo: (point: Pt) => void;
  // Makes typed text of what an input method composes, which ends the
  // composition.
  settle: () => void;
  destroy: () => void;
};

export function createTextEditor(config: TextEditorConfig): TextEditor {
  const { isMarkdown } = config;
  const rules = isMarkdown ? MARKDOWN_RULES : PLAIN_RULES;
  const [selection, setSelection] = createSignal<MarkdownSelection>(
    { anchor: config.caret, head: config.caret },
    { equals: (a, b) => a.anchor === b.anchor && a.head === b.head },
  );
  const [hasFocus, setHasFocus] = createSignal(false);
  // What Bold and Italic with nothing to restyle set for the text typed next.
  const [typingStyle, setTypingStyle] = createSignal<MarkdownTypingStyle>({});
  // From the start of a composition until its text is settled.
  let isComposing = false;
  let composed: ComposedText | undefined;
  let settling: ReturnType<typeof setTimeout> | undefined;
  let pressed: { spanAt: SpanRule; first: MarkdownSelection } | undefined;
  let isDestroyed = false;

  const source = () => view.state.doc.toString();
  const sourceEnd = () => view.state.doc.length;
  const main = () => view.state.selection.main;

  const marks = createMemo<HolderTextMarks>(() => {
    if (!isMarkdown) {
      return NO_MARKS;
    }
    const map = mapMarkdownSource(config.source());
    const { bold, italic } = typingStyle();
    return {
      bold: bold ?? markdownSelectionHasStyle(map, selection(), "bold"),
      italic: italic ?? markdownSelectionHasStyle(map, selection(), "italic"),
      ...markdownLineMarks(map, selection().head),
    };
  });

  // `goalX` is the column that a run of Ups and Downs keeps. It is part of the
  // selection, so any other move or edit loses it.
  function select(anchor: number, head: number, goalX?: number): void {
    const clamp = (offset: number) =>
      Math.min(Math.max(0, offset), sourceEnd());
    const range = EditorSelection.range(clamp(anchor), clamp(head), goalX);
    view.dispatch({
      selection: EditorSelection.create([range]),
      userEvent: "select",
    });
  }

  function moveTo(
    head: number | undefined,
    isExtending: boolean,
    goalX?: number,
  ): void {
    if (head !== undefined) {
      select(isExtending ? main().anchor : head, head, goalX);
    }
  }

  function dispatchEdit(
    edit: MarkdownEdit | undefined,
    userEvent: string,
  ): void {
    if (edit !== undefined) {
      view.dispatch({ ...edit, userEvent });
    }
  }

  function applyRule(rule: EditRule, userEvent: string): void {
    dispatchEdit(rule(source(), main()), userEvent);
  }

  // A plain text has no styles, lists, headings or quotes to edit.
  function editMarkdown(edit: MarkdownRule): void {
    if (isMarkdown) {
      dispatchEdit(edit(mapMarkdownSource(source()), main()), "input");
    }
  }

  function insert(
    selection: MarkdownSelection,
    text: string,
    userEvent: string,
  ): void {
    dispatchEdit(
      rules.insert(source(), selection, text, typingStyle()),
      userEvent,
    );
  }

  // The selection, or what is between the caret and an offset.
  function erase(offset: number | undefined): void {
    const { anchor, head, empty } = main();
    const from = empty ? offset : anchor;
    if (from !== undefined) {
      insert({ anchor: from, head }, "", "delete");
    }
  }

  function toggleStyle(style: "bold" | "italic"): void {
    if (!isMarkdown) {
      return;
    }
    const map = mapMarkdownSource(source());
    const edit = toggleMarkdownStyle(map, main(), style);
    if (edit !== undefined) {
      setTypingStyle({});
      dispatchEdit(edit, "input");
    } else if (main().empty) {
      setTypingStyle({ ...typingStyle(), [style]: !marks()[style] });
    }
  }

  function indentList(direction: "in" | "out"): void {
    editMarkdown((map, selection) =>
      indentMarkdownList(map, selection, direction)
    );
  }

  function step(direction: -1 | 1, isExtending: boolean): void {
    const { head, from, to, empty } = main();
    if (!isExtending && !empty) {
      moveTo(direction === -1 ? from : to, isExtending);
      return;
    }
    const geometry = config.geometry();
    moveTo(geometry && stepOffset(geometry, head, direction), isExtending);
  }

  function stepLine(direction: -1 | 1, isExtending: boolean): void {
    const geometry = config.geometry();
    const { head, goalColumn } = main();
    const goalX = goalColumn ?? (geometry && caretAt(geometry, head)?.x);
    if (geometry !== undefined && goalX !== undefined) {
      moveTo(
        verticalOffset(geometry, head, direction, goalX),
        isExtending,
        goalX,
      );
    }
  }

  function getLineEdge(edge: "start" | "end"): number | undefined {
    const geometry = config.geometry();
    return geometry && lineEdgeOffset(geometry, main().head, edge);
  }

  function getWordEdge(direction: -1 | 1): number {
    const chars = rules.getDrawnChars(source());
    return stepWord(chars, main().head, direction, sourceEnd());
  }

  // Each key is the editor's whether or not it changes anything. The Enter of a
  // plain text is its holder's.
  function createKeys(): KeyBinding[] {
    const bind = (
      names: KeyNames,
      run: () => void,
      shift?: () => void,
    ): KeyBinding => {
      const consume = (act: () => void) => () => {
        settleComposed();
        act();
        return true;
      };
      return { ...names, run: consume(run), shift: shift && consume(shift) };
    };
    const bindMove = (names: KeyNames, getHead: () => number | undefined) =>
      bind(
        names,
        () => moveTo(getHead(), false),
        () => moveTo(getHead(), true),
      );
    const deleteBackward = () =>
      applyRule(rules.deleteBackward, "delete.backward");
    const deleteForward = () =>
      applyRule(rules.deleteForward, "delete.forward");
    return [
      bind({ key: "ArrowLeft" }, () => step(-1, false), () => step(-1, true)),
      bind({ key: "ArrowRight" }, () => step(1, false), () => step(1, true)),
      bind(
        { key: "ArrowUp" },
        () => stepLine(-1, false),
        () => stepLine(-1, true),
      ),
      bind(
        { key: "ArrowDown" },
        () => stepLine(1, false),
        () => stepLine(1, true),
      ),
      bindMove({ key: "Home" }, () => getLineEdge("start")),
      bindMove({ key: "End" }, () => getLineEdge("end")),
      bindMove({ mac: "Cmd-ArrowLeft" }, () => getLineEdge("start")),
      bindMove({ mac: "Cmd-ArrowRight" }, () => getLineEdge("end")),
      bindMove(
        { key: "Ctrl-ArrowLeft", mac: "Alt-ArrowLeft" },
        () => getWordEdge(-1),
      ),
      bindMove(
        { key: "Ctrl-ArrowRight", mac: "Alt-ArrowRight" },
        () => getWordEdge(1),
      ),
      bindMove({ key: "Ctrl-Home", mac: "Cmd-ArrowUp" }, () => 0),
      bindMove({ key: "Ctrl-End", mac: "Cmd-ArrowDown" }, sourceEnd),
      bind({ key: "Backspace" }, deleteBackward, deleteBackward),
      // With Shift it is Windows' cut, which the browser makes a cut of.
      bind({ key: "Delete" }, deleteForward),
      bind(
        { key: "Ctrl-Backspace", mac: "Alt-Backspace" },
        () => erase(getWordEdge(-1)),
      ),
      bind(
        { key: "Ctrl-Delete", mac: "Alt-Delete" },
        () => erase(getWordEdge(1)),
      ),
      bind({ mac: "Cmd-Backspace" }, () => erase(getLineEdge("start"))),
      bind(
        { key: "Enter" },
        isMarkdown
          ? () => editMarkdown(insertMarkdownLineBreak)
          : config.onEnter,
        () => insert(main(), "\n", "input"),
      ),
      bind({ key: "Tab" }, () => indentList("in"), () => indentList("out")),
      bind({ key: "Mod-b" }, () => toggleStyle("bold")),
      bind({ key: "Mod-i" }, () => toggleStyle("italic")),
      bind({ key: "Mod-a" }, () => select(0, sourceEnd())),
    ];
  }

  // A caret copies nothing, where CodeMirror would copy its line.
  function copy(event: ClipboardEvent, isCut: boolean): boolean {
    if (!main().empty) {
      event.clipboardData?.setData(
        "text/plain",
        rules.getSelectedText(source(), main()),
      );
      if (isCut) {
        insert(main(), "", "delete.cut");
      }
    }
    return true;
  }

  function paste(event: ClipboardEvent): boolean {
    settleComposed();
    const text = event.clipboardData?.getData("text/plain") ?? "";
    if (text !== "") {
      insert(main(), text, "input.paste");
    }
    return true;
  }

  // What the browser changed in the hidden text: a char typed over the
  // selection, or a deletion by a key that is not in the table. Gives false where
  // the change stays as the browser made it: that of a composition, and any
  // other until the text composed is settled, since settling it moves the
  // offsets the change is told by.
  function input(from: number, to: number, text: string): boolean {
    if (isComposing) {
      settleSoon();
      return false;
    }
    const isSecondSpace = text === " " && from === to && from > 0 &&
      view.state.sliceDoc(from - 1, from) === " ";
    if (!isSecondSpace) {
      insert({ anchor: from, head: to }, text, "input.type");
    }
    return true;
  }

  // WebKit writes the text composed after the event that ends its composition,
  // so the text is read once that event has run its course.
  function settleSoon(): void {
    clearTimeout(settling);
    settling = setTimeout(settleComposed);
  }

  function settleComposed(): void {
    if (!view.compositionStarted) {
      settle();
    }
  }

  function settle(): void {
    const settled = composed && settleComposedText(
      view.state,
      composed,
      (source, selection, text) =>
        rules.insert(source, selection, text, typingStyle()),
    );
    isComposing = false;
    composed = undefined;
    if (settled !== undefined) {
      view.dispatch({ ...settled, userEvent: COMPOSE_EVENT });
    }
  }

  // An input method opens its window at the browser's own caret, so the hidden
  // text is scrolled to have that at the editor's corner, which its holder puts
  // where the picture has the caret.
  function alignCaret(): void {
    view.requestMeasure({
      key: alignCaret,
      read: ({ scrollDOM }) => {
        const caret = view.coordsAtPos(main().head);
        const corner = scrollDOM.getBoundingClientRect();
        return caret && {
          left: caret.left - corner.left,
          top: caret.top - corner.top,
        };
      },
      write: (away, { scrollDOM }) => {
        if (away !== null) {
          scrollDOM.scrollBy(away);
        }
      },
    });
  }

  // Whatever made the update: a key, the browser, a command or a binding.
  function hearUpdate({ docChanged, changes, transactions }: ViewUpdate): void {
    const { anchor, head } = main();
    const isMoved = anchor !== selection().anchor || head !== selection().head;
    if (docChanged && isComposing) {
      composed = transactions.reduce(followComposedText, composed);
    }
    if (docChanged && pressed !== undefined) {
      pressed = { ...pressed, first: moveSelection(pressed.first, changes) };
    }
    batch(() => {
      setSelection({ anchor, head });
      if (isMoved && !docChanged) {
        setTypingStyle({});
      }
      if (docChanged) {
        config.onChange(source());
      }
    });
    if (isMoved || docChanged) {
      alignCaret();
    }
  }

  const ownExtensions: Extension[] = [
    keymap.of(createKeys()),
    HIDDEN_TEXT_THEME,
    // The page is not scrolled to a text no one sees.
    EditorView.scrollHandler.of(() => true),
    EditorView.contentAttributes.of(() => ({ "aria-label": config.label() })),
    EditorView.inputHandler.of((_view, from, to, text) =>
      input(from, to, text)
    ),
    EditorView.domEventHandlers({
      copy: (event) => copy(event, false),
      cut: (event) => copy(event, true),
      paste,
    }),
    EditorView.domEventObservers({
      focus: () => {
        setHasFocus(true);
        alignCaret();
      },
      blur: () => setHasFocus(false),
      compositionstart: () => {
        settleComposed();
        isComposing = true;
      },
      compositionend: settleSoon,
    }),
    // Untracked, since an effect of the consumer's can make the change.
    EditorView.updateListener.of((update) => untrack(() => hearUpdate(update))),
  ];
  // The editor's own come first, so a binding answers only what they leave.
  const view: EditorView = new EditorView({
    doc: config.source(),
    selection: { anchor: config.caret },
    extensions: [
      Prec.highest(ownExtensions),
      config.extensions ?? [history(), keymap.of(historyKeymap)],
    ],
  });

  function dragTo(point: Pt): void {
    const geometry = config.geometry();
    if (geometry === undefined || pressed === undefined) {
      return;
    }
    const { spanAt, first } = pressed;
    const offset = offsetAt(geometry, point.x, point.y);
    const under = spanAt(source(), offset) ?? toCaret(source(), offset);
    if (under.anchor < first.anchor) {
      select(first.head, under.anchor);
    } else {
      select(first.anchor, Math.max(first.head, under.head));
    }
  }

  function press(point: Pt, count: number, isExtending: boolean): void {
    settleComposed();
    const geometry = config.geometry();
    if (geometry === undefined) {
      return;
    }
    const spanAt = isExtending || count === 1
      ? toCaret
      : count === 2
      ? rules.getWordAt
      : rules.getTextAt;
    const offset = isExtending
      ? main().anchor
      : offsetAt(geometry, point.x, point.y);
    pressed = {
      spanAt,
      first: spanAt(source(), offset) ?? toCaret(source(), offset),
    };
    dragTo(point);
  }

  function focus(): void {
    if (!isDestroyed) {
      view.focus();
    }
  }

  // A browser ends a composition where the focus leaves it.
  function endComposition(): void {
    const isOpen = view.compositionStarted;
    if (isOpen) {
      view.contentDOM.blur();
    }
    settle();
    if (isOpen) {
      focus();
    }
  }

  // What a command changes in a text still being composed would be taken for some
  // of it.
  function command<Args extends unknown[]>(
    act: (...args: Args) => void,
  ): (...args: Args) => void {
    return (...args) => {
      if (isDestroyed) {
        return;
      }
      untrack(() => {
        endComposition();
        act(...args);
        focus();
      });
    };
  }

  const handle: TextEditor["handle"] = {
    marks,
    toggleStyle: command(toggleStyle),
    toggleList: command((listType) =>
      editMarkdown((map, selection) =>
        toggleMarkdownList(map, selection, listType)
      )
    ),
    indentList: command(indentList),
    setHeadingLevel: command((level) =>
      editMarkdown((map, selection) =>
        setMarkdownHeadingLevel(map, selection, level)
      )
    ),
    toggleQuote: command(() => editMarkdown(toggleMarkdownQuote)),
    selection,
    select: command((anchor, head) => select(anchor, head)),
    focus,
  };

  return {
    dom: view.dom,
    handle,
    hasFocus,
    isActive: () => view.root.activeElement === view.contentDOM,
    press,
    dragTo,
    settle: endComposition,
    destroy: () => {
      isDestroyed = true;
      clearTimeout(settling);
      view.destroy();
    },
  };
}

// Whether a key is the text's though its default is not prevented: the browser
// then types a char, copies, cuts or pastes, or gives the key to an input
// method, and the editor acts on what comes of that.
export function isTextKey(event: KeyboardEvent): boolean {
  const { key, ctrlKey, metaKey, isComposing, keyCode } = event;
  const isCommand = (ctrlKey || metaKey) &&
    !event.getModifierState("AltGraph");
  return isComposing || keyCode === COMPOSED_KEY_CODE || key === "Dead" ||
    (isCommand ? CLIPBOARD_KEYS.has(key.toLowerCase()) : [...key].length === 1);
}

type KeyNames = Pick<KeyBinding, "key" | "mac">;

type MarkdownRule = (
  map: MarkdownSourceMap,
  selection: MarkdownSelection,
) => MarkdownEdit | undefined;

const NO_MARKS: HolderTextMarks = {
  bold: false,
  italic: false,
  headingLevel: 0,
  quote: false,
};

const COMPOSE_EVENT = "input.type.compose";
// WebKit's key event for the key that ended a composition comes after it, with
// this code and no `isComposing`.
const COMPOSED_KEY_CODE = 229;
const CLIPBOARD_KEYS = new Set(["c", "x", "v"]);

// As wide and as tall as the element it is in, a point, whatever it holds.
const HIDDEN_TEXT_THEME = EditorView.theme({
  "&": { height: "100%" },
  ".cm-scroller": { overflow: "hidden" },
  ".cm-content, .cm-line": { padding: "0" },
});

function toCaret(_source: string, offset: number): MarkdownSelection {
  return { anchor: offset, head: offset };
}

// As CodeMirror moves its own.
function moveSelection(
  { anchor, head }: MarkdownSelection,
  changes: ChangeDesc,
): MarkdownSelection {
  const moved = EditorSelection.range(anchor, head).map(changes);
  return { anchor: moved.anchor, head: moved.head };
}
