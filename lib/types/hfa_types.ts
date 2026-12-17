import type { CsvOptions } from "@timroberton/panther";
import type { SentinelClass } from "../hfa_sentinel_classification.ts";
import type { HfaIndicatorReviewBefore } from "./_hfa_indicator_review_before.ts";

export type HfaIndicatorCategory = {
  id: string;
  label: string;
  sortOrder: number;
};

export type HfaIndicatorSubCategory = {
  id: string;
  categoryId: string;
  label: string;
  sortOrder: number;
};

export type HfaIndicatorServiceCategory = {
  id: string;
  label: string;
  sortOrder: number;
};

export type HfaIndicatorVariantGroup = {
  id: string;
  label: string;
  sortOrder: number;
};

export type HfaIndicatorVariantItem = {
  id: string;
  groupId: string;
  label: string;
  sortOrder: number;
};

// The five lists of the HFA taxonomy. A sub-category belongs to a category
// and a variant item to a variant group; the other three stand alone.
export const HFA_TAXONOMY_KINDS = [
  "category",
  "sub_category",
  "service_category",
  "variant_group",
  "variant_item",
] as const;
export type HfaTaxonomyKind = (typeof HFA_TAXONOMY_KINDS)[number];

export type HfaIndicator = {
  indicatorId: string;
  categoryId: string | null;
  subCategoryId: string | null;
  serviceCategoryIds: string[];
  shortLabel: string;
  definition: string;
  type: "binary" | "numeric";
  aggregation: "sum" | "avg";
  sortOrder: number;
  variantGroupId: string | null;
};

// An indicator as an indicator write gives it. Its place in the set order
// belongs to the set: a create appends it, and a reorder or the workbook
// import moves it.
export type HfaIndicatorFields = Omit<HfaIndicator, "sortOrder">;

export const HFA_INDICATOR_VERIFICATIONS = [
  "needs_ai_verification",
  "needs_human_verification",
  "verified",
] as const;
export type HfaIndicatorVerification =
  (typeof HFA_INDICATOR_VERIFICATIONS)[number];

export const HFA_INDICATOR_CONFIDENCES = [
  "check_closely",
  "quick_check",
] as const;
export type HfaIndicatorConfidence = (typeof HFA_INDICATOR_CONFIDENCES)[number];

// An indicator's current review row. An indicator with none needs AI
// verification, which is therefore never stored.
export type HfaIndicatorReview =
  | {
    indicatorId: string;
    state: "needs_human_verification";
    confidence: HfaIndicatorConfidence;
    note: string;
    before: HfaIndicatorReviewBefore | null;
  }
  | {
    indicatorId: string;
    state: "verified";
  };

export type HfaIndicatorCode = {
  indicatorId: string;
  timePoint: string;
  code: string;
  filterCode?: string | undefined;
};

// Per-item numerator code for an indicator's variant group. Filter code has no
// per-item slot: `filterCode` on the parent's HfaIndicatorCode row is shared
// by all items of that (indicator, time_point).
export type HfaIndicatorVariantCode = {
  indicatorId: string;
  timePoint: string;
  itemId: string;
  code: string;
};

// One round of the code editor's draft: its main code and filter.
export type HfaIndicatorEditorRound = {
  timePoint: string;
  code: string;
  filterCode: string;
};
// The code editor's unsaved state: its fields, the code per round, the
// variant group and the current group's non-empty variant rows. Its issues
// and consistency are the status core's, computed over it.
export type HfaIndicatorEditorDraft = {
  shortLabel: string;
  definition: string;
  type: "binary" | "numeric";
  aggregation: "sum" | "avg";
  categoryId: string | null;
  subCategoryId: string | null;
  serviceCategoryIds: string[];
  code: HfaIndicatorEditorRound[];
  variantGroupId: string | null;
  variantCode: { timePoint: string; itemId: string; code: string }[];
};
// A change to the code editor's draft: every field optional. A round not
// listed is kept, and in a listed round an omitted field is kept and an empty
// string clears it; a variant row's empty `code` removes it.
export type HfaIndicatorEditorPatch = {
  shortLabel?: string;
  definition?: string;
  type?: "binary" | "numeric";
  aggregation?: "sum" | "avg";
  categoryId?: string | null;
  subCategoryId?: string | null;
  serviceCategoryIds?: string[];
  variantGroupId?: string | null;
  code?: { timePoint: string; code?: string; filterCode?: string }[];
  variantCode?: { timePoint: string; itemId: string; code: string }[];
};

