// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  type Accessor,
  createEffect,
  createMemo,
  createSignal,
  type JSX,
  on,
  onCleanup,
  onMount,
  Show,
  untrack,
} from "solid-js";
import {
  caretAt,
  isSameItemTarget,
  mapMarkdownSource,
  offsetAt,
  selectionRects,
} from "../deps.ts";
import type { Extension, ItemTarget, Pt, TextGeometry } from "../deps.ts";
import {
  type HolderTextBinding,
  type HolderTextEditor,
  KEEPS_EDITING_ATTRIBUTE,
} from "../editing_types.ts";
import type { CanvasSurface, FocusedBy } from "./canvas_surface.tsx";
import { getEditedTextRcd, type TextMarks } from "./edit_overlay.ts";
import { getTargetKey } from "./target_key.ts";
import { createTextEditor, isTextKey, type TextEditor } from "./text_editor.ts";
import { carryOffset, normalizeLineBreaks } from "./text_rules.ts";

export type TextEditingProps = {
  // The target whose text is edited, which is the consumer's to say.
  editing?: ItemTarget;
  // Asks to edit a target's text, or to end the edit.
  onEditingChange?: (editing: ItemTarget | undefined) => void;
  // Turns off every edit and leaves the selection.
  readOnly?: boolean;
  // Every target when absent. One it refuses is selected as any other.
  isEditable?: (target: ItemTarget) => boolean;
  // Called once as an edit starts, for what the text is bound to, with nothing it
  // reads tracked. Without a binding the edit starts from the text drawn, with a
  // history of its own.
  bindText?: (target: ItemTarget) => HolderTextBinding | undefined;
  // Given the editor of each text as its edit starts, and undefined as it ends.
  onTextEditor?: (editor: HolderTextEditor | undefined) => void;
};

export type HeldText = { text: string; isMarkdown: boolean };

// A text drawn for a target in place of the one its inputs hold.
export type DrawnText = { target: ItemTarget; text: string };

export type TextEditingConfig = {
  props: TextEditingProps;
  // Read once the holder has mounted, since the surface takes what the layer
  // gives.
  surface: () => CanvasSurface<unknown>;
  // What the holder is given to show, told apart by identity.
  inputs: () => unknown;
  // The text the inputs hold for a target; undefined where they hold none.
  getText: (target: ItemTarget) => HeldText | undefined;
  // Where the picture shown has a text, by the places of `source`. Undefined
  // while the picture is not of that text.
  measureText: (drawn: DrawnText, source: string) => TextGeometry | undefined;
  onTextEdit: (target: ItemTarget, text: string) => void;
  textLabel: () => string;
};

export type TextEditing = {
  // The target whose text is edited.
  target: () => ItemTarget | undefined;
  // What is drawn over the inputs.
  drawnTexts: () => DrawnText[];
  marks: () => TextMarks | undefined;
  // The picture shown, told apart by identity: undefined while none is, and until
  // the holder has mounted.
  picture: () => unknown;
  // Where the picture shown has a target's text, edited or not. Undefined where
  // it draws none, and while the text is still to be drawn as it now is.
  geometryOf: (target: ItemTarget) => TextGeometry | undefined;
  canEdit: (target: ItemTarget) => boolean;
  // Asks to edit a target's text, with the caret at a point of the picture or,
  // with none, at the text's end.
  start: (target: ItemTarget, point?: Pt) => void;
  // Asks to end the edit by a press or by a key.
  end: (by: FocusedBy) => void;
  // Whether a press at a point is the edited text's.
  holds: (point: Pt | undefined) => boolean;
  // Hears a press on the canvas, and gives whether it is the edited text's. One
  // that is not ends the edit.
  press: (point: Pt | undefined, event: PointerEvent) => boolean;
  // Hears the same press as the browser counts it, and gives whether the text is
  // still edited, and so has the focus.
  countPress: (point: Pt | undefined, event: MouseEvent) => boolean;
  // Whether a press in the text is held, which drags the selection.
  isSelecting: () => boolean;
  dragTo: (point: Pt | undefined) => void;
  letGo: () => void;
  // Whether a key that reaches the frame box is one the editor in it acts on.
  takesKey: (event: KeyboardEvent) => boolean;
  // The hidden editor, for the frame box.
  EditorElement: () => JSX.Element;
};

