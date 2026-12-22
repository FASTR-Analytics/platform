// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  createItemNode,
  type CustomMarkdownStyleOptions,
  debugLog,
  FigureRenderer,
  ImageRenderer,
  type LayoutNode,
  type RenderContext,
  TableRenderer,
} from "./deps.ts";
import {
  type ContentGroup,
  contentGroupToPageContentItem,
  type ConvertedPageContent,
  groupMarkdownBlocksByContentType,
  listOfItems,
  markdownBlocksToSource,
  type ParsedMarkdownList,
} from "./convert_to_page_content.ts";
import { MarkdownRenderer } from "./markdown_renderer.ts";
import { parseMarkdown } from "./parser.ts";
import type {
  FigureMap,
  ImageMap,
  MarkdownRendererInput,
  ParsedMarkdownBlock,
} from "./types.ts";

export type PageBreakRules = {
  h1AlwaysNewPage?: boolean;
  h2AlwaysNewPage?: boolean;
  h3AlwaysNewPage?: boolean;
  preventOrphanHeadings?: boolean;
};

export type PaginationConfig = {
  contentWidth: number;
  contentHeight: number;
  gapY?: number; // Gap between items (default from page style)
  pageBreakRules?: PageBreakRules;
  style?: CustomMarkdownStyleOptions;
  images?: ImageMap;
  figures?: FigureMap;
};

export function paginateMarkdown(
  blocks: ParsedMarkdownBlock[],
  rc: RenderContext,
  config: PaginationConfig,
): LayoutNode<ConvertedPageContent>[][] {
  const rules = {
    h1AlwaysNewPage: config.pageBreakRules?.h1AlwaysNewPage ?? true,
    h2AlwaysNewPage: config.pageBreakRules?.h2AlwaysNewPage ?? false,
    h3AlwaysNewPage: config.pageBreakRules?.h3AlwaysNewPage ?? false,
    preventOrphanHeadings: config.pageBreakRules?.preventOrphanHeadings ??
      false,
  };

  const rawGroups = groupMarkdownBlocksByContentType(blocks);
  const groups = splitGroupsAtPageBreakHeadings(rawGroups, rules);

  const pages: LayoutNode<ConvertedPageContent>[][] = [];
  let currentPage: LayoutNode<ConvertedPageContent>[] = [];
  let currentHeight = 0;

  const gapY = config.gapY ?? 40;

  const measureHeight = (item: ConvertedPageContent) =>
    measureContentHeight(rc, item, config.contentWidth, config.style);

  const getGap = () => currentPage.length > 0 ? gapY : 0;

  const getRoomLeft = () => config.contentHeight - currentHeight - getGap();

  const addItem = (item: ConvertedPageContent, height: number) => {
    currentHeight += getGap() + height;
    currentPage.push(createItemNode(item));
  };

  // A heading that would end the page starts the next one, and a page it was
  // alone on is no page.
  const startNewPage = () => {
    const { page, orphanHeading } = rules.preventOrphanHeadings
      ? extractOrphanHeadingFromPage(currentPage)
      : { page: currentPage };
    if (page.length > 0) {
      pages.push(page);
    }
    currentPage = [];
    currentHeight = 0;
    if (orphanHeading) {
      addItem(orphanHeading, measureHeight(orphanHeading));
    }
  };

  for (const group of groups) {
    if (shouldGroupForcePageBreak(group, rules, currentPage.length > 0)) {
      if (currentPage.length > 0) {
        pages.push(currentPage);
        currentPage = [];
        currentHeight = 0;
      }
    }

    const item = contentGroupToPageContentItem(
      group,
      config.images,
      config.figures,
      config.style,
    );
    if (!item) continue;

    const itemHeight = measureHeight(item);

    if (itemHeight <= getRoomLeft()) {
      addItem(item, itemHeight);
      continue;
    }

    if (group.type !== "text") {
      // Non-splittable content (table/image) - move to new page if needed
      if (currentPage.length > 0) {
        startNewPage();
      }
      addItem(item, itemHeight);
      continue;
    }

    let rest = group.blocks;
    let isNewPage = currentPage.length === 0;
    while (rest.length > 0) {
      const { before, after } = splitContentToFit(rest, {
        maxHeight: getRoomLeft(),
        isNewPage,
        pageHeight: config.contentHeight,
        measureHeight: (blocks) =>
          measureHeight(toTextItem(blocks, config.style)),
        preventOrphanHeadings: rules.preventOrphanHeadings,
      });
      if (before.length > 0) {
        const part = toTextItem(before, config.style);
        addItem(part, measureHeight(part));
      }
      if (after.length > 0) {
        startNewPage();
        isNewPage = true;
      }
      rest = after;
    }
  }

  if (currentPage.length > 0) {
    pages.push(currentPage);
  }

  return pages;
}

