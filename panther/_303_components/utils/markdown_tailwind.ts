// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { CustomMarkdownStyle } from "../../_004_markdown_style/mod.ts";
import type { CustomMarkdownStyleOptions } from "../../_004_markdown_style/mod.ts";
import { getColor } from "../../_001_color/mod.ts";
import type { JSX } from "solid-js";

// Static class strings - always included in Tailwind build
// Uses CSS custom properties for dynamic values. Not exported: markdownClasses
// below is the single entry point, so the app/document fragment can never be
// forgotten or mismatched.
//
// The root is block flow, as only block flow collapses margins. Its --md-base
// is its own font size as a length (registered in _fixed.css), and every
// block's size is taken against it rather than its parent's, so sizes do not
// compound in a quote or a nested list. A quote is a flex column spacing its
// blocks by its own gap, since a gap set as a child's margin would be read in
// the child's font size; :nth-child(n) outranks the element rules that would
// give a child a margin. A list is padded by its level's text indent less its
// parent list's (--md-list-x, handed down as --md-parent-x), as the model
// measures every level's indent from the outermost list's edge; each level below
// the third (--md-deeper of them) steps in as the third does from the
// second. An item's blocks stand its list's gap apart by their top margins,
// where --md-item-gap, registered in _fixed.css, is a length, so no block reads
// it in its own font size; :first-child and :nth-child(n+2) outrank the element
// rules as :nth-child(n) does in a quote. An item's text is in a <p>, so li>p,
// which outranks the p rules, takes the list's text style. An empty block is
// given a line by a zero-width space, and so is a rule that starts an item,
// for the marker to stand beside. String.raw keeps that space's escape as
// Tailwind reads it in this source.
const MARKDOWN_BASE_STYLES = String.raw`
  [--md-base:1em]
  px-[var(--md-pad-x,1rem)]
  [&>*]:max-w-[var(--md-content-width,100%)]
  [&>*]:ml-[max(0px,calc((100%-var(--md-content-width,100%))/2))]
  [&>img]:block [&>table]:w-full
  [&>breakout]:block [&>breakout]:-mx-[var(--md-pad-x,1rem)] [&>breakout]:max-w-none [&>breakout]:px-4
  [&>*:first-child]:mt-0 [&>*:last-child]:mb-0

  [&_h1]:[font-family:var(--md-h1-family)] [&_h1]:[font-weight:var(--md-h1-weight)]
  [&_h1]:[font-style:var(--md-h1-style)]
  [&_h1]:text-[length:var(--md-h1-size)] [&_h1]:text-[color:var(--md-h1-color)]
  [&_h1]:mt-[var(--md-h1-mt)] [&_h1]:mb-[var(--md-h1-mb)] [&_h1]:leading-[var(--md-h1-lh)]

  [&_h2]:[font-family:var(--md-h2-family)] [&_h2]:[font-weight:var(--md-h2-weight)]
  [&_h2]:[font-style:var(--md-h2-style)]
  [&_h2]:text-[length:var(--md-h2-size)] [&_h2]:text-[color:var(--md-h2-color)]
  [&_h2]:mt-[var(--md-h2-mt)] [&_h2]:mb-[var(--md-h2-mb)] [&_h2]:leading-[var(--md-h2-lh)]

  [&_h3]:[font-family:var(--md-h3-family)] [&_h3]:[font-weight:var(--md-h3-weight)]
  [&_h3]:[font-style:var(--md-h3-style)]
  [&_h3]:text-[length:var(--md-h3-size)] [&_h3]:text-[color:var(--md-h3-color)]
  [&_h3]:mt-[var(--md-h3-mt)] [&_h3]:mb-[var(--md-h3-mb)] [&_h3]:leading-[var(--md-h3-lh)]

  [&_h4]:[font-family:var(--md-h4-family)] [&_h4]:[font-weight:var(--md-h4-weight)]
  [&_h4]:[font-style:var(--md-h4-style)]
  [&_h4]:text-[length:var(--md-h4-size)] [&_h4]:text-[color:var(--md-h4-color)]
  [&_h4]:mt-[var(--md-h4-mt)] [&_h4]:mb-[var(--md-h4-mb)] [&_h4]:leading-[var(--md-h4-lh)]

  [&_h5]:[font-family:var(--md-h5-family)] [&_h5]:[font-weight:var(--md-h5-weight)]
  [&_h5]:[font-style:var(--md-h5-style)]
  [&_h5]:text-[length:var(--md-h5-size)] [&_h5]:text-[color:var(--md-h5-color)]
  [&_h5]:mt-[var(--md-h5-mt)] [&_h5]:mb-[var(--md-h5-mb)] [&_h5]:leading-[var(--md-h5-lh)]

  [&_h6]:[font-family:var(--md-h6-family)] [&_h6]:[font-weight:var(--md-h6-weight)]
  [&_h6]:[font-style:var(--md-h6-style)]
  [&_h6]:text-[length:var(--md-h6-size)] [&_h6]:text-[color:var(--md-h6-color)]
  [&_h6]:mt-[var(--md-h6-mt)] [&_h6]:mb-[var(--md-h6-mb)] [&_h6]:leading-[var(--md-h6-lh)]

  [&_p]:[font-family:var(--md-p-family)] [&_p]:[font-weight:var(--md-p-weight)]
  [&_p]:[font-style:var(--md-p-style)]
  [&_p]:text-[color:var(--md-p-color)] [&_p]:leading-[var(--md-p-lh)]
  [&_p]:mt-[var(--md-p-mt)] [&_p]:mb-[var(--md-p-mb)]

  [&_ul]:[font-family:var(--md-list-family)] [&_ul]:[font-weight:var(--md-list-weight)]
  [&_ul]:[font-style:var(--md-list-style)]
  [&_ul]:list-disc [&_ul]:text-[length:var(--md-list-size)] [&_ul]:text-[color:var(--md-list-color)]
  [&_ul]:leading-[var(--md-list-lh)]
  [&_ul]:mt-[var(--md-list-mt)] [&_ul]:mb-[var(--md-list-mb)]
  [&_ul>li]:[--md-item-gap:var(--md-bullet-gap)]

  [&_ol]:[font-family:var(--md-list-family)] [&_ol]:[font-weight:var(--md-list-weight)]
  [&_ol]:[font-style:var(--md-list-style)]
  [&_ol]:list-decimal [&_ol]:text-[length:var(--md-list-size)] [&_ol]:text-[color:var(--md-list-color)]
  [&_ol]:leading-[var(--md-list-lh)]
  [&_ol]:mt-[var(--md-list-mt)] [&_ol]:mb-[var(--md-list-mb)]
  [&_ol>li]:[--md-item-gap:var(--md-numbered-gap)]

  [&_li:nth-child(n+2)]:mt-[var(--md-item-gap)]
  [&_li>:first-child]:my-0
  [&_li>:nth-child(n+2)]:mt-[var(--md-item-gap)] [&_li>:nth-child(n+2)]:mb-0

  [&_li>p]:[font-family:var(--md-list-family)] [&_li>p]:[font-weight:var(--md-list-weight)]
  [&_li>p]:[font-style:var(--md-list-style)]
  [&_li>p]:text-[color:var(--md-list-color)] [&_li>p]:leading-[var(--md-list-lh)]

  [&_:is(ul,ol)]:[--md-deeper:0]
  [&_li>*>li>*>li>:is(ul,ol)]:[--md-deeper:calc(var(--md-parent-deeper)+1)]
  [&_ul]:[--md-list-x:var(--md-bullet-indent)]
  [&_li>ul]:[--md-list-x:var(--md-bullet-indent-1)]
  [&_li>*>li>ul]:[--md-list-x:calc(var(--md-bullet-indent-2)+var(--md-deeper)*(var(--md-bullet-indent-2)-var(--md-bullet-indent-1)))]
  [&_ol]:[--md-list-x:var(--md-numbered-indent)]
  [&_li>ol]:[--md-list-x:var(--md-numbered-indent-1)]
  [&_li>*>li>ol]:[--md-list-x:calc(var(--md-numbered-indent-2)+var(--md-deeper)*(var(--md-numbered-indent-2)-var(--md-numbered-indent-1)))]
  [&_li]:[--md-parent-x:var(--md-list-x)] [&_li]:[--md-parent-deeper:var(--md-deeper)]
  [&_ul]:pl-[var(--md-list-x)] [&_ol]:pl-[var(--md-list-x)]
  [&_li>ul]:pl-[calc(var(--md-list-x)-var(--md-parent-x))]
  [&_li>ol]:pl-[calc(var(--md-list-x)-var(--md-parent-x))]

  [&_a]:text-[color:var(--md-link-color)] [&_a]:underline [&_a]:hover:opacity-80

  [&_code]:[font-family:var(--md-code-family)] [&_code]:[font-weight:var(--md-code-weight)]
  [&_code]:[font-style:var(--md-code-style)]
  [&_code]:leading-[var(--md-code-lh)]
  [&_code]:text-[length:var(--md-code-size)] [&_code]:text-[color:var(--md-code-color)]

  [&_pre]:[font-family:var(--md-code-family)] [&_pre]:[font-weight:var(--md-code-weight)]
  [&_pre]:[font-style:var(--md-code-style)]
  [&_pre]:text-[length:var(--md-code-block-size)] [&_pre]:leading-[var(--md-code-lh)]
  [&_pre]:px-[var(--md-code-px)] [&_pre]:py-[var(--md-code-py)]
  [&_pre]:mt-[var(--md-code-mt)] [&_pre]:mb-[var(--md-code-mb)]
  [&_pre]:overflow-x-auto
  [&_pre_code]:text-[length:1em] [&_pre_code]:text-[color:var(--md-code-color)]

  [&_blockquote]:[font-family:var(--md-bq-family)] [&_blockquote]:[font-weight:var(--md-bq-weight)]
  [&_blockquote]:[font-style:var(--md-bq-style)]
  [&_blockquote]:leading-[var(--md-bq-lh)]
  [&_blockquote]:text-[length:var(--md-bq-size)] [&_blockquote]:text-[color:var(--md-bq-color)]
  [&_blockquote]:border-l-[length:var(--md-bq-border-width)]
  [&_blockquote]:border-[color:var(--md-bq-border-color)]
  [&_blockquote]:pt-[var(--md-bq-pt)] [&_blockquote]:pb-[var(--md-bq-pb)]
  [&_blockquote]:pl-[var(--md-bq-pl)] [&_blockquote]:pr-[var(--md-bq-pr)]
  [&_blockquote]:mt-[var(--md-bq-mt)] [&_blockquote]:mb-[var(--md-bq-mb)]
  [&_blockquote]:flex [&_blockquote]:flex-col [&_blockquote]:gap-[var(--md-bq-gap)]
  [&_blockquote>p]:[font-family:var(--md-bq-family)] [&_blockquote>p]:[font-weight:var(--md-bq-weight)]
  [&_blockquote>p]:[font-style:var(--md-bq-style)]
  [&_blockquote>p]:text-[color:var(--md-bq-color)] [&_blockquote>p]:leading-[var(--md-bq-lh)]
  [&_blockquote>:nth-child(n)]:my-0

  [&_img]:mt-[var(--md-img-mt)] [&_img]:mb-[var(--md-img-mb)]

  [&_table]:border-collapse
  [&_table]:mt-[var(--md-table-mt)] [&_table]:mb-[var(--md-table-mb)]
  [&_th]:border-[length:var(--md-table-border-width)]
  [&_th]:border-[color:var(--md-table-border-color)]
  [&_th]:px-[var(--md-table-cell-px)] [&_th]:py-[var(--md-table-cell-py)]
  [&_th]:bg-[color:var(--md-table-header-bg)]
  [&_th]:font-700 [&_th]:text-left
  [&_th]:[font-family:var(--md-table-family)]
  [&_th]:text-[length:var(--md-table-size)] [&_th]:text-[color:var(--md-table-color)]
  [&_th]:leading-[var(--md-table-lh)]
  [&_td]:border-[length:var(--md-table-border-width)]
  [&_td]:border-[color:var(--md-table-border-color)]
  [&_td]:px-[var(--md-table-cell-px)] [&_td]:py-[var(--md-table-cell-py)]
  [&_td]:bg-base-100
  [&_td]:[font-family:var(--md-table-family)]
  [&_td]:text-[length:var(--md-table-size)] [&_td]:text-[color:var(--md-table-color)]
  [&_td]:leading-[var(--md-table-lh)]

  [&_hr]:mt-[var(--md-hr-mt)] [&_hr]:mb-[var(--md-hr-mb)]
  [&_hr]:border-t [&_hr]:border-[color:var(--md-hr-color)]
  [&_li>hr:first-child]:h-auto [&_li>hr:first-child]:border-0
  [&_li>hr:first-child]:bg-[linear-gradient(var(--md-hr-color),var(--md-hr-color))]
  [&_li>hr:first-child]:bg-[length:100%_1px]
  [&_li>hr:first-child]:bg-center [&_li>hr:first-child]:bg-no-repeat

  [&_:is(h1,h2,h3,h4,h5,h6,p,li,blockquote,li>hr:first-child):empty]:before:block
  [&_:is(h1,h2,h3,h4,h5,h6,p,li,blockquote,li>hr:first-child):empty]:before:content-['\200b']

  [&_strong]:font-700 [&_em]:italic

`
  .replace(/\s+/g, " ")
  .trim();

