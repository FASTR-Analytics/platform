// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type { MeasuredText, RectCoordsDims } from "../../deps.ts";
import type { XAxisHeightInfoBase } from "../../types.ts";

export type XValueAxisHeightInfo = XAxisHeightInfoBase & {
  xAxisTickValues: number[][]; // indexed by i_lane — mirror of YValueAxisWidthInfo.yAxisTickValues (indexed by i_tier)
  tickLabelFormatter: (v: number) => string;
  maxTickLabelW: number;
  // Drawn as measured, so the label has the lines the axis's height counts.
  mAxisLabel: MeasuredText | undefined;
};

export type XValueAxisMeasuredInfo = {
  xAxisRcd: RectCoordsDims;
  xValueAxisHeightInfo: XValueAxisHeightInfo;
};
