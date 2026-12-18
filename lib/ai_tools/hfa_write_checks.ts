import type { z } from "zod";
import { AIToolFailure } from "@timroberton/panther";
import type { hfaIndicatorReviewInputSchema } from "../api-routes/instance/hfa_indicators.ts";
import {
  composeHfaVariantColumnName,
  describeHfaFieldIssue,
  foldHfaCodeSnippets,
  type HfaFieldIssue,
  hfaIndicatorBasis,
  hfaIndicatorsStatus,
  type HfaIndicatorStatus,
  isHfaCodeError,
  isReservedHfaId,
} from "../hfa_indicator_code.ts";
import type {
  HfaDictionaryForValidation,
  HfaIndicatorCode,
  HfaIndicatorFields,
  HfaIndicatorVariantCode,
} from "../types/mod.ts";
import type {
  HfaCodeRoundInput,
  HfaIndicatorUpdateInput,
  HfaVariantRowInput,
} from "./contracts_hfa.ts";
import type { HfaTaxonomyInput } from "./format_hfa_indicators_for_ai.ts";

// What the copilot's HFA writes check before they save: create_hfa_indicators
// its new indicators and update_hfa_indicators its updates. Every check throws
// AIToolFailure, so a throw means nothing was saved. The update's save entries
// and its result are built here too, from what its checks return, and so is
// the create's result.

export type WriteState = {
  indicators: HfaIndicatorFields[];
  taxonomy: HfaTaxonomyInput;
  code: HfaIndicatorCode[];
  variantCode: HfaIndicatorVariantCode[];
  dictionary: HfaDictionaryForValidation;
};

// The indicator's basis in `state`.
function basisIn(state: WriteState, indicator: HfaIndicatorFields): string {
  const id = indicator.indicatorId;
  return hfaIndicatorBasis(
    indicator,
    state.code.filter((c) => c.indicatorId === id),
    state.variantCode.filter((c) => c.indicatorId === id),
  );
}

export function idList(ids: Iterable<string>): string {
  return [...ids].join(", ") || "(none)";
}

function groupItems(ind: HfaIndicatorFields, state: WriteState) {
  return state.taxonomy.variantItems.filter((i) =>
    i.groupId === ind.variantGroupId
  );
}

// Every round the rows name must be a round of the dataset, and every item
// they name must exist and be in the indicator's variant group.
function refuseUnknownRows(
  ind: HfaIndicatorFields,
  code: { timePoint: string }[],
  variantCode: { timePoint: string; itemId: string }[],
  state: WriteState,
): void {
  const where = `Indicator ${ind.indicatorId}`;
  const rounds = new Set(state.dictionary.timePoints.map((tp) => tp.timePoint));
  for (const r of [...code, ...variantCode]) {
    if (!rounds.has(r.timePoint)) {
      throw new AIToolFailure(
        `${where}: time point "${r.timePoint}" is not a round of the dataset. Rounds: ${
          idList(rounds)
        }.`,
      );
    }
  }
  const items = groupItems(ind, state);
  for (const v of variantCode) {
    if (!state.taxonomy.variantItems.some((i) => i.id === v.itemId)) {
      throw new AIToolFailure(
        `${where}: variant item "${v.itemId}" does not exist.`,
      );
    }
    if (!items.some((i) => i.id === v.itemId)) {
      throw new AIToolFailure(
        `${where}: variant item "${v.itemId}" is not in the indicator's variant group "${
          ind.variantGroupId ?? "(none)"
        }". Its items: ${idList(items.map((i) => i.id))}.`,
      );
    }
  }
}

