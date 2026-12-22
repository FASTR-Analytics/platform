// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  type AlignH,
  type Coordinates,
  type FontWeight,
  hitIdentity,
  LINK_ITEM_KEY,
  type MarkdownBlockLine,
  type MarkdownBlockRun,
  type MarkdownBlockText,
  markdownRunRcd,
  type MeasuredText,
  RectCoordsDims,
  type RenderContext,
  type TextInfoUnkeyed,
} from "../deps.ts";
import type {
  FormattedRun,
  FormattedRunStyle,
  FormattedText,
  InlineCodeStyle,
} from "../types.ts";

// The text wrapped at maxWidth, its top-left corner at `position`.
export function measureFormattedText(
  rc: RenderContext,
  text: FormattedText,
  position: Coordinates,
  maxWidth: number,
  alignH: AlignH,
  linkColor: string,
  linkUnderline: boolean,
): MarkdownBlockText {
  // A space is as wide in every style variant of a face, so it is measured once.
  const spaceMText = rc.mText(" ", text.baseStyle, 99999);
  const measuredChunks = measureChunks(
    rc,
    text.runs,
    text.baseStyle,
    spaceMText,
    linkColor,
    text.codeStyle,
  );
  const lines = wrapIntoLines(
    rc,
    measuredChunks,
    maxWidth,
    linkUnderline,
    firstLineBaseline(spaceMText),
  );
  assignYPositions(lines, formattedLineHeight(text.baseStyle));
  return placeText(
    { lines, baseStyle: text.baseStyle, maxWidth, alignH },
    position,
  );
}

// How far below a text's top its first line's baseline is.
export function firstLineBaseline(mText: MeasuredText): number {
  return mText.lines.at(0)?.y ?? 0;
}

export function formattedLineHeight(baseStyle: TextInfoUnkeyed): number {
  return baseStyle.fontSize * baseStyle.lineHeight;
}

// Each line of a measured text as a run, its left edge at x and the first
// line's baseline at `baseline`.
export function measuredTextToRuns(
  mText: MeasuredText,
  x: number,
  baseline: number,
): MarkdownBlockRun[] {
  const ascent = firstLineBaseline(mText);
  const descent = mText.dims.h() - (mText.lines.at(-1)?.y ?? 0);
  return mText.lines.map((line) => ({
    text: line.text,
    x,
    baseline: baseline + (line.y - ascent),
    width: line.w,
    ti: mText.ti,
    ascent,
    descent,
  }));
}

type MeasuredFormattedRun = {
  mText: MeasuredText;
  // From its line's left.
  x: number;
  underline?: {
    yOffset: number;
    color: string;
  };
  link?: { url: string };
  // Padded background behind the run (inline code); the run's `x` is the
  // background's left edge, text starts `paddingLeft` inside it. Adjacent
  // runs of one span share a box, so only its outer edges carry padding.
  background?: {
    color: string;
    paddingLeft: number;
    paddingRight: number;
    paddingV: number;
    radius: number;
  };
};

type MeasuredFormattedLine = {
  runs: MeasuredFormattedRun[];
  y: number;
  totalWidth: number;
  maxBaseline: number;
};

type MeasuredFormattedText = {
  lines: MeasuredFormattedLine[];
  baseStyle: TextInfoUnkeyed;
  maxWidth: number;
  alignH: AlignH;
};

type PlacedRun = { run: MeasuredFormattedRun; textX: number; runY: number };

type BackgroundBox = {
  rcd: { x: number; y: number; w: number; h: number };
  color: string;
  radius: number;
};

type MeasuredChunk = {
  text: string;
  mText: MeasuredText;
  ti: TextInfoUnkeyed;
  link?: { url: string };
  // Full advance of the chunk on the line (text width plus any background
  // padding); `mText.dims.w()` is the text alone.
  width: number;
  background?: MeasuredFormattedRun["background"];
  isSpace: boolean;
  isBreak: boolean;
  // The measurer breaks the chunk's word after it, so a line may end here
  // with no space after it.
  breakAfter: boolean;
  // The next chunk is the next piece of this chunk's word in the same run, so
  // on one line the two are one text.
  joinsNext: boolean;
  // The chunks a joined chunk was made from, each but the last ending where
  // a line may end.
  pieces?: MeasuredChunk[];
};

