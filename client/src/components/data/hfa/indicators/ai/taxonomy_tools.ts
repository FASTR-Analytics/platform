import { AIToolFailure, createAITool, plural } from "panther";
import {
  type APIResponseNoData,
  composeHfaIndicatorLabel,
  composeHfaVariantColumnName,
  copilotToolContract,
  type HfaIndicator,
  type HfaIndicatorVariantCode,
  type HfaTaxonomyDelete,
  type HfaTaxonomyInput,
  type HfaTaxonomyKind,
  type HfaTaxonomyWrite,
  isReservedHfaId,
  nextHfaTaxonomyId,
  t3,
} from "lib";
import { serverActions } from "~/server_actions";
import { copilotViews } from "~/components/instance/copilot/mod.ts";
import {
  loadAllVariantCode,
  loadDictionary,
  loadIndicators,
  loadTaxonomy,
} from "./read_input.ts";
import { idList } from "./write_checks.ts";

// The copilot's taxonomy writes, over the routes the manager's tabs use, one
// route call per entry. Each checks the whole batch against a fresh read
// before its first call, so a refusal saves nothing; a route that fails
// partway leaves the calls before it saved, and the failure names them.

type ChildKind = "sub_category" | "variant_item";
type Entry =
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

type Reorder = Extract<HfaTaxonomyWrite, { op: "reorder" }>;

const KIND_NAME: Record<HfaTaxonomyKind, string> = {
  category: "category",
  sub_category: "sub-category",
  service_category: "service category",
  variant_group: "variant group",
  variant_item: "variant item",
};

function kindLabel(kind: HfaTaxonomyKind): string {
  switch (kind) {
    case "category":
      return t3({ en: "Category", fr: "Catégorie", pt: "Categoria" });
    case "sub_category":
      return t3({
        en: "Sub-category",
        fr: "Sous-catégorie",
        pt: "Subcategoria",
      });
    case "service_category":
      return t3({
        en: "Service category",
        fr: "Catégorie de service",
        pt: "Categoria de serviço",
      });
    case "variant_group":
      return t3({
        en: "Variant group",
        fr: "Groupe de variantes",
        pt: "Grupo de variantes",
      });
    case "variant_item":
      return t3({
        en: "Variant item",
        fr: "Élément de variante",
        pt: "Item de variante",
      });
  }
}

