// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { boxHeightAt } from "../deps.ts";
import type {
  MergedDiagramStyle,
  RenderContext,
  TextInfoUnkeyed,
} from "../deps.ts";
import type {
  DiagramCustomNode,
  DiagramData,
  DiagramGeometry,
} from "../types.ts";
import { buildDiagramBundle } from "./bundle.ts";
import { diagramScene } from "./adapter.ts";
import { minEndSegmentOf } from "./geometry.ts";
import type { SceneFit } from "./measure.ts";
import { createNodeMeasurer } from "./measure_node.ts";
import type { RecordedScene } from "./recorded_scene.ts";
import { resolveConnectors, resolveNodes, resolveTexts } from "./resolve.ts";
import { bracketSideFor, headSideFor, placeDiagram } from "../placer.ts";
import type { LayersMeasure, PlacerMeasure, PlacerSpacing } from "../placer.ts";
import { alignDiagram } from "../aligned.ts";
import type { AlignedMeasure } from "../aligned.ts";

export type DiagramDataFit<TFigure> = SceneFit<TFigure> & {
  geometry: DiagramGeometry;
};
export type DiagramDataSource<TFigure> = (
  fitW: number,
) => DiagramDataFit<TFigure>;

// The scene source for a diagram's data: the placer, and the aligned layout
// left to right, lay out once, at their natural extent; the engine, and the
// aligned layout top to bottom, lay out at every fit width they are asked
// for, down to their floor.
export function diagramDataSource<TFigure>(
  data: DiagramData,
  customNode: DiagramCustomNode<TFigure> | undefined,
): (rc: RenderContext, s: MergedDiagramStyle) => DiagramDataSource<TFigure> {
  return (rc, s) => {
    const layout = data.layout;
    const texts = resolveTexts(data, s);
    if (layout.kind === "layered") {
      const bundle = buildDiagramBundle(rc, data, layout, s, customNode);
      const layoutAt = (fitW: number) => ({ geometry: bundle.layoutAt(fitW) });
      return perWidthSource(layoutAt, (geometry) =>
        diagramScene({
          rc,
          data,
          geometry,
          nodes: bundle.nodes,
          connectors: bundle.connectors,
          texts,
          style: s,
          customNode,
          bandSide: "left",
          bracketSide: "right",
          headSide: "left",
        }));
    }
    const nodes = resolveNodes(rc, data, s, customNode);
    const connectors = resolveConnectors(data, s);
    const sceneOf = (geometry: DiagramGeometry): RecordedScene<TFigure> =>
      diagramScene({
        rc,
        data,
        geometry,
        nodes,
        connectors,
        texts,
        style: s,
        customNode,
        bandSide: layout.orientation === "top-bottom" ? "left" : "top",
        bracketSide: bracketSideFor(layout.orientation),
        headSide: headSideFor(layout.orientation),
      });
    const layersMeasure: LayersMeasure = {
      bandLabel: (text, maxW) => textDims(rc, text, s.text.regionLabel, maxW),
      groupLabel: (text, maxW) => textDims(rc, text, s.text.regionLabel, maxW),
      text: (text, maxW) => textDims(rc, text, s.text.text, maxW),
    };
    const spacing: PlacerSpacing = {
      connectorPad: s.connectors.headSize / 2 + s.connectors.strokeWidth / 2,
      cornerRadius: s.connectors.cornerRadius,
      minEndSegment: minEndSegmentOf(s),
      groupPad: s.groupPad,
      bracketDepth: s.regions.bracket.depth,
      labelInset: s.regions.labelInset,
      textGap: s.boxes.textGap,
    };
    if (layout.kind === "placed") {
      const measure: PlacerMeasure = {
        ...layersMeasure,
        nodeHeight: (node, w) => {
          const resolved = nodes.get(node.id)!;
          if (resolved.claimed) {
            return customNode!.measure(rc, resolved.info, w)!.h;
          }
          return boxHeightAt(rc, resolved.content, resolved.style, w);
        },
      };
      return onceSource(placeDiagram(data, layout, measure, spacing), sceneOf);
    }
    const measureNode = createNodeMeasurer(
      rc,
      nodes,
      customNode,
      s.maxNodeTextWidth,
    );
    // Every fit width measures each node at its natural and floor widths
    // again, and most nodes at widths an earlier fit width drew them at.
    const boxes = new Map<string, Map<number, { w: number; h: number }>>();
    const measure: AlignedMeasure = {
      ...layersMeasure,
      nodeBox: (node, maxW) => {
        let byWidth = boxes.get(node.id);
        if (byWidth === undefined) {
          byWidth = new Map();
          boxes.set(node.id, byWidth);
        }
        let box = byWidth.get(maxW);
        if (box === undefined) {
          box = measureNode(node.id, maxW);
          byWidth.set(maxW, box);
        }
        return box;
      },
    };
    const layoutAt = (fitW: number) =>
      alignDiagram(data, layout, measure, spacing, fitW);
    return layout.orientation === "left-right"
      ? onceSource(layoutAt(Infinity).geometry, sceneOf)
      : perWidthSource(layoutAt, sceneOf);
  };
}

// A layout laid out once: its frame is its narrowest width.
function onceSource<TFigure>(
  geometry: DiagramGeometry,
  sceneOf: (geometry: DiagramGeometry) => RecordedScene<TFigure>,
): DiagramDataSource<TFigure> {
  const recorded = sceneOf(geometry);
  const fit: DiagramDataFit<TFigure> = {
    ...recorded,
    minW: recorded.scene.frame.w,
    geometry,
  };
  return () => fit;
}

// A layout laid out at each fit width asked for, its floor its scene's frame
// at fit width 0, or a wider one the layout gives.
function perWidthSource<TFigure>(
  layoutAt: (fitW: number) => { geometry: DiagramGeometry; floor?: number },
  sceneOf: (geometry: DiagramGeometry) => RecordedScene<TFigure>,
): DiagramDataSource<TFigure> {
  const fits = new Map<number, DiagramDataFit<TFigure>>();
  const fitAt = (fitW: number): DiagramDataFit<TFigure> => {
    let fit = fits.get(fitW);
    if (fit === undefined) {
      const { geometry, floor = 0 } = layoutAt(fitW);
      const recorded = sceneOf(geometry);
      fit = {
        ...recorded,
        minW: fitW === 0
          ? Math.max(floor, recorded.scene.frame.w)
          : fitAt(0).minW,
        geometry,
      };
      fits.set(fitW, fit);
    }
    return fit;
  };
  return fitAt;
}

function textDims(
  rc: RenderContext,
  text: string,
  ti: TextInfoUnkeyed,
  maxW: number,
): { w: number; h: number } {
  const mt = rc.mText(text, ti, Math.max(0, maxW));
  return { w: mt.dims.w(), h: mt.dims.h() };
}
