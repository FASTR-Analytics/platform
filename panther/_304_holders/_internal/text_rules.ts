// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  deleteMarkdownBackward,
  deleteMarkdownForward,
  findClusterBreak,
  insertMarkdownText,
  mapMarkdownSource,
  markdownSelectedText,
  markdownWordAt,
} from "../deps.ts";
import type {
  MarkdownEdit,
  MarkdownSelection,
  MarkdownTypingStyle,
} from "../deps.ts";

// How a text is edited and what its source draws, as pure functions of the
// source. A plain text's edits and selections have a markdown's forms.
export type TextRules = {
  // Typed or pasted text in place of the selection, and "" to delete it.
  insert: (
    source: string,
    selection: MarkdownSelection,
    text: string,
    typingStyle: MarkdownTypingStyle,
  ) => MarkdownEdit | undefined;
  deleteBackward: EditRule;
  deleteForward: EditRule;
  getSelectedText: (source: string, selection: MarkdownSelection) => string;
  // In source order, a text's last char followed by a break.
  getDrawnChars: (source: string) => DrawnChar[];
  // The word an offset is in or beside, its start the anchor.
  getWordAt: SpanRule;
  // The whole of the text an offset is in: of a markdown, the paragraph, the
  // heading or the item.
  getTextAt: SpanRule;
};

export type EditRule = (
  source: string,
  selection: MarkdownSelection,
) => MarkdownEdit | undefined;

export type SpanRule = (
  source: string,
  offset: number,
) => MarkdownSelection | undefined;

export type DrawnChar = { char: string; from: number };

export const MARKDOWN_RULES: TextRules = {
  insert: (source, selection, text, typingStyle) =>
    insertMarkdownText(mapMarkdownSource(source), selection, text, typingStyle),
  deleteBackward: (source, selection) =>
    deleteMarkdownBackward(mapMarkdownSource(source), selection),
  deleteForward: (source, selection) =>
    deleteMarkdownForward(mapMarkdownSource(source), selection),
  getSelectedText: (source, selection) =>
    markdownSelectedText(mapMarkdownSource(source), selection),
  getDrawnChars: (source) =>
    mapMarkdownSource(source).texts.flatMap(({ chars, to }) => [
      ...chars,
      { char: "\n", from: to },
    ]),
  getWordAt: (source, offset) =>
    markdownWordAt(mapMarkdownSource(source), offset),
  getTextAt: (source, offset) => {
    const text = mapMarkdownSource(source).texts.find(({ from, to }) =>
      from <= offset && offset <= to
    );
    return text && { anchor: text.from, head: text.to };
  },
};

export const PLAIN_RULES: TextRules = {
  insert: (_source, selection, text) =>
    replacePlain(selection, normalizeLineBreaks(text)),
  deleteBackward: (source, { anchor, head }) =>
    replacePlain({
      anchor: anchor === head ? findClusterBreak(source, head, false) : anchor,
      head,
    }, ""),
  deleteForward: (source, { anchor, head }) =>
    replacePlain({
      anchor,
      head: anchor === head ? findClusterBreak(source, head) : head,
    }, ""),
  getSelectedText: (source, { anchor, head }) =>
    source.slice(Math.min(anchor, head), Math.max(anchor, head)),
  getDrawnChars: (source) =>
    Array.from(
      source.matchAll(/./gsu),
      ({ 0: char, index }) => ({ char, from: index }),
    ),
  getWordAt: (source, offset) => {
    const before = source.slice(0, offset).match(/\S*$/)?.[0] ?? "";
    const after = source.slice(offset).match(/^\S*/)?.[0] ?? "";
    return { anchor: offset - before.length, head: offset + after.length };
  },
  getTextAt: (source) => ({ anchor: 0, head: source.length }),
};

// An editor's document has one kind of line break.
export function normalizeLineBreaks(text: string): string {
  return text.replace(/\r\n?/g, "\n");
}

// Where an offset of a text is in the text it has become, by what is still the
// same before it, or after it.
export function carryOffset(
  offset: number,
  before: string,
  after: string,
): number {
  if (after.startsWith(before.slice(0, offset))) {
    return offset;
  }
  const rest = before.slice(offset);
  return after.endsWith(rest)
    ? after.length - rest.length
    : Math.min(offset, after.length);
}

// The start of the word before an offset, or of the word after the one it is
// in; past the last word, the source's end, and before the first, the offset.
export function stepWord(
  chars: DrawnChar[],
  offset: number,
  direction: -1 | 1,
  sourceEnd: number,
): number {
  const isInWord = ({ char }: DrawnChar) => !/\s/.test(char);
  if (direction === -1) {
    const before = chars.filter(({ from }) => from < offset);
    const wordEnd = before.findLastIndex(isInWord);
    const gap = before.slice(0, wordEnd + 1)
      .findLastIndex((char) => !isInWord(char));
    return wordEnd === -1 ? offset : before[gap + 1].from;
  }
  const after = chars.filter(({ from }) => from >= offset);
  const gap = after.findIndex((char) => !isInWord(char));
  const next = gap === -1 ? undefined : after.slice(gap).find(isInWord);
  return next?.from ?? sourceEnd;
}

function replacePlain(
  { anchor, head }: MarkdownSelection,
  insert: string,
): MarkdownEdit | undefined {
  const from = Math.min(anchor, head);
  const to = Math.max(anchor, head);
  const caret = from + insert.length;
  return from === to && insert === "" ? undefined : {
    changes: [{ from, to, insert }],
    selection: { anchor: caret, head: caret },
  };
}
