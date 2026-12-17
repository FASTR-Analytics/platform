// Pins the pure parts of a review of one HFA indicator: the answer's schema,
// its edit as an editor patch, the two system blocks and the message, the
// order a review runs in, and an API error's message.
//
//   deno task test:files server/tests/hfa_indicator_review_call_test.ts

import { assert, assertEquals } from "@std/assert";
import { z } from "zod";
import {
  buildHfaReviewMessage,
  buildHfaReviewSystem,
  createHfaIndicatorDetailsFormatter,
  formatHfaIndicatorDetailsForAI,
  getHfaIndicatorsGuidance,
  type HfaIndicator,
  type HfaIndicatorsForAIInput,
  hfaIndicatorsInLongLabelOrder,
  hfaIndicatorsStatus,
  type HfaReviewEdit,
  hfaReviewEditToPatch,
  hfaReviewOutputSchema,
  modelCallErrorMessage,
} from "lib";

const ind = (
  indicatorId: string,
  definition: string,
): HfaIndicator => ({
  indicatorId,
  categoryId: "cat_a",
  subCategoryId: null,
  serviceCategoryIds: [],
  shortLabel: "",
  definition,
  type: "binary",
  aggregation: "avg",
  sortOrder: 0,
  variantGroupId: null,
});

function fixture(): HfaIndicatorsForAIInput {
  const indicators = [
    ind("ind001", "Facilities with water"),
    ind("ind002", "Facilities with power"),
  ];
  const code = [
    { indicatorId: "ind001", timePoint: "R1", code: "wat_01 == 1" },
    { indicatorId: "ind002", timePoint: "R1", code: "pow_01 == 1" },
  ];
  const taxonomy = {
    categories: [{ id: "cat_a", label: "Infrastructure", sortOrder: 0 }],
    subCategories: [],
    serviceCategories: [],
    variantGroups: [],
    variantItems: [],
  };
  const dictionary = {
    timePoints: [{
      timePoint: "R1",
      variables: [
        {
          variableId: "wat_01",
          variableLabel: "Has water",
          variableType: "select_one",
        },
        {
          variableId: "pow_01",
          variableLabel: "Has power",
          variableType: "select_one",
        },
        {
          variableId: "gen_01",
          variableLabel: "Has a generator",
          variableType: "select_one",
        },
      ],
      values: [],
    }],
  };
  return {
    indicators,
    code,
    variantCode: [],
    taxonomy,
    dictionary,
    displayRows: undefined,
    reviews: [{
      indicatorId: "ind001",
      state: "needs_human_verification",
      confidence: "quick_check",
      note: "Right as it is.",
      before: null,
    }],
    status: hfaIndicatorsStatus({
      indicators,
      code,
      variantCode: [],
      variantItems: [],
      dictionary,
    }),
  };
}

const STANDARD =
  "# HFA indicator sets: goals and conventions\n\nA quick check is enough for a new member of a consistent family.";

const EDIT: HfaReviewEdit = {
  shortLabel: "Water",
  definition: null,
  type: null,
  aggregation: null,
  categoryId: null,
  subCategoryId: null,
  serviceCategoryIds: null,
  variantGroupId: null,
  code: [
    { timePoint: "R1", code: "wat_01 == 1", filterCode: null },
    { timePoint: "R2", code: null, filterCode: "" },
  ],
  variantCode: null,
};

Deno.test("the answer schema takes a confidence, a note and an edit or null, and refuses a blank note or another confidence", () => {
  const answer = {
    confidence: "check_closely",
    note: "Added a short label.",
    edit: EDIT,
  };
  assertEquals(hfaReviewOutputSchema.safeParse(answer).success, true);
  assertEquals(
    hfaReviewOutputSchema.safeParse({ ...answer, edit: null }).success,
    true,
  );
  assertEquals(
    hfaReviewOutputSchema.safeParse({ ...answer, note: "  " }).success,
    false,
  );
  assertEquals(
    hfaReviewOutputSchema.safeParse({ ...answer, confidence: "unsure" })
      .success,
    false,
  );
  const { shortLabel: _shortLabel, ...withoutShortLabel } = EDIT;
  assertEquals(
    hfaReviewOutputSchema.safeParse({ ...answer, edit: withoutShortLabel })
      .success,
    false,
  );
});

