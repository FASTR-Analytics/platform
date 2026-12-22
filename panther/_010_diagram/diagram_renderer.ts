// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { defineFigureRenderer } from "./deps.ts";
import type { Renderer } from "./deps.ts";
import type {
  DiagramInputsOf,
  EmbeddedFigureMeasure,
  MeasuredDiagramOf,
} from "./types.ts";
import { DiagramBuilderOf } from "./builder.ts";
import { diagramDataSource } from "./_internal/diagram.ts";
import { getDiagramIdealHeight, measureDiagram } from "./_internal/measure.ts";
import type { SceneFit, SceneSourceFactory } from "./_internal/measure.ts";

// The renderer of a diagram that embeds any figure `measureEmbedded` measures.
// The figure renderer, which measures every figure and so sits above this
// module, defines panther's.
export function defineDiagramRenderer<TFigure>(
  measureEmbedded: EmbeddedFigureMeasure<TFigure>,
): Renderer<
  DiagramInputsOf<DiagramBuilderOf<TFigure>>,
  MeasuredDiagramOf<DiagramBuilderOf<TFigure>>
> {
  return defineFigureRenderer<
    DiagramInputsOf<DiagramBuilderOf<TFigure>>,
    MeasuredDiagramOf<DiagramBuilderOf<TFigure>>
  >({
    figureType: "diagram",
    measure: (rc, bounds, inputs, scale) =>
      measureDiagram(
        rc,
        bounds,
        inputs,
        scale,
        sceneSourceOf(inputs),
        measureEmbedded,
      ),
    getIdealHeight: (rc, width, inputs) =>
      getDiagramIdealHeight(rc, width, inputs, sceneSourceOf(inputs)),
  });
}

function sceneSourceOf<TFigure>(
  inputs: DiagramInputsOf<DiagramBuilderOf<TFigure>>,
): SceneSourceFactory<TFigure> {
  return inputs.build !== undefined
    ? builderSource(inputs)
    : diagramDataSource(inputs.data, inputs.customNode);
}

// A built diagram's scene is built once, at scale 1, in the declared frame or
// at the content width at scale 1, and its frame is its narrowest width;
// shrinking never rebuilds it.
function builderSource<TFigure>(
  inputs: Extract<
    DiagramInputsOf<DiagramBuilderOf<TFigure>>,
    { build: unknown }
  >,
): SceneSourceFactory<TFigure> {
  return (rc, style, contentW) => {
    let built: SceneFit<TFigure> | undefined;
    return () => {
      if (built === undefined) {
        const builder = new DiagramBuilderOf<TFigure>(
          rc,
          style,
          contentW,
          inputs.frame,
        );
        inputs.build(builder);
        const scene = builder.scene();
        built = {
          scene,
          figures: builder.recordedFigures(),
          minW: scene.frame.w,
        };
      }
      return built;
    };
  };
}
