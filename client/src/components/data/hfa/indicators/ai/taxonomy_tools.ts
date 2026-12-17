import { AIToolFailure, createAITool, plural } from "panther";
import {
  type APIResponseNoData,
  checkHfaTaxonomyDeletes,
  composeHfaIndicatorLabel,
  copilotToolContract,
  describeHfaTaxonomyDeletesForAI,
  type HfaTaxonomyDelete,
  type HfaTaxonomyDeleteEffects,
  hfaTaxonomyDeleteEffects,
  hfaTaxonomyEntries,
  type HfaTaxonomyEntry,
  hfaTaxonomyEntryText,
  type HfaTaxonomyKind,
  type HfaTaxonomyPlannedWrite,
  type HfaTaxonomyReorder,
  planHfaTaxonomyWrites,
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

function saveCreate(e: HfaTaxonomyEntry): Promise<APIResponseNoData> {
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

function saveRename(e: HfaTaxonomyEntry): Promise<APIResponseNoData> {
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

function saveReorder(r: HfaTaxonomyReorder): Promise<APIResponseNoData> {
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

function saveWrite(
  w: NonNullable<HfaTaxonomyPlannedWrite["write"]>,
): Promise<APIResponseNoData> {
  switch (w.op) {
    case "create":
      return saveCreate(w.entry);
    case "rename":
      return saveRename(w.entry);
    case "reorder":
      return saveReorder(w.reorder);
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

function fieldText(name: string, value: string): string {
  return `${name}${t3({ en: ": ", fr: " : ", pt: ": " })}${value}`;
}

function deletedLabel(kind: HfaTaxonomyKind): string {
  return kind === "variant_group" || kind === "variant_item"
    ? t3({ en: "deleted", fr: "supprimé", pt: "eliminado" })
    : t3({ en: "deleted", fr: "supprimée", pt: "eliminada" });
}

function changeRows(
  effects: HfaTaxonomyDeleteEffects,
  entries: HfaTaxonomyEntry[],
) {
  const labelOf = (kind: HfaTaxonomyKind, id: string) =>
    entries.find((e) => e.kind === kind && e.id === id)?.label ?? id;
  const noneFeminine = t3({ en: "none", fr: "aucune", pt: "nenhuma" });
  const noneMasculine = t3({ en: "none", fr: "aucun", pt: "nenhum" });
  const list = (
    field: string,
    kind: HfaTaxonomyKind,
    ids: string[],
    none: string,
  ) => fieldText(field, ids.map((id) => labelOf(kind, id)).join(", ") || none);
  return effects.changed.map((c) => {
    const before: string[] = [];
    const after: string[] = [];
    if (c.category) {
      before.push(fieldText(kindLabel("category"), c.category.label));
      after.push(fieldText(kindLabel("category"), noneFeminine));
    }
    if (c.subCategory) {
      before.push(fieldText(kindLabel("sub_category"), c.subCategory.label));
      after.push(fieldText(kindLabel("sub_category"), noneFeminine));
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
      label: fieldText(
        c.indicator.indicatorId,
        composeHfaIndicatorLabel(c.indicator, "full"),
      ),
      before: before.join("; "),
      after: after.join("; "),
    };
  });
}

function changedSentence(effects: HfaTaxonomyDeleteEffects): string {
  const m = effects.changed.length;
  if (m === 0) {
    return t3({
      en: "No indicator changes.",
      fr: "Aucun indicateur ne change.",
      pt: "Nenhum indicador muda.",
    });
  }
  return plural(m, {
    one: t3({
      en:
        "1 indicator changes, as listed below, and will need AI verification.",
      fr:
        "1 indicateur change, comme indiqué ci-dessous, et nécessitera une vérification par l'IA.",
      pt:
        "1 indicador muda, como indicado abaixo, e vai requerer verificação pela IA.",
    }),
    other: t3({
      en:
        `${m} indicators change, as listed below, and will need AI verification.`,
      fr:
        `${m} indicateurs changent, comme indiqué ci-dessous, et nécessiteront une vérification par l'IA.`,
      pt:
        `${m} indicadores mudam, como indicado abaixo, e vão requerer verificação pela IA.`,
    }),
  });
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
        const { planned, problems } = planHfaTaxonomyWrites(
          input.operations,
          hfaTaxonomyEntries(taxonomy),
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
          const res = p.write === undefined
            ? undefined
            : await saveWrite(p.write);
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
          const entries = hfaTaxonomyEntries(taxonomy);
          const { deletes, problems } = checkHfaTaxonomyDeletes(
            input.deletes,
            entries,
            indicators,
          );
          if (problems.length > 0) {
            throw new AIToolFailure(
              `Not proposed; nothing was deleted:\n${problems.join("\n")}`,
            );
          }
          const effects = hfaTaxonomyDeleteEffects(
            deletes,
            entries,
            indicators,
            variantCode,
          );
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
                  label: fieldText(kindLabel(e.kind), `${e.label} (${e.id})`),
                  after: deletedLabel(e.kind),
                })),
                ...effects.cascaded.map((c) => ({
                  label: fieldText(kindLabel(c.kind), `${c.label} (${c.id})`),
                  after: `${deletedLabel(c.kind)} ${
                    t3({ en: "with", fr: "avec", pt: "com" })
                  } ${c.with.label}`,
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
                  const fx = hfaTaxonomyDeleteEffects(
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
                      `Failed to delete ${hfaTaxonomyEntryText(d)}: ${res.err}`,
                      ...describeHfaTaxonomyDeletesForAI(done, fx),
                      `Not deleted: ${
                        left.map(hfaTaxonomyEntryText).join(", ")
                      }.`,
                    ].join("\n"),
                  );
                }
              }
              return describeHfaTaxonomyDeletesForAI(deletes, effects).join(
                "\n",
              );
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
      successMessage: t3({
        en:
          "Not proposed: nothing to delete from the HFA categories and variant groups",
        fr:
          "Non proposé : rien à supprimer des catégories et groupes de variantes HFA",
        pt:
          "Não proposto: nada a eliminar das categorias e grupos de variantes HFA",
      }),
    }),
  ];
}
