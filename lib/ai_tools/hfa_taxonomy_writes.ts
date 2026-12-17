import {
  composeHfaVariantColumnName,
  isReservedHfaId,
  nextHfaTaxonomyId,
} from "../hfa_indicator_code.ts";
import type {
  HfaIndicatorFields,
  HfaIndicatorVariantCode,
  HfaTaxonomyKind,
} from "../types/mod.ts";
import type { HfaTaxonomyDelete, HfaTaxonomyWrite } from "./contracts_hfa.ts";
import type { HfaTaxonomyInput } from "./format_hfa_indicators_for_ai.ts";
import { idList } from "./hfa_write_checks.ts";

type ChildKind = "sub_category" | "variant_item";

export type HfaTaxonomyEntry =
  | {
    kind: Exclude<HfaTaxonomyKind, ChildKind>;
    id: string;
    label: string;
    sortOrder: number;
  }
  | {
    kind: ChildKind;
    id: string;
    label: string;
    sortOrder: number;
    parentId: string;
  };

export type HfaTaxonomyReorder = Extract<HfaTaxonomyWrite, { op: "reorder" }>;

export type HfaTaxonomyPlannedWrite = {
  done: string;
  write:
    | { op: "create" | "rename"; entry: HfaTaxonomyEntry }
    | { op: "reorder"; reorder: HfaTaxonomyReorder }
    | undefined;
};

const KIND_NAME: Record<HfaTaxonomyKind, string> = {
  category: "category",
  sub_category: "sub-category",
  service_category: "service category",
  variant_group: "variant group",
  variant_item: "variant item",
};

export function hfaTaxonomyEntries(t: HfaTaxonomyInput): HfaTaxonomyEntry[] {
  return [
    ...t.categories.map((c) => ({ kind: "category" as const, ...c })),
    ...t.subCategories.map((s) => ({
      kind: "sub_category" as const,
      id: s.id,
      label: s.label,
      sortOrder: s.sortOrder,
      parentId: s.categoryId,
    })),
    ...t.serviceCategories.map((c) => ({
      kind: "service_category" as const,
      ...c,
    })),
    ...t.variantGroups.map((g) => ({ kind: "variant_group" as const, ...g })),
    ...t.variantItems.map((i) => ({
      kind: "variant_item" as const,
      id: i.id,
      label: i.label,
      sortOrder: i.sortOrder,
      parentId: i.groupId,
    })),
  ];
}

export function hfaTaxonomyEntryText(e: HfaTaxonomyEntry): string {
  return `${KIND_NAME[e.kind]} ${e.id} "${e.label}"`;
}

function parentOf(e: HfaTaxonomyEntry): string | null {
  return "parentId" in e ? e.parentId : null;
}

function writeParent(
  w: HfaTaxonomyWrite,
): { kind: HfaTaxonomyKind; id: string } | null {
  return "categoryId" in w
    ? { kind: "category", id: w.categoryId }
    : "groupId" in w
    ? { kind: "variant_group", id: w.groupId }
    : null;
}

function siblingsOf(
  entries: HfaTaxonomyEntry[],
  kind: HfaTaxonomyKind,
  parentId: string | null,
): HfaTaxonomyEntry[] {
  return entries.filter((e) => e.kind === kind && parentOf(e) === parentId);
}

function listName(kind: HfaTaxonomyKind, parentId: string | null): string {
  switch (kind) {
    case "category":
      return "the categories";
    case "sub_category":
      return `the sub-categories of category ${parentId}`;
    case "service_category":
      return "the service categories";
    case "variant_group":
      return "the variant groups";
    case "variant_item":
      return `the items of variant group ${parentId}`;
  }
}

function sameLabel(a: string, b: string): boolean {
  return a.trim().toLocaleLowerCase() === b.trim().toLocaleLowerCase();
}

function idsOf(entries: HfaTaxonomyEntry[], kind: HfaTaxonomyKind): string {
  return idList(entries.filter((e) => e.kind === kind).map((e) => e.id));
}

