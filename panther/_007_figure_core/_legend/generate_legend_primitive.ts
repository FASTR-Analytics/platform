// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  buildItem,
  Coordinates,
  itemCoordinate,
  labelBoxRcd,
  RectCoordsDims,
  unionRectCoordsDims,
  withPaintedBounds,
  Z_INDEX,
} from "../deps.ts";
import type { FigureLegendPrimitive, NestedIdentity } from "../deps.ts";
import { legendSymbol } from "./legend_symbol.ts";
import type { MeasuredLegend } from "./measure_legend.ts";

////////////////////////////////////////////////////////////////////////////////
//                                                                            //
//    Legend Primitive Generation                                            //
//                                                                            //
////////////////////////////////////////////////////////////////////////////////

export function generateLegendPrimitive(
  coords: Coordinates,
  mLegend: MeasuredLegend,
  seriesDimension: string | undefined,
): FigureLegendPrimitive {
  const entries: FigureLegendPrimitive["entries"] = [];

  let currentX = coords.x();
  const colorBoxWidthOrPointWidth = mLegend.colorBoxWidthOrPointWidth;

  mLegend.groups.forEach(({ entries: measuredEntries, wThisGroupLabels }) => {
    let currentY = coords.y();
    for (const { legendEntry: entry, mLabel: mText, rowH } of measuredEntries) {
      const swatchRcd = new RectCoordsDims([
        currentX,
        currentY,
        colorBoxWidthOrPointWidth,
        rowH,
      ]);
      const labelPosition = new Coordinates([
        currentX + colorBoxWidthOrPointWidth + mLegend.s.legendLabelGap,
        currentY + (rowH - mText.dims.h()) / 2,
      ]);
      const seriesMember = entry.id === undefined
        ? undefined
        : { id: entry.id, label: entry.label };
      entries.push({
        seriesMember,
        mText,
        labelPosition,
        symbol: legendSymbol(entry, mLegend.s, swatchRcd),
        ...entryIdentity(
          seriesDimension,
          seriesMember,
          unionRectCoordsDims([
            swatchRcd,
            labelBoxRcd(mText, labelPosition, "left", "top"),
          ]),
        ),
      });
      currentY += rowH + mLegend.s.legendEntryVerticalGap;
    }
    currentX += colorBoxWidthOrPointWidth +
      mLegend.s.legendLabelGap +
      wThisGroupLabels +
      2 * mLegend.s.legendLabelGap;
  });

  return withPaintedBounds({
    type: "figure-legend",
    key: "legend",
    meta: {
      // Figure-level legend - no i_pane
    },
    entries,
    zIndex: Z_INDEX.LEGEND,
  });
}

// An entry that names a series stands for it, and is hit on its symbol's
// slot and its label.
function entryIdentity(
  seriesDimension: string | undefined,
  seriesMember: FigureLegendPrimitive["entries"][number]["seriesMember"],
  slotAndLabel: RectCoordsDims,
): NestedIdentity {
  const item = buildItem([itemCoordinate(seriesDimension, seriesMember)]);
  return item === undefined
    ? {}
    : { item, part: "header", hitBounds: slotAndLabel };
}
