// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { getAdjustedText, Padding } from "../deps.ts";
import type {
  DiagramBadgeStyle,
  DiagramBoxContent,
  DiagramBoxStyle,
  DiagramConnectorHeads,
  DiagramNodeInfo,
  MergedDiagramStyle,
  RenderContext,
  TextAdjustmentOptions,
  TextInfoUnkeyed,
} from "../deps.ts";
import type {
  DiagramConnector,
  DiagramCustomNode,
  DiagramData,
} from "../types.ts";

// A node's identity and chrome, resolved from the data and the style
// callbacks before layout so that a stroke width the callback returns is in
// the measured size, and whether the custom node claims it, and with which
// figure where it claims it with one (decided once: a claim is
// width-independent by contract). A folded group is a node here, keyed by the
// group's id.
export type ResolvedDiagramNode<TFigure> = {
  id: string;
  info: DiagramNodeInfo;
  content: DiagramBoxContent;
  style: DiagramBoxStyle;
  opacity?: number;
  claimed: boolean;
  figure?: TFigure;
};

export type ResolvedDiagramConnector = {
  id: string;
  data: DiagramConnector;
  from: string;
  to: string;
  weight?: number;
  thickness: number;
  strokeColor: string;
  dashed: boolean;
  heads: DiagramConnectorHeads;
  opacity?: number;
};

export type ResolvedDiagramText = {
  ti: TextInfoUnkeyed;
  opacity?: number;
};

// A box's style in the diagram style's box chrome and texts, under the
// element's own chrome and text adjustments: the builder's boxes and a
// diagram's nodes resolve alike.
export function resolveBoxStyle(
  s: MergedDiagramStyle,
  own: {
    fillColor?: DiagramBoxStyle["fillColor"];
    strokeColor?: DiagramBoxStyle["strokeColor"];
    strokeWidth?: number;
    rectRadius?: number;
    dashed?: boolean;
    padding?: Padding;
    alignH?: DiagramBoxStyle["alignH"];
    title?: TextAdjustmentOptions;
    sub?: TextAdjustmentOptions;
    badges?: DiagramBadgeStyle[];
  },
): DiagramBoxStyle {
  return {
    fillColor: own.fillColor ?? s.boxes.fillColor,
    strokeColor: own.strokeColor ?? s.boxes.strokeColor,
    strokeWidth: own.strokeWidth ?? s.boxes.strokeWidth,
    rectRadius: own.rectRadius ?? s.boxes.rectRadius,
    dashed: own.dashed === true,
    padding: own.padding ?? new Padding(s.boxes.padding),
    alignH: own.alignH ?? s.boxes.alignH,
    textGap: s.boxes.textGap,
    text: {
      title: getAdjustedText(s.text.boxTitle, own.title),
      sub: getAdjustedText(s.text.boxSub, own.sub),
      line: s.text.boxLine,
      badge: s.text.badge,
    },
    badge: {
      fillColor: s.badges.fillColor,
      strokeColor: s.badges.strokeColor,
      strokeWidth: s.badges.strokeWidth,
      padding: s.badges.padding,
      gap: s.badges.gap,
    },
    badges: own.badges,
  };
}

export function resolveNodes<TFigure>(
  rc: RenderContext,
  data: DiagramData,
  s: MergedDiagramStyle,
  customNode: DiagramCustomNode<TFigure> | undefined,
): Map<string, ResolvedDiagramNode<TFigure>> {
  const out = new Map<string, ResolvedDiagramNode<TFigure>>();
  const padding = new Padding(s.boxes.padding);
  const resolve = (
    id: string,
    info: DiagramNodeInfo,
    content: DiagramBoxContent,
  ): ResolvedDiagramNode<TFigure> => {
    const o = s.nodeInfo(info);
    const textColor = o.textColor;
    const badges = content.badges?.map((badge, index): DiagramBadgeStyle => {
      const b = s.badgeInfo({
        nodeId: id,
        index,
        text: badge.text,
        kind: badge.kind,
      });
      return {
        fillColor: b.fillColor,
        strokeColor: b.strokeColor,
        textColor: b.textColor,
        opacity: b.opacity,
      };
    });
    return {
      id,
      info,
      content,
      opacity: o.opacity,
      ...resolveClaim(rc, info, customNode),
      style: resolveBoxStyle(s, {
        fillColor: o.fillColor,
        strokeColor: o.strokeColor,
        strokeWidth: o.strokeWidth,
        rectRadius: o.rectRadius,
        padding,
        title: textColor === undefined ? undefined : { color: textColor },
        sub: textColor === undefined ? undefined : { color: textColor },
        badges,
      }),
    };
  };
  for (const node of data.nodes) {
    out.set(
      node.id,
      resolve(node.id, {
        id: node.id,
        layer: node.layer,
        col: node.col,
        seq: node.seq,
        isGroup: false,
      }, node.content),
    );
  }
  for (const group of data.groups ?? []) {
    if (group.folded === true) {
      out.set(
        group.id,
        resolve(group.id, { id: group.id, isGroup: "folded" }, {
          title: group.label ?? group.id,
        }),
      );
    }
  }
  return out;
}

function resolveClaim<TFigure>(
  rc: RenderContext,
  info: DiagramNodeInfo,
  customNode: DiagramCustomNode<TFigure> | undefined,
): { claimed: boolean; figure?: TFigure } {
  if (customNode === undefined) {
    return { claimed: false };
  }
  const claimed = customNode.measure(rc, info, Infinity) !== undefined;
  const figure = customNode.figure?.(info);
  if (figure !== undefined && !claimed) {
    throw new Error(
      `customNode.figure claims the node ${
        JSON.stringify(info.id)
      }, and customNode.measure gives it no box`,
    );
  }
  return { claimed, figure };
}

// Ids must be unique or a keyed output drops connectors: a collision
// (a multi-edge without ids, or a duplicate id) is suffixed instead.
export function connectorIds(connectors: DiagramConnector[]): string[] {
  const used = new Set<string>();
  return connectors.map((c) => {
    const baseId = c.id ?? `${c.from}->${c.to}`;
    let id = baseId;
    for (let n = 2; used.has(id); n++) {
      id = `${baseId}#${n}`;
    }
    used.add(id);
    return id;
  });
}

export function resolveConnectors(
  data: DiagramData,
  s: MergedDiagramStyle,
): Map<string, ResolvedDiagramConnector> {
  const out = new Map<string, ResolvedDiagramConnector>();
  const ids = connectorIds(data.connectors);
  data.connectors.forEach((c, i) => {
    const id = ids[i];
    const o = s.edgeInfo({
      id,
      from: c.from,
      to: c.to,
      weight: c.weight,
    });
    out.set(id, {
      id,
      data: c,
      from: c.from,
      to: c.to,
      weight: c.weight,
      thickness: c.thickness ?? o.thickness ?? s.connectors.strokeWidth,
      strokeColor: o.strokeColor ?? s.connectors.strokeColor,
      dashed: (o.lineDash ?? s.connectors.lineDash) === "dashed",
      heads: c.heads ?? "end",
      opacity: o.opacity,
    });
  });
  return out;
}

export function resolveTexts(
  data: DiagramData,
  s: MergedDiagramStyle,
): Map<string, ResolvedDiagramText> {
  const out = new Map<string, ResolvedDiagramText>();
  for (const t of data.texts ?? []) {
    const o = s.textInfo({ id: t.id, text: t.text });
    out.set(t.id, {
      ti: getAdjustedText(
        s.text.text,
        o.textColor === undefined ? undefined : { color: o.textColor },
      ),
      opacity: o.opacity,
    });
  }
  return out;
}
