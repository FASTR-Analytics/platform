// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  type AlignH,
  Coordinates,
  Dimensions,
  getListLevelStyle,
  type MeasuredText,
  type MergedListLevel,
  type MergedMarkdownStyle,
  RectCoordsDims,
  type RenderContext,
  type TextInfoUnkeyed,
} from "../deps.ts";
import type {
  DrawableMarkdownBlock,
  DrawableMarkdownListItem,
  FormattedRun,
  FormattedText,
  HeldMarkdownBlocks,
  InlineCodeStyle,
  MarkdownInline,
  MeasuredFormattedText,
  MeasuredMarkdownBlock,
  MeasuredMarkdownBlockquote,
  MeasuredMarkdownCodeBlock,
  MeasuredMarkdownEmptyLine,
  MeasuredMarkdownHeading,
  MeasuredMarkdownHorizontalRule,
  MeasuredMarkdownList,
  MeasuredMarkdownListItem,
  MeasuredMarkdownParagraph,
} from "../types.ts";
import { firstLineBaseline, measureFormattedText } from "./formatted_text.ts";

export type MeasuredMarkdownBlocksResult = {
  bounds: RectCoordsDims;
  blocks: MeasuredMarkdownBlock[];
};

export function measureMarkdownBlocks(
  rc: RenderContext,
  bounds: RectCoordsDims,
  blocks: DrawableMarkdownBlock[],
  style: MergedMarkdownStyle,
  alignH: AlignH,
  _debug = false,
): MeasuredMarkdownBlocksResult {
  const result = measureBlockRun(
    rc,
    bounds.x(),
    bounds.y(),
    bounds.w(),
    blocks,
    style,
    { alignH, paragraphText: style.text.paragraph },
    _debug,
  );
  return {
    bounds: new RectCoordsDims({
      x: bounds.x(),
      y: bounds.y(),
      w: bounds.w(),
      h: result.height,
    }),
    blocks: result.blocks,
  };
}

// How a run of blocks is laid out: the whole text, a blockquote's inside or a
// list item's.
type BlockRun = {
  alignH: AlignH;
  paragraphText: TextInfoUnkeyed;
  // The space between its blocks. Without it, their own margins, collapsed.
  gap?: number;
  // The place of a list in an item's run. A list in any other run is an
  // outermost one, at the run's own edge.
  nestedList?: ListPlace;
};

// The outermost list's edge and width, which every level's indents are measured
// from, and how many lists hold the one placed.
type ListPlace = { x: number; w: number; level: number };

function measureBlockRun(
  rc: RenderContext,
  x: number,
  y: number,
  maxWidth: number,
  blocks: DrawableMarkdownBlock[],
  style: MergedMarkdownStyle,
  run: BlockRun,
  _debug = false,
): { blocks: MeasuredMarkdownBlock[]; height: number } {
  const measuredBlocks: MeasuredMarkdownBlock[] = [];
  let currentY = y;
  let prevMarginBottom = 0;

  if (_debug) {
    console.log(
      `    MD: bounds.w=${maxWidth.toFixed(1)}, blocks=${blocks.length}`,
    );
  }

  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i];
    const margins = getBlockMargins(block, style);
    const isFirst = i === 0;

    const gap = isFirst
      ? 0
      : run.gap ?? Math.max(prevMarginBottom, margins.top);
    currentY += gap;

    const measured = measureBlock(
      rc,
      block,
      x,
      currentY,
      maxWidth,
      style,
      run,
      isFirst,
    );
    measuredBlocks.push(measured);

    if (_debug) {
      let extra = "";
      if (measured.type === "paragraph" || measured.type === "heading") {
        const mft = measured.mFormattedText;
        extra =
          `, lines=${mft.lines.length}, fontSize=${mft.baseStyle.fontSize}, lineH=${mft.baseStyle.lineHeight}`;
      }
      console.log(
        `    MD block[${i}]: type=${block.type}, gap=${gap.toFixed(1)}, h=${
          measured.bounds.h().toFixed(1)
        }${extra}`,
      );
    }

    currentY += measured.bounds.h();
    prevMarginBottom = margins.bottom;
  }

  const height = currentY - y;

  if (_debug) {
    console.log(`    MD total: ${height.toFixed(1)}`);
  }

  return { blocks: measuredBlocks, height };
}

