// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type {
  ConvertMarkdownToWordOptions,
  PageBreakRules,
} from "./converter.ts";
import type {
  IImageOptions,
  ImageMap,
  IParagraphOptions,
  ITableCellOptions,
  MarkdownInline,
  MergedMarkdownStyle,
  ParsedMarkdown,
  ParsedMarkdownBlock,
  TextInfoUnkeyed,
} from "./deps.ts";
import {
  assertNever,
  BorderStyle,
  convertInchesToTwip,
  CustomMarkdownStyle,
  Document,
  ExternalHyperlink,
  getListLevelStyle,
  HeadingLevel,
  ImageRun,
  LineRuleType,
  PageOrientation,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TextRun,
  VerticalAlign,
  WidthType,
} from "./deps.ts";
import {
  BULLETS_REFERENCE,
  createFooterFromWordConfig,
  createNumberingFromMerged,
  createStylesFromMerged,
  getLinkColorFromMerged,
  getPagePropertiesFromWordConfig,
  LAST_WORD_LIST_LEVEL,
  LIST_PARAGRAPH_STYLE_ID,
  mergeWordConfig,
  type WordNumberedList,
} from "./styles.ts";
import {
  DEFAULT_WORD_SPECIFIC_CONFIG,
  type WordSpecificConfig,
} from "./word_specific_config.ts";
import {
  pixelsToHalfPoints,
  pixelsToTwips,
  twipsToPixels,
  wordHex,
} from "./word_units.ts";

export function buildWordDocument(
  parsedDoc: ParsedMarkdown,
  options?: ConvertMarkdownToWordOptions,
): Document {
  const styleClass = new CustomMarkdownStyle(options?.style);
  const merged = styleClass.getMergedMarkdownStyle();

  const wordConfig = mergeWordConfig(options?.wordConfig);

  const context: WordBuildContext = {
    merged,
    wordConfig,
    images: options?.images,
    numberedLists: [],
  };

  const children = writeBlocks(buildBlockRun(parsedDoc.blocks, context, {
    indent: 0,
    width: getPageTextWidthTwips(wordConfig),
    pageBreakRules: options?.pageBreakRules,
  }));

  return new Document({
    styles: createStylesFromMerged(merged, wordConfig),
    numbering: createNumberingFromMerged(merged, context.numberedLists),
    sections: [
      {
        properties: getPagePropertiesFromWordConfig(wordConfig),
        children,
        footers: {
          default: createFooterFromWordConfig(wordConfig),
        },
      },
    ],
  });
}

type WordBuildContext = {
  merged: MergedMarkdownStyle;
  wordConfig: WordSpecificConfig;
  images: ImageMap | undefined;
  // Each numbered list built so far, for the document's numbering.
  numberedLists: WordNumberedList[];
};

// How a run of blocks is written: the whole document, a blockquote's inside or
// a list item's.
type WordBlockRun = {
  // Where its blocks start and how wide they are, in twips. The indent is from
  // the left edge of the page's text or of the blockquote's cell.
  indent: number;
  width: number;
  // The space between its blocks. Without it, their own margins, collapsed.
  gap?: number;
  paragraphStyle?: BaseTextStyle;
  pageBreakRules?: PageBreakRules;
  // The list item whose blocks these are. The first carries its marker.
  item?: WordListItem;
};

type WordListItem = {
  // Its list's numbering reference.
  reference: string;
  // How many lists hold its list within its quote.
  level: number;
  markerIndent: number;
};

type WordContent = { paragraph: IParagraphOptions } | { table: Table };

type WordBlock = { spaceAbove: number } & WordContent;

const EMPTY_PARAGRAPH: ParsedMarkdownBlock = { type: "paragraph", content: [] };

// Indents and paddings can add up to more than the width there is, and docx
// throws on a width below 0.
const MIN_RUN_WIDTH_TWIPS = 720;

function buildBlockRun(
  blocks: ParsedMarkdownBlock[],
  context: WordBuildContext,
  run: WordBlockRun,
  spaceAbove = 0,
): WordBlock[] {
  const { merged } = context;
  return blocks.flatMap((block, i): WordBlock[] => {
    const isFirst = i === 0;
    const space = isFirst ? spaceAbove : run.gap ?? Math.max(
      getBlockMargins(blocks[i - 1], merged).bottom,
      getBlockMargins(block, merged).top,
    );
    return block.type === "list"
      ? buildList(block, context, run, space)
      : [{ spaceAbove: space, ...buildBlock(block, context, run, isFirst) }];
  });
}

