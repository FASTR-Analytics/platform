// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  type AlignH,
  Coordinates,
  Dimensions,
  type MeasuredText,
  type MergedMarkdownStyle,
  RectCoordsDims,
  type RenderContext,
  type TextInfoUnkeyed,
} from "../deps.ts";
import type {
  FormattedRun,
  FormattedText,
  InlineCodeStyle,
  MarkdownInline,
  MeasuredMarkdownBlockquote,
  MeasuredMarkdownCodeBlock,
  MeasuredMarkdownHeading,
  MeasuredMarkdownHorizontalRule,
  MeasuredMarkdownItem,
  MeasuredMarkdownListItem,
  MeasuredMarkdownParagraph,
  TextMarkdownItem,
} from "../types.ts";
import { getQuotedBlockMargins } from "../blockquote_margins.ts";
import { measureFormattedText } from "./formatted_text.ts";

export type MeasuredMarkdownItemsResult = {
  bounds: RectCoordsDims;
  items: MeasuredMarkdownItem[];
};

export function measureMarkdownItems(
  rc: RenderContext,
  bounds: RectCoordsDims,
  textItems: TextMarkdownItem[],
  style: MergedMarkdownStyle,
  alignH: AlignH,
  _debug = false,
): MeasuredMarkdownItemsResult {
  const result = measureBlockRun(
    rc,
    bounds.x(),
    bounds.y(),
    bounds.w(),
    textItems,
    style,
    {
      alignH,
      paragraphText: style.text.paragraph,
      margins: (item) => getItemMargins(item, style),
    },
    _debug,
  );
  return {
    bounds: new RectCoordsDims({
      x: bounds.x(),
      y: bounds.y(),
      w: bounds.w(),
      h: result.height,
    }),
    items: result.items,
  };
}

// How a run of blocks is laid out: the whole text, or a blockquote's inside.
type BlockRun = {
  alignH: AlignH;
  paragraphText: TextInfoUnkeyed;
  margins: (item: TextMarkdownItem) => ItemMargins;
};

function measureBlockRun(
  rc: RenderContext,
  x: number,
  y: number,
  maxWidth: number,
  textItems: TextMarkdownItem[],
  style: MergedMarkdownStyle,
  run: BlockRun,
  _debug = false,
): { items: MeasuredMarkdownItem[]; height: number } {
  const items: MeasuredMarkdownItem[] = [];
  let currentY = y;
  let prevMarginBottom = 0;

  if (_debug) {
    console.log(
      `    MD: bounds.w=${maxWidth.toFixed(1)}, items=${textItems.length}`,
    );
  }

  for (let i = 0; i < textItems.length; i++) {
    const parsedItem = textItems[i];
    const margins = run.margins(parsedItem);
    const isFirst = i === 0;

    const gap = isFirst ? 0 : Math.max(prevMarginBottom, margins.top);
    currentY += gap;

    const item = measureItem(
      rc,
      parsedItem,
      x,
      currentY,
      maxWidth,
      style,
      run,
    );
    items.push(item);

    if (_debug) {
      let extra = "";
      if (item.type === "paragraph" || item.type === "heading") {
        const mft = item.mFormattedText;
        extra =
          `, lines=${mft.lines.length}, fontSize=${mft.baseStyle.fontSize}, lineH=${mft.baseStyle.lineHeight}`;
      }
      console.log(
        `    MD item[${i}]: type=${parsedItem.type}, gap=${gap.toFixed(1)}, h=${
          item.bounds.h().toFixed(1)
        }${extra}`,
      );
    }

    currentY += item.bounds.h();
    prevMarginBottom = margins.bottom;
  }

  const height = currentY - y;

  if (_debug) {
    console.log(`    MD total: ${height.toFixed(1)}`);
  }

  return { items, height };
}

type ItemMargins = { top: number; bottom: number };

function getItemMargins(
  item: TextMarkdownItem,
  style: MergedMarkdownStyle,
): ItemMargins {
  switch (item.type) {
    case "paragraph":
      return style.margins.paragraph;
    case "heading": {
      const key = `h${item.level}` as "h1" | "h2" | "h3" | "h4" | "h5" | "h6";
      return style.margins[key];
    }
    case "list-item": {
      const listMargins = style.margins.list;

      return {
        top: item.isFirstInList ? listMargins.top : listMargins.gap,
        bottom: item.isLastInList ? listMargins.bottom : listMargins.gap,
      };
    }
    case "blockquote":
      return style.margins.blockquote;
    case "horizontal-rule":
      return style.margins.horizontalRule;
    case "code-block":
      return style.margins.code;
  }
}

function measureItem(
  rc: RenderContext,
  item: TextMarkdownItem,
  x: number,
  y: number,
  maxWidth: number,
  style: MergedMarkdownStyle,
  run: BlockRun,
): MeasuredMarkdownItem {
  switch (item.type) {
    case "paragraph":
      return measureParagraph(
        rc,
        item,
        x,
        y,
        maxWidth,
        style,
        run.paragraphText,
        run.alignH,
      );
    case "heading":
      return measureHeading(rc, item, x, y, maxWidth, style, run.alignH);
    case "list-item":
      return measureListItem(rc, item, x, y, maxWidth, style, run.alignH);
    case "blockquote":
      return measureBlockquote(rc, item, x, y, maxWidth, style);
    case "horizontal-rule":
      return measureHorizontalRule(x, y, maxWidth, style);
    case "code-block":
      return measureCodeBlock(rc, item, x, y, maxWidth, style);
  }
}

