// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { type DrawnPlace, toDrawnPlace } from "./_internal/drawn_texts.ts";
import {
  finishEdit,
  type MadeEdit,
  toCaret,
  toEdit,
} from "./_internal/finish_edit.ts";
import { makeMarker } from "./_internal/make_marker.ts";
import {
  isItem,
  lineIndexAt,
  type MarkedSource,
  type MarkedText,
  readLineEnd,
  readMarkedSource,
  startsBlock,
} from "./_internal/marked_source.ts";
import { breakLine, openLine } from "./_internal/open_line.ts";
import { replaceText } from "./_internal/replace_text.ts";
import { restyleText } from "./_internal/restyle_text.ts";
import { applyChanges } from "./_internal/source_changes.ts";
import { takeOffMarker } from "./_internal/take_off_marker.ts";
import {
  holdsUndrawn,
  takeOutBetween,
  takeOutLinesAfter,
  takeOutLinesBefore,
  takeOutRulesAfter,
  takeOutRulesBefore,
  takeOutUndrawn,
} from "./_internal/take_out_lines.ts";
import {
  countTrimmedSpaces,
  findTextPlace,
  readRange,
  readTextRange,
  type SourceRange,
  type TextPlace,
  toEndPlace,
  toStartPlace,
} from "./_internal/text_places.ts";
import { toTypedChars } from "./_internal/write_chars.ts";
import { PLAIN_STYLE } from "./_internal/written_chars.ts";
import { markdownSelectionHasStyle, markdownWordAt } from "./edit_readers.ts";
import { countMarkdownImages } from "./find_undrawable.ts";
import { mapMarkdownSource, type MarkdownSourceMap } from "./source_map.ts";
import type {
  MarkdownEdit,
  MarkdownSelection,
  MarkdownTypingStyle,
} from "./types.ts";

export function insertMarkdownText(
  map: MarkdownSourceMap,
  selection: MarkdownSelection,
  text: string,
  typingStyle?: MarkdownTypingStyle,
): MarkdownEdit | undefined {
  const typed = text.replace(/\r\n?/g, "\n");
  if (typed === "") {
    return deleteMarkdownSelection(map, selection);
  }
  const edit = typeMarker(map, selection, typed) ??
    typeText(map, selection, typed, typingStyle) ??
    replaceInTwo(map, selection, typed, typingStyle) ??
    writeAsTyped(map, selection, typed);
  return ifChanged(selection, edit);
}

export function deleteMarkdownSelection(
  map: MarkdownSourceMap,
  selection: MarkdownSelection,
): MarkdownEdit | undefined {
  const edit = makeEdit(map, selection, (marks, { from, to }) => {
    if (from === to) {
      return undefined;
    }
    const { texts, blocks } = marks;
    const starts = [texts.at(0), blocks.at(0)?.markers[0]].flatMap((first) =>
      first ? [first.from] : []
    );
    if (from <= Math.min(...starts) && to >= (texts.at(-1)?.to ?? 0)) {
      return {
        written: [{ source: "" }],
        drawn: { texts: [], selection: { blankLine: 0 } },
      };
    }
    const range = readTextRange(marks, { from, to });
    const isEmpty = range === undefined ||
      range.start.text === range.end.text &&
        range.start.char === range.end.char;
    return isEmpty
      ? takeOutBetween(marks, { from, to })
      : replaceText(marks, range, "");
  });
  return ifChanged(selection, edit);
}