// What create refuses for a new indicator, and update for a merged one: every
// id the indicator or its code names must exist and fit, and its composed
// variant columns must be free.
export function refuseUnfitIndicator(
  ind: HfaIndicatorFields,
  code: HfaCodeRoundInput[],
  variantCode: HfaVariantRowInput[],
  state: WriteState,
): void {
  const t = state.taxonomy;
  const id = ind.indicatorId;
  const where = `Indicator ${id}`;
  if (
    ind.categoryId !== null &&
    !t.categories.some((c) => c.id === ind.categoryId)
  ) {
    throw new AIToolFailure(
      `${where}: category "${ind.categoryId}" does not exist. Valid: ${
        idList(t.categories.map((c) => c.id))
      }.`,
    );
  }
  if (ind.subCategoryId !== null) {
    const sub = t.subCategories.find((s) => s.id === ind.subCategoryId);
    if (sub === undefined) {
      throw new AIToolFailure(
        `${where}: sub-category "${ind.subCategoryId}" does not exist.`,
      );
    }
    if (sub.categoryId !== ind.categoryId) {
      throw new AIToolFailure(
        `${where}: sub-category "${sub.id}" belongs to category "${sub.categoryId}", not "${
          ind.categoryId ?? "(none)"
        }".`,
      );
    }
  }
  const badServices = ind.serviceCategoryIds.filter((s) =>
    !t.serviceCategories.some((c) => c.id === s)
  );
  if (badServices.length > 0) {
    throw new AIToolFailure(
      `${where}: service categories do not exist: ${
        badServices.join(", ")
      }. Valid: ${idList(t.serviceCategories.map((c) => c.id))}.`,
    );
  }
  if (
    ind.variantGroupId !== null &&
    !t.variantGroups.some((g) => g.id === ind.variantGroupId)
  ) {
    throw new AIToolFailure(
      `${where}: variant group "${ind.variantGroupId}" does not exist. Valid: ${
        idList(t.variantGroups.map((g) => g.id))
      }.`,
    );
  }
  refuseUnknownRows(ind, code, variantCode, state);
  const indicatorIds = new Set(state.indicators.map((i) => i.indicatorId));
  const variableIds = new Set(
    state.dictionary.timePoints.flatMap((tp) =>
      tp.variables.map((v) => v.variableId)
    ),
  );
  for (const item of groupItems(ind, state)) {
    const column = composeHfaVariantColumnName(id, item.id);
    if (
      isReservedHfaId(column) || indicatorIds.has(column) ||
      variableIds.has(column)
    ) {
      throw new AIToolFailure(
        `${where}: the variant column "${column}" for item "${item.id}" is reserved or names an existing indicator or survey variable; choose another group.`,
      );
    }
  }
}

export function issueLine(
  r: { timePoint: string },
  i: HfaFieldIssue,
): string {
  return `${r.timePoint} ${describeHfaFieldIssue(i)}`;
}

// The key of one field a write touches, matched against the issues the status
// core finds in it.
function fieldKey(
  timePoint: string,
  field: HfaFieldIssue["field"],
  itemId = "",
): string {
  return `${timePoint}|${field}|${itemId}`;
}

// The status of `ids` over a state with their code in place.
export function statusOver(
  state: WriteState,
  indicators: HfaIndicatorFields[],
  code: HfaIndicatorCode[],
  variantCode: HfaIndicatorVariantCode[],
  ids: Iterable<string>,
): Map<string, HfaIndicatorStatus> {
  return hfaIndicatorsStatus({
    indicators,
    code,
    variantCode,
    variantItems: state.taxonomy.variantItems,
    dictionary: state.dictionary,
    only: new Set(ids),
  });
}

const SCALAR_FIELDS = [
  "shortLabel",
  "definition",
  "type",
  "aggregation",
  "categoryId",
  "subCategoryId",
  "serviceCategoryIds",
  "variantGroupId",
] as const satisfies readonly (
  & keyof HfaIndicatorUpdateInput
  & keyof HfaIndicatorFields
)[];

function scalarText(value: string | string[] | null): string {
  return Array.isArray(value) ? `[${value.join(", ")}]` : value ?? "(none)";
}

function firstDuplicate(keys: string[]): string | undefined {
  const seen = new Set<string>();
  return keys.find((k) => seen.has(k) || !seen.add(k));
}

function codeKey(
  code: HfaCodeRoundInput[],
  variantCode: HfaVariantRowInput[],
): string {
  return JSON.stringify([
    code.map((c) => [c.timePoint, c.code.trim(), c.filterCode?.trim() ?? ""])
      .sort(),
    variantCode.map((v) => [v.timePoint, v.itemId, v.code.trim()]).sort(),
  ]);
}

export function refuseDuplicateRows(
  id: string,
  code: { timePoint: string }[],
  variantCode: HfaVariantRowInput[],
): void {
  const duplicateRound = firstDuplicate(code.map((r) => r.timePoint));
  if (duplicateRound !== undefined) {
    throw new AIToolFailure(
      `${id}: round "${duplicateRound}" is listed twice; list each round once.`,
    );
  }
  const duplicateRow = firstDuplicate(
    variantCode.map((r) => `${r.timePoint} / ${r.itemId}`),
  );
  if (duplicateRow !== undefined) {
    throw new AIToolFailure(
      `${id}: variant row "${duplicateRow}" is listed twice; list each row once.`,
    );
  }
}