function unknownId(
  kind: HfaTaxonomyKind,
  id: string,
  entries: HfaTaxonomyEntry[],
): string {
  return `no ${KIND_NAME[kind]} "${id}". Ids: ${idsOf(entries, kind)}.`;
}

function refuseMissingParent(
  w: HfaTaxonomyWrite,
  entries: HfaTaxonomyEntry[],
): string | undefined {
  const parent = writeParent(w);
  return parent === null ||
      entries.some((e) => e.kind === parent.kind && e.id === parent.id)
    ? undefined
    : unknownId(parent.kind, parent.id, entries);
}

function refuseRepeatedLabel(
  label: string,
  siblings: HfaTaxonomyEntry[],
): string | undefined {
  const holder = siblings.find((s) => sameLabel(s.label, label));
  return holder === undefined
    ? undefined
    : `"${label}" is already the label of ${
      hfaTaxonomyEntryText(holder)
    } in its list.`;
}

// Every operation checked in order against the taxonomy the ones before it
// leave, so a batch is judged as it will be saved; a refused operation leaves
// the taxonomy as it was for the ones after it, so one pass names every
// problem.
export function planHfaTaxonomyWrites(
  operations: HfaTaxonomyWrite[],
  start: HfaTaxonomyEntry[],
  around: { indicators: HfaIndicatorFields[]; variableIds: Set<string> },
): { planned: HfaTaxonomyPlannedWrite[]; problems: string[] } {
  const indicatorIds = new Set(around.indicators.map((i) => i.indicatorId));
  const taken = new Set([...start.map((e) => e.id), ...indicatorIds]);
  const columns = new Set(
    around.indicators.flatMap((ind) =>
      start.filter((e) =>
        e.kind === "variant_item" && e.parentId === ind.variantGroupId
      ).map((e) => composeHfaVariantColumnName(ind.indicatorId, e.id))
    ),
  );
  const columnsFor = (groupId: string, itemId: string) =>
    around.indicators.filter((ind) => ind.variantGroupId === groupId).map(
      (ind) => composeHfaVariantColumnName(ind.indicatorId, itemId),
    );
  const columnFree = (column: string) =>
    !isReservedHfaId(column) && !indicatorIds.has(column) &&
    !around.variableIds.has(column) && !columns.has(column);

  let entries = start;
  const planned: HfaTaxonomyPlannedWrite[] = [];
  const problems: string[] = [];
  operations.forEach((w, i) => {
    const refuse = (problem: string): void => {
      problems.push(
        `Operation ${i + 1} (${w.op} ${KIND_NAME[w.kind]}): ${problem}`,
      );
    };
    const missingParent = refuseMissingParent(w, entries);
    if (missingParent !== undefined) return refuse(missingParent);
    const parentId = writeParent(w)?.id ?? null;
    switch (w.op) {
      case "create": {
        const siblings = siblingsOf(entries, w.kind, parentId);
        const repeated = refuseRepeatedLabel(w.label, siblings);
        if (repeated !== undefined) return refuse(repeated);
        const id = nextHfaTaxonomyId(
          w.label,
          w.kind,
          (id) =>
            !taken.has(id) &&
            (w.kind !== "variant_item" ||
              columnsFor(w.groupId, id).every(columnFree)),
        );
        const sortOrder = Math.max(-1, ...siblings.map((s) => s.sortOrder)) +
          1;
        const entry: HfaTaxonomyEntry = w.kind === "sub_category"
          ? {
            kind: w.kind,
            id,
            label: w.label,
            sortOrder,
            parentId: w.categoryId,
          }
          : w.kind === "variant_item"
          ? { kind: w.kind, id, label: w.label, sortOrder, parentId: w.groupId }
          : { kind: w.kind, id, label: w.label, sortOrder };
        taken.add(id);
        if (w.kind === "variant_item") {
          columnsFor(w.groupId, id).forEach((c) => columns.add(c));
        }
        entries = [...entries, entry];
        planned.push({
          done: `Created ${hfaTaxonomyEntryText(entry)}, last in ${
            listName(entry.kind, parentOf(entry))
          }.`,
          write: { op: "create", entry },
        });
        return;
      }
      case "rename": {
        const entry = entries.find((e) => e.kind === w.kind && e.id === w.id);
        if (entry === undefined) {
          return refuse(unknownId(w.kind, w.id, entries));
        }
        if (entry.label === w.label) {
          planned.push({
            done: `No change: ${
              hfaTaxonomyEntryText(entry)
            } already has that label.`,
            write: undefined,
          });
          return;
        }
        const repeated = refuseRepeatedLabel(
          w.label,
          siblingsOf(entries, entry.kind, parentOf(entry)).filter((s) =>
            s !== entry
          ),
        );
        if (repeated !== undefined) return refuse(repeated);
        const renamed: HfaTaxonomyEntry = { ...entry, label: w.label };
        entries = entries.map((e) => e === entry ? renamed : e);
        planned.push({
          done: `Renamed ${KIND_NAME[w.kind]} ${w.id}.`,
          write: { op: "rename", entry: renamed },
        });
        return;
      }
      case "reorder": {
        const siblings = siblingsOf(entries, w.kind, parentId);
        const ids = new Set(siblings.map((s) => s.id));
        const position = new Map<string, number>();
        const twice: string[] = [];
        for (const id of w.orderedIds) {
          if (position.has(id)) twice.push(id);
          else position.set(id, position.size);
        }
        const unknown = [...position.keys()].filter((id) => !ids.has(id));
        const missing = siblings.filter((s) => !position.has(s.id)).map((s) =>
          s.id
        );
        if (twice.length + unknown.length + missing.length > 0) {
          return refuse(
            [
              `a reorder names every id of ${
                listName(w.kind, parentId)
              } exactly once.`,
              ...(twice.length > 0 ? [`Named twice: ${idList(twice)}.`] : []),
              ...(unknown.length > 0
                ? [`Not in the list: ${idList(unknown)}.`]
                : []),
              ...(missing.length > 0 ? [`Missing: ${idList(missing)}.`] : []),
            ].join(" "),
          );
        }
        entries = entries.map((e) => {
          const sortOrder = e.kind === w.kind ? position.get(e.id) : undefined;
          return sortOrder === undefined ? e : { ...e, sortOrder };
        });
        planned.push({
          done: `Reordered ${listName(w.kind, parentId)}.`,
          write: { op: "reorder", reorder: w },
        });
        return;
      }
    }
  });
  return { planned, problems };
}

