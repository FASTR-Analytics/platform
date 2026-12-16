// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type { CustomStyleTextOptions, TextInfoOptions } from "./deps.ts";

// Canonical source of truth for all figure text style keys
export const FIGURE_TEXT_STYLE_KEYS = [
  "base",
  "title",
  "subtitle",
  "footnote",
  "xTextAxisTickLabels",
  "xPeriodAxisTickLabels",
  "xValueAxisTickLabels",
  "xValueAxisLabel",
  "yTextAxisTickLabels",
  "yValueAxisTickLabels",
  "yValueAxisLabel",
  "dataLabels",
  "subChartTexts",
  "legend",
  // Table
  "colHeaders",
  "rowHeaders",
  "colGroupHeaders",
  "rowGroupHeaders",
  "cells",
  // Charts
  "laneHeaders",
  "tierHeaders",
  "paneHeaders",
  // Pie (indicator-slot headers; read as mergedStyle.pie.text.indicatorHeaders)
  "indicatorHeaders",
  // Diagram
  "diagramBoxTitle",
  "diagramBoxSub",
  "diagramBoxLine",
  "diagramBadge",
  "diagramRegionLabel",
  "diagramConnectorLabel",
  "diagramText",
] as const;

// Extract the type from the const array
export type FigureTextStyleKey = (typeof FIGURE_TEXT_STYLE_KEYS)[number];

// Type for the text options object - base uses TextInfoOptions, others use CustomStyleTextOptions
export type FigureTextStyleOptions = {
  [K in FigureTextStyleKey]?: K extends "base" ? TextInfoOptions
    : CustomStyleTextOptions;
};