// One update entry merged onto fresh state, with the editor's semantics: a
// category change clears a sub-category that no longer fits, a group change
// drops the previous group's variant code, and code is patched as the tool's
// description states. `writtenFields` keys the fields the entry writes
// (`round|field|item`), the ones whose errors refuse the call. The entry's
// code is folded first, as the save will store it, so a change of case alone
// is no change and the report shows the stored text. `basis` is the
// indicator's basis once the save is done. For an entry that changes nothing
// it is the basis the entry gave, which the check found current, because the
// save stores nothing of it, and a given snippet that differs from the stored
// one only in whitespace merges to code no save stores.
function mergeUpdate<T extends HfaIndicatorUpdateInput>(
  given: T,
  before: HfaIndicatorFields,
  state: WriteState,
) {
  const u: HfaIndicatorUpdateInput = {
    ...given,
    code: given.code?.map(foldHfaCodeSnippets),
    variantCode: given.variantCode?.map(foldHfaCodeSnippets),
  };
  const id = before.indicatorId;
  refuseDuplicateRows(id, u.code ?? [], u.variantCode ?? []);
  const codeBefore: HfaCodeRoundInput[] = state.code
    .filter((c) => c.indicatorId === id)
    .map((c) => ({
      timePoint: c.timePoint,
      code: c.code,
      filterCode: c.filterCode,
    }));
  const variantCodeBefore: HfaVariantRowInput[] = state.variantCode
    .filter((c) => c.indicatorId === id)
    .map((c) => ({ timePoint: c.timePoint, itemId: c.itemId, code: c.code }));

  const after: HfaIndicatorFields = { ...before };
  for (const key of SCALAR_FIELDS) {
    const value = u[key];
    if (value !== undefined) Object.assign(after, { [key]: value });
  }
  const report: string[] = [];
  if (u.subCategoryId === undefined && after.subCategoryId !== null) {
    const sub = state.taxonomy.subCategories.find((s) =>
      s.id === after.subCategoryId
    );
    if (sub === undefined || sub.categoryId !== after.categoryId) {
      report.push(
        `subCategoryId: cleared ("${after.subCategoryId}" belonged to the previous category)`,
      );
      after.subCategoryId = null;
    }
  }
  const groupChanged = after.variantGroupId !== before.variantGroupId;
  const dropped = groupChanged ? variantCodeBefore : [];
  if (dropped.length > 0) {
    report.push(
      `variant code of the previous group dropped: ${
        dropped.map((v) => `${v.timePoint} ${v.itemId}`).join(", ")
      }`,
    );
  }

  const writtenFields = new Set<string>();
  const rounds = new Map(codeBefore.map((c) => [c.timePoint, { ...c }]));
  for (const r of u.code ?? []) {
    if (r.code === undefined && r.filterCode === undefined) {
      throw new AIToolFailure(
        `${id}: round "${r.timePoint}" names neither code nor filter code.`,
      );
    }
    const round = rounds.get(r.timePoint) ??
      { timePoint: r.timePoint, code: "" };
    if (r.code !== undefined) {
      round.code = r.code;
      writtenFields.add(fieldKey(r.timePoint, "code"));
    }
    if (r.filterCode !== undefined) {
      round.filterCode = r.filterCode || undefined;
      writtenFields.add(fieldKey(r.timePoint, "filterCode"));
    }
    // Clearing a round's code orphans its variant rows, so the call writes
    // them too and their errors refuse it.
    if (r.code !== undefined && !r.code.trim()) {
      for (const v of variantCodeBefore) {
        if (v.timePoint === r.timePoint) {
          writtenFields.add(fieldKey(r.timePoint, "variantCode", v.itemId));
        }
      }
    }
    if (
      (r.code === "" && !r.filterCode) ||
      (!round.code.trim() && !round.filterCode?.trim())
    ) {
      rounds.delete(r.timePoint);
    } else {
      rounds.set(r.timePoint, round);
    }
  }
  const code = [...rounds.values()];
  const rows = new Map(
    (groupChanged ? [] : variantCodeBefore).map((
      v,
    ) => [`${v.timePoint}|${v.itemId}`, v]),
  );
  for (const v of u.variantCode ?? []) {
    const key = `${v.timePoint}|${v.itemId}`;
    if (v.code.trim() === "") rows.delete(key);
    else rows.set(key, v);
    writtenFields.add(fieldKey(v.timePoint, "variantCode", v.itemId));
  }
  const variantCode = [...rows.values()];

  const fieldsChanged = SCALAR_FIELDS.some((key) =>
    scalarText(after[key]) !== scalarText(before[key])
  );
  for (const key of SCALAR_FIELDS) {
    if (u[key] === undefined) continue;
    const b = scalarText(before[key]);
    const a = scalarText(after[key]);
    report.push(b === a ? `${key}: no change` : `${key}: "${b}" → "${a}"`);
  }
  const roundText = (c: HfaCodeRoundInput | undefined) =>
    c === undefined
      ? "(none)"
      : c.filterCode?.trim()
      ? `${c.code.trim()} [filter: ${c.filterCode.trim()}]`
      : c.code.trim();
  for (const r of u.code ?? []) {
    const b = roundText(codeBefore.find((c) => c.timePoint === r.timePoint));
    const a = roundText(rounds.get(r.timePoint));
    report.push(
      b === a
        ? `${r.timePoint} code: no change`
        : `${r.timePoint} code: "${b}" → "${a}"`,
    );
  }
  for (const v of u.variantCode ?? []) {
    const b = variantCodeBefore.find((c) =>
      c.timePoint === v.timePoint && c.itemId === v.itemId
    )?.code.trim() ?? "(none)";
    const a = rows.get(`${v.timePoint}|${v.itemId}`)?.code.trim() ?? "(none)";
    report.push(
      b === a && !groupChanged
        ? `${v.timePoint} variant ${v.itemId}: no change`
        : `${v.timePoint} variant ${v.itemId}: "${b}" → "${a}"`,
    );
  }
  const codeChanged = codeKey(code, variantCode) !==
    codeKey(codeBefore, variantCodeBefore);
  const changed = fieldsChanged || codeChanged;
  return {
    given,
    after,
    code,
    variantCode,
    writtenFields,
    report,
    changed,
    basis: changed ? hfaIndicatorBasis(after, code, variantCode) : given.basis,
    // What the save writes: main or variant code only where the entry wrote
    // it, so an omitted list keeps the stored rows.
    edit: {
      indicator: after,
      code: u.code === undefined ? undefined : code,
      variantCode: u.variantCode === undefined ? undefined : variantCode,
    },
  };
}

