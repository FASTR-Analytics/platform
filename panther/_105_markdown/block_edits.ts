// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  type DrawnText,
  isSpace,
  readInk,
  toDrawnPlace,
} from "./_internal/drawn_texts.ts";
import {
  type DrawnEdit,
  finishEdit,
  toCaret,
  toEdit,
} from "./_internal/finish_edit.ts";
import {
  findHoldingItem,
  findLineItem,
  readLineBlocks,
} from "./_internal/line_blocks.ts";
import {
  headingMarkerOf,
  isItem,
  itemIndent,
  lineIndexAt,
  lineTextStart,
  type MarkedBlock,
  type MarkedSource,
  type MarkedText,
  readLineEnd,
  readLineParts,
  readMarkedSource,
  underlineOf,
} from "./_internal/marked_source.ts";
import { applyChanges } from "./_internal/source_changes.ts";
import {
  countTrimmedSpaces,
  readRange,
  readTextRange,
} from "./_internal/text_places.ts";
import {
  escapeMarker,
  toWritingWays,
  writeChars,
} from "./_internal/write_chars.ts";
import {
  isStyled,
  readWrittenChars,
  splitLines,
} from "./_internal/written_chars.ts";
import {
  mapMarkdownSource,
  type MarkdownSourceMap,
  type MarkdownTextChar,
} from "./source_map.ts";
import { deleteMarkdownSelection, insertMarkdownText } from "./text_edits.ts";
import type {
  MarkdownEdit,
  MarkdownLineMarks,
  MarkdownSelection,
} from "./types.ts";

type ListType = "bullet" | "numbered";

// A markdown as lines, each with the quotes and items that hold it. An edit
// moves lines between those, and the markers, the indents, the numbers and the
// blank lines are written from where that leaves each line.
type MarkdownLines = {
  lines: MarkdownLine[];
  // By key. What holds a line and is not here is a quote.
  items: Map<string, LineItem>;
};

type MarkdownLine = {
  held: HeldPart[];
  // The `#`s of a heading, with the space after them, and what follows.
  hashes: string;
  text: string;
  // Its text with an emphasis or a link that goes on over an end of it closed in it.
  closed?: string;
  // 0 where it is no heading's.
  level: MarkdownLineMarks["headingLevel"];
  chars: MarkdownTextChar[];
  // Its text, by index. A line with none is blank, or a rule.
  textIndex?: number;
  isUnderline: boolean;
  // The item it is of and the one that holds it, by key.
  item?: string;
  holdingItem?: string;
  isSelected: boolean;
  anchor?: LinePlace;
  head?: LinePlace;
  // Set where a blank line has to stand before it.
  hasGap?: boolean;
  // Set on the underline of a heading that is one no more.
  isDropped?: boolean;
};

// How many chars of a line are before a place, and spaces after those that draw
// nothing.
type LinePlace = { chars: number; spaces: number };

// What a line has in the source for a block that holds it, and how far in the
// item's text was then. It has no source where the edit puts it in the block.
type HeldPart = { key: string; source?: string; indent: number };

type LineItem = {
  listType: ListType;
  // The spaces before its marker, and those after it.
  lead: string;
  marker: string;
  space: string;
  // How many columns its text is in from what holds it.
  indent: number;
  // Its list in the source, how many items that has, and its place there. One
  // that an edit makes, moves or gives another marker is new.
  list: string;
  listLength: number;
  index: number;
  isNew: boolean;
};

const MARKERS = { bullet: "-", numbered: "1." };

// How far in a line can stay when the marker over it goes, where CommonMark does
// not allow that it stays where it is. It stays as far in as it can, so that
// putting the marker back nests it again.
const MOST_INDENTS = [3, 0];

// Enter.
export function insertMarkdownLineBreak(
  map: MarkdownSourceMap,
  selection: MarkdownSelection,
): MarkdownEdit | undefined {
  if (selection.anchor !== selection.head) {
    const deleted = deleteMarkdownSelection(map, selection) ??
      { changes: [], selection: toCaret(selection.head) };
    return editAfter(map, deleted, insertMarkdownLineBreak);
  }
  const markdown = readLines(map, selection);
  const at = markdown.lines.findIndex(({ head }) => head !== undefined);
  const line = markdown.lines[at];
  const holder = line.held.at(-1)?.key;
  if (holder === undefined) {
    return insertMarkdownText(map, selection, "\n");
  }
  const holderLines = linesOf(markdown, holder);
  if (!markdown.items.has(holder)) {
    return isBlank(line) && holderLines.at(-1) === at
      ? finish(map, () => leaveLine(dropHolder(markdown, holder, [at]), at))
      : insertMarkdownText(map, selection, "\n");
  }
  if (!isBlank(line)) {
    return splitItem(map, markdown, at);
  }
  return holderLines[0] !== at
    ? insertMarkdownText(map, selection, "\n")
    : finish(map, () =>
      moveItemOut(markdown, holder) ??
        leaveLine(dropItem(markdown, holder, holderLines, 0), at));
}

