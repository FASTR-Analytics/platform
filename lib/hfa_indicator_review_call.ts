import type { CacheControl } from "@timroberton/panther";
import { z } from "zod";
import {
  hfaIndicatorCodeSchema,
  hfaIndicatorEditSchema,
  hfaIndicatorReviewInputSchema,
  hfaIndicatorVariantCodeSchema,
} from "./api-routes/instance/hfa_indicators.ts";
import {
  type createHfaIndicatorDetailsFormatter,
  formatHfaIndicatorListForAI,
  formatHfaVariableListForAI,
  type HfaIndicatorsForAIInput,
} from "./ai_tools/format_hfa_indicators_for_ai.ts";
import { getHfaIndicatorsGuidance } from "./hfa_indicator_guidance.ts";
import type { Language } from "./translate/mod.ts";
import type { HfaIndicator, HfaIndicatorEditorPatch } from "./types/mod.ts";

// What a review of one HFA indicator sends to the model and takes back: the
// copilot's review_hfa_indicators makes one call per indicator, in the
// browser and through the proxy, with the two system blocks below as system
// text and the indicator's detail block as the message.

const field = hfaIndicatorEditSchema.shape;
const codeRow = hfaIndicatorCodeSchema.shape;
const variantRow = hfaIndicatorVariantCodeSchema.shape;
const review = hfaIndicatorReviewInputSchema.shape;

// Null keeps a field as it is, so an edit cannot clear a category, a
// sub-category or a variant group. Structured outputs refuse a schema with
// more than 16 nullable or union fields; this one has 13, the edit's own
// null among them.
const hfaReviewEditSchema = z.strictObject({
  shortLabel: field.shortLabel.nullable(),
  definition: field.definition.nullable().describe("The long label."),
  type: field.type.nullable(),
  aggregation: field.aggregation.nullable(),
  categoryId: field.categoryId,
  subCategoryId: field.subCategoryId,
  serviceCategoryIds: field.serviceCategoryIds.nullable().describe(
    "The full set of service-category ids.",
  ),
  variantGroupId: field.variantGroupId,
  code: z.array(z.strictObject({
    timePoint: codeRow.timePoint,
    code: codeRow.code.nullable().describe(
      'Null keeps the code; "" clears it.',
    ),
    filterCode: z.string().nullable().describe(
      'Null keeps the filter; "" clears it.',
    ),
  })).nullable().describe("Only the rounds the edit changes."),
  variantCode: z.array(z.strictObject({
    timePoint: variantRow.timePoint,
    itemId: variantRow.itemId,
    code: variantRow.code.describe('"" removes the row.'),
  })).nullable().describe("Only the variant rows the edit changes."),
});

export type HfaReviewEdit = z.infer<typeof hfaReviewEditSchema>;

export const hfaReviewOutputSchema = z.strictObject({
  confidence: review.confidence.describe(
    'quick_check only when the standard\'s "A quick check is enough" holds; check_closely otherwise, and whenever unsure.',
  ),
  note: review.note.describe(
    "For the person who verifies the indicator, at most three sentences: what changed and what to look at, or why the indicator is right.",
  ),
  edit: hfaReviewEditSchema.nullable().describe(
    "Null when the indicator is right as it is.",
  ),
});

export type HfaReviewOutput = z.infer<typeof hfaReviewOutputSchema>;

export function hfaReviewEditToPatch(
  edit: HfaReviewEdit,
): HfaIndicatorEditorPatch {
  return {
    ...(edit.shortLabel === null ? {} : { shortLabel: edit.shortLabel }),
    ...(edit.definition === null ? {} : { definition: edit.definition }),
    ...(edit.type === null ? {} : { type: edit.type }),
    ...(edit.aggregation === null ? {} : { aggregation: edit.aggregation }),
    ...(edit.categoryId === null ? {} : { categoryId: edit.categoryId }),
    ...(edit.subCategoryId === null
      ? {}
      : { subCategoryId: edit.subCategoryId }),
    ...(edit.serviceCategoryIds === null
      ? {}
      : { serviceCategoryIds: edit.serviceCategoryIds }),
    ...(edit.variantGroupId === null
      ? {}
      : { variantGroupId: edit.variantGroupId }),
    ...(edit.code === null ? {} : {
      code: edit.code.map((r) => ({
        timePoint: r.timePoint,
        ...(r.code === null ? {} : { code: r.code }),
        ...(r.filterCode === null ? {} : { filterCode: r.filterCode }),
      })),
    }),
    ...(edit.variantCode === null ? {} : { variantCode: edit.variantCode }),
  };
}

