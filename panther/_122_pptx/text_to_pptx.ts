// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  type Affine,
  affineRect,
  type AlignH,
  type AlignV,
  applyAffine,
  assertNever,
  getAlignedX,
  getAlignedY,
  isSubScene,
  type LetterSpacing,
  type MarkdownBlockPrimitive,
  type MarkdownBlockText,
  markdownRunRcd,
  type MeasuredMarkdown,
  type PageTextPrimitive,
  RectCoordsDims,
  type SceneElement,
  type TextInfoUnkeyed,
} from "./deps.ts";
import type { PptxSlide } from "./types.ts";
import {
  pixelsToPoints,
  pptxColor,
  pptxHighlight,
  rcdToSlidePosition,
} from "./pptx_units.ts";
import { mapFontForPptx } from "./font_mapping.ts";
import { addLineToSlide, addRectToSlide } from "./shapes_to_pptx.ts";

// `w` is the width the text may take, not the width it was measured to take, so
// that PowerPoint's font metrics, which differ from the measured ones, do not
// wrap a line the measure kept whole.
export function addMeasuredTextToSlide(
  slide: PptxSlide,
  { mText, position, alignH, alignV }: PlacedText,
  w: number,
): void {
  const h = mText.dims.h();
  addPlainTextToSlide(
    slide,
    mText.lines.map((line) => line.text).join("\n"),
    mText.ti,
    new RectCoordsDims({
      x: getAlignedX(position.x(), -w, alignH),
      y: getAlignedY(position.y(), -h, alignV),
      w,
      h,
    }),
    alignH,
    alignV,
  );
}

// `affine` places the markdown's scene on the slide.
export function addMeasuredMarkdownToSlide(
  slide: PptxSlide,
  mMarkdown: MeasuredMarkdown,
  affine: Affine,
): void {
  addBlocksToSlide(
    slide,
    mMarkdown.scene.elements.filter(isMarkdownBlock),
    affine,
  );
}

type PlacedText = Pick<
  PageTextPrimitive,
  "mText" | "position" | "alignH" | "alignV"
>;

type TextRun = { text: string; options?: Record<string, unknown> };

function addPlainTextToSlide(
  slide: PptxSlide,
  text: string,
  ti: TextInfoUnkeyed,
  rcd: RectCoordsDims,
  align: AlignH,
  valign: AlignV,
): void {
  if (!text.trim()) {
    return;
  }

  const charSpacing = getCharSpacingPts(ti.letterSpacing, ti.fontSize);

  slide.addText(text, {
    ...rcdToSlidePosition(rcd),
    fontFace: mapFontForPptx(ti.font.fontFamily),
    fontSize: pixelsToPoints(ti.fontSize),
    ...pptxColor(ti.color),
    bold: ti.font.weight >= 700,
    italic: ti.font.italic ?? false,
    align,
    valign,
    margin: 0,
    lineSpacingMultiple: ti.lineHeight / 1.2,
    ...(charSpacing !== undefined ? { charSpacing } : {}),
  });
}

function isMarkdownBlock(el: SceneElement): el is MarkdownBlockPrimitive {
  return !isSubScene(el) && el.type === "markdown-block";
}

type TextBoxParagraph = {
  text: MarkdownBlockText;
  bullet?: Record<string, unknown>;
};