function writeBlocks(blocks: WordBlock[]): (Paragraph | Table)[] {
  return blocks.flatMap((block, i) => {
    const next = blocks.at(i + 1);
    // A table takes no spacing, so what stands above it holds the space
    // between them.
    const spaceAboveNextTable = next && "table" in next
      ? next.spaceAbove
      : undefined;
    if ("table" in block) {
      // Word joins two tables with nothing between them into one.
      return spaceAboveNextTable === undefined
        ? [block.table]
        : [block.table, spacerParagraph(spaceAboveNextTable)];
    }
    return [
      new Paragraph({
        ...block.paragraph,
        spacing: {
          ...block.paragraph.spacing,
          before: pixelsToTwips(block.spaceAbove),
          after: pixelsToTwips(spaceAboveNextTable ?? 0),
        },
      }),
    ];
  });
}

function buildList(
  list: ParsedMarkdownBlock & { type: "list" },
  context: WordBuildContext,
  run: WordBlockRun,
  spaceAbove: number,
): WordBlock[] {
  const { merged, numberedLists } = context;
  const level = run.item ? run.item.level + 1 : 0;
  const { markerIndent, textIndent } = getListLevelStyle(
    list.listType === "bullet" ? merged.bulletList : merged.numberedList,
    level,
  );
  const reference = list.listType === "bullet"
    ? BULLETS_REFERENCE
    : `numbering-${numberedLists.length + 1}`;
  if (list.listType === "numbered") {
    numberedLists.push({
      reference,
      level: Math.min(level, LAST_WORD_LIST_LEVEL),
      start: list.start,
    });
  }
  const indent = pixelsToTwips(textIndent);
  const itemRun: WordBlockRun = {
    indent,
    width: Math.max(MIN_RUN_WIDTH_TWIPS, run.indent + run.width - indent),
    gap: merged.margins.list.gap,
    item: { reference, level, markerIndent: pixelsToTwips(markerIndent) },
  };
  return list.items.flatMap(({ blocks }, i) =>
    buildBlockRun(
      canCarryMarker(blocks.at(0)) ? blocks : [EMPTY_PARAGRAPH, ...blocks],
      context,
      itemRun,
      i === 0 ? spaceAbove : merged.margins.list.gap,
    )
  );
}

// A Word paragraph carries one marker, and a table's columns are its data, so
// the marker of an item that starts with a list or a table has a line of its
// own above it.
function canCarryMarker(block: ParsedMarkdownBlock | undefined): boolean {
  return block !== undefined && block.type !== "list" && block.type !== "table";
}

function getBlockMargins(
  block: ParsedMarkdownBlock,
  merged: MergedMarkdownStyle,
): { top: number; bottom: number } {
  switch (block.type) {
    case "paragraph":
      return merged.margins.paragraph;
    case "heading": {
      const key = `h${block.level}` as
        | "h1"
        | "h2"
        | "h3"
        | "h4"
        | "h5"
        | "h6";
      return merged.margins[key];
    }
    case "list":
      return merged.margins.list;
    case "blockquote":
      return merged.margins.blockquote;
    case "horizontal-rule":
      return merged.margins.horizontalRule;
    case "image":
      return merged.margins.image;
    case "table":
      return merged.margins.table;
    case "code-block":
      return merged.margins.code;
  }
}

function shouldPageBreakBefore(
  block: ParsedMarkdownBlock,
  pageBreakRules: PageBreakRules | undefined,
  isFirst: boolean,
): boolean {
  if (isFirst || !pageBreakRules) return false;
  if (block.type !== "heading") return false;
  if (block.level === 1 && pageBreakRules.h1AlwaysNewPage) return true;
  if (block.level === 2 && pageBreakRules.h2AlwaysNewPage) return true;
  if (block.level === 3 && pageBreakRules.h3AlwaysNewPage) return true;
  return false;
}

