// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  DIAGRAM_BAND_DIMENSION,
  DIAGRAM_CONNECTOR_DIMENSION,
  DIAGRAM_GROUP_DIMENSION,
  DIAGRAM_NODE_DIMENSION,
  DIAGRAM_TEXT_DIMENSION,
  elementExtent,
  getAdjustedText,
  measureDiagramBox,
  measureDiagramConnector,
  measureDiagramRegion,
  measureDiagramText,
  placeElement,
  RectCoordsDims,
  rectHolding,
  Z_INDEX,
} from "../deps.ts";
import type {
  DiagramSide,
  MergedDiagramStyle,
  PrimitiveItem,
  Rect,
  RenderContext,
  Scene,
  SceneElement,
} from "../deps.ts";
import type {
  DiagramCustomNode,
  DiagramData,
  DiagramGeometry,
} from "../types.ts";
import type {
  ResolvedDiagramConnector,
  ResolvedDiagramNode,
  ResolvedDiagramText,
} from "./resolve.ts";

export type AdapterInputs = {
  rc: RenderContext;
  data: DiagramData;
  geometry: DiagramGeometry;
  nodes: Map<string, ResolvedDiagramNode>;
  connectors: Map<string, ResolvedDiagramConnector>;
  texts: Map<string, ResolvedDiagramText>;
  style: MergedDiagramStyle;
  customNode: DiagramCustomNode | undefined;
  // Where a placed band's label sits and which side a bracket stands on by
  // default; the engine's bands carry a header rect instead.
  bandSide: DiagramSide;
  bracketSide: DiagramSide;
};

