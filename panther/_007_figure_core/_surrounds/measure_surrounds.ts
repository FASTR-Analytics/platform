// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  Coordinates,
  type CustomFigureStyle,
  type MeasuredText,
  measureWidestWord,
  type MergedLegendStyle,
  type MergedSurroundsStyle,
  type RectCoordsDims,
  type RenderContext,
} from "../deps.ts";
import {
  type MeasuredLegend,
  measureLegend,
  measureNarrowestLegendWidth,
} from "../_legend/measure_legend.ts";
import {
  type MeasuredScaleLegend,
  measureNarrowestScaleLegendWidth,
  measureScaleLegend,
} from "../_legend/measure_scale_legend.ts";
import {
  isArrayOfLegendEntries,
  type LegendSeries,
  type ResolvedLegendEntry,
} from "../_legend/types.ts";
import {
  isConcreteScaleLegendConfig,
  type LegendInput,
} from "../_legend/scale_legend_types.ts";

// The surrounds' terms of a figure's minimum width: `besideBody`, the width
// they add beside the body, their padding and a right legend with its gap;
// `bottomLegend`, the narrowest figure whose bottom legend lays out unshrunk,
// a legend of entries without its last-resort shrink and a scale legend with
// its bar no narrower than its labels fit beneath, its padding included, and
// 0 without one; `figureTexts`, the narrowest figure whose lines hold the
// widest word of its title, its subtitle and each footnote, its padding
// included, and 0 without any.
export type SurroundsMinWidth = {
  besideBody: number;
  bottomLegend: number;
  figureTexts: number;
};

export function minWidthWithSurrounds(
  bodyMinWidth: number,
  surroundsMinWidth: SurroundsMinWidth,
): number {
  return Math.max(
    bodyMinWidth + surroundsMinWidth.besideBody,
    surroundsMinWidth.bottomLegend,
    surroundsMinWidth.figureTexts,
  );
}

function isBottomLegend(s: MergedSurroundsStyle): boolean {
  return ["bottom-left", "bottom-center", "bottom-right"].includes(
    s.legendPosition,
  );
}

function isRightLegend(s: MergedSurroundsStyle): boolean {
  return ["right-top", "right-center", "right-bottom"].includes(
    s.legendPosition,
  );
}

export function estimateMinSurroundsWidth(
  rc: RenderContext,
  cs: CustomFigureStyle,
  title: string | undefined,
  subtitle: string | undefined,
  footnote: string | string[] | undefined,
  legendLabels: LegendInput | undefined,
  legendSeries?: LegendSeries,
): SurroundsMinWidth {
  const sSurrounds = cs.getMergedSurroundsStyle();
  return {
    ...estimateLegendTerms(rc, cs, sSurrounds, legendLabels, legendSeries),
    figureTexts: figureTextsMinWidth(
      rc,
      sSurrounds,
      title,
      subtitle,
      footnote,
    ),
  };
}

// Each text as measureSurrounds lays it out, trimmed, wrapped at the width
// inside the surrounds' padding.
function figureTextsMinWidth(
  rc: RenderContext,
  s: MergedSurroundsStyle,
  title: string | undefined,
  subtitle: string | undefined,
  footnote: string | string[] | undefined,
): number {
  const footnotes = footnote === undefined ? [] : [footnote].flat();
  const widestWord = Math.max(
    measureWidestWord(rc, title?.trim(), s.text.title),
    measureWidestWord(rc, subtitle?.trim(), s.text.subtitle),
    ...footnotes.map((f) => measureWidestWord(rc, f.trim(), s.text.footnote)),
  );
  return widestWord > 0 ? s.padding.totalPx() + widestWord : 0;
}

function estimateLegendTerms(
  rc: RenderContext,
  cs: CustomFigureStyle,
  sSurrounds: MergedSurroundsStyle,
  legendLabels: LegendInput | undefined,
  legendSeries: LegendSeries | undefined,
): Omit<SurroundsMinWidth, "figureTexts"> {
  const padding = sSurrounds.padding.totalPx();
  const noLegend = { besideBody: padding, bottomLegend: 0 };
  const isRight = isRightLegend(sSurrounds);
  if (!legendLabels || !(isRight || isBottomLegend(sSurrounds))) {
    return noLegend;
  }

  if (isConcreteScaleLegendConfig(legendLabels)) {
    const sScaleLegend = cs.getMergedScaleLegendStyle();
    if (!isRight) {
      return {
        besideBody: padding,
        bottomLegend: padding +
          measureNarrowestScaleLegendWidth(rc, legendLabels, sScaleLegend),
      };
    }
    const mScaleLegend = measureScaleLegend(rc, legendLabels, sScaleLegend);
    return {
      besideBody: padding + mScaleLegend.dimensions.w() + sSurrounds.legendGap,
      bottomLegend: 0,
    };
  }

  const legendEntries = getLegendEntries(
    legendLabels,
    sSurrounds.legend,
    legendSeries,
  );
  if (!legendEntries) {
    return noLegend;
  }

  if (!isRight) {
    return {
      besideBody: padding,
      bottomLegend: padding +
        measureNarrowestLegendWidth(rc, legendEntries, sSurrounds.legend),
    };
  }

  // Laid out as measureSurrounds lays out a right legend: no available
  // width, so the legend wraps into columns at maxLegendEntriesInOneColumn.
  const mLegend = measureLegend(rc, legendEntries, sSurrounds.legend);
  return {
    besideBody: padding + mLegend.dimensions.w() + sSurrounds.legendGap,
    bottomLegend: 0,
  };
}