function buildBlock(
  block: Exclude<ParsedMarkdownBlock, { type: "list" }>,
  context: WordBuildContext,
  run: WordBlockRun,
  isFirst: boolean,
): WordContent {
  const { merged, wordConfig } = context;
  const marker = isFirst ? run.item : undefined;
  const place = placeParagraph(run.indent, marker);
  const children = "content" in block
    ? buildInlineContent(
      block.content,
      merged,
      block.type === "paragraph" ? run.paragraphStyle : undefined,
    )
    : [];
  const pageBreakBefore = shouldPageBreakBefore(
    block,
    run.pageBreakRules,
    isFirst,
  );

  switch (block.type) {
    case "heading": {
      const headingLevel = block.level === 1
        ? HeadingLevel.HEADING_1
        : block.level === 2
        ? HeadingLevel.HEADING_2
        : block.level === 3
        ? HeadingLevel.HEADING_3
        : block.level === 4
        ? HeadingLevel.HEADING_4
        : block.level === 5
        ? HeadingLevel.HEADING_5
        : HeadingLevel.HEADING_6;

      return {
        paragraph: {
          ...place,
          heading: headingLevel,
          children,
          pageBreakBefore,
          // Word draws a number or a bullet in its paragraph mark's text.
          run: marker && {
            size: pixelsToHalfPoints(merged.text.list.fontSize),
            color: wordHex(merged.text.list.color),
            bold: false,
          },
        },
      };
    }

    case "horizontal-rule": {
      const { strokeColor, strokeWidth } = merged.horizontalRule;
      const border = {
        bottom: {
          style: BorderStyle.SINGLE,
          size: strokeWidth * 8,
          color: wordHex(strokeColor),
        },
      };
      if (marker) {
        // Word draws a paragraph's border under its marker too, and at the foot
        // of its line. In a cell of its own the rule starts at the item's text
        // and stands at the middle of the row, which the marker makes one line
        // of the list's text high.
        return {
          table: buildBoxTable(
            [{
              width: run.width,
              children: [new Paragraph({ border, spacing: exactHeight(1) })],
              verticalAlign: VerticalAlign.CENTER,
              margins: NO_MARGINS,
            }],
            run.indent,
            { item: marker, paddingTop: 0, firstLineTop: 0 },
          ),
        };
      }
      return {
        paragraph: { ...place, text: "", border, spacing: { line: 0 } },
      };
    }

    case "blockquote": {
      const bqStyle = merged.blockquote;
      const borderWidth = pixelsToTwips(bqStyle.leftBorderWidth);
      const contentWidth = run.width - borderWidth;
      const margins = {
        top: pixelsToTwips(bqStyle.paddingTop),
        bottom: pixelsToTwips(bqStyle.paddingBottom),
        left: pixelsToTwips(bqStyle.paddingLeft),
        right: pixelsToTwips(bqStyle.paddingRight),
      };

      const quoted = writeBlocks(buildBlockRun(
        block.blocks.length > 0 ? block.blocks : [EMPTY_PARAGRAPH],
        context,
        {
          indent: 0,
          width: Math.max(
            MIN_RUN_WIDTH_TWIPS,
            contentWidth - margins.left - margins.right,
          ),
          gap: bqStyle.paragraphGap,
          paragraphStyle: { italics: true },
        },
      ));

      return {
        table: buildBoxTable(
          [
            {
              width: borderWidth,
              children: [new Paragraph({ children: [] })],
              shading: {
                type: ShadingType.CLEAR,
                fill: wordHex(bqStyle.leftBorderColor),
                color: "auto",
              },
              margins: NO_MARGINS,
            },
            {
              width: contentWidth,
              // A cell must end in a paragraph, which docx adds at full height
              // after a table, so a quote that ends in one ends in a paragraph
              // 1px high.
              children: quoted.at(-1) instanceof Table
                ? [...quoted, spacerParagraph(1)]
                : quoted,
              margins,
            },
          ],
          run.indent,
          marker && {
            item: marker,
            paddingTop: margins.top,
            firstLineTop: getFirstLineTop(block, merged),
          },
        ),
      };
    }

    case "table":
      return { table: buildWordTable(block, merged, wordConfig, run) };

    case "image":
      return {
        paragraph: { ...place, children: [buildImage(block, context, run)] },
      };

    case "code-block": {
      const codeLines = block.code.split("\n");
      if (codeLines.length > 0 && codeLines[codeLines.length - 1] === "") {
        codeLines.pop();
      }
      const codeChildren: TextRun[] = [];
      for (let i = 0; i < codeLines.length; i++) {
        if (i > 0) {
          codeChildren.push(new TextRun({ text: "", break: 1 }));
        }
        codeChildren.push(
          new TextRun({
            text: codeLines[i],
            font: CODE_FONT,
          }),
        );
      }
      const codePaddingH = pixelsToTwips(merged.code.paddingHorizontal);
      const codePaddingV = pixelsToTwips(merged.code.paddingVertical);

      // Use a single-cell table to get proper internal padding with shading
      return {
        table: buildBoxTable(
          [{
            width: run.width,
            children: [
              new Paragraph({
                children: codeChildren,
                spacing: { before: 0, after: 0 },
              }),
            ],
            shading: {
              type: ShadingType.CLEAR,
              fill: wordHex(merged.code.backgroundColor),
              color: "auto",
            },
            margins: {
              top: codePaddingV,
              bottom: codePaddingV,
              left: codePaddingH,
              right: codePaddingH,
            },
          }],
          run.indent,
          marker && {
            item: marker,
            paddingTop: codePaddingV,
            firstLineTop: getFirstLineTop(block, merged),
          },
        ),
      };
    }

    case "paragraph":
      return {
        paragraph: {
          ...place,
          style: run.item && LIST_PARAGRAPH_STYLE_ID,
          children,
        },
      };

    default:
      return assertNever(block);
  }
}