type StyledRun = {
  ti: TextInfoUnkeyed;
  link?: { url: string };
  codeBackgroundColor?: string;
  spaceMText: MeasuredText;
};

type RunPart = { run: StyledRun; text: string };

type RunChunk =
  & Pick<
    MeasuredChunk,
    "text" | "mText" | "isSpace" | "isBreak" | "breakAfter" | "joinsNext"
  >
  & { run: StyledRun };

// Inline code background box, in em of the code font size (padding mirrors
// the HTML renderer's `px-[0.4em] py-[0.2em]`; HTML's `rounded` is the app's
// fixed --radius, approximated here as an em).
const INLINE_CODE_PADDING_H_EM = 0.4;
const INLINE_CODE_PADDING_V_EM = 0.2;
const INLINE_CODE_RADIUS_EM = 0.25;

// The boxes behind one line's inline code, adjacent runs of one span sharing
// one.
function coalesceBackgrounds(placed: PlacedRun[]): MarkdownBlockText["boxes"] {
  const boxes: BackgroundBox[] = [];
  let open: BackgroundBox | undefined;
  let openRunY: number | undefined;
  for (const { run, textX, runY } of placed) {
    const bg = run.background;
    if (!bg) {
      open = undefined;
      continue;
    }
    const left = textX - bg.paddingLeft;
    const right = textX + run.mText.dims.w() + bg.paddingRight;
    const contiguous = open !== undefined && openRunY === runY &&
      open.color === bg.color &&
      Math.abs(open.rcd.x + open.rcd.w - left) < 0.01;
    if (contiguous && open) {
      open.rcd.w = right - open.rcd.x;
      continue;
    }
    open = {
      rcd: {
        x: left,
        y: runY - bg.paddingV,
        w: right - left,
        h: run.mText.dims.h() + bg.paddingV * 2,
      },
      color: bg.color,
      radius: bg.radius,
    };
    openRunY = runY;
    boxes.push(open);
  }
  return boxes.map((box) => ({ ...box, rcd: new RectCoordsDims(box.rcd) }));
}

// The box a line's runs are placed in: at its alignment within the text's
// width, as wide as its runs but its trailing spaces, one base line tall.
function formattedLineBox(
  mText: MeasuredFormattedText,
  line: MeasuredFormattedLine,
  position: Coordinates,
): RectCoordsDims {
  const x = mText.alignH === "left"
    ? position.x()
    : mText.alignH === "right"
    ? position.x() + mText.maxWidth - line.totalWidth
    : position.x() + (mText.maxWidth - line.totalWidth) / 2;
  return new RectCoordsDims({
    x,
    y: position.y() + line.y,
    w: line.totalWidth,
    h: formattedLineHeight(mText.baseStyle),
  });
}

function placeRuns(
  line: MeasuredFormattedLine,
  box: RectCoordsDims,
): PlacedRun[] {
  return line.runs.map((run) => ({
    run,
    textX: box.x() + run.x + (run.background?.paddingLeft ?? 0),
    runY: box.y() + line.maxBaseline - firstLineBaseline(run.mText),
  }));
}

function placeText(
  mText: MeasuredFormattedText,
  position: Coordinates,
): MarkdownBlockText {
  const placed = mText.lines.map((line) => {
    const box = formattedLineBox(mText, line, position);
    return { line, box, runs: placeRuns(line, box) };
  });
  return {
    alignH: mText.alignH,
    alignRcd: new RectCoordsDims({
      x: position.x(),
      y: position.y(),
      w: mText.maxWidth,
      h: mText.lines.length * formattedLineHeight(mText.baseStyle),
    }),
    ti: mText.baseStyle,
    boxes: placed.flatMap(({ runs }) => coalesceBackgrounds(runs)),
    lines: placed.map(({ line, box, runs }): MarkdownBlockLine => {
      const baseline = box.y() + line.maxBaseline;
      return {
        x: box.x(),
        top: box.y(),
        baseline,
        width: line.totalWidth,
        runs: runs.flatMap((run) => placedRunToBlockRuns(run, baseline)),
      };
    }),
  };
}

