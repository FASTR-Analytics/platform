// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import "./coverage.ts";
import {
  describeFigure,
  type FigureInputs,
  FigureRenderer,
  ImageRenderer,
  isSpacerItem,
  type LayoutNode,
  type LayoutNodeId,
  MarkdownRenderer,
  type MarkdownRendererInput,
  type PageContentItem,
  type PageContentItemType,
  type PageImageInputs,
  type PageInputs,
  type PageInputsBase,
  type PageSpacerInputs,
  say,
  type TranslatableString,
} from "../deps.ts";
import type { PageDescriptionOptions } from "../describe_page.ts";
import { type PageNames, type PartId, partName } from "./page_names.ts";
import {
  BOXES,
  CONTENT,
  FIGURE_ITEM,
  HOLDS,
  IMAGE_ITEM,
  type LogoRow,
  LOGOS,
  PAGE_KIND,
  PAGE_NUMBER,
  PART_TEXT,
  TEXT_ITEM,
  WATERMARK,
} from "./page_words.ts";

type Sentences = TranslatableString[];

type PageDescriber<P extends PageInputs> = (
  page: P,
  names: PageNames,
  options: PageDescriptionOptions,
) => Sentences;

// A content item has no tag, so its kinds are named by PageContentItemType,
// each given its type here.
export type ContentItemOfKind = {
  markdown: MarkdownRendererInput;
  figure: FigureInputs;
  image: PageImageInputs;
  spacer: PageSpacerInputs;
};

type IsExactly<A, B> = [A] extends [B] ? [B] extends [A] ? true : false
  : false;

// A kind of content item added to PageContentItem, and given no kind here,
// fails the typecheck.
const _kindsMakeUpPageContentItem: IsExactly<
  ContentItemOfKind[PageContentItemType],
  PageContentItem
> = true;

type ContentItemDescriber<I> = (
  item: I,
  id: LayoutNodeId,
  names: PageNames,
  options: PageDescriptionOptions,
) => Sentences;

// A text the page does not have, or a blank one, which draws nothing, is not
// stated.
function given(text: string | undefined): text is string {
  return text !== undefined && text.trim() !== "";
}

function texts(
  names: PageNames,
  parts: readonly (readonly [PartId, string | undefined])[],
): Sentences {
  return parts.flatMap(([id, text]) =>
    given(text)
      ? [say(PART_TEXT, { part: partName(names, id), text: text.trim() })]
      : []
  );
}

// A logo row is counted, and never read: each logo is an image element.
function logos(
  row: LogoRow,
  images: readonly unknown[] | undefined,
): Sentences {
  return images === undefined || images.length === 0
    ? []
    : [say(LOGOS, { row, count: images.length })];
}

// A spacer draws nothing, so it is not stated, and neither is a node that
// holds nothing but spacers.
function isStated(node: LayoutNode<PageContentItem>): boolean {
  return node.type === "item"
    ? kindOf(node.data) !== "spacer"
    : node.children.some(isStated);
}

// A rows or cols node that holds one stated node arranges nothing, so it is
// stated as that node, never as a node that holds it.
function statedNode(
  node: LayoutNode<PageContentItem>,
): LayoutNode<PageContentItem> {
  if (node.type === "item") {
    return node;
  }
  const held = node.children.filter(isStated);
  return held.length === 1 ? statedNode(held[0]) : node;
}

// Each node in layout order: a rows or cols node, then the nodes it holds,
// each of them whole before the next.
function nodeSentences(
  node: LayoutNode<PageContentItem>,
  names: PageNames,
  options: PageDescriptionOptions,
): Sentences {
  const stated = statedNode(node);
  if (stated.type === "item") {
    return contentItemDescriberOf(stated.data)(
      stated.data,
      stated.id,
      names,
      options,
    );
  }
  const held = stated.children.filter(isStated);
  return [
    say(HOLDS, {
      name: names.node(stated.id),
      nodes: held.map((child) => names.node(statedNode(child).id)),
      arrangement: stated.type === "rows" ? "stacked" : "side by side",
    }),
    ...held.flatMap((child) => nodeSentences(child, names, options)),
  ];
}

