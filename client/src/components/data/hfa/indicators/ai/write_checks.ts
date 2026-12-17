import { AIToolFailure } from "panther";
import {
  composeHfaVariantColumnName,
  describeHfaFieldIssue,
  foldHfaCodeSnippets,
  type HfaCodeRoundInput,
  type HfaDictionaryForValidation,
  type HfaFieldIssue,
  type HfaIndicator,
  hfaIndicatorBasis,
  type HfaIndicatorCode,
  hfaIndicatorsStatus,
  type HfaIndicatorStatus,
  type HfaIndicatorUpdateInput,
  type HfaIndicatorVariantCode,
  type HfaTaxonomyInput,
  type HfaVariantRowInput,
  isHfaCodeError,
  isReservedHfaId,
} from "lib";
import {
  loadAllCode,
  loadAllVariantCode,
  loadDictionary,
  loadIndicators,
  loadTaxonomy,
} from "./read_input.ts";

// What the copilot's HFA writes check before they save: create_hfa_indicators
// its new indicators, update_hfa_indicators its updates, and
// review_hfa_indicators each answer's edit, through the update's checks. Every
// check throws AIToolFailure, so a throw means nothing was saved.

export type WriteState = {
  indicators: HfaIndicator[];
  taxonomy: HfaTaxonomyInput;
  code: HfaIndicatorCode[];
  variantCode: HfaIndicatorVariantCode[];
  dictionary: HfaDictionaryForValidation;
};

// The state a write judges against, read fresh.
export async function loadWriteState(): Promise<WriteState> {
  const [indicators, taxonomy, code, variantCode, dictionary] = await Promise
    .all([
      loadIndicators(),
      loadTaxonomy(),
      loadAllCode(),
      loadAllVariantCode(),
      loadDictionary(),
    ]);
  return { indicators, taxonomy, code, variantCode, dictionary };
}

// The basis a save of the indicator names: the indicator as `state`, which
// the write was checked against, holds it.
export function basisIn(state: WriteState, indicatorId: string): string {
  const indicator = state.indicators.find((i) => i.indicatorId === indicatorId);
  if (indicator === undefined) {
    throw new AIToolFailure(
      `Unknown indicator "${indicatorId}". get_hfa_indicators lists the ids.`,
    );
  }
  return hfaIndicatorBasis(
    indicator,
    state.code.filter((c) => c.indicatorId === indicatorId),
    state.variantCode.filter((c) => c.indicatorId === indicatorId),
  );
}

export function idList(ids: Iterable<string>): string {
  return [...ids].join(", ") || "(none)";
}

// What create refuses for a new indicator, and update for a merged one: every
// id the indicator or its code names must exist and fit, and its composed
// variant columns must be free.
export function refuseUnfitIndicator(
  ind: HfaIndicator,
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
  const items = t.variantItems.filter((i) => i.groupId === ind.variantGroupId);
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
  for (const v of variantCode) {
    if (!t.variantItems.some((i) => i.id === v.itemId)) {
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
  const indicatorIds = new Set(state.indicators.map((i) => i.indicatorId));
  const variableIds = new Set(
    state.dictionary.timePoints.flatMap((tp) =>
      tp.variables.map((v) => v.variableId)
    ),
  );
  for (const item of items) {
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
  indicators: HfaIndicator[],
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
  & keyof HfaIndicator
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

export function namesAnHfaField(u: HfaIndicatorUpdateInput): boolean {
  return SCALAR_FIELDS.some((key) => u[key] !== undefined) ||
    u.code !== undefined || u.variantCode !== undefined;
}

// One update entry merged onto fresh state, with the editor's semantics: a
// category change clears a sub-category that no longer fits, a group change
// drops the previous group's variant code, and code is patched as the tool's
// description states. `writtenFields` keys the fields the entry writes
// (`round|field|item`), the ones whose errors refuse the call. The entry's
// code is folded first, as the save will store it, so a change of case alone
// is no change and the report shows the stored text.
function mergeUpdate<T extends HfaIndicatorUpdateInput>(
  given: T,
  before: HfaIndicator,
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

  const after: HfaIndicator = { ...before };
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
  return {
    given,
    after,
    code,
    variantCode,
    writtenFields,
    report,
    changed: fieldsChanged || codeChanged,
    // What the save writes: main or variant code only where the entry wrote
    // it, so an omitted list keeps the stored rows.
    edit: {
      indicator: after,
      code: u.code === undefined ? undefined : code,
      variantCode: u.variantCode === undefined ? undefined : variantCode,
    },
  };
}

export type HfaUpdateMerge<T extends HfaIndicatorUpdateInput> = ReturnType<
  typeof mergeUpdate<T>
>;

// Every entry merged onto `state` in the order given, `changed` those that
// change their indicator. The changed entries must name ids that fit and
// write no field the status core finds an error in; issues in fields they
// leave alone, and every result-type warning, are reported.
export function checkHfaIndicatorUpdates<T extends HfaIndicatorUpdateInput>(
  updates: T[],
  state: WriteState,
): {
  merged: HfaUpdateMerge<T>[];
  changed: HfaUpdateMerge<T>[];
  warnings: string[];
  leftInPlace: string[];
} {
  const byId = new Map(state.indicators.map((i) => [i.indicatorId, i]));
  const seen = new Set<string>();
  const merged = updates.map((u) => {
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
    if (!namesAnHfaField(u)) {
      throw new AIToolFailure(
        `The entry for "${u.indicatorId}" names no field to change.`,
      );
    }
    return mergeUpdate(u, before, state);
  });
  const changed = merged.filter((m) => m.changed);
  if (changed.length === 0) {
    return { merged, changed, warnings: [], leftInPlace: [] };
  }
  const changedIds = new Set(changed.map((m) => m.after.indicatorId));
  const indicatorsAfter = state.indicators.map((i) =>
    merged.find((m) => m.after.indicatorId === i.indicatorId)?.after ?? i
  );
  const after = { ...state, indicators: indicatorsAfter };
  for (const m of changed) {
    refuseUnfitIndicator(m.after, m.code, m.variantCode, after);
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
    changedIds,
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
