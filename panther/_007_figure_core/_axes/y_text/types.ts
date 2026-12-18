// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type { YAxisWidthInfoBase } from "../../types.ts";

export type YTextAxisWidthInfo = YAxisWidthInfoBase & {
  maxTickLabelW: number;
  maxTickLabelH: number;
  tickLabelsPastTicks: boolean;
  nIndicators: number;
};