// A formatted run is measured on one line, so it gives one block run.
function placedRunToBlockRuns(
  { run, textX, runY }: PlacedRun,
  baseline: number,
): MarkdownBlockRun[] {
  const { mText, link, underline, background } = run;
  return measuredTextToRuns(mText, textX, baseline).map((textRun) => ({
    ...textRun,
    link: link?.url,
    underline: underline && {
      y: runY + underline.yOffset,
      color: underline.color,
    },
    codeBackground: background?.color,
    ...hitIdentity(
      link && { [LINK_ITEM_KEY]: link.url },
      "link",
      markdownRunRcd(textRun),
    ),
  }));
}

function resolveRunStyle(
  baseStyle: TextInfoUnkeyed,
  runStyle: FormattedRunStyle,
): TextInfoUnkeyed {
  if (runStyle === "normal") {
    return baseStyle;
  }

  const isBold = runStyle === "bold" || runStyle === "bold-italic";
  const isItalic = runStyle === "italic" || runStyle === "bold-italic";

  return {
    ...baseStyle,
    font: {
      ...baseStyle.font,
      weight: isBold
        ? Math.max(baseStyle.font.weight, 700) as FontWeight
        : baseStyle.font.weight,
      italic: isItalic ? true : baseStyle.font.italic,
    },
  };
}

function measureChunks(
  rc: RenderContext,
  runs: FormattedRun[],
  baseStyle: TextInfoUnkeyed,
  spaceMText: MeasuredText,
  linkColor: string,
  codeStyle: InlineCodeStyle | undefined,
): MeasuredChunk[] {
  const code = codeStyle && {
    style: codeStyle,
    spaceMText: rc.mText(" ", codeStyle.textInfo, 99999),
  };

  const parts = runs.flatMap((run): RunPart[] => {
    const runCode = run.isCode ? code : undefined;
    const styled = resolveRunStyle(
      runCode?.style.textInfo ?? baseStyle,
      run.style,
    );
    const styledRun: StyledRun = {
      ti: run.link ? { ...styled, color: linkColor } : styled,
      link: run.link,
      codeBackgroundColor: runCode?.style.backgroundColor,
      spaceMText: runCode?.spaceMText ?? spaceMText,
    };
    return run.text.split(/(\s+|\n)/).filter((p) => p.length > 0)
      .map((text) => ({ run: styledRun, text }));
  });
  const chunks = groupWords(parts).flatMap((group) => cutGroup(rc, group));
  return chunks.map((chunk, i) =>
    buildMeasuredChunk(
      chunk,
      chunks[i - 1]?.run !== chunk.run,
      chunks[i + 1]?.run !== chunk.run,
    )
  );
}

function isWord(text: string): boolean {
  return !/^\s+$/.test(text);
}

// A word may span runs (`**pre**-existing`), so the parts with no whitespace
// between them are cut as one word.
function groupWords(parts: RunPart[]): RunPart[][] {
  return parts.reduce<RunPart[][]>((groups, part) => {
    const last = groups.at(-1);
    if (last && isWord(part.text) && isWord(last[0].text)) {
      last.push(part);
    } else {
      groups.push([part]);
    }
    return groups;
  }, []);
}

function cutGroup(rc: RenderContext, group: RunPart[]): RunChunk[] {
  const [{ run, text }] = group;
  if (text === "\n") {
    return [{
      run,
      text: "",
      mText: rc.mText("", run.ti, 99999),
      isSpace: false,
      isBreak: true,
      breakAfter: false,
      joinsNext: false,
    }];
  }
  if (!isWord(text)) {
    return [{
      run,
      text: " ",
      mText: run.spaceMText,
      isSpace: true,
      isBreak: false,
      breakAfter: false,
      joinsNext: false,
    }];
  }
  return cutWord(rc, group);
}

