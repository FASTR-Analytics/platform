// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  createSourcePositions,
  isLineBreak,
  recordSourcePositions,
  type SourcePositions,
} from "./_internal/source_positions.ts";
import { type AlignH, MarkdownIt } from "./deps.ts";
import type {
  MarkdownInline,
  MarkdownItToken,
  ParsedMarkdown,
  ParsedMarkdownBlock,
  ParsedMarkdownListItem,
} from "./types.ts";

export function createMarkdownIt(
  options?: { html?: boolean; images?: boolean },
): MarkdownIt {
  const md = new MarkdownIt({
    breaks: true,
    // html:false by default so raw HTML is escaped, not injected — callers
    // rendering to innerHTML must opt in explicitly for trusted content only.
    html: options?.html ?? false,
    linkify: false,
    // Curly (typographic) quotes and apostrophes. We keep ONLY the smart-quote
    // substitutions; the line below disables markdown-it's other typographer
    // replacements (en/em dashes, ellipsis, (c)/(tm), and so on), so prose is
    // untouched apart from straight quotes becoming curly.
    typographer: true,
  });
  md.disable("replacements", true);
  // images:false leaves the link rule on, so `![alt](url)` renders as a link
  // to the url instead of an element the browser would fetch.
  if (options?.images === false) md.disable("image");
  // Every paragraph renders in a <p>, a tight list item's too, so that a style
  // rule can tell the item's blocks apart, but for an image block, whose image
  // takes its own margins rather than a paragraph's.
  md.core.ruler.push("paragraph_tags", (state: { tokens: BlockToken[] }) => {
    state.tokens.forEach((token, i) => {
      if (token.type !== "paragraph_open") return;
      const hidden = imageBlockToken(state.tokens[i + 1]) !== undefined;
      token.hidden = hidden;
      state.tokens[i + 2].hidden = hidden;
    });
  });
  return md;
}

// html:true is safe here: this token stream feeds the IR (canvas/PDF/Word),
// which only consumes the explicitly handled tokens (e.g. <br>) and drops
// the rest — nothing is ever passed through to an HTML sink. One instance
// serves every parse, because making one takes longer than parsing a line,
// and the page splitter parses each text it measures.
const BLOCK_PARSER = createMarkdownIt({ html: true });
recordSourcePositions(BLOCK_PARSER);

export function parseMarkdown(markdownContent: string): ParsedMarkdown {
  const tokens = BLOCK_PARSER.parse(markdownContent, {});
  return { blocks: parseBlocks(tokens, 0).blocks };
}

type BlockToken = ReturnType<MarkdownIt["parse"]>[number];

export type MarkdownWithSource = ParsedMarkdown & {
  tokens: MarkdownItToken[];
  // The index in `tokens` of the first token of each block and each item.
  tokenIndices: TokenIndices;
  positions: SourcePositions;
};

type TokenIndices = Map<ParsedMarkdownBlock | ParsedMarkdownListItem, number>;

// What `parseMarkdown` gives, from the same parse, with the source of each text
// and marker.
export function parseMarkdownWithSource(
  markdownContent: string,
): MarkdownWithSource {
  const positions = createSourcePositions();
  const tokens = BLOCK_PARSER.parse(markdownContent, { positions });
  const tokenIndices: TokenIndices = new Map();
  const { blocks } = parseBlocks(tokens, 0, tokenIndices);
  return { blocks, tokens, tokenIndices, positions };
}

