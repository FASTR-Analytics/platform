// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { createMemo, mergeProps } from "solid-js";
import { HolderNotice } from "./_holder_notice.tsx";
import {
  createEditingLayer,
  type EditingProps,
} from "./_internal/editing_layer.tsx";
import { getPageGesture } from "./_internal/page_gestures.ts";
import {
  createPageSurface,
  getPageNotice,
  type PageDisplayProps,
} from "./_internal/page_surface.ts";
import type { DrawnText } from "./_internal/text_editing.tsx";
import {
  applyPageEdit,
  getTargetText,
  measureTargetTextGeometry,
  t3,
} from "./deps.ts";
import type { PageEdit, PageInputs } from "./deps.ts";

type Props = PageDisplayProps & EditingProps & {
  // Outlines every text, item and divider while the pointer is over the page.
  showLayoutBoundaries?: boolean;
  // The edit is the consumer's to apply: applyPageEdit applies it to page
  // inputs.
  onEdit?: (edit: PageEdit) => void;
};

export function EditablePageHolder(p: Props) {
  const inputs = () => p.externalError ? undefined : p.pageInputs;
  const layer = createEditingLayer({
    props: p,
    surface: () => surface,
    showBoundaries: () => p.showLayoutBoundaries ?? false,
    getGesture: (hit) =>
      getPageGesture(hit, {
        surface: () => surface,
        onEdit: (edit) => p.onEdit?.(edit),
      }),
    inputs,
    getText: (target) => {
      const page = inputs();
      return page && getTargetText(page, target);
    },
    measureText: ({ target, text }, source) =>
      surface.measureShown((rc, mPage) =>
        getTargetText(mPage.inputs, target)?.text === text
          ? measureTargetTextGeometry(rc, mPage, target, source)
          : undefined
      ),
    onTextEdit: (target, text) => p.onEdit?.({ kind: "text", target, text }),
    textLabel: () =>
      t3({
        en: "Page text",
        fr: "Texte de la page",
        pt: "Texto da página",
        th: "ข้อความในหน้า",
      }),
  });
  const drawnInputs = createMemo(() => {
    const page = inputs();
    return page && layer.drawnTexts().reduce(drawText, page);
  });
  const shownProps = mergeProps(p, {
    get pageInputs() {
      return drawnInputs();
    },
  });
  const surface = createPageSurface(shownProps, {
    name: "EditablePageHolder",
    overlay: true,
    onPointer: layer.onPointer,
    cursor: layer.cursor,
    focusable: {
      label: () => t3({ en: "Page", fr: "Page", pt: "Página", th: "หน้า" }),
    },
    onKeyDown: layer.onKeyDown,
    FrameBoxContent: layer.EditorElement,
  });
  return (
    <surface.View>
      <layer.TokenElements />
      <HolderNotice {...getPageNotice(p, surface)} />
    </surface.View>
  );
}

// The same inputs where they hold the text, so that nothing is drawn again.
function drawText(
  inputs: PageInputs,
  { target, text }: DrawnText,
): PageInputs {
  return getTargetText(inputs, target)?.text === text
    ? inputs
    : applyPageEdit(inputs, { kind: "text", target, text });
}
