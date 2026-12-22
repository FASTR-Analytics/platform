// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  type AlignH,
  Coordinates,
  Dimensions,
  getListLevelStyle,
  type MarkdownBlockPrimitive,
  type MarkdownBlockText,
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
  InlineCodeStyle,
  MarkdownInline,
} from "../types.ts";
import type { UnidentifiedBlock } from "./block_identity.ts";
import {
  firstLineBaseline,
  measuredTextToRuns,
  measureFormattedText,
} from "./formatted_text.ts";

// What a block draws, a quote's and an item's followed by what they hold.
export type MeasuredBlocks = { blocks: UnidentifiedBlock[]; height: number };

// The blocks laid out in the width, the corner of the first at the origin.
export function measureMarkdownBlocks(
  rc: RenderContext,
  width: number,
  blocks: DrawableMarkdownBlock[],
  style: MergedMarkdownStyle,
): MeasuredBlocks {
  return measureBlockRun(rc, 0, 0, width, blocks, style, {
    alignH: style.alignH,
    paragraphText: style.text.paragraph,
    depth: { quoteDepth: 0, listItemDepth: 0 },
  });
}

type BlockDepth = Pick<
  MarkdownBlockPrimitive["meta"],
  "quoteDepth" | "listItemDepth"
>;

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
  depth: BlockDepth;
};

// The outermost list's edge and width, which every level's indents are measured
// from, and how many lists hold the one placed.
type ListPlace = { x: number; w: number; level: number };

// An empty quote or item holds no block and has a line of its own.
type HeldBlocks = MeasuredBlocks & { emptyText?: MarkdownBlockText };

function measureBlockRun(
  rc: RenderContext,
  x: number,
  y: number,
  maxWidth: number,
  blocks: DrawableMarkdownBlock[],
  style: MergedMarkdownStyle,
  run: BlockRun,
): MeasuredBlocks {
  const measuredBlocks: UnidentifiedBlock[] = [];
  let currentY = y;
  let prevMarginBottom = 0;

  blocks.forEach((block, i) => {
    const margins = getBlockMargins(block, style);
    const isFirst = i === 0;
    currentY += isFirst
      ? 0
      : run.gap ?? Math.max(prevMarginBottom, margins.top);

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
    measuredBlocks.push(...measured.blocks);
    currentY += measured.height;
    prevMarginBottom = margins.bottom;
  });

  return { blocks: measuredBlocks, height: currentY - y };
}

// An empty quote's or item's line is one of the text its paragraphs take.
function measureHeldBlocks(
  rc: RenderContext,
  x: number,
  y: number,
  maxWidth: number,
  blocks: DrawableMarkdownBlock[],
  style: MergedMarkdownStyle,
  run: BlockRun,
): HeldBlocks {
  if (blocks.length > 0) {
    return measureBlockRun(rc, x, y, maxWidth, blocks, style, run);
  }
  const emptyText = measureInlines(
    rc,
    [],
    x,
    y,
    maxWidth,
    style,
    run.paragraphText,
    run.alignH,
  );
  return { blocks: [], emptyText, height: emptyText.alignRcd.h() };
}