// Where a paragraph stands and, where it starts an item, the item's marker.
function placeParagraph(
  indent: number,
  marker: WordListItem | undefined,
): Pick<IParagraphOptions, "indent" | "numbering"> {
  if (!marker) {
    return { indent: indent > 0 ? { left: indent } : undefined };
  }
  return {
    numbering: getNumbering(marker),
    // The numbering holds the indents of the levels Word has. A list below them
    // is written at the last and moved in to its own.
    indent: marker.level > LAST_WORD_LIST_LEVEL
      ? { left: indent, hanging: indent - marker.markerIndent }
      : undefined,
  };
}

function getNumbering({ reference, level }: WordListItem) {
  return { reference, level: Math.min(level, LAST_WORD_LIST_LEVEL) };
}

type BoxCell = Omit<ITableCellOptions, "width"> & { width: number };

type BoxMarker = {
  item: WordListItem;
  paddingTop: number;
  firstLineTop: number;
};

// A blockquote, a code block or a rule that starts an item: a row of cells with
// no borders and, where it starts an item, a cell before them that holds the
// item's marker.
function buildBoxTable(
  boxCells: BoxCell[],
  indent: number,
  marker: BoxMarker | undefined,
): Table {
  const cells = marker
    ? [
      buildMarkerCell(
        marker,
        indent - marker.item.markerIndent,
        sumWidths(boxCells),
      ),
      ...boxCells,
    ]
    : boxCells;

  return new Table({
    rows: [
      new TableRow({
        children: cells.map(({ width, ...cell }) =>
          new TableCell({
            ...cell,
            width: { size: width, type: WidthType.DXA },
          })
        ),
      }),
    ],
    columnWidths: cells.map(({ width }) => width),
    layout: TableLayoutType.FIXED,
    indent: {
      size: marker ? marker.item.markerIndent : indent,
      type: WidthType.DXA,
    },
    width: { size: sumWidths(cells), type: WidthType.DXA },
    borders: {
      top: NO_BORDER,
      bottom: NO_BORDER,
      left: NO_BORDER,
      right: NO_BORDER,
      insideHorizontal: NO_BORDER,
      insideVertical: NO_BORDER,
    },
  });
}

function sumWidths(cells: BoxCell[]): number {
  return cells.reduce((sum, { width }) => sum + width, 0);
}

function buildMarkerCell(
  { item, paddingTop, firstLineTop }: BoxMarker,
  width: number,
  boxWidth: number,
): BoxCell {
  return {
    width,
    children: [
      new Paragraph({
        numbering: getNumbering(item),
        // The tab after a number wider than the cell reaches the next default
        // stop, and wraps to a second line where that is past the paragraph's
        // right edge, so that edge is the box's.
        indent: { left: width, hanging: width, right: -boxWidth },
        // LibreOffice gives every cell of a row the largest top margin among
        // them, so what the marker stands below the padding is its paragraph's
        // space.
        spacing: { before: Math.max(0, firstLineTop - paddingTop), after: 0 },
      }),
    ],
    margins: { top: paddingTop, bottom: 0, left: 0, right: 0 },
  };
}

