// The block markers of a slide text block's source lines: what the slide
// toolbar's list, heading and quote commands, and Enter and Tab on a list item,
// read and write.
//
// A list or heading marker on a quoted line follows the line's quote markers
// (`> - a`, `> # a`). Written before them, it puts the quote inside the item
// (`- > a`) or turns the quote markers into heading text (`# > a`).
//
// The list commands read the lists as markdown-it reads the drawn text. When
// an item's marker changes, the lines inside the item move with its text, so
// its nested lists stay nested. Every ordered list a command changes numbers
// on from its first item. An item a command numbers or moves, and the first
// item an ordered list keeps after ones that leave or move, are written as 1
// first, so a list they start counts from 1: an ordered item numbered other
// than 1 cannot start a list after a paragraph, so `1. a\n   2. b` draws
// "2. b" as text of `a`.

import {
  type MdToken,
  SLIDE_EMPTY_ITEM_PLACEHOLDER,
  SLIDE_LIST_MARKER,
  slideQuotePrefix,
  type SlideTextEdit,
  slideTokens,
} from "./slide_text_offsets.ts";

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

/** A list item as markdown-it reads the drawn text: the line of its marker
 *  and the line after its last. */
type ListItem = { line: number; end: number; list: List };

/** A list and the lines it spans, `from` to before `to`. */
type List = {
  ordered: boolean;
  items: ListItem[];
  parent?: ListItem;
  from: number;
  to: number;
};

type SourceDoc = {
  lines: SourceLine[];
  /** The outermost item whose marker opens each line. */
  items: Map<number, ListItem>;
  lists: List[];
};

/** A list item's marker in a line's body: its indentation, the marker, and
 *  where the item's text starts. */
type ItemMarker = { indent: number; marker: string; text: number };

/** A line's new marker ("" for none) and indentation. */
type MarkerWrite = { marker: string; indent?: number };

/** The caret in a command's result: in the lines that replaced source line
 *  `line`, `fromEnd` chars before their end, which renumbering leaves alone. */
type Caret = { line: number; fromEnd: number };

