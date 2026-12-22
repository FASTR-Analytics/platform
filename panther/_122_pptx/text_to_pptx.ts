// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  type AlignH,
  type FormattedRunStyle,
  type LetterSpacing,
  type MeasuredFormattedText,
  type MeasuredMarkdown,
  type MeasuredMarkdownBlock,
  type MeasuredMarkdownBlockquote,
  type MeasuredMarkdownEmptyLine,
  type MeasuredMarkdownList,
  type MeasuredMarkdownListItem,
  type MeasuredText,
  RectCoordsDims,
  type TextInfoUnkeyed,
} from "./deps.ts";
import type { PptxSlide } from "./types.ts";
import {
  pixelsToInches,
  pixelsToPoints,
  pptxColor,
  pptxHighlight,
  rcdToSlidePosition,
} from "./pptx_units.ts";
import { mapFontForPptx } from "./font_mapping.ts";

type TextRun = { text: string; options?: Record<string, unknown> };

// w is the container's width, not the text's measured width, so that
// PowerPoint's font metrics, which differ from the measured ones, do not wrap
// a line the measure kept whole.
export function addMeasuredTextToSlide(
  slide: PptxSlide,
  mText: MeasuredText,
  x: number,
  y: number,
  w: number,
  align: AlignH,
): void {
  const text = mText.lines.map((line) => line.text).join("\n");
  if (!text.trim()) return;

  const ti = mText.ti;
  const charSpacing = getCharSpacingPts(ti.letterSpacing, ti.fontSize);

  slide.addText(text, {
    x: pixelsToInches(x),
    y: pixelsToInches(y),
    w: pixelsToInches(w),
    h: pixelsToInches(mText.dims.h()),
    fontFace: mapFontForPptx(ti.font.fontFamily),
    fontSize: pixelsToPoints(ti.fontSize),
    ...pptxColor(ti.color),
    bold: ti.font.weight >= 700,
    italic: ti.font.italic ?? false,
    align,
    valign: "top",
    margin: 0,
    lineSpacingMultiple: ti.lineHeight / 1.2,
    ...(charSpacing !== undefined ? { charSpacing } : {}),
  });
}

export function addMeasuredMarkdownToSlide(
  slide: PptxSlide,
  mMarkdown: MeasuredMarkdown,
  bounds: RectCoordsDims,
): void {
  addMarkdownBlocksToSlide(slide, mMarkdown.blocks, bounds);
}

// A paragraph of a text box: a markdown block's text or an empty line.
type TextBoxParagraph = MeasuredMarkdownEmptyLine & {
  bullet?: Record<string, unknown>;
};

// The text of consecutive blocks, and of the items that start with a paragraph
// or are empty, is one text box as wide as `column`, so that it is edited as one
// text. pptxgenjs gives a paragraph a left margin only with a bullet, so any
// other text in an item is a text box of its own at its measured place, and an
// item PowerPoint cannot give its marker to has the marker as one too.
function addMarkdownBlocksToSlide(
  slide: PptxSlide,
  blocks: MeasuredMarkdownBlock[],
  column: RectCoordsDims,
): void {
  let pending: TextBoxParagraph[] = [];

  const flush = () => {
    addTextBoxToSlide(slide, pending, column);
    pending = [];
  };

  const addBlock = (block: MeasuredMarkdownBlock, isInItem: boolean) => {
    if (block.type === "list") {
      block.items.forEach((item) => addItem(block, item));
      return;
    }
    if (
      (block.type === "paragraph" || block.type === "heading") && !isInItem
    ) {
      pending.push(block);
      return;
    }
    flush();
    switch (block.type) {
      case "paragraph":
      case "heading":
        addTextBoxToSlide(slide, [block], block.bounds);
        break;
      case "blockquote":
        addBlockquoteToSlide(slide, block);
        break;
      case "code-block":
        addCodeBlockToSlide(slide, block);
        break;
      case "horizontal-rule":
        addHorizontalRuleToSlide(slide, block);
        break;
    }
  };

  const addItem = (
    list: MeasuredMarkdownList,
    item: MeasuredMarkdownListItem,
  ) => {
    const { blocks, emptyLine } = item;
    const text = emptyLine ??
      (blocks[0].type === "paragraph" ? blocks[0] : undefined);
    const bullet = text && listItemBullet(list, item, text);
    if (bullet) {
      pending.push({ ...text, bullet });
      blocks.slice(1).forEach((block) => addBlock(block, true));
      return;
    }
    flush();
    addMarkerToSlide(slide, item);
    if (emptyLine) {
      addEmptyLineToSlide(slide, emptyLine);
    }
    blocks.forEach((block) => addBlock(block, true));
  };

  blocks.forEach((block) => addBlock(block, false));
  flush();
}

