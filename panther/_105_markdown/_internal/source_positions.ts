// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type { MarkdownItToken } from "../types.ts";

// markdown-it gives each block its lines, and no place to a char or a marker.
// `recordSourcePositions` has a parser record both as it reads, in the
// `SourcePositions` its `env` holds: they belong to the one parse that is given
// them, and a parse that is given none records none, because the page splitter
// parses often and reads no place. The rules match nothing, and the states do
// all that markdown-it's do, so the tokens are the ones it gives without them.

export type SourcePositions = {
  // The source as markdown-it reads it: "\n" for each "\r\n" and "\r", and no
  // null char. Every place below is in it.
  read: string;
  // By the token that opens a quote, an item or a heading.
  marked: Map<MarkdownItToken, MarkedLines>;
  // By a token of a text: where it starts in the content of the inline token
  // that holds it.
  starts: Map<MarkdownItToken, number>;
  // By the children of an inline token: where what they draw comes from, in
  // drawing order.
  runs: Map<MarkdownItToken[], SourceRun[]>;
};

// A quote's, an item's or a heading's markers and lines, as `MarkdownMarker` has
// them.
export type MarkedLines = {
  markers: { from: number; to: number }[];
  firstLine: number;
  lastLine: number;
};

// `length` drawn chars, and where they come from in an inline token's content:
// the first from `from` and each other from the char after, or, where `to` is
// set, each from the whole of `from` to `to` (an entity, a decoded url, a
// `<br>`).
export type SourceRun = { length: number; from: number; to?: number };

// What is read here of a markdown-it parser and its states, which panther checks
// without `@types/markdown-it` and an app can check with it.
type RecordableParser = {
  block: { State: StateClass<BlockState> };
  inline: {
    State: StateClass<InlineState>;
    ruler: Ruler<(state: InlineState, silent: boolean) => boolean>;
    ruler2: Ruler<(state: InlineState) => boolean>;
  };
  core: { ruler: Ruler<(state: Pick<ParserState, "src" | "env">) => void> };
};

type StateClass<State> = new (...args: never[]) => State;

type Ruler<Rule> = {
  before(beforeName: string, ruleName: string, rule: Rule): void;
};

type ParserState = {
  src: string;
  env: { positions?: SourcePositions };
  tokens: MarkdownItToken[];
  push(type: string, tag: string, nesting: Nesting): MarkdownItToken;
};

type Nesting = MarkdownItToken["nesting"];

type BlockState = ParserState & {
  line: number;
  // By line: its start, after the markers of the quotes that hold it; its end;
  // and the length of its indent.
  bMarks: number[];
  eMarks: number[];
  tShift: number[];
  isEmpty(line: number): boolean;
  skipChars(from: number, charCode: number): number;
};

type InlineState = ParserState & {
  pos: number;
  // The text that is read and in no token yet.
  pending: string;
  pushPending(): MarkdownItToken;
};

export function createSourcePositions(): SourcePositions {
  return {
    read: "",
    marked: new Map(),
    starts: new Map(),
    runs: new Map(),
  };
}

export function recordSourcePositions(parser: RecordableParser): void {
  class RecordingBlockState extends parser.block.State {
    private readonly holders: MarkdownItToken[] = [];

    override push(type: string, tag: string, nesting: Nesting) {
      const token = super.push(type, tag, nesting);
      const { positions } = this.env;
      if (positions === undefined) return token;
      switch (type) {
        case "blockquote_open":
        case "list_item_open":
          this.holders.push(token);
          break;
        case "blockquote_close": {
          const { length: depth } = this.holders.filter(({ type }) =>
            type === "blockquote_open"
          );
          const open = this.holders.pop()!;
          positions.marked.set(open, readQuoteLines(this, open, depth));
          break;
        }
        case "list_item_close": {
          const open = this.holders.pop()!;
          positions.marked.set(open, readItemLines(this, open));
          break;
        }
        case "heading_close": {
          const open = this.tokens.at(-3)!;
          positions.marked.set(open, readHeadingLines(this, open));
          break;
        }
      }
      return token;
    }
  }
  parser.block.State = RecordingBlockState;

  class RecordingInlineState extends parser.inline.State {
    private start = 0;
    private pendingStart = 0;
    private lastPushed?: MarkdownItToken;

    // A step starts at `pos`: one rule reads on from it, or the char at it goes
    // to `pending`.
    startStep(): void {
      this.start = this.pos;
      this.lastPushed = undefined;
      if (this.pending === "") this.pendingStart = this.pos;
    }

    override pushPending() {
      const token = super.pushPending();
      this.env.positions?.starts.set(token, this.pendingStart);
      return token;
    }

    // One step pushes a token for each `*` of a run, and gives each its text
    // once it is pushed.
    override push(type: string, tag: string, nesting: Nesting) {
      const token = super.push(type, tag, nesting);
      this.start += this.lastPushed?.content.length ?? 0;
      this.lastPushed = token;
      this.env.positions?.starts.set(token, this.start);
      return token;
    }
  }
  parser.inline.State = RecordingInlineState;

  parser.core.ruler.before("block", "record_read", ({ env, src }) => {
    if (env.positions) env.positions.read = src;
  });
  parser.inline.ruler.before("text", "start_step", (state, silent) => {
    if (!silent && state instanceof RecordingInlineState) state.startStep();
    return false;
  });
  // By here the markers of emphasis have no text, and no text is joined. What
  // markdown-it does to the texts from here on keeps their order and length: it
  // joins them, and curls their quotes.
  parser.inline.ruler2.before("fragments_join", "read_runs", (state) => {
    const { env: { positions }, tokens } = state;
    positions?.runs.set(
      tokens,
      tokens.flatMap((token, i) =>
        readRuns(state.src, positions.starts.get(token)!, token, tokens[i - 1])
      ),
    );
    return false;
  });
}