// Turns a layout's geometry and the diagram's data into a scene: bands and
// groups as regions, nodes as boxes (or custom elements when claimed),
// connectors as connectors, texts as texts, each standing for its id under
// its reserved dimension (`{ "--node": id }`, a folded group's box as the
// group's `{ "--group": id }`), each measured in the style resolved for it.
// Regions are emitted first so the stable z sort keeps bands under groups.
// The frame is the layout's, its corner at the origin, grown to hold what the
// elements paint past it: a connector's half stroke along its edge, a
// bracket's label.
export function diagramScene(input: AdapterInputs): Scene {
  const { rc, data, geometry, style: s } = input;
  const elements: SceneElement[] = [];
  const header = (r: Rect | undefined) =>
    r === undefined ? undefined : new RectCoordsDims(r);

  for (const band of data.bands ?? []) {
    const g = geometry.bands[band.id];
    if (g === undefined) {
      continue;
    }
    elements.push(measureDiagramRegion(rc, {
      item: { [DIAGRAM_BAND_DIMENSION]: band.id },
      zIndex: Z_INDEX.DIAGRAM_REGION,
      rect: new RectCoordsDims(g.rect),
      shape: "band",
      side: input.bandSide,
      label: band.label === undefined
        ? undefined
        : { text: band.label, ti: s.text.regionLabel, at: header(g.header) },
      style: {
        ...s.regions.band,
        dashed: false,
        labelInset: s.regions.labelInset,
      },
    }));
  }

  for (const group of data.groups ?? []) {
    const g = geometry.groups[group.id];
    if (g === undefined) {
      continue;
    }
    const o = s.nodeInfo({ id: group.id, isGroup: "unfolded" });
    const shape = group.shape === "bracket"
      ? "bracket"
      : group.shape === "hug" ||
          (group.shape === undefined && g.outline !== undefined)
      ? "ring"
      : "panel";
    const chrome = shape === "ring" ? s.regions.ring : s.regions.panel;
    elements.push(measureDiagramRegion(rc, {
      item: { [DIAGRAM_GROUP_DIMENSION]: group.id },
      zIndex: Z_INDEX.DIAGRAM_REGION + 1,
      opacity: o.opacity,
      rect: new RectCoordsDims(g.rect),
      shape,
      side: group.side ?? input.bracketSide,
      outline: shape === "ring" ? g.outline : undefined,
      label: group.label === undefined ? undefined : {
        text: group.label,
        ti: getAdjustedText(
          s.text.regionLabel,
          o.textColor === undefined ? undefined : { color: o.textColor },
        ),
        at: header(g.header),
      },
      style: shape === "bracket"
        ? {
          fillColor: "transparent",
          strokeColor: o.strokeColor ?? s.regions.bracket.strokeColor,
          strokeWidth: o.strokeWidth ?? s.regions.bracket.strokeWidth,
          rectRadius: 0,
          dashed: false,
          depth: s.regions.bracket.depth,
          labelInset: s.regions.labelInset,
        }
        : {
          fillColor: o.fillColor ?? chrome.fillColor,
          strokeColor: o.strokeColor ?? chrome.strokeColor,
          strokeWidth: o.strokeWidth ?? chrome.strokeWidth,
          rectRadius: o.rectRadius ?? chrome.rectRadius,
          dashed: false,
          labelInset: s.regions.labelInset,
        },
    }));
  }

  for (const [id, c] of input.connectors) {
    const path = geometry.connectors[id];
    if (path === undefined) {
      continue;
    }
    elements.push(measureDiagramConnector(rc, {
      item: { [DIAGRAM_CONNECTOR_DIMENSION]: id },
      opacity: c.opacity,
      path,
      heads: c.heads,
      style: {
        strokeColor: c.strokeColor,
        strokeWidth: c.thickness,
        dashed: c.dashed,
        headSize: s.connectors.headSize,
      },
      label: c.data.label === undefined ? undefined : {
        text: c.data.label,
        t: 0.5,
        ti: s.text.connectorLabel,
        padding: s.connectors.labelPadding,
        fillColor: s.connectors.labelFillColor,
      },
    }));
  }

  for (const [id, rect] of Object.entries(geometry.nodes)) {
    const node = input.nodes.get(id);
    if (node === undefined) {
      continue;
    }
    const item: PrimitiveItem = node.info.isGroup === "folded"
      ? { [DIAGRAM_GROUP_DIMENSION]: id }
      : { [DIAGRAM_NODE_DIMENSION]: id };
    const custom = input.customNode;
    if (node.claimed && custom !== undefined) {
      elements.push({
        kind: "custom",
        key: "",
        item,
        opacity: node.opacity,
        rect: new RectCoordsDims(rect),
        draw: (rc, r, sf) => custom.draw(rc, node.info, r, sf),
      });
      continue;
    }
    elements.push(measureDiagramBox(rc, {
      item,
      opacity: node.opacity,
      bounds: new RectCoordsDims(rect),
      content: node.content,
      style: node.style,
    }));
  }

  for (const t of data.texts ?? []) {
    const rect = geometry.texts[t.id];
    const resolved = input.texts.get(t.id);
    if (rect === undefined || resolved === undefined) {
      continue;
    }
    const side: DiagramSide = "node" in t.at ? t.at.side : "top";
    elements.push(measureDiagramText(rc, {
      item: { [DIAGRAM_TEXT_DIMENSION]: t.id },
      opacity: resolved.opacity,
      alignRcd: new RectCoordsDims(rect),
      ti: resolved.ti,
      text: t.text,
      alignH: side === "left" ? "right" : side === "right" ? "left" : "center",
      alignV: side === "top" ? "bottom" : side === "bottom" ? "top" : "middle",
    }));
  }

  return {
    frame: rectHolding(
      { x: 0, y: 0, ...geometry.frame },
      elements.map(elementExtent),
    ),
    elements,
  };
}

// The element moved by (dx, dy), its measured fields with it: the builder
// places the scene of a diagram's data at a rect inside its own.
export function translateElement(
  el: SceneElement,
  dx: number,
  dy: number,
): SceneElement {
  return placeElement(el, 1, { x: dx, y: dy });
}
