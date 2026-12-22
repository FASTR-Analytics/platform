// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { elementKey, isSubScene, RectCoordsDims } from "../deps.ts";
import type {
  FigureOverflowCause,
  PrimitiveItem,
  RenderContext,
  Scene,
  SceneElement,
  SubScene,
} from "../deps.ts";
import type { EmbeddedFigureMeasure } from "../types.ts";
import { elementSubScene } from "./element_sub_scene.ts";

// A diagram's scene with the figures it embeds recorded and not yet measured,
// since a figure is measured at the scale it is drawn at, and a built diagram's
// frame, and so its scale, is known only once it is built. `figures` is the
// inputs of each by its place in the scene, where a sub-scene of no elements
// stands for it (recordedFigure): by its place and not by that sub-scene, which
// is copied where the builder moves it or puts it under an item.
export type RecordedScene<TFigure> = {
  scene: Scene;
  figures: ReadonlyMap<number, TFigure>;
};

export function recordedFigure(
  rect: RectCoordsDims,
  o: { item?: PrimitiveItem; zIndex?: number; opacity?: number },
): SubScene {
  return elementSubScene(rect, "figure", [], o);
}

// The scene with each recorded figure measured into its sub-scene at `scale`,
// the cumulative scale the diagram draws it at, and held to `minFontSize`, the
// diagram's font floor; and the figures' overflow causes, each wrapped as an
// "element" cause under the key lowering gives its sub-scene. A figure at
// opacity 0 is measured, since a transition may fade it in, and names no cause,
// since it is not drawn.
export function measureRecordedFigures<TFigure>(
  rc: RenderContext,
  { scene, figures }: RecordedScene<TFigure>,
  scale: number,
  minFontSize: number,
  measureEmbedded: EmbeddedFigureMeasure<TFigure>,
): { scene: Scene; overflowCauses: ElementCause[] } {
  const measured = scene.elements.map((el, n): MeasuredElement => {
    const inputs = figures.get(n);
    if (inputs === undefined || !isSubScene(el)) {
      return { element: el, overflowCauses: [] };
    }
    const figure = measureEmbedded(
      rc,
      new RectCoordsDims(el.scene.frame),
      inputs,
      scale,
      minFontSize,
    );
    const key = elementKey(el, n);
    const element = el.item === undefined ? { key } : { key, item: el.item };
    return {
      element: { ...el, scene: figure.scene },
      overflowCauses: el.opacity === 0
        ? []
        : figure.overflowCauses.map((cause) => ({
          where: "element",
          element,
          cause,
        })),
    };
  });
  return {
    scene: { ...scene, elements: measured.map((m) => m.element) },
    overflowCauses: measured.flatMap((m) => m.overflowCauses),
  };
}

type ElementCause = Extract<FigureOverflowCause, { where: "element" }>;

type MeasuredElement = {
  element: SceneElement;
  overflowCauses: ElementCause[];
};
