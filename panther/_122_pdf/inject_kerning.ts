// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { type AlignH, FONT_KERNING, getAlignedX } from "./deps.ts";
import type { jsPDF } from "jspdf";

/**
 * Injects kerning data into a jsPDF font.
 *
 * jsPDF parses TTF files and extracts widths, but doesn't read the GPOS table
 * for kerning pairs. This function injects pre-extracted kerning pairs.
 *
 * Note: jsPDF only applies kerning when using the "Unicode" code path
 * (when widthOfString is undefined). For TTF fonts, widthOfString exists,
 * so kerning pairs are injected but not automatically applied.
 *
 * To fully enable kerning for TTF fonts, we also patch jsPDF's text rendering
 * to apply kerning adjustments.
 *
 * Call this immediately after `pdf.addFont()` for each custom font.
 */
export function injectKerningIntoJsPdf(
  pdf: jsPDF,
  fontInfoId: string,
  fontFamily: string,
  fontStyle: string,
  fontWeight: string,
): void {
  const fontData = FONT_KERNING[fontInfoId];

  // If no kerning data for this font, skip injection
  if (!fontData) {
    return;
  }

  // deno-lint-ignore no-explicit-any -- jsPDF private internals (no public types)
  const pdfAny = pdf as any;
  // addFont folds the weight into the style key ("normal" + "700" is stored
  // as "bold") and getFont takes (name, style, options), so the font is looked
  // up by that same key; a weight passed to getFont is read as options.
  const style = pdfAny.__private__.combineFontStyleAndFontWeight(
    fontStyle,
    fontWeight,
  );
  const internalFont = pdfAny.internal.getFont(fontFamily, style);

  if (!internalFont?.metadata?.Unicode) {
    return;
  }

  // Inject kerning pairs
  // jsPDF format: kerning[rightCharCode][leftCharCode] = adjustment
  // fof (fraction of) is the divisor for the adjustment values
  // Using negative unitsPerEm to match the sign convention
  internalFont.metadata.Unicode.kerning = {
    ...fontData.pairs,
    fof: -fontData.unitsPerEm,
  };

  // Store kerning data for our custom text rendering
  internalFont.metadata._kerningData = fontData;
}

/**
 * Patches jsPDF to apply kerning when rendering text with TTF fonts.
 * Uses the PDF TJ operator for efficient kerning (single operator per string).
 *
 * Call this once before using the pdf instance for text rendering.
 */