function entriesOf(t: HfaTaxonomyInput): Entry[] {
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

function parentOf(e: Entry): string | null {
  return "parentId" in e ? e.parentId : null;
}

// The entry a write names as the parent of what it creates or reorders.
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
  entries: Entry[],
  kind: HfaTaxonomyKind,
  parentId: string | null,
): Entry[] {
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

function entryText(e: Entry): string {
  return `${KIND_NAME[e.kind]} ${e.id} "${e.label}"`;
}

function idsOf(entries: Entry[], kind: HfaTaxonomyKind): string {
  return idList(entries.filter((e) => e.kind === kind).map((e) => e.id));
}

function refuseMissingParent(
  w: HfaTaxonomyWrite,
  entries: Entry[],
): string | undefined {
  const parent = writeParent(w);
  if (
    parent === null ||
    entries.some((e) => e.kind === parent.kind && e.id === parent.id)
  ) {
    return undefined;
  }
  return `no ${KIND_NAME[parent.kind]} "${parent.id}". Ids: ${
    idsOf(entries, parent.kind)
  }.`;
}

function refuseRepeatedLabel(
  label: string,
  siblings: Entry[],
): string | undefined {
  const holder = siblings.find((s) => sameLabel(s.label, label));
  return holder === undefined
    ? undefined
    : `"${label}" is already the label of ${entryText(holder)} in its list.`;
}

function saveCreate(e: Entry): Promise<APIResponseNoData> {
  const row = { id: e.id, label: e.label, sortOrder: e.sortOrder };
  switch (e.kind) {
    case "category":
      return serverActions.createHfaIndicatorCategory({ category: row });
    case "sub_category":
      return serverActions.createHfaIndicatorSubCategory({
        subCategory: { ...row, categoryId: e.parentId },
      });
    case "service_category":
      return serverActions.createHfaIndicatorServiceCategory({
        serviceCategory: row,
      });
    case "variant_group":
      return serverActions.createHfaIndicatorVariantGroup({ group: row });
    case "variant_item":
      return serverActions.createHfaIndicatorVariantItem({
        item: { ...row, groupId: e.parentId },
      });
  }
}

function saveRename(e: Entry): Promise<APIResponseNoData> {
  const row = { id: e.id, label: e.label, sortOrder: e.sortOrder };
  switch (e.kind) {
    case "category":
      return serverActions.updateHfaIndicatorCategory({
        oldId: e.id,
        category: row,
      });
    case "sub_category":
      return serverActions.updateHfaIndicatorSubCategory({
        oldId: e.id,
        subCategory: { ...row, categoryId: e.parentId },
      });
    case "service_category":
      return serverActions.updateHfaIndicatorServiceCategory({
        oldId: e.id,
        serviceCategory: row,
      });
    case "variant_group":
      return serverActions.updateHfaIndicatorVariantGroup({
        oldId: e.id,
        group: row,
      });
    case "variant_item":
      return serverActions.updateHfaIndicatorVariantItem({
        oldId: e.id,
        item: { ...row, groupId: e.parentId },
      });
  }
}

function saveReorder(r: Reorder): Promise<APIResponseNoData> {
  const orderedIds = r.orderedIds;
  switch (r.kind) {
    case "category":
      return serverActions.reorderHfaIndicatorCategories({ orderedIds });
    case "sub_category":
      return serverActions.reorderHfaIndicatorSubCategories({
        categoryId: r.categoryId,
        orderedIds,
      });
    case "service_category":
      return serverActions.reorderHfaIndicatorServiceCategories({
        orderedIds,
      });
    case "variant_group":
      return serverActions.reorderHfaIndicatorVariantGroups({ orderedIds });
    case "variant_item":
      return serverActions.reorderHfaIndicatorVariantItems({
        groupId: r.groupId,
        orderedIds,
      });
  }
}

function saveDelete(d: HfaTaxonomyDelete): Promise<APIResponseNoData> {
  const body = { id: d.id };
  switch (d.kind) {
    case "category":
      return serverActions.deleteHfaIndicatorCategory(body);
    case "sub_category":
      return serverActions.deleteHfaIndicatorSubCategory(body);
    case "service_category":
      return serverActions.deleteHfaIndicatorServiceCategory(body);
    case "variant_group":
      return serverActions.deleteHfaIndicatorVariantGroup(body);
    case "variant_item":
      return serverActions.deleteHfaIndicatorVariantItem(body);
  }
}

type PlannedWrite = {
  done: string;
  save: (() => Promise<APIResponseNoData>) | undefined;
};

type WriteSurroundings = {
  indicators: HfaIndicator[];
  variableIds: Set<string>;
};

// Every operation checked in order against the taxonomy the ones before it
// leave, so a batch is judged as it will be saved; a refused operation leaves
// the taxonomy as it was for the ones after it, so one pass names every
// problem.
function planTaxonomyWrites(
  operations: HfaTaxonomyWrite[],
  start: Entry[],
  around: WriteSurroundings,
): { planned: PlannedWrite[]; problems: string[] } {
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
  const planned: PlannedWrite[] = [];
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
        const entry: Entry = w.kind === "sub_category"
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
          done: `Created ${entryText(entry)}, last in ${
            listName(entry.kind, parentOf(entry))
          }.`,
          save: () => saveCreate(entry),
        });
        return;
      }
      case "rename": {
        const entry = entries.find((e) => e.kind === w.kind && e.id === w.id);
        if (entry === undefined) {
          return refuse(
            `no ${KIND_NAME[w.kind]} "${w.id}". Ids: ${
              idsOf(entries, w.kind)
            }.`,
          );
        }
        if (entry.label === w.label) {
          planned.push({
            done: `No change: ${entryText(entry)} already has that label.`,
            save: undefined,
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
        const renamed: Entry = { ...entry, label: w.label };
        entries = entries.map((e) => e === entry ? renamed : e);
        planned.push({
          done: `Renamed ${KIND_NAME[w.kind]} ${w.id}.`,
          save: () => saveRename(renamed),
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
          save: () => saveReorder(w),
        });
        return;
      }
    }
  });
  return { planned, problems };
}

// What deleting the batch does, by the routes and the foreign keys: a
// category takes its sub-categories and a variant group its items; an
// indicator loses each deleted category, sub-category and service category it
// has and its code for each deleted item.
type DeleteEffects = {
  cascaded: (Entry & { with: Entry })[];
  changed: {
    indicator: HfaIndicator;
    category: Entry | undefined;
    subCategory: Entry | undefined;
    services: Entry[];
    heldItems: string[];
    items: Entry[];
  }[];
};