const INDENT = /^\s*/;
const LIST_LINE = new RegExp(`^\\s*(${SLIDE_LIST_MARKER.source})\\s`);
const ITEM_MARKER = new RegExp(
  `^(\\s*)(${SLIDE_LIST_MARKER.source})(?:\\s+|$)`,
);
const HEADING_MARKER = /^\s*(#{1,6})\s+/;
const OUTER_QUOTE_MARKER = /^([ \t]*)>[ \t]?/;

/** The list, heading and quote of a source line. */
export function slideLineMarks(line: string): SlideLineMarks {
  const { quote, body } = sourceLine(line, 0);
  const list = LIST_LINE.exec(body);
  const heading = HEADING_MARKER.exec(body);
  return {
    list: list ? (isOrdered(list[1]) ? "numbered" : "bullet") : undefined,
    headingLevel: heading ? heading[1].length : 0,
    quote: quote !== "",
  };
}

/** Bullets or numbers on every non-blank line of the selection, or off when
 *  all have that kind. With every line blank, an item starts at the end of
 *  the caret's line and the caret goes after its marker, like a word
 *  processor: the empty item draws through slideRenderMarkdown's placeholder.
 *  A line that becomes an item keeps its indentation. */
export function slideToggleList(
  text: string,
  sel: SlideTextSelection,
  ordered: boolean,
): SlideLineEdit {
  const doc = readDoc(text);
  const lines = selectedLines(doc.lines, sel).filter((i) =>
    doc.lines[i].body.trim()
  );
  if (lines.length === 0) {
    const i = lineAt(doc.lines, sel.head);
    const entries = doc.lines.map((l) => l.text);
    entries[i] += ordered ? "1. " : "- ";
    return finish(doc, entries, { line: i, fromEnd: 0 });
  }
  const allOn = lines.every((i) => {
    const m = itemMarker(doc.lines[i].body);
    return m !== undefined && isOrdered(m.marker) === ordered;
  });
  const marker = allOn ? "" : ordered ? "1." : "-";
  return markerEdit(
    doc,
    new Map(lines.map((i) => [i, { marker }])),
  );
}

/** Every non-blank line of the selection becomes a heading of `level`, or
 *  normal text at 0: the report toolbar's text-style box, for slides. */
export function slideSetHeadingLevel(
  text: string,
  sel: SlideTextSelection,
  level: number,
): SlideLineEdit {
  const lines = readLines(text);
  const insert = level > 0 ? `${"#".repeat(level)} ` : "";
  return edit(
    text,
    selectedLines(lines, sel)
      .map((i) => lines[i])
      .filter((l) => l.body.trim())
      .map((l) => {
        const at = l.from + l.quote.length;
        const lead = INDENT.exec(l.body)![0].length;
        const end = HEADING_MARKER.exec(l.body)?.[0].length ?? lead;
        return { from: at + lead, to: at + end, insert };
      }),
  );
}

/** A quote level on every non-blank line of the selection, or the outer one
 *  off when all are quoted. */
export function slideToggleQuote(
  text: string,
  sel: SlideTextSelection,
): SlideLineEdit {
  const all = readLines(text);
  const lines = selectedLines(all, sel)
    .map((i) => all[i])
    .filter((l) => l.text.trim());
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

/** Tab nests the caret's list item under the item before it, at that item's
 *  text column; Shift-Tab moves it out to its parent's column, after the
 *  parent. Its own nested lines move with it. A first item, a top-level item
 *  on Shift-Tab and a line holding no item are left as they are. */
export function slideIndentList(
  text: string,
  sel: SlideTextSelection,
  out: boolean,
): SlideLineEdit {
  const doc = readDoc(text);
  const i = lineAt(doc.lines, sel.head);
  const item = doc.items.get(i);
  const write = item && (out ? liftOut(doc, item) : nestUnder(doc, item));
  return write ? markerEdit(doc, new Map([[i, write]])) : { changes: [] };
}

/** Enter in a list item, or undefined where Enter is a plain line break (no
 *  item on the caret's line, or the caret inside its marker). In an empty
 *  item it moves a nested item out a level and ends a top-level list, a blank
 *  line before the caret's line so what is typed there starts a paragraph,
 *  not text of the item above. At the start of an item's text it adds an
 *  empty item above, and elsewhere it splits the item, the rest of its text
 *  starting the next. */
export function slideEnterListItem(
  text: string,
  sel: SlideTextSelection,
): SlideLineEdit | undefined {
  const doc = readDoc(text);
  const i = lineAt(doc.lines, sel.head);
  const l = doc.lines[i];
  const item = doc.items.get(i);
  const m = itemMarker(l.body);
  const at = sel.head - l.from;
  if (!item || !m || at < l.quote.length + m.text) return undefined;
  const entries = doc.lines.map((x) => x.text);
  if (isBlank(l.body.slice(m.text))) {
    const lifted = liftOut(doc, item);
    if (lifted) {
      return markerEdit(doc, new Map([[i, lifted]]), { line: i, fromEnd: 0 });
    }
    const gap = l.quote.trimEnd();
    const before = i > 0 && doc.lines[i - 1].body.trim() !== "";
    const after = i + 1 < doc.lines.length &&
      doc.lines[i + 1].body.trim() !== "";
    entries[i] = [...(before ? [gap] : []), l.quote, ...(after ? [gap] : [])]
      .join("\n");
    return finish(doc, entries, {
      line: i,
      fromEnd: after ? gap.length + 1 : 0,
    });
  }
  const lead = `${l.quote}${" ".repeat(m.indent)}${m.marker} `;
  if (at === l.quote.length + m.text) {
    entries[i] = `${lead}\n${l.text}`;
    return finish(doc, entries, { line: i, fromEnd: l.text.length - at });
  }
  const rest = l.text.slice(at).trimStart();
  entries[i] = `${l.text.slice(0, at).trimEnd()}\n${lead}${rest}`;
  return finish(doc, entries, { line: i, fromEnd: rest.length });
}

// ── Lists ────────────────────────────────────────────────────────────────────

function readDoc(text: string): SourceDoc {
  const items = new Map<number, ListItem>();
  const lists: List[] = [];
  const openLists: List[] = [];
  const openItems: ListItem[] = [];
  for (const t of slideTokens(text)) {
    if (
      (t.type === "bullet_list_open" || t.type === "ordered_list_open") &&
      t.map
    ) {
      const list: List = {
        ordered: t.type === "ordered_list_open",
        items: [],
        parent: openItems.at(-1),
        from: t.map[0],
        to: t.map[1],
      };
      lists.push(list);
      openLists.push(list);
    } else if (
      t.type === "bullet_list_close" || t.type === "ordered_list_close"
    ) {
      openLists.pop();
    } else if (t.type === "list_item_open" && t.map) {
      const item = { line: t.map[0], end: t.map[1], list: openLists.at(-1)! };
      item.list.items.push(item);
      if (!items.has(item.line)) items.set(item.line, item);
      openItems.push(item);
    } else if (t.type === "list_item_close") {
      openItems.pop();
    }
  }
  return { lines: readLines(text), items, lists };
}

function nestUnder(doc: SourceDoc, item: ListItem): MarkerWrite | undefined {
  const above = item.list.items[item.list.items.indexOf(item) - 1];
  if (!above) return undefined;
  const body = doc.lines[above.line].body;
  return moveTo(doc, item, contentColumn(body, itemMarker(body)!));
}

function liftOut(doc: SourceDoc, item: ListItem): MarkerWrite | undefined {
  const parent = item.list.parent;
  return parent &&
    moveTo(doc, item, itemMarker(doc.lines[parent.line].body)!.indent);
}

function moveTo(doc: SourceDoc, item: ListItem, indent: number): MarkerWrite {
  const m = itemMarker(doc.lines[item.line].body)!;
  return {
    indent,
    marker: isOrdered(m.marker) ? `1${m.marker.slice(-1)}` : m.marker,
  };
}

/** A command's marker writes as changes, after a 1 on the first item each
 *  ordered list keeps after items the writes change. */
function markerEdit(
  doc: SourceDoc,
  writes: Map<number, MarkerWrite>,
  caret?: Caret,
): SlideLineEdit {
  const all = new Map(writes);
  for (const list of doc.lists) {
    if (!list.ordered) continue;
    list.items.forEach((it, k) => {
      const prev = list.items[k - 1];
      if (prev && writes.has(prev.line) && !writes.has(it.line)) {
        const m = itemMarker(doc.lines[it.line].body)!;
        all.set(it.line, { marker: `1${m.marker.slice(-1)}` });
      }
    });
  }
  return finish(doc, rewriteMarkers(doc, all), caret);
}

/** The lines with each line of `writes` given its new marker and
 *  indentation. The lines inside a rewritten item move with its text; a line
 *  that becomes an item keeps its own indentation. */
function rewriteMarkers(
  doc: SourceDoc,
  writes: Map<number, MarkerWrite>,
): string[] {
  const shift = doc.lines.map(() => 0);
  const bodies = doc.lines.map((l) => l.body);
  for (const [i, w] of writes) {
    const body = bodies[i];
    const m = itemMarker(body);
    const lead = m ? m.indent : INDENT.exec(body)![0].length;
    const indent = w.indent ?? lead;
    // A bare marker moved under an item's text would underline it as a
    // heading (`- a\n  -`), so only one left in place stays bare.
    const bare = w.indent === undefined && m !== undefined &&
      m.indent + m.marker.length === body.length;
    const head = w.marker ? `${w.marker}${bare ? "" : " "}` : "";
    bodies[i] = " ".repeat(indent) + head + body.slice(m ? m.text : lead);
    const item = doc.items.get(i);
    if (!item || !m) continue;
    const now = itemMarker(bodies[i]);
    const delta = (w.marker && now ? contentColumn(bodies[i], now) : indent) -
      contentColumn(body, m);
    for (let j = i + 1; j < item.end; j++) shift[j] += delta;
  }
  return bodies.map((b, j) =>
    doc.lines[j].quote +
    (writes.has(j) && !doc.items.has(j) ? b : indentBy(b, shift[j]))
  );
}

/** The changes from `doc` to `entries` (the text replacing each source
 *  line), after numbering on from its first item every ordered list that
 *  holds a changed line. A list with an item that shares its marker's line
 *  with another item (`- 1. a`) is left as written: itemMarker reads the
 *  line's first marker. */
function finish(
  doc: SourceDoc,
  entries: string[],
  caret?: Caret,
): SlideLineEdit {
  const changed = new Set(
    entries.flatMap((e, i) => e === doc.lines[i].text ? [] : [i]),
  );
  if (changed.size === 0) return { changes: [] };
  const owner = entries.flatMap((e, i) => e.split("\n").map(() => i));
  const next = readDoc(entries.join("\n"));
  const writes = new Map<number, MarkerWrite>();
  for (const list of next.lists) {
    if (
      !list.ordered ||
      list.items.some((it) => next.items.get(it.line) !== it) ||
      !spans(list, (j) => changed.has(owner[j]))
    ) continue;
    const start = parseInt(
      itemMarker(next.lines[list.items[0].line].body)!.marker,
    );
    list.items.forEach((it, k) => {
      const m = itemMarker(next.lines[it.line].body)!;
      const marker = `${start + k}${m.marker.slice(-1)}`;
      if (marker !== m.marker) writes.set(it.line, { marker });
    });
  }
  const groups = entries.map((): string[] => []);
  rewriteMarkers(next, writes).forEach((l, j) => groups[owner[j]].push(l));
  const out = groups.map((g) => g.join("\n"));
  const changes = out.flatMap((e, i) => lineChange(doc.lines[i], e));
  if (!caret) return { changes };
  const start = out
    .slice(0, caret.line)
    .reduce((s, e) => s + e.length + 1, 0);
  return { changes, caret: start + out[caret.line].length - caret.fromEnd };
}

function spans(list: List, hit: (line: number) => boolean): boolean {
  for (let j = list.from; j < list.to; j++) if (hit(j)) return true;
  return false;
}

// ── Lines ────────────────────────────────────────────────────────────────────

function sourceLine(text: string, from: number): SourceLine {
  const quote = slideQuotePrefix(text);
  return { from, text, quote, body: text.slice(quote.length) };
}

function readLines(text: string): SourceLine[] {
  let from = 0;
  return text.split("\n").map((t) => {
    const l = sourceLine(t, from);
    from += t.length + 1;
    return l;
  });
}

function lineAt(lines: SourceLine[], at: number): number {
  return lines.findIndex((l) => at <= l.from + l.text.length);
}

function selectedLines(lines: SourceLine[], sel: SlideTextSelection): number[] {
  return lines.flatMap((l, i) =>
    l.from <= sel.to && l.from + l.text.length >= sel.from ? [i] : []
  );
}

function itemMarker(body: string): ItemMarker | undefined {
  const m = ITEM_MARKER.exec(body);
  return m
    ? { indent: m[1].length, marker: m[2], text: m[0].length }
    : undefined;
}

function isOrdered(marker: string): boolean {
  return /\d/.test(marker);
}

function isBlank(s: string): boolean {
  return !s.replaceAll(SLIDE_EMPTY_ITEM_PLACEHOLDER, "").trim();
}

/** The column an item's nested blocks start at, as CommonMark reads it. */
function contentColumn(body: string, m: ItemMarker): number {
  const gap = m.text - m.indent - m.marker.length;
  return m.indent + m.marker.length +
    (gap <= 4 && !isBlank(body.slice(m.text)) ? gap : 1);
}

function indentBy(body: string, n: number): string {
  if (n === 0 || !body.trim()) return body;
  return n > 0
    ? " ".repeat(n) + body
    : body.slice(Math.min(-n, INDENT.exec(body)![0].length));
}

function lineChange(l: SourceLine, next: string): SlideTextEdit[] {
  if (next === l.text) return [];
  const max = Math.min(l.text.length, next.length);
  let p = 0;
  while (p < max && l.text[p] === next[p]) p++;
  let s = 0;
  while (
    s < max - p && l.text[l.text.length - 1 - s] === next[next.length - 1 - s]
  ) s++;
  return [{
    from: l.from + p,
    to: l.from + l.text.length - s,
    insert: next.slice(p, next.length - s),
  }];
}

function edit(text: string, changes: SlideTextEdit[]): SlideLineEdit {
  return {
    changes: changes.filter((c) => text.slice(c.from, c.to) !== c.insert),
  };
}
