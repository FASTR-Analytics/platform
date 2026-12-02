// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type {
  ChartOVOrOHJsonConfigCore,
  ChartOVOrOHTransformSpec,
} from "./chart_ov_or_oh_transform.ts";
import { getTierOrLaneKey } from "./common_data_transform.ts";
import {
  type DataConfigIssue,
  getEverySeriesOnSecondValueAxisIssues,
  getNoRowsIssues,
  getProportionalConflictIssues,
  getValuePropDataConfigIssues,
} from "./data_config_issues.ts";
import type { JsonArray } from "./deps.ts";
import { getReadRowsCheck, type ReadRowsCheck } from "./unpivot.ts";

export function getChartOVOrOHDataConfigIssues(
  jsonArray: JsonArray,
  cfg: ChartOVOrOHJsonConfigCore,
  spec: ChartOVOrOHTransformSpec,
): DataConfigIssue[] {
  return getChartOVOrOHReadRowsCheck(jsonArray, cfg, spec).issues;
}

export function getChartOVOrOHReadRowsCheck(
  jsonArray: JsonArray,
  cfg: ChartOVOrOHJsonConfigCore,
  spec: ChartOVOrOHTransformSpec,
): ReadRowsCheck {
  const dimensionProps = {
    indicatorProp: cfg.indicatorProp,
    seriesProp: cfg.seriesProp,
    laneProp: cfg.laneProp,
    tierProp: cfg.tierProp,
    paneProp: cfg.paneProp,
  };
  return getReadRowsCheck(jsonArray, cfg.unpivot, (read) => [
    ...getNoRowsIssues(read.rows),
    ...getValuePropDataConfigIssues(
      read,
      {
        valueProp: cfg.valueProp,
        dimensionProps,
        uncertainty: cfg.uncertainty,
      },
      () => true,
    ),
    ...getProportionalConflictIssues(
      cfg.proportional,
      getTierOrLaneKey(spec.tierOrLaneDimension),
    ),
    ...getEverySeriesOnSecondValueAxisIssues(
      read.rows,
      cfg.seriesProp,
      cfg.secondValueAxis,
    ),
  ]);
}