function getBlockMargins(
  block: DrawableMarkdownBlock,
  style: MergedMarkdownStyle,
): { top: number; bottom: number } {
  switch (block.type) {
    case "paragraph":
      return style.margins.paragraph;
    case "heading":
      return style.margins[headingKey(block.level)];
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

function headingKey<L extends 1 | 2 | 3 | 4 | 5 | 6>(level: L): `h${L}` {
  return `h${level}`;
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
): MeasuredBlocks {
  switch (block.type) {
    case "paragraph":
    case "heading":
      return measureTextBlock(rc, block, x, y, maxWidth, style, run);
    case "list":
      return measureList(rc, block, x, y, maxWidth, style, run);
    case "blockquote":
      return measureBlockquote(rc, block, x, y, maxWidth, style, run.depth);
    case "horizontal-rule":
      return measureHorizontalRule(
        block,
        x,
        y,
        maxWidth,
        style,
        run.depth,
        // A rule has no line for a marker to stand beside, so one that starts an
        // item is given a line of the list's text.
        isFirst && run.nestedList
          ? style.text.list.fontSize * style.text.list.lineHeight
          : 0,
      );
    case "code-block":
      return measureCodeBlock(rc, block, x, y, maxWidth, style, run.depth);
  }
}

function measureTextBlock(
  rc: RenderContext,
  block: DrawableMarkdownBlock & { type: "paragraph" | "heading" },
  x: number,
  y: number,
  maxWidth: number,
  style: MergedMarkdownStyle,
  run: BlockRun,
): MeasuredBlocks {
  const text = measureInlines(
    rc,
    block.content,
    x,
    y,
    maxWidth,
    style,
    block.type === "paragraph"
      ? run.paragraphText
      : style.text[headingKey(block.level)],
    run.alignH,
  );
  return {
    blocks: [{
      type: "markdown-block",
      part: "body",
      parsed: block,
      meta: {
        ...run.depth,
        ...(block.type === "paragraph"
          ? { blockType: block.type }
          : { blockType: block.type, level: block.level }),
      },
      hitBounds: text.alignRcd,
      texts: [text],
    }],
    height: text.alignRcd.h(),
  };
}

function measureInlines(
  rc: RenderContext,
  inlines: MarkdownInline[],
  x: number,
  y: number,
  maxWidth: number,
  style: MergedMarkdownStyle,
  textInfo: TextInfoUnkeyed,
  alignH: AlignH,
): MarkdownBlockText {
  return measureFormattedText(
    rc,
    inlinesToFormattedText(inlines, textInfo, style),
    new Coordinates({ x, y }),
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
): MeasuredBlocks {
  const place = run.nestedList ?? { x, w: maxWidth, level: 0 };
  const levelStyle = getListLevelStyle(
    list.listType === "bullet" ? style.bulletList : style.numberedList,
    place.level,
  );
  const blocks: UnidentifiedBlock[] = [];
  let currentY = y;

  list.items.forEach((item, i) => {
    currentY += i === 0 ? 0 : style.margins.list.gap;
    const measured = measureListItem(
      rc,
      item,
      list.listType === "numbered"
        ? { listType: list.listType, listIndex: list.start + i }
        : { listType: list.listType },
      levelStyle,
      x,
      currentY,
      maxWidth,
      place,
      style,
      run,
    );
    blocks.push(...measured.blocks);
    currentY += measured.height;
  });

  return { blocks, height: currentY - y };
}

// The item's own block has the text of the paragraph it starts with, so a
// marker and the text beside it are one primitive.
function measureListItem(
  rc: RenderContext,
  item: DrawableMarkdownListItem,
  numbering: { listType: "bullet" | "numbered"; listIndex?: number },
  levelStyle: MergedListLevel,
  x: number,
  y: number,
  maxWidth: number,
  place: ListPlace,
  style: MergedMarkdownStyle,
  { alignH, depth }: BlockRun,
): MeasuredBlocks {
  const held = measureHeldBlocks(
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
      depth: { ...depth, listItemDepth: depth.listItemDepth + 1 },
    },
  );
  const firstType = item.blocks.at(0)?.type;
  const mMarkerText = rc.mText(
    `${numbering.listIndex ?? ""}${levelStyle.marker}`,
    style.text.list,
    99999,
  );
  const markerBaseline =
    (firstType === "horizontal-rule" ? undefined : getFirstBaseline(held)) ??
      y + firstLineBaseline(mMarkerText);

  return {
    blocks: [
      {
        type: "markdown-block",
        part: "body",
        parsed: item,
        meta: {
          ...depth,
          blockType: "list-item",
          level: place.level,
          ...numbering,
        },
        hitBounds: new RectCoordsDims({ x, y, w: maxWidth, h: held.height }),
        marker: measuredTextToRuns(
          mMarkerText,
          place.x + levelStyle.markerIndent,
          markerBaseline,
        ).at(0),
        texts: held.emptyText
          ? [held.emptyText]
          : firstType === "paragraph"
          ? held.blocks[0].texts
          : [],
      },
      ...(firstType === "paragraph" ? held.blocks.slice(1) : held.blocks),
    ],
    height: held.height,
  };
}

// The baseline of the first line a blockquote or an item draws, undefined where
// it draws none, only rules and empty code blocks.
function getFirstBaseline(
  { blocks, emptyText }: HeldBlocks,
): number | undefined {
  return [
    emptyText?.lines.at(0),
    ...blocks.map(({ marker, texts }) => marker ?? texts.at(0)?.lines.at(0)),
  ].find((line) => line !== undefined)?.baseline;
}

function measureBlockquote(
  rc: RenderContext,
  block: DrawableMarkdownBlock & { type: "blockquote" },
  x: number,
  y: number,
  maxWidth: number,
  style: MergedMarkdownStyle,
  depth: BlockDepth,
): MeasuredBlocks {
  const bqStyle = style.blockquote;
  const held = measureHeldBlocks(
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
      depth: { ...depth, quoteDepth: depth.quoteDepth + 1 },
    },
  );

  const height = bqStyle.paddingTop + held.height + bqStyle.paddingBottom;
  const rcd = new RectCoordsDims({ x, y, w: maxWidth, h: height });
  const barX = x + bqStyle.leftBorderWidth / 2;

  return {
    blocks: [
      {
        type: "markdown-block",
        part: "body",
        parsed: block,
        meta: { ...depth, blockType: block.type },
        hitBounds: rcd,
        background: bqStyle.backgroundColor === "none"
          ? undefined
          : { rcd, color: bqStyle.backgroundColor },
        bar: {
          from: new Coordinates({ x: barX, y }),
          to: new Coordinates({ x: barX, y: y + height }),
          strokeWidth: bqStyle.leftBorderWidth,
          color: bqStyle.leftBorderColor,
        },
        texts: held.emptyText ? [held.emptyText] : [],
      },
      ...held.blocks,
    ],
    height,
  };
}

function measureHorizontalRule(
  block: DrawableMarkdownBlock & { type: "horizontal-rule" },
  x: number,
  y: number,
  maxWidth: number,
  style: MergedMarkdownStyle,
  depth: BlockDepth,
  minHeight: number,
): MeasuredBlocks {
  const { strokeWidth, strokeColor } = style.horizontalRule;
  const height = Math.max(minHeight, strokeWidth);
  const barY = y + height / 2;

  return {
    blocks: [{
      type: "markdown-block",
      part: "body",
      parsed: block,
      meta: { ...depth, blockType: block.type },
      hitBounds: new RectCoordsDims({ x, y, w: maxWidth, h: height }),
      bar: {
        from: new Coordinates({ x, y: barY }),
        to: new Coordinates({ x: x + maxWidth, y: barY }),
        strokeWidth,
        color: strokeColor,
      },
      texts: [],
    }],
    height,
  };
}

function measureCodeBlock(
  rc: RenderContext,
  block: DrawableMarkdownBlock & { type: "code-block" },
  x: number,
  y: number,
  maxWidth: number,
  style: MergedMarkdownStyle,
  depth: BlockDepth,
): MeasuredBlocks {
  const { backgroundColor, paddingHorizontal, paddingVertical } = style.code;
  const text = measureCode(
    rc,
    block.code,
    x + paddingHorizontal,
    y + paddingVertical,
    maxWidth - paddingHorizontal * 2,
    style.text.code,
  );
  const height = text.alignRcd.h() + paddingVertical * 2;
  const rcd = new RectCoordsDims({ x, y, w: maxWidth, h: height });

  return {
    blocks: [{
      type: "markdown-block",
      part: "body",
      parsed: block,
      meta: { ...depth, blockType: block.type },
      hitBounds: rcd,
      background: { rcd, color: backgroundColor },
      texts: [text],
    }],
    height,
  };
}

function measureCode(
  rc: RenderContext,
  code: string,
  x: number,
  y: number,
  maxWidth: number,
  textInfo: TextInfoUnkeyed,
): MarkdownBlockText {
  const codeLines = code.split("\n");
  if (codeLines[codeLines.length - 1] === "") {
    codeLines.pop();
  }
  const lineHeight = textInfo.fontSize * textInfo.lineHeight;
  const lines: MarkdownBlockText["lines"] = [];

  // A code line that wraps pushes the lines after it down by the distance
  // from its first baseline to its last.
  let wrappedExtent = 0;
  let height = 0;
  codeLines.forEach((codeLine, i) => {
    const mText = measureCodeLine(rc, codeLine, textInfo, maxWidth);
    const lineY = i * lineHeight + wrappedExtent;
    const top = y + lineY;
    const baseline = top + firstLineBaseline(mText);
    lines.push({
      x,
      top,
      baseline,
      width: mText.dims.w(),
      runs: measuredTextToRuns(mText, x, baseline),
    });
    wrappedExtent += (mText.lines.at(-1)?.y ?? 0) - firstLineBaseline(mText);
    height = lineY + mText.dims.h();
  });

  return {
    alignH: "left",
    alignRcd: new RectCoordsDims({ x, y, w: maxWidth, h: height }),
    ti: textInfo,
    boxes: [],
    lines,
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
