// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  Coordinates,
  Dimensions,
  type FontWeight,
  type LineStyle,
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
  MeasuredFormattedLine,
  MeasuredFormattedRun,
  MeasuredFormattedText,
} from "../types.ts";

// =============================================================================
// measureFormattedText
// =============================================================================

export function measureFormattedText(
  rc: RenderContext,
  text: FormattedText,
  maxWidth: number,
  alignH: "left" | "center" | "right",
  linkColor: string,
  linkUnderline: boolean,
): MeasuredFormattedText {
  if (text.runs.length === 0) {
    return {
      lines: [],
      dims: new Dimensions({ w: 0, h: 0 }),
      baseStyle: text.baseStyle,
      linkUnderline,
      maxWidth,
      alignH,
    };
  }

  const measuredChunks = measureChunks(
    rc,
    text.runs,
    text.baseStyle,
    linkColor,
    text.codeStyle,
  );
  const lines = wrapIntoLines(measuredChunks, maxWidth, linkUnderline);
  const lineHeight = formattedLineHeight(text.baseStyle);
  assignYPositions(lines, lineHeight);

  const totalHeight = lines.length * lineHeight;
  const maxLineWidth = Math.max(...lines.map((l) => l.totalWidth), 0);

  return {
    lines,
    dims: new Dimensions({ w: maxLineWidth, h: totalHeight }),
    baseStyle: text.baseStyle,
    linkUnderline,
    maxWidth,
    alignH,
  };
}

// =============================================================================
// renderFormattedText
// =============================================================================

export function renderFormattedText(
  rc: RenderContext,
  mText: MeasuredFormattedText,
  position: Coordinates,
): void {
  const placed = placeRuns(mText, position);

  // Backgrounds first, so a padded box on one line never covers the
  // descenders of the line above. Adjacent runs of one code span share a box.
  for (const box of coalesceBackgrounds(placed)) {
    rc.rRect(box.rcd, { fillColor: box.color, rectRadius: box.radius });
  }

  for (const placedRun of placed) {
    const { run, textX, runY } = placedRun;
    rc.rText(
      run.mText,
      { x: textX, y: runY },
      "left",
      "top",
      run.link?.url,
    );

    const underline = underlineStroke(placedRun);
    if (underline) {
      rc.rLine(underline.coords, underline.style);
    }
  }
}

// =============================================================================
// Internal Helpers
// =============================================================================

type PlacedRun = { run: MeasuredFormattedRun; textX: number; runY: number };

type BackgroundBox = {
  rcd: { x: number; y: number; w: number; h: number };
  color: string;
  radius: number;
};

type MeasuredChunk = {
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
};

type StyledRun = {
  ti: TextInfoUnkeyed;
  link?: { url: string };
  codeBackgroundColor?: string;
  spaceMText: MeasuredText;
};

type RunPart = { run: StyledRun; text: string };

type RunChunk =
  & Pick<MeasuredChunk, "mText" | "isSpace" | "isBreak" | "breakAfter">
  & { run: StyledRun };

// Inline code background box, in em of the code font size (padding mirrors
// the HTML renderer's `px-[0.4em] py-[0.2em]`; HTML's `rounded` is the app's
// fixed --radius, approximated here as an em).
const INLINE_CODE_PADDING_H_EM = 0.4;
const INLINE_CODE_PADDING_V_EM = 0.2;
const INLINE_CODE_RADIUS_EM = 0.25;

function coalesceBackgrounds(placed: PlacedRun[]): BackgroundBox[] {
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
  return boxes;
}

function formattedLineHeight(baseStyle: TextInfoUnkeyed): number {
  return baseStyle.fontSize * baseStyle.lineHeight;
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
  mText: MeasuredFormattedText,
  position: Coordinates,
): PlacedRun[] {
  const placed: PlacedRun[] = [];
  for (const line of mText.lines) {
    const box = formattedLineBox(mText, line, position);
    for (const run of line.runs) {
      const runBaseline = run.mText.lines[0]?.y ?? 0;
      const runY = box.y() + line.maxBaseline - runBaseline;
      const textX = box.x() + run.x + (run.background?.paddingLeft ?? 0);
      placed.push({ run, textX, runY });
    }
  }
  return placed;
}