// What a blockquote or a list item holds: its blocks or, where it is empty, a
// line of the text its paragraphs take.
function measureHeldBlocks(
  rc: RenderContext,
  x: number,
  y: number,
  maxWidth: number,
  blocks: DrawableMarkdownBlock[],
  style: MergedMarkdownStyle,
  run: BlockRun,
): HeldMarkdownBlocks & { height: number } {
  if (blocks.length > 0) {
    return measureBlockRun(rc, x, y, maxWidth, blocks, style, run);
  }
  const mFormattedText = measureInlines(
    rc,
    [],
    maxWidth,
    style,
    run.paragraphText,
    run.alignH,
  );
  return {
    blocks: [],
    emptyLine: { mFormattedText, position: new Coordinates({ x, y }) },
    height: mFormattedText.dims.h(),
  };
}

function getBlockMargins(
  block: DrawableMarkdownBlock,
  style: MergedMarkdownStyle,
): { top: number; bottom: number } {
  switch (block.type) {
    case "paragraph":
      return style.margins.paragraph;
    case "heading": {
      const key = `h${block.level}` as "h1" | "h2" | "h3" | "h4" | "h5" | "h6";
      return style.margins[key];
    }
    case "list":
      return style.margins.list;
    case "blockquote":
      return style.margins.blockquote;
    case "horizontal-rule":
      return style.margins.horizontalRule;
    case "code-block":
      return style.margins.code;
  }
}

function measureBlock(
  rc: RenderContext,
  block: DrawableMarkdownBlock,
  x: number,
  y: number,
  maxWidth: number,
  style: MergedMarkdownStyle,
  run: BlockRun,
  isFirst: boolean,
): MeasuredMarkdownBlock {
  switch (block.type) {
    case "paragraph":
      return measureParagraph(
        rc,
        block,
        x,
        y,
        maxWidth,
        style,
        run.paragraphText,
        run.alignH,
      );
    case "heading":
      return measureHeading(rc, block, x, y, maxWidth, style, run.alignH);
    case "list":
      return measureList(rc, block, x, y, maxWidth, style, run);
    case "blockquote":
      return measureBlockquote(rc, block, x, y, maxWidth, style);
    case "horizontal-rule":
      return measureHorizontalRule(
        x,
        y,
        maxWidth,
        style,
        // A rule has no line for a marker to stand beside, so one that starts an
        // item is given a line of the list's text.
        isFirst && run.nestedList
          ? style.text.list.fontSize * style.text.list.lineHeight
          : 0,
      );
    case "code-block":
      return measureCodeBlock(rc, block, x, y, maxWidth, style);
  }
}

function measureParagraph(
  rc: RenderContext,
  block: { type: "paragraph"; content: MarkdownInline[] },
  x: number,
  y: number,
  maxWidth: number,
  style: MergedMarkdownStyle,
  textInfo: TextInfoUnkeyed,
  alignH: AlignH,
): MeasuredMarkdownParagraph {
  const mFormattedText = measureInlines(
    rc,
    block.content,
    maxWidth,
    style,
    textInfo,
    alignH,
  );

  const contentHeight = mFormattedText.dims.h();

  return {
    type: "paragraph",
    bounds: new RectCoordsDims({ x, y, w: maxWidth, h: contentHeight }),
    mFormattedText,
    position: new Coordinates({ x, y }),
  };
}

function measureHeading(
  rc: RenderContext,
  block: {
    type: "heading";
    level: 1 | 2 | 3 | 4 | 5 | 6;
    content: MarkdownInline[];
  },
  x: number,
  y: number,
  maxWidth: number,
  style: MergedMarkdownStyle,
  alignH: AlignH,
): MeasuredMarkdownHeading {
  const levelKey = `h${block.level}` as "h1" | "h2" | "h3" | "h4" | "h5" | "h6";
  const textInfo = style.text[levelKey];
  const mFormattedText = measureInlines(
    rc,
    block.content,
    maxWidth,
    style,
    textInfo,
    alignH,
  );

  const contentHeight = mFormattedText.dims.h();

  return {
    type: "heading",
    level: block.level,
    bounds: new RectCoordsDims({ x, y, w: maxWidth, h: contentHeight }),
    mFormattedText,
    position: new Coordinates({ x, y }),
  };
}