// `rcd` is the legend's measured box, placed.
export type MeasuredSurroundsLegend =
  & { rcd: RectCoordsDims }
  & (
    | {
      type: "entries";
      mLegend: MeasuredLegend;
      // The dimension of the series its entries' ids name.
      seriesDimension: string | undefined;
    }
    | { type: "scale"; mScaleLegend: MeasuredScaleLegend }
  );

export type MeasuredSurrounds = {
  title?: {
    rcd: RectCoordsDims;
    mTitle: MeasuredText;
  };
  subtitle?: {
    rcd: RectCoordsDims;
    mSubtitle: MeasuredText;
  };
  footnote?: {
    rcd: RectCoordsDims;
    mFootnotes: MeasuredText[];
  };
  // The rect the figure texts and the padding leave, which the body shares with
  // the legend, and the body's own part of it.
  bodyAndLegendRcd: RectCoordsDims;
  bodyRcd: RectCoordsDims;
  bounds: RectCoordsDims;
  extraHeightDueToSurrounds: number;
  legend?: MeasuredSurroundsLegend;
  s: MergedSurroundsStyle;
};

export function measureSurrounds(
  rc: RenderContext,
  rcd: RectCoordsDims,
  cs: CustomFigureStyle,
  title: string | undefined,
  subtitle: string | undefined,
  footnote: string | string[] | undefined,
  legendLabels: LegendInput | undefined,
  legendSeries?: LegendSeries,
): MeasuredSurrounds {
  const sSurrounds = cs.getMergedSurroundsStyle();
  const paddedRcd = rcd.getPadded(sSurrounds.padding);

  // Title
  let titleAndGapHeight = 0;
  let mTitle = undefined;
  let titleRcd = undefined;

  if (title?.trim()) {
    mTitle = rc.mText(title.trim(), sSurrounds.text.title, paddedRcd.w());
    titleAndGapHeight = mTitle.dims.h();
    titleRcd = paddedRcd.getAdjusted({ h: mTitle.dims.h() });
  }

  // Sub-title
  let subtitleAndTopPaddingHeight = 0;
  let mSubtitle = undefined;
  let subtitleRcd = undefined;

  if (subtitle?.trim()) {
    const subtitleTopPadding = mTitle ? sSurrounds.subtitleTopPadding : 0;
    mSubtitle = rc.mText(
      subtitle.trim(),
      sSurrounds.text.subtitle,
      paddedRcd.w(),
    );
    subtitleAndTopPaddingHeight = mSubtitle.dims.h() + subtitleTopPadding;
    subtitleRcd = paddedRcd.getAdjusted({
      y: paddedRcd.y() +
        (titleRcd && mTitle ? mTitle.dims.h() : 0) +
        subtitleTopPadding,
      h: mSubtitle.dims.h(),
    });
  }

  if (mTitle || mSubtitle) {
    titleAndGapHeight += sSurrounds.titleGap;
  }

  // Footnote
  let footnoteTotalH = 0;
  let footnoteAndGapHeight = 0;
  const mFootnotes: MeasuredText[] = [];
  let footnoteRcd = undefined;

  if (footnote) {
    const goodFootnoteArray = footnote instanceof Array ? footnote : [footnote];
    for (const goodFootnote of goodFootnoteArray) {
      const mFootnote = rc.mText(
        goodFootnote.trim(),
        sSurrounds.text.footnote,
        paddedRcd.w(),
      );
      const footnoteH = mFootnote.dims.h();
      mFootnotes.push(mFootnote);
      footnoteTotalH += footnoteH;
    }
    footnoteAndGapHeight = footnoteTotalH + sSurrounds.footnoteGap;
    footnoteRcd = paddedRcd.getAdjusted((prev) => {
      return { h: footnoteTotalH, y: prev.bottomY() - footnoteTotalH };
    });
  }

  const bodyAndLegendRcd = paddedRcd.getAdjusted((prev) => ({
    y: prev.y() + titleAndGapHeight + subtitleAndTopPaddingHeight,
    h: prev.h() -
      (titleAndGapHeight +
        subtitleAndTopPaddingHeight +
        footnoteAndGapHeight),
  }));

  // Legend
  let legendAndLegendGapW = 0;
  let legendAndLegendGapH = 0;
  let legend: MeasuredSurroundsLegend | undefined = undefined;

  if (legendLabels && sSurrounds.legendPosition !== "none") {
    const isBottom = isBottomLegend(sSurrounds);
    const isRight = isRightLegend(sSurrounds);
    const legendEntries = getLegendEntries(
      legendLabels,
      sSurrounds.legend,
      legendSeries,
    );

    if (isConcreteScaleLegendConfig(legendLabels)) {
      const sScaleLegend = cs.getMergedScaleLegendStyle();
      const mScaleLegend = measureScaleLegend(
        rc,
        legendLabels,
        sScaleLegend,
        isBottom ? bodyAndLegendRcd.w() : undefined,
      );

      legendAndLegendGapH = isBottom
        ? mScaleLegend.dimensions.h() + sSurrounds.legendGap
        : 0;
      legendAndLegendGapW = isRight
        ? mScaleLegend.dimensions.w() + sSurrounds.legendGap
        : 0;

      const { x, y } = positionLegend(
        bodyAndLegendRcd,
        mScaleLegend.dimensions,
        sSurrounds.legendPosition,
        isBottom,
        isRight,
      );
      const legendRcd = mScaleLegend.dimensions.asRectCoordsDims(
        new Coordinates({ x, y }),
      );
      legend = {
        type: "scale",
        rcd: legendRcd,
        mScaleLegend,
      };
    } else if (legendEntries) {
      const mLegend = measureLegend(
        rc,
        legendEntries,
        sSurrounds.legend,
        isBottom ? bodyAndLegendRcd.w() : undefined,
      );

      legendAndLegendGapH = isBottom
        ? mLegend.dimensions.h() + sSurrounds.legendGap
        : 0;
      legendAndLegendGapW = isRight
        ? mLegend.dimensions.w() + sSurrounds.legendGap
        : 0;

      const { x, y } = positionLegend(
        bodyAndLegendRcd,
        mLegend.dimensions,
        sSurrounds.legendPosition,
        isBottom,
        isRight,
      );
      const legendRcd = mLegend.dimensions.asRectCoordsDims(
        new Coordinates({ x, y }),
      );
      legend = {
        type: "entries",
        rcd: legendRcd,
        mLegend,
        seriesDimension: legendSeries?.dimension?.name,
      };
    }
  }

  const bodyRcd = bodyAndLegendRcd.getAdjusted((prev) => ({
    h: prev.h() - legendAndLegendGapH,
    w: prev.w() - legendAndLegendGapW,
  }));

  return {
    title: titleRcd && mTitle
      ? {
        rcd: titleRcd,
        mTitle,
      }
      : undefined,
    subtitle: subtitleRcd && mSubtitle
      ? {
        rcd: subtitleRcd,
        mSubtitle,
      }
      : undefined,
    footnote: footnoteRcd && mFootnotes.length > 0
      ? {
        rcd: footnoteRcd,
        mFootnotes,
      }
      : undefined,
    bodyAndLegendRcd,
    bodyRcd,
    bounds: rcd,
    extraHeightDueToSurrounds: rcd.h() - bodyRcd.h(),
    legend,
    s: sSurrounds,
  };
}

