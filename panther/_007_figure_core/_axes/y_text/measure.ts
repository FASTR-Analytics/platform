// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type {
  DimensionMember,
  MergedGridStyle,
  MergedYTextAxisStyle,
  RectCoordsDims,
  RenderContext,
} from "../../deps.ts";
import { SIZING_SAMPLE } from "../../dimension_helpers.ts";
import {
  type CategoryAxisReach,
  endTickLabelReaches,
  type FlushEnds,
  tickLabelsStandPastTicks,
  ticksAndTickLabelsExtent,
} from "../slot_layout.ts";
import type { YTextAxisWidthInfo } from "./types.ts";

function measureYTextAxisWidth(
  sy: MergedYTextAxisStyle,
  sg: MergedGridStyle,
  tickLabelW: number,
  tickLabelsPastTicks: boolean,
  tierHeaderAndLabelGapWidth: number,
): number {
  return tierHeaderAndLabelGapWidth +
    ticksAndTickLabelsExtent(sy, tickLabelsPastTicks, tickLabelW) +
    sg.axisStrokeWidth;
}

// At the floor each slot is as tall as its tallest wrapped label, so no label
// crosses a tick.
export function estimateMinYTextAxisWidth(
  rc: RenderContext,
  sy: MergedYTextAxisStyle,
  sg: MergedGridStyle,
  tierHeaderAndLabelGapWidth: number,
): number {
  const sample = rc.mText(
    SIZING_SAMPLE.textTick,
    sy.text.yTextAxisTickLabels,
    Infinity,
  );
  return measureYTextAxisWidth(
    sy,
    sg,
    sample.dims.w(),
    tickLabelsStandPastTicks(sy.tickPosition, false),
    tierHeaderAndLabelGapWidth,
  );
}

// Whether the labels stand past the ticks is decided at `slotExtent`, the
// narrowest slot extent any pane's tiers take, which the axis's width helps
// decide.
export function measureYTextAxisWidthInfo(
  rc: RenderContext,
  indicatorMembers: DimensionMember[],
  sy: MergedYTextAxisStyle,
  sg: MergedGridStyle,
  innerRcd: RectCoordsDims,
  tierHeaderAndLabelGapWidth: number,
  slotExtent: number,
): YTextAxisWidthInfo {
  const maxWidth = innerRcd.w() * sy.maxTickLabelWidthFractionOfPane;
  const tickLabelDims = indicatorMembers.map((h) =>
    rc.mText(h.label, sy.text.yTextAxisTickLabels, maxWidth).dims
  );
  const maxTickLabelW = Math.max(0, ...tickLabelDims.map((dims) => dims.w()));
  const maxTickLabelH = Math.max(0, ...tickLabelDims.map((dims) => dims.h()));
  const tickLabelsPastTicks = tickLabelsStandPastTicks(
    sy.tickPosition,
    maxTickLabelH > slotExtent,
  );
  const widthIncludingYAxisStrokeWidth = measureYTextAxisWidth(
    sy,
    sg,
    maxTickLabelW,
    tickLabelsPastTicks,
    tierHeaderAndLabelGapWidth,
  );

  return {
    widthIncludingYAxisStrokeWidth,
    maxTickLabelW,
    maxTickLabelH,
    tickLabelsPastTicks,
    nIndicators: indicatorMembers.length,
  };
}

// The labels of a tier's first and last members, in its slot order, each
// wrapped at the axis's widest label and centred on its slot.
export function yTextAxisEndTickLabels(
  rc: RenderContext,
  members: DimensionMember[],
  sy: MergedYTextAxisStyle,
  maxTickLabelW: number,
  flush: FlushEnds,
): CategoryAxisReach[] {
  const labelAt = (ordinal: number) => {
    const member = members[ordinal];
    return member === undefined ? undefined : {
      position: ordinal + 0.5,
      halfExtent: rc.mText(
        member.label,
        sy.text.yTextAxisTickLabels,
        maxTickLabelW,
      ).dims.h() / 2,
    };
  };
  return endTickLabelReaches(flush, labelAt(0), labelAt(members.length - 1));
}
