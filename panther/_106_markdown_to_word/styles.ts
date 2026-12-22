// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type {
  ILevelsOptions,
  INumberingOptions,
  ISectionPropertiesOptions,
  IStylesOptions,
  MergedMargin,
  MergedMarkdownStyle,
  TextInfoUnkeyed,
} from "./deps.ts";
import {
  AlignmentType,
  convertInchesToTwip,
  Footer,
  getListLevelStyle,
  LevelFormat,
  PageNumber,
  Paragraph,
  TextRun,
} from "./deps.ts";
import {
  DEFAULT_WORD_SPECIFIC_CONFIG,
  type WordFont,
  type WordSpecificConfig,
} from "./word_specific_config.ts";
import {
  lineHeightToWordSpacing,
  pixelsToHalfPoints,
  pixelsToTwips,
  wordHex,
} from "./word_units.ts";

export type WordNumberedList = {
  reference: string;
  // The level of the reference its items are written at.
  level: number;
  start: number;
};

export const BULLETS_REFERENCE = "bullets";

// Word has nine list levels, counted from 0.
export const LAST_WORD_LIST_LEVEL = 8;

// Word for Mac draws a "▪" that its font lacks, as Cambria does, in Apple Color
// Emoji, whatever the text's colour. Windows and macOS both have Arial, which
// has "•", "◦" and "▪". Word finds a font for a custom marker that Arial lacks.
const BULLET_FONT = "Arial";

// The style docx gives every paragraph that carries a marker, and so the one
// that holds the text of a list.
export const LIST_PARAGRAPH_STYLE_ID = "ListParagraph";

function getFontFamily(wordFont: WordFont): string {
  switch (wordFont) {
    case "aptos":
      return "Aptos";
    case "calibri":
      return "Calibri";
    case "cambria":
      return "Cambria";
    case "arial":
      return "Arial";
    case "times-new-roman":
      return "Times New Roman";
  }
}

export function mergeWordConfig(
  custom?: WordSpecificConfig,
): WordSpecificConfig {
  const defaults = DEFAULT_WORD_SPECIFIC_CONFIG;

  return {
    font: custom?.font ?? defaults.font,
    lineHeightOverride: custom?.lineHeightOverride ??
      defaults.lineHeightOverride,
    page: {
      margins: {
        top: custom?.page?.margins?.top ?? defaults.page!.margins!.top,
        bottom: custom?.page?.margins?.bottom ?? defaults.page!.margins!.bottom,
        left: custom?.page?.margins?.left ?? defaults.page!.margins!.left,
        right: custom?.page?.margins?.right ?? defaults.page!.margins!.right,
      },
      orientation: custom?.page?.orientation ?? defaults.page!.orientation,
    },
    footer: {
      alignment: custom?.footer?.alignment ?? defaults.footer!.alignment,
      fontSize: custom?.footer?.fontSize ?? defaults.footer!.fontSize,
      showPageNumbers: custom?.footer?.showPageNumbers ??
        defaults.footer!.showPageNumbers,
      format: custom?.footer?.format ?? defaults.footer!.format,
    },
    table: {
      repeatHeaderRow: custom?.table?.repeatHeaderRow ??
        defaults.table!.repeatHeaderRow,
    },
    image: {
      maxWidthInches: custom?.image?.maxWidthInches ??
        defaults.image!.maxWidthInches,
    },
  };
}

export function createStylesFromMerged(
  merged: MergedMarkdownStyle,
  wordConfig: WordSpecificConfig = DEFAULT_WORD_SPECIFIC_CONFIG,
): IStylesOptions {
  const fontFamily = getFontFamily(wordConfig.font ?? "cambria");
  const lineHeight = wordConfig.lineHeightOverride ??
    merged.text.paragraph.lineHeight;

  const headingStyle = (text: TextInfoUnkeyed, spacing: MergedMargin) => ({
    run: {
      font: fontFamily,
      size: pixelsToHalfPoints(text.fontSize),
      bold: true,
      color: wordHex(text.color),
    },
    paragraph: {
      keepNext: true,
      keepLines: true,
      spacing: {
        before: pixelsToTwips(spacing.top),
        after: pixelsToTwips(spacing.bottom),
      },
    },
  });

  return {
    default: {
      document: {
        run: {
          font: fontFamily,
          size: pixelsToHalfPoints(merged.text.paragraph.fontSize),
          color: wordHex(merged.text.paragraph.color),
        },
        paragraph: {
          spacing: {
            line: lineHeightToWordSpacing(lineHeight),
            before: 0,
            after: 0,
          },
        },
      },
      listParagraph: {
        run: {
          size: pixelsToHalfPoints(merged.text.list.fontSize),
          color: wordHex(merged.text.list.color),
        },
        paragraph: {
          spacing: {
            line: lineHeightToWordSpacing(
              wordConfig.lineHeightOverride ?? merged.text.list.lineHeight,
            ),
          },
        },
      },
      heading1: headingStyle(merged.text.h1, { top: 0, bottom: 0 }),
      heading2: headingStyle(merged.text.h2, merged.margins.h2),
      heading3: headingStyle(merged.text.h3, merged.margins.h3),
      heading4: headingStyle(merged.text.h4, merged.margins.h4),
      heading5: headingStyle(merged.text.h5, merged.margins.h5),
      heading6: headingStyle(merged.text.h6, merged.margins.h6),
    },
  };
}

