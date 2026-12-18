// The block markers of a slide text block's source lines: what the slide
// toolbar's list, heading and quote commands, and Enter and Tab on a list item,
// read and write.
//
// A list or heading marker on a quoted line follows the line's quote markers
// (`> - a`, `> # a`). Written before them, it puts the quote inside the item
// (`- > a`) or turns the quote markers into heading text (`# > a`).

import { slideQuotePrefix, type SlideTextEdit } from "./slide_text_offsets.ts";

/** The list, heading and quote a source line opens with. */
export type SlideLineMarks = {
  list?: "bullet" | "numbered";
  headingLevel: number;
  quote: boolean;
};

/** What a line command acts on: the lines from `from` to `to`, or the line
 *  holding `head`. */
export type SlideTextSelection = { from: number; to: number; head: number };

/** A line command's changes, against the source as it was, and the caret in
 *  the new source when the command places it. */
export type SlideLineEdit = { changes: SlideTextEdit[]; caret?: number };

type SourceLine = {
  from: number;
  text: string;
  /** The quote markers it opens with. */
  quote: string;
  /** The rest, where a list or heading marker starts. */
  body: string;
};

const INDENT = /^\s*/;
const LIST_MARKER = /^\s*([-*+]|\d+[.)])\s+/;
const BULLET_MARKER = /^\s*[-*+]\s+/;
const NUMBER_MARKER = /^\s*\d+[.)]\s+/;
const HEADING_MARKER = /^\s*(#{1,6})\s+/;
const OUTER_QUOTE_MARKER = /^([ \t]*)>[ \t]?/;

/** The list, heading and quote of a source line. */
export function slideLineMarks(line: string): SlideLineMarks {
  const { quote, body } = sourceLine(line, 0);
  const list = LIST_MARKER.exec(body);
  const heading = HEADING_MARKER.exec(body);
  return {
    list: list ? (/\d/.test(list[1]) ? "numbered" : "bullet") : undefined,
    headingLevel: heading ? heading[1].length : 0,
    quote: quote !== "",
  };
}

/** Bullets or numbers on every non-blank line of the selection, or off when
 *  all have that kind. With every line blank, an item starts at the end of
 *  the caret's line and the caret goes after its marker, like a word
 *  processor: the empty item draws through slideRenderMarkdown's placeholder.
 *  Numbers count from 1 in each list, and a line at another quote depth
 *  starts another list. */
export function slideToggleList(
  text: string,
  sel: SlideTextSelection,
  ordered: boolean,
): SlideLineEdit {
  const lines = selectedLines(text, sel).filter((l) => l.body.trim());
  if (lines.length === 0) {
    const l = sourceLine(text, lineStart(text, sel.head));
    const at = l.from + l.text.length;
    const insert = ordered ? "1. " : "- ";
    return {
      changes: [{ from: at, to: at, insert }],
      caret: at + insert.length,
    };
  }
  const own = ordered ? NUMBER_MARKER : BULLET_MARKER;
  if (lines.every((l) => own.test(l.body))) {
    return edit(
      text,
      lines.map((l) => ({ ...markerSpan(l, LIST_MARKER), insert: "" })),
    );
  }
  const changes: SlideTextEdit[] = [];
  let n = 0;
  let depth = -1;
  for (const l of lines) {
    const d = l.quote.split(">").length - 1;
    n = d === depth ? n + 1 : 1;
    depth = d;
    changes.push({
      ...markerSpan(l, LIST_MARKER),
      insert: ordered ? `${n}. ` : "- ",
    });
  }
  return edit(text, changes);
}

/** Every non-blank line of the selection becomes a heading of `level`, or
 *  normal text at 0: the report toolbar's text-style box, for slides. */
export function slideSetHeadingLevel(
  text: string,
  sel: SlideTextSelection,
  level: number,
): SlideLineEdit {
  const insert = level > 0 ? `${"#".repeat(level)} ` : "";
  return edit(
    text,
    selectedLines(text, sel)
      .filter((l) => l.body.trim())
      .map((l) => ({ ...markerSpan(l, HEADING_MARKER), insert })),
  );
}

/** A quote level on every non-blank line of the selection, or the outer one
 *  off when all are quoted. */
export function slideToggleQuote(
  text: string,
  sel: SlideTextSelection,
): SlideLineEdit {
  const lines = selectedLines(text, sel).filter((l) => l.text.trim());
  const allOn = lines.length > 0 && lines.every((l) => l.quote !== "");
  return edit(
    text,
    lines.map((l) => {
      if (allOn) {
        const q = OUTER_QUOTE_MARKER.exec(l.text)!;
        return {
          from: l.from + q[1].length,
          to: l.from + q[0].length,
          insert: "",
        };
      }
      const at = l.from + INDENT.exec(l.text)![0].length;
      return { from: at, to: at, insert: "> " };
    }),
  );
}

/** Tab nests the caret's list item one level deeper; Shift-Tab takes back up
 *  to two spaces of its indentation. A line holding no item is left as is. */
export function slideIndentList(
  text: string,
  sel: SlideTextSelection,
  out: boolean,
): SlideLineEdit {
  const l = sourceLine(text, lineStart(text, sel.head));
  if (!LIST_MARKER.test(l.body)) return { changes: [] };
  const at = l.from + l.quote.length;
  return edit(text, [
    out
      ? {
        from: at,
        to: at + (/^ {1,2}/.exec(l.body)?.[0].length ?? 0),
        insert: "",
      }
      : { from: at, to: at, insert: "  " },
  ]);
}

function lineStart(text: string, at: number): number {
  return at > 0 ? text.lastIndexOf("\n", at - 1) + 1 : 0;
}

function sourceLine(text: string, from: number): SourceLine {
  const end = text.indexOf("\n", from);
  const line = end < 0 ? text.slice(from) : text.slice(from, end);
  const quote = slideQuotePrefix(line);
  return { from, text: line, quote, body: line.slice(quote.length) };
}

function selectedLines(text: string, sel: SlideTextSelection): SourceLine[] {
  const lines: SourceLine[] = [];
  for (let from = lineStart(text, sel.from); from <= sel.to;) {
    const l = sourceLine(text, from);
    lines.push(l);
    from += l.text.length + 1;
  }
  return lines;
}

/** Where a line's `marker` sits: from the end of the indentation after its
 *  quote markers to the marker's end, empty there when it has none. */
function markerSpan(
  l: SourceLine,
  marker: RegExp,
): { from: number; to: number } {
  const at = l.from + l.quote.length;
  const lead = INDENT.exec(l.body)![0].length;
  return {
    from: at + lead,
    to: at + (marker.exec(l.body)?.[0].length ?? lead),
  };
}

function edit(text: string, changes: SlideTextEdit[]): SlideLineEdit {
  return {
    changes: changes.filter((c) => text.slice(c.from, c.to) !== c.insert),
  };
}
