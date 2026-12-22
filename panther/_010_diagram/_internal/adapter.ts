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
  RectCoordsDims,
  rectHolding,
  Z_INDEX,
} from "../deps.ts";
import type {
  DiagramSide,
  MergedDiagramChromeOverrides,
  MergedDiagramRegionChrome,
  MergedDiagramStyle,
  PrimitiveItem,
  Rect,
  RenderContext,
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
import { customDrawSubScene } from "./element_sub_scene.ts";
import { trimByConnectorGap } from "./geometry.ts";
import { groupTree } from "./groups.ts";
import { recordedFigure } from "./recorded_scene.ts";
import type { RecordedScene } from "./recorded_scene.ts";

export type AdapterInputs<TFigure> = {
  rc: RenderContext;
  data: DiagramData;
  geometry: DiagramGeometry;
  nodes: Map<string, ResolvedDiagramNode<TFigure>>;
  connectors: Map<string, ResolvedDiagramConnector>;
  texts: Map<string, ResolvedDiagramText>;
  style: MergedDiagramStyle;
  customNode: DiagramCustomNode<TFigure> | undefined;
  // Where a placed band's label sits and which side a bracket stands on by
  // default; the engine's bands carry a header rect instead.
  bandSide: DiagramSide;
  bracketSide: DiagramSide;
  // The side of the first layer a text at a column's head is on.
  headSide: DiagramSide;
};

// Turns a layout's geometry and the diagram's data into a scene: bands and
// groups as regions, nodes as boxes (or as recorded figures or custom draws
// when claimed), connectors as connectors (each layout ends a path on its
// nodes' edges, and the connector gap is trimmed off here, once for every
// layout), texts as texts, each standing for its id under its reserved
// dimension
// (`{ "--node": id }`, a folded group's box as the group's
// `{ "--group": id }`), each measured in the style resolved for it.
// Regions are emitted first, bands under groups and each group over the groups
// it lies in.
// The frame is the layout's, its corner at the origin, grown to hold what the
// elements paint past it: a connector's half stroke along its edge, a
// connector's label, and under the engine a bracket's, which it has none of,
// or a group's label wider than its region.
export function diagramScene<TFigure>(
  input: AdapterInputs<TFigure>,
): RecordedScene<TFigure> {
  const { rc, data, geometry, style: s } = input;
  const elements: SceneElement[] = [];
  const figures = new Map<number, TFigure>();
  const header = (r: Rect | undefined) =>
    r === undefined ? undefined : new RectCoordsDims(r);

  const labelTextOf = ({ textColor }: MergedDiagramChromeOverrides) =>
    getAdjustedText(
      s.text.regionLabel,
      textColor === undefined ? undefined : { color: textColor },
    );
  const chromeOf = (
    chrome: MergedDiagramRegionChrome,
    o: MergedDiagramChromeOverrides,
  ) => ({
    fillColor: o.fillColor ?? chrome.fillColor,
    strokeColor: o.strokeColor ?? chrome.strokeColor,
    strokeWidth: o.strokeWidth ?? chrome.strokeWidth,
    rectRadius: o.rectRadius ?? chrome.rectRadius,
    dashed: false,
    labelInset: s.regions.labelInset,
  });

  (data.bands ?? []).forEach((band, index) => {
    const g = geometry.bands[band.id];
    if (g === undefined) {
      return;
    }
    const o = s.bandInfo({ id: band.id, index, label: band.label });
    elements.push(measureDiagramRegion(rc, {
      item: { [DIAGRAM_BAND_DIMENSION]: band.id },
      zIndex: Z_INDEX.DIAGRAM_REGION,
      opacity: o.opacity,
      rect: new RectCoordsDims(g.rect),
      shape: "band",
      side: input.bandSide,
      label: band.label === undefined
        ? undefined
        : { text: band.label, ti: labelTextOf(o), at: header(g.header) },
      style: chromeOf(s.regions.band, o),
    }));
  });

  for (const { group } of groupTree(data).outsideIn) {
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
        ti: labelTextOf(o),
        // The engine's header row lies above a bracket's members, not at it.
        at: shape === "bracket" && g.outline !== undefined
          ? undefined
          : header(g.header),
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
        : chromeOf(shape === "ring" ? s.regions.ring : s.regions.panel, o),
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
      path: {
        points: trimByConnectorGap(path.points, s.connectors.gap),
        corners: path.corners,
      },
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
    if (node.figure !== undefined) {
      figures.set(elements.length, node.figure);
      elements.push(recordedFigure(new RectCoordsDims(rect), {
        item,
        opacity: node.opacity,
      }));
      continue;
    }
    const custom = input.customNode;
    if (node.claimed && custom !== undefined) {
      elements.push(customDrawSubScene(
        rc,
        new RectCoordsDims(rect),
        (rc, r) => custom.draw(rc, node.info, r),
        { item, opacity: node.opacity },
      ));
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
    const side: DiagramSide = "node" in t.at ? t.at.side : input.headSide;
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
    scene: {
      frame: rectHolding(
        { x: 0, y: 0, ...geometry.frame },
        elements.map(elementExtent),
      ),
      elements,
    },
    figures,
  };
}