type HfaUpdateMerge<T extends HfaIndicatorUpdateInput> = ReturnType<
  typeof mergeUpdate<T>
>;

type HfaUpdateCheck<T extends HfaIndicatorUpdateInput> = {
  merged: HfaUpdateMerge<T>[];
  changed: HfaUpdateMerge<T>[];
  warnings: string[];
  leftInPlace: string[];
};

// Every entry merged onto `state` in the order given, `changed` those that
// change their indicator; an entry that names no field changes nothing. Every
// entry's basis must be its indicator's basis in `state`, checked before any
// merge, so the merge, the report and the error checks all concern the
// version the copilot judged. The changed entries must name ids that fit,
// every entry's rows must name rounds and items that exist, a row it clears
// included, and no changed entry may write a field the status core finds an
// error in. Every other issue of an entry's indicator is reported: one in a
// field a changed entry writes as a warning, the rest, an unchanged entry's
// included, as left in place.
export function checkHfaIndicatorUpdates<T extends HfaIndicatorUpdateInput>(
  updates: T[],
  state: WriteState,
): HfaUpdateCheck<T> {
  const byId = new Map(state.indicators.map((i) => [i.indicatorId, i]));
  const seen = new Set<string>();
  const entries = updates.map((u) => {
    const before = byId.get(u.indicatorId);
    if (before === undefined) {
      throw new AIToolFailure(
        `Unknown indicator "${u.indicatorId}". get_hfa_indicators lists the ids.`,
      );
    }
    if (seen.has(u.indicatorId)) {
      throw new AIToolFailure(
        `Indicator "${u.indicatorId}" is listed twice; give each indicator one entry.`,
      );
    }
    seen.add(u.indicatorId);
    return { u, before };
  });
  const stale = entries
    .filter(({ u, before }) => u.basis !== basisIn(state, before))
    .map(({ u }) => u.indicatorId);
  if (stale.length > 0) {
    throw new AIToolFailure(
      `Nothing was saved: these indicators changed after the read your basis for them comes from: ${
        idList(stale)
      }. Read them again with get_hfa_indicator_details, judge them again and call again with their new basis.`,
    );
  }
  const merged = entries.map(({ u, before }) => mergeUpdate(u, before, state));
  const changed = merged.filter((m) => m.changed);
  const changedIds = new Set(changed.map((m) => m.after.indicatorId));
  const mergedById = new Map(merged.map((m) => [m.after.indicatorId, m]));
  const indicatorsAfter = state.indicators.map((i) =>
    mergedById.get(i.indicatorId)?.after ?? i
  );
  const after = { ...state, indicators: indicatorsAfter };
  for (const m of changed) {
    refuseUnfitIndicator(m.after, m.code, m.variantCode, after);
  }
  // A row that clears merges to nothing, so only the rows as given name it.
  for (const m of merged) {
    refuseUnknownRows(
      m.after,
      m.given.code ?? [],
      m.given.variantCode ?? [],
      after,
    );
  }
  const status = statusOver(
    after,
    indicatorsAfter,
    [
      ...state.code.filter((c) => !changedIds.has(c.indicatorId)),
      ...changed.flatMap((m) =>
        m.code.map((r) => ({ ...r, indicatorId: m.after.indicatorId }))
      ),
    ],
    [
      ...state.variantCode.filter((c) => !changedIds.has(c.indicatorId)),
      ...changed.flatMap((m) =>
        m.variantCode.map((r) => ({ ...r, indicatorId: m.after.indicatorId }))
      ),
    ],
    mergedById.keys(),
  );
  const written = new Map(changed.map((m) => [
    m.after.indicatorId,
    m.writtenFields,
  ]));
  const errors: string[] = [];
  const warnings: string[] = [];
  const leftInPlace: string[] = [];
  for (const [id, s] of status) {
    for (const r of s.rounds) {
      for (const i of r.issues) {
        const line = `${id} ${issueLine(r, i)}`;
        const writes = written.get(id)?.has(
          fieldKey(r.timePoint, i.field, i.itemId),
        );
        if (isHfaCodeError(i.kind) && writes) errors.push(line);
        else if (writes) warnings.push(line);
        else leftInPlace.push(line);
      }
    }
  }
  if (errors.length > 0) {
    throw new AIToolFailure(
      `Nothing was saved: the code you wrote has errors. Fix them and call again.\n${
        errors.join("\n")
      }`,
    );
  }
  return { merged, changed, warnings, leftInPlace };
}

