// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { defineFigureRenderer } from "./deps.ts";
import type {
  RectCoordsDims,
  RenderContext,
  Scene,
  SizeConstraints,
} from "./deps.ts";
import type { DiagramInputs, MeasuredDiagram } from "./types.ts";
import { DiagramBuilder } from "./builder.ts";
import { diagramDataSource } from "./_internal/diagram.ts";
import { getDiagramIdealHeight, measureDiagram } from "./_internal/measure.ts";
import type { SceneSourceFactory } from "./_internal/measure.ts";

export const DiagramRenderer = defineFigureRenderer({
  figureType: "diagram",
  measure,
  getIdealHeight,
});

function measure(
  rc: RenderContext,
  bounds: RectCoordsDims,
  inputs: DiagramInputs,
): MeasuredDiagram {
  return measureDiagram(rc, bounds, inputs, sceneSourceOf(inputs));
}

function getIdealHeight(
  rc: RenderContext,
  width: number,
  inputs: DiagramInputs,
): SizeConstraints {
  return getDiagramIdealHeight(rc, width, inputs, sceneSourceOf(inputs));
}

function sceneSourceOf(inputs: DiagramInputs): SceneSourceFactory {
  return inputs.build !== undefined
    ? builderSource(inputs)
    : diagramDataSource(inputs.data, inputs.customNode);
}

// A built diagram's scene is built once, at scale 1, in the declared frame or
// at the content width at scale 1, and its frame is its narrowest width;
// shrinking never rebuilds it.
function builderSource(
  inputs: Extract<DiagramInputs, { build: unknown }>,
): SceneSourceFactory {
  return (rc, style, contentW) => {
    let built: { scene: Scene; minW: number } | undefined;
    return () => {
      if (built === undefined) {
        const builder = new DiagramBuilder(rc, style, contentW, inputs.frame);
        inputs.build(builder);
        const scene = builder.scene();
        built = { scene, minW: scene.frame.w };
      }
      return built;
    };
  };
}