function contentSentences(
  content: LayoutNode<PageContentItem>,
  names: PageNames,
  options: PageDescriptionOptions,
): Sentences {
  return isStated(content)
    ? [
      say(CONTENT, { name: names.node(statedNode(content).id) }),
      ...nodeSentences(content, names, options),
    ]
    : [];
}

// A page type added to PageInputs has no key here, so the typecheck fails
// until it is described.
export const PAGE_DESCRIBERS: {
  [K in PageInputs["type"]]: PageDescriber<Extract<PageInputs, { type: K }>>;
} = {
  cover: (page, names) => [
    say(PAGE_KIND, "cover"),
    ...texts(names, [
      ["coverTitle", page.title],
      ["coverSubtitle", page.subtitle],
      ["coverAuthor", page.author],
      ["coverDate", page.date],
    ]),
    ...logos("cover", page.titleLogos),
  ],
  section: (page, names) => [
    say(PAGE_KIND, "section"),
    ...texts(names, [
      ["sectionTitle", page.sectionTitle],
      ["sectionSubtitle", page.sectionSubtitle],
    ]),
  ],
  freeform: (page, names, options) => [
    say(PAGE_KIND, "freeform"),
    ...texts(names, [
      ["headerText", page.header],
      ["subHeaderText", page.subHeader],
      ["dateText", page.date],
    ]),
    ...logos("header", page.headerLogos),
    ...contentSentences(page.content, names, options),
    ...texts(names, [["footerText", page.footer]]),
    ...logos("footer", page.footerLogos),
  ],
};

export const CONTENT_ITEM_DESCRIBERS: {
  [K in PageContentItemType]: ContentItemDescriber<ContentItemOfKind[K]>;
} = {
  markdown: (item, id, names) => [
    say(TEXT_ITEM, { name: names.node(id), markdown: item.markdown.trim() }),
  ],
  figure: (item, id, names, options) => [
    say(FIGURE_ITEM, { name: names.node(id) }),
    describeFigure(item, options.figure?.(id)),
  ],
  image: (_item, id, names) => [say(IMAGE_ITEM, { name: names.node(id) })],
  spacer: () => [],
};

// What every page states after what its type states.
export function everyPageSentences(page: PageInputsBase): Sentences {
  return [
    ...(given(page.watermark)
      ? [say(WATERMARK, { text: page.watermark.trim() })]
      : []),
    ...(given(page.pageNumber)
      ? [say(PAGE_NUMBER, { text: page.pageNumber.trim() })]
      : []),
    ...(page.annotations === undefined || page.annotations.length === 0
      ? []
      : [say(BOXES, { count: page.annotations.length })]),
  ];
}

// A content item's kind, read as the page measures it.
export function kindOf(item: PageContentItem): PageContentItemType {
  if (MarkdownRenderer.isType(item)) {
    return "markdown";
  }
  if (FigureRenderer.isType(item)) {
    return "figure";
  }
  if (ImageRenderer.isType(item)) {
    return "image";
  }
  if (isSpacerItem(item)) {
    return "spacer";
  }
  throw new Error("No describer for content item type");
}

// The one place the type pairs a page with its describer, and a content item
// with its kind's, which TypeScript cannot carry through an indexed access
// on a union.
export function pageDescriberOf(page: PageInputs): PageDescriber<PageInputs> {
  return PAGE_DESCRIBERS[page.type] as PageDescriber<PageInputs>;
}

function contentItemDescriberOf(
  item: PageContentItem,
): ContentItemDescriber<PageContentItem> {
  return CONTENT_ITEM_DESCRIBERS[kindOf(item)] as ContentItemDescriber<
    PageContentItem
  >;
}