// The no-run / unreadable-run state: every taxonomy list empty.
export const EMPTY_HFA_TAXONOMY: HfaTaxonomyForAI = {
  categories: [],
  subCategories: [],
  serviceCategories: [],
  variantGroups: [],
  variantItems: [],
  timePoints: [],
  indicators: [],
};

// The package's HFA indicator taxonomy as the AI reads it:
// get_available_metrics writes it, its indicators up to AI_INLINE_LIST_MAX,
// and get_dimension_values joins an HFA indicator's facts from it. Sourced
// from the package's captured inputs, so it reflects the package's
// service-category scoping. Categories/sub-categories/service-categories carry
// their IDs so the model can query the hfa_category / hfa_sub_category /
// hfa_service_category disaggregations; indicators reference those IDs.
export type HfaTaxonomyForAI = {
  categories: { id: string; label: string }[];
  subCategories: { id: string; categoryId: string; label: string }[];
  serviceCategories: { id: string; label: string }[];
  // Variant groups/items feed the hfa_variant_item disaggregation: item ids are
  // the column's values, and indicators reference their group via variantGroupId.
  variantGroups: { id: string; label: string }[];
  variantItems: { id: string; groupId: string; label: string }[];
  // Time points are instance-wide (the whole instance shares HFA survey
  // rounds), not package-scoped. `id` is the time_point value used in data /
  // filters (the label PK); `periodId` is the period it maps to.
  timePoints: { id: string; label: string; periodId: string }[];
  indicators: {
    id: string;
    label: string;
    // Human description of the measurement, e.g. "% of facilities": rendered as
    // a separate annotation so the model knows what the value means.
    measure: string;
    categoryId: string | null;
    subCategoryId: string | null;
    serviceCategoryIds: string[];
    variantGroupId: string | null;
  }[];
};

// Payload for importing a full HFA indicator workbook (parsed client-side from
// an .xlsx). Row order in each list defines sort order.
export type HfaWorkbookImport = {
  categories: { id: string; label: string }[];
  subCategories: { id: string; categoryId: string; label: string }[];
  serviceCategories: { id: string; label: string }[];
  variantGroups: { id: string; label: string }[];
  variantItems: { id: string; groupId: string; label: string }[];
  indicators: {
    indicatorId: string;
    categoryId: string | null;
    subCategoryId: string | null;
    serviceCategoryIds: string[];
    shortLabel: string;
    definition: string;
    type: "binary" | "numeric";
    aggregation: "sum" | "avg";
    variantGroupId: string | null;
  }[];
  code: HfaIndicatorCode[];
  variantCode: HfaIndicatorVariantCode[];
  replaceAll: boolean;
};

export type HfaWorkbookImportResult = {
  imported: number;
  // Indicator ids in the workbook already stored when the import inserted
  // them, left untouched.
  skippedExisting: string[];
};

// A round's variables and their options. An option's `sentinelClass` is empty
// for a real answer, else the class the import gave its code.
export type HfaDictionaryForValidation = {
  timePoints: {
    timePoint: string;
    variables: {
      variableId: string;
      variableLabel: string;
      variableType: string;
    }[];
    values: {
      variableId: string;
      value: string;
      valueLabel: string;
      sentinelClass: SentinelClass | "";
    }[];
  }[];
};

export function hfaVariablesCsvTable(
  dictionary: HfaDictionaryForValidation,
): CsvOptions<string> {
  return {
    colHeaders: [
      "time_point",
      "variable_id",
      "variable_label",
      "variable_type",
      "value",
      "value_label",
    ],
    aoa: dictionary.timePoints.flatMap((tp) => {
      const valuesByVariable = Map.groupBy(tp.values, (v) => v.variableId);
      return tp.variables.flatMap((variable) => {
        const head = [
          tp.timePoint,
          variable.variableId,
          variable.variableLabel,
          variable.variableType,
        ];
        const values = valuesByVariable.get(variable.variableId);
        return values === undefined
          ? [[...head, "", ""]]
          : values.map((v) => [...head, v.value, v.valueLabel]);
      });
    }),
  };
}