// Each selected line becomes an item with the rest of its text, but for one that
// is an item's already.
export function toggleMarkdownList(
  map: MarkdownSourceMap,
  selection: MarkdownSelection,
  listType: ListType,
): MarkdownEdit | undefined {
  return editLines(map, selection, (markdown, selected, most) => {
    const items = readSelectedItems(markdown, selected, "item");
    const isFree = (line: number) => markdown.lines[line].item === undefined;
    const isOn = !selected.some(isFree) &&
      items.every((key) => markdown.items.get(key)!.listType === listType);
    if (isOn) {
      return dropItems(markdown, items, most);
    }
    const typed = items.reduce(
      (markdown, key) => setListType(markdown, key, listType),
      markdown,
    );
    return selected.filter(isFree).reduce(
      (markdown, line) => startItem(markdown, line, listType),
      dropUnderlines(typed, selected.filter(isFree)),
    );
  });
}

export function indentMarkdownList(
  map: MarkdownSourceMap,
  selection: MarkdownSelection,
  direction: "in" | "out",
): MarkdownEdit | undefined {
  const isIn = direction === "in";
  const move = isIn ? moveItemIn : moveItemOut;
  return editLines(map, selection, (markdown, selected) => {
    const items = readSelectedItems(markdown, selected, "holdingItem").filter(
      (key) => isIn || moveItemOut(markdown, key) !== undefined,
    );
    // What an item holds moves with it, and stays with one that has none before
    // it to go in under.
    const outermost = items.filter((key) => {
      const { held } = markdown.lines[linesOf(markdown, key)[0]];
      return !held.some((part) => part.key !== key && items.includes(part.key));
    });
    return outermost.reduce<MarkdownLines | undefined>(
      (moved, key) => move(moved ?? markdown, key) ?? moved,
      undefined,
    );
  });
}

// A heading takes the place of the list markers on its line. At 0, a heading's
// line is text again.
export function setMarkdownHeadingLevel(
  map: MarkdownSourceMap,
  selection: MarkdownSelection,
  level: MarkdownLineMarks["headingLevel"],
): MarkdownEdit | undefined {
  return editLines(map, selection, (markdown, selected, most) => {
    const changed = selected.filter((line) =>
      markdown.lines[line].level !== level
    );
    const items = [...markdown.items.keys()].filter((key) =>
      level > 0 && changed.includes(linesOf(markdown, key)[0])
    );
    const text = dropUnderlines(dropItems(markdown, items, most), changed);
    return mapLines(text, changed, (line) => ({
      ...line,
      level,
      hashes: level > 0 ? `${"#".repeat(level)} ` : "",
      text: level > 0 ? line.text.trimStart() : line.text,
    }));
  });
}

// Quotes the selected lines, or takes the outer quote off where each has one. An
// item goes with all that the outermost one it is in holds, since its `>` is
// before the indent of each line.
export function toggleMarkdownQuote(
  map: MarkdownSourceMap,
  selection: MarkdownSelection,
): MarkdownEdit | undefined {
  return editLines(map, selection, (markdown, selected) => {
    const isQuote = ({ key }: HeldPart) => !markdown.items.has(key);
    const quoteOf = (line: number) =>
      markdown.lines[line].held.findIndex(isQuote);
    const isOn = selected.every((line) => quoteOf(line) !== -1);
    const ends = selected.flatMap((line) => {
      const inside = markdown.lines[line].held.slice(
        isOn ? quoteOf(line) + 1 : 0,
      );
      const item = inside.find((part) => !isQuote(part));
      return item
        ? linesOf(markdown, item.key)
        : [line, ...restOf(markdown, line)];
    });
    // A blank line at an edge of what is left of the quote goes with them.
    const isLeft = (from: number, to: number) =>
      isOn && markdown.lines.slice(from, to).every(isBlank);
    const [first, last] = [Math.min(...ends), Math.max(...ends)];
    const lines = markdown.lines.flatMap((_, line) =>
      line < first && !isLeft(line, first) ||
        line > last && !isLeft(last + 1, line + 1)
        ? []
        : [line]
    );
    const toggled = mapLines(markdown, lines, (line) => ({
      ...line,
      held: isOn
        ? line.held.filter((_, i) => i !== line.held.findIndex(isQuote))
        : [{ key: "new", indent: 0 }, ...line.held],
    }));
    return isOn && first === last && isBlankLine(toggled, first)
      ? leaveLine(toggled, first)
      : toggled;
  });
}

function editLines(
  map: MarkdownSourceMap,
  selection: MarkdownSelection,
  edit: (
    markdown: MarkdownLines,
    selected: number[],
    most: number,
  ) => MarkdownLines | undefined,
): MarkdownEdit | undefined {
  const markdown = readLines(map, selection);
  const selected = markdown.lines.flatMap((line, i) =>
    line.isSelected ? [i] : []
  );
  return finish(map, (most) => edit(markdown, selected, most));
}

// Two edits in one, the second at the selection the first leaves.
function editAfter(
  { source }: MarkdownSourceMap,
  first: MarkdownEdit,
  second: (
    map: MarkdownSourceMap,
    selection: MarkdownSelection,
  ) => MarkdownEdit | undefined,
): MarkdownEdit | undefined {
  const between = applyChanges(source, first.changes);
  const edit = second(mapMarkdownSource(between), first.selection);
  return edit &&
    toEdit(source, applyChanges(between, edit.changes), edit.selection);
}