const NO_BORDER = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };
const NO_MARGINS = { top: 0, bottom: 0, left: 0, right: 0 };

// How far below a block's top, in twips, a line of list text starts that stands
// on the baseline of the first line the block draws. A baseline is taken to be
// a font size below its line's top, since no font's metrics are read here.
function getFirstLineTop(
  block: ParsedMarkdownBlock | undefined,
  merged: MergedMarkdownStyle,
): number {
  const { text, blockquote, code, table } = merged;
  const lineTop = ({ fontSize }: TextInfoUnkeyed) =>
    pixelsToTwips(fontSize - text.list.fontSize);
  switch (block?.type) {
    case undefined:
    case "paragraph":
      return lineTop(text.paragraph);
    case "heading":
      return lineTop(text[`h${block.level}` as const]);
    case "code-block":
      return pixelsToTwips(code.paddingVertical) + lineTop(text.paragraph);
    case "table":
      return pixelsToTwips(table.cellPaddingVertical) + lineTop(text.paragraph);
    case "blockquote":
      return pixelsToTwips(blockquote.paddingTop) +
        getFirstLineTop(block.blocks.at(0), merged);
    case "list": {
      const first = block.items[0].blocks.at(0);
      return !canCarryMarker(first) || first?.type === "paragraph"
        ? 0
        : getFirstLineTop(first, merged);
    }
    case "horizontal-rule":
    case "image":
      return 0;
    default:
      return assertNever(block);
  }
}

function buildImage(
  block: ParsedMarkdownBlock & { type: "image" },
  { images, merged, wordConfig }: WordBuildContext,
  run: WordBlockRun,
): ImageRun | TextRun {
  const imageInfo = images?.get(block.src);
  if (imageInfo) {
    const maxWidthInches = wordConfig.image?.maxWidthInches ??
      DEFAULT_WORD_SPECIFIC_CONFIG.image!.maxWidthInches!;
    try {
      return createImageRun(
        imageInfo.dataUrl,
        block.width ?? imageInfo.width,
        block.height ?? imageInfo.height,
        {
          name: block.src,
          title: block.alt,
          description: imageInfo.altText ?? block.alt,
        },
        Math.min(maxWidthInches * 96, twipsToPixels(run.width)),
        merged.image.defaultAspectRatio,
      );
    } catch (error) {
      console.error("Failed to create image:", error);
    }
  }
  return new TextRun({ text: `[Image: ${block.alt || block.src}]` });
}

// docx 9.5.1, the floor of panther's docx range, does not export
// DocPropertiesOptions, the type of an ImageRun's altText.
type DocProperties = NonNullable<IImageOptions["altText"]>;

function createImageRun(
  imageData: string,
  width: number | undefined,
  height: number | undefined,
  docProperties: DocProperties,
  maxWidthPixels: number,
  defaultAspectRatio: number,
): ImageRun {
  const matches = imageData.match(/^data:image\/(\w+);base64,(.+)$/);
  if (!matches) {
    throw new Error("Invalid image data URL format");
  }

  const [, imageType, base64Data] = matches;

  const binaryString = atob(base64Data);
  const bytes = new Uint8Array(binaryString.length);
  for (let i = 0; i < binaryString.length; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }

  let normalizedType = imageType.toLowerCase();
  if (normalizedType === "jpeg") {
    normalizedType = "jpg";
  }

  if (!["png", "jpg", "gif", "bmp"].includes(normalizedType)) {
    throw new Error(`Unsupported image type: ${imageType}`);
  }

  let widthPixels: number;
  let heightPixels: number;

  if (width && height) {
    const scale = Math.min(1, maxWidthPixels / width);
    widthPixels = width * scale;
    heightPixels = height * scale;
  } else {
    widthPixels = maxWidthPixels;
    heightPixels = widthPixels / defaultAspectRatio;
  }

  return new ImageRun({
    type: normalizedType as "png" | "jpg" | "gif" | "bmp",
    data: bytes,
    transformation: {
      width: widthPixels,
      height: heightPixels,
    },
    altText: docProperties,
  });
}