// Bullets have no count to keep apart, so every bullet list takes one reference.
// A numbered list takes one of its own, because docx gives an instance the start
// of its reference's first level only (9.5.1, the floor of panther's docx
// range) and Word counts the lists of one reference together.
export function createNumberingFromMerged(
  merged: MergedMarkdownStyle,
  numberedLists: WordNumberedList[],
): INumberingOptions {
  return {
    config: [
      {
        reference: BULLETS_REFERENCE,
        levels: createListLevels(
          merged.bulletList,
          (marker) => ({ format: LevelFormat.BULLET, text: marker }),
          BULLET_FONT,
        ),
      },
      ...numberedLists.map(({ reference, level: listLevel, start }) => ({
        reference,
        levels: createListLevels(merged.numberedList, (marker, level) => ({
          format: LevelFormat.DECIMAL,
          text: `%${level + 1}${marker}`,
          start: level === listLevel ? start : 1,
        })),
      })),
    ],
  };
}

function createListLevels(
  list: MergedMarkdownStyle["bulletList"],
  describeMarker: (
    marker: string,
    level: number,
  ) => Pick<ILevelsOptions, "format" | "text" | "start">,
  font?: string,
): ILevelsOptions[] {
  return Array.from({ length: LAST_WORD_LIST_LEVEL + 1 }, (_, level) => {
    const { marker, markerIndent, textIndent } = getListLevelStyle(list, level);
    const left = pixelsToTwips(textIndent);
    return {
      level,
      ...describeMarker(marker, level),
      alignment: AlignmentType.START,
      style: {
        run: { font },
        paragraph: {
          indent: { left, hanging: left - pixelsToTwips(markerIndent) },
        },
      },
    };
  });
}

export function getPagePropertiesFromWordConfig(
  wordConfig: WordSpecificConfig = DEFAULT_WORD_SPECIFIC_CONFIG,
): ISectionPropertiesOptions {
  const margins = {
    ...DEFAULT_WORD_SPECIFIC_CONFIG.page!.margins,
    ...wordConfig.page?.margins,
  };

  const orientation = wordConfig.page?.orientation ??
    DEFAULT_WORD_SPECIFIC_CONFIG.page!.orientation!;

  return {
    page: {
      size: {
        orientation,
      },
      margin: {
        top: convertInchesToTwip(margins.top!),
        bottom: convertInchesToTwip(margins.bottom!),
        left: convertInchesToTwip(margins.left!),
        right: convertInchesToTwip(margins.right!),
      },
    },
  };
}

export function createFooterFromWordConfig(
  wordConfig: WordSpecificConfig = DEFAULT_WORD_SPECIFIC_CONFIG,
): Footer | undefined {
  const footerConfig = {
    ...DEFAULT_WORD_SPECIFIC_CONFIG.footer,
    ...wordConfig.footer,
  };

  if (!footerConfig.showPageNumbers) {
    return undefined;
  }

  return new Footer({
    children: [
      new Paragraph({
        alignment: footerConfig.alignment!,
        spacing: {
          before: 0,
          after: 0,
        },
        children: [
          new TextRun({
            size: footerConfig.fontSize!,
            children: footerConfig.format === "current_of_total"
              ? [PageNumber.CURRENT, " of ", PageNumber.TOTAL_PAGES]
              : [PageNumber.CURRENT],
          }),
        ],
      }),
    ],
  });
}

export function getLinkColorFromMerged(merged: MergedMarkdownStyle): string {
  return wordHex(merged.link.color);
}