export function createTextEditing(
  { props, surface, inputs, getText, measureText, onTextEdit, textLabel }:
    TextEditingConfig,
): TextEditing {
  const [isMounted, setIsMounted] = createSignal(false);
  onMount(() => setIsMounted(true));
  const [selectingPointer, setSelectingPointer] = createSignal<number>();
  let pressedPointer: number | undefined;
  // Where the double-click that asked for an edit has its caret, in the text it
  // was made on.
  let startsAt:
    | { target: ItemTarget; text: string; offset: number }
    | undefined;
  let endedBy: FocusedBy = "keyboard";
  let measured: MeasuredTexts = { on: undefined, texts: new Map() };

  const picture = () => isMounted() ? surface().shown() : undefined;

  // Each text is measured once for each picture.
  function measureDrawn(
    drawn: DrawnText,
    source: string,
  ): TextGeometry | undefined {
    const on = picture();
    if (on === undefined) {
      return undefined;
    }
    if (measured.on !== on) {
      measured = { on, texts: new Map() };
    }
    const key = getTargetKey(drawn.target);
    const known = measured.texts.get(key);
    if (known?.text === drawn.text && known.geometry.source === source) {
      return known.geometry;
    }
    const geometry = measureText(drawn, source);
    if (geometry !== undefined) {
      measured.texts.set(key, { text: drawn.text, geometry });
    }
    return geometry;
  }

  const isAllowed = (target: ItemTarget): boolean =>
    !props.readOnly && props.isEditable?.(target) !== false;

  // The text drawn for a target that is not being edited.
  const getDrawnText = (
    target: ItemTarget,
    left: DrawnText[],
  ): HeldText | undefined => {
    const held = getText(target);
    const last = left.find((drawn) => isSameItemTarget(drawn.target, target));
    return held && { ...held, text: last?.text ?? held.text };
  };

  // The document of a text that is bound is what the binding has, whatever the
  // inputs hold by then, so that says whether it can be edited.
  function startEdit(
    target: ItemTarget,
    left: DrawnText[],
  ): EditedText | undefined {
    const drawn = getDrawnText(target, left);
    if (drawn === undefined || !isAllowed(target)) {
      return undefined;
    }
    const binding = untrack(() => props.bindText?.(target));
    const started = createEditedText(target, drawn, binding);
    // Read as it changes, since a binding can make of it one no edit addresses.
    return canAddress({ ...drawn, text: started.source() })
      ? started
      : undefined;
  }

  // An edit that has ended leaves its text drawn until the inputs change, and
  // not until they hold it: a consumer that undoes an edit or refuses it before
  // its inputs held it gives inputs that never do.
  const state = createMemo<EditingState>((before) => {
    const over = inputs();
    const target = props.editing;
    const isSameOver = over === before.over;
    const { edited } = before;
    const isStillNamed = target !== undefined && edited !== undefined &&
      isSameItemTarget(target, edited.target);
    if (
      isStillNamed && getText(target) !== undefined && isAllowed(target) &&
      canAddress({ text: edited.source(), isMarkdown: edited.isMarkdown })
    ) {
      return isSameOver ? before : { over, left: [], edited };
    }
    const left = !isSameOver ? [] : edited === undefined ? before.left : [
      ...before.left,
      { target: edited.target, text: untrack(edited.source) },
    ];
    // An edit that can go on no more is ended, and not started again in its place.
    const started = target === undefined || isStillNamed
      ? undefined
      : startEdit(target, left);
    return {
      over,
      left: started === undefined
        ? left
        : left.filter((other) =>
          !isSameItemTarget(other.target, started.target)
        ),
      edited: started,
    };
  }, { over: undefined, left: [], edited: undefined });

  const edited = createMemo(() => state().edited);
  const drawnTexts = createMemo<DrawnText[]>(
    () => {
      const { left, edited } = state();
      return edited === undefined ? left : [...left, drawEditedText(edited)];
    },
    [],
    { equals: isSameDrawn },
  );

  // An `editing` that cannot be edited, or that stops being so, is not left
  // standing.
  const refused = createMemo(
    () => edited() === undefined ? props.editing : undefined,
    undefined,
    { equals: isSameTarget },
  );
  createEffect(on(refused, (target) => {
    if (target !== undefined) {
      props.onEditingChange?.(undefined);
    }
  }));

  const editor = createMemo<TextEditor | undefined>(() => {
    const text = isMounted() ? edited() : undefined;
    return text && untrack(() => startEditor(text));
  });

  function startEditor(
    { target, isMarkdown, extensions, source, setSource }: EditedText,
  ): TextEditor {
    const caret = startsAt && isSameItemTarget(startsAt.target, target)
      ? carryOffset(startsAt.offset, startsAt.text, source())
      : source().length;
    startsAt = undefined;
    endedBy = "keyboard";
    const made = createTextEditor({
      source,
      caret,
      isMarkdown,
      extensions,
      label: textLabel,
      geometry: () => {
        surface().renderPending();
        return geometry();
      },
      onChange: (text) => {
        setSource(text);
        onTextEdit(target, text);
      },
      onEnter: () => end("keyboard"),
    });
    onCleanup(() => {
      if (made.isActive()) {
        surface().focus(endedBy);
      }
      letGo();
      made.destroy();
    });
    return made;
  }

  createEffect(on(editor, (made) => {
    const text = edited();
    if (made === undefined || text === undefined) {
      return;
    }
    const { target, isMarkdown } = text;
    props.onTextEditor?.({ target, isMarkdown, ...made.handle });
    onCleanup(() => props.onTextEditor?.(undefined));
  }));

  const geometry = createMemo(() => {
    const text = edited();
    return text && measureDrawn(drawEditedText(text), text.source());
  });

  function geometryOf(target: ItemTarget): TextGeometry | undefined {
    const text = edited();
    if (text !== undefined && isSameItemTarget(text.target, target)) {
      return geometry();
    }
    const drawn = getDrawnText(target, state().left)?.text;
    return drawn === undefined
      ? undefined
      : measureDrawn({ target, text: drawn }, drawn);
  }

  // The marks of a document whose picture is still to come are those of the one
  // before it, whose picture is the one shown.
  const placed = createMemo<PlacedMarks | undefined>((before) => {
    const made = editor();
    const current = geometry();
    const selection = made?.handle.selection();
    if (made === undefined || selection === undefined) {
      return undefined;
    }
    if (current === undefined) {
      return before?.editor === made ? before : undefined;
    }
    const { anchor, head } = selection;
    return {
      editor: made,
      bounds: current.bounds,
      selectionRects: selectionRects(current, anchor, head),
      caret: caretAt(current, head),
    };
  });
  const isCaretOn = createBlink(() => {
    const made = editor();
    const selection = made?.handle.selection();
    return made?.hasFocus() && selection?.anchor === selection?.head
      ? selection
      : undefined;
  });

  function marks(): TextMarks | undefined {
    const last = placed();
    const isOn = isCaretOn();
    return last && {
      bounds: last.bounds,
      selectionRects: last.selectionRects,
      caret: isOn ? last.caret : undefined,
    };
  }

  function start(target: ItemTarget, point?: Pt): void {
    const geometry = point && geometryOf(target);
    startsAt = point === undefined || geometry === undefined ? undefined : {
      target,
      text: normalizeLineBreaks(geometry.source),
      offset: normalizeLineBreaks(
        geometry.source.slice(0, offsetAt(geometry, point.x, point.y)),
      ).length,
    };
    props.onEditingChange?.(target);
  }

  // What is still being composed is reported as typed text before the consumer
  // leaves the target.
  function end(by: FocusedBy): void {
    endedBy = by;
    editor()?.settle();
    props.onEditingChange?.(undefined);
  }

  function holds(point: Pt | undefined): boolean {
    const bounds = placed()?.bounds;
    const frame = surface().shown()?.frame;
    const sizing = surface().canvasSizing();
    return point !== undefined && bounds !== undefined &&
      frame !== undefined && sizing !== undefined &&
      getEditedTextRcd(bounds, frame.w / sizing.displayedWidthPx)
        .contains(point.x, point.y);
  }

  function press(point: Pt | undefined, event: PointerEvent): boolean {
    startsAt = undefined;
    pressedPointer = event.pointerId;
    const isHeld = holds(point);
    if (edited() !== undefined && !isHeld) {
      end("press");
    }
    return isHeld;
  }

  function countPress(point: Pt | undefined, event: MouseEvent): boolean {
    const made = editor();
    if (made === undefined) {
      return false;
    }
    made.handle.focus();
    if (point !== undefined && holds(point) && isPrimaryPress(event)) {
      made.press(point, event.detail, event.shiftKey);
      // A touch is pressed for the mouse once it is over, so it drags nothing.
      if (pressedPointer !== undefined) {
        surface().setPointerCapture(pressedPointer);
        setSelectingPointer(pressedPointer);
      }
    }
    return true;
  }

  function dragTo(point: Pt | undefined): void {
    if (point !== undefined && selectingPointer() !== undefined) {
      editor()?.dragTo(point);
    }
  }

  function letGo(): void {
    const pointerId = selectingPointer();
    pressedPointer = undefined;
    if (pointerId !== undefined) {
      surface().releasePointerCapture(pointerId);
      setSelectingPointer(undefined);
    }
  }

  // The editor hears a key first, and prevents the default of each it acts on by
  // itself. One that ended the edit was the editor's too.
  function takesKey(event: KeyboardEvent): boolean {
    const isInEditor = editor()?.isActive() ?? false;
    return event.defaultPrevented || (isInEditor && isTextKey(event));
  }

  // At the caret, or at the frame's edge nearest a caret past it.
  function CaretPoint(p: { editor: TextEditor }): JSX.Element {
    let point!: HTMLDivElement;
    const place = (at: "x" | "top", extent: "w" | "h"): string => {
      const caret = placed()?.caret;
      const frame = surface().shown()?.frame;
      const share = caret && frame ? caret[at] / frame[extent] : 0;
      return `clamp(0px, ${100 * share}%, 100% - 1px)`;
    };
    // The canvas reports the presses on it, so what ends an edit here is a press
    // outside the frame box, on nothing that acts on the edit.
    const pressOutside = ({ target }: PointerEvent): void => {
      const isOutside = target instanceof Element &&
        !point.parentElement?.contains(target) &&
        target.closest(`[${KEEPS_EDITING_ATTRIBUTE}]`) === null;
      if (isOutside) {
        end("press");
      }
    };
    onMount(() => {
      p.editor.handle.focus();
      document.addEventListener("pointerdown", pressOutside, true);
      onCleanup(() =>
        document.removeEventListener("pointerdown", pressOutside, true)
      );
    });
    return (
      <div
        ref={point}
        class="pointer-events-none absolute h-px w-px select-text overflow-hidden opacity-0"
        style={{ left: place("x", "w"), top: place("top", "h") }}
      >
        {p.editor.dom}
      </div>
    );
  }

  function EditorElement(): JSX.Element {
    return (
      <Show when={editor()} keyed>
        {(made) => <CaretPoint editor={made} />}
      </Show>
    );
  }

  return {
    target: () => edited()?.target,
    drawnTexts,
    marks,
    picture,
    geometryOf,
    canEdit: (target) => {
      const drawn = getDrawnText(target, state().left);
      return drawn !== undefined && isAllowed(target) && canAddress(drawn);
    },
    start,
    end,
    holds,
    press,
    countPress,
    isSelecting: () => selectingPointer() !== undefined,
    dragTo,
    letGo,
    takesKey,
    EditorElement,
  };
}