// `edit` draws the same however far in it leaves a line.
function finish(
  { source }: MarkdownSourceMap,
  edit: (most: number) => MarkdownLines | undefined,
): MarkdownEdit | undefined {
  const toWritten = (most: number) => {
    const edited = edit(most);
    return edited && addGaps(numberLists(dropLines(edited)));
  };
  const first = toWritten(Infinity);
  if (first === undefined) {
    return undefined;
  }
  function* write(first: MarkdownLines) {
    for (const isParted of [false, true]) {
      for (const markdown of [first, ...MOST_INDENTS]) {
        const written = typeof markdown === "number"
          ? toWritten(markdown)!
          : markdown;
        const lines = writeLines(isParted ? partLines(written) : written);
        yield { source: lines.join(readLineEnd(source)) };
      }
    }
  }
  const result = finishEdit(source, {
    written: write(first),
    drawn: readDrawn(first),
  });
  return result?.changes.length === 0 ? undefined : result;
}

function readLines(
  map: MarkdownSourceMap,
  selection: MarkdownSelection,
): MarkdownLines {
  const marks = readMarkedSource(map);
  const { source, lines, texts } = marks;
  const range = readTextRange(marks, readRange(marks, selection));
  const [start, end] = [range?.start, range?.end].map((place) => {
    const line = lineIndexAt(lines, place?.offset ?? selection.head);
    const { from, to } = lines[line];
    const before = place === undefined
      ? []
      : texts[place.text].chars.slice(0, place.char)
        .filter((char) => isBetween(char, from, to));
    const spaces = place === undefined ? 0 : countTrimmedSpaces(marks, place);
    return { line, place: { chars: before.length, spaces } };
  });
  const isForward = selection.anchor <= selection.head;
  const [anchor, head] = isForward ? [start, end] : [end, start];
  const closed = new Map(
    texts.filter(({ firstLine, lastLine }) =>
      firstLine <= end.line && start.line <= lastLine
    ).flatMap((text) => closeLines(marks, text)),
  );
  return {
    lines: lines.map(({ from, to }, index): MarkdownLine => {
      const blocks = readLineBlocks(marks, index);
      const held = readLineParts(marks, index, blocks).map((part, depth) => ({
        key: blocks[depth].key,
        source: source.slice(part.from, part.to),
        indent: isItem(blocks[depth]) ? itemIndent(marks, blocks, depth) : 0,
      }));
      const heldEnd = from + held.map(({ source }) => source).join("").length;
      const textIndex = texts.findIndex(({ firstLine, lastLine }) =>
        firstLine <= index && index <= lastLine
      );
      const text = textIndex === -1 ? undefined : texts[textIndex];
      const underline = text && underlineOf(text);
      const isUnderline = underline !== undefined &&
        isBetween(underline, from, to);
      const level = headingMarkerOf(text?.marked ?? [])?.level ?? 0;
      const textStart = text && level > 0 && underline === undefined
        ? lineTextStart(marks, text, index)
        : heldEnd;
      return {
        held,
        hashes: source.slice(heldEnd, textStart),
        text: source.slice(textStart, to),
        closed: closed.get(index),
        level,
        chars: text?.chars.filter((char) => isBetween(char, from, to)) ?? [],
        textIndex: text && textIndex,
        isUnderline,
        item: findLineItem(marks, index, blocks)?.key,
        holdingItem: findHoldingItem(blocks)?.key,
        isSelected: index === head.line ||
          text !== undefined && !isUnderline && start.line <= index &&
            index <= end.line,
        anchor: index === anchor.line ? anchor.place : undefined,
        head: index === head.line ? head.place : undefined,
      };
    }),
    items: readItems(marks),
  };
}

// The lines of a text, by index, that an emphasis or a link goes on over an end of,
// each with that closed in it.
function closeLines(
  marks: MarkedSource,
  text: MarkedText,
): [line: number, closed: string][] {
  const chars = readWrittenChars(marks, text);
  const [way] = toWritingWays(marks.source.slice(text.from, text.to), chars);
  return splitLines(chars).flatMap(({ chars: line, from, to }) => {
    const isOpen = [chars[from - 1], chars[to]].some((end) =>
      end !== undefined && isStyled(end)
    );
    return isOpen && line.length > 0
      ? [[
        lineIndexAt(marks.lines, line[0].place!.from),
        writeChars(line, way, { isLineStart: true, isMarkerPlace: true }),
      ]]
      : [];
  });
}

function isBetween(
  place: { from: number },
  from: number,
  to: number,
): boolean {
  return place.from >= from && place.from < to;
}

function readItems(marks: MarkedSource): Map<string, LineItem> {
  const { source } = marks;
  const items = marks.blocks.filter(isItem);
  const listOf = ({ markers: [{ path }] }: MarkedBlock) =>
    path.slice(0, -1).join();
  const lists = Map.groupBy(items, listOf);
  return new Map(items.map((block) => {
    const [marker] = block.markers;
    const held = readLineBlocks(marks, marker.firstLine);
    const depth = held.indexOf(block);
    const part = readLineParts(marks, marker.firstLine, held)[depth];
    const list = listOf(block);
    return [block.key, {
      listType: block.kind === "bullet" ? "bullet" : "numbered",
      lead: source.slice(part.from, marker.from),
      marker: source.slice(marker.from, marker.to),
      space: source.slice(marker.to, part.to),
      indent: itemIndent(marks, held, depth),
      list,
      listLength: lists.get(list)!.length,
      index: marker.path.at(-1)!,
      isNew: false,
    }];
  }));
}

