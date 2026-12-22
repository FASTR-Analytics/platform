// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { HolderNotice } from "./_holder_notice.tsx";
import {
  createPageSurface,
  getPageNotice,
  type PageDisplayProps,
} from "./_internal/page_surface.ts";
import { reportPointer } from "./_internal/report_pointer.ts";
import type { HolderPointer } from "./holder_pointer.ts";

type Props = PageDisplayProps & {
  // Called at every move, leave, click and context menu on the canvas, with what
  // it hits in the page shown (hitTest): a page text, a content item, what is hit
  // inside it being its `inner`, or a divider.
  onPointer?: (pointer: HolderPointer) => void;
};

export function PageHolder(p: Props) {
  const surface = createPageSurface(p, {
    name: "PageHolder",
    overlay: false,
    onPointer: (...pointer) => reportPointer(pointer, surface, p.onPointer),
  });
  return (
    <surface.View>
      <HolderNotice {...getPageNotice(p, surface)} />
    </surface.View>
  );
}
