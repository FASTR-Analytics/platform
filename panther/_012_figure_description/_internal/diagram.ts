// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { nodeColumns } from "../deps.ts";
import type { DiagramData, DiagramGroup, DiagramInputs } from "../deps.ts";
import {
  type DescriptionParts,
  figureTextSentences,
  legendSentences,
  present,
} from "./common.ts";
import {
  ALT_BOXES,
  ALT_KIND,
  BANDS,
  BOXES,
  type BoxStatement,
  DIAGRAM_TEXT,
  GROUP,
  KIND,
  LINES,
  type LineStatement,
} from "./figure_words.ts";
import { say } from "./language.ts";

// A folded group is drawn as one box under its label, in place of what it
// holds.
function titleOf(group: DiagramGroup): string {
  return group.label ?? group.id;
}

// The diagram as it draws it: its boxes, each node not folded away and each
// outermost folded group, and every box a node is drawn in.
function diagramOf(data: DiagramData) {
  const groups = new Map((data.groups ?? []).map((g) => [g.id, g]));
  const foldedOver = (
    groupId: string | undefined,
  ): DiagramGroup | undefined => {
    let outermost: DiagramGroup | undefined;
    for (
      let g = groupId === undefined ? undefined : groups.get(groupId);
      g !== undefined;
      g = g.parentId === undefined ? undefined : groups.get(g.parentId)
    ) {
      if (g.folded === true) {
        outermost = g;
      }
    }
    return outermost;
  };
  const nodes = new Map(data.nodes.map((n) => [n.id, n]));
  const boxOf = (nodeId: string): string => {
    const node = nodes.get(nodeId);
    const folded = foldedOver(node?.groupId);
    return folded !== undefined
      ? titleOf(folded)
      : node?.content.title ?? nodeId;
  };
  const shownNodes = data.nodes.filter((n) =>
    foldedOver(n.groupId) === undefined
  );
  const foldedBoxes = (data.groups ?? []).filter((g) =>
    g.folded === true && foldedOver(g.parentId) === undefined
  );
  const boxes: BoxStatement[] = [
    ...shownNodes.map((n) => ({
      title: n.content.title,
      texts: [
        n.content.sub,
        ...(n.content.lines ?? []),
        ...(n.content.badges ?? []).map((b) => b.text),
      ].filter(present),
    })),
    ...foldedBoxes.map((g) => ({ title: titleOf(g), texts: [] })),
  ];
  const lines: LineStatement[] = data.connectors.flatMap((c) => {
    const from = boxOf(c.from);
    const to = boxOf(c.to);
    return from === to && c.from !== c.to ? [] : [{
      from,
      to,
      label: present(c.label) ? c.label : undefined,
    }];
  });
  const openGroups = (data.groups ?? []).filter((g) =>
    g.folded !== true && foldedOver(g.id) === undefined
  );
  return { boxes, lines, shownNodes, openGroups, groups, boxOf };
}

// A built diagram's elements hold no data a description reads, so it is
// stated as a drawing, by its texts and its legend alone.
export function describeDiagram(inputs: DiagramInputs): DescriptionParts {
  if (inputs.build !== undefined) {
    return [
      say(KIND, { kind: "drawing", mark: undefined }),
      ...figureTextSentences(inputs),
      ...legendSentences(inputs),
    ];
  }
  const { data } = inputs;
  const { boxes, lines, shownNodes, openGroups, groups, boxOf } = diagramOf(
    data,
  );
  const bands = (data.bands ?? []).map((band) => ({
    label: present(band.label) ? band.label : undefined,
    boxes: shownNodes.filter((n) => n.bandId === band.id).map((n) =>
      n.content.title
    ),
    parent: undefined,
  })).filter((b) => b.boxes.length > 0);
  return [
    say(KIND, { kind: "diagram", mark: undefined }),
    ...figureTextSentences(inputs),
    ...legendSentences(inputs),
    ...(boxes.length === 0 ? [] : [say(BOXES, { boxes })]),
    ...(lines.length === 0 ? [] : [say(LINES, { lines })]),
    ...(bands.length === 0 ? [] : [say(BANDS, { bands })]),
    ...openGroups.flatMap((g) => {
      const held = [
        ...shownNodes.filter((n) => n.groupId === g.id).map((n) =>
          n.content.title
        ),
        ...(data.groups ?? []).filter((c) => c.parentId === g.id).map(
          (c) => c.folded === true ? titleOf(c) : `${c.label ?? c.id}`,
        ),
      ];
      const parent = g.parentId === undefined
        ? undefined
        : groups.get(g.parentId);
      return held.length === 0 ? [] : [say(GROUP, {
        label: present(g.label) ? g.label : undefined,
        boxes: held,
        parent: parent === undefined ? undefined : titleOf(parent),
      })];
    }),
    ...textSentences(data, boxOf),
  ];
}

// A text is drawn only where the diagram places its nodes itself: beside a
// box under placed and aligned, or under placed at the head of a column of
// nodes, which a diagram laid out left to right draws as a row.
function textSentences(
  data: DiagramData,
  boxOf: (nodeId: string) => string,
): DescriptionParts {
  const { layout } = data;
  if (layout.kind === "layered") {
    return [];
  }
  const cols = layout.kind === "placed" ? nodeColumns(data.nodes) : undefined;
  return (data.texts ?? []).flatMap((t) => {
    if (!present(t.text)) {
      return [];
    }
    const { at } = t;
    if ("node" in at) {
      return [say(DIAGRAM_TEXT, {
        text: t.text,
        at: { kind: "beside", box: boxOf(at.node) },
      })];
    }
    if (cols === undefined) {
      return [];
    }
    return [say(DIAGRAM_TEXT, {
      text: t.text,
      at: {
        kind: "head",
        across: layout.orientation === "top-bottom" ? "column" : "row",
        boxes: [
          ...new Set(
            data.nodes.filter((n) => cols.get(n.id) === at.col).map((n) =>
              boxOf(n.id)
            ),
          ),
        ],
      },
    })];
  });
}

export function diagramAltText(inputs: DiagramInputs): DescriptionParts {
  const title = present(inputs.title) ? inputs.title.trim() : undefined;
  if (inputs.build !== undefined) {
    return [say(ALT_KIND, { kind: "drawing", mark: undefined, title })];
  }
  const { boxes, lines } = diagramOf(inputs.data);
  return [
    say(ALT_KIND, { kind: "diagram", mark: undefined, title }),
    say(ALT_BOXES, { boxes: boxes.length, lines: lines.length }),
  ];
}