function readSelectedItems(
  { lines }: MarkdownLines,
  selected: number[],
  key: "item" | "holdingItem",
): string[] {
  return [...new Set(selected.flatMap((line) => lines[line][key] ?? []))];
}

function linesOf({ lines }: MarkdownLines, key: string): number[] {
  const known = LINES_BY_BLOCK.get(lines) ?? new Map<string, number[]>();
  if (!LINES_BY_BLOCK.has(lines)) {
    LINES_BY_BLOCK.set(lines, known);
    lines.forEach(({ held }, i) => {
      for (const { key } of held) {
        known.set(key, [...(known.get(key) ?? []), i]);
      }
    });
  }
  return known.get(key)!;
}

// Worked out once for each state of the lines, since numbers, blank lines and
// indents are each read from it for every line.
const LINES_BY_BLOCK = new WeakMap<MarkdownLine[], Map<string, number[]>>();

function isHeldBy({ held }: MarkdownLine, key: string): boolean {
  return held.some((part) => part.key === key);
}

// The lines of a text after one of its lines, up to the next selected one.
function restOf({ lines }: MarkdownLines, line: number): number[] {
  const { textIndex } = lines[line];
  const rest: number[] = [];
  for (let i = line + 1; i < lines.length; i++) {
    const isRest = textIndex !== undefined && !lines[i].isSelected &&
      lines[i].textIndex === textIndex;
    if (!isRest) {
      break;
    }
    rest.push(i);
  }
  return rest;
}

// A line with no text and no rule, though an item can start on it.
function isBlank({ hashes, text }: MarkdownLine): boolean {
  return hashes === "" && text.trim() === "";
}

function startsItem(markdown: MarkdownLines, line: number): boolean {
  return markdown.lines[line].held.some(({ key }) =>
    markdown.items.has(key) && linesOf(markdown, key)[0] === line
  );
}

function isBlankLine(markdown: MarkdownLines, line: number): boolean {
  return isBlank(markdown.lines[line]) && !startsItem(markdown, line);
}

function isText(line: MarkdownLine): boolean {
  return !isBlank(line) && (line.textIndex !== undefined || line.level > 0);
}

// Whether a line goes on with the text of the line before it, as two lines do
// that no marker and no blank line parts.
function isMoreText(markdown: MarkdownLines, line: number): boolean {
  const [above, below] = [markdown.lines[line - 1], markdown.lines[line]];
  return above !== undefined && isText(above) && isText(below) &&
    above.hashes === "" && below.hashes === "" &&
    above.level === below.level && !above.isUnderline &&
    countShared(above, below) ===
      Math.max(above.held.length, below.held.length);
}

// How many of the blocks that hold two lines are the same.
function countShared(a: MarkdownLine, b: MarkdownLine): number {
  const own = a.held.findIndex(({ key }, i) => key !== b.held[i]?.key);
  return own === -1 ? a.held.length : own;
}

function mapLines(
  { lines, items }: MarkdownLines,
  changed: number[],
  change: (line: MarkdownLine, index: number) => MarkdownLine,
): MarkdownLines {
  const isChanged = new Set(changed);
  return {
    lines: lines.map((line, i) => isChanged.has(i) ? change(line, i) : line),
    items,
  };
}

function setItem(
  { lines, items }: MarkdownLines,
  key: string,
  change: Partial<LineItem>,
): MarkdownLines {
  const changed = changeItem(items.get(key)!, change);
  return { lines, items: new Map([...items, [key, changed]]) };
}

function changeItem(item: LineItem, change: Partial<LineItem>): LineItem {
  const changed = { ...item, ...change };
  const indent = item.indent + changed.lead.length - item.lead.length +
    changed.marker.length - item.marker.length;
  return { ...changed, indent };
}

function setListType(
  markdown: MarkdownLines,
  key: string,
  listType: ListType,
): MarkdownLines {
  return markdown.items.get(key)!.listType === listType
    ? markdown
    : setItem(markdown, key, {
      listType,
      marker: MARKERS[listType],
      isNew: true,
    });
}

// Changes the spaces a line starts with after the first `depth` blocks that hold
// it, which are an item's where the item starts there.
function setLead(
  markdown: MarkdownLines,
  line: number,
  depth: number,
  change: (lead: string) => string,
): MarkdownLines {
  const { held, text } = markdown.lines[line];
  const part: HeldPart | undefined = held[depth];
  const item = part && markdown.items.get(part.key);
  if (item) {
    return linesOf(markdown, part.key)[0] === line
      ? setItem(markdown, part.key, { lead: change(item.lead) })
      : markdown;
  }
  const source = part ? part.source! : text;
  const rest = source.trimStart();
  if (rest === "") {
    return markdown;
  }
  const changed = change(source.slice(0, source.length - rest.length)) + rest;
  return mapLines(markdown, [line], (line) =>
    part
      ? {
        ...line,
        held: line.held.toSpliced(depth, 1, { ...part, source: changed }),
      }
      : { ...line, text: changed });
}

function readLead(
  { lines, items }: MarkdownLines,
  line: number,
  depth: number,
): string {
  const { held, text } = lines[line];
  const part: HeldPart | undefined = held[depth];
  const source = part ? items.get(part.key)?.lead ?? part.source! : text;
  return /^[ \t]*/.exec(source)![0];
}