function positionLegend(
  bodyAndLegendRcd: RectCoordsDims,
  legendDims: { w: () => number; h: () => number },
  legendPosition: string,
  isBottom: boolean,
  isRight: boolean,
): { x: number; y: number } {
  const x = bodyAndLegendRcd.x() +
    (isRight
      ? bodyAndLegendRcd.w() - legendDims.w()
      : legendPosition === "bottom-left"
      ? 0
      : legendPosition === "bottom-center"
      ? (bodyAndLegendRcd.w() - legendDims.w()) / 2
      : bodyAndLegendRcd.w() - legendDims.w());
  const y = bodyAndLegendRcd.y() +
    (isBottom
      ? bodyAndLegendRcd.h() - legendDims.h()
      : legendPosition === "right-top"
      ? 0
      : legendPosition === "right-center"
      ? (bodyAndLegendRcd.h() - legendDims.h()) / 2
      : bodyAndLegendRcd.h() - legendDims.h());
  return { x, y };
}

// undefined when the input draws no legend of entries: a scale legend or no labels.
function getLegendEntries(
  legendLabels: LegendInput,
  sLegend: MergedLegendStyle,
  legendSeries: LegendSeries | undefined,
): ResolvedLegendEntry[] | undefined {
  if (!Array.isArray(legendLabels) || legendLabels.length === 0) {
    return undefined;
  }
  if (isArrayOfLegendEntries(legendLabels)) {
    return legendLabels;
  }
  const members = legendSeries?.dimension?.members;
  return legendLabels.map((label, i_label, arr_label) => ({
    id: members?.[i_label]?.id,
    label,
    ...legendSeries?.swatches?.[i_label],
    color: sLegend.seriesColorFunc({
      i_series: i_label,
      isFirstSeries: i_label === 0,
      isLastSeries: i_label === arr_label.length - 1,
      seriesMember: members?.[i_label] ?? { id: label, label },
      valueAxis: legendSeries?.valueAxisOfSeries?.(i_label),
      nSerieses: arr_label.length,
      seriesValueArrays: [],
      nValues: 0,
      i_lane: 0,
      nLanes: 0,
      laneMember: undefined,
      i_tier: 0,
      nTiers: 0,
      tierMember: undefined,
      i_pane: 0,
      nPanes: 0,
      paneMember: undefined,
    }),
  }));
}
