// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type { CascadeArrowInfo, ReferenceLineInfo } from "../deps.ts";
import type {
  ResolvedCascadeArrow,
  ResolvedChartConnector,
  ResolvedReferenceLine,
  ResolvedScatterPoint,
  ResolvedSeries,
  ResolvedValue,
} from "./content_generation_types.ts";

// What a chart's content style functions and text formatters returned for
// each info, kept for one measure at one scale. A measure's probes and its
// draw resolve a sub-chart's content at the same infos wherever they agree on
// its drawn ranges, so each function is asked once for each info and the
// marks carry the info it was asked with. Each key names the info's
// sub-chart, its place there and the drawn ranges it holds, the one part of
// an info a layout decides.
export type ContentStyleMemo = {
  series: Map<string, ResolvedSeries>;
  values: Map<string, Pick<ResolvedValue, "info" | "point" | "bar">>;
  labelTexts: Map<string, string>;
  errorBars: Map<string, NonNullable<ResolvedValue["errorBar"]>>;
  connectors: Map<string, ResolvedChartConnector>;
  cascadeArrows: Map<
    string,
    Pick<ResolvedCascadeArrow, "style"> & {
      info: CascadeArrowInfo;
      text: string;
    }
  >;
  scatterPoints: Map<
    string,
    Pick<ResolvedScatterPoint, "info" | "style"> & { text: string }
  >;
  referenceLines: Map<
    string,
    Pick<ResolvedReferenceLine, "style"> & { info: ReferenceLineInfo }
  >;
};

export function createContentStyleMemo(): ContentStyleMemo {
  return {
    series: new Map(),
    values: new Map(),
    labelTexts: new Map(),
    errorBars: new Map(),
    connectors: new Map(),
    cascadeArrows: new Map(),
    scatterPoints: new Map(),
    referenceLines: new Map(),
  };
}

export function memoized<T>(
  resolved: Map<string, T>,
  key: string,
  resolve: () => T,
): T {
  const known = resolved.get(key);
  if (known !== undefined) {
    return known;
  }
  const value = resolve();
  resolved.set(key, value);
  return value;
}

export function infoKey(...parts: (string | number | undefined)[]): string {
  return parts.join("/");
}
