import {
  AIToolFailure,
  createAITool,
  foldString,
  getSearchTokens,
  matchesSearch,
  plural,
} from "panther";
import {
  AI_HFA_DETAILS_MAX,
  composeHfaIndicatorLabel,
  copilotToolContract,
  filterHfaIndicatorsByVerification,
  foldHfaCodeSnippets,
  formatHfaIndicatorDetailsForAI,
  formatHfaIndicatorListForAI,
  formatHfaVariableDetailsForAI,
  formatHfaVariableListForAI,
  HFA_STRUCTURAL_VARIABLE_IDS,
  type HfaDictionaryForValidation,
  type HfaIndicator,
  hfaIndicatorCodeIdentifiers,
  type HfaIndicatorStatus,
  type HfaTaxonomyInput,
  hfaVariableUsage,
  isHfaCodeError,
  nextHfaIndicatorId,
  t3,
} from "lib";
import { serverActions } from "~/server_actions";
import { copilotViews } from "~/components/instance/copilot/mod.ts";
import {
  loadAllCode,
  loadAllVariantCode,
  loadIndicators,
  loadReadInput,
} from "./read_input.ts";
import { buildHfaReviewTool } from "./review_tool.tsx";
import { buildHfaTaxonomyTools } from "./taxonomy_tools.ts";
import {
  basisIn,
  checkHfaIndicatorUpdates,
  idList,
  issueLine,
  loadWriteState,
  refuseDuplicateRows,
  refuseUnfitIndicator,
  statusOver,
} from "./write_checks.ts";

function refuseOverCap(ids: string[], what: string): void {
  if (ids.length > AI_HFA_DETAILS_MAX) {
    throw new AIToolFailure(
      `At most ${AI_HFA_DETAILS_MAX} ${what} per call; ${ids.length} were given. Split the ids across calls.`,
    );
  }
}

function refuseUnknownTimePoint(
  timePoint: string | undefined,
  dictionary: HfaDictionaryForValidation,
): void {
  if (
    timePoint !== undefined &&
    !dictionary.timePoints.some((tp) => tp.timePoint === timePoint)
  ) {
    throw new AIToolFailure(
      `Time point "${timePoint}" is not a round of the dataset. Rounds: ${
        dictionary.timePoints.map((tp) => tp.timePoint).join(", ") || "(none)"
      }.`,
    );
  }
}

function taxonomyLabels(taxonomy: HfaTaxonomyInput): Map<string, string> {
  return new Map(
    [
      ...taxonomy.categories,
      ...taxonomy.subCategories,
      ...taxonomy.serviceCategories,
    ].map((t) => [t.id, t.label]),
  );
}

// The manager's search text: the id, both labels and the category,
// sub-category and service-category labels.
function indicatorSearchText(
  ind: HfaIndicator,
  labels: Map<string, string>,
): string {
  const label = (id: string | null) => id === null ? "" : labels.get(id) ?? "";
  return [
    ind.indicatorId,
    ind.shortLabel,
    ind.definition,
    label(ind.categoryId),
    label(ind.subCategoryId),
    ...ind.serviceCategoryIds.map(label),
  ].join(" ");
}

function matchesStatus(
  status: HfaIndicatorStatus | undefined,
  wanted: "error" | "warning" | "inconsistent" | "none",
): boolean {
  if (status === undefined) return false;
  const has = (s: string) => status.rounds.some((r) => r.status === s);
  switch (wanted) {
    case "error":
      return has("error");
    case "warning":
      return has("warning") && !has("error");
    case "inconsistent":
      return !status.consistent;
    case "none":
      return status.rounds.every((r) => r.status === "none");
  }
}

function countIndicators(n: number): string {
  return `${n} ${
    plural(n, {
      one: t3({ en: "indicator", fr: "indicateur", pt: "indicador" }),
      other: t3({ en: "indicators", fr: "indicateurs", pt: "indicadores" }),
    })
  }`;
}

// The chat's HFA reads and HFA writes, gated by view through `availableIn`
// (the reads in the manager, the code editor and the Excel import; the writes
// in the manager alone), with the taxonomy's writes (taxonomy_tools.ts).
// Creates, updates and reviews save at once and record a review row for a
// person to verify; a reorder saves at once and changes no indicator; deletes
// ask in a dialog first.
// Who may call them refuses at the call through the chat's guard: the reads
// need `can_view_data` and the writes `can_configure_data`.

