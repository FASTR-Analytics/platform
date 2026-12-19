// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  assertNever,
  Dimensions,
  type MeasuredText,
  type MergedScaleLegendStyle,
  type RenderContext,
} from "../deps.ts";
import type {
  ConcreteScaleLegendConfig,
  ScaleLegendGradientConfig,
  ScaleLegendSteppedConfig,
} from "./scale_legend_types.ts";

export type MeasuredScaleLegendGradient = {
  type: "gradient";
  dimensions: Dimensions;
  config: ScaleLegendGradientConfig;
  barWidth: number;
  leftOverhang: number;
  tickMeasurements: MeasuredText[];
  noDataMeasurement?: MeasuredText;
  s: MergedScaleLegendStyle;
};

export type MeasuredScaleLegendStepped = {
  type: "stepped";
  dimensions: Dimensions;
  config: ScaleLegendSteppedConfig;
  totalBlocksWidth: number;
  leftOverhang: number;
  labelMeasurements: MeasuredText[];
  noDataMeasurement?: MeasuredText;
  s: MergedScaleLegendStyle;
};

export type MeasuredScaleLegend =
  | MeasuredScaleLegendGradient
  | MeasuredScaleLegendStepped;

export function measureScaleLegend(
  rc: RenderContext,
  config: ConcreteScaleLegendConfig,
  s: MergedScaleLegendStyle,
  availableWidth?: number,
): MeasuredScaleLegend {
  if (config.type === "gradient") {
    return measureGradient(rc, config, s, availableWidth);
  }
  return measureStepped(rc, config, s, availableWidth);
}

// The width a scale legend takes with its bar, or its blocks, the narrowest
// its labels fit beneath, which a bottom scale legend's figure holds at its
// floor.
export function measureNarrowestScaleLegendWidth(
  rc: RenderContext,
  config: ConcreteScaleLegendConfig,
  s: MergedScaleLegendStyle,
): number {
  const parts = measureWidthParts(rc, config, s);
  return widthWithBar(parts, parts.narrowestBarWidth);
}

// A scale legend's width is its bar's, or its blocks', and what stands beside
// it: the overhang of its first and last labels past the bar's ends and the
// no-data part, its gap, its swatch and its label.
type ScaleLegendWidthParts = {
  labelMeasurements: MeasuredText[];
  maxLabelH: number;
  leftOverhang: number;
  rightOverhang: number;
  noDataMeasurement: MeasuredText | undefined;
  noDataWidth: number;
  narrowestBarWidth: number;
};

function formatLabel(
  value: number,
  formatter: ((value: number) => string) | undefined,
): string {
  if (formatter) return formatter(value);
  return String(value);
}

function measureGradient(
  rc: RenderContext,
  config: ScaleLegendGradientConfig,
  s: MergedScaleLegendStyle,
  availableWidth?: number,
): MeasuredScaleLegendGradient {
  const parts = measureWidthParts(rc, config, s);
  const barWidth = barWidthIn(
    parts,
    Math.max(parts.narrowestBarWidth, s.minBarWidth),
    availableWidth,
  );
  return {
    type: "gradient",
    dimensions: new Dimensions({
      w: widthWithBar(parts, barWidth),
      h: s.barHeight + s.tickLength + s.labelGap + parts.maxLabelH,
    }),
    config,
    barWidth,
    leftOverhang: parts.leftOverhang,
    tickMeasurements: parts.labelMeasurements,
    noDataMeasurement: parts.noDataMeasurement,
    s,
  };
}

function measureStepped(
  rc: RenderContext,
  config: ScaleLegendSteppedConfig,
  s: MergedScaleLegendStyle,
  availableWidth?: number,
): MeasuredScaleLegendStepped {
  const parts = measureWidthParts(rc, config, s);
  const totalBlocksWidth = barWidthIn(
    parts,
    parts.narrowestBarWidth,
    availableWidth,
  );
  return {
    type: "stepped",
    dimensions: new Dimensions({
      w: widthWithBar(parts, totalBlocksWidth),
      h: s.barHeight + s.labelGap + parts.maxLabelH,
    }),
    config,
    totalBlocksWidth,
    leftOverhang: parts.leftOverhang,
    labelMeasurements: parts.labelMeasurements,
    noDataMeasurement: parts.noDataMeasurement,
    s,
  };
}

function measureWidthParts(
  rc: RenderContext,
  config: ConcreteScaleLegendConfig,
  s: MergedScaleLegendStyle,
): ScaleLegendWidthParts {
  const labelMeasurements = labelValuesOf(config).map((value) =>
    rc.mText(
      formatLabel(value, config.labelFormatter),
      s.text,
      Number.POSITIVE_INFINITY,
    )
  );
  const noDataMeasurement = config.noData
    ? rc.mText(config.noData.label, s.text, Number.POSITIVE_INFINITY)
    : undefined;
  return {
    labelMeasurements,
    maxLabelH: Math.max(0, ...labelMeasurements.map((m) => m.dims.h())),
    leftOverhang: (labelMeasurements.at(0)?.dims.w() ?? 0) / 2,
    rightOverhang: (labelMeasurements.at(-1)?.dims.w() ?? 0) / 2,
    noDataMeasurement,
    noDataWidth: noDataMeasurement === undefined
      ? 0
      : s.noDataGap + s.noDataSwatchWidth + s.labelGap +
        noDataMeasurement.dims.w(),
    narrowestBarWidth: narrowestBarWidth(
      config,
      Math.max(0, ...labelMeasurements.map((m) => m.dims.w())),
      s,
    ),
  };
}

function labelValuesOf(config: ConcreteScaleLegendConfig): number[] {
  switch (config.type) {
    case "gradient":
      return config.ticks;
    case "stepped":
      return config.steps.flatMap((step, i) =>
        i > 0 && config.steps[i - 1].max === step.min
          ? [step.max]
          : [step.min, step.max]
      );
    default:
      return assertNever(config);
  }
}

// Every two neighbouring labels stand at least the widest label and the label
// gap apart.
function narrowestBarWidth(
  config: ConcreteScaleLegendConfig,
  maxLabelW: number,
  s: MergedScaleLegendStyle,
): number {
  const labelSpacing = maxLabelW + s.labelGap;
  switch (config.type) {
    case "gradient":
      return Math.max(0, (config.ticks.length - 1) * labelSpacing);
    case "stepped":
      return Math.max(
        0,
        config.steps.length * labelSpacing +
          (config.steps.length - 1) * s.blockGap,
      );
    default:
      return assertNever(config);
  }
}

// The overhangs and the no-data part come off the room first, so a legend
// whose bar is capped is its room's width wherever the room leaves the bar
// any.
function barWidthIn(
  parts: ScaleLegendWidthParts,
  naturalBarWidth: number,
  availableWidth: number | undefined,
): number {
  if (availableWidth === undefined) {
    return naturalBarWidth;
  }
  return Math.min(
    Math.max(
      0,
      availableWidth - parts.leftOverhang - parts.rightOverhang -
        parts.noDataWidth,
    ),
    naturalBarWidth,
  );
}

function widthWithBar(parts: ScaleLegendWidthParts, barWidth: number): number {
  return parts.leftOverhang + barWidth + parts.rightOverhang +
    parts.noDataWidth;
}