export function checkHfaTaxonomyDeletes(
  deletes: HfaTaxonomyDelete[],
  entries: HfaTaxonomyEntry[],
  indicators: HfaIndicatorFields[],
): { deletes: HfaTaxonomyEntry[]; problems: string[] } {
  const problems: string[] = [];
  const named = [
    ...new Map(deletes.map((d) => [`${d.kind}:${d.id}`, d])).values(),
  ].flatMap((d) => {
    const entry = entries.find((e) => e.kind === d.kind && e.id === d.id);
    if (entry === undefined) {
      problems.push(
        `No ${KIND_NAME[d.kind]} "${d.id}". Ids: ${idsOf(entries, d.kind)}.`,
      );
      return [];
    }
    const inGroup = entry.kind === "variant_group"
      ? indicators.filter((i) => i.variantGroupId === entry.id)
      : [];
    if (inGroup.length > 0) {
      problems.push(
        `Variant group ${entry.id} is the group of ${
          idList(inGroup.map((i) => i.indicatorId))
        }: give them another group or none with update_hfa_indicators first.`,
      );
    }
    return [entry];
  });
  return { deletes: named, problems };
}

// What the delete routes do to indicators: SYSTEM_05 "The HFA taxonomy".
export type HfaTaxonomyDeleteEffects = {
  cascaded: (HfaTaxonomyEntry & { with: HfaTaxonomyEntry })[];
  changed: {
    indicator: HfaIndicatorFields;
    category: HfaTaxonomyEntry | undefined;
    subCategory: HfaTaxonomyEntry | undefined;
    services: HfaTaxonomyEntry[];
    heldItems: string[];
    items: HfaTaxonomyEntry[];
  }[];
};