function addTextBoxToSlide(
  slide: PptxSlide,
  paragraphs: TextBoxParagraph[],
  column: RectCoordsDims,
): void {
  if (paragraphs.length === 0) return;

  const top = (p: TextBoxParagraph) => p.position.y();
  const bottom = (p: TextBoxParagraph) => top(p) + p.mFormattedText.dims.h();
  const first = paragraphs[0];
  const last = paragraphs[paragraphs.length - 1];

  const runs = paragraphs.flatMap((paragraph, i) => {
    const paragraphRuns = withParagraphOptions(
      formattedTextToRuns(paragraph.mFormattedText),
      {
        ...paragraph.bullet,
        ...(i > 0
          ? {
            paraSpaceBefore: pixelsToPoints(
              top(paragraph) - bottom(paragraphs[i - 1]),
            ),
          }
          : {}),
      },
    );
    return paragraph === last ? paragraphRuns : withBreakLine(paragraphRuns);
  });

  slide.addText(runs, {
    x: pixelsToInches(column.x()),
    y: pixelsToInches(top(first)),
    w: pixelsToInches(column.w()),
    h: pixelsToInches(bottom(last) - top(first)),
    align: first.mFormattedText.alignH,
    valign: "top",
    margin: 0,
  });
}

function addEmptyLineToSlide(
  slide: PptxSlide,
  emptyLine: MeasuredMarkdownEmptyLine,
): void {
  const { mFormattedText, position } = emptyLine;
  addTextBoxToSlide(
    slide,
    [emptyLine],
    new RectCoordsDims({
      x: position.x(),
      y: position.y(),
      w: mFormattedText.maxWidth,
      h: mFormattedText.dims.h(),
    }),
  );
}

function addMarkerToSlide(
  slide: PptxSlide,
  { marker, bounds }: MeasuredMarkdownListItem,
): void {
  const x = marker.position.x();
  addMeasuredTextToSlide(
    slide,
    marker.mText,
    x,
    marker.position.y(),
    bounds.x() + bounds.w() - x,
    "left",
  );
}

// A paragraph ends at the run that carries `breakLine`.
function withBreakLine(runs: TextRun[]): TextRun[] {
  return runs.map((run, i) =>
    i === runs.length - 1
      ? { ...run, options: { ...run.options, breakLine: true } }
      : run
  );
}

// pptxgenjs writes a paragraph's properties once for every run in it, and a
// reader takes them from any one of those runs, so a paragraph's options go
// on all its runs. The text box's alignment keeps pptxgenjs from starting a
// new paragraph at each run that carries a bullet.
function withParagraphOptions(
  runs: TextRun[],
  options: Record<string, unknown>,
): TextRun[] {
  return runs.map((run) => ({
    ...run,
    options: { ...run.options, ...options },
  }));
}

// The largest number PowerPoint gives a paragraph, and its deepest level.
const MAX_AUTO_NUMBER = 32767;
const MAX_INDENT_LEVEL = 8;

// PowerPoint draws the marker and hangs the text after it. pptxgenjs sets the
// text's left margin to the bullet's indent times one more than the level, so
// each level's text indent is the model's wherever every level steps in by the
// same indent, as the model's defaults do. Undefined where PowerPoint has no
// such number or level.
function listItemBullet(
  list: MeasuredMarkdownList,
  item: MeasuredMarkdownListItem,
  text: MeasuredMarkdownEmptyLine,
): Record<string, unknown> | undefined {
  if (list.level > MAX_INDENT_LEVEL) {
    return undefined;
  }
  const indent = pixelsToPoints(text.position.x() - item.marker.position.x());
  const marker = item.marker.mText.lines.map((l) => l.text).join("");
  if (list.listType === "bullet") {
    return {
      indentLevel: list.level,
      bullet: {
        characterCode: (marker.codePointAt(0) ?? 0x2022).toString(16)
          .toUpperCase().padStart(4, "0"),
        indent,
      },
    };
  }
  const number = Number.parseInt(marker);
  if (number < 1 || number > MAX_AUTO_NUMBER) {
    return undefined;
  }
  return {
    indentLevel: list.level,
    bullet: {
      type: "number",
      style: autoNumberStyle(marker),
      numberStartAt: number,
      indent,
    },
  };
}

// PowerPoint numbers a list itself, with a period, a parenthesis or nothing
// after the number; any other suffix the model gives is drawn as a period.
function autoNumberStyle(marker: string): string {
  if (marker.endsWith(")")) return "arabicParenR";
  if (/^\d+$/.test(marker)) return "arabicPlain";
  return "arabicPeriod";
}

function addBackgroundToSlide(
  slide: PptxSlide,
  background: { rcd: RectCoordsDims; color: string },
): void {
  slide.addShape("rect", {
    ...rcdToSlidePosition(background.rcd),
    fill: pptxColor(background.color),
    line: { ...pptxColor(background.color), width: 0 },
  });
}

