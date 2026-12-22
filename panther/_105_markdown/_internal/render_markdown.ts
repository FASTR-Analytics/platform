// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { Coordinates, type LineStyle, type RenderContext } from "../deps.ts";
import type {
  MeasuredMarkdown,
  MeasuredMarkdownBlock,
  MeasuredMarkdownBlockquote,
  MeasuredMarkdownCodeBlock,
  MeasuredMarkdownHeading,
  MeasuredMarkdownHorizontalRule,
  MeasuredMarkdownList,
  MeasuredMarkdownParagraph,
} from "../types.ts";
import { renderFormattedText } from "./formatted_text.ts";

export function renderMarkdown(
  rc: RenderContext,
  measured: MeasuredMarkdown,
): void {
  for (const block of measured.blocks) {
    renderBlock(rc, block);
  }
}

function blockquoteBorderStyle(block: MeasuredMarkdownBlockquote): LineStyle {
  return {
    strokeWidth: block.border.style.strokeWidth,
    strokeColor: block.border.style.strokeColor,
    lineDash: "solid",
    show: true,
  };
}

function codeLinePosition(
  block: MeasuredMarkdownCodeBlock,
  line: MeasuredMarkdownCodeBlock["lines"][number],
): Coordinates {
  return new Coordinates([
    block.contentPosition.x(),
    block.contentPosition.y() + line.y,
  ]);
}

function renderBlock(rc: RenderContext, block: MeasuredMarkdownBlock): void {
  switch (block.type) {
    case "paragraph":
      renderParagraph(rc, block);
      break;
    case "heading":
      renderHeading(rc, block);
      break;
    case "list":
      renderList(rc, block);
      break;
    case "blockquote":
      renderBlockquote(rc, block);
      break;
    case "horizontal-rule":
      renderHorizontalRule(rc, block);
      break;
    case "code-block":
      renderCodeBlock(rc, block);
      break;
  }
}

function renderParagraph(
  rc: RenderContext,
  block: MeasuredMarkdownParagraph,
): void {
  renderFormattedText(rc, block.mFormattedText, block.position);
}

function renderHeading(
  rc: RenderContext,
  block: MeasuredMarkdownHeading,
): void {
  renderFormattedText(rc, block.mFormattedText, block.position);
}

function renderList(rc: RenderContext, list: MeasuredMarkdownList): void {
  for (const { marker, blocks } of list.items) {
    rc.rText(marker.mText, marker.position, "left", "top");
    for (const block of blocks) {
      renderBlock(rc, block);
    }
  }
}

function renderBlockquote(
  rc: RenderContext,
  block: MeasuredMarkdownBlockquote,
): void {
  if (block.background) {
    rc.rRect(block.background.rcd, {
      fillColor: block.background.color,
      show: true,
    });
  }

  rc.rLine(
    [block.border.line.start, block.border.line.end],
    blockquoteBorderStyle(block),
  );

  for (const quoted of block.blocks) {
    renderBlock(rc, quoted);
  }
}

function renderHorizontalRule(
  rc: RenderContext,
  block: MeasuredMarkdownHorizontalRule,
): void {
  rc.rLine([block.line.start, block.line.end], block.style);
}

function renderCodeBlock(
  rc: RenderContext,
  block: MeasuredMarkdownCodeBlock,
): void {
  rc.rRect(block.background.rcd, {
    fillColor: block.background.color,
    show: true,
  });

  for (const line of block.lines) {
    rc.rText(line.mText, codeLinePosition(block, line), "left", "top");
  }
}