// Backspace.
export function deleteMarkdownBackward(
  map: MarkdownSourceMap,
  selection: MarkdownSelection,
): MarkdownEdit | undefined {
  if (selection.anchor !== selection.head) {
    return deleteMarkdownSelection(map, selection);
  }
  const edit = makeEdit(map, selection, (marks, { from }) => {
    const place = findTextPlace(marks, from);
    if (place === undefined) {
      const line = lineIndexAt(marks.lines, from);
      const item = findItemOn(marks, line);
      return item === undefined
        ? takeOutLinesBefore(marks, line)
        : item.isBare
        ? takeOffMarker(marks, item.text, item.depth)
        : takeOutUndrawn(marks, line);
    }
    const { text: index, char, offset } = place;
    if (countTrimmedSpaces(marks, place) > 0) {
      return takeOutBetween(marks, { from: offset - 1, to: offset });
    }
    const text = marks.texts[index];
    if (char > 0) {
      const { from } = text.chars[char - 1];
      const start = { text: index, char: char - 1, offset: from };
      return replaceText(marks, { start, end: place }, "");
    }
    if (isUndrawn(text)) {
      return replaceText(marks, { start: place, end: place }, "");
    }
    const innermost = text.marked.at(-1);
    if (innermost && (!isItem(innermost) || startsBlock(text))) {
      return takeOffMarker(marks, index, text.marked.length - 1);
    }
    if (index === 0) {
      return takeOutRulesBefore(marks, index);
    }
    const start = toEndPlace(marks, index - 1);
    return replaceText(marks, { start, end: place }, "");
  });
  return ifChanged(selection, edit);
}

// Delete.
export function deleteMarkdownForward(
  map: MarkdownSourceMap,
  selection: MarkdownSelection,
): MarkdownEdit | undefined {
  if (selection.anchor !== selection.head) {
    return deleteMarkdownSelection(map, selection);
  }
  const edit = makeEdit(map, selection, (marks, { from }) => {
    const { texts, lines } = marks;
    const start = findTextPlace(marks, from);
    if (start === undefined) {
      const line = lineIndexAt(lines, from);
      return findItemOn(marks, line)?.isBare
        ? fillItem(marks, from)
        : takeOutLinesAfter(marks, line);
    }
    const { text: index, char } = start;
    const { chars, lastLine } = texts[index];
    if (char < chars.length) {
      const end = { text: index, char: char + 1, offset: chars[char].to };
      return replaceText(marks, { start, end }, "");
    }
    if (isUndrawn(texts[index])) {
      return replaceText(marks, { start, end: start }, "");
    }
    if (index < texts.length - 1) {
      const end = toStartPlace(marks, index + 1);
      return replaceText(marks, { start, end }, "");
    }
    const place = toDrawnPlace(index, chars);
    return takeOutRulesAfter(marks, lastLine, { anchor: place, head: place });
  });
  return ifChanged(selection, edit);
}

// At a caret, the word it is in or before is restyled, and it stays a caret.
export function toggleMarkdownStyle(
  map: MarkdownSourceMap,
  selection: MarkdownSelection,
  style: "bold" | "italic",
): MarkdownEdit | undefined {
  const { anchor, head } = selection;
  const isCaret = anchor === head;
  const restyled = isCaret ? markdownWordAt(map, anchor) : selection;
  if (restyled === undefined || (isCaret && anchor >= restyled.head)) {
    return undefined;
  }
  const isOn = markdownSelectionHasStyle(map, restyled, style);
  const edit = makeEdit(map, restyled, (marks, { from, to }) => {
    const range = readTextRange(marks, { from, to });
    if (range === undefined) {
      return undefined;
    }
    const toPlace = ({ text, char }: TextPlace) =>
      toDrawnPlace(text, marks.texts[text].chars.slice(0, char));
    const caret = isCaret ? findTextPlace(marks, anchor) : undefined;
    const start: DrawnPlace = caret
      ? toPlace(caret)
      : { ...toPlace(range.start), side: "before" };
    const end = toPlace(caret ?? range.end);
    return restyleText(
      marks,
      range,
      { [style]: !isOn },
      anchor <= head
        ? { anchor: start, head: end }
        : { anchor: end, head: start },
    );
  });
  return ifChanged(selection, edit);
}

function makeEdit(
  map: MarkdownSourceMap,
  selection: MarkdownSelection,
  make: (marks: MarkedSource, range: SourceRange) => MadeEdit | undefined,
): MarkdownEdit | undefined {
  if (!map.editable) {
    return undefined;
  }
  const marks = readMarkedSource(map);
  const made = make(marks, readRange(marks, selection));
  return made && finishEdit(map.source, made);
}