// The blocks from tokens[start] to the close of what holds them: the whole
// text, a list item or a blockquote. `end` is the close's index.
function parseBlocks(
  tokens: BlockToken[],
  start: number,
  tokenIndices?: TokenIndices,
): { blocks: ParsedMarkdownBlock[]; end: number } {
  const blocks: ParsedMarkdownBlock[] = [];
  let i = start;
  const addBlock = (block: ParsedMarkdownBlock) => {
    blocks.push(block);
    tokenIndices?.set(block, i);
  };

  while (i < tokens.length && tokens[i].nesting !== -1) {
    const token = tokens[i];
    // 0-based start line of this block (markdown-it provides it on block tokens).
    const line = token.map?.[0];

    switch (token.type) {
      case "hr":
        addBlock({ type: "horizontal-rule", line });
        i++;
        break;
      case "fence":
      case "code_block":
        addBlock({ type: "code-block", code: token.content, line });
        i++;
        break;
      case "heading_open":
        addBlock({
          type: "heading",
          level: parseInt(token.tag.substring(1)) as 1 | 2 | 3 | 4 | 5 | 6,
          content: parseInlineTokens(tokens[i + 1].children ?? []),
          line,
        });
        i += 3;
        break;
      case "paragraph_open": {
        const inline = tokens[i + 1];
        const image = imageBlockToken(inline);
        addBlock(
          image
            ? {
              type: "image",
              src: image.attrGet("src") ?? "",
              alt: image.content,
              line,
            }
            : {
              type: "paragraph",
              content: parseInlineTokens(inline.children ?? []),
              line,
            },
        );
        i += 3;
        break;
      }
      case "table_open": {
        const table = parseTable(tokens, i);
        addBlock({ ...table.block, line });
        i = table.endIndex + 1;
        break;
      }
      case "blockquote_open": {
        const quoted = parseBlocks(tokens, i + 1, tokenIndices);
        addBlock({ type: "blockquote", blocks: quoted.blocks, line });
        i = quoted.end + 1;
        break;
      }
      case "bullet_list_open": {
        const { items, end } = parseListItems(tokens, i + 1, tokenIndices);
        addBlock({ type: "list", listType: "bullet", items, line });
        i = end + 1;
        break;
      }
      case "ordered_list_open": {
        const { items, end } = parseListItems(tokens, i + 1, tokenIndices);
        addBlock({
          type: "list",
          listType: "numbered",
          start: Number(token.attrGet("start") ?? 1),
          items,
          line,
        });
        i = end + 1;
        break;
      }
      default:
        i++;
    }
  }

  return { blocks, end: i };
}

function parseListItems(
  tokens: BlockToken[],
  start: number,
  tokenIndices?: TokenIndices,
): { items: ParsedMarkdownListItem[]; end: number } {
  const items: ParsedMarkdownListItem[] = [];
  let i = start;
  while (tokens[i].type === "list_item_open") {
    const { blocks, end } = parseBlocks(tokens, i + 1, tokenIndices);
    const item = { blocks, line: tokens[i].map?.[0] };
    items.push(item);
    tokenIndices?.set(item, i);
    i = end + 1;
  }
  return { items, end: i };
}

// The image of a paragraph that holds it and nothing else.
function imageBlockToken(inline: BlockToken): BlockToken | undefined {
  const children = inline.children ?? [];
  return children.length === 1 && children[0].type === "image"
    ? children[0]
    : undefined;
}

function parseInlineTokens(tokens: MarkdownItToken[]): MarkdownInline[] {
  const content: MarkdownInline[] = [];
  let i = 0;

  while (i < tokens.length) {
    const token = tokens[i];

    if (token.type === "text" && token.content) {
      content.push({ type: "text", text: token.content });
      i++;
    } else if (isLineBreak(token)) {
      content.push({ type: "break" });
      i++;
    } else if (token.type === "strong_open") {
      const result = parseNestedInline(tokens, i + 1, "strong_close");
      for (const seg of result.segments) {
        content.push(
          emphasizedInline(seg, seg.italic ? "bold-italic" : "bold"),
        );
      }
      i = result.endIndex + 1;
    } else if (token.type === "em_open") {
      const result = parseNestedInline(tokens, i + 1, "em_close");
      for (const seg of result.segments) {
        content.push(
          emphasizedInline(seg, seg.bold ? "bold-italic" : "italic"),
        );
      }
      i = result.endIndex + 1;
    } else if (token.type === "link_open") {
      const href = token.attrs?.find(
        (attr: [string, string]) => attr[0] === "href",
      )?.[1];
      const result = parseNestedInline(tokens, i + 1, "link_close");
      for (const seg of result.segments) {
        content.push({
          type: "link",
          text: seg.text,
          url: href || "",
          style: segmentStyle(seg),
          ...(seg.code ? { code: true } : {}),
        });
      }
      i = result.endIndex + 1;
    } else if (token.type === "code_inline" && token.content) {
      content.push({ type: "code-inline", text: token.content });
      i++;
    } else {
      i++;
    }
  }

  return content;
}

// Emphasis is tracked PER SEGMENT, not per run: in `**bold with *em* more**`
// only the middle segment is bold-italic, and the two around it are plain bold.
// (Run-level flags used to promote the whole run to the strongest emphasis any
// part of it carried.) The same segments give a link its inner formatting.
type NestedInlineSegment = {
  text: string;
  bold: boolean;
  italic: boolean;
  // Set when the segment came from a link nested inside the emphasis
  // (`**see [here](url) now**`). Emphasis wins the inline's shape only when the
  // segment carries no URL — a link must stay a link, or its href is lost.
  url?: string;
  // Set when the segment is a code span.
  code?: boolean;
};