export function patchJsPdfForKerning(pdf: jsPDF): void {
  // deno-lint-ignore no-explicit-any -- jsPDF private internals (no public types)
  const pdfAny = pdf as any;

  if (pdfAny.__kerningPatched) {
    return;
  }
  pdfAny.__kerningPatched = true;

  const originalText = pdfAny.text.bind(pdf);

  pdfAny.text = function (
    text: string | string[],
    x: number,
    y: number,
    // deno-lint-ignore no-explicit-any -- jsPDF text() options passthrough
    options?: any,
  ) {
    if (
      typeof text !== "string" || getLineKerningPt(pdf, text) === undefined
    ) {
      return originalText(text, x, y, options);
    }

    const font = pdfAny.internal.getFont();
    const kerningData = font.metadata._kerningData;
    const fontSize = pdfAny.getFontSize();
    const scaleFactor = pdfAny.internal.scaleFactor;

    // Letter-spacing: per-call option first (that's how PdfRenderContext
    // passes it), else jsPDF's tracked state. In document units (px here).
    const charSpace: number = options?.charSpace ??
      pdfAny.getCharSpace?.() ?? 0;

    const startX = getDrawnLineSpan(
      pdf,
      text,
      x,
      options?.align ?? "left",
      charSpace,
    ).x;

    // Check if this is a TTF font with Identity-H encoding (needs hex glyph IDs)
    const isIdentityH = font.encoding === "Identity-H";
    const characterToGlyph = font.metadata?.characterToGlyph;
    const useHex = isIdentityH && typeof characterToGlyph === "function";

    // Build TJ array with kerning adjustments
    // Kern values are in thousandths of text space unit
    // Positive moves left, negative moves right
    let tjArray = "[";
    for (let i = 0; i < text.length; i++) {
      const char = text[i];

      if (useHex) {
        // TTF font: convert to hex-encoded glyph ID
        const glyphId = characterToGlyph.call(
          font.metadata,
          char.charCodeAt(0),
        );
        // Track glyph for font subsetting
        if (font.metadata.glyIdsUsed) {
          font.metadata.glyIdsUsed.push(glyphId);
        }
        if (font.metadata.toUnicode) {
          font.metadata.toUnicode[glyphId] = char.charCodeAt(0);
        }
        // Track width for font descriptor
        const widths = font.metadata.Unicode?.widths;
        if (widths && widths.indexOf(glyphId) === -1) {
          widths.push(glyphId);
          widths.push([parseInt(font.metadata.widthOfGlyph(glyphId), 10)]);
        }
        const hex = glyphId.toString(16).padStart(4, "0");
        tjArray += `<${hex}>`;
      } else {
        // Standard font: use escaped character
        const escaped = pdfEscapeChar(char);
        tjArray += `(${escaped})`;
      }

      if (i < text.length - 1) {
        const leftCode = char.charCodeAt(0);
        const rightCode = text[i + 1].charCodeAt(0);
        const kernValue = kerningData.pairs[rightCode]?.[leftCode] ?? 0;
        if (kernValue !== 0) {
          // Convert font units to thousandths of text space
          // Kerning data: negative = tighter, TJ: positive = move left
          const tjKern = Math.round(-kernValue * 1000 / kerningData.unitsPerEm);
          tjArray += ` ${tjKern}`;
        }
      }
    }
    tjArray += "] TJ";

    // Get PDF coordinates
    const pdfX = startX * scaleFactor;
    const pageHeight = pdfAny.internal.pageSize.getHeight();
    const pdfY = (pageHeight - y) * scaleFactor;

    // Handle rotation if specified
    let transformMatrix = "";
    if (options?.angle) {
      const angle = options.angle * Math.PI / 180;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      transformMatrix = `${hpf(cos)} ${hpf(sin)} ${hpf(-sin)} ${hpf(cos)} ${
        hpf(pdfX)
      } ${hpf(pdfY)} Tm`;
    } else {
      transformMatrix = `${hpf(pdfX)} ${hpf(pdfY)} Td`;
    }

    // Build and output the text block
    const fontKey = font.id;
    // getFontSize() returns activeFontSize which jsPDF outputs directly to Tf
    const fontSizeTf = fontSize;

    // Get current text color in PDF format
    // getTextColor() returns hex (#rrggbb), need to convert to PDF format
    const hexColor = pdfAny.getTextColor?.() ?? "#000000";
    const textColor = hexToPdfColor(hexColor);

    // Tc operand is in text-space units (document units x scaleFactor) —
    // matches what jsPDF's own text() emits for the same charSpace. Emitted
    // unconditionally (0 included) so this block never inherits a stale Tc
    // left in the stream by earlier ops.
    const charSpaceOp = `${hpf(charSpace * scaleFactor)} Tc`;

    // q/Q so the raw ops (Tc, color) can't leak into subsequent output —
    // jsPDF tracks its own graphics state and would not know to reset them.
    const content = [
      "q",
      "BT",
      `/${fontKey} ${hpf(fontSizeTf)} Tf`,
      textColor,
      charSpaceOp,
      transformMatrix,
      tjArray,
      "ET",
      "Q",
    ].join("\n");

    pdfAny.internal.write(content);

    return pdf;
  };
}

// Where text() starts a line given at x and how wide it draws it, in document
// units. The two are apart because neither writer aligns a line by the width it
// draws: jsPDF counts charSpace, and the patch the kerning, in points.
export function getDrawnLineSpan(
  pdf: jsPDF,
  text: string,
  x: number,
  alignH: AlignH,
  charSpace: number,
): { x: number; w: number } {
  const scaleFactor = pdf.internal.scaleFactor;
  const kerningPt = getLineKerningPt(pdf, text);
  const unspacedW = pdf.getTextWidth(text);
  const spacingW = charSpace * Math.max(text.length - 1, 0);
  const alignedW = kerningPt === undefined
    ? pdf.getStringUnitWidth(text, { charSpace, doKerning: false }) *
      pdf.getFontSize() / scaleFactor
    : unspacedW + kerningPt + spacingW;
  return {
    x: getAlignedX(x, -alignedW, alignH),
    w: unspacedW + (kerningPt ?? 0) / scaleFactor + spacingW,
  };
}