function deleteEffects(
  deletes: Entry[],
  entries: Entry[],
  indicators: HfaIndicator[],
  variantCode: HfaIndicatorVariantCode[],
): DeleteEffects {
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
    return {
      indicator,
      category: lookup(categories, indicator.categoryId),
      subCategory: lookup(subCategories, indicator.subCategoryId),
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

function describeEffectsForAI(effects: DeleteEffects): string[] {
  const lines = effects.changed.map((c) => {
    const parts = [
      ...(c.category ? [`category ${c.category.id} cleared`] : []),
      ...(c.subCategory ? [`sub-category ${c.subCategory.id} cleared`] : []),
      ...(c.services.length > 0
        ? [
          `service categories ${
            idList(c.services.map((s) => s.id))
          } removed, so it now needs AI verification`,
        ]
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
  return lines.length === 0
    ? ["No indicator changed."]
    : [`Indicators changed (${lines.length}):`, ...lines];
}

// Each changed indicator as a person reads it: the fields a delete changes,
// before and after, by their labels.
function changeRows(effects: DeleteEffects, entries: Entry[]) {
  const labelOf = (kind: HfaTaxonomyKind, id: string) =>
    entries.find((e) => e.kind === kind && e.id === id)?.label ?? id;
  const noneFeminine = t3({ en: "none", fr: "aucune", pt: "nenhuma" });
  const noneMasculine = t3({ en: "none", fr: "aucun", pt: "nenhum" });
  const list = (
    field: string,
    kind: HfaTaxonomyKind,
    ids: string[],
    none: string,
  ) => `${field}: ${ids.map((id) => labelOf(kind, id)).join(", ") || none}`;
  return effects.changed.map((c) => {
    const before: string[] = [];
    const after: string[] = [];
    if (c.category) {
      before.push(`${kindLabel("category")}: ${c.category.label}`);
      after.push(`${kindLabel("category")}: ${noneFeminine}`);
    }
    if (c.subCategory) {
      before.push(`${kindLabel("sub_category")}: ${c.subCategory.label}`);
      after.push(`${kindLabel("sub_category")}: ${noneFeminine}`);
    }
    if (c.services.length > 0) {
      const field = t3({
        en: "Service categories",
        fr: "Catégories de service",
        pt: "Categorias de serviço",
      });
      const held = c.indicator.serviceCategoryIds;
      before.push(list(field, "service_category", held, noneFeminine));
      after.push(
        list(
          field,
          "service_category",
          held.filter((id) => !c.services.some((s) => s.id === id)),
          noneFeminine,
        ),
      );
    }
    if (c.items.length > 0) {
      const field = t3({
        en: "Variant code",
        fr: "Code par élément",
        pt: "Código por item",
      });
      before.push(list(field, "variant_item", c.heldItems, noneMasculine));
      after.push(
        list(
          field,
          "variant_item",
          c.heldItems.filter((id) => !c.items.some((s) => s.id === id)),
          noneMasculine,
        ),
      );
    }
    return {
      label: `${c.indicator.indicatorId}: ${
        composeHfaIndicatorLabel(c.indicator, "full")
      }`,
      before: before.join("; "),
      after: after.join("; "),
    };
  });
}

function changedSentence(effects: DeleteEffects): string {
  const m = effects.changed.length;
  if (m === 0) {
    return t3({
      en: "No indicator changes.",
      fr: "Aucun indicateur ne change.",
      pt: "Nenhum indicador muda.",
    });
  }
  const count = plural(m, {
    one: t3({
      en: "1 indicator changes, as listed below.",
      fr: "1 indicateur change, comme indiqué ci-dessous.",
      pt: "1 indicador muda, como indicado abaixo.",
    }),
    other: t3({
      en: `${m} indicators change, as listed below.`,
      fr: `${m} indicateurs changent, comme indiqué ci-dessous.`,
      pt: `${m} indicadores mudam, como indicado abaixo.`,
    }),
  });
  const state = effects.changed.some((c) => c.services.length > 0)
    ? t3({
      en:
        "Those whose service categories change will need AI verification. The others keep their verification state.",
      fr:
        "Ceux dont les catégories de service changent nécessiteront une vérification par l'IA. Les autres gardent leur état de vérification.",
      pt:
        "Os que mudam de categorias de serviço vão requerer verificação pela IA. Os outros mantêm o seu estado de verificação.",
    })
    : t3({
      en: "Each keeps its verification state.",
      fr: "Chacun garde son état de vérification.",
      pt: "Cada um mantém o seu estado de verificação.",
    });
  return `${count} ${state}`;
}

export function buildHfaTaxonomyTools() {
  return [
    createAITool({
      viewRegistry: copilotViews,
      ...copilotToolContract("update_hfa_taxonomy"),
      handler: async (input) => {
        const [taxonomy, indicators, dictionary] = await Promise.all([
          loadTaxonomy(),
          loadIndicators(),
          loadDictionary(),
        ]);
        const { planned, problems } = planTaxonomyWrites(
          input.operations,
          entriesOf(taxonomy),
          {
            indicators,
            variableIds: new Set(
              dictionary.timePoints.flatMap((tp) =>
                tp.variables.map((v) => v.variableId)
              ),
            ),
          },
        );
        if (problems.length > 0) {
          throw new AIToolFailure(
            `Nothing was saved. Fix these and call again:\n${
              problems.join("\n")
            }`,
          );
        }
        for (const [i, p] of planned.entries()) {
          const res = await p.save?.();
          if (res !== undefined && !res.success) {
            throw new AIToolFailure(
              [
                `Operation ${i + 1} failed: ${res.err}`,
                `Saved before it: ${
                  planned.slice(0, i).map((s) => s.done).join(" ") || "nothing"
                }`,
                `Not saved: operation ${i + 1} and every one after it.`,
              ].join("\n"),
            );
          }
        }
        return planned.map((p) => p.done).join("\n");
      },
      inProgressLabel: t3({
        en: "Updating the HFA categories and variant groups...",
        fr: "Mise à jour des catégories et groupes de variantes HFA...",
        pt: "A atualizar as categorias e grupos de variantes HFA...",
      }),
      successMessage: t3({
        en: "Updated the HFA categories and variant groups",
        fr: "Catégories et groupes de variantes HFA mis à jour",
        pt: "Categorias e grupos de variantes HFA atualizados",
      }),
    }),

    createAITool({
      viewRegistry: copilotViews,
      ...copilotToolContract("delete_hfa_taxonomy"),
      approval: {
        propose: async (input) => {
          const [taxonomy, indicators, variantCode] = await Promise.all([
            loadTaxonomy(),
            loadIndicators(),
            loadAllVariantCode(),
          ]);
          const entries = entriesOf(taxonomy);
          const problems: string[] = [];
          const deletes = [
            ...new Map(
              input.deletes.map((d) => [`${d.kind}:${d.id}`, d]),
            ).values(),
          ].flatMap((d) => {
            const entry = entries.find((e) =>
              e.kind === d.kind && e.id === d.id
            );
            if (entry === undefined) {
              problems.push(
                `No ${KIND_NAME[d.kind]} "${d.id}". Ids: ${
                  idsOf(entries, d.kind)
                }.`,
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
          if (problems.length > 0) {
            throw new AIToolFailure(
              `Not proposed; nothing was deleted:\n${problems.join("\n")}`,
            );
          }
          const effects = deleteEffects(
            deletes,
            entries,
            indicators,
            variantCode,
          );
          const deletedText = (done: Entry[], fx: DeleteEffects) => [
            ...done.map((e) => `Deleted ${entryText(e)}.`),
            ...fx.cascaded.map((c) =>
              `Deleted ${entryText(c)} with ${
                KIND_NAME[c.with.kind]
              } ${c.with.id}.`
            ),
            ...describeEffectsForAI(fx),
          ];
          return {
            preview: {
              title: t3({
                en: "Delete HFA categories and variant groups",
                fr: "Supprimer des catégories et groupes de variantes HFA",
                pt: "Eliminar categorias e grupos de variantes HFA",
              }),
              description: `${
                t3({
                  en: "This cannot be undone.",
                  fr: "Cette action est irréversible.",
                  pt: "Esta ação não pode ser desfeita.",
                })
              } ${changedSentence(effects)}`,
              changes: [
                ...deletes.map((e) => ({
                  label: `${kindLabel(e.kind)}: ${e.label} (${e.id})`,
                  after: t3({ en: "deleted", fr: "supprimé", pt: "eliminado" }),
                })),
                ...effects.cascaded.map((c) => ({
                  label: `${kindLabel(c.kind)}: ${c.label} (${c.id})`,
                  after: t3({
                    en: `deleted with ${c.with.label}`,
                    fr: `supprimé avec ${c.with.label}`,
                    pt: `eliminado com ${c.with.label}`,
                  }),
                })),
                ...changeRows(effects, entries),
              ],
              intent: "danger",
              confirmLabel: t3({
                en: "Delete",
                fr: "Supprimer",
                pt: "Eliminar",
              }),
            },
            commit: async () => {
              for (const [i, d] of deletes.entries()) {
                const res = await saveDelete(d);
                if (!res.success) {
                  const done = deletes.slice(0, i);
                  const fx = deleteEffects(
                    done,
                    entries,
                    indicators,
                    variantCode,
                  );
                  const left = deletes.slice(i).filter((e) =>
                    !fx.cascaded.some((c) => c.kind === e.kind && c.id === e.id)
                  );
                  throw new AIToolFailure(
                    [
                      `Failed to delete ${entryText(d)}: ${res.err}`,
                      ...deletedText(done, fx),
                      `Not deleted: ${left.map(entryText).join(", ")}.`,
                    ].join("\n"),
                  );
                }
              }
              return deletedText(deletes, effects).join("\n");
            },
          };
        },
        presentation: "modal",
      },
      inProgressLabel: t3({
        en: "Proposing to delete HFA categories and variant groups...",
        fr:
          "Proposition de supprimer des catégories et groupes de variantes HFA...",
        pt: "A propor eliminar categorias e grupos de variantes HFA...",
      }),
    }),
  ];
}
