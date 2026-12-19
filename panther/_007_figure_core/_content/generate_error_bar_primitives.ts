// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  type ChartErrorBarPrimitive,
  type ChartValueInfo,
  type Primitive,
  type PrimitiveItem,
  Z_INDEX,
} from "../deps.ts";
import type {
  ContentGenerationContext,
  SubChartContent,
} from "./content_generation_types.ts";
import {
  catCenterOfRect,
  catCoord,
  catExtentOfRect,
  makeErrorBarPrimitive,
  valueCoord,
} from "./orientation_helpers.ts";

type Anchor = {
  value: ChartValueInfo;
  item: PrimitiveItem | undefined;
  categoryCenter: number;
  markExtent: number;
  zIndex: number;
};

// One error bar per cell, anchored on the bar when one is drawn (cap sized
// from the bar thickness), else on the point (cap sized from its diameter).
// Bars and points share the value coordinate, so the anchor only decides the
// cap and the z-order.
export function generateErrorBarPrimitives(
  marks: Primitive[],
  content: SubChartContent,
  ctx: ContentGenerationContext,
): ChartErrorBarPrimitive[] {
  const ub = ctx.mappedUncertaintyUb;
  const lb = ctx.mappedUncertaintyLb;
  if (!ub || !lb) {
    return [];
  }
  const orientation = ctx.orientation;
  const { i_pane, i_tier, i_lane } = ctx.subChart;
  const anchors = new Map<string, Anchor>();
  const valueKey = (info: ChartValueInfo) => `${info.i_series}-${info.i_value}`;
  for (const p of marks) {
    if (p.type === "chart-bar") {
      anchors.set(valueKey(p.meta.value), {
        value: p.meta.value,
        item: p.item,
        categoryCenter: catCenterOfRect(p.rcd, orientation),
        markExtent: catExtentOfRect(p.rcd, orientation),
        zIndex: Z_INDEX.CONTENT_BAR + 1,
      });
    } else if (
      p.type === "chart-data-point" && !anchors.has(valueKey(p.meta.value))
    ) {
      anchors.set(valueKey(p.meta.value), {
        value: p.meta.value,
        item: p.item,
        categoryCenter: catCoord(p.coords, orientation),
        markExtent: p.style.radius * 2,
        zIndex: Z_INDEX.CONTENT_POINT - 1,
      });
    }
  }

  const primitives: ChartErrorBarPrimitive[] = [];
  for (const a of anchors.values()) {
    const ebStyle = content.resolvedValues[a.value.i_series][a.value.i_value]
      ?.errorBar;
    if (!ebStyle?.show) {
      continue;
    }
    const ubMapped = ub[a.value.i_series]?.[a.value.i_value];
    const lbMapped = lb[a.value.i_series]?.[a.value.i_value];
    if (!ubMapped || !lbMapped) {
      continue;
    }
    primitives.push(makeErrorBarPrimitive({
      key:
        `errorbar-${i_pane}-${i_tier}-${i_lane}-${a.value.i_series}-${a.value.i_value}`,
      item: a.item,
      meta: { value: a.value },
      categoryCenter: a.categoryCenter,
      valueUb: valueCoord(ubMapped.coords, orientation),
      valueLb: valueCoord(lbMapped.coords, orientation),
      capExtent: a.markExtent * ebStyle.capWidthFractionOfMark,
      strokeColor: ebStyle.strokeColor,
      strokeWidth: ebStyle.strokeWidth,
      zIndex: a.zIndex,
      orientation,
      plotAreaRcd: ctx.subChart.plotAreaRcd,
    }));
  }
  return primitives;
}
