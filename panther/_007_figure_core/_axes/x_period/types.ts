// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type { MeasuredText, RectCoordsDims } from "../../deps.ts";

// A period axis's tick label, naming the period `periodId` or the year it
// starts, centred on the place `position` slots from the axis's start.
export type PeriodAxisTickLabel = {
  periodId: number;
  position: number;
  mText: MeasuredText;
};

export type XPeriodAxisMeasuredInfo = {
  xAxisRcd: RectCoordsDims;
  // The slot edges its ticks stand at, each a count of slots from its start:
  // its two ends and its year boundaries, or, where a year is narrower than
  // the least gap between two tick labels, its labelled years' starts.
  tickSlotEdges: number[];
  // The year boundaries at which its labelled years start, each a count of
  // slots from its start.
  labelledYearBoundaries: number[];
  // Its months or its quarters, where it labels them: every `step`th from its
  // year's first, each centred on its slot in a row above its years.
  labelledSmallPeriods:
    | { step: number; labels: PeriodAxisTickLabel[] }
    | undefined;
  // Its years: under its months or quarters each centred under its year's
  // first labelled one, and alone each centred in the part of its year on the
  // axis.
  yearLabels: PeriodAxisTickLabel[];
  // Decided where its height is measured, so it draws its labels at the
  // distance its strip holds.
  tickLabelsPastTicks: boolean;
};
