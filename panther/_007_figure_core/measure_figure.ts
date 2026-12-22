// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  CustomFigureStyle,
  type MembersAlongAxis,
  RectCoordsDims,
  type RenderContext,
  runFitSearch,
  type SceneElement,
  translatePrimitive,
} from "./deps.ts";
import type { LegendInput } from "./_legend/scale_legend_types.ts";
import type { LegendSeries } from "./_legend/types.ts";
import { generateFigureTextPrimitives } from "./_surrounds/generate_figure_text_primitives.ts";
import { generateSurroundsLegendPrimitive } from "./_surrounds/generate_surrounds_legend_primitive.ts";
import { measureSurrounds } from "./_surrounds/measure_surrounds.ts";
import { resolveFigureAutofitOptions } from "./autofit.ts";
import { buildFigureScene, getBodyPlacement } from "./figure_scene.ts";
import { generateAnnotationPrimitives } from "./generate_annotation_primitives.ts";
import type { BodyOverflowCause, MeasuredFigureBase } from "./measure_types.ts";
import type { FigureInputsBase } from "./types.ts";

// What a renderer gives a figure: the sizes the fit search reads, each with the
// surrounds and the legend counted in, the legend, and the body laid out at the
// scale the search settles on.
export type FigureBody = {
  // The style's base font size at scale 1, which the legibility floor reads.
  baseFontSize: number;
  // The figure's minimum width at a scale, and its height at that scale at the
  // bounds' width.
  sizeAtScale: (scale: number) => { minWidth: number; idealHeight: number };
  // The same in a rect of another width, with the members it lays end to end
  // along each axis, for the floor's causes.
  sizeInWidth: (
    scale: number,
    width: number,
  ) => {
    minWidth: number;
    idealHeight: number;
    membersAlong?: Partial<Record<"height" | "width", MembersAlongAxis>>;
  };
  // The natural height the fit report names, where it is not sizeAtScale(1)'s.
  naturalH?: number;
  // The legend, and the series its entries stand for, whose swatches carry the
  // marks' radius and stroke width at the fit scale.
  legend: LegendInput | undefined;
  legendSeries: (fitScale: number) => LegendSeries | undefined;
  // The body laid out at a fit scale in the rect the surrounds leave, whose
  // corner is the origin of the body sub-scene's DU, and the causes of what it
  // lays out that does not fit its place.
  layout: (
    fitScale: number,
    bodyRcd: RectCoordsDims,
  ) => { elements: SceneElement[]; overflowCauses: BodyOverflowCause[] };
};

export function measureFigure<TInputs extends FigureInputsBase>(
  rc: RenderContext,
  bounds: RectCoordsDims,
  inputs: TInputs,
  scale: number,
  body: FigureBody,
): MeasuredFigureBase<TInputs> {
  return runFitSearch(
    bounds.w(),
    bounds.h(),
    {
      ...resolveFigureAutofitOptions(inputs.autofit),
      baseFontSize: body.baseFontSize * scale,
    },
    body.sizeAtScale,
    body.sizeInWidth,
    (fitScale) => layoutFigure(rc, bounds, inputs, body, fitScale),
    body.naturalH,
  );
}

function layoutFigure<TInputs extends FigureInputsBase>(
  rc: RenderContext,
  bounds: RectCoordsDims,
  inputs: TInputs,
  body: FigureBody,
  fitScale: number,
): Omit<MeasuredFigureBase<TInputs>, "fitReport" | "floorOverflowCauses"> {
  const measuredSurrounds = measureSurrounds(
    rc,
    new RectCoordsDims([0, 0, bounds.w(), bounds.h()]),
    new CustomFigureStyle(inputs.style, fitScale, inputs.autofitSurrounds),
    inputs.title,
    inputs.subtitle,
    inputs.footnote,
    body.legend,
    body.legendSeries(fitScale),
  );
  const { frame, affine, bodyRcd } = getBodyPlacement(measuredSurrounds);
  const { elements, overflowCauses } = body.layout(fitScale, bodyRcd);
  const legend = generateSurroundsLegendPrimitive(measuredSurrounds);
  const bodyAndLegend = legend === undefined ? elements : [
    ...elements,
    translatePrimitive(legend, -affine.origin.x, -affine.origin.y),
  ];
  const annotationRects = inputs.annotations === undefined
    ? []
    : generateAnnotationPrimitives(
      rc,
      inputs.annotations,
      { frame, elements: bodyAndLegend },
      fitScale,
    );
  return {
    inputs,
    bounds,
    scene: buildFigureScene(measuredSurrounds, [
      {
        kind: "sub-scene",
        scene: { frame, elements: [...bodyAndLegend, ...annotationRects] },
        affine,
      },
      ...generateFigureTextPrimitives(measuredSurrounds),
    ]),
    bodyOverflowCauses: overflowCauses,
    measuredSurrounds,
  };
}