type BaseTextStyle = {
  italics?: boolean;
};

function buildInlineContent(
  content: MarkdownInline[],
  merged: MergedMarkdownStyle,
  baseStyle?: BaseTextStyle,
): (TextRun | ExternalHyperlink)[] {
  const result: (TextRun | ExternalHyperlink)[] = [];
  const linkColor = getLinkColorFromMerged(merged);

  for (const item of content) {
    switch (item.type) {
      case "text":
        // Emails need no special handling here: markdown-it autolinks
        // `<a@b.com>` itself, so an email arrives as a `link` inline like any
        // other and never reaches this branch as text.
        result.push(
          new TextRun({
            text: item.text,
            italics: baseStyle?.italics,
          }),
        );
        break;

      case "bold":
        result.push(
          new TextRun({
            text: item.text,
            bold: true,
            italics: baseStyle?.italics,
          }),
        );
        break;

      case "italic":
        result.push(
          new TextRun({
            text: item.text,
            italics: true,
          }),
        );
        break;

      case "bold-italic":
        result.push(
          new TextRun({
            text: item.text,
            bold: true,
            italics: true,
          }),
        );
        break;

      case "link":
        result.push(
          new ExternalHyperlink({
            children: [
              new TextRun({
                text: item.text,
                color: linkColor,
                underline: {},
                ...(item.style === "bold" || item.style === "bold-italic"
                  ? { bold: true }
                  : {}),
                italics: item.style === "italic" ||
                  item.style === "bold-italic" ||
                  baseStyle?.italics,
                ...(item.code ? { font: CODE_FONT } : {}),
              }),
            ],
            link: item.url,
          }),
        );
        break;

      case "break":
        result.push(
          new TextRun({
            text: "",
            break: 1,
          }),
        );
        break;

      case "code-inline":
        result.push(
          new TextRun({
            text: item.text,
            font: CODE_FONT,
            ...(item.style === "bold" || item.style === "bold-italic"
              ? { bold: true }
              : {}),
            italics: item.style === "italic" ||
              item.style === "bold-italic" ||
              baseStyle?.italics,
          }),
        );
        break;
    }
  }

  return result;
}

const CODE_FONT = "Consolas";

function spacerParagraph(height: number): Paragraph {
  return new Paragraph({ spacing: exactHeight(height) });
}

function exactHeight(height: number): IParagraphOptions["spacing"] {
  return {
    before: 0,
    after: 0,
    line: pixelsToTwips(height),
    lineRule: LineRuleType.EXACT,
  };
}

// docx sectionPageSizeDefaults (A4, twips); landscape swaps width/height
const DEFAULT_PAGE_WIDTH_TWIPS = 11906;
const DEFAULT_PAGE_HEIGHT_TWIPS = 16838;

function getPageTextWidthTwips(wordConfig: WordSpecificConfig): number {
  const orientation = wordConfig.page?.orientation ??
    DEFAULT_WORD_SPECIFIC_CONFIG.page!.orientation!;
  const pageWidthTwips = orientation === PageOrientation.LANDSCAPE
    ? DEFAULT_PAGE_HEIGHT_TWIPS
    : DEFAULT_PAGE_WIDTH_TWIPS;
  const marginLeft = wordConfig.page?.margins?.left ??
    DEFAULT_WORD_SPECIFIC_CONFIG.page!.margins!.left!;
  const marginRight = wordConfig.page?.margins?.right ??
    DEFAULT_WORD_SPECIFIC_CONFIG.page!.margins!.right!;
  return pageWidthTwips -
    convertInchesToTwip(marginLeft) -
    convertInchesToTwip(marginRight);
}

const COLUMN_SCORE_MIN_CHARS = 4;
const COLUMN_SCORE_MAX_CHARS = 60;

function getInlineMaxLineCharCount(content: MarkdownInline[]): number {
  const lines: string[] = [""];
  for (const item of content) {
    if (item.type === "break") {
      lines.push("");
    } else {
      lines[lines.length - 1] += item.text;
    }
  }
  return Math.max(...lines.map((line) => line.length));
}

