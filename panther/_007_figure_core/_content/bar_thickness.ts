// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { isOverflow, type MergedContentStyle } from "../deps.ts";

export type BarThicknessStyle = Pick<
  MergedContentStyle["bars"],
  | "stacking"
  | "barGroupThicknessFractionOfSlot"
  | "barThicknessFractionOfSeriesOuterThickness"
  | "maxBarThickness"
>;

export function computeBarThicknesses(
  slotExtent: number,
  nBarSerieses: number,
  bars: BarThicknessStyle,
): {
  barGroupThickness: number;
  seriesOuterThickness: number;
  barThickness: number;
} {
  const barGroupThickness = slotExtent * bars.barGroupThicknessFractionOfSlot;
  const seriesOuterThickness = bars.stacking === "none"
    ? barGroupThickness / nBarSerieses
    : barGroupThickness;
  const barThickness = Math.min(
    seriesOuterThickness * bars.barThicknessFractionOfSeriesOuterThickness,
    bars.maxBarThickness,
  );
  return { barGroupThickness, seriesOuterThickness, barThickness };
}

// The slot extent at which computeBarThicknesses gives a bar `barThickness`
// thick: none where no slot extent does, a bar thicker than maxBarThickness or
// fractions that give no bar any thickness.
export function slotExtentHoldingBarThickness(
  barThickness: number,
  nBarSerieses: number,
  bars: BarThicknessStyle,
): number | undefined {
  const barFractionOfSlot = bars.barGroupThicknessFractionOfSlot *
    bars.barThicknessFractionOfSeriesOuterThickness;
  if (
    barFractionOfSlot <= 0 || isOverflow(barThickness, bars.maxBarThickness)
  ) {
    return undefined;
  }
  return barThickness * (bars.stacking === "none" ? nBarSerieses : 1) /
    barFractionOfSlot;
}

// A bar's centre along the category axis from its slot's centre, in slot
// extents: the centre of its series' part of the bar group
// computeBarThicknesses divides, whatever the bar's own thickness.
export function barCenterOffsetInSlotExtents(
  positionInBarGroup: number,
  nBarSerieses: number,
  bars: Pick<
    MergedContentStyle["bars"],
    "stacking" | "barGroupThicknessFractionOfSlot"
  >,
): number {
  return bars.stacking === "none"
    ? bars.barGroupThicknessFractionOfSlot *
      ((positionInBarGroup + 0.5) / nBarSerieses - 0.5)
    : 0;
}