// The two looks differ structurally on code, not just by value, so the
// difference lives in the class layer — never as zeroed-out vars. App look:
// inline code is a word, not a container — face alone. A multi-line block is
// an in-flow container: base-100 fill + bare border + rounded, the same
// treatment as markdown table cells, so the border always sits on the edge
// of a base-100 surface rather than naked on a wash (a lone border color
// does not read inside -subtle grounds). Document look: the chip mirrors the
// document model's code background, and pre_code resets the inline chip
// inside blocks.
const MARKDOWN_APP_CODE_STYLES = `
  [&_pre]:bg-base-100 [&_pre]:border [&_pre]:rounded
`
  .replace(/\s+/g, " ")
  .trim();

const MARKDOWN_DOCUMENT_CODE_STYLES = `
  [&_code]:bg-[color:var(--md-code-bg)] [&_code]:rounded
  [&_code]:px-[0.4em] [&_code]:py-[0.2em]
  [&_pre]:bg-[color:var(--md-code-bg)] [&_pre]:rounded
  [&_pre_code]:bg-transparent [&_pre_code]:p-0 [&_pre_code]:rounded-none
`
  .replace(/\s+/g, " ")
  .trim();

// Only the document look aligns: the app look takes its alignment from the
// text around it, as it takes its colour. The document look aligns the text
// by the model's alignH and a quote by its blockquote alignH, and keeps code
// blocks and tables at the start edge, which canvas and PDF never align by
// alignH.
const MARKDOWN_DOCUMENT_ALIGN_STYLES = `
  [text-align:var(--md-align)]
  [&_blockquote]:[text-align:var(--md-bq-align)]
  [&_pre]:text-start [&_table]:text-start
`
  .replace(/\s+/g, " ")
  .trim();