function dropHolder(
  markdown: MarkdownLines,
  key: string,
  lines: number[],
): MarkdownLines {
  return mapLines(markdown, lines, (line) => ({
    ...line,
    held: line.held.filter((part) => part.key !== key),
  }));
}

// Takes items' markers off. A line that leaves the middle of its list has a blank
// line on each side, and one that its parent still holds has one before it, so
// that it is no more of the parent's text. An item's key is its list's and its
// place there.
function dropItems(
  markdown: MarkdownLines,
  keys: string[],
  most: number,
): MarkdownLines {
  const { items, lines } = markdown;
  const dropped = new Set(keys);
  const isKept = (key: string | undefined) =>
    key !== undefined && items.has(key) && !dropped.has(key);
  const gaps = keys.flatMap((key) => {
    const { list, index } = items.get(key)!;
    const [first] = linesOf(markdown, key);
    const { held } = lines[first];
    const parent = held[held.findIndex((part) => part.key === key) - 1]?.key;
    const below = `${list},${index + 1}`;
    return [
      ...(isKept(index === 0 ? parent : `${list},${index - 1}`) ? [first] : []),
      ...(isKept(`${list},0`) && isKept(below)
        ? [linesOf(markdown, below)[0]]
        : []),
    ];
  });
  return keys.reduce(
    (edited, key) => dropItem(edited, key, linesOf(markdown, key), most),
    mapLines(markdown, gaps, (line) => ({ ...line, hasGap: true })),
  );
}

// Takes an item's marker off, `held` being its lines. Its text goes where the
// marker was, and what it holds after that stays where it is, but no further in
// than `most`.
function dropItem(
  markdown: MarkdownLines,
  key: string,
  held: number[],
  most: number,
): MarkdownLines {
  const { lead, indent } = markdown.items.get(key)!;
  const first = markdown.lines[held[0]];
  const depth = first.held.findIndex((part) => part.key === key);
  const isOfItem = first.held.length === depth + 1;
  return held.reduce((markdown, line) => {
    const { textIndex } = markdown.lines[line];
    const isOwnText = isOfItem && textIndex !== undefined &&
      textIndex === first.textIndex;
    return setLead(
      markdown,
      line,
      depth,
      (own) =>
        (line === held[0]
          ? lead + own
          : isOwnText
          ? lead
          : isOfItem
          ? " ".repeat(indent) + own
          : own).slice(0, most),
    );
  }, dropHolder(markdown, key, held));
}

// Makes a line an item with the rest of its text, and with what is as far in
// under it as the item's text.
function startItem(
  markdown: MarkdownLines,
  line: number,
  listType: ListType,
): MarkdownLines {
  const { lines, items } = markdown;
  const key = `new ${line}`;
  const depth = lines[line].held.length;
  const lead = isBlank(lines[line]) ? "" : readLead(markdown, line, depth);
  const marker = MARKERS[listType];
  const indent = lead.length + marker.length + 1;
  const part = { key, indent: 0 };
  const rest = restOf(markdown, line);
  const started = mapLines(
    {
      lines,
      items: new Map([...items, [key, {
        listType,
        lead,
        marker,
        space: " ",
        indent,
        list: key,
        listLength: 1,
        index: 0,
        isNew: true,
      }]]),
    },
    [line, ...rest],
    (line) => ({
      ...line,
      // A blank line can be without the indent of what holds it.
      held: [...(isBlank(line) ? emptyLine(line) : line).held, part],
      hashes: "",
      level: 0,
      text: line.text.trimStart(),
    }),
  );
  const holds = (changed: MarkdownLines, lines: number[]) =>
    mapLines(changed, lines, (line) => ({
      ...line,
      held: line.held.toSpliced(depth, 0, part),
    }));
  let result = started;
  let blanks: number[] = [];
  let nested: string | undefined;
  for (let i = (rest.at(-1) ?? line) + 1; i < lines.length; i++) {
    if (isBlankLine(markdown, i)) {
      blanks.push(i);
      continue;
    }
    const under = lines[i].held[depth]?.key;
    const isMore = under !== undefined && under === nested;
    const isUnder = countShared(lines[line], lines[i]) === depth &&
      (isMore || readLead(markdown, i, depth).length >= indent);
    if (!isUnder) {
      break;
    }
    result = holds(
      isMore ? result : setLead(result, i, depth, (lead) => lead.slice(indent)),
      [...blanks, i],
    );
    blanks = [];
    nested = markdown.items.has(under ?? "") ? under : undefined;
  }
  return result;
}

// Nests an item under the one before it, with what it holds.
function moveItemIn(
  markdown: MarkdownLines,
  key: string,
): MarkdownLines | undefined {
  const held = linesOf(markdown, key);
  const { lines, items } = markdown;
  const depth = lines[held[0]].held.findIndex((part) => part.key === key);
  const above = lines.findLastIndex((_, i) =>
    i < held[0] && !isBlankLine(markdown, i)
  );
  const before = lines[above]?.held[depth]?.key;
  if (
    before === undefined || !items.has(before) ||
    countShared(lines[above], lines[held[0]]) !== depth
  ) {
    return undefined;
  }
  const nested = mapLines(markdown, held, (line) => ({
    ...line,
    held: line.held.toSpliced(depth, 0, { key: before, indent: 0 }),
  }));
  return setItem(nested, key, {
    lead: "",
    space: spaceOf(markdown, key),
    isNew: true,
  });
}

