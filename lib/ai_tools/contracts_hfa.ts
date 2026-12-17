import { z } from "zod";
import {
  hfaIndicatorCategorySchema,
  hfaIndicatorCodeSchema,
  hfaIndicatorEditSchema,
  hfaIndicatorReviewInputSchema,
  hfaIndicatorSubCategorySchema,
  hfaIndicatorVariantCodeSchema,
  hfaIndicatorVariantItemSchema,
  orderedIdsBodySchema,
} from "../api-routes/instance/hfa_indicators.ts";
import {
  HFA_INDICATOR_VERIFICATIONS,
  HFA_TAXONOMY_KINDS,
} from "../types/mod.ts";
import { AI_INLINE_LIST_MAX, AI_RECORD_PAGE_MAX } from "./read_bounds.ts";

// The HFA tools' contracts: see copilot_catalogue.ts.

// The most indicators or variables one details read takes.
export const AI_HFA_DETAILS_MAX = 20;

// The most indicators one review takes, so that its result can list every
// indicator it leaves unsaved, with the reason.
export const AI_HFA_REVIEW_MAX = AI_INLINE_LIST_MAX;

// The write tools' inputs derive from the route's schemas: a round of main
// code, a variant row, the indicator's own fields, and the review each write
// records for the person who verifies the indicator.
const codeRoundSchema = z.strictObject(
  hfaIndicatorCodeSchema.omit({ indicatorId: true }).shape,
);
const variantRowSchema = z.strictObject(
  hfaIndicatorVariantCodeSchema.omit({ indicatorId: true }).shape,
);
const field = hfaIndicatorEditSchema.shape;
const reviewShape = {
  confidence: hfaIndicatorReviewInputSchema.shape.confidence.describe(
    'How closely a person must look at the indicator, by the standard\'s "What needs a closer look by a person": quick_check only when its "A quick check is enough" holds, check_closely otherwise and whenever unsure.',
  ),
  note: hfaIndicatorReviewInputSchema.shape.note.describe(
    "For the person who verifies the indicator, in the user's language, at most three sentences: what you did and what they should look at.",
  ),
};

const updateFieldsSchema = z.strictObject({
  indicatorId: z.string(),
  shortLabel: field.shortLabel.optional(),
  definition: field.definition.optional().describe("Long label."),
  type: field.type.optional(),
  aggregation: field.aggregation.optional(),
  categoryId: field.categoryId.optional().describe(
    "Category id, null to clear.",
  ),
  subCategoryId: field.subCategoryId.optional().describe(
    "Sub-category id within the category, null to clear.",
  ),
  serviceCategoryIds: field.serviceCategoryIds.optional().describe(
    "The full set of service-category ids.",
  ),
  variantGroupId: field.variantGroupId.optional().describe(
    "Variant group id, null to clear.",
  ),
  code: z.array(codeRoundSchema.partial({ code: true })).min(1).optional()
    .describe("Rounds to patch; a round not listed is kept."),
  variantCode: z.array(variantRowSchema).min(1).optional().describe(
    "Variant rows to set; an empty code removes the row.",
  ),
});

const updateEntrySchema = z.strictObject({
  ...updateFieldsSchema.shape,
  ...reviewShape,
});

export type HfaCodeRoundInput = z.infer<typeof codeRoundSchema>;
export type HfaVariantRowInput = z.infer<typeof variantRowSchema>;
// An update's fields alone: what update_hfa_indicators and a review's edit
// both check before they save.
export type HfaIndicatorUpdateInput = z.infer<typeof updateFieldsSchema>;