function toTextItem(
  blocks: ParsedMarkdownBlock[],
  style: CustomMarkdownStyleOptions | undefined,
): MarkdownRendererInput {
  return { markdown: markdownBlocksToSource(blocks), style };
}

function splitGroupsAtPageBreakHeadings(
  groups: ContentGroup[],
  rules: Required<PageBreakRules>,
): ContentGroup[] {
  const result: ContentGroup[] = [];

  for (const group of groups) {
    if (group.type !== "text") {
      result.push(group);
      continue;
    }

    let currentBlocks: ParsedMarkdownBlock[] = [];

    for (const block of group.blocks) {
      const shouldSplit = block.type === "heading" &&
        ((block.level === 1 && rules.h1AlwaysNewPage) ||
          (block.level === 2 && rules.h2AlwaysNewPage) ||
          (block.level === 3 && rules.h3AlwaysNewPage));

      if (shouldSplit && currentBlocks.length > 0) {
        result.push({ type: "text", blocks: currentBlocks });
        currentBlocks = [];
      }

      currentBlocks.push(block);
    }

    if (currentBlocks.length > 0) {
      result.push({ type: "text", blocks: currentBlocks });
    }
  }

  return result;
}

function shouldGroupForcePageBreak(
  group: ContentGroup,
  rules: Required<PageBreakRules>,
  hasContentOnPage: boolean,
): boolean {
  if (!hasContentOnPage) return false;

  if (group.type === "text" && group.blocks.length > 0) {
    const firstBlock = group.blocks[0];
    if (firstBlock.type === "heading") {
      if (firstBlock.level === 1 && rules.h1AlwaysNewPage) return true;
      if (firstBlock.level === 2 && rules.h2AlwaysNewPage) return true;
      if (firstBlock.level === 3 && rules.h3AlwaysNewPage) return true;
    }
  }

  return false;
}

function measureContentHeight(
  rc: RenderContext,
  item: ConvertedPageContent,
  width: number,
  style?: CustomMarkdownStyleOptions,
): number {
  if ("markdown" in item) {
    return MarkdownRenderer.getIdealHeight(rc, width, {
      markdown: item.markdown,
      style,
    }).idealH;
  }

  if (TableRenderer.isType(item)) {
    return TableRenderer.getIdealHeight(rc, width, item).idealH;
  }

  if ("image" in item) {
    return ImageRenderer.getIdealHeight(rc, width, item).idealH;
  }

  if (FigureRenderer.isType(item)) {
    return FigureRenderer.getIdealHeight(rc, width, item).idealH;
  }

  return 0;
}

type MarkdownCut = {
  before: ParsedMarkdownBlock[];
  after: ParsedMarkdownBlock[];
};