type NestedInlineResult = {
  segments: NestedInlineSegment[];
  endIndex: number;
};

function segmentStyle(
  seg: NestedInlineSegment,
): "bold" | "italic" | "bold-italic" | undefined {
  if (seg.bold && seg.italic) {
    return "bold-italic";
  }
  if (seg.bold) {
    return "bold";
  }
  if (seg.italic) {
    return "italic";
  }
  return undefined;
}

function emphasizedInline(
  seg: NestedInlineSegment,
  style: "bold" | "italic" | "bold-italic",
): MarkdownInline {
  if (seg.url !== undefined) {
    return {
      type: "link",
      text: seg.text,
      url: seg.url,
      style,
      ...(seg.code ? { code: true } : {}),
    };
  }
  if (seg.code) {
    return { type: "code-inline", text: seg.text, style };
  }
  return { type: style, text: seg.text };
}

function parseNestedInline(
  tokens: MarkdownItToken[],
  startIndex: number,
  closeType: string,
): NestedInlineResult {
  const segments: NestedInlineSegment[] = [];
  let i = startIndex;

  while (i < tokens.length && tokens[i].type !== closeType) {
    const token = tokens[i];

    if (token.type === "text" && token.content) {
      segments.push({ text: token.content, bold: false, italic: false });
      i++;
    } else if (token.type === "strong_open") {
      const result = parseNestedInline(tokens, i + 1, "strong_close");
      for (const seg of result.segments) {
        segments.push({ ...seg, bold: true });
      }
      i = result.endIndex + 1;
    } else if (token.type === "em_open") {
      const result = parseNestedInline(tokens, i + 1, "em_close");
      for (const seg of result.segments) {
        segments.push({ ...seg, italic: true });
      }
      i = result.endIndex + 1;
    } else if (token.type === "link_open") {
      // A link nested inside emphasis. Without this branch the link_open token
      // fell through to the skip below and only its inner text survived, so
      // `**see [here](url) now**` silently lost its href.
      const href = token.attrs?.find(
        (attr: [string, string]) => attr[0] === "href",
      )?.[1];
      const result = parseNestedInline(tokens, i + 1, "link_close");
      for (const seg of result.segments) {
        segments.push({ ...seg, url: href || "" });
      }
      i = result.endIndex + 1;
    } else if (isLineBreak(token)) {
      segments.push({ text: "\n", bold: false, italic: false });
      i++;
    } else if (token.type === "code_inline" && token.content) {
      segments.push({
        text: token.content,
        bold: false,
        italic: false,
        code: true,
      });
      i++;
    } else {
      i++;
    }
  }

  return { segments, endIndex: i };
}

function parseTable(
  tokens: MarkdownItToken[],
  startIndex: number,
): { block: ParsedMarkdownBlock; endIndex: number } {
  const header: MarkdownInline[][][] = [];
  const rows: MarkdownInline[][][] = [];
  const align: (AlignH | undefined)[] = [];
  let currentTarget: MarkdownInline[][][] | undefined;
  let i = startIndex + 1; // Skip table_open

  while (i < tokens.length && tokens[i].type !== "table_close") {
    const token = tokens[i];

    if (token.type === "thead_open") {
      currentTarget = header;
    } else if (token.type === "tbody_open") {
      currentTarget = rows;
    } else if (token.type === "tr_open" && currentTarget !== undefined) {
      const rowCells: MarkdownInline[][] = [];

      i++;
      while (i < tokens.length && tokens[i].type !== "tr_close") {
        if (tokens[i].type === "th_open" || tokens[i].type === "td_open") {
          if (tokens[i].type === "th_open") {
            align.push(getCellAlign(tokens[i]));
          }
          i++;
          if (i < tokens.length && tokens[i].type === "inline") {
            const cellContent = parseInlineTokens(tokens[i].children || []);
            rowCells.push(cellContent);
          }
          i++; // Skip th_close or td_close
        } else {
          i++;
        }
      }

      currentTarget.push(rowCells);
    }

    i++;
  }

  return {
    block: {
      type: "table",
      header: header.length > 0 ? header : undefined,
      rows: rows.length > 0 ? rows : undefined,
      align: align.some((a) => a !== undefined) ? align : undefined,
    },
    endIndex: i,
  };
}

// markdown-it carries GFM column alignment as `style="text-align:center"` on
// every th/td of the column.
function getCellAlign(token: MarkdownItToken): AlignH | undefined {
  const style = token.attrs?.find(([name]) => name === "style")?.[1];
  const value = style?.match(/text-align:\s*(left|center|right)/)?.[1];
  return value as AlignH | undefined;
}