// Moves an item out after its parent, with what it holds. What the parent holds
// after it is held by it.
function moveItemOut(
  markdown: MarkdownLines,
  key: string,
): MarkdownLines | undefined {
  const [first] = linesOf(markdown, key);
  const { held } = markdown.lines[first];
  const parent = held[held.findIndex((part) => part.key === key) - 1]?.key;
  const lead = markdown.items.get(parent ?? "")?.lead;
  if (parent === undefined || lead === undefined) {
    return undefined;
  }
  const after = linesOf(markdown, parent).filter((line) => line >= first);
  const moved = mapLines(markdown, after, (line) => ({
    ...line,
    held: isHeldBy(line, key)
      ? line.held.filter((part) => part.key !== parent)
      : line.held.map((part) => part.key === parent ? { ...part, key } : part),
  }));
  return setItem(moved, key, {
    lead,
    space: spaceOf(markdown, key),
    isNew: true,
  });
}

// A marker alone, moved under a text, would be its underline.
function spaceOf({ items }: MarkdownLines, key: string): string {
  return items.get(key)!.space || " ";
}

// The part of an item from a caret on is an item after it. The break is the one
// that is there, where the caret is at an end of a line of the item's text.
function splitItem(
  map: MarkdownSourceMap,
  markdown: MarkdownLines,
  at: number,
): MarkdownEdit | undefined {
  const line = markdown.lines[at];
  const { chars } = line.head!;
  const isEmpty = (part: MarkdownTextChar[]) =>
    part.every(({ char }) => isSpace(char));
  const isAtStart = isEmpty(line.chars.slice(0, chars));
  if (!isAtStart && !isEmpty(line.chars.slice(chars))) {
    const next = line.chars.slice(chars).find(({ char }) => !isSpace(char))!;
    const broken = insertMarkdownText(map, toCaret(next.from), "\n\n");
    return broken && editAfter(map, broken, (map, selection) => {
      const markdown = readLines(map, selection);
      const at = markdown.lines.findIndex(({ head }) => head !== undefined);
      // Without the blank line that the break is.
      const broken = {
        lines: markdown.lines.toSpliced(at - 1, 1),
        items: markdown.items,
      };
      return finish(
        map,
        () => startNextItem(trimEnd(broken, at - 2), at - 1),
      );
    });
  }
  const item = line.held.at(-1)!.key;
  if (isAtStart) {
    const [first] = linesOf(markdown, item);
    return finish(
      map,
      () =>
        first === at
          ? startNextItem(addLine(markdown, at, emptyLine(line)), at + 1)
          : startNextItem(markdown, at),
    );
  }
  const { lines } = markdown;
  const below = lines.findIndex((other, i) => i > at && !isBlank(other));
  const isInItem = below !== -1 && isText(lines[below]) &&
    lines[below].held.at(-1)?.key === item;
  const place = { chars: 0, spaces: 0 };
  const ended = mapLines(trimEnd(markdown, at), [at], (line) => ({
    ...line,
    anchor: undefined,
    head: undefined,
  }));
  const ends = { anchor: place, head: place };
  return finish(map, () =>
    isInItem
      ? startNextItem(
        mapLines(ended, [below], (line) => ({ ...line, ...ends })),
        below,
      )
      : startNextItem(
        addLine(ended, at + 1, { ...emptyLine(line), ...ends }),
        at + 1,
      ));
}

function trimEnd(markdown: MarkdownLines, line: number): MarkdownLines {
  return mapLines(markdown, [line], (line) => ({
    ...line,
    text: line.text.trimEnd(),
  }));
}

// The lines of an item from one of its lines on, as an item after it.
function startNextItem(markdown: MarkdownLines, line: number): MarkdownLines {
  const { lines, items } = markdown;
  const item = lines[line].held.at(-1)!.key;
  const key = "new";
  const next = {
    ...items.get(item)!,
    space: spaceOf(markdown, item),
    isNew: true,
  };
  const rest = linesOf(markdown, item).filter((i) => i >= line);
  return mapLines(
    { lines, items: new Map([...items, [key, next]]) },
    rest,
    (other, i) => ({
      ...other,
      text: i === line ? other.text.trimStart() : other.text,
      held: other.held.map((part) =>
        part.key === item ? { ...part, key } : part
      ),
    }),
  );
}

// A line that a caret has left a list or a quote on, with a blank line on each
// side of it, so that what is typed there is a text of its own.
function leaveLine(markdown: MarkdownLines, line: number): MarkdownLines {
  const { lines } = markdown;
  const isTextAt = (i: number) =>
    lines[i] !== undefined && !isBlankLine(markdown, i);
  const left = mapLines(markdown, [line], (line) => ({ ...line, text: "" }));
  const after = isTextAt(line + 1)
    ? addLine(left, line + 1, toGap(lines[line], lines[line + 1]))
    : left;
  return isTextAt(line - 1)
    ? addLine(after, line, toGap(lines[line - 1], lines[line]))
    : after;
}

function addLine(
  { lines, items }: MarkdownLines,
  at: number,
  line: MarkdownLine,
): MarkdownLines {
  return { lines: lines.toSpliced(at, 0, line), items };
}