// Structured outputs refuse a schema with more than 16 nullable or union
// fields. Zod writes a nullable field as an anyOf, or as a type list with
// "null" in it; inlined, every field is counted where it stands.
function isUnion(node: object): boolean {
  return ("anyOf" in node && Array.isArray(node.anyOf)) ||
    ("type" in node && Array.isArray(node.type));
}

function countUnions(node: unknown): number {
  if (Array.isArray(node)) {
    return node.reduce((n: number, child) => n + countUnions(child), 0);
  }
  if (typeof node !== "object" || node === null) return 0;
  return (isUnion(node) ? 1 : 0) +
    Object.values(node).reduce((n: number, child) => n + countUnions(child), 0);
}

Deno.test("the answer schema has 13 nullable fields, under the structured outputs limit of 16", () => {
  assertEquals(
    countUnions(z.toJSONSchema(hfaReviewOutputSchema, { reused: "inline" })),
    13,
  );
});

Deno.test("an edit becomes an editor patch with every null field absent", () => {
  assertEquals(hfaReviewEditToPatch(EDIT), {
    shortLabel: "Water",
    code: [
      { timePoint: "R1", code: "wat_01 == 1" },
      { timePoint: "R2", filterCode: "" },
    ],
  });
  assertEquals(
    hfaReviewEditToPatch({
      ...EDIT,
      shortLabel: null,
      code: null,
      categoryId: "cat_b",
      serviceCategoryIds: [],
      variantCode: [{ timePoint: "R1", itemId: "urban", code: "" }],
    }),
    {
      categoryId: "cat_b",
      serviceCategoryIds: [],
      variantCode: [{ timePoint: "R1", itemId: "urban", code: "" }],
    },
  );
});

Deno.test("the system blocks are one text per snapshot: the instructions, the guidance and the standard, then the set, marked for the cache", () => {
  const read = fixture();
  const blocks = buildHfaReviewSystem(read, STANDARD, "fr");
  assertEquals(buildHfaReviewSystem(fixture(), STANDARD, "fr"), blocks);
  assertEquals(blocks.length, 2);
  const [instructions, set] = blocks;
  assertEquals(instructions.cache_control, undefined);
  assertEquals(set.cache_control, { type: "ephemeral" });
  assert(instructions.text.startsWith("# Reviewing an HFA indicator\n"));
  assert(instructions.text.includes(getHfaIndicatorsGuidance()));
  assert(instructions.text.endsWith(`# The standard\n\n${STANDARD}`));
  assert(instructions.text.includes("in French, at most three sentences"));
  assert(set.text.includes("- cat_a: Infrastructure (2 indicators)"));
  assert(set.text.includes("| code: wat_01 == 1"));
  assert(set.text.includes("gen_01 | Has a generator | select_one"));
  assert(!set.text.includes("verification"), set.text);
});

Deno.test("the message is the indicator's detail block, with its verification state", () => {
  const read = fixture();
  const message = buildHfaReviewMessage(
    createHfaIndicatorDetailsFormatter(read),
    "ind001",
  );
  assertEquals(message, formatHfaIndicatorDetailsForAI(read, ["ind001"]));
  assert(message.includes("AI's note: Right as it is."));
});

Deno.test("a review runs in the manager's default order: long label, ignoring case, numbers by value", () => {
  assertEquals(
    hfaIndicatorsInLongLabelOrder([
      ind("a", "item 10"),
      ind("b", "Item 9"),
      ind("c", "beds"),
    ]).map((i) => i.indicatorId),
    ["c", "b", "a"],
  );
});

Deno.test("an API error's message is the response body's own", () => {
  const apiError = Object.assign(new Error("429 {...}"), {
    error: {
      type: "error",
      error: { type: "rate_limit_error", message: "Daily limit reached." },
    },
  });
  assertEquals(modelCallErrorMessage(apiError), "Daily limit reached.");
  assertEquals(modelCallErrorMessage(new Error("offline")), "offline");
});
