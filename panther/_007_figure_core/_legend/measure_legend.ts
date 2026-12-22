// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  Dimensions,
  type MeasuredText,
  type MergedLegendStyle,
  type RenderContext,
  type TextInfoUnkeyed,
} from "../deps.ts";
import { legendPointTypeOf, legendSymbolSize } from "./legend_symbol.ts";
import type { ResolvedLegendEntry } from "./types.ts";
import { getLegendEntriesInGroups, getNColumnsNeeded } from "./utils.ts";

// An entry's row is as tall as the taller of its label and its symbol.
export type MeasuredLegendEntry = {
  legendEntry: ResolvedLegendEntry;
  mLabel: MeasuredText;
  rowH: number;
};

export type MeasuredLegend = {
  dimensions: Dimensions;
  groups: {
    entries: MeasuredLegendEntry[];
    wThisGroupLabels: number;
  }[];
  colorBoxWidthOrPointWidth: number;
  s: MergedLegendStyle;
};

type LegendLayout = {
  legendW: number;
  legendH: number;
  // The swatch columns and the gaps, which the last-resort shrink leaves as
  // they are.
  fixedW: number;
  groups: MeasuredLegend["groups"];
};

function legendLayouts(
  rc: RenderContext,
  legendEntries: ResolvedLegendEntry[],
  s: MergedLegendStyle,
) {
  const orderedEntries = s.reverseOrder
    ? legendEntries.toReversed()
    : legendEntries;
  const symbolSizes = orderedEntries.map((entry) => legendSymbolSize(entry, s));
  const colorBoxWidthOrPointWidth =
    orderedEntries.some((entry) => legendPointTypeOf(entry) !== undefined)
      ? Math.max(...symbolSizes.map((size) => size.w))
      : s.legendColorBoxWidth;

  // A label's size depends on its text style alone, so the labels are measured
  // once per style and every column layout tried reuses them.
  function measureEntries(textStyle: TextInfoUnkeyed): MeasuredLegendEntry[] {
    return orderedEntries.map((legendEntry, i) => {
      const mLabel = rc.mText(
        legendEntry.label,
        textStyle,
        Number.POSITIVE_INFINITY,
      );
      return {
        legendEntry,
        mLabel,
        rowH: Math.max(mLabel.dims.h(), symbolSizes[i].h),
      };
    });
  }

  function layOut(
    entriesPerColumn: number | number[],
    measuredEntries: MeasuredLegendEntry[],
  ): LegendLayout {
    const groups = getLegendEntriesInGroups(measuredEntries, entriesPerColumn)
      .map((entries) => ({
        entries,
        wThisGroupLabels: Math.max(
          0,
          ...entries.map((entry) => entry.mLabel.dims.w()),
        ),
      }));
    const swatchAndGapW = colorBoxWidthOrPointWidth + s.legendLabelGap;
    const columnGapsW = (groups.length - 1) * (2 * s.legendLabelGap);
    return {
      legendW: groups.reduce(
        (w, group) => w + (swatchAndGapW + group.wThisGroupLabels),
        0,
      ) + columnGapsW,
      legendH: Math.max(
        0,
        ...groups.map((group) =>
          group.entries.reduce((h, entry) => h + entry.rowH, 0) +
          (group.entries.length - 1) * s.legendEntryVerticalGap
        ),
      ),
      fixedW: groups.length * swatchAndGapW + columnGapsW,
      groups,
    };
  }

  return { colorBoxWidthOrPointWidth, measureEntries, layOut };
}

// The narrowest layout before the last-resort shrink: under a count, every
// entry in one column; a list of counts fixes its own columns.
function narrowestEntriesPerColumn(
  nLegendEntries: number,
  s: MergedLegendStyle,
): number | number[] {
  return typeof s.maxLegendEntriesInOneColumn === "number"
    ? Math.max(s.maxLegendEntriesInOneColumn, nLegendEntries)
    : s.maxLegendEntriesInOneColumn;
}

// The width a legend takes in the narrowest room it fits without its
// last-resort shrink, which a bottom legend's figure holds at its floor.
export function measureNarrowestLegendWidth(
  rc: RenderContext,
  legendEntries: ResolvedLegendEntry[],
  s: MergedLegendStyle,
): number {
  const { measureEntries, layOut } = legendLayouts(rc, legendEntries, s);
  return layOut(
    narrowestEntriesPerColumn(legendEntries.length, s),
    measureEntries(s.text),
  ).legendW;
}

export function measureLegend(
  rc: RenderContext,
  legendEntries: ResolvedLegendEntry[],
  s: MergedLegendStyle,
  availableWidth?: number,
): MeasuredLegend {
  const { colorBoxWidthOrPointWidth, measureEntries, layOut } = legendLayouts(
    rc,
    legendEntries,
    s,
  );
  const measuredEntries = measureEntries(s.text);
  let entriesPerColumn = s.maxLegendEntriesInOneColumn;
  let result = layOut(entriesPerColumn, measuredEntries);

  if (availableWidth !== undefined && typeof entriesPerColumn === "number") {
    let nColumns = getNColumnsNeeded(legendEntries.length, entriesPerColumn);
    while (
      result.legendW > availableWidth &&
      entriesPerColumn < legendEntries.length
    ) {
      entriesPerColumn++;
      const nColumnsTried = nColumns;
      nColumns = getNColumnsNeeded(legendEntries.length, entriesPerColumn);
      // Entries per column change the layout only through the columns they
      // need, so a count that needs the columns just tried is not laid out
      // again.
      if (nColumns !== nColumnsTried) {
        result = layOut(entriesPerColumn, measuredEntries);
      }
    }
  }

  // The last resort scales the labels alone, so the legend is exactly its
  // room's width. A room no wider than the swatches and the gaps leaves the
  // labels no width, and the legend of a figure below its floor keeps its
  // text.
  if (
    availableWidth !== undefined &&
    result.legendW > availableWidth &&
    availableWidth > result.fixedW
  ) {
    const scaleFactor = (availableWidth - result.fixedW) /
      (result.legendW - result.fixedW);
    result = layOut(
      entriesPerColumn,
      measureEntries({ ...s.text, fontSize: s.text.fontSize * scaleFactor }),
    );
  }

  return {
    dimensions: new Dimensions({ w: result.legendW, h: result.legendH }),
    groups: result.groups,
    colorBoxWidthOrPointWidth,
    s,
  };
}