function emptyLine({ held }: MarkdownLine): MarkdownLine {
  return {
    held: held.map(({ key }) => ({ key, indent: 0 })),
    hashes: "",
    text: "",
    level: 0,
    chars: [],
    isUnderline: false,
    isSelected: false,
  };
}

// The blank line between two others, in what holds both.
function toGap(above: MarkdownLine, below: MarkdownLine): MarkdownLine {
  const held = below.held.slice(0, countShared(above, below));
  return emptyLine({ ...below, held });
}

// Lines that were a heading's by its underline are text without it.
function dropUnderlines(
  markdown: MarkdownLines,
  changed: number[],
): MarkdownLines {
  const { lines } = markdown;
  const texts = new Set(changed.map((line) => lines[line].textIndex));
  const underlined = lines.flatMap(({ isUnderline, textIndex }) =>
    isUnderline && texts.has(textIndex) ? [textIndex] : []
  );
  const inTexts = lines.flatMap(({ textIndex }, i) =>
    textIndex !== undefined && underlined.includes(textIndex) ? [i] : []
  );
  return mapLines(
    markdown,
    inTexts,
    (line) =>
      line.isUnderline
        ? { ...line, text: "", textIndex: undefined, isDropped: true }
        : { ...line, level: 0 },
  );
}

// Takes out the lines that an edit has emptied, and the blank ones between a
// marker with nothing after it and what its item holds, since the item ends at
// one.
function dropLines({ lines, items }: MarkdownLines): MarkdownLines {
  const markdown = { lines: lines.filter((line) => !line.isDropped), items };
  const isInEmptyItem = (line: number) => {
    const above = markdown.lines.findLastIndex((_, i) =>
      i < line && !isBlankLine(markdown, i)
    );
    const below = markdown.lines.findIndex((_, i) =>
      i > line && !isBlankLine(markdown, i)
    );
    const item = markdown.lines[above]?.held.at(-1);
    return item !== undefined && below !== -1 &&
      isBlank(markdown.lines[above]) &&
      isHeldBy(markdown.lines[below], item.key);
  };
  return {
    lines: markdown.lines.filter((_, i) =>
      !isBlankLine(markdown, i) || !isInEmptyItem(i)
    ),
    items,
  };
}

// Numbers each list that an edit changed on from its first item: from 1, but
// where that item was the first of its list already. A new item takes the kind of
// marker its list has.
function numberLists(markdown: MarkdownLines): MarkdownLines {
  const items = new Map(markdown.items);
  for (const keys of readLists(markdown)) {
    const list = keys.map((key) => items.get(key)!);
    const [first] = list;
    const isAsWas = list.length === first.listLength &&
      list.every(({ isNew, list, index }, i) =>
        !isNew && list === first.list && index === i
      );
    if (isAsWas) {
      continue;
    }
    const { marker } = list.find(({ isNew }) => !isNew) ?? first;
    const start = first.isNew || first.index > 0 ? 1 : parseInt(first.marker);
    list.forEach((item, i) => {
      const own = item.listType === "numbered"
        ? `${start + i}${marker.at(-1)}`
        : item.isNew
        ? marker
        : item.marker;
      items.set(keys[i], changeItem(item, { marker: own }));
    });
  }
  return { lines: markdown.lines, items };
}

// The items of each list, by key. Any other block ends the lists before it that
// do not hold it.
function readLists(markdown: MarkdownLines): string[][] {
  const { lines, items } = markdown;
  const lists: string[][] = [];
  const open = new Map<string, string[]>();
  const isInOne = (list: string[], item: LineItem) => {
    const last = items.get(list.at(-1)!)!;
    return last.listType === item.listType &&
      (last.isNew || item.isNew || last.marker.at(-1) === item.marker.at(-1));
  };
  lines.forEach(({ held }, line) => {
    if (isBlankLine(markdown, line)) {
      return;
    }
    const holders = ["", ...held.map(({ key }) => key)];
    for (const holder of [...open.keys()]) {
      if (!holders.includes(holder)) {
        open.delete(holder);
      }
    }
    holders.forEach((holder, depth) => {
      const key = held[depth]?.key ?? "";
      const item = items.get(key);
      const list = open.get(holder);
      if (item === undefined) {
        open.delete(holder);
      } else if (list && isInOne(list, item)) {
        if (list.at(-1) !== key) {
          list.push(key);
        }
      } else {
        lists.push([key]);
        open.set(holder, lists.at(-1)!);
      }
    });
  });
  return lists;
}

function addGaps(markdown: MarkdownLines): MarkdownLines {
  const { lines, items } = markdown;
  return {
    lines: lines.flatMap((line, i) =>
      needsGap(markdown, i) ? [toGap(lines[i - 1], line), line] : [line]
    ),
    items,
  };
}