// `blocks` are all of a markdown's or all that one quote holds, so the first
// stands at their left edge, is as wide as their column and is in no list item
// among them.
//
// The text of consecutive blocks, and of the items that start with a paragraph
// or are empty, is one text box as wide as the column, so that it is edited as
// one text. pptxgenjs gives a paragraph a left margin only with a bullet, so
// any other text in an item is a text box of its own at its measured place, and
// an item PowerPoint cannot give its marker to has the marker as one too.
function addBlocksToSlide(
  slide: PptxSlide,
  blocks: MarkdownBlockPrimitive[],
  affine: Affine,
): void {
  if (blocks.length === 0) {
    return;
  }
  const { hitBounds: column, meta: { listItemDepth } } = blocks[0];
  let pending: TextBoxParagraph[] = [];

  const flush = () => {
    addTextBoxToSlide(slide, pending, column, affine);
    pending = [];
  };

  const addAlone = (text: MarkdownBlockText) => {
    flush();
    addTextBoxToSlide(slide, [{ text }], text.alignRcd, affine);
  };

  for (const { block, held } of groupByQuote(blocks)) {
    const { meta, texts } = block;
    switch (meta.blockType) {
      case "paragraph":
      case "heading":
        for (const text of texts) {
          if (meta.listItemDepth > listItemDepth) {
            addAlone(text);
          } else {
            pending.push({ text });
          }
        }
        break;
      case "list-item": {
        const text = texts.at(0);
        const bullet = text && listItemBullet(block, text);
        if (bullet) {
          pending.push({ text, bullet });
          break;
        }
        flush();
        addMarkerToSlide(slide, block, affine);
        if (text) {
          addAlone(text);
        }
        break;
      }
      case "blockquote":
        flush();
        addBackgroundToSlide(slide, block, affine);
        addBarToSlide(slide, block, affine);
        texts.forEach(addAlone);
        addBlocksToSlide(slide, held, affine);
        break;
      case "horizontal-rule":
        flush();
        addBarToSlide(slide, block, affine);
        break;
      case "code-block":
        flush();
        addBackgroundToSlide(slide, block, affine);
        for (const text of texts) {
          addCodeToSlide(slide, text, affine);
        }
        break;
      default:
        assertNever(meta);
    }
  }
  flush();
}

type BlockWithHeld = {
  block: MarkdownBlockPrimitive;
  held: MarkdownBlockPrimitive[];
};

// The blocks no quote among them holds, each quote with those it holds, which
// follow it.
function groupByQuote(blocks: MarkdownBlockPrimitive[]): BlockWithHeld[] {
  const groups: BlockWithHeld[] = [];
  for (const block of blocks) {
    const last = groups.at(-1);
    if (last && block.meta.quoteDepth > last.block.meta.quoteDepth) {
      last.held.push(block);
    } else {
      groups.push({ block, held: [] });
    }
  }
  return groups;
}

function addTextBoxToSlide(
  slide: PptxSlide,
  paragraphs: TextBoxParagraph[],
  column: RectCoordsDims,
  affine: Affine,
): void {
  if (paragraphs.length === 0) return;

  const rcds = paragraphs.map(({ text }) => text.alignRcd);
  const top = rcds[0].y();
  const bottom = rcds[rcds.length - 1].bottomY();

  const runs = paragraphs.flatMap(({ text, bullet }, i) => {
    const paragraphRuns = withParagraphOptions(textToRuns(text), {
      ...bullet,
      ...(i > 0
        ? {
          paraSpaceBefore: pixelsToPoints(
            rcds[i].y() - rcds[i - 1].bottomY(),
          ),
        }
        : {}),
    });
    return i === paragraphs.length - 1
      ? paragraphRuns
      : withBreakLine(paragraphRuns);
  });

  slide.addText(runs, {
    ...rcdToSlidePosition(affineRect(
      affine,
      new RectCoordsDims({
        x: column.x(),
        y: top,
        w: column.w(),
        h: bottom - top,
      }),
    )),
    align: paragraphs[0].text.alignH,
    valign: "top",
    margin: 0,
  });
}