function measureInlines(
  rc: RenderContext,
  inlines: MarkdownInline[],
  maxWidth: number,
  style: MergedMarkdownStyle,
  textInfo: TextInfoUnkeyed,
  alignH: AlignH,
): MeasuredFormattedText {
  return measureFormattedText(
    rc,
    inlinesToFormattedText(inlines, textInfo, style),
    maxWidth,
    alignH,
    style.link.color,
    style.link.underline,
  );
}

function measureList(
  rc: RenderContext,
  list: DrawableMarkdownBlock & { type: "list" },
  x: number,
  y: number,
  maxWidth: number,
  style: MergedMarkdownStyle,
  run: BlockRun,
): MeasuredMarkdownList {
  const place = run.nestedList ?? { x, w: maxWidth, level: 0 };
  const levelStyle = getListLevelStyle(
    list.listType === "bullet" ? style.bulletList : style.numberedList,
    place.level,
  );
  const items: MeasuredMarkdownListItem[] = [];
  let currentY = y;

  list.items.forEach((item, i) => {
    currentY += i === 0 ? 0 : style.margins.list.gap;
    const measured = measureListItem(
      rc,
      item,
      list.listType === "numbered"
        ? `${list.start + i}${levelStyle.marker}`
        : levelStyle.marker,
      levelStyle,
      x,
      currentY,
      maxWidth,
      place,
      style,
      run.alignH,
    );
    items.push(measured);
    currentY += measured.bounds.h();
  });

  return {
    type: "list",
    listType: list.listType,
    level: place.level,
    bounds: new RectCoordsDims({ x, y, w: maxWidth, h: currentY - y }),
    items,
  };
}

function measureListItem(
  rc: RenderContext,
  item: DrawableMarkdownListItem,
  markerText: string,
  levelStyle: MergedListLevel,
  x: number,
  y: number,
  maxWidth: number,
  place: ListPlace,
  style: MergedMarkdownStyle,
  alignH: AlignH,
): MeasuredMarkdownListItem {
  const { height, ...held } = measureHeldBlocks(
    rc,
    place.x + levelStyle.textIndent,
    y,
    place.w - levelStyle.textIndent,
    item.blocks,
    style,
    {
      alignH,
      paragraphText: style.text.list,
      gap: style.margins.list.gap,
      nestedList: { ...place, level: place.level + 1 },
    },
  );
  const mMarkerText = rc.mText(markerText, style.text.list, 99999);
  const firstBaseline = item.blocks.at(0)?.type === "horizontal-rule"
    ? undefined
    : getFirstBaseline(held);
  const markerY = firstBaseline === undefined
    ? y
    : firstBaseline - firstLineBaseline(mMarkerText);

  return {
    bounds: new RectCoordsDims({ x, y, w: maxWidth, h: height }),
    marker: {
      mText: mMarkerText,
      position: new Coordinates({
        x: place.x + levelStyle.markerIndent,
        y: markerY,
      }),
    },
    ...held,
  };
}

// The baseline of the first line a blockquote or an item draws, undefined where
// it draws none, only rules and empty code blocks.
function getFirstBaseline(
  { blocks, emptyLine }: HeldMarkdownBlocks,
): number | undefined {
  if (emptyLine) {
    return textBaseline(emptyLine);
  }
  for (const block of blocks) {
    const baseline = getBlockFirstBaseline(block);
    if (baseline !== undefined) {
      return baseline;
    }
  }
  return undefined;
}

function getBlockFirstBaseline(
  block: MeasuredMarkdownBlock,
): number | undefined {
  switch (block.type) {
    case "paragraph":
    case "heading":
      return textBaseline(block);
    case "list": {
      const { mText, position } = block.items[0].marker;
      return position.y() + firstLineBaseline(mText);
    }
    case "blockquote":
      return getFirstBaseline(block);
    case "code-block": {
      const line = block.lines.at(0);
      return line &&
        block.contentPosition.y() + line.y + firstLineBaseline(line.mText);
    }
    case "horizontal-rule":
      return undefined;
  }
}