// Whether CommonMark would read a line and the one before it as one block that
// are two, or a line has left the middle of a list.
function needsGap(markdown: MarkdownLines, index: number): boolean {
  const { lines, items } = markdown;
  const [above, line] = [lines[index - 1], lines[index]];
  if (above === undefined) {
    return false;
  }
  const shared = countShared(above, line);
  const areTwoQuotes = [above, line].every(({ held }) =>
    held.length > shared && !items.has(held[shared].key)
  );
  // A blank line of the one above goes on with it, so it parts them no more than a
  // line of text does.
  if (areTwoQuotes) {
    return true;
  }
  if (isBlankLine(markdown, index - 1)) {
    return false;
  }
  if (line.hasGap) {
    return true;
  }
  if (isBlankLine(markdown, index)) {
    return false;
  }
  const isUnderText = isText(above) && above.hashes === "" &&
    !above.isUnderline;
  const next: HeldPart | undefined = line.held[shared];
  if (next === undefined) {
    const isMore = isText(line) && line.hashes === "" &&
      above.held.length > shared;
    // A rule can be the underline of the text above.
    return isUnderText &&
      (isMore || !isText(line) && /^ *-+ *$/.test(line.text));
  }
  const beside = above.held[shared]?.key;
  const item = items.get(next.key);
  if (item === undefined) {
    return false;
  }
  const isFirst = beside === undefined || !items.has(beside);
  return isUnderText && isFirst &&
    (isBlank(line) && beside === undefined ||
      item.listType === "numbered" && parseInt(item.marker) !== 1);
}

// The lines of the selected texts as they are written where an edit parts them from
// the lines and the `#`s beside them: each with its emphasis and its links closed
// in it, and with a backslash where it would start as a marker does, or end as the
// line of a heading's `#`s can.
function partLines(markdown: MarkdownLines): MarkdownLines {
  const { lines } = markdown;
  const selected = new Set(
    lines.flatMap(({ isSelected, textIndex }) => isSelected ? [textIndex] : []),
  );
  const parted = lines.flatMap(({ textIndex, isUnderline }, i) =>
    textIndex !== undefined && selected.has(textIndex) && !isUnderline
      ? [i]
      : []
  );
  return mapLines(markdown, parted, (line) => {
    const lead = /^[ \t]*/.exec(line.text)![0];
    const text = line.closed ?? line.text.slice(lead.length);
    const escaped = line.hashes === ""
      ? escapeMarker(text)
      : text.replace(CLOSING_HASHES, "$1\\$2");
    return { ...line, text: lead + escaped };
  });
}

const CLOSING_HASHES = /(^|[ \t])(#+[ \t]*)$/;

function writeLines(markdown: MarkdownLines): string[] {
  const { lines, items } = markdown;
  return lines.map((line, index) => {
    const isMore = isMoreText(markdown, index);
    const parts = line.held.map(({ key, source, indent }) => {
      const item = items.get(key);
      if (item && linesOf(markdown, key)[0] === index) {
        return { written: item.lead + item.marker + item.space, isKept: true };
      }
      // A line that goes on with a text can be without what the others have.
      const isKept = source !== undefined && indent === (item?.indent ?? 0) &&
        (isMore || isBlank(line) || source.length >= (item?.indent ?? 1));
      const written = item ? " ".repeat(item.indent) : "> ";
      return { written: isKept ? source : written, isKept };
    });
    const written = parts.map(({ written }) => written).join("") +
      line.hashes + line.text;
    const isTrimmed = isBlankLine(markdown, index) && line.head === undefined &&
      parts.some(({ isKept }) => !isKept);
    return isTrimmed ? written.trimEnd() : written;
  });
}

function readDrawn(markdown: MarkdownLines): DrawnEdit {
  const { lines, items } = markdown;
  const texts: (DrawnText & { chars: MarkdownTextChar[] })[] = [];
  const places = new Map<number, { text: number; before: number }>();
  lines.forEach((line, i) => {
    const holder = line.held.at(-1)?.key;
    const isEmpty = isBlank(line) && holder !== undefined &&
      linesOf(markdown, holder).every((other, at) =>
        at === 0 ? other === i : isBlankLine(markdown, other)
      );
    if (!isText(line) && !isEmpty) {
      return;
    }
    if (isMoreText(markdown, i)) {
      const { chars } = texts.at(-1)!;
      chars.push(LINE_BREAK);
    } else {
      const marked = line.held.map(({ key }) => ({
        key,
        kind: items.get(key)?.listType ?? "blockquote",
      }));
      const heading = { key: `heading ${i}`, kind: `heading ${line.level}` };
      texts.push({
        marked: line.level > 0 ? [...marked, heading] : marked,
        ink: "",
        chars: [],
      });
    }
    const { chars } = texts.at(-1)!;
    places.set(i, { text: texts.length - 1, before: chars.length });
    chars.push(...line.chars);
  });
  const toPlace = (end: "anchor" | "head") => {
    const line = lines.findIndex((line) => line[end] !== undefined);
    const place = places.get(line);
    if (place === undefined) {
      return undefined;
    }
    const { chars, spaces } = lines[line][end]!;
    const drawn = toDrawnPlace(
      place.text,
      texts[place.text].chars.slice(0, place.before + chars),
    );
    return { ...drawn, spaces: drawn.spaces + spaces };
  };
  const [anchor, head] = [toPlace("anchor"), toPlace("head")];
  return {
    texts: texts.map(({ marked, chars }) => ({ marked, ink: readInk(chars) })),
    selection: anchor && head
      ? { anchor, head }
      : { blankLine: lines.findIndex((line) => line.head !== undefined) },
  };
}

const LINE_BREAK: MarkdownTextChar = {
  char: "\n",
  from: 0,
  to: 0,
  style: { bold: false, italic: false, code: false },
};