const patchSchema = z.strictObject({
  shortLabel: field.shortLabel.optional(),
  definition: field.definition.optional().describe("Long label."),
  type: field.type.optional(),
  aggregation: field.aggregation.optional(),
  categoryId: field.categoryId.optional().describe(
    "Category id, null to clear. Changing the category clears the sub-category unless one is given.",
  ),
  subCategoryId: field.subCategoryId.optional().describe(
    "Sub-category id within the category, null to clear.",
  ),
  serviceCategoryIds: field.serviceCategoryIds.optional().describe(
    "The full set of service-category ids.",
  ),
  variantGroupId: field.variantGroupId.optional().describe(
    "Variant group id, null to clear. Changing the group drops the previous group's variant code.",
  ),
  code: z.array(codeRoundSchema.partial({ code: true, filterCode: true }))
    .optional().describe(
      "Rounds to patch; a round not listed is kept. An omitted code or filter code is kept and an empty string clears it.",
    ),
  variantCode: z.array(
    z.strictObject(
      hfaIndicatorVariantCodeSchema.omit({ indicatorId: true }).shape,
    ),
  ).optional().describe(
    "Variant rows to set, for items of the group the patch leaves; an empty code removes the row.",
  ),
});

// The taxonomy writes name the routes' fields. A rename gives a label alone,
// so no id, parent or place in a list changes by it.
const taxonomyKind = z.enum(HFA_TAXONOMY_KINDS);
const standaloneKind = taxonomyKind.exclude(["sub_category", "variant_item"]);
const taxonomyId = hfaIndicatorCategorySchema.shape.id;
const taxonomyLabel = hfaIndicatorCategorySchema.shape.label.trim().min(1)
  .describe("The label people see.");
const categoryId = hfaIndicatorSubCategorySchema.shape.categoryId.describe(
  "The category the sub-category belongs to.",
);
const groupId = hfaIndicatorVariantItemSchema.shape.groupId.describe(
  "The variant group the item belongs to.",
);
const orderedIds = orderedIdsBodySchema.shape.orderedIds.min(1).describe(
  "Every id of the list exactly once, in the new order.",
);

const taxonomyWriteSchema = z.union([
  z.strictObject({
    op: z.literal("create"),
    kind: standaloneKind,
    label: taxonomyLabel,
  }),
  z.strictObject({
    op: z.literal("create"),
    kind: z.literal("sub_category"),
    categoryId,
    label: taxonomyLabel,
  }),
  z.strictObject({
    op: z.literal("create"),
    kind: z.literal("variant_item"),
    groupId,
    label: taxonomyLabel,
  }),
  z.strictObject({
    op: z.literal("rename"),
    kind: taxonomyKind,
    id: taxonomyId,
    label: taxonomyLabel,
  }),
  z.strictObject({
    op: z.literal("reorder"),
    kind: standaloneKind,
    orderedIds,
  }),
  z.strictObject({
    op: z.literal("reorder"),
    kind: z.literal("sub_category"),
    categoryId,
    orderedIds,
  }),
  z.strictObject({
    op: z.literal("reorder"),
    kind: z.literal("variant_item"),
    groupId,
    orderedIds,
  }),
]);

const taxonomyDeleteSchema = z.strictObject({
  kind: taxonomyKind,
  id: taxonomyId,
});

export type HfaTaxonomyWrite = z.infer<typeof taxonomyWriteSchema>;
export type HfaTaxonomyDelete = z.infer<typeof taxonomyDeleteSchema>;

