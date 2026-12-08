// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type {
  ContainerStyleOptions,
  CustomMarkdownStyleOptions,
  CustomPageStyleOptions,
  FieldCoverage,
  KeyPaths,
  LayoutNode,
  PageContentItem,
  PageContentItemType,
  PageInputs,
} from "../deps.ts";
import type { ContentItemOfKind } from "./describers.ts";

type Coverage<Path extends string> = Readonly<Record<Path, FieldCoverage>>;

// An image element is a leaf, since the walk does not end in one, and so is
// a page's style, since a page description states no style.
type PageLeaf = HTMLImageElement | CustomPageStyleOptions;

type PageCoverage<K extends PageInputs["type"]> = Coverage<
  KeyPaths<Extract<PageInputs, { type: K }>, PageLeaf>
>;

// The layout tree a node at a time: a node's children and an item's content
// are unions, so leaves, each covered by a table of its own, and an item's
// container style is one.
type NodeCoverage<K extends LayoutNode<PageContentItem>["type"]> = Coverage<
  KeyPaths<
    Extract<LayoutNode<PageContentItem>, { type: K }>,
    ContainerStyleOptions
  >
>;

const COVER_IN_FULL =
  "a cover with every text, its logos, a watermark and a page number";
const SECTION_IN_FULL =
  "a section page with every text, a watermark and a page number";
const CONTENT_PAGE_IN_FULL =
  "a content page with every text, its logos, a watermark and a page number";
const ARRANGED =
  "a content page with nodes side by side within stacked ones and stacked within side by side ones";
const EVERY_KIND = "a content page holding each kind of content";

const LOOK: FieldCoverage = {
  notStated: "how the page looks, which a page description never states",
};
const PLACED_BY_STYLE: FieldCoverage = {
  notStated:
    "an image the page's style places, which a page description never states",
};
const SIZING: FieldCoverage = {
  notStated:
    "how the layout sizes a node, which holds at no one size; how it fits is the fit description's",
};
const ANNOTATION_GEOMETRY: FieldCoverage = {
  notStated:
    "where a box lies or how it is drawn; the description states only that a box highlights part of the page, counted",
};

// The fields every page type shares.
const EVERY_PAGE = (inFull: string) => ({
  overlay: PLACED_BY_STYLE,
  watermark: { stated: inFull },
  style: LOOK,
  "annotations.rect": ANNOTATION_GEOMETRY,
  "annotations.borderWidth": ANNOTATION_GEOMETRY,
  "annotations.borderColor": ANNOTATION_GEOMETRY,
  "annotations.rectRadius": ANNOTATION_GEOMETRY,
  pageNumber: { stated: inFull },
  splitImage: PLACED_BY_STYLE,
});

const COVER_PAGE_COVERAGE: PageCoverage<"cover"> = {
  ...EVERY_PAGE(COVER_IN_FULL),
  type: { stated: COVER_IN_FULL },
  title: { stated: COVER_IN_FULL },
  subtitle: { stated: COVER_IN_FULL },
  author: { stated: COVER_IN_FULL },
  date: { stated: COVER_IN_FULL },
  titleLogos: { stated: COVER_IN_FULL },
};

const SECTION_PAGE_COVERAGE: PageCoverage<"section"> = {
  ...EVERY_PAGE(SECTION_IN_FULL),
  type: { stated: SECTION_IN_FULL },
  sectionTitle: { stated: SECTION_IN_FULL },
  sectionSubtitle: { stated: SECTION_IN_FULL },
};

const FREEFORM_PAGE_COVERAGE: PageCoverage<"freeform"> = {
  ...EVERY_PAGE(CONTENT_PAGE_IN_FULL),
  type: { stated: CONTENT_PAGE_IN_FULL },
  header: { stated: CONTENT_PAGE_IN_FULL },
  subHeader: { stated: CONTENT_PAGE_IN_FULL },
  date: { stated: CONTENT_PAGE_IN_FULL },
  footer: { stated: CONTENT_PAGE_IN_FULL },
  headerLogos: { stated: CONTENT_PAGE_IN_FULL },
  footerLogos: { stated: CONTENT_PAGE_IN_FULL },
  content: { stated: ARRANGED },
};

export const PAGE_COVERAGE: {
  [K in PageInputs["type"]]: PageCoverage<K>;
} = {
  cover: COVER_PAGE_COVERAGE,
  section: SECTION_PAGE_COVERAGE,
  freeform: FREEFORM_PAGE_COVERAGE,
};

const NODE_SIZING = { minH: SIZING, maxH: SIZING, span: SIZING };

const ROWS_NODE_COVERAGE: NodeCoverage<"rows"> = {
  ...NODE_SIZING,
  id: { stated: ARRANGED },
  type: { stated: ARRANGED },
  children: { stated: ARRANGED },
};

const COLS_NODE_COVERAGE: NodeCoverage<"cols"> = {
  ...NODE_SIZING,
  id: { stated: ARRANGED },
  type: { stated: ARRANGED },
  children: { stated: ARRANGED },
};

const ITEM_NODE_COVERAGE: NodeCoverage<"item"> = {
  ...NODE_SIZING,
  id: { stated: ARRANGED },
  type: { stated: ARRANGED },
  data: { stated: EVERY_KIND },
  style: LOOK,
  alignV: {
    notStated:
      "where an item sits in room it has to spare, which holds at no one size",
  },
};

export const NODE_COVERAGE: {
  [K in LayoutNode<PageContentItem>["type"]]: NodeCoverage<K>;
} = {
  rows: ROWS_NODE_COVERAGE,
  cols: COLS_NODE_COVERAGE,
  item: ITEM_NODE_COVERAGE,
};

// A markdown's style is a leaf, since a page description states no style.
type ContentItemCoverage<K extends Exclude<PageContentItemType, "figure">> =
  Coverage<KeyPaths<ContentItemOfKind[K], CustomMarkdownStyleOptions>>;

const MARKDOWN_ITEM_COVERAGE: ContentItemCoverage<"markdown"> = {
  markdown: { stated: EVERY_KIND },
  style: LOOK,
  autofit: {
    notStated:
      "how the text shrinks to fit, which holds at no one size; how it fits is the fit description's",
  },
};

const IMAGE_ITEM_COVERAGE: ContentItemCoverage<"image"> = {
  image: {
    notStated:
      "the picture itself, which a description does not read; the item is stated as an image",
  },
  width: SIZING,
  height: SIZING,
  fit: SIZING,
  align: {
    notStated: "where the picture sits in its room, which holds at no one size",
  },
};

const SPACER_ITEM_COVERAGE: ContentItemCoverage<"spacer"> = {
  spacer: { notStated: "a spacer draws nothing, so it is not stated" },
  minH: SIZING,
  maxH: SIZING,
};

// Each kind of content item but a figure, whose fields the figure's own
// tables cover.
export const CONTENT_ITEM_COVERAGE: {
  [K in Exclude<PageContentItemType, "figure">]: ContentItemCoverage<K>;
} = {
  markdown: MARKDOWN_ITEM_COVERAGE,
  image: IMAGE_ITEM_COVERAGE,
  spacer: SPACER_ITEM_COVERAGE,
};