function measureParagraph(
  rc: RenderContext,
  item: { type: "paragraph"; content: MarkdownInline[] },
  x: number,
  y: number,
  maxWidth: number,
  style: MergedMarkdownStyle,
  textInfo: TextInfoUnkeyed,
  alignH: AlignH,
): MeasuredMarkdownParagraph {
  const formattedText = inlinesToFormattedText(item.content, textInfo, style);
  const mFormattedText = measureFormattedText(
    rc,
    formattedText,
    maxWidth,
    alignH,
    style.link.color,
    style.link.underline,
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
  item: {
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
  const levelKey = `h${item.level}` as "h1" | "h2" | "h3" | "h4" | "h5" | "h6";
  const textInfo = style.text[levelKey];
  const formattedText = inlinesToFormattedText(item.content, textInfo, style);
  const mFormattedText = measureFormattedText(
    rc,
    formattedText,
    maxWidth,
    alignH,
    style.link.color,
    style.link.underline,
  );

  const contentHeight = mFormattedText.dims.h();

  return {
    type: "heading",
    level: item.level,
    bounds: new RectCoordsDims({ x, y, w: maxWidth, h: contentHeight }),
    mFormattedText,
    position: new Coordinates({ x, y }),
  };
}

function measureListItem(
  rc: RenderContext,
  item: {
    type: "list-item";
    listType: "bullet" | "numbered";
    level: 0 | 1 | 2;
    listIndex?: number;
    content: MarkdownInline[];
  },
  x: number,
  y: number,
  maxWidth: number,
  style: MergedMarkdownStyle,
  alignH: AlignH,
): MeasuredMarkdownListItem {
  const listConfig = item.listType === "bullet"
    ? style.bulletList
    : style.numberedList;
  const textInfo = style.text.list;

  const levelConfig = item.level === 0
    ? listConfig.level0
    : item.level === 1
    ? listConfig.level1
    : listConfig.level2;

  const markerText = item.listType === "numbered"
    ? `${item.listIndex ?? 1}${levelConfig.marker}`
    : levelConfig.marker;

  const mMarkerText = rc.mText(markerText, textInfo, 99999);

  const contentX = x + levelConfig.textIndent;
  const contentWidth = maxWidth - levelConfig.textIndent;
  const formattedText = inlinesToFormattedText(item.content, textInfo, style);
  const mFormattedText = measureFormattedText(
    rc,
    formattedText,
    contentWidth,
    alignH,
    style.link.color,
    style.link.underline,
  );

  const contentHeight = mFormattedText.dims.h();

  return {
    type: "list-item",
    listType: item.listType,
    level: item.level,
    listIndex: item.listIndex,
    bounds: new RectCoordsDims({ x, y, w: maxWidth, h: contentHeight }),
    marker: {
      mText: mMarkerText,
      position: new Coordinates({ x: x + levelConfig.markerIndent, y }),
    },
    content: {
      mFormattedText,
      position: new Coordinates({ x: contentX, y }),
    },
  };
}

function measureBlockquote(
  rc: RenderContext,
  item: { type: "blockquote"; items: TextMarkdownItem[] },
  x: number,
  y: number,
  maxWidth: number,
  style: MergedMarkdownStyle,
): MeasuredMarkdownBlockquote {
  const bqStyle = style.blockquote;

  const content = measureBlockRun(
    rc,
    x + bqStyle.leftBorderWidth + bqStyle.paddingLeft,
    y + bqStyle.paddingTop,
    maxWidth - bqStyle.leftBorderWidth - bqStyle.paddingLeft -
      bqStyle.paddingRight,
    item.items,
    style,
    {
      alignH: bqStyle.alignH,
      paragraphText: style.text.blockquote,
      margins: (quoted) => getQuotedBlockMargins(quoted, style),
    },
  );

  const totalHeight = bqStyle.paddingTop + content.height +
    bqStyle.paddingBottom;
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
    items: content.items,
  };
}

function measureHorizontalRule(
  x: number,
  y: number,
  maxWidth: number,
  style: MergedMarkdownStyle,
): MeasuredMarkdownHorizontalRule {
  const hrStyle = style.horizontalRule;
  const contentHeight = hrStyle.strokeWidth;
  const lineY = y + hrStyle.strokeWidth / 2;

  return {
    type: "horizontal-rule",
    bounds: new RectCoordsDims({ x, y, w: maxWidth, h: contentHeight }),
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
  item: { type: "code-block"; code: string },
  x: number,
  y: number,
  maxWidth: number,
  style: MergedMarkdownStyle,
): MeasuredMarkdownCodeBlock {
  const codeStyle = style.code;
  const textInfo = style.text.code;
  const paddingH = codeStyle.paddingHorizontal;
  const paddingV = codeStyle.paddingVertical;

  const codeLines = item.code.split("\n");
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