export const HFA_TOOL_CONTRACTS = {
  get_hfa_indicators: {
    description:
      `List HFA indicators in the set order, ${AI_RECORD_PAGE_MAX} a call, one line each: id, long label, type and aggregation, category, sub-category and service categories, variant group, rounds with code, round status, whether the rounds agree, and the verification state (needs AI verification, needs human verification with the AI's confidence, or verified), under the taxonomy (categories, sub-categories, service categories, variant groups and items, each id: label), which the first page alone writes. The count line states how many indicators match the filters, how many exist, which are written and the offset of the next page. The ids it prints are what every other HFA tool takes. Filter rather than page through everything: the default workbook holds hundreds of indicators. Filtering by status also prints each round's issues. withCode ends each line with the main code and filter, printed once when every round holds the same; it says 'differs by round' when they differ, 'none' without code, and leaves out variant code: read those with get_hfa_indicator_details. The search reads labels and ids, not code: namesVariable finds the indicators whose code names given variables.`,
    kind: "read",
    inputSchema: z.strictObject({
      search: z.string().optional().describe(
        "Only indicators whose id, short and long labels and category, sub-category and service-category labels together contain every word of this text, in any order (case- and accent-insensitive).",
      ),
      categoryId: z.string().optional().describe(
        "Only indicators in this category id.",
      ),
      serviceCategoryId: z.string().optional().describe(
        "Only indicators that include this service-category id.",
      ),
      status: z.enum(["error", "warning", "inconsistent", "none"])
        .optional()
        .describe(
          "error: some round has an error. warning: some round has a warning and none an error. inconsistent: the rounds' code differs. none: no round has code.",
        ),
      missingCategory: z.boolean().optional().describe(
        "Only indicators with no category assigned.",
      ),
      missingShortLabel: z.boolean().optional().describe(
        "Only indicators with an empty short label.",
      ),
      verification: z.enum(HFA_INDICATOR_VERIFICATIONS).optional().describe(
        "Only indicators in this verification state.",
      ),
      namesVariable: z.array(z.string()).min(1).optional().describe(
        "Only indicators whose main, filter or variant code, in any round, names one of these ids (survey variables, or indicators).",
      ),
      withCode: z.boolean().optional().describe(
        "End each line with the main code and filter: once when the rounds agree, else 'differs by round', 'none' without code. Variant code is not shown.",
      ),
      offset: z.number().int().min(0).optional().describe(
        "Optional: how many of the matching indicators to skip. Each page names the offset of the next.",
      ),
    }),
  },

  get_hfa_indicator_details: {
    description:
      `Read HFA indicators in full, up to ${AI_HFA_DETAILS_MAX} per call: both labels, the measure, type and aggregation, categories, the variant group and its items, the verification state (for needs human verification, the AI's confidence and note), and per round the code, the filter, each item's variant code, the round status and its issues. Then, once for the whole set, every survey variable the code names (per round its label, type, options with their sentinel class, and the facility counts and values present) and every other indicator the code names (its code and status per round). Use it to judge whether an indicator's code measures what its labels say.`,
    kind: "read",
    inputSchema: z.strictObject({
      indicatorIds: z.array(z.string()).min(1).describe(
        "The indicator ids to read, as get_hfa_indicators prints them.",
      ),
    }),
  },

  get_hfa_variables: {
    description:
      `List the HFA survey variables, ${AI_RECORD_PAGE_MAX} a call, one line each: id, label and type, and per round it is in, how many indicators' code of that round names it. The count line states how many variables match the filters, how many exist, which are written and the offset of the next page. Filter rather than page through everything: a survey has hundreds of variables. To see a variable's options, counts and values, and which indicators name it, use get_hfa_variable_details.`,
    kind: "read",
    inputSchema: z.strictObject({
      search: z.string().optional().describe(
        "Only variables whose id and labels together contain every word of this text, in any order (case- and accent-insensitive).",
      ),
      timePoint: z.string().optional().describe(
        "Only variables in this round.",
      ),
      unusedOnly: z.boolean().optional().describe(
        "Only variables that no indicator's code names in some round they are in (in the given round, when one is given). Structural columns are never listed.",
      ),
      offset: z.number().int().min(0).optional().describe(
        "Optional: how many of the matching variables to skip. Each page names the offset of the next.",
      ),
    }),
  },

  get_hfa_variable_details: {
    description:
      `Read HFA survey variables in full, up to ${AI_HFA_DETAILS_MAX} per call: per round the label and type, the options (code: label, with the sentinel class of a don't-know, refused, other, not-applicable or question-specific code, and a mark on a text code, which the run reads as missing), the facilities with a row, blank and non-blank, the values present, and the indicators whose code names it. Read a variable here before comparing it to a code.`,
    kind: "read",
    inputSchema: z.strictObject({
      variableIds: z.array(z.string()).min(1).describe(
        "The survey variable ids to read.",
      ),
      timePoint: z.string().optional().describe(
        "Only this round.",
      ),
    }),
  },

  create_hfa_indicators: {
    description:
      'Create new HFA indicators, in a batch. For each: the long label (definition), an optional short label, type and aggregation (usually binary and avg, "% of facilities"), optional category, sub-category and service categories, an optional variant group, per-round code and an optional filter code (the code and filterCode fields), for a variant group per-round code for each item, and your confidence and note. The app assigns each id, returns it and puts the indicator at the end of the set order. Every id is checked against the taxonomy and the rounds, and code with an error (syntax, unknown variable, a filter or variant code without code, a cycle) is refused before anything is saved; a result-type mismatch is a warning. The batch saves at once, and each indicator it creates needs human verification, with your confidence and note, until a person verifies it.',
    kind: "write",
    inputSchema: z.strictObject({
      indicators: z.array(z.strictObject({
        definition: field.definition.describe(
          "Long label: the full descriptive text.",
        ),
        shortLabel: field.shortLabel.optional().describe(
          "Short label for dense charts.",
        ),
        type: field.type,
        aggregation: field.aggregation,
        categoryId: field.categoryId.optional(),
        subCategoryId: field.subCategoryId.optional().describe(
          "Must belong to the category.",
        ),
        serviceCategoryIds: field.serviceCategoryIds.optional(),
        variantGroupId: field.variantGroupId.optional(),
        code: z.array(codeRoundSchema).optional().describe(
          "Per-round code. Keep it identical across rounds unless the survey changed.",
        ),
        variantCode: z.array(variantRowSchema).optional().describe(
          "Per-round code for each item of the variant group; the round's filter applies to every item.",
        ),
        ...reviewShape,
      })).min(1),
    }),
  },

  update_hfa_indicators: {
    description:
      "Change existing HFA indicators, or record that they are right as they are, in a batch, with your confidence and note for each. A change gives any of the labels, type, aggregation, category, sub-category, service categories, variant group, per-round code and per-item variant code. Give only the fields to change. Code is patched: a round or variant row not listed is kept; in a listed round an omitted code or filter code is kept and an empty string clears it; clearing the code removes the round's code; a variant row with empty code is removed. Changing the category clears a sub-category that no longer fits; changing the variant group drops the previous group's variant code. Ids are checked against the taxonomy and the rounds, and code you write with an error is refused before anything is saved. An entry that gives no field, or whose fields all equal what is stored, records its indicator right as is: nothing of the indicator changes. One call can mix both. The batch saves at once, and each indicator it names, edited or recorded right as is, needs human verification, with your confidence and note, until a person verifies it. The result names each indicator as edited or recorded right as is, with each given field's change, and the issues the indicators still have.",
    kind: "write",
    inputSchema: z.strictObject({
      updates: z.array(updateEntrySchema).min(1),
    }),
  },

  review_hfa_indicators: {
    description:
      `Review HFA indicators against the standard (reference document hfa-indicators) and the survey: one AI call per indicator, in long-label order, each of which may edit its indicator. Each answer saves at once: the indicator, edited or not, needs human verification, with the review's confidence and note, until a person verifies it. Without indicatorIds it reviews the first ${AI_HFA_REVIEW_MAX} indicators that need AI verification, and the result says how many more need it; with them, those indicators, whatever their state. An edit passes the checks update_hfa_indicators makes before it is saved. An indicator whose edit fails those checks, whose answer is unusable, or whose save is refused stays at needs AI verification and is listed with the reason. The calls count against the user's AI usage limits. An error from the AI service, the usage limit included, stops the review, and what was saved stays saved. Refused when no time point holds survey variables.`,
    kind: "write",
    inputSchema: z.strictObject({
      indicatorIds: z.array(z.string()).min(1).max(AI_HFA_REVIEW_MAX)
        .optional().describe(
          `The indicators to review, whatever their state, at most ${AI_HFA_REVIEW_MAX}. Omit to review the first ${AI_HFA_REVIEW_MAX} that need AI verification.`,
        ),
    }),
  },

  delete_hfa_indicators: {
    description:
      "Permanently delete HFA indicators by indicator id (and their indicator code). Use with care.",
    kind: "write",
    inputSchema: z.strictObject({ indicatorIds: z.array(z.string()).min(1) }),
  },

  reorder_hfa_indicators: {
    description:
      "Put the HFA indicators in a new set order: the order get_hfa_indicators lists them in, the manager's table shows them in by default and the analysis reads them in. Give every indicator id exactly once, in the new order; a list that misses an indicator, names one twice or names an unknown id is refused and nothing is saved. It saves at once. A reorder changes no indicator, so no verification state changes. The result states how many indicators it ordered.",
    kind: "write",
    inputSchema: z.strictObject({
      indicatorIds: z.array(z.string()).min(1).describe(
        "Every indicator id, in the new order.",
      ),
    }),
  },

  update_hfa_taxonomy: {
    description:
      "Create, rename and reorder the HFA taxonomy: categories, sub-categories (each in one category), service categories, variant groups and variant items (each in one group), in a batch of operations applied in the order given. create: a label, with a sub-category's categoryId or a variant item's groupId; the app makes the id from the label, returns it, and puts the entry at the end of its list. rename: a new label for an id; the id, the parent and the place in the list stay. reorder: every id of one list exactly once, in the new order: the categories, one category's sub-categories, the service categories, the variant groups, or one group's items. Before anything is saved, the whole batch is checked against the current taxonomy: ids and parents exist, no label repeats another in its list, and each reorder names its whole list; a failed check saves nothing and names every problem. The batch saves at once, one operation after another; if one fails, the result says which were saved. It changes no indicator, so no verification state changes. To put sub-categories or items under a category or group the call creates, call again with the id it returns. To delete, use delete_hfa_taxonomy.",
    kind: "write",
    inputSchema: z.strictObject({
      operations: z.array(taxonomyWriteSchema).min(1),
    }),
  },

  delete_hfa_taxonomy: {
    description:
      "Permanently delete HFA categories, sub-categories, service categories, variant groups or variant items, after the user agrees in a dialog that lists every indicator the deletes change. A category takes its sub-categories with it, and its indicators lose their category and sub-category. A sub-category is cleared from its indicators. A service category is removed from its indicators' service categories, and those indicators then need AI verification. A variant group takes its items with it, and is refused while any indicator has the group: give those indicators another group or none with update_hfa_indicators first. A variant item takes its indicators' code for that item, in every round. Apart from the service category case, each indicator keeps its verification state. Every id is checked before the dialog opens, and an unknown id refuses the call. The result names each deleted entry and each changed indicator.",
    kind: "write",
    inputSchema: z.strictObject({
      deletes: z.array(taxonomyDeleteSchema).min(1),
    }),
  },

  get_hfa_indicator_editor: {
    description:
      "Read the HFA indicator open in the code editor as its unsaved draft stands, in full: both labels, the measure, type and aggregation, categories, the variant group and its items, and per round the code, the filter, each item's variant code, the round status and its issues; then every survey variable and every other indicator the code names, once. Call this before update_hfa_indicator_editor.",
    kind: "read",
    inputSchema: z.strictObject({}),
  },

  update_hfa_indicator_editor: {
    description:
      "Change the HFA indicator open in the code editor. Provide only the fields to change (labels, type, aggregation, category, sub-category, service categories, variant group, per-round code and filter, per-item variant code); everything else is kept. The change lands in the editor's draft like the user's own edit, unsaved: the user keeps it with Save or discards it with Cancel. Ids, items and rounds are checked before anything changes. The result gives each round's status after the change. Call get_hfa_indicator_editor first.",
    kind: "write",
    inputSchema: patchSchema,
  },
} as const;