// The last cut with no more before it than fits. Where none is, nothing of the
// text stands on a page that other content started. On a new page, any item is
// then cut, since one that fits a page may not fit it under its headings, and
// where that does not help either, the first block overflows.
function splitContentToFit(
  blocks: ParsedMarkdownBlock[],
  { maxHeight, isNewPage, pageHeight, measureHeight, preventOrphanHeadings }: {
    maxHeight: number;
    isNewPage: boolean;
    pageHeight: number;
    measureHeight: (blocks: ParsedMarkdownBlock[]) => number;
    preventOrphanHeadings: boolean;
  },
): MarkdownCut {
  const mayEndPage = ({ before, after }: MarkdownCut) =>
    !preventOrphanHeadings || after.length === 0 || !endsInHeading(before);

  const getLastThatFits = (
    cuts: Iterable<MarkdownCut>,
  ): MarkdownCut | undefined => {
    let last: MarkdownCut | undefined;
    for (const cut of cuts) {
      if (measureHeight(cut.before) > maxHeight) {
        break;
      }
      if (mayEndPage(cut)) {
        last = cut;
      }
    }
    return last;
  };

  const lastThatFits = getLastThatFits(
    getCuts(blocks, (item) => measureHeight(item) > pageHeight),
  );
  if (lastThatFits) {
    return lastThatFits;
  }
  if (!isNewPage) {
    return { before: [], after: blocks };
  }

  const everyCut = () => getCuts(blocks, () => true);
  const lastOfEvery = getLastThatFits(everyCut());
  if (lastOfEvery) {
    return lastOfEvery;
  }
  debugLog(
    "[markdown pagination] a block is taller than a page " +
      `(${Math.round(pageHeight)}du); it will overflow rather than split.`,
  );
  for (const cut of everyCut()) {
    if (mayEndPage(cut)) {
      return cut;
    }
  }
  return { before: blocks, after: [] };
}

// Where a page may end in a run of blocks, from its first block to its last:
// after a block, after an item of an outermost list, and, inside an item that
// `isCut` picks, wherever it may in the item's own blocks. What such an item
// holds after the cut follows as blocks of the text, because markdown has no
// item without a marker.
function* getCuts(
  blocks: ParsedMarkdownBlock[],
  isCut: (item: ParsedMarkdownBlock[]) => boolean,
): Generator<MarkdownCut> {
  for (const [i, block] of blocks.entries()) {
    const before = blocks.slice(0, i);
    const after = blocks.slice(i + 1);
    if (block.type !== "list") {
      yield { before: [...before, block], after };
      continue;
    }
    for (const cut of getListCuts(block, isCut)) {
      yield {
        before: [...before, ...cut.before],
        after: [...cut.after, ...after],
      };
    }
  }
}

function* getListCuts(
  list: ParsedMarkdownList,
  isCut: (item: ParsedMarkdownBlock[]) => boolean,
): Generator<MarkdownCut> {
  for (const [i, item] of list.items.entries()) {
    const itemsBefore = list.items.slice(0, i);
    const after = listOfItems(list, i + 1, list.items.slice(i + 1));
    if (isCut(listOfItems(list, i, [item]))) {
      for (const cut of getCuts(item.blocks, isCut)) {
        if (cut.after.length > 0) {
          yield {
            before: listOfItems(list, 0, [
              ...itemsBefore,
              { ...item, blocks: cut.before },
            ]),
            after: [...cut.after, ...after],
          };
        }
      }
    }
    yield { before: listOfItems(list, 0, [...itemsBefore, item]), after };
  }
}

function endsInHeading(blocks: ParsedMarkdownBlock[]): boolean {
  const last = blocks.at(-1);
  return last?.type === "list"
    ? endsInHeading(last.items.at(-1)?.blocks ?? [])
    : last?.type === "heading";
}

function extractOrphanHeadingFromPage(
  page: LayoutNode<ConvertedPageContent>[],
): {
  page: LayoutNode<ConvertedPageContent>[];
  orphanHeading?: MarkdownRendererInput;
} {
  const lastNode = page.at(-1);
  if (lastNode?.type !== "item" || !("markdown" in lastNode.data)) {
    return { page };
  }
  const { markdown, style } = lastNode.data;
  const { blocks } = parseMarkdown(markdown);
  if (!endsInHeading(blocks)) {
    return { page };
  }
  let lastCut: MarkdownCut = { before: [], after: blocks };
  for (const cut of getCuts(blocks, () => true)) {
    if (!endsInHeading(cut.before)) {
      lastCut = cut;
    }
  }
  const { before, after } = lastCut;
  return {
    page: [
      ...page.slice(0, -1),
      ...(before.length > 0 ? [createItemNode(toTextItem(before, style))] : []),
    ],
    orphanHeading: toTextItem(after, style),
  };
}
