// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { Coordinates, type LineStyle, type RenderContext } from "../deps.ts";
import type {
  MeasuredMarkdown,
  MeasuredMarkdownBlockquote,
  MeasuredMarkdownCodeBlock,
  MeasuredMarkdownHeading,
  MeasuredMarkdownHorizontalRule,
  MeasuredMarkdownItem,
  MeasuredMarkdownListItem,
  MeasuredMarkdownParagraph,
} from "../types.ts";
import { renderFormattedText } from "./formatted_text.ts";

export function renderMarkdown(
  rc: RenderContext,
  measured: MeasuredMarkdown,
): void {
  for (const item of measured.markdownItems) {
    renderItem(rc, item);
  }
}

function blockquoteBorderStyle(item: MeasuredMarkdownBlockquote): LineStyle {
  return {
    strokeWidth: item.border.style.strokeWidth,
    strokeColor: item.border.style.strokeColor,
    lineDash: "solid",
    show: true,
  };
}

export function codeLinePosition(
  item: MeasuredMarkdownCodeBlock,
  line: MeasuredMarkdownCodeBlock["lines"][number],
): Coordinates {
  return new Coordinates([
    item.contentPosition.x(),
    item.contentPosition.y() + line.y,
  ]);
}

function renderItem(rc: RenderContext, item: MeasuredMarkdownItem): void {
  switch (item.type) {
    case "paragraph":
      renderParagraph(rc, item);
      break;
    case "heading":
      renderHeading(rc, item);
      break;
    case "list-item":
      renderListItem(rc, item);
      break;
    case "blockquote":
      renderBlockquote(rc, item);
      break;
    case "horizontal-rule":
      renderHorizontalRule(rc, item);
      break;
    case "code-block":
      renderCodeBlock(rc, item);
      break;
  }
}

function renderParagraph(
  rc: RenderContext,
  item: MeasuredMarkdownParagraph,
): void {
  renderFormattedText(rc, item.mFormattedText, item.position);
}

function renderHeading(rc: RenderContext, item: MeasuredMarkdownHeading): void {
  renderFormattedText(rc, item.mFormattedText, item.position);
}

function renderListItem(
  rc: RenderContext,
  item: MeasuredMarkdownListItem,
): void {
  rc.rText(item.marker.mText, item.marker.position, "left", "top");
  renderFormattedText(rc, item.content.mFormattedText, item.content.position);
}

function renderBlockquote(
  rc: RenderContext,
  item: MeasuredMarkdownBlockquote,
): void {
  if (item.background) {
    rc.rRect(item.background.rcd, {
      fillColor: item.background.color,
      show: true,
    });
  }

  rc.rLine(
    [item.border.line.start, item.border.line.end],
    blockquoteBorderStyle(item),
  );

  for (const para of item.paragraphs) {
    renderFormattedText(rc, para.mFormattedText, para.position);
  }
}

function renderHorizontalRule(
  rc: RenderContext,
  item: MeasuredMarkdownHorizontalRule,
): void {
  rc.rLine([item.line.start, item.line.end], item.style);
}

function renderCodeBlock(
  rc: RenderContext,
  item: MeasuredMarkdownCodeBlock,
): void {
  rc.rRect(item.background.rcd, {
    fillColor: item.background.color,
    show: true,
  });

  for (const line of item.lines) {
    rc.rText(line.mText, codeLinePosition(item, line), "left", "top");
  }
}