// The one entry point: pairs the shared base with the fragments for the look
// the caller chose, on the same undefined-vs-object seam deriveMarkdownCssVars
// keys on. Callers pass the same style value to both.
export function markdownClasses(
  style?: CustomMarkdownStyleOptions | null,
): string {
  return `${MARKDOWN_BASE_STYLES} ${
    style == null
      ? MARKDOWN_APP_CODE_STYLES
      : `${MARKDOWN_DOCUMENT_CODE_STYLES} ${MARKDOWN_DOCUMENT_ALIGN_STYLES}`
  }`;
}

// The blessed spelling of "document look with model defaults". Passing any
// style object (this constant included) projects the document style model as
// inline vars; passing nothing/null yields the app look via the _fixed.css
// --md-* defaults. This is the one place in panther where undefined and {}
// mean different things.
export const DOCUMENT_MARKDOWN_DEFAULTS: CustomMarkdownStyleOptions = {};

// Generate CSS variable values from style config
// Uses CustomMarkdownStyle to handle all merging logic
export function deriveMarkdownCssVars(
  style?: CustomMarkdownStyleOptions,
): JSX.CSSProperties {
  if (style == null) {
    return {};
  }
  const styleInstance = new CustomMarkdownStyle(style);
  const merged = styleInstance.getMergedMarkdownStyle();
  const em = styleInstance.getEmValues();
  // A block's size is taken against the markdown's base, never its parent's,
  // so a list in a quote or a nested list does not compound the two sizes.
  const blockSize = (fontSize: number) =>
    `calc(var(--md-base) * ${fontSize / merged.text.paragraph.fontSize})`;

  const vars: Record<string, string> = {
    "--md-align": merged.alignH,
    "--md-bq-align": merged.blockquote.alignH,

    "--md-p-family": merged.text.paragraph.font.fontFamily,
    "--md-p-weight": `${merged.text.paragraph.font.weight}`,
    "--md-p-style": merged.text.paragraph.font.italic ? "italic" : "normal",
    "--md-p-lh": `${merged.text.paragraph.lineHeight}`,
    "--md-p-color": merged.text.paragraph.color,
    "--md-p-mt": `${em.margins.paragraph.top}em`,
    "--md-p-mb": `${em.margins.paragraph.bottom}em`,

    "--md-h1-family": merged.text.h1.font.fontFamily,
    "--md-h1-weight": `${merged.text.h1.font.weight}`,
    "--md-h1-style": merged.text.h1.font.italic ? "italic" : "normal",
    "--md-h1-size": blockSize(merged.text.h1.fontSize),
    "--md-h1-lh": `${merged.text.h1.lineHeight}`,
    "--md-h1-color": merged.text.h1.color,
    "--md-h1-mt": `${em.margins.h1.top}em`,
    "--md-h1-mb": `${em.margins.h1.bottom}em`,

    "--md-h2-family": merged.text.h2.font.fontFamily,
    "--md-h2-weight": `${merged.text.h2.font.weight}`,
    "--md-h2-style": merged.text.h2.font.italic ? "italic" : "normal",
    "--md-h2-size": blockSize(merged.text.h2.fontSize),
    "--md-h2-lh": `${merged.text.h2.lineHeight}`,
    "--md-h2-color": merged.text.h2.color,
    "--md-h2-mt": `${em.margins.h2.top}em`,
    "--md-h2-mb": `${em.margins.h2.bottom}em`,

    "--md-h3-family": merged.text.h3.font.fontFamily,
    "--md-h3-weight": `${merged.text.h3.font.weight}`,
    "--md-h3-style": merged.text.h3.font.italic ? "italic" : "normal",
    "--md-h3-size": blockSize(merged.text.h3.fontSize),
    "--md-h3-lh": `${merged.text.h3.lineHeight}`,
    "--md-h3-color": merged.text.h3.color,
    "--md-h3-mt": `${em.margins.h3.top}em`,
    "--md-h3-mb": `${em.margins.h3.bottom}em`,

    "--md-h4-family": merged.text.h4.font.fontFamily,
    "--md-h4-weight": `${merged.text.h4.font.weight}`,
    "--md-h4-style": merged.text.h4.font.italic ? "italic" : "normal",
    "--md-h4-size": blockSize(merged.text.h4.fontSize),
    "--md-h4-lh": `${merged.text.h4.lineHeight}`,
    "--md-h4-color": merged.text.h4.color,
    "--md-h4-mt": `${em.margins.h4.top}em`,
    "--md-h4-mb": `${em.margins.h4.bottom}em`,

    "--md-h5-family": merged.text.h5.font.fontFamily,
    "--md-h5-weight": `${merged.text.h5.font.weight}`,
    "--md-h5-style": merged.text.h5.font.italic ? "italic" : "normal",
    "--md-h5-size": blockSize(merged.text.h5.fontSize),
    "--md-h5-lh": `${merged.text.h5.lineHeight}`,
    "--md-h5-color": merged.text.h5.color,
    "--md-h5-mt": `${em.margins.h5.top}em`,
    "--md-h5-mb": `${em.margins.h5.bottom}em`,

    "--md-h6-family": merged.text.h6.font.fontFamily,
    "--md-h6-weight": `${merged.text.h6.font.weight}`,
    "--md-h6-style": merged.text.h6.font.italic ? "italic" : "normal",
    "--md-h6-size": blockSize(merged.text.h6.fontSize),
    "--md-h6-lh": `${merged.text.h6.lineHeight}`,
    "--md-h6-color": merged.text.h6.color,
    "--md-h6-mt": `${em.margins.h6.top}em`,
    "--md-h6-mb": `${em.margins.h6.bottom}em`,
    "--md-list-family": merged.text.list.font.fontFamily,
    "--md-list-weight": `${merged.text.list.font.weight}`,
    "--md-list-style": merged.text.list.font.italic ? "italic" : "normal",
    "--md-list-lh": `${merged.text.list.lineHeight}`,
    "--md-list-color": merged.text.list.color,
    "--md-list-size": blockSize(merged.text.list.fontSize),
    "--md-list-mt": `${em.margins.list.top}em`,
    "--md-list-mb": `${em.margins.list.bottom}em`,
    "--md-bullet-indent": `${em.list.bullet.textIndents[0]}em`,
    "--md-bullet-indent-1": `${em.list.bullet.textIndents[1]}em`,
    "--md-bullet-indent-2": `${em.list.bullet.textIndents[2]}em`,
    "--md-bullet-gap": `${em.margins.list.gap}em`,
    "--md-numbered-indent": `${em.list.numbered.textIndents[0]}em`,
    "--md-numbered-indent-1": `${em.list.numbered.textIndents[1]}em`,
    "--md-numbered-indent-2": `${em.list.numbered.textIndents[2]}em`,
    "--md-numbered-gap": `${em.margins.list.gap}em`,

    "--md-bq-family": merged.text.blockquote.font.fontFamily,
    "--md-bq-weight": `${merged.text.blockquote.font.weight}`,
    "--md-bq-style": merged.text.blockquote.font.italic ? "italic" : "normal",
    "--md-bq-lh": `${merged.text.blockquote.lineHeight}`,
    "--md-bq-color": merged.text.blockquote.color,
    "--md-bq-size": blockSize(merged.text.blockquote.fontSize),
    "--md-bq-border-width": `${merged.blockquote.leftBorderWidth}px`,
    "--md-bq-border-color": getColor(merged.blockquote.leftBorderColor),
    "--md-bq-pt": `${em.blockquote.paddingTop}em`,
    "--md-bq-pb": `${em.blockquote.paddingBottom}em`,
    "--md-bq-pl": `${em.blockquote.paddingLeft}em`,
    "--md-bq-pr": `${em.blockquote.paddingRight}em`,
    "--md-bq-gap": `${em.blockquote.paragraphGap}em`,
    "--md-bq-mt": `${em.margins.blockquote.top}em`,
    "--md-bq-mb": `${em.margins.blockquote.bottom}em`,

    // The model's code font may not be @font-face'd by the app; fall back to
    // the app mono stack rather than the browser default face.
    "--md-code-family":
      `"${merged.text.code.font.fontFamily}", var(--font-mono)`,
    "--md-code-weight": `${merged.text.code.font.weight}`,
    "--md-code-style": merged.text.code.font.italic ? "italic" : "normal",
    "--md-code-lh": `${merged.text.code.lineHeight}`,
    "--md-code-color": merged.text.code.color,
    "--md-code-size": `${
      merged.text.code.fontSize / merged.text.paragraph.fontSize
    }em`,
    "--md-code-block-size": blockSize(merged.text.code.fontSize),
    "--md-code-mt": `${em.margins.code.top}em`,
    "--md-code-mb": `${em.margins.code.bottom}em`,
    "--md-code-px": `${em.code.paddingH}em`,
    "--md-code-py": `${em.code.paddingV}em`,
    "--md-code-bg": merged.code.backgroundColor,

    "--md-hr-mt": `${em.margins.horizontalRule.top}em`,
    "--md-hr-mb": `${em.margins.horizontalRule.bottom}em`,
    "--md-hr-color": getColor(merged.horizontalRule.strokeColor),

    "--md-link-color": getColor(merged.link.color),

    "--md-img-mt": `${em.margins.image.top}em`,
    "--md-img-mb": `${em.margins.image.bottom}em`,

    "--md-table-mt": `${em.margins.table.top}em`,
    "--md-table-mb": `${em.margins.table.bottom}em`,
    "--md-table-border-width": `${merged.table.borderWidth}px`,
    "--md-table-border-color": merged.table.borderColor,
    "--md-table-cell-px": `${em.table.cellPaddingH}em`,
    "--md-table-cell-py": `${em.table.cellPaddingV}em`,
    "--md-table-header-bg": merged.table.headerShadingColor,
    "--md-table-family": merged.text.paragraph.font.fontFamily,
    "--md-table-size": "var(--md-base)",
    "--md-table-lh": `${merged.text.paragraph.lineHeight}`,
    "--md-table-color": merged.text.paragraph.color,
  };

  return vars as JSX.CSSProperties;
}
