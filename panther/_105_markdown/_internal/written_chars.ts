// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type { MarkdownCharStyle, MarkdownTextChar } from "../source_map.ts";
import { isSpace } from "./drawn_texts.ts";
import {
  type MarkedSource,
  type MarkedText,
  writtenStart,
} from "./marked_source.ts";

export type StyledChar = {
  char: string;
  style: MarkdownCharStyle;
  link?: WrittenLink;
};

// A char of a text and the source that writes it, which for a line's end holds
// what the next line starts with.
export type WrittenChar = StyledChar & {
  source: string;
  // Where it is written already.
  place?: { from: number; to: number };
  // What is written between it and the char before it and draws nothing, such as
  // a tag, where the two are in one style.
  undrawnBefore?: string;
  // Set on the end of a line that no char is on, though something that draws
  // nothing is, such as an image or the backslash of a break.
  isUndrawnLine?: boolean;
};

// Each char of a link holds the one object, so two links to one url stay two.
export type WrittenLink = {
  url: string;
  // How many chars it has, and what its author wrote around them.
  length: number;
  open: string;
  close?: string;
};

export type WrittenLine = {
  chars: WrittenChar[];
  // Its first char's index, and the index after its last.
  from: number;
  to: number;
  isBlank: boolean;
};

export type CharPart = { from: number; to: number };

export const PLAIN_STYLE: MarkdownCharStyle = {
  bold: false,
  italic: false,
  code: false,
};

export function isStyled({ style, link }: StyledChar): boolean {
  return style.bold || style.italic || style.code || link !== undefined;
}

export function isSameEmphasis(
  a: MarkdownCharStyle,
  b: MarkdownCharStyle,
): boolean {
  return a.bold === b.bold && a.italic === b.italic && a.code === b.code;
}

// A break that ends a line of the source, which a `<br>` does not.
export function isLineEnd({ char, source }: WrittenChar): boolean {
  return char === "\n" && !source.startsWith("<");
}

// Whether a line of these chars alone is a blank line of the source.
export function isBlank(line: WrittenChar[]): boolean {
  return line.every(({ char, source, style }) =>
    isSpace(char) && !style.code && /^[ \t]*$/.test(source)
  );
}

export function splitLines(chars: WrittenChar[]): WrittenLine[] {
  const ends = chars.flatMap((char, i) => isLineEnd(char) ? [i] : []);
  return [...ends, chars.length].map((to, i) => {
    const from = i === 0 ? 0 : ends[i - 1] + 1;
    const line = chars.slice(from, to);
    return {
      chars: line,
      from,
      to,
      isBlank: isBlank(line) && !chars[to]?.isUndrawnLine,
    };
  });
}

export function toDrawnString(chars: StyledChar[]): string {
  return chars.map(({ char }) => char).join("");
}

export function readWrittenChars(
  { source }: MarkedSource,
  { chars, to: textEnd }: MarkedText,
): WrittenChar[] {
  const isEnd = (i: number) =>
    chars[i].char === "\n" && source[chars[i].to - 1] !== ">";
  // A `>` that the next line draws is no quote's.
  const lineStarts = chars.map(({ to }, i) =>
    isEnd(i)
      ? /^[ \t>]*/.exec(source.slice(to, chars[i + 1]?.from ?? textEnd))![0]
      : ""
  );
  // A backslash that breaks a line is no part of its end, which breaks it alone.
  const starts = chars.map(({ char, from }, i) =>
    char === "\n" ? from : writtenStart(source, chars, i)
  );
  const endOf = (i: number) => chars[i].to + lineStarts[i].length;
  const readAfter = (i: number) =>
    source.slice(endOf(i), starts[i + 1] ?? textEnd);
  const links = readLinks(source, chars, starts, readAfter);
  return chars.map(({ char, to, style }, i): WrittenChar => {
    const link = links[i];
    const before = chars[i - 1];
    if (before && to <= before.to) {
      // Another char of the same entity, or of the same decoded url.
      return { char, style, link, source: "", place: { from: to, to } };
    }
    const isAlike = before && before.char !== "\n" && link === links[i - 1] &&
      isSameEmphasis(before.style, style);
    return {
      char,
      style,
      link,
      source: source.slice(starts[i], endOf(i)),
      place: { from: starts[i], to: endOf(i) },
      undrawnBefore: isAlike ? readAfter(i - 1) : undefined,
      isUndrawnLine: isEnd(i) && (i === 0 || isEnd(i - 1)),
    };
  });
}

// Where the char at `index` starts in the source, with the markers before it if
// it has any or the backslash before a break, and where the one before `index`
// ends, with the markers after it.
export function partStart(
  chars: WrittenChar[],
  index: number,
  textStart: number,
): number {
  return isStyled(chars[index]) || isLineEnd(chars[index])
    ? chars[index - 1]?.place?.to ?? textStart
    : chars[index].place!.from;
}

export function partEnd(
  chars: WrittenChar[],
  index: number,
  textEnd: number,
): number {
  return isStyled(chars[index - 1])
    ? chars[index]?.place?.from ?? textEnd
    : chars[index - 1].place!.to;
}

// Whether every char of a run in one emphasis, code or link is in a part.
export function losesRun(
  chars: WrittenChar[],
  { from, to }: CharPart,
): boolean {
  const goesOn = (i: number) =>
    i > 0 && i < chars.length && chars[i].link === chars[i - 1].link &&
    isSameEmphasis(chars[i].style, chars[i - 1].style);
  const starts = chars.flatMap((char, i) =>
    i >= from && i < to && isStyled(char) && !goesOn(i) ? [i] : []
  );
  return starts.some((start) => {
    const end = chars.findIndex((_, i) => i > start && !goesOn(i));
    return (end === -1 ? chars.length : end) <= to;
  });
}

function readLinks(
  source: string,
  chars: MarkdownTextChar[],
  starts: number[],
  readAfter: (index: number) => string,
): (WrittenLink | undefined)[] {
  const goesOn = (i: number) =>
    chars[i].style.link !== undefined &&
    chars[i + 1]?.style.link?.url === chars[i].style.link.url &&
    !/[\]>]/.test(readAfter(i));
  const links: (WrittenLink | undefined)[] = [];
  while (links.length < chars.length) {
    const first = links.length;
    let last = first;
    while (goesOn(last)) {
      last++;
    }
    const length = last - first + 1;
    const { link } = chars[first].style;
    const after = readAfter(last);
    const isAutolink = source[starts[first] - 1] === "<" &&
      after.startsWith(">");
    const written = link && {
      url: link.url,
      length,
      open: isAutolink ? "<" : "[",
      close: isAutolink ? ">" : readLinkClose(after),
    };
    links.push(...Array.from({ length }, () => written));
  }
  return links;
}

// From the `]` that ends a link's text to the end of its destination. What
// follows it before the next char opens or closes something else.
function readLinkClose(after: string): string | undefined {
  const start = after.indexOf("]");
  return start === -1 ? undefined : after.slice(start).replace(/[*_`[<]+$/, "");
}