// The entries of the update's one saveHfaIndicatorsBatch call: an edit only
// for the indicators the call changes, so an indicator recorded right as is
// keeps its `updated_at`, and each entry's given basis, so the server refuses
// the batch when an indicator changed after the read it comes from.
export function hfaUpdateSaveEntries<
  T extends
    & HfaIndicatorUpdateInput
    & z.infer<typeof hfaIndicatorReviewInputSchema>,
>(check: HfaUpdateCheck<T>) {
  return check.merged.map((m) => ({
    indicatorId: m.after.indicatorId,
    confidence: m.given.confidence,
    note: m.given.note,
    basis: m.given.basis,
    edit: m.changed ? m.edit : undefined,
  }));
}

export function formatHfaUpdateResult<T extends HfaIndicatorUpdateInput>(
  check: HfaUpdateCheck<T>,
): string {
  const ids = (merges: HfaUpdateMerge<T>[]) =>
    idList(merges.map((m) => m.after.indicatorId));
  return [
    ...check.merged.flatMap((m) => [
      `${m.after.indicatorId}: ${
        m.changed ? "edited" : "recorded right as is"
      } (basis ${m.basis})`,
      ...m.report.map((line) => `  ${line}`),
    ]),
    `Edited: ${ids(check.changed)}. Recorded right as is: ${
      ids(check.merged.filter((m) => !m.changed))
    }. Each needs human verification, with your confidence and note.`,
    ...(check.warnings.length > 0 ? ["Warnings:", ...check.warnings] : []),
    ...(check.leftInPlace.length > 0
      ? ["Issues left in place:", ...check.leftInPlace]
      : []),
  ].join("\n");
}

// Each id the route created, with its basis from the indicator, code and
// variant code the create sent, and each id another save took first.
export function formatHfaCreateResult(
  created: {
    indicator: HfaIndicatorFields;
    code: HfaCodeRoundInput[];
    variantCode: HfaVariantRowInput[];
  }[],
  createdIds: readonly string[],
  warnings: string[],
): string {
  const saved = new Set(createdIds);
  return [
    `Created: ${
      idList(
        created
          .filter((c) => saved.has(c.indicator.indicatorId))
          .map((c) =>
            `${c.indicator.indicatorId} (basis ${
              hfaIndicatorBasis(c.indicator, c.code, c.variantCode)
            })`
          ),
      )
    }. Each needs human verification, with your confidence and note.`,
    ...created
      .filter((c) => !saved.has(c.indicator.indicatorId))
      .map((c) =>
        `Not created: ${c.indicator.indicatorId} (${c.indicator.definition}): another save took this id first.`
      ),
    ...(warnings.length > 0 ? ["Warnings:", ...warnings] : []),
  ].join("\n");
}