// The order the manager's table lists indicators in by default: by long
// label, ignoring case, numbers by value.
export function hfaIndicatorsInLongLabelOrder(
  indicators: HfaIndicator[],
): HfaIndicator[] {
  return [...indicators].sort((a, b) =>
    a.definition.toLowerCase().localeCompare(
      b.definition.toLowerCase(),
      undefined,
      { numeric: true },
    )
  );
}

const LANGUAGE_NAMES: Record<Language, string> = {
  en: "English",
  fr: "French",
  pt: "Portuguese",
};

function instructionBlock(standard: string, language: Language): string {
  return [
    "# Reviewing an HFA indicator",
    "You review one HFA indicator of this instance against the standard below and the survey, with its family in view. You answer once: you have no tools and no one to ask, so the system text and the message hold all there is. The next system block is the set: the taxonomy, every indicator with its code, and every survey variable. The message is the indicator in full: its labels, type and aggregation, categories, variant group, verification state, and per round its code, filter, variant code, status and issues; then every variable and every other indicator its code names.",
    "",
    "## What to return",
    "- `edit`: null when the indicator is right. Otherwise edit only what the standard or the labels make wrong.",
    '- In an edit, null keeps a field as it is: give only the fields you change, and list only the rounds and the variant rows you change. A round\'s code or filter "" clears it; a variant row\'s code "" removes it.',
    "- Name categories, sub-categories, service categories, variant groups and items by the ids the taxonomy lists. Never create a category, sub-category, service category, variant group or item.",
    "- Leave the code of a round with no survey variables as it is.",
    "- Never name a variable the round lacks.",
    '- `confidence`: `quick_check` only when the standard\'s "A quick check is enough" holds, in its "What needs a closer look by a person"; `check_closely` otherwise, and whenever you are unsure.',
    `- \`note\`: for the person who verifies the indicator, in ${
      LANGUAGE_NAMES[language]
    }, at most three sentences: what you changed and what they should look at, or why the indicator is right. When the message shows the AI's note of an earlier review, your note also says what that review changed, since the person sees only your note.`,
    "",
    getHfaIndicatorsGuidance(),
    "",
    "# The standard",
    "",
    standard,
  ].join("\n");
}

// The set without verification states: the block is written once per run
// and cached, while the states change as the run saves.
function setBlock(read: HfaIndicatorsForAIInput): string {
  const set = { ...read, reviews: undefined };
  const variableIds = new Set(
    read.dictionary.timePoints.flatMap((tp) =>
      tp.variables.map((v) => v.variableId)
    ),
  );
  return [
    "# The instance's HFA indicators and survey variables",
    "",
    "## Indicators",
    formatHfaIndicatorListForAI(set, set.indicators, {
      withIssues: false,
      withCode: true,
    }),
    "",
    "## Survey variables",
    formatHfaVariableListForAI(set, [...variableIds]),
  ].join("\n");
}

// The two system blocks of every call of a run, built once from its
// snapshot: the instructions, the guidance and the standard, then the set.
// The second is marked for the prompt cache, so after the run's first call
// the others read both.
export function buildHfaReviewSystem(
  read: HfaIndicatorsForAIInput,
  standard: string,
  language: Language,
): { type: "text"; text: string; cache_control?: CacheControl }[] {
  return [
    { type: "text", text: instructionBlock(standard, language) },
    {
      type: "text",
      text: setBlock(read),
      cache_control: { type: "ephemeral" },
    },
  ];
}

export function buildHfaReviewMessage(
  formatDetails: ReturnType<typeof createHfaIndicatorDetailsFormatter>,
  indicatorId: string,
): string {
  return formatDetails([indicatorId]);
}

// An API error's message is its status and the response body as JSON; the
// body's own message is the readable part (the proxy's quota rejection and
// its reset time). Read from the error's shape, so lib needs no SDK.
export function modelCallErrorMessage(e: unknown): string {
  if (typeof e === "object" && e !== null && "error" in e) {
    const body = e.error;
    if (typeof body === "object" && body !== null && "error" in body) {
      const detail = body.error;
      if (
        typeof detail === "object" && detail !== null &&
        "message" in detail && typeof detail.message === "string"
      ) {
        return detail.message;
      }
    }
  }
  return e instanceof Error ? e.message : String(e);
}
