// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type { DiagramData, DiagramGroup } from "../types.ts";

export type NestedGroup = {
  group: DiagramGroup;
  // What it holds directly, by id: its nodes, and the groups in it that hold
  // a node themselves.
  nodes: string[];
  groups: string[];
  // The groups it lies in, innermost first.
  around: DiagramGroup[];
};

export type GroupTree = {
  // Every group, each after the groups it lies in, otherwise in data order.
  outsideIn: NestedGroup[];
  // The groups each node lies in, by its id, innermost first.
  ofNode: Map<string, DiagramGroup[]>;
};

// A parent that no group is, or that the group itself holds, is no parent.
export function groupTree(data: DiagramData): GroupTree {
  const byId = new Map((data.groups ?? []).map((g) => [g.id, g]));
  const namedParentOf = (g: DiagramGroup): DiagramGroup | undefined =>
    g.parentId === undefined ? undefined : byId.get(g.parentId);
  const holdsItself = (g: DiagramGroup): boolean => {
    const seen = new Set<DiagramGroup>();
    let above = namedParentOf(g);
    while (above !== undefined && above !== g && !seen.has(above)) {
      seen.add(above);
      above = namedParentOf(above);
    }
    return above === g;
  };
  const parents = new Map(
    [...byId.values()].map((g) => [
      g,
      holdsItself(g) ? undefined : namedParentOf(g),
    ]),
  );
  const fromInside = (g: DiagramGroup | undefined): DiagramGroup[] =>
    g === undefined ? [] : [g, ...fromInside(parents.get(g))];

  const nested = new Map(
    [...byId.values()].map((group): [DiagramGroup, NestedGroup] => [group, {
      group,
      nodes: [],
      groups: [],
      around: fromInside(parents.get(group)),
    }]),
  );
  const ofNode = new Map<string, DiagramGroup[]>();
  for (const n of data.nodes) {
    const groups = fromInside(
      n.groupId === undefined ? undefined : byId.get(n.groupId),
    );
    ofNode.set(n.id, groups);
    groups.forEach((g, i) => {
      const holder = nested.get(g)!;
      if (i === 0) {
        holder.nodes.push(n.id);
      } else if (!holder.groups.includes(groups[i - 1].id)) {
        holder.groups.push(groups[i - 1].id);
      }
    });
  }
  return {
    outsideIn: [...nested.values()].sort((a, b) =>
      a.around.length - b.around.length
    ),
    ofNode,
  };
}
