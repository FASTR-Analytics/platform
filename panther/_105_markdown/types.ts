// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type {
  AlignH,
  Coordinates,
  CustomMarkdownStyleOptions,
  Dimensions,
  FigureInputs,
  LineStyle,
  Measured,
  MeasuredText,
  RectCoordsDims,
  TextInfoUnkeyed,
} from "./deps.ts";

// =============================================================================
// Markdown-it Token Type
// =============================================================================

export type MarkdownItToken = {
  type: string;
  nesting: 1 | 0 | -1;
  content: string;
  markup: string;
  info: string;
  children: MarkdownItToken[] | null;
  attrs: [string, string][] | null;
  // markdown-it source-line range [startLine, endLine), 0-based. Present on
  // block tokens; used to map rendered blocks back to source lines.
  map: [number, number] | null;
};

// =============================================================================
// Image Map
// =============================================================================

export type ImageMap = Map<string, {
  dataUrl: string;
  width: number;
  height: number;
  altText?: string;
}>;

// =============================================================================
// Figure Map (for dynamic rendering)
// =============================================================================

export type FigureMap = Map<string, FigureInputs>;

// =============================================================================
// Renderer Input
// =============================================================================

export type MarkdownAutofitOptions = {
  minScale?: number;
  maxScale?: number;
  minFontSize?: number;
};

export type MarkdownRendererInput = {
  markdown: string;
  style?: CustomMarkdownStyleOptions;
  autofit?: boolean | MarkdownAutofitOptions;
};

// =============================================================================
// Parser Intermediate Representation
// =============================================================================

type InlineEmphasis = "bold" | "italic" | "bold-italic";

export type MarkdownInline =
  | { type: "text"; text: string }
  | { type: "bold"; text: string }
  | { type: "italic"; text: string }
  | { type: "bold-italic"; text: string }
  // A link's own emphasis, from formatting INSIDE the link text
  // (`[**bold**](url)`), and `code` for a code span as its text
  // (`[`x`](url)`). Absent when the segment carries neither.
  | {
    type: "link";
    text: string;
    url: string;
    style?: InlineEmphasis;
    code?: boolean;
  }
  | { type: "break" }
  // A code span's emphasis, from emphasis around it (`**`x`**`).
  | { type: "code-inline"; text: string; style?: InlineEmphasis };

type MarkdownTextBlock =
  | { type: "paragraph"; content: MarkdownInline[] }
  | {
    type: "heading";
    level: 1 | 2 | 3 | 4 | 5 | 6;
    content: MarkdownInline[];
  }
  | { type: "horizontal-rule" }
  | { type: "code-block"; code: string };

type MarkdownListKind =
  | { listType: "bullet" }
  | { listType: "numbered"; start: number };

type MarkdownSourceLine = {
  // 0-based source line where this block starts (from markdown-it token.map).
  // Enables editor↔preview scroll sync and source mapping. Optional so callers
  // that don't need it are unaffected.
  line?: number;
};

export type ParsedMarkdownBlock =
  & (
    | MarkdownTextBlock
    | ({ type: "list"; items: ParsedMarkdownListItem[] } & MarkdownListKind)
    | { type: "blockquote"; blocks: ParsedMarkdownBlock[] }
    | {
      type: "image";
      src: string;
      alt: string;
      width?: number;
      height?: number;
    }
    | {
      type: "table";
      header?: MarkdownInline[][][];
      rows?: MarkdownInline[][][];
      // GFM column alignment (`:---`, `:---:`, `---:`), one entry per column;
      // undefined where the source gave none.
      align?: (AlignH | undefined)[];
    }
  )
  & MarkdownSourceLine;

export type ParsedMarkdownListItem = {
  // Empty for an empty item.
  blocks: ParsedMarkdownBlock[];
} & MarkdownSourceLine;

export type ParsedMarkdown = {
  blocks: ParsedMarkdownBlock[];
};

// =============================================================================
// Edits of markdown source
// =============================================================================

// Offsets in the source, the same two at a caret.
export type MarkdownSelection = { anchor: number; head: number };

export type MarkdownEdit = {
  // Against the source as it was, in source order.
  changes: { from: number; to: number; insert: string }[];
  // In the source as it becomes.
  selection: MarkdownSelection;
};

// What the next typed text takes in place of the style of the text it joins.
export type MarkdownTypingStyle = { bold?: boolean; italic?: boolean };

// The list, heading and quote that a line is in.
export type MarkdownLineMarks = {
  list?: "bullet" | "numbered";
  // 0 where it is no heading's.
  headingLevel: 0 | 1 | 2 | 3 | 4 | 5 | 6;
  quote: boolean;
};

export type DrawableMarkdownBlock =
  & (
    | MarkdownTextBlock
    | ({ type: "list"; items: DrawableMarkdownListItem[] } & MarkdownListKind)
    | { type: "blockquote"; blocks: DrawableMarkdownBlock[] }
  )
  & MarkdownSourceLine;