function addBlockquoteToSlide(
  slide: PptxSlide,
  block: MeasuredMarkdownBlockquote,
): void {
  if (block.background) {
    addBackgroundToSlide(slide, block.background);
  }

  // Add border line
  slide.addShape("line", {
    x: pixelsToInches(block.border.line.start.x()),
    y: pixelsToInches(block.border.line.start.y()),
    w: 0,
    h: pixelsToInches(block.border.line.end.y() - block.border.line.start.y()),
    line: {
      ...pptxColor(block.border.style.strokeColor),
      width: pixelsToPoints(block.border.style.strokeWidth),
    },
  });

  if (block.emptyLine) {
    addEmptyLineToSlide(slide, block.emptyLine);
  } else {
    addMarkdownBlocksToSlide(slide, block.blocks, block.blocks[0].bounds);
  }
}

function addCodeBlockToSlide(
  slide: PptxSlide,
  block: MeasuredMarkdownBlock & { type: "code-block" },
): void {
  addBackgroundToSlide(slide, block.background);

  const codeText = block.lines
    .flatMap((line) => line.mText.lines.map((l) => l.text))
    .join("\n");

  if (codeText) {
    const firstLine = block.lines[0];
    const lastLine = block.lines[block.lines.length - 1];
    const ti = firstLine.mText.ti;

    // Calculate content height from first line to bottom of last line
    const contentHeight = lastLine.y + lastLine.mText.dims.h() - firstLine.y;

    slide.addText(codeText, {
      x: pixelsToInches(block.contentPosition.x()),
      y: pixelsToInches(block.contentPosition.y()),
      w: pixelsToInches(
        block.bounds.w() - (block.contentPosition.x() - block.bounds.x()) * 2,
      ),
      h: pixelsToInches(contentHeight),
      fontFace: mapFontForPptx(ti.font.fontFamily),
      fontSize: pixelsToPoints(ti.fontSize),
      ...pptxColor(ti.color),
      valign: "top",
      margin: 0,
    });
  }
}

function addHorizontalRuleToSlide(
  slide: PptxSlide,
  block: MeasuredMarkdownBlock & { type: "horizontal-rule" },
): void {
  const color = typeof block.style.strokeColor === "string"
    ? block.style.strokeColor
    : "#cccccc";

  slide.addShape("line", {
    x: pixelsToInches(block.line.start.x()),
    y: pixelsToInches(block.line.start.y()),
    w: pixelsToInches(block.line.end.x() - block.line.start.x()),
    h: 0,
    line: {
      ...pptxColor(color),
      width: pixelsToPoints(block.style.strokeWidth),
    },
  });
}

const NO_BREAK_SPACE = "\u00a0";

// Each measured line is written as one, so that PowerPoint breaks the text
// where the measure did. A line with no run is a no-break space, because
// PowerPoint draws no bullet on a paragraph with no text and gives a line with
// none the height of its own default font.
function formattedTextToRuns(mFormattedText: MeasuredFormattedText): TextRun[] {
  const { baseStyle, lines } = mFormattedText;

  return lines.flatMap((line, lineIdx) => {
    const lineRuns = line.runs
      .map((run): TextRun => ({
        text: run.mText.lines.map((l) => l.text).join(""),
        options: {
          ...textStyleOptions(run.mText.ti, baseStyle),
          ...(run.link ? { hyperlink: { url: run.link.url } } : {}),
          ...(run.background
            ? { highlight: pptxHighlight(run.background.color) }
            : {}),
        },
      }))
      .filter((run) => run.text !== "");
    const written = lineRuns.length > 0 ? lineRuns : [{
      text: NO_BREAK_SPACE,
      options: textStyleOptions(baseStyle, baseStyle),
    }];
    // softBreakBefore creates Shift+Enter, not a paragraph break
    return written.map((run, runIdx) =>
      lineIdx > 0 && runIdx === 0
        ? { ...run, options: { ...run.options, softBreakBefore: true } }
        : run
    );
  });
}

function textStyleOptions(
  ti: TextInfoUnkeyed,
  baseStyle: TextInfoUnkeyed,
): Record<string, unknown> {
  const runStyle = getRunStyle(ti.font.weight, ti.font.italic ?? false);
  const charSpacing = getCharSpacingPts(
    baseStyle.letterSpacing,
    baseStyle.fontSize,
  );
  return {
    fontFace: mapFontForPptx(ti.font.fontFamily),
    fontSize: pixelsToPoints(ti.fontSize),
    ...pptxColor(ti.color),
    bold: runStyle === "bold" || runStyle === "bold-italic",
    italic: runStyle === "italic" || runStyle === "bold-italic",
    lineSpacingMultiple: baseStyle.lineHeight / 1.2,
    ...(charSpacing !== undefined ? { charSpacing } : {}),
  };
}

function getRunStyle(weight: number, italic: boolean): FormattedRunStyle {
  const isBold = weight >= 700;
  if (isBold && italic) return "bold-italic";
  if (isBold) return "bold";
  if (italic) return "italic";
  return "normal";
}

function getCharSpacingPts(
  letterSpacing: LetterSpacing,
  fontSize: number,
): number | undefined {
  if (letterSpacing.includes("em")) {
    const multiplier = Number(letterSpacing.replaceAll("em", ""));
    if (!isNaN(multiplier) && multiplier !== 0) {
      return pixelsToPoints(fontSize * multiplier);
    }
  }
  return undefined;
}
