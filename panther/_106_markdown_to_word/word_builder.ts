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
  MarkdownInline,
  MergedMarkdownStyle,
  ParsedMarkdown,
  ParsedMarkdownItem,
} from "./deps.ts";
import {
  BorderStyle,
  convertInchesToTwip,
  CustomMarkdownStyle,
  Document,
  ExternalHyperlink,
  getQuotedBlockMargins,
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
  WidthType,
} from "./deps.ts";
import {
  createFooterFromWordConfig,
  createNumberingFromMerged,
  createStylesFromMerged,
  getLinkColorFromMerged,
  getPagePropertiesFromWordConfig,
  mergeWordConfig,
} from "./styles.ts";
import {
  DEFAULT_WORD_SPECIFIC_CONFIG,
  type WordSpecificConfig,
} from "./word_specific_config.ts";
import { pixelsToTwips, wordHex } from "./word_units.ts";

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
    listInstances: { numbered: 0, bullet: 0 },
  };

  const children = buildBlockRun(parsedDoc.items, context, {
    margins: (element) => getElementMargins(element, merged),
    paragraphStyle: undefined,
    pageBreakRules: options?.pageBreakRules,
  });

  return new Document({
    styles: createStylesFromMerged(merged, wordConfig),
    numbering: createNumberingFromMerged(merged, wordConfig),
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
  // A list takes the next instance of its kind, so its numbering restarts.
  listInstances: Record<"numbered" | "bullet", number>;
};

// How a run of blocks is written: the whole document, or a blockquote's inside.
type WordBlockRun = {
  margins: (element: ParsedMarkdownItem) => ElementMargins;
  paragraphStyle: BaseTextStyle | undefined;
  pageBreakRules: PageBreakRules | undefined;
};

function buildBlockRun(
  items: ParsedMarkdownItem[],
  context: WordBuildContext,
  run: WordBlockRun,
): (Paragraph | Table)[] {
  let prevMarginBottom = 0;
  let prevBlock: Paragraph | Table | undefined;

  return items.flatMap((element, index) => {
    const prev = items[index - 1];
    if (
      element.type === "list-item" &&
      (prev?.type !== "list-item" || prev.listType !== element.listType)
    ) {
      context.listInstances[element.listType]++;
    }

    const margins = run.margins(element);
    const isFirst = index === 0;
    const isLast = index === items.length - 1;

    const collapsedSpacingBefore = isFirst
      ? 0
      : Math.max(prevMarginBottom, margins.top);

    const nextElement = items[index + 1];
    const spacingAfter = isLast ? 0 : nextElement?.type === "table" ||
        nextElement?.type === "code-block" ||
        nextElement?.type === "blockquote"
      ? Math.max(margins.bottom, run.margins(nextElement).top)
      : 0;

    prevMarginBottom = margins.bottom;

    const block = buildParagraph(
      element,
      context,
      run,
      collapsedSpacingBefore,
      spacingAfter,
      isFirst,
    );
    // Word joins two tables with nothing between them into one table, and a
    // table takes no spacing, so a paragraph as tall as the gap parts them.
    const parted = prevBlock instanceof Table && block instanceof Table
      ? [spacerParagraph(collapsedSpacingBefore), block]
      : [block];
    prevBlock = block;
    return parted;
  });
}

type ElementMargins = { top: number; bottom: number };

function getElementMargins(
  element: ParsedMarkdownItem,
  merged: MergedMarkdownStyle,
): ElementMargins {
  switch (element.type) {
    case "paragraph":
      return merged.margins.paragraph;
    case "heading": {
      const key = `h${element.level}` as
        | "h1"
        | "h2"
        | "h3"
        | "h4"
        | "h5"
        | "h6";
      return merged.margins[key];
    }
    case "list-item": {
      return {
        top: element.isFirstInList
          ? merged.margins.list.top
          : merged.margins.list.gap,
        bottom: element.isLastInList
          ? merged.margins.list.bottom
          : merged.margins.list.gap,
      };
    }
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
  element: ParsedMarkdownItem,
  pageBreakRules: PageBreakRules | undefined,
  isFirst: boolean,
): boolean {
  if (isFirst || !pageBreakRules) return false;
  if (element.type !== "heading") return false;
  if (element.level === 1 && pageBreakRules.h1AlwaysNewPage) return true;
  if (element.level === 2 && pageBreakRules.h2AlwaysNewPage) return true;
  if (element.level === 3 && pageBreakRules.h3AlwaysNewPage) return true;
  return false;
}

function buildParagraph(
  element: ParsedMarkdownItem,
  context: WordBuildContext,
  run: WordBlockRun,
  spacingBefore: number,
  spacingAfter: number,
  isFirst: boolean,
): Paragraph | Table {
  const { merged, wordConfig, images } = context;
  const children = "content" in element
    ? buildInlineContent(
      element.content,
      merged,
      element.type === "paragraph" ? run.paragraphStyle : undefined,
    )
    : [];
  const pageBreakBefore = shouldPageBreakBefore(
    element,
    run.pageBreakRules,
    isFirst,
  );

  switch (element.type) {
    case "heading": {
      const headingLevel = element.level === 1
        ? HeadingLevel.HEADING_1
        : element.level === 2
        ? HeadingLevel.HEADING_2
        : element.level === 3
        ? HeadingLevel.HEADING_3
        : element.level === 4
        ? HeadingLevel.HEADING_4
        : element.level === 5
        ? HeadingLevel.HEADING_5
        : HeadingLevel.HEADING_6;

      return new Paragraph({
        heading: headingLevel,
        children,
        spacing: {
          before: pixelsToTwips(spacingBefore),
          after: pixelsToTwips(spacingAfter),
        },
        pageBreakBefore,
      });
    }

    case "list-item": {
      const level = element.level;

      return new Paragraph({
        numbering: {
          reference: element.listType === "bullet" ? "bullets" : "numbering",
          level: level,
          instance: element.listType === "numbered"
            ? context.listInstances.numbered
            : context.listInstances.bullet,
        },
        spacing: {
          before: pixelsToTwips(spacingBefore),
          after: pixelsToTwips(spacingAfter),
        },
        children,
      });
    }

    case "horizontal-rule": {
      const hrColor = wordHex(merged.horizontalRule.strokeColor);
      const hrWidth = merged.horizontalRule.strokeWidth * 8;
      return new Paragraph({
        text: "",
        border: {
          bottom: {
            style: BorderStyle.SINGLE,
            size: hrWidth,
            color: hrColor,
          },
        },
        spacing: {
          before: pixelsToTwips(spacingBefore),
          after: pixelsToTwips(spacingAfter),
          line: 0,
        },
      });
    }

    case "blockquote": {
      const borderColor = wordHex(merged.blockquote.leftBorderColor);
      const borderWidth = pixelsToTwips(merged.blockquote.leftBorderWidth);
      const paddingTop = pixelsToTwips(merged.blockquote.paddingTop);
      const paddingBottom = pixelsToTwips(merged.blockquote.paddingBottom);
      const paddingLeft = pixelsToTwips(merged.blockquote.paddingLeft);
      const paddingRight = pixelsToTwips(merged.blockquote.paddingRight);

      const quoted = buildBlockRun(element.items, context, {
        margins: (item) => getQuotedBlockMargins(item, merged),
        paragraphStyle: { italics: true },
        pageBreakRules: undefined,
      });
      // A cell must end in a paragraph, which docx adds at full height after
      // a table, so a quote that ends in one ends in a paragraph 1px high.
      const content = quoted.at(-1) instanceof Table
        ? [...quoted, spacerParagraph(1)]
        : quoted;

      return new Table({
        rows: [
          new TableRow({
            children: [
              // Left border cell (narrow colored bar)
              new TableCell({
                children: [new Paragraph({ children: [] })],
                width: { size: borderWidth, type: WidthType.DXA },
                shading: {
                  type: ShadingType.CLEAR,
                  fill: borderColor,
                  color: "auto",
                },
                margins: { top: 0, bottom: 0, left: 0, right: 0 },
              }),
              // Content cell
              new TableCell({
                children: content,
                margins: {
                  top: paddingTop,
                  bottom: paddingBottom,
                  left: paddingLeft,
                  right: paddingRight,
                },
              }),
            ],
          }),
        ],
        width: { size: 100, type: WidthType.PERCENTAGE },
        borders: {
          top: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
          bottom: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
          left: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
          right: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
          insideHorizontal: {
            style: BorderStyle.NONE,
            size: 0,
            color: "FFFFFF",
          },
          insideVertical: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
        },
      });
    }

    case "table":
      return buildWordTable(
        element,
        merged,
        wordConfig,
        spacingBefore,
        spacingAfter,
      );

    case "image": {
      const imageInfo = images?.get(element.src);
      if (!imageInfo) {
        return new Paragraph({
          children: [
            new TextRun({ text: `[Image: ${element.alt || element.src}]` }),
          ],
          spacing: {
            before: pixelsToTwips(spacingBefore),
            after: pixelsToTwips(spacingAfter),
          },
        });
      }

      try {
        const imageRun = createImageRun(
          imageInfo.dataUrl,
          element.width ?? imageInfo.width,
          element.height ?? imageInfo.height,
          {
            name: element.src,
            title: element.alt,
            description: imageInfo.altText ?? element.alt,
          },
          merged,
          wordConfig,
        );
        return new Paragraph({
          children: [imageRun],
          spacing: {
            before: pixelsToTwips(spacingBefore),
            after: pixelsToTwips(spacingAfter),
          },
        });
      } catch (error) {
        console.error("Failed to create image:", error);
        return new Paragraph({
          children: [
            new TextRun({ text: `[Image: ${element.alt || element.src}]` }),
          ],
          spacing: {
            before: pixelsToTwips(spacingBefore),
            after: pixelsToTwips(spacingAfter),
          },
        });
      }
    }

    case "code-block": {
      const codeLines = element.code.split("\n");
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
      const bgColor = wordHex(merged.code.backgroundColor);
      const codePaddingH = pixelsToTwips(merged.code.paddingHorizontal);
      const codePaddingV = pixelsToTwips(merged.code.paddingVertical);

      // Use a single-cell table to get proper internal padding with shading
      return new Table({
        rows: [
          new TableRow({
            children: [
              new TableCell({
                children: [
                  new Paragraph({
                    children: codeChildren,
                    spacing: { before: 0, after: 0 },
                  }),
                ],
                shading: {
                  type: ShadingType.CLEAR,
                  fill: bgColor,
                  color: "auto",
                },
                margins: {
                  top: codePaddingV,
                  bottom: codePaddingV,
                  left: codePaddingH,
                  right: codePaddingH,
                },
              }),
            ],
          }),
        ],
        width: { size: 100, type: WidthType.PERCENTAGE },
        borders: {
          top: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
          bottom: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
          left: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
          right: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
          insideHorizontal: {
            style: BorderStyle.NONE,
            size: 0,
            color: "FFFFFF",
          },
          insideVertical: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
        },
      });
    }

    case "paragraph":
    default:
      return new Paragraph({
        children,
        spacing: {
          before: pixelsToTwips(spacingBefore),
          after: pixelsToTwips(spacingAfter),
        },
      });
  }
}

// docx 9.5.1, the floor of panther's docx range, does not export
// DocPropertiesOptions, the type of an ImageRun's altText.
type DocProperties = NonNullable<IImageOptions["altText"]>;

function createImageRun(
  imageData: string,
  width: number | undefined,
  height: number | undefined,
  docProperties: DocProperties,
  merged: MergedMarkdownStyle,
  wordConfig: WordSpecificConfig,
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
    const maxWidthInches = wordConfig.image?.maxWidthInches ??
      DEFAULT_WORD_SPECIFIC_CONFIG.image!.maxWidthInches!;
    const maxWidthPixels = maxWidthInches * 96;

    const scale = Math.min(1, maxWidthPixels / width);
    widthPixels = width * scale;
    heightPixels = height * scale;
  } else {
    const maxWidthInches = wordConfig.image?.maxWidthInches ??
      DEFAULT_WORD_SPECIFIC_CONFIG.image!.maxWidthInches!;
    widthPixels = maxWidthInches * 96;
    heightPixels = widthPixels / merged.image.defaultAspectRatio;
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
  return new Paragraph({
    spacing: {
      before: 0,
      after: 0,
      line: pixelsToTwips(height),
      lineRule: LineRuleType.EXACT,
    },
  });
}

// docx sectionPageSizeDefaults (A4, twips); landscape swaps width/height
const DEFAULT_PAGE_WIDTH_TWIPS = 11906;
const DEFAULT_PAGE_HEIGHT_TWIPS = 16838;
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
  element: ParsedMarkdownItem & { type: "table" },
  wordConfig: WordSpecificConfig,
): number[] {
  const allRows = [...(element.header ?? []), ...(element.rows ?? [])];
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

  const orientation = wordConfig.page?.orientation ??
    DEFAULT_WORD_SPECIFIC_CONFIG.page!.orientation!;
  const pageWidthTwips = orientation === PageOrientation.LANDSCAPE
    ? DEFAULT_PAGE_HEIGHT_TWIPS
    : DEFAULT_PAGE_WIDTH_TWIPS;
  const marginLeft = wordConfig.page?.margins?.left ??
    DEFAULT_WORD_SPECIFIC_CONFIG.page!.margins!.left!;
  const marginRight = wordConfig.page?.margins?.right ??
    DEFAULT_WORD_SPECIFIC_CONFIG.page!.margins!.right!;
  const contentWidthTwips = pageWidthTwips -
    convertInchesToTwip(marginLeft) -
    convertInchesToTwip(marginRight);

  const totalScore = scores.reduce((a, b) => a + b, 0);
  const widths = scores.map((score) =>
    Math.floor((score / totalScore) * contentWidthTwips)
  );
  const used = widths.reduce((a, b) => a + b, 0);
  widths[widths.length - 1] += contentWidthTwips - used;
  return widths;
}

function buildWordTable(
  element: ParsedMarkdownItem & { type: "table" },
  merged: MergedMarkdownStyle,
  wordConfig: WordSpecificConfig,
  _spacingBefore: number,
  _spacingAfter: number,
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

  if (element.header && element.header.length > 0) {
    for (const headerRow of element.header) {
      const cells = headerRow.map(
        (cellContent, i) =>
          new TableCell({
            children: [
              new Paragraph({
                children: buildInlineContent(cellContent, merged),
                alignment: element.align?.[i],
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

  if (element.rows && element.rows.length > 0) {
    for (const bodyRow of element.rows) {
      const cells = bodyRow.map(
        (cellContent, i) =>
          new TableCell({
            children: [
              new Paragraph({
                children: buildInlineContent(cellContent, merged),
                alignment: element.align?.[i],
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
    columnWidths: computeColumnWidthsTwips(element, wordConfig),
    layout: TableLayoutType.FIXED,
    width: {
      size: 100,
      type: WidthType.PERCENTAGE,
    },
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