type EditedText = {
  target: ItemTarget;
  isMarkdown: boolean;
  // Those of its binding.
  extensions: Extension[] | undefined;
  // The editor's document, its line breaks "\n".
  source: Accessor<string>;
  setSource: (source: string) => void;
};

type EditingState = {
  // The inputs the texts are drawn over.
  over: unknown;
  // The texts of the edits that have ended, none of the target being edited.
  left: DrawnText[];
  edited: EditedText | undefined;
};

type PlacedMarks = TextMarks & { editor: TextEditor };

// The texts measured of one picture, by the key of the target each is of, with
// what is drawn of it.
type MeasuredTexts = {
  on: unknown;
  texts: Map<string, { text: string; geometry: TextGeometry }>;
};

const PRIMARY_BUTTON = 0;
const CARET_ON_MS = 600;
const CARET_OFF_MS = 500;

// Drawn for a plain text that draws nothing, so that its line stands and the
// caret on it.
const ZERO_WIDTH_SPACE = "\u200b";

// A markdown that no edit addresses is not edited in place.
function canAddress({ text, isMarkdown }: HeldText): boolean {
  return !isMarkdown || mapMarkdownSource(text).editable;
}

function createEditedText(
  { item, part }: ItemTarget,
  { text, isMarkdown }: HeldText,
  binding: HolderTextBinding | undefined,
): EditedText {
  const [source, setSource] = createSignal(
    normalizeLineBreaks(binding?.text ?? text),
  );
  return {
    target: { item, part },
    isMarkdown,
    extensions: binding?.extensions,
    source,
    setSource,
  };
}