export function buildHfaIndicatorTools() {
  return [
    createAITool({
      viewRegistry: copilotViews,
      ...copilotToolContract("get_hfa_indicators"),
      handler: async (input) => {
        const read = await loadReadInput(false);
        const tokens = getSearchTokens(input.search ?? "");
        const labels = taxonomyLabels(read.taxonomy);
        const naming = input.namesVariable === undefined ? undefined : (() => {
          const usage = hfaVariableUsage(read.code, read.variantCode);
          return new Set(
            input.namesVariable.flatMap((v) =>
              [...(usage.get(v)?.values() ?? [])].flatMap((ids) => [...ids])
            ),
          );
        })();
        const listed = read.indicators.filter((ind) =>
          (input.categoryId === undefined ||
            ind.categoryId === input.categoryId) &&
          (input.serviceCategoryId === undefined ||
            ind.serviceCategoryIds.includes(input.serviceCategoryId)) &&
          (input.status === undefined ||
            matchesStatus(read.status.get(ind.indicatorId), input.status)) &&
          (!input.missingCategory || ind.categoryId === null) &&
          (!input.missingShortLabel || ind.shortLabel.trim() === "") &&
          (naming === undefined || naming.has(ind.indicatorId)) &&
          matchesSearch(foldString(indicatorSearchText(ind, labels)), tokens)
        );
        return formatHfaIndicatorListForAI(
          read,
          input.verification === undefined
            ? listed
            : filterHfaIndicatorsByVerification(
              listed,
              read.reviews,
              input.verification,
            ),
          {
            withIssues: input.status !== undefined,
            withCode: input.withCode === true,
            offset: input.offset ?? 0,
          },
        );
      },
      inProgressLabel: t3({
        en: "Getting the HFA indicators...",
        fr: "Récupération des indicateurs HFA...",
        pt: "A obter os indicadores HFA...",
      }),
      successMessage: t3({
        en: "Retrieved the HFA indicators",
        fr: "Indicateurs HFA récupérés",
        pt: "Indicadores HFA obtidos",
      }),
    }),

    createAITool({
      viewRegistry: copilotViews,
      ...copilotToolContract("get_hfa_indicator_details"),
      handler: async (input) => {
        const ids = [...new Set(input.indicatorIds)];
        refuseOverCap(ids, "indicators");
        const read = await loadReadInput(true);
        const known = new Set(read.indicators.map((i) => i.indicatorId));
        const unknown = ids.filter((id) => !known.has(id));
        if (unknown.length > 0) {
          throw new AIToolFailure(
            `Unknown indicator id(s): ${
              unknown.join(", ")
            }. get_hfa_indicators lists the ids.`,
          );
        }
        return formatHfaIndicatorDetailsForAI(read, ids);
      },
      inProgressLabel: t3({
        en: "Getting the details of HFA indicators...",
        fr: "Récupération du détail d'indicateurs HFA...",
        pt: "A obter o detalhe de indicadores HFA...",
      }),
      successMessage: (input) => {
        const indicators = countIndicators(new Set(input.indicatorIds).size);
        return t3({
          en: `Retrieved the details of ${indicators}`,
          fr: `Détail de ${indicators} récupéré`,
          pt: `Detalhe de ${indicators} obtido`,
        });
      },
    }),

    createAITool({
      viewRegistry: copilotViews,
      ...copilotToolContract("get_hfa_variables"),
      handler: async (input) => {
        const read = await loadReadInput(false);
        refuseUnknownTimePoint(input.timePoint, read.dictionary);
        const tokens = getSearchTokens(input.search ?? "");
        const rounds = read.dictionary.timePoints.filter((tp) =>
          input.timePoint === undefined || tp.timePoint === input.timePoint
        );
        const usage = hfaVariableUsage(read.code, read.variantCode);
        const searched = new Map<string, string[]>();
        const unusedIn = new Set<string>();
        for (const tp of rounds) {
          for (const v of tp.variables) {
            searched.set(v.variableId, [
              ...(searched.get(v.variableId) ?? [v.variableId]),
              v.variableLabel,
            ]);
            if (!usage.get(v.variableId)?.get(tp.timePoint)?.size) {
              unusedIn.add(v.variableId);
            }
          }
        }
        const ids = [...searched].filter(([id, texts]) =>
          matchesSearch(foldString(texts.join(" ")), tokens) &&
          (!input.unusedOnly ||
            (unusedIn.has(id) && !HFA_STRUCTURAL_VARIABLE_IDS.has(id)))
        ).map(([id]) => id);
        return formatHfaVariableListForAI(read, ids, input.offset ?? 0);
      },
      inProgressLabel: t3({
        en: "Getting the HFA survey variables...",
        fr: "Récupération des variables de l'enquête HFA...",
        pt: "A obter as variáveis do inquérito HFA...",
      }),
      successMessage: t3({
        en: "Retrieved the HFA survey variables",
        fr: "Variables de l'enquête HFA récupérées",
        pt: "Variáveis do inquérito HFA obtidas",
      }),
    }),

    createAITool({
      viewRegistry: copilotViews,
      ...copilotToolContract("get_hfa_variable_details"),
      handler: async (input) => {
        const ids = [...new Set(input.variableIds)];
        refuseOverCap(ids, "variables");
        const read = await loadReadInput(true);
        refuseUnknownTimePoint(input.timePoint, read.dictionary);
        return formatHfaVariableDetailsForAI(
          read,
          ids,
          input.timePoint,
        );
      },
      inProgressLabel: (input) => {
        const ids = [...new Set(input.variableIds)].join(", ");
        return t3({
          en: `Getting the details of ${ids}...`,
          fr: `Récupération du détail de ${ids}...`,
          pt: `A obter o detalhe de ${ids}...`,
        });
      },
      successMessage: (input) => {
        const ids = [...new Set(input.variableIds)].join(", ");
        return t3({
          en: `Retrieved the details of ${ids}`,
          fr: `Détail de ${ids} récupéré`,
          pt: `Detalhe de ${ids} obtido`,
        });
      },
    }),

    createAITool({
      viewRegistry: copilotViews,
      ...copilotToolContract("create_hfa_indicators"),
      handler: async (input) => {
        const state = await loadWriteState();
        const taken = new Set([
          ...state.indicators.map((i) => i.indicatorId),
          ...state.dictionary.timePoints.flatMap((tp) =>
            tp.variables.map((v) => v.variableId)
          ),
        ]);
        const created = input.indicators.map((ind) => {
          const indicatorId = nextHfaIndicatorId(taken);
          taken.add(indicatorId);
          const indicator: HfaIndicator = {
            indicatorId,
            categoryId: ind.categoryId ?? null,
            subCategoryId: ind.subCategoryId ?? null,
            serviceCategoryIds: ind.serviceCategoryIds ?? [],
            shortLabel: ind.shortLabel ?? "",
            definition: ind.definition,
            type: ind.type,
            aggregation: ind.aggregation,
            // The checks below take a whole indicator. The batch route takes
            // no sort order: it puts each new indicator at the end of the set.
            sortOrder: 0,
            variantGroupId: ind.variantGroupId ?? null,
          };
          return {
            indicator,
            code: (ind.code ?? []).map(foldHfaCodeSnippets),
            variantCode: (ind.variantCode ?? []).map(foldHfaCodeSnippets),
            review: {
              indicatorId,
              confidence: ind.confidence,
              note: ind.note,
            },
          };
        });
        const after = {
          ...state,
          indicators: [
            ...state.indicators,
            ...created.map((c) => c.indicator),
          ],
        };
        for (const c of created) {
          refuseDuplicateRows(c.indicator.indicatorId, c.code, c.variantCode);
          refuseUnfitIndicator(c.indicator, c.code, c.variantCode, after);
        }
        const newCode = created.flatMap((c) =>
          c.code.map((r) => ({ ...r, indicatorId: c.indicator.indicatorId }))
        );
        const newVariantCode = created.flatMap((c) =>
          c.variantCode.map((r) => ({
            ...r,
            indicatorId: c.indicator.indicatorId,
          }))
        );
        const status = statusOver(
          after,
          after.indicators,
          [...state.code, ...newCode],
          [...state.variantCode, ...newVariantCode],
          created.map((c) => c.indicator.indicatorId),
        );
        const errors = [...status].flatMap(([id, s]) =>
          s.rounds.flatMap((r) =>
            r.issues.filter((i) => isHfaCodeError(i.kind)).map((i) =>
              `${id} ${issueLine(r, i)}`
            )
          )
        );
        if (errors.length > 0) {
          throw new AIToolFailure(
            `Nothing was saved: the code has errors. Fix them and call again.\n${
              errors.join("\n")
            }`,
          );
        }
        const warnings = [...status].flatMap(([id, s]) =>
          s.rounds.flatMap((r) =>
            r.issues.map((i) => `${id} ${issueLine(r, i)}`)
          )
        );
        const res = await serverActions.batchUploadHfaIndicators({
          indicators: created.map((c) => c.indicator),
          code: newCode,
          variantCode: newVariantCode,
          reviews: created.map((c) => c.review),
        });
        if (!res.success) {
          throw new AIToolFailure(
            `Failed to create HFA indicators; nothing was created: ${res.err}`,
          );
        }
        const createdIds = new Set(res.data.createdIndicatorIds);
        return [
          `Created: ${
            idList(createdIds)
          }. Each needs human verification, with your confidence and note.`,
          ...created
            .filter((c) => !createdIds.has(c.indicator.indicatorId))
            .map((c) =>
              `Not created: ${c.indicator.indicatorId} (${c.indicator.definition}): another save took this id first.`
            ),
          ...(warnings.length > 0 ? ["Warnings:", ...warnings] : []),
        ].join("\n");
      },
      inProgressLabel: t3({
        en: "Creating HFA indicators...",
        fr: "Création d'indicateurs HFA...",
        pt: "A criar indicadores HFA...",
      }),
      successMessage: t3({
        en: "Created HFA indicators",
        fr: "Indicateurs HFA créés",
        pt: "Indicadores HFA criados",
      }),
    }),

    createAITool({
      viewRegistry: copilotViews,
      ...copilotToolContract("update_hfa_indicators"),
      handler: async (input) => {
        const state = await loadWriteState();
        const check = checkHfaIndicatorUpdates(input.updates, state);
        const res = await serverActions.saveHfaIndicatorsBatch({
          indicators: check.merged.map((m) => ({
            indicatorId: m.after.indicatorId,
            confidence: m.given.confidence,
            note: m.given.note,
            basis: basisIn(state, m.after.indicatorId),
            edit: m.changed ? m.edit : undefined,
          })),
        });
        if (!res.success) {
          throw new AIToolFailure(
            `Failed to update HFA indicators; nothing was saved: ${res.err}`,
          );
        }
        const rightAsIs = check.merged.filter((m) => !m.changed);
        return [
          ...check.merged.flatMap((m) => [
            `${m.after.indicatorId}: ${
              m.changed ? "edited" : "recorded right as is"
            }`,
            ...m.report.map((line) => `  ${line}`),
          ]),
          `Edited: ${
            idList(check.changed.map((m) => m.after.indicatorId))
          }. Recorded right as is: ${
            idList(rightAsIs.map((m) => m.after.indicatorId))
          }. Each needs human verification, with your confidence and note.`,
          ...(check.warnings.length > 0
            ? ["Warnings:", ...check.warnings]
            : []),
          ...(check.leftInPlace.length > 0
            ? ["Issues left in place:", ...check.leftInPlace]
            : []),
        ].join("\n");
      },
      inProgressLabel: t3({
        en: "Updating HFA indicators...",
        fr: "Mise à jour d'indicateurs HFA...",
        pt: "A atualizar indicadores HFA...",
      }),
      successMessage: t3({
        en: "Finished updating HFA indicators",
        fr: "Mise à jour des indicateurs HFA terminée",
        pt: "Atualização dos indicadores HFA concluída",
      }),
    }),

    createAITool({
      viewRegistry: copilotViews,
      ...copilotToolContract("delete_hfa_indicators"),
      approval: {
        propose: async (input) => {
          const ids = [...new Set(input.indicatorIds)];
          const [indicators, allCode, allVariantCode] = await Promise.all([
            loadIndicators(),
            loadAllCode(),
            loadAllVariantCode(),
          ]);
          const existing = new Map(indicators.map((i) => [i.indicatorId, i]));
          const unknown = ids.filter((v) => !existing.has(v));
          if (unknown.length > 0) {
            throw new AIToolFailure(
              `Unknown indicator(s): ${unknown.join(", ")}.`,
            );
          }
          const deleted = new Set(ids);
          const referencing = new Set<string>();
          for (const c of allCode) {
            if (deleted.has(c.indicatorId)) continue;
            const identifiers = [
              ...hfaIndicatorCodeIdentifiers(c.code),
              ...(c.filterCode
                ? hfaIndicatorCodeIdentifiers(c.filterCode)
                : []),
            ];
            if (identifiers.some((id) => deleted.has(id))) {
              referencing.add(c.indicatorId);
            }
          }
          // References living only in variant snippets must warn too: same
          // union as the manager's findReferencingIndicators.
          for (const c of allVariantCode) {
            if (deleted.has(c.indicatorId)) continue;
            if (
              hfaIndicatorCodeIdentifiers(c.code).some((id) => deleted.has(id))
            ) {
              referencing.add(c.indicatorId);
            }
          }
          const referencedBy = [...referencing].sort().join(", ");
          const referencedByNote = referencing.size > 0
            ? "\n\n" + t3({
              en:
                `Referenced by: ${referencedBy} — their code will fail validation.`,
              fr:
                `Référencés par : ${referencedBy} — leur code échouera à la validation.`,
              pt:
                `Referenciados por: ${referencedBy} — o código deles falhará na validação.`,
            })
            : "";
          return {
            preview: {
              title: t3({
                en: "Delete HFA indicators",
                fr: "Supprimer des indicateurs HFA",
                pt: "Eliminar indicadores HFA",
              }),
              description: t3({
                en: `Permanently delete ${countIndicators(ids.length)}?`,
                fr: `Supprimer définitivement ${countIndicators(ids.length)} ?`,
                pt: `Eliminar definitivamente ${countIndicators(ids.length)}?`,
              }) + referencedByNote,
              changes: ids.map((id) => ({
                label: `${id}: ${
                  composeHfaIndicatorLabel(existing.get(id)!, "full")
                }`,
                after: t3({ en: "deleted", fr: "supprimé", pt: "eliminado" }),
              })),
              intent: "danger",
              confirmLabel: t3({
                en: "Delete",
                fr: "Supprimer",
                pt: "Eliminar",
              }),
            },
            commit: async () => {
              const res = await serverActions.deleteHfaIndicators({
                indicatorIds: ids,
              });
              if (!res.success) {
                throw new AIToolFailure(
                  `Failed to delete HFA indicators: ${res.err}`,
                );
              }
              return [
                `Deleted: ${idList(ids)}.`,
                ...(referencing.size > 0
                  ? [
                    `Still referenced by: ${referencedBy}; their code names a deleted indicator.`,
                  ]
                  : []),
              ].join("\n");
            },
          };
        },
        presentation: "modal",
      },
      inProgressLabel: t3({
        en: "Proposing to delete HFA indicators...",
        fr: "Proposition de supprimer des indicateurs HFA...",
        pt: "A propor eliminar indicadores HFA...",
      }),
      successMessage: t3({
        en: "Not proposed: no indicator to delete",
        fr: "Non proposé : aucun indicateur à supprimer",
        pt: "Não proposto: nenhum indicador a eliminar",
      }),
    }),

    createAITool({
      viewRegistry: copilotViews,
      ...copilotToolContract("reorder_hfa_indicators"),
      handler: async (input) => {
        const res = await serverActions.reorderHfaIndicators({
          indicatorIds: input.indicatorIds,
        });
        if (!res.success) {
          throw new AIToolFailure(
            `Failed to reorder HFA indicators; nothing was saved: ${res.err}`,
          );
        }
        return `Put ${input.indicatorIds.length} indicators in the new set order.`;
      },
      inProgressLabel: t3({
        en: "Reordering the HFA indicators...",
        fr: "Réorganisation des indicateurs HFA...",
        pt: "A reordenar os indicadores HFA...",
      }),
      successMessage: t3({
        en: "Reordered the HFA indicators",
        fr: "Indicateurs HFA réorganisés",
        pt: "Indicadores HFA reordenados",
      }),
    }),

    ...buildHfaTaxonomyTools(),

    buildHfaReviewTool(),
  ];
}