function textBaseline(
  { mFormattedText, position }: MeasuredMarkdownEmptyLine,
): number {
  const [{ y, maxBaseline }] = mFormattedText.lines;
  return position.y() + y + maxBaseline;
}

function measureBlockquote(
  rc: RenderContext,
  block: { type: "blockquote"; blocks: DrawableMarkdownBlock[] },
  x: number,
  y: number,
  maxWidth: number,
  style: MergedMarkdownStyle,
): MeasuredMarkdownBlockquote {
  const bqStyle = style.blockquote;

  const { height, ...held } = measureHeldBlocks(
    rc,
    x + bqStyle.leftBorderWidth + bqStyle.paddingLeft,
    y + bqStyle.paddingTop,
    maxWidth - bqStyle.leftBorderWidth - bqStyle.paddingLeft -
      bqStyle.paddingRight,
    block.blocks,
    style,
    {
      alignH: bqStyle.alignH,
      paragraphText: style.text.blockquote,
      gap: bqStyle.paragraphGap,
    },
  );

  const totalHeight = bqStyle.paddingTop + height + bqStyle.paddingBottom;
  const borderX = x + bqStyle.leftBorderWidth / 2;

  return {
    type: "blockquote",
    bounds: new RectCoordsDims({ x, y, w: maxWidth, h: totalHeight }),
    border: {
      line: {
        start: new Coordinates({ x: borderX, y }),
        end: new Coordinates({ x: borderX, y: y + totalHeight }),
      },
      style: {
        strokeColor: bqStyle.leftBorderColor,
        strokeWidth: bqStyle.leftBorderWidth,
      },
    },
    background: bqStyle.backgroundColor !== "none"
      ? {
        rcd: new RectCoordsDims({
          x,
          y,
          w: maxWidth,
          h: totalHeight,
        }),
        color: bqStyle.backgroundColor,
      }
      : undefined,
    ...held,
  };
}

function measureHorizontalRule(
  x: number,
  y: number,
  maxWidth: number,
  style: MergedMarkdownStyle,
  minHeight: number,
): MeasuredMarkdownHorizontalRule {
  const hrStyle = style.horizontalRule;
  const height = Math.max(minHeight, hrStyle.strokeWidth);
  const lineY = y + height / 2;

  return {
    type: "horizontal-rule",
    bounds: new RectCoordsDims({ x, y, w: maxWidth, h: height }),
    line: {
      start: new Coordinates({ x, y: lineY }),
      end: new Coordinates({ x: x + maxWidth, y: lineY }),
    },
    style: {
      strokeWidth: hrStyle.strokeWidth,
      strokeColor: hrStyle.strokeColor,
      lineDash: "solid",
      show: true,
    },
  };
}

function measureCodeBlock(
  rc: RenderContext,
  block: { type: "code-block"; code: string },
  x: number,
  y: number,
  maxWidth: number,
  style: MergedMarkdownStyle,
): MeasuredMarkdownCodeBlock {
  const codeStyle = style.code;
  const textInfo = style.text.code;
  const paddingH = codeStyle.paddingHorizontal;
  const paddingV = codeStyle.paddingVertical;

  const codeLines = block.code.split("\n");
  if (codeLines.length > 0 && codeLines[codeLines.length - 1] === "") {
    codeLines.pop();
  }

  const contentX = x + paddingH;
  const contentY = y + paddingV;
  const contentWidth = maxWidth - paddingH * 2;
  const lineHeight = textInfo.fontSize * textInfo.lineHeight;

  const measuredLines: { mText: MeasuredText; y: number }[] = [];

  // A code line that wraps pushes the lines after it down by the distance
  // from its first baseline to its last.
  let wrappedExtent = 0;
  for (let i = 0; i < codeLines.length; i++) {
    const mText = measureCodeLine(rc, codeLines[i], textInfo, contentWidth);
    measuredLines.push({ mText, y: i * lineHeight + wrappedExtent });
    wrappedExtent += (mText.lines.at(-1)?.y ?? 0) - (mText.lines.at(0)?.y ?? 0);
  }

  const lastLine = measuredLines[measuredLines.length - 1];
  const textHeight = lastLine ? lastLine.y + lastLine.mText.dims.h() : 0;
  const totalHeight = textHeight + paddingV * 2;

  return {
    type: "code-block",
    bounds: new RectCoordsDims({ x, y, w: maxWidth, h: totalHeight }),
    background: {
      rcd: new RectCoordsDims({ x, y, w: maxWidth, h: totalHeight }),
      color: codeStyle.backgroundColor,
    },
    lines: measuredLines,
    contentPosition: new Coordinates({ x: contentX, y: contentY }),
  };
}