function addMarkerToSlide(
  slide: PptxSlide,
  { marker, hitBounds }: MarkdownBlockPrimitive,
  affine: Affine,
): void {
  if (marker === undefined) {
    return;
  }
  const rcd = markdownRunRcd(marker);
  addPlainTextToSlide(
    slide,
    marker.text,
    marker.ti,
    affineRect(
      affine,
      rcd.getAdjusted({ w: hitBounds.rightX() - rcd.x() }),
    ),
    "left",
    "top",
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
// such number or level, or the item draws no marker.
function listItemBullet(
  { meta, marker }: MarkdownBlockPrimitive,
  text: MarkdownBlockText,
): Record<string, unknown> | undefined {
  const char = marker?.text.codePointAt(0);
  if (
    meta.blockType !== "list-item" || marker === undefined ||
    char === undefined || meta.level > MAX_INDENT_LEVEL
  ) {
    return undefined;
  }
  const { listType, level, listIndex } = meta;
  const indent = pixelsToPoints(text.alignRcd.x() - marker.x);
  if (listType === "bullet") {
    return {
      indentLevel: level,
      bullet: {
        characterCode: char.toString(16).toUpperCase().padStart(4, "0"),
        indent,
      },
    };
  }
  if (
    listIndex === undefined || listIndex < 1 || listIndex > MAX_AUTO_NUMBER
  ) {
    return undefined;
  }
  return {
    indentLevel: level,
    bullet: {
      type: "number",
      style: autoNumberStyle(marker.text),
      numberStartAt: listIndex,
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
  { background }: MarkdownBlockPrimitive,
  affine: Affine,
): void {
  if (background === undefined) {
    return;
  }
  addRectToSlide(slide, affineRect(affine, background.rcd), {
    fillColor: background.color,
  });
}

function addBarToSlide(
  slide: PptxSlide,
  { bar }: MarkdownBlockPrimitive,
  affine: Affine,
): void {
  if (bar === undefined) {
    return;
  }
  addLineToSlide(
    slide,
    [
      applyAffine(affine, bar.from.asObject()),
      applyAffine(affine, bar.to.asObject()),
    ],
    {
      strokeColor: bar.color,
      strokeWidth: bar.strokeWidth,
      lineDash: "solid",
    },
  );
}

function addCodeToSlide(
  slide: PptxSlide,
  { lines, ti, alignRcd }: MarkdownBlockText,
  affine: Affine,
): void {
  const codeText = lines
    .flatMap((line) => line.runs.map((run) => run.text))
    .join("\n");
  if (codeText === "") {
    return;
  }

  slide.addText(codeText, {
    ...rcdToSlidePosition(affineRect(affine, alignRcd)),
    fontFace: mapFontForPptx(ti.font.fontFamily),
    fontSize: pixelsToPoints(ti.fontSize),
    ...pptxColor(ti.color),
    valign: "top",
    margin: 0,
  });
}

const NO_BREAK_SPACE = "\u00a0";

// Each measured line is written as one, so that PowerPoint breaks the text
// where the measure did. A line with no run is a no-break space, because
// PowerPoint draws no bullet on a paragraph with no text and gives a line with
// none the height of its own default font.
function textToRuns({ lines, ti: baseStyle }: MarkdownBlockText): TextRun[] {
  return lines.flatMap((line, lineIdx) => {
    const lineRuns = line.runs.map((run): TextRun => ({
      text: run.text,
      options: {
        ...textStyleOptions(run.ti, baseStyle),
        ...(run.link ? { hyperlink: { url: run.link } } : {}),
        ...(run.codeBackground
          ? { highlight: pptxHighlight(run.codeBackground) }
          : {}),
      },
    }));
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
  const charSpacing = getCharSpacingPts(
    baseStyle.letterSpacing,
    baseStyle.fontSize,
  );
  return {
    fontFace: mapFontForPptx(ti.font.fontFamily),
    fontSize: pixelsToPoints(ti.fontSize),
    ...pptxColor(ti.color),
    bold: ti.font.weight >= 700,
    italic: ti.font.italic ?? false,
    lineSpacingMultiple: baseStyle.lineHeight / 1.2,
    ...(charSpacing !== undefined ? { charSpacing } : {}),
  };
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
