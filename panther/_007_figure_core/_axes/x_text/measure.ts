// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type {
  DimensionMember,
  MeasuredText,
  MergedGridStyle,
  MergedXTextAxisStyle,
  RectCoordsDims,
  RenderContext,
} from "../../deps.ts";
import { SIZING_SAMPLE } from "../../dimension_helpers.ts";
import type { YAxisWidthInfoBase } from "../../types.ts";
import {
  type CategoryAxisReach,
  endTickLabelReaches,
  type FlushEnds,
  tickLabelsStandPastTicks,
  ticksAndTickLabelsExtent,
} from "../slot_layout.ts";
import type { XTextAxisMeasuredInfo } from "./types.ts";

// At the floor each slot is as wide as its widest word, or its line where the
// labels are vertical, so no label crosses a tick.
export function estimateMinXTextAxisHeight(
  rc: RenderContext,
  sx: MergedXTextAxisStyle,
  sg: MergedGridStyle,
): number {
  return measureXTextAxisHeight(
    sx,
    sg,
    rc.mText(SIZING_SAMPLE.textTick, sx.text.xTextAxisTickLabels, Infinity)
      .dims.h(),
    tickLabelsStandPastTicks(sx.tickPosition, false),
  );
}

// The vertical extent rotated (vertical) tick labels are capped at, so a long
// label can't grow the axis without bound. This mirrors
// yTextAxis.maxTickLabelW, which caps the horizontal extent of horizontal
// tick labels.
export function verticalTickLabelMaxHeightOf(
  innerRcd: RectCoordsDims,
  sx: MergedXTextAxisStyle,
): number {
  return innerRcd.h() * sx.maxTickLabelHeightFractionOfPane;
}

// A tick label wraps at its slot's extent, or, run up its slot, at the height
// rotated labels are capped at: for rotated text the mText "maxWidth" arg is
// the reading-direction (pre-rotation) length, which becomes the label's
// vertical extent after rotation.
export function measureXTextTickLabel(
  rc: RenderContext,
  label: string,
  sx: MergedXTextAxisStyle,
  verticalTickLabelMaxHeight: number,
  slotExtent: number,
): MeasuredText {
  return rc.mText(
    label,
    sx.text.xTextAxisTickLabels,
    sx.verticalTickLabels ? verticalTickLabelMaxHeight : slotExtent,
    { rotation: sx.verticalTickLabels ? "anticlockwise" : undefined },
  );
}

// The labels of a lane's first and last members, in its slot order, each
// centred on its slot.
export function xTextAxisEndTickLabels(
  rc: RenderContext,
  members: DimensionMember[],
  sx: MergedXTextAxisStyle,
  verticalTickLabelMaxHeight: number,
  slotExtent: number,
  flush: FlushEnds,
): CategoryAxisReach[] {
  const labelAt = (ordinal: number) => {
    const member = members[ordinal];
    return member === undefined ? undefined : {
      position: ordinal + 0.5,
      halfExtent: measureXTextTickLabel(
        rc,
        member.label,
        sx,
        verticalTickLabelMaxHeight,
        slotExtent,
      ).dims.w() / 2,
    };
  };
  return endTickLabelReaches(flush, labelAt(0), labelAt(members.length - 1));
}

// The tick labels wrap at the slot extent the pane's lanes share. The axis's
// height, and whether its labels stand past its ticks, are measured from
// every member at the narrowest slot extent any pane draws: a pane showing a
// subset (under unbalanced membership) or a permutation (under a value sort)
// takes the height every pane takes and stands its labels where every pane
// does, so the panes' sub-charts align along the value axis, and a pane at
// wider slots never wraps taller.
export function measureXTextAxis(
  rc: RenderContext,
  innerRcd: RectCoordsDims,
  yAxisWidthInfo: YAxisWidthInfoBase,
  slotExtent: number,
  narrowestSlotExtent: number,
  indicatorMembers: DimensionMember[],
  axisStyle: MergedXTextAxisStyle,
  gridStyle: MergedGridStyle,
): XTextAxisMeasuredInfo {
  const sx = axisStyle;

  const yAxisWidthIncludingStroke =
    yAxisWidthInfo.widthIncludingYAxisStrokeWidth;

  const xAxisW = innerRcd.w() - yAxisWidthIncludingStroke;

  const verticalTickLabelMaxHeight = verticalTickLabelMaxHeightOf(
    innerRcd,
    sx,
  );

  const tickLabelDims = indicatorMembers.map((indicatorMember) =>
    measureXTextTickLabel(
      rc,
      indicatorMember.label,
      sx,
      verticalTickLabelMaxHeight,
      narrowestSlotExtent,
    ).dims
  );
  const tickLabelsPastTicks = tickLabelsStandPastTicks(
    sx.tickPosition,
    tickLabelDims.some((dims) => dims.w() > narrowestSlotExtent),
  );

  const heightIncludingXAxisStrokeWidth = measureXTextAxisHeight(
    sx,
    gridStyle,
    Math.max(0, ...tickLabelDims.map((dims) => dims.h())),
    tickLabelsPastTicks,
  );

  const xAxisRcd = innerRcd.getAdjusted((prev) => ({
    x: prev.x() + yAxisWidthIncludingStroke,
    y: prev.bottomY() - heightIncludingXAxisStrokeWidth,
    w: xAxisW,
    h: heightIncludingXAxisStrokeWidth,
  }));

  return {
    slotExtent,
    verticalTickLabelMaxHeight,
    tickLabelsPastTicks,
    xAxisRcd,
  };
}

function measureXTextAxisHeight(
  sx: MergedXTextAxisStyle,
  sg: MergedGridStyle,
  tickLabelHeight: number,
  tickLabelsPastTicks: boolean,
): number {
  return sg.axisStrokeWidth +
    ticksAndTickLabelsExtent(sx, tickLabelsPastTicks, tickLabelHeight);
}