export function isLineBreak(token: MarkdownItToken): boolean {
  return token.type === "softbreak" || token.type === "hardbreak" ||
    (token.type === "html_inline" && /^<br\s*\/?>$/i.test(token.content));
}

function firstCharOf(state: BlockState, line: number): number {
  return state.bMarks[line] + state.tShift[line];
}

// A line's start is after the markers of the quotes that hold it, so in the
// quote at `depth` it is after that many. A line after fewer carries on a
// paragraph of the quote without the quote's marker, or is a blank line after
// the quote, which markdown-it counts in where the quote is empty.
function readQuoteLines(
  state: BlockState,
  open: MarkdownItToken,
  depth: number,
): MarkedLines {
  const firstLine = open.map![0];
  const markers: MarkedLines["markers"] = [];
  let lastLine = firstLine;
  for (let line = firstLine; line < state.line; line++) {
    const lineStart = line === 0 ? 0 : state.eMarks[line - 1] + 1;
    const before = state.src.slice(lineStart, state.bMarks[line]);
    const isMarked = before.split(">").length - 1 === depth;
    if (isMarked) {
      const from = lineStart + before.lastIndexOf(">");
      markers.push({ from, to: from + 1 });
    }
    if (isMarked || !state.isEmpty(line)) lastLine = line;
  }
  return { markers, firstLine, lastLine };
}

function readItemLines(state: BlockState, open: MarkdownItToken): MarkedLines {
  const firstLine = open.map![0];
  let lastLine = state.line - 1;
  while (lastLine > firstLine && state.isEmpty(lastLine)) lastLine--;
  const from = firstCharOf(state, firstLine);
  // `info` holds a number's digits.
  const to = from + open.info.length + 1;
  return { markers: [{ from, to }], firstLine, lastLine };
}

function readHeadingLines(
  state: BlockState,
  open: MarkdownItToken,
): MarkedLines {
  // The line of the `#`s, or of the underline.
  const lastLine = state.line - 1;
  const from = firstCharOf(state, lastLine);
  const to = state.skipChars(from, state.src.charCodeAt(from));
  return { markers: [{ from, to }], firstLine: open.map![0], lastLine };
}

// The line an inline token's content starts on, `lines` being those of the
// source as markdown-it reads it. It is the token's first line but where that
// holds only no-break spaces, which markdown-it trims before 14.2.
export function firstLineOf(
  { content, map }: MarkdownItToken,
  lines: string[],
): number {
  const [firstLine, endLine] = map!;
  const [start] = content.split("\n");
  return firstLine +
    lines.slice(firstLine, endLine).findIndex((line) => line.includes(start));
}

function readRuns(
  source: string,
  from: number,
  token: MarkdownItToken,
  before: MarkdownItToken | undefined,
): SourceRun[] {
  if (isLineBreak(token)) {
    return token.type === "html_inline"
      ? [{ length: 1, from, to: from + token.content.length }]
      : [{ length: 1, from: source[from] === "\\" ? from + 1 : from }];
  }
  const { type, content, markup, info } = token;
  const { length } = content;
  switch (type) {
    case "text":
      return before?.type === "link_open" && before.info === "auto"
        ? [readAutolinkRun(source, from + 1, content)]
        : [{ length, from }];
    case "text_special":
      return info === "entity"
        ? [{ length, from, to: from + markup.length }]
        : [{ length, from: from + markup.length - length }];
    case "code_inline":
      return [readCodeRun(source, from + markup.length, content)];
    default:
      return [];
  }
}

// An autolink's text is its url, some of whose chars markdown-it decodes.
function readAutolinkRun(
  source: string,
  from: number,
  content: string,
): SourceRun {
  const { length } = content;
  const to = source.indexOf(">", from);
  return source.slice(from, to) === content
    ? { length, from }
    : { length, from, to };
}

// markdown-it takes a space off each end of a code span that has one at both.
function readCodeRun(source: string, from: number, content: string): SourceRun {
  const { length } = content;
  const read = source.slice(from, from + length + 1).replaceAll("\n", " ");
  return { length, from: read === `${content}\`` ? from : from + 1 };
}
