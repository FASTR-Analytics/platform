// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { z } from "./deps.ts";
import type {
  AnnotationRectStyle,
  ChartOHInputs,
  ChartOVInputs,
  CustomFigureStyleOptions,
  DiagramBuilder,
  DiagramCustomNode,
  DiagramData,
  DiagramInputs,
  FigureAnnotation,
  FigureAutofitOptions,
  FigureInputs,
  LegendEntry,
  LegendInput,
  MapData,
  MapInputs,
  PieInputs,
  PointType,
  ScaleLegendConfig,
  ScatterInputs,
  TableInputs,
  TimeseriesInputs,
} from "./deps.ts";
import {
  type Conforms,
  type ConformsExactly,
  zAnyPresentObject,
} from "./shared.ts";
import { zColorKeyOrString } from "./leaves.ts";
import { zChartOHData } from "./chartoh.ts";
import { zChartOVData } from "./chartov.ts";
import { zPieData } from "./pie.ts";
import { zScatterData } from "./scatter.ts";
import { zTableData } from "./table.ts";
import { zTimeseriesData } from "./timeseries.ts";

// Function leaves never survive JSON storage (stringify drops them); they are
// accepted here for in-memory inputs.
const zLabelFormatter = z.custom<(value: number) => string>(
  (v) => typeof v === "function",
);

const zLegendNoData = z.object({
  color: zColorKeyOrString,
  label: z.string(),
});

const zLegendEntry = z.object({
  id: z.string().optional(),
  label: z.string(),
  color: zColorKeyOrString,
  pointStyle: z
    .custom<PointType | "as-block" | "as-line">((v) => typeof v === "string")
    .optional(),
  lineDash: z.enum(["solid", "dashed"]).optional(),
  lineStrokeWidthScaleFactor: z.number().optional(),
});
const _zLegendEntryConforms: Conforms<
  z.infer<typeof zLegendEntry>,
  LegendEntry
> = true;

const zScaleLegendDomain = z.object({ min: z.number(), max: z.number() });

const zScaleLegendConfig = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("gradient"),
    stops: z.array(z.object({ value: z.number(), color: zColorKeyOrString })),
    ticks: z.array(z.number()),
    labelFormatter: zLabelFormatter.optional(),
    noData: zLegendNoData.optional(),
  }),
  z.object({
    type: z.literal("stepped"),
    steps: z.array(
      z.object({ min: z.number(), max: z.number(), color: zColorKeyOrString }),
    ),
    labelFormatter: zLabelFormatter.optional(),
    noData: zLegendNoData.optional(),
  }),
  z.object({
    type: z.literal("gradient-auto"),
    nTicks: z.number().optional(),
    domain: zScaleLegendDomain.optional(),
    format: z.enum(["number", "percent"]).optional(),
    labelFormatter: zLabelFormatter.optional(),
    noData: zLegendNoData.optional(),
  }),
  z.object({
    type: z.literal("stepped-auto"),
    nSteps: z.number(),
    domain: zScaleLegendDomain.optional(),
    format: z.enum(["number", "percent"]).optional(),
    labelFormatter: zLabelFormatter.optional(),
    noData: zLegendNoData.optional(),
  }),
]);
const _zScaleLegendConfigConforms: Conforms<
  z.infer<typeof zScaleLegendConfig>,
  ScaleLegendConfig
> = true;

export const zLegendInput: z.ZodType<LegendInput> = z.union([
  z.array(zLegendEntry),
  z.array(z.string()),
  zScaleLegendConfig,
]);

const zFigureAutofitOptions = z.object({
  minScale: z.number().optional(),
  maxScale: z.number().optional(),
  minFontSize: z.number().optional(),
});
const _zFigureAutofitOptionsConforms: ConformsExactly<
  z.infer<typeof zFigureAutofitOptions>,
  FigureAutofitOptions
> = true;

const zFigureAnnotation = z.object({
  group: z.string(),
  // rect is pure style (colors/padding/text style) — present-and-object only.
  rect: z
    .custom<AnnotationRectStyle>((v) => typeof v === "object" && v !== null)
    .optional(),
});
const _zFigureAnnotationConforms: Conforms<
  z.infer<typeof zFigureAnnotation>,
  FigureAnnotation
> = true;

// FigureInputsBase fields, shared by every member below. `style` is the one
// deliberately opaque prop: it is the custom→global→default merge surface
// (function-valued, huge, highest churn), and consumers strip it before
// storage — there is nothing stored to validate.
const figureInputsBaseFields = {
  title: z.string().optional(),
  subtitle: z.string().optional(),
  footnote: z.union([z.string(), z.array(z.string())]).optional(),
  legend: zLegendInput.optional(),
  style: z
    .custom<CustomFigureStyleOptions>((v) =>
      typeof v === "object" && v !== null
    )
    .optional(),
  autofit: z.union([z.boolean(), zFigureAutofitOptions]).optional(),
  autofitSurrounds: z.boolean().optional(),
  annotations: z.array(zFigureAnnotation).optional(),
};