function underlineStroke(
  { run, textX, runY }: PlacedRun,
): { coords: Coordinates[]; style: LineStyle } | undefined {
  if (run.underline === undefined) {
    return undefined;
  }
  const y = runY + run.underline.yOffset;
  return {
    coords: [
      new Coordinates([textX, y]),
      new Coordinates([textX + run.mText.dims.w(), y]),
    ],
    style: {
      strokeWidth: 1,
      strokeColor: run.underline.color,
      lineDash: "solid",
      show: true,
    },
  };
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
  linkColor: string,
  codeStyle: InlineCodeStyle | undefined,
): MeasuredChunk[] {
  // Cache space measurement - space width is consistent across style variants
  const spaceMText = rc.mText(" ", baseStyle, 99999);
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
      mText: rc.mText("", run.ti, 99999),
      isSpace: false,
      isBreak: true,
      breakAfter: false,
    }];
  }
  if (!isWord(text)) {
    return [{
      run,
      mText: run.spaceMText,
      isSpace: true,
      isBreak: false,
      breakAfter: false,
    }];
  }
  return cutWord(rc, group);
}

// A word is cut where the render context's measurer breaks it, the lines it
// gives the word at no width, so markdown wraps a word where a figure's text
// does. The measurer breaks at a joint whatever the font, so a word over
// several runs is measured whole in its first run's style, and each run's
// part is cut where a line ends inside it or at its end. A word in one run on
// one line keeps that measure, which is its measure on one line.
function cutWord(rc: RenderContext, parts: RunPart[]): RunChunk[] {
  const word = rc.mText(
    parts.map((part) => part.text).join(""),
    parts[0].run.ti,
    0,
  );
  if (parts.length === 1 && word.lines.length === 1) {
    return [{
      run: parts[0].run,
      mText: word,
      isSpace: false,
      isBreak: false,
      breakAfter: false,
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
    return bounds.slice(1).map((pieceEnd, j): RunChunk => ({
      run,
      mText: rc.mText(
        text.slice(bounds[j] - start, pieceEnd - start),
        run.ti,
        99999,
      ),
      isSpace: false,
      isBreak: false,
      breakAfter: isLineEnd.has(pieceEnd),
    }));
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
    return { ...chunk, ti, link, width: chunk.mText.dims.w() };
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
    width: chunk.mText.dims.w() + background.paddingLeft +
      background.paddingRight,
    background,
  };
}

// A line breaks only after a space or a chunk the measurer breaks its word
// after (`breakAfter`): chunks glued by a style boundary (`x`. or
// **bold**tail) move to the next line together, and a glued run wider than
// the line overflows like any single long word.
function wrapIntoLines(
  chunks: MeasuredChunk[],
  maxWidth: number,
  linkUnderline: boolean,
): MeasuredFormattedLine[] {
  const lines: MeasuredFormattedLine[] = [];
  let current: MeasuredChunk[] = [];
  let lineWidth = 0;

  const flush = () => {
    lines.push(finalizeLine(current, linkUnderline));
    current = [];
    lineWidth = 0;
  };

  for (const chunk of chunks) {
    if (chunk.isBreak) {
      flush();
      continue;
    }

    if (lineWidth + chunk.width > maxWidth && current.length > 0) {
      if (chunk.isSpace) {
        flush();
        continue;
      }
      const lastBreak = current.map((c) => c.isSpace || c.breakAfter)
        .lastIndexOf(true);
      if (lastBreak === current.length - 1) {
        flush();
      } else if (lastBreak >= 0) {
        const glued = current.slice(lastBreak + 1);
        current = current.slice(0, lastBreak + 1);
        flush();
        current = glued;
        lineWidth = glued.reduce((w, c) => w + c.width, 0);
      }
    }

    if (!chunk.isSpace || current.length > 0) {
      current.push(chunk);
      lineWidth += chunk.width;
    }
  }

  if (current.length > 0) {
    flush();
  }

  if (lines.length === 0) {
    lines.push({ runs: [], y: 0, totalWidth: 0, maxBaseline: 0 });
  }

  return lines;
}

function finalizeLine(
  chunks: MeasuredChunk[],
  linkUnderline: boolean,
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

  const maxBaseline = runs.reduce((max, run) => {
    const baseline = run.mText.lines[0]?.y ?? 0;
    return Math.max(max, baseline);
  }, 0);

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