// A word is cut where the render context's measurer breaks it, the lines it
// gives the word at no width, so markdown wraps a word where a figure's text
// does. The measurer breaks at a joint whatever the font, so a word over
// several runs is measured whole in its first run's style, and each run's
// part is cut where a line ends inside it or at its end. A word in one run on
// one line keeps that measure, which is its measure on one line. The pieces
// of a run's part that land on one line are joined again (joinPieces).
function cutWord(rc: RenderContext, parts: RunPart[]): RunChunk[] {
  const word = rc.mText(
    parts.map((part) => part.text).join(""),
    parts[0].run.ti,
    0,
  );
  if (parts.length === 1 && word.lines.length === 1) {
    return [{
      run: parts[0].run,
      text: parts[0].text,
      mText: word,
      isSpace: false,
      isBreak: false,
      breakAfter: false,
      joinsNext: false,
    }];
  }
  const lineEnds = endOffsets(word.lines.map((line) => line.text)).slice(
    0,
    -1,
  );
  const isLineEnd = new Set(lineEnds);
  const partEnds = endOffsets(parts.map((part) => part.text));
  return parts.flatMap(({ run, text }, i) => {
    const end = partEnds[i];
    const start = end - text.length;
    const bounds = [
      start,
      ...lineEnds.filter((e) => e > start && e < end),
      end,
    ];
    return bounds.slice(1).map((pieceEnd, j): RunChunk => {
      const piece = text.slice(bounds[j] - start, pieceEnd - start);
      return {
        run,
        text: piece,
        mText: rc.mText(piece, run.ti, 99999),
        isSpace: false,
        isBreak: false,
        breakAfter: isLineEnd.has(pieceEnd),
        joinsNext: pieceEnd < end,
      };
    });
  });
}

function endOffsets(texts: string[]): number[] {
  const ends: number[] = [];
  for (const text of texts) {
    ends.push((ends.at(-1) ?? 0) + text.length);
  }
  return ends;
}

function buildMeasuredChunk(
  { run, ...chunk }: RunChunk,
  startsRun: boolean,
  endsRun: boolean,
): MeasuredChunk {
  const { ti, link, codeBackgroundColor } = run;
  if (codeBackgroundColor === undefined || chunk.isBreak) {
    return { ...chunk, ti, link, width: chunkWidth(chunk.mText, undefined) };
  }
  // A code span splits into chunks like any run; its outer padding sits on
  // its first and last chunk only, so a span wrapped across lines reads as
  // one box sliced at the line edge (as CSS box-decoration-break: slice).
  const paddingH = ti.fontSize * INLINE_CODE_PADDING_H_EM;
  const background = {
    color: codeBackgroundColor,
    paddingLeft: startsRun ? paddingH : 0,
    paddingRight: endsRun ? paddingH : 0,
    paddingV: ti.fontSize * INLINE_CODE_PADDING_V_EM,
    radius: ti.fontSize * INLINE_CODE_RADIUS_EM,
  };
  return {
    ...chunk,
    ti,
    link,
    width: chunkWidth(chunk.mText, background),
    background,
  };
}

function chunkWidth(
  mText: MeasuredText,
  background: MeasuredChunk["background"],
): number {
  return mText.dims.w() + (background?.paddingLeft ?? 0) +
    (background?.paddingRight ?? 0);
}

// A word is cut only so a line may end inside it, so the pieces of one run's
// part that share a line are one text, measured and drawn whole: the line is
// set as it is with the word uncut, kerned across each cut.
function joinPieces(rc: RenderContext, pieces: MeasuredChunk[]): MeasuredChunk {
  if (pieces.length === 1) {
    return pieces[0];
  }
  const first = pieces[0];
  const last = pieces[pieces.length - 1];
  const text = pieces.map((piece) => piece.text).join("");
  const mText = rc.mText(text, first.ti, 99999);
  const background = first.background && last.background && {
    ...first.background,
    paddingRight: last.background.paddingRight,
  };
  return {
    ...last,
    text,
    mText,
    width: chunkWidth(mText, background),
    background,
    pieces,
  };
}