export const zTableInputs = z.object({
  ...figureInputsBaseFields,
  figureType: z.literal("table"),
  data: zTableData,
  columnWidths: z
    .union([
      z.literal("equal"),
      z.array(z.union([z.number().nonnegative(), z.literal("auto")])),
    ])
    .optional(),
});
const _zTableInputsConforms: Conforms<
  z.infer<typeof zTableInputs>,
  TableInputs
> = true;

export const zChartOVInputs = z.object({
  ...figureInputsBaseFields,
  figureType: z.literal("chart-ov").describe(
    "A chart whose indicators run along the x axis and whose values run up the y axis",
  ),
  data: zChartOVData,
});
const _zChartOVInputsConforms: Conforms<
  z.infer<typeof zChartOVInputs>,
  ChartOVInputs
> = true;

export const zChartOHInputs = z.object({
  ...figureInputsBaseFields,
  figureType: z.literal("chart-oh").describe(
    "A chart whose indicators run down the y axis and whose values run along the x axis",
  ),
  data: zChartOHData,
});
const _zChartOHInputsConforms: Conforms<
  z.infer<typeof zChartOHInputs>,
  ChartOHInputs
> = true;

export const zTimeseriesInputs = z.object({
  ...figureInputsBaseFields,
  figureType: z.literal("timeseries"),
  data: zTimeseriesData,
});
const _zTimeseriesInputsConforms: Conforms<
  z.infer<typeof zTimeseriesInputs>,
  TimeseriesInputs
> = true;

export const zMapInputs = z.object({
  ...figureInputsBaseFields,
  figureType: z.literal("map"),
  data: zAnyPresentObject<MapData>(),
});
const _zMapInputsConforms: Conforms<z.infer<typeof zMapInputs>, MapInputs> =
  true;

export const zPieInputs = z.object({
  ...figureInputsBaseFields,
  figureType: z.literal("pie"),
  data: zPieData,
});
const _zPieInputsConforms: Conforms<z.infer<typeof zPieInputs>, PieInputs> =
  true;

export const zScatterInputs = z.object({
  ...figureInputsBaseFields,
  figureType: z.literal("scatter").describe(
    "A chart of points placed by two values, the x value across and the y value up",
  ),
  data: zScatterData,
});
const _zScatterInputsConforms: Conforms<
  z.infer<typeof zScatterInputs>,
  ScatterInputs
> = true;

// A diagram's build is code (cf. zLabelFormatter): accepted for in-memory
// inputs, never survives JSON storage.
const zDiagramBuild = z.custom<(s: DiagramBuilder) => void>(
  (v) => typeof v === "function",
);

const zDiagramBuildInputs = z.object({
  ...figureInputsBaseFields,
  figureType: z.literal("diagram"),
  frame: z.object({ w: z.number(), h: z.number().optional() }).optional(),
  build: zDiagramBuild,
  data: z.never().optional(),
  customNode: z.never().optional(),
});

// A custom node is functions, its `figure` optional (cf. zLabelFormatter):
// accepted for in-memory inputs, never survives JSON storage.
const zDiagramCustomNode = z.custom<DiagramCustomNode<FigureInputs>>(
  (v) => {
    if (typeof v !== "object" || v === null) {
      return false;
    }
    const { measure, draw, figure } = v as Record<string, unknown>;
    return typeof measure === "function" && typeof draw === "function" &&
      (figure === undefined || typeof figure === "function");
  },
);

const zDiagramDataInputs = z.object({
  ...figureInputsBaseFields,
  figureType: z.literal("diagram"),
  data: zAnyPresentObject<DiagramData>(),
  customNode: zDiagramCustomNode.optional(),
  build: z.never().optional(),
  frame: z.never().optional(),
});

// The two forms share one tag, which zod refuses in one discriminated union,
// so a diagram is either form by which of `build` and `data` it holds; each
// form refuses the other's keys, which it would otherwise strip, parsing a
// diagram that holds both as built and dropping its data.
export const zDiagramInputs = z.union([
  zDiagramBuildInputs,
  zDiagramDataInputs,
]);
const _zDiagramInputsConforms: Conforms<
  z.infer<typeof zDiagramInputs>,
  DiagramInputs
> = true;

// The full FigureInputs union: surrounds and data validated, style opaque.
// zod refuses a union as a member of a discriminated union, so the seven
// figures with one form each are discriminated on figureType and the diagram
// stands beside them. The map and diagram `data` members are deliberately
// unvalidated: map has no production drift history (and map geoData is
// stripped before storage), and no consumer stores diagram blobs. A deep
// zDiagramData is warranted only when a consumer persists diagram figures.
export const zFigureInputs: z.ZodType<FigureInputs> = z.union([
  z.discriminatedUnion("figureType", [
    zTableInputs,
    zChartOVInputs,
    zChartOHInputs,
    zTimeseriesInputs,
    zMapInputs,
    zPieInputs,
    zScatterInputs,
  ]),
  zDiagramInputs,
]);

export function isValidFigureInputs(x: unknown): boolean {
  return zFigureInputs.safeParse(x).success;
}