function drawEditedText(
  { target, isMarkdown, source }: EditedText,
): DrawnText {
  const text = source();
  const drawsNothing = !isMarkdown && text.trim() === "";
  return { target, text: drawsNothing ? ZERO_WIDTH_SPACE : text };
}

// Whether a caret is on in its blink, which starts at each change of the
// selection it stands for. Off while there is none.
function createBlink(selection: Accessor<unknown>): Accessor<boolean> {
  const [isOn, setIsOn] = createSignal(false);
  createEffect(on(selection, (current) => {
    if (current === undefined) {
      setIsOn(false);
      return;
    }
    let timer: ReturnType<typeof setTimeout> | undefined;
    const turn = (on: boolean) => {
      setIsOn(on);
      timer = setTimeout(() => turn(!on), on ? CARET_ON_MS : CARET_OFF_MS);
    };
    turn(true);
    onCleanup(() => clearTimeout(timer));
  }));
  return isOn;
}

// On a Mac a primary press with Control asks for a context menu.
function isPrimaryPress({ button, ctrlKey }: MouseEvent): boolean {
  return button === PRIMARY_BUTTON &&
    !(ctrlKey && /Mac/.test(navigator.platform));
}

function isSameTarget(
  a: ItemTarget | undefined,
  b: ItemTarget | undefined,
): boolean {
  return a === undefined || b === undefined ? a === b : isSameItemTarget(a, b);
}

function isSameDrawn(a: DrawnText[], b: DrawnText[]): boolean {
  return a.length === b.length &&
    a.every(({ target, text }, i) =>
      text === b[i].text && isSameItemTarget(target, b[i].target)
    );
}