// The sum of a line's kerning, or nothing where the patch leaves the line to
// jsPDF, which draws it unkerned.
function getLineKerningPt(pdf: jsPDF, text: string): number | undefined {
  // deno-lint-ignore no-explicit-any -- jsPDF private internals (no public types)
  const pdfAny = pdf as any;
  const kerningData = pdfAny.internal.getFont()?.metadata?._kerningData;
  if (!pdfAny.__kerningPatched || !kerningData) {
    return undefined;
  }
  const values = Array.from(
    { length: Math.max(text.length - 1, 0) },
    (_, i): number =>
      kerningData.pairs[text.charCodeAt(i + 1)]?.[text.charCodeAt(i)] ?? 0,
  );
  return values.some((value) => value !== 0)
    ? values.reduce((sum, value) => sum + value, 0) * pdf.getFontSize() /
      kerningData.unitsPerEm
    : undefined;
}

function hexToPdfColor(hex: string): string {
  // Convert hex color (#rrggbb) to PDF color format (r g b rg)
  if (!hex || hex === "#000000") return "0 g";
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  // If grayscale, use simpler format
  if (r === g && g === b) {
    return `${hpf(r)} g`;
  }
  return `${hpf(r)} ${hpf(g)} ${hpf(b)} rg`;
}

function pdfEscapeChar(char: string): string {
  if (char === "\\") return "\\\\";
  if (char === "(") return "\\(";
  if (char === ")") return "\\)";
  return char;
}

function hpf(n: number): string {
  // jsPDF's own hpf: a coarser number would put this block's text off the
  // place jsPDF gives the rest of the page.
  return n.toFixed(16).replace(/0+$/, "");
}

/**
 * Legacy: Patches jsPDF using character-by-character rendering.
 * Less efficient (creates many Tj operators) but simpler fallback.
 *
 * @deprecated Use patchJsPdfForKerning instead
 */
export function patchJsPdfForKerningCharByChar(pdf: jsPDF): void {
  // deno-lint-ignore no-explicit-any -- jsPDF private internals (no public types)
  const pdfAny = pdf as any;

  if (pdfAny.__kerningPatched) {
    return;
  }
  pdfAny.__kerningPatched = true;

  const originalText = pdfAny.text.bind(pdf);

  pdfAny.text = function (
    text: string | string[],
    x: number,
    y: number,
    // deno-lint-ignore no-explicit-any -- jsPDF text() options passthrough
    options?: any,
  ) {
    const font = pdfAny.internal.getFont();
    const kerningData = font?.metadata?._kerningData;

    if (!kerningData || typeof text !== "string" || text.length < 2) {
      return originalText(text, x, y, options);
    }

    const fontSize = pdfAny.getFontSize();
    const scale = fontSize / kerningData.unitsPerEm;

    // First pass: calculate total width with kerning
    let totalWidth = 0;
    for (let i = 0; i < text.length; i++) {
      const charWidth = pdfAny.getTextWidth(text[i]);
      totalWidth += charWidth;
      if (i < text.length - 1) {
        const leftCode = text[i].charCodeAt(0);
        const rightCode = text[i + 1].charCodeAt(0);
        const kernValue = kerningData.pairs[rightCode]?.[leftCode] ?? 0;
        totalWidth += kernValue * scale;
      }
    }

    // Adjust starting x based on alignment
    const align = options?.align ?? "left";
    let currentX = x;
    if (align === "center") {
      currentX = x - totalWidth / 2;
    } else if (align === "right") {
      currentX = x - totalWidth;
    }

    // Second pass: render each character with left alignment
    const charOptions = options ? { ...options, align: "left" } : undefined;

    for (let i = 0; i < text.length; i++) {
      const char = text[i];
      originalText(char, currentX, y, charOptions);

      const charWidth = pdfAny.getTextWidth(char);
      if (i < text.length - 1) {
        const leftCode = char.charCodeAt(0);
        const rightCode = text[i + 1].charCodeAt(0);
        const kernValue = kerningData.pairs[rightCode]?.[leftCode] ?? 0;
        currentX += charWidth + kernValue * scale;
      }
    }

    return pdf;
  };
}
