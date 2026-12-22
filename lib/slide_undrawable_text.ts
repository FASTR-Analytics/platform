import {
  findUndrawableMarkdownBlock,
  type LayoutNode,
  type MarkdownTableOrImage,
} from "@timroberton/panther";
import type { ContentBlock } from "./types/slides.ts";

/** The first text block of a content slide's layout that panther cannot draw,
 *  by its id, with the table or image it holds. */
export function findUndrawableSlideTextBlock(
  layout: LayoutNode<ContentBlock>,
): (MarkdownTableOrImage & { blockId: string }) | undefined {
  if (layout.type === "item") {
    const found = layout.data.type === "text"
      ? findUndrawableMarkdownBlock(layout.data.markdown)
      : undefined;
    return found && { blockId: layout.id, ...found };
  }
  for (const child of layout.children) {
    const found = findUndrawableSlideTextBlock(child);
    if (found !== undefined) return found;
  }
  return undefined;
}