function ifChanged(
  { anchor, head }: MarkdownSelection,
  edit: MarkdownEdit | undefined,
): MarkdownEdit | undefined {
  const isSame = edit?.changes.length === 0 &&
    edit.selection.anchor === anchor && edit.selection.head === head;
  return isSame ? undefined : edit;
}

// A space typed after an escaped marker makes it one.
function typeMarker(
  map: MarkdownSourceMap,
  selection: MarkdownSelection,
  typed: string,
): MarkdownEdit | undefined {
  if (typed !== " " || selection.anchor !== selection.head) {
    return undefined;
  }
  return makeEdit(map, selection, (marks, { from }) => {
    const place = findTextPlace(marks, from);
    return place && makeMarker(marks, place);
  });
}

function typeText(
  map: MarkdownSourceMap,
  selection: MarkdownSelection,
  typed: string,
  typingStyle?: MarkdownTypingStyle,
): MarkdownEdit | undefined {
  return makeEdit(map, selection, (marks, { from, to }) => {
    const range = readTextRange(marks, { from, to });
    if (range) {
      return replaceText(marks, range, typed, typingStyle);
    }
    if (/^\n+$/.test(typed)) {
      return breakLine(marks, from, typed);
    }
    const opened = openLine(marks, from);
    return opened &&
      replaceText(opened.marks, opened.range, typed, typingStyle);
  });
}

// The selection deleted, and then the text typed at the caret that leaves.
function replaceInTwo(
  map: MarkdownSourceMap,
  selection: MarkdownSelection,
  typed: string,
  typingStyle?: MarkdownTypingStyle,
): MarkdownEdit | undefined {
  const deleted = deleteMarkdownSelection(map, selection);
  if (deleted === undefined) {
    return undefined;
  }
  const left = applyChanges(map.source, deleted.changes);
  const edit = insertMarkdownText(
    mapMarkdownSource(left),
    deleted.selection,
    typed,
    typingStyle,
  );
  return edit &&
    toEdit(map.source, applyChanges(left, edit.changes), edit.selection);
}

// Where no source draws typed text in its style, it is written as it was typed,
// so that typing is never lost, but where it would make a table or an image.
function writeAsTyped(
  map: MarkdownSourceMap,
  selection: MarkdownSelection,
  typed: string,
): MarkdownEdit | undefined {
  if (!map.editable || typed.trim() === "") {
    return undefined;
  }
  const { source } = map;
  const { from, to } = readRange(readMarkedSource(map), selection);
  const insert = toTypedChars(typed, { style: PLAIN_STYLE }, {
    lineBreak: readLineEnd(source),
    before: "",
    after: "",
    isMarkerPlace: true,
  }).map(({ source }) => source).join("");
  const next = source.slice(0, from) + insert + source.slice(to);
  return mapMarkdownSource(next).editable &&
      countMarkdownImages(next) <= countMarkdownImages(source)
    ? toEdit(source, next, toCaret(from + insert.length))
    : undefined;
}

// Whether a text writes something and draws no char, as an image does.
function isUndrawn({ chars, from, to }: MarkedText): boolean {
  return chars.length === 0 && from < to;
}

// The innermost item whose marker is on a line that no text is on and which holds
// texts on the lines after it, and the first of those. It is bare where the line
// holds no rule either.
function findItemOn(
  marks: MarkedSource,
  line: number,
): { text: number; depth: number; isBare: boolean } | undefined {
  const depths = marks.texts.map(({ marked }) =>
    marked.findLastIndex((block) =>
      isItem(block) && block.markers[0].firstLine === line
    )
  );
  const text = depths.findIndex((depth) => depth !== -1);
  return text === -1
    ? undefined
    : { text, depth: depths[text], isBare: !holdsUndrawn(marks, line) };
}

// The first text of an item brought up to its marker's line.
function fillItem(marks: MarkedSource, offset: number): MadeEdit | undefined {
  const opened = openLine(marks, offset);
  if (opened === undefined) {
    return undefined;
  }
  const { start } = opened.range;
  const end = toStartPlace(opened.marks, start.text + 1);
  return replaceText(opened.marks, { start, end }, "");
}