function computeColumnWidthsTwips(
  block: ParsedMarkdownBlock & { type: "table" },
  tableWidthTwips: number,
): number[] {
  const allRows = [...(block.header ?? []), ...(block.rows ?? [])];
  const nCols = Math.max(0, ...allRows.map((row) => row.length));
  if (nCols === 0) {
    return [];
  }

  const scores: number[] = [];
  for (let iCol = 0; iCol < nCols; iCol++) {
    let maxChars = 0;
    for (const row of allRows) {
      const cell = row[iCol];
      if (cell) {
        maxChars = Math.max(maxChars, getInlineMaxLineCharCount(cell));
      }
    }
    scores.push(
      Math.min(
        COLUMN_SCORE_MAX_CHARS,
        Math.max(COLUMN_SCORE_MIN_CHARS, maxChars),
      ),
    );
  }

  const totalScore = scores.reduce((a, b) => a + b, 0);
  const widths = scores.map((score) =>
    Math.floor((score / totalScore) * tableWidthTwips)
  );
  const used = widths.reduce((a, b) => a + b, 0);
  widths[widths.length - 1] += tableWidthTwips - used;
  return widths;
}

function buildWordTable(
  block: ParsedMarkdownBlock & { type: "table" },
  merged: MergedMarkdownStyle,
  wordConfig: WordSpecificConfig,
  run: WordBlockRun,
): Table {
  const rows: TableRow[] = [];

  const cellMargins = {
    top: pixelsToTwips(merged.table.cellPaddingVertical),
    bottom: pixelsToTwips(merged.table.cellPaddingVertical),
    left: pixelsToTwips(merged.table.cellPaddingHorizontal),
    right: pixelsToTwips(merged.table.cellPaddingHorizontal),
  };

  const borderSize = merged.table.borderWidth * 8;
  const borderColor = wordHex(merged.table.borderColor);
  const repeatHeaderRow = wordConfig.table?.repeatHeaderRow ??
    DEFAULT_WORD_SPECIFIC_CONFIG.table!.repeatHeaderRow!;

  if (block.header && block.header.length > 0) {
    for (const headerRow of block.header) {
      const cells = headerRow.map(
        (cellContent, i) =>
          new TableCell({
            children: [
              new Paragraph({
                children: buildInlineContent(cellContent, merged),
                alignment: block.align?.[i],
                keepNext: true,
                spacing: {
                  before: 0,
                  after: 0,
                },
              }),
            ],
            shading: {
              type: ShadingType.CLEAR,
              fill: wordHex(merged.table.headerShadingColor),
              color: "auto",
            },
            margins: cellMargins,
          }),
      );
      rows.push(
        new TableRow({
          children: cells,
          tableHeader: repeatHeaderRow,
          cantSplit: true,
        }),
      );
    }
  }

  if (block.rows && block.rows.length > 0) {
    for (const bodyRow of block.rows) {
      const cells = bodyRow.map(
        (cellContent, i) =>
          new TableCell({
            children: [
              new Paragraph({
                children: buildInlineContent(cellContent, merged),
                alignment: block.align?.[i],
                spacing: {
                  before: 0,
                  after: 0,
                },
              }),
            ],
            margins: cellMargins,
          }),
      );
      rows.push(new TableRow({ children: cells, cantSplit: true }));
    }
  }

  return new Table({
    rows,
    columnWidths: computeColumnWidthsTwips(block, run.width),
    layout: TableLayoutType.FIXED,
    indent: { size: run.indent, type: WidthType.DXA },
    width: { size: run.width, type: WidthType.DXA },
    margins: cellMargins,
    borders: {
      top: {
        style: BorderStyle.SINGLE,
        size: borderSize,
        color: borderColor,
      },
      bottom: {
        style: BorderStyle.SINGLE,
        size: borderSize,
        color: borderColor,
      },
      left: {
        style: BorderStyle.SINGLE,
        size: borderSize,
        color: borderColor,
      },
      right: {
        style: BorderStyle.SINGLE,
        size: borderSize,
        color: borderColor,
      },
      insideHorizontal: {
        style: BorderStyle.SINGLE,
        size: borderSize,
        color: borderColor,
      },
      insideVertical: {
        style: BorderStyle.SINGLE,
        size: borderSize,
        color: borderColor,
      },
    },
  });
}

// export async function saveWordDocument(
//   doc: Document,
//   outputPath: string
// ): Promise<void> {
//   const buffer = await Packer.toBuffer(doc);
//   await Deno.writeFile(outputPath, buffer);
// }