// CommonMark's tab stop.
const CODE_TAB_STOP = 4;

// A render context draws a tab as one space, so tabs become the spaces that
// reach the next tab stop.
function expandTabs(codeLine: string): string {
  let expanded = "";
  for (const char of codeLine) {
    expanded += char === "\t"
      ? " ".repeat(CODE_TAB_STOP - (expanded.length % CODE_TAB_STOP))
      : char;
  }
  return expanded;
}

// A code line keeps its spaces as written. Its indentation is taken off and
// given back to every line it wraps to, so a wrapped line hangs at the
// indentation: the rest is measured in the width the indentation leaves, and
// each line gets the indentation back as spaces, which a render context draws
// at their advance.
function measureCodeLine(
  rc: RenderContext,
  codeLine: string,
  textInfo: TextInfoUnkeyed,
  maxWidth: number,
): MeasuredText {
  const expanded = expandTabs(codeLine);
  const nIndentColumns = expanded.length - expanded.trimStart().length;
  const text = expanded.trim();
  if (text === "") {
    return rc.mText(" ", textInfo, maxWidth);
  }
  if (nIndentColumns === 0) {
    return rc.mText(text, textInfo, maxWidth, { preserveWhitespace: true });
  }
  const indentWidth = nIndentColumns *
    rc.mText(" ", textInfo, Number.POSITIVE_INFINITY).dims.w();
  const indent = " ".repeat(nIndentColumns);
  const mText = rc.mText(text, textInfo, maxWidth - indentWidth, {
    preserveWhitespace: true,
  });
  return {
    ...mText,
    lines: mText.lines.map((line) => ({
      ...line,
      text: indent + line.text,
      w: indentWidth + line.w,
    })),
    dims: new Dimensions({
      w: indentWidth + mText.dims.w(),
      h: mText.dims.h(),
    }),
  };
}

function inlinesToFormattedText(
  inlines: MarkdownInline[],
  baseTextInfo: TextInfoUnkeyed,
  style: MergedMarkdownStyle,
): FormattedText {
  const runs: FormattedRun[] = [];

  for (const inline of inlines) {
    switch (inline.type) {
      case "text":
        runs.push({ text: inline.text, style: "normal" });
        break;
      case "bold":
        runs.push({ text: inline.text, style: "bold" });
        break;
      case "italic":
        runs.push({ text: inline.text, style: "italic" });
        break;
      case "bold-italic":
        runs.push({ text: inline.text, style: "bold-italic" });
        break;
      case "link":
        runs.push({
          text: inline.text,
          style: inline.style ?? "normal",
          link: { url: inline.url },
          isCode: inline.code,
        });
        break;
      case "break":
        runs.push({ text: "\n", style: "normal" });
        break;
      case "code-inline":
        runs.push({
          text: inline.text,
          style: inline.style ?? "normal",
          isCode: true,
        });
        break;
    }
  }

  return {
    runs,
    baseStyle: baseTextInfo,
    codeStyle: getInlineCodeStyle(baseTextInfo, style),
  };
}

// Inline code keeps the code text style but sizes relative to the surrounding
// text (a code span in an h1 is h1-sized), the way the HTML renderer's
// `--md-code-size` em ratio does.
function getInlineCodeStyle(
  baseTextInfo: TextInfoUnkeyed,
  style: MergedMarkdownStyle,
): InlineCodeStyle {
  const codeText = style.text.code;
  return {
    textInfo: {
      ...codeText,
      fontSize: baseTextInfo.fontSize * codeText.fontSize /
        style.text.paragraph.fontSize,
    },
    backgroundColor: style.code.backgroundColor,
  };
}