export function hfaTaxonomyDeleteEffects(
  deletes: HfaTaxonomyEntry[],
  entries: HfaTaxonomyEntry[],
  indicators: HfaIndicatorFields[],
  variantCode: HfaIndicatorVariantCode[],
): HfaTaxonomyDeleteEffects {
  const named = new Set(deletes);
  const cascaded = deletes.flatMap((parent) =>
    entries.filter((e) =>
      parentOf(e) === parent.id && !named.has(e) &&
      ((parent.kind === "category" && e.kind === "sub_category") ||
        (parent.kind === "variant_group" && e.kind === "variant_item"))
    ).map((e) => ({ ...e, with: parent }))
  );
  const gone = [...deletes, ...cascaded];
  const goneOf = (kind: HfaTaxonomyKind) =>
    new Map(gone.filter((e) => e.kind === kind).map((e) => [e.id, e]));
  const categories = goneOf("category");
  const subCategories = goneOf("sub_category");
  const services = goneOf("service_category");
  const items = goneOf("variant_item");
  const itemsWithCode = new Map<string, Set<string>>();
  for (const c of variantCode) {
    const held = itemsWithCode.get(c.indicatorId) ?? new Set<string>();
    held.add(c.itemId);
    itemsWithCode.set(c.indicatorId, held);
  }
  const lookup = <T>(map: Map<string, T>, id: string | null) =>
    id === null ? undefined : map.get(id);
  const changed = indicators.map((indicator) => {
    const heldItems = [...itemsWithCode.get(indicator.indicatorId) ?? []];
    const category = lookup(categories, indicator.categoryId);
    return {
      indicator,
      category,
      subCategory: category === undefined
        ? lookup(subCategories, indicator.subCategoryId)
        : entries.find((e) =>
          e.kind === "sub_category" && e.id === indicator.subCategoryId
        ),
      services: indicator.serviceCategoryIds.flatMap((id) =>
        services.get(id) ?? []
      ),
      heldItems,
      items: heldItems.flatMap((id) => items.get(id) ?? []),
    };
  }).filter((c) =>
    c.category !== undefined || c.subCategory !== undefined ||
    c.services.length > 0 || c.items.length > 0
  );
  return { cascaded, changed };
}

export function describeHfaTaxonomyDeletesForAI(
  deletes: HfaTaxonomyEntry[],
  effects: HfaTaxonomyDeleteEffects,
): string[] {
  const changed = effects.changed.map((c) => {
    const parts = [
      ...(c.category ? [`category ${c.category.id} cleared`] : []),
      ...(c.subCategory ? [`sub-category ${c.subCategory.id} cleared`] : []),
      ...(c.services.length > 0
        ? [`service categories ${idList(c.services.map((s) => s.id))} removed`]
        : []),
      ...(c.items.length > 0
        ? [
          `code for variant items ${
            idList(c.items.map((s) => s.id))
          } removed in every round`,
        ]
        : []),
    ];
    return `${c.indicator.indicatorId}: ${parts.join("; ")}`;
  });
  return [
    ...deletes.map((e) => `Deleted ${hfaTaxonomyEntryText(e)}.`),
    ...effects.cascaded.map((c) =>
      `Deleted ${hfaTaxonomyEntryText(c)} with ${
        KIND_NAME[c.with.kind]
      } ${c.with.id}.`
    ),
    ...(changed.length === 0 ? ["No indicator changed."] : [
      `Indicators changed, each now at needs AI verification (${changed.length}):`,
      ...changed,
    ]),
  ];
}
