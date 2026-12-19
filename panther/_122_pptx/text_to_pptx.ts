// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type {
  AlignH,
  FormattedRunStyle,
  LetterSpacing,
  MeasuredFormattedText,
  MeasuredMarkdown,
  MeasuredMarkdownItem,
  MeasuredText,
  RectCoordsDims,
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
  addMarkdownItemsToSlide(slide, mMarkdown.markdownItems, bounds.w());
}

function addMarkdownItemsToSlide(
  slide: PptxSlide,
  items: MeasuredMarkdownItem[],
  width: number,
): void {
  // Group consecutive text items (paragraph, heading, list-item) into single text boxes
  // Keep blockquotes, code-blocks, and horizontal rules separate (they have special rendering)
  type TextItem = MeasuredMarkdownItem & {
    type: "paragraph" | "heading" | "list-item";
  };
  let accumulatedItems: TextItem[] = [];

  const flushTextBox = () => {
    if (accumulatedItems.length === 0) return;

    const textRuns: TextRun[] = [];

    for (let i = 0; i < accumulatedItems.length; i++) {
      const item = accumulatedItems[i];
      const prevItem = i > 0 ? accumulatedItems[i - 1] : null;
      const isLastItem = i === accumulatedItems.length - 1;

      const runs = item.type === "list-item"
        ? getListItemRuns(item)
        : formattedTextToRuns(item.mFormattedText);
      const itemRuns = prevItem
        ? withParagraphOptions(runs, {
          paraSpaceBefore: pixelsToPoints(
            item.bounds.y() - (prevItem.bounds.y() + prevItem.bounds.h()),
          ),
        })
        : runs;

      if (itemRuns.length > 0) {
        // If not the last item, add breakLine to the last run to create paragraph break
        if (!isLastItem) {
          const lastRun = itemRuns[itemRuns.length - 1];
          lastRun.options = {
            ...lastRun.options,
            breakLine: true,
          };
        }

        textRuns.push(...itemRuns);
      }
    }

    if (textRuns.length > 0) {
      // Use first item's position and full container width
      // This ensures text boxes after blockquotes/code-blocks are positioned correctly
      const firstItem = accumulatedItems[0];
      const lastItem = accumulatedItems[accumulatedItems.length - 1];
      const textBoxHeight = lastItem.bounds.y() + lastItem.bounds.h() -
        firstItem.bounds.y();
      const firstFormattedText = firstItem.type === "list-item"
        ? firstItem.content.mFormattedText
        : firstItem.mFormattedText;

      slide.addText(textRuns, {
        x: pixelsToInches(firstItem.bounds.x()),
        y: pixelsToInches(firstItem.bounds.y()),
        w: pixelsToInches(width),
        h: pixelsToInches(textBoxHeight),
        align: firstFormattedText.alignH,
        valign: "top",
        margin: 0,
      });
    }

    accumulatedItems = [];
  };

  for (const item of items) {
    const isTextItem = item.type === "paragraph" ||
      item.type === "heading" ||
      item.type === "list-item";

    if (isTextItem) {
      accumulatedItems.push(item as TextItem);
    } else {
      // Flush accumulated text items before rendering non-text item
      flushTextBox();

      // Render non-text items separately
      switch (item.type) {
        case "blockquote":
          addBlockquoteToSlide(slide, item);
          break;
        case "code-block":
          addCodeBlockToSlide(slide, item);
          break;
        case "horizontal-rule":
          addHorizontalRuleToSlide(slide, item);
          break;
      }
    }
  }

  // Flush any remaining text items
  flushTextBox();
}