export type DrawableMarkdownListItem = {
  blocks: DrawableMarkdownBlock[];
} & MarkdownSourceLine;

// =============================================================================
// FormattedText System
// =============================================================================

export type FormattedRunStyle = "normal" | "bold" | "italic" | "bold-italic";

export type FormattedRun = {
  text: string;
  style: FormattedRunStyle;
  link?: { url: string };
  isCode?: boolean;
};

// Inline `code` runs: their own text style (monospace by default) on a
// padded, rounded background — the same look as the HTML renderer.
export type InlineCodeStyle = {
  textInfo: TextInfoUnkeyed;
  backgroundColor: string;
};

export type FormattedText = {
  runs: FormattedRun[];
  baseStyle: TextInfoUnkeyed;
  codeStyle?: InlineCodeStyle;
};

export type MeasuredFormattedRun = {
  mText: MeasuredText;
  x: number;
  underline?: {
    yOffset: number;
    color: string;
  };
  link?: {
    url: string;
  };
  // Padded background behind the run (inline code); the run's `x` is the
  // background's left edge, text starts `paddingLeft` inside it. Adjacent
  // runs of one span share a box, so only its outer edges carry padding.
  background?: {
    color: string;
    paddingLeft: number;
    paddingRight: number;
    paddingV: number;
    radius: number;
  };
};

export type MeasuredFormattedLine = {
  runs: MeasuredFormattedRun[];
  y: number;
  totalWidth: number;
  maxBaseline: number;
};

export type MeasuredFormattedText = {
  lines: MeasuredFormattedLine[];
  dims: Dimensions;
  baseStyle: TextInfoUnkeyed;
  linkUnderline: boolean;
  maxWidth: number;
  alignH: "left" | "center" | "right";
};

// =============================================================================
// Measured Markdown Blocks
// =============================================================================

export type MeasuredMarkdownBlock =
  | MeasuredMarkdownParagraph
  | MeasuredMarkdownHeading
  | MeasuredMarkdownList
  | MeasuredMarkdownBlockquote
  | MeasuredMarkdownHorizontalRule
  | MeasuredMarkdownCodeBlock;

export type MeasuredMarkdownParagraph = {
  type: "paragraph";
  bounds: RectCoordsDims;
  mFormattedText: MeasuredFormattedText;
  position: Coordinates;
};

export type MeasuredMarkdownHeading = {
  type: "heading";
  level: 1 | 2 | 3 | 4 | 5 | 6;
  bounds: RectCoordsDims;
  mFormattedText: MeasuredFormattedText;
  position: Coordinates;
};

export type MeasuredMarkdownList = {
  type: "list";
  listType: "bullet" | "numbered";
  // How many lists hold it within its quote.
  level: number;
  bounds: RectCoordsDims;
  items: MeasuredMarkdownListItem[];
};

export type MeasuredMarkdownListItem = {
  bounds: RectCoordsDims;
  marker: {
    mText: MeasuredText;
    position: Coordinates;
  };
  blocks: MeasuredMarkdownBlock[];
  // An empty item's line, whose text would start at its position. A quote has
  // one too.
  emptyLine?: MeasuredMarkdownEmptyLine;
};

// What a blockquote or an item holds: its blocks or, where it is empty, a line.
export type HeldMarkdownBlocks = Pick<
  MeasuredMarkdownListItem,
  "blocks" | "emptyLine"
>;

export type MeasuredMarkdownEmptyLine = {
  mFormattedText: MeasuredFormattedText;
  position: Coordinates;
};

export type MeasuredMarkdownBlockquote = {
  type: "blockquote";
  bounds: RectCoordsDims;
  border: {
    line: { start: Coordinates; end: Coordinates };
    style: { strokeColor: string; strokeWidth: number };
  };
  background?: {
    rcd: RectCoordsDims;
    color: string;
  };
  blocks: MeasuredMarkdownBlock[];
  emptyLine?: MeasuredMarkdownEmptyLine;
};

export type MeasuredMarkdownHorizontalRule = {
  type: "horizontal-rule";
  bounds: RectCoordsDims;
  line: { start: Coordinates; end: Coordinates };
  style: LineStyle;
};

export type MeasuredMarkdownCodeBlock = {
  type: "code-block";
  bounds: RectCoordsDims;
  background: {
    rcd: RectCoordsDims;
    color: string;
  };
  lines: {
    mText: MeasuredText;
    y: number;
  }[];
  contentPosition: Coordinates;
};

// =============================================================================
// Measured Markdown (Renderer output)
// =============================================================================

// What does not fit a measured markdown's rect at the scale it is drawn at:
// its height, or its widest unbreakable run, which no line break narrows.
export type MarkdownOverflowCause = {
  axis: "height" | "width";
  need: number;
  available: number;
};

export type MeasuredMarkdown = Measured<MarkdownRendererInput> & {
  blocks: MeasuredMarkdownBlock[];
  autofitScale?: number;
  overflow: boolean;
  overflowCauses: MarkdownOverflowCause[];
};