// A line that overflows ends after the last space or cut it holds, and the
// chunks glued after it move to the next line. A joined chunk holds a cut
// after each of its pieces but the last.
function splitAtLastBreak(
  rc: RenderContext,
  line: MeasuredChunk[],
): { kept: MeasuredChunk[]; moved: MeasuredChunk[] } | undefined {
  for (let i = line.length - 1; i >= 0; i--) {
    const { isSpace, breakAfter, pieces } = line[i];
    if (isSpace || breakAfter) {
      return { kept: line.slice(0, i + 1), moved: line.slice(i + 1) };
    }
    if (pieces) {
      return {
        kept: [...line.slice(0, i), joinPieces(rc, pieces.slice(0, -1))],
        moved: [pieces[pieces.length - 1], ...line.slice(i + 1)],
      };
    }
  }
  return undefined;
}

// A line breaks only after a space or a chunk the measurer breaks its word
// after (`breakAfter`): chunks glued by a style boundary (`x`. or
// **bold**tail) move to the next line together, and a glued run wider than
// the line overflows like any single long word. A chunk that continues the
// line's last chunk's word in its run joins it, and the line's width counts
// the joined text. A text with no run has one line, and a line with no run has
// its style's baseline.
function wrapIntoLines(
  rc: RenderContext,
  chunks: MeasuredChunk[],
  maxWidth: number,
  linkUnderline: boolean,
  styleBaseline: number,
): MeasuredFormattedLine[] {
  const lines: MeasuredFormattedLine[] = [];
  let current: MeasuredChunk[] = [];
  let lineWidth = 0;

  const flush = () => {
    lines.push(finalizeLine(current, linkUnderline, styleBaseline));
    current = [];
    lineWidth = 0;
  };

  for (const chunk of chunks) {
    if (chunk.isBreak) {
      flush();
      continue;
    }

    const last = current.at(-1);
    const joined = last?.joinsNext
      ? joinPieces(rc, [...(last.pieces ?? [last]), chunk])
      : undefined;
    const widthWith = last && joined
      ? lineWidth - last.width + joined.width
      : lineWidth + chunk.width;

    if (widthWith > maxWidth && current.length > 0) {
      if (chunk.isSpace) {
        flush();
        continue;
      }
      const split = splitAtLastBreak(rc, current);
      if (split) {
        current = split.kept;
        flush();
        current = [...split.moved, chunk];
        lineWidth = current.reduce((w, c) => w + c.width, 0);
        continue;
      }
    }

    if (joined) {
      current[current.length - 1] = joined;
      lineWidth = widthWith;
    } else if (!chunk.isSpace || current.length > 0) {
      current.push(chunk);
      lineWidth = widthWith;
    }
  }

  if (current.length > 0 || lines.length === 0) {
    flush();
  }

  return lines;
}

function finalizeLine(
  chunks: MeasuredChunk[],
  linkUnderline: boolean,
  styleBaseline: number,
): MeasuredFormattedLine {
  const runs: MeasuredFormattedRun[] = [];
  let x = 0;
  for (const chunk of chunks) {
    const run: MeasuredFormattedRun = { mText: chunk.mText, x };
    if (chunk.background) {
      run.background = chunk.background;
    }
    if (chunk.link) {
      run.link = chunk.link;
      if (linkUnderline) {
        run.underline = {
          yOffset: chunk.ti.fontSize * 1.1,
          color: chunk.ti.color,
        };
      }
    }
    runs.push(run);
    x += chunk.width;
  }

  let trimmedWidth = x;
  for (let i = chunks.length - 1; i >= 0 && chunks[i].isSpace; i--) {
    trimmedWidth -= chunks[i].width;
  }

  const maxBaseline = runs.length === 0 ? styleBaseline : runs.reduce(
    (max, run) => Math.max(max, firstLineBaseline(run.mText)),
    0,
  );

  return { runs, y: 0, totalWidth: trimmedWidth, maxBaseline };
}

function assignYPositions(
  lines: MeasuredFormattedLine[],
  lineHeight: number,
): void {
  let y = 0;
  for (const line of lines) {
    line.y = y;
    y += lineHeight;
  }
}
