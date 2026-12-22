// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { affineRect } from "../../deps.ts";
import type {
  Affine,
  MergedFreeformStyle,
  RectCoordsDims,
  RenderContext,
} from "../../deps.ts";
import type {
  FreeformPageInputs,
  MeasuredByPageType,
  MeasuredFreeformPage,
  PageOverflowCause,
} from "../../types.ts";
import { figureItemsOverflow, pageOverflow } from "../page_overflow.ts";
import { backgroundSurrounds } from "../surrounds.ts";
import { measureContent } from "./content.ts";
import { measureContentBox } from "./content_box.ts";
import { buildContentElements } from "./content_elements.ts";
import { buildDividers } from "./dividers.ts";
import { buildFooterSurrounds } from "./footer.ts";
import { buildHeaderSurrounds } from "./header.ts";

export function measureFreeform(
  rc: RenderContext,
  rcdOuter: RectCoordsDims,
  inputs: FreeformPageInputs,
  style: MergedFreeformStyle,
  intoScene: Affine,
): MeasuredByPageType<MeasuredFreeformPage> {
  const box = measureContentBox(rc, rcdOuter, inputs, style);
  const content = measureContent(rc, box.rcdContentInner, inputs, style);

  return {
    type: "freeform",
    inputs,
    bounds: rcdOuter,
    style,
    ...pageOverflow([
      ...box.overflowCauses,
      ...content.overflowCauses.map((cause): PageOverflowCause => ({
        where: "layout",
        ...cause,
      })),
      ...figureItemsOverflow(content.mItems),
    ]),
    header: box.header,
    footer: box.footer,
    rcdContentOuter: box.rcdContentOuter,
    rcdContentInner: box.rcdContentInner,
    mLayout: content.mLayout,
    mItems: content.mItems,
    gaps: content.gaps,
    elements: [
      ...backgroundSurrounds(
        "contentBackground",
        affineRect(intoScene, rcdOuter),
        style.content.background,
      ),
      ...(box.header
        ? buildHeaderSurrounds(box.header, inputs, style, intoScene)
        : []),
      ...(box.footer
        ? buildFooterSurrounds(box.footer, inputs, style, intoScene)
        : []),
      ...buildContentElements(content.mLayout, content.mItems, intoScene),
    ],
    dividers: buildDividers(content.gaps, intoScene),
  };
}