function getListItemRuns(
  item: MeasuredMarkdownItem & { type: "list-item" },
): TextRun[] {
  return withParagraphOptions(
    formattedTextToRuns(item.content.mFormattedText),
    listItemBullet(item),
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

// PowerPoint draws the marker and hangs the text after it. pptxgenjs sets the
// text's left margin to the bullet's indent times one more than the level, so
// each level's text indent is the model's wherever every level steps in by the
// same indent, as the model's defaults do.
function listItemBullet(
  item: MeasuredMarkdownItem & { type: "list-item" },
): Record<string, unknown> {
  const indent = pixelsToPoints(
    item.content.position.x() - item.marker.position.x(),
  );
  const marker = item.marker.mText.lines.map((l) => l.text).join("");
  return {
    indentLevel: item.level,
    bullet: item.listType === "numbered"
      ? {
        type: "number",
        style: autoNumberStyle(marker),
        numberStartAt: item.listIndex ?? 1,
        indent,
      }
      : {
        characterCode: (marker.codePointAt(0) ?? 0x2022).toString(16)
          .toUpperCase().padStart(4, "0"),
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
  item: MeasuredMarkdownItem & { type: "blockquote" },
): void {
  if (item.background) {
    addBackgroundToSlide(slide, item.background);
  }

  // Add border line
  slide.addShape("line", {
    x: pixelsToInches(item.border.line.start.x()),
    y: pixelsToInches(item.border.line.start.y()),
    w: 0,
    h: pixelsToInches(item.border.line.end.y() - item.border.line.start.y()),
    line: {
      ...pptxColor(item.border.style.strokeColor),
      width: pixelsToPoints(item.border.style.strokeWidth),
    },
  });

  const first = item.items.at(0);
  if (first) {
    addMarkdownItemsToSlide(slide, item.items, first.bounds.w());
  }
}

function addCodeBlockToSlide(
  slide: PptxSlide,
  item: MeasuredMarkdownItem & { type: "code-block" },
): void {
  addBackgroundToSlide(slide, item.background);

  const codeText = item.lines
    .flatMap((line) => line.mText.lines.map((l) => l.text))
    .join("\n");

  if (codeText) {
    const firstLine = item.lines[0];
    const lastLine = item.lines[item.lines.length - 1];
    const ti = firstLine.mText.ti;

    // Calculate content height from first line to bottom of last line
    const contentHeight = lastLine.y + lastLine.mText.dims.h() - firstLine.y;

    slide.addText(codeText, {
      x: pixelsToInches(item.contentPosition.x()),
      y: pixelsToInches(item.contentPosition.y()),
      w: pixelsToInches(
        item.bounds.w() - (item.contentPosition.x() - item.bounds.x()) * 2,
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
  item: MeasuredMarkdownItem & { type: "horizontal-rule" },
): void {
  const color = typeof item.style.strokeColor === "string"
    ? item.style.strokeColor
    : "#cccccc";

  slide.addShape("line", {
    x: pixelsToInches(item.line.start.x()),
    y: pixelsToInches(item.line.start.y()),
    w: pixelsToInches(item.line.end.x() - item.line.start.x()),
    h: 0,
    line: {
      ...pptxColor(color),
      width: pixelsToPoints(item.style.strokeWidth),
    },
  });
}

function formattedTextToRuns(mFormattedText: MeasuredFormattedText): TextRun[] {
  const runs: TextRun[] = [];
  const baseStyle = mFormattedText.baseStyle;
  const baseColor = baseStyle.color;
  const baseCharSpacing = getCharSpacingPts(
    baseStyle.letterSpacing,
    baseStyle.fontSize,
  );
  const baseLineSpacingMultiple = baseStyle.lineHeight / 1.2;

  // Preserve measured line breaks to match PDF layout
  for (let lineIdx = 0; lineIdx < mFormattedText.lines.length; lineIdx++) {
    const line = mFormattedText.lines[lineIdx];
    const needsSoftBreak = lineIdx > 0; // Soft break before lines after the first

    for (let runIdx = 0; runIdx < line.runs.length; runIdx++) {
      const run = line.runs[runIdx];
      const mText = run.mText;
      const text = mText.lines.map((l) => l.text).join("");
      if (!text) continue;

      const runStyle = getRunStyle(
        mText.ti.font.weight,
        mText.ti.font.italic ?? false,
      );
      const isBold = runStyle === "bold" || runStyle === "bold-italic";
      const isItalic = runStyle === "italic" || runStyle === "bold-italic";

      // Use the run's actual color (carries link color even when the link
      // underline is disabled) or base color
      const runColor = mText.ti.color ?? baseColor;

      const options: Record<string, unknown> = {
        fontFace: mapFontForPptx(mText.ti.font.fontFamily),
        fontSize: pixelsToPoints(mText.ti.fontSize),
        ...pptxColor(runColor),
        bold: isBold,
        italic: isItalic,
        lineSpacingMultiple: baseLineSpacingMultiple,
        ...(baseCharSpacing !== undefined
          ? { charSpacing: baseCharSpacing }
          : {}),
      };

      // Add soft break before first run of each line (except first line)
      // softBreakBefore creates Shift+Enter, not a paragraph break
      if (needsSoftBreak && runIdx === 0) {
        options.softBreakBefore = true;
      }

      // Add hyperlink if this run is a link
      if (run.link) {
        options.hyperlink = { url: run.link.url };
      }

      if (run.background) {
        options.highlight = pptxHighlight(run.background.color);
      }

      runs.push({ text, options });
    }
  }

  return runs;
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
