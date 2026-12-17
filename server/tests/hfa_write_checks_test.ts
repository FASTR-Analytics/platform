// Pins what update_hfa_indicators checks, saves and says, over one round: an
// entry with no field and one whose fields equal stored state each save with
// no edit and read as recorded right as is; a mixed batch saves an edit only
// for the indicator it changes; the issues of an indicator recorded right as
// is are left in place; and a row that names an unknown round or item is
// refused even when it clears, so nothing is saved.
//
//   deno test -A server/tests/hfa_write_checks_test.ts

import { assert, assertEquals, assertThrows } from "@std/assert";
import { AIToolFailure } from "@timroberton/panther";
import {
  checkHfaIndicatorUpdates,
  formatHfaUpdateResult,
  hfaIndicatorBasis,
  type HfaIndicatorFields,
  hfaUpdateSaveEntries,
  type WriteState,
} from "lib";

const ind = (
  indicatorId: string,
  extra: Partial<HfaIndicatorFields> = {},
): HfaIndicatorFields => ({
  indicatorId,
  categoryId: null,
  subCategoryId: null,
  serviceCategoryIds: [],
  shortLabel: "",
  definition: `Long ${indicatorId}`,
  type: "binary",
  aggregation: "avg",
  variantGroupId: null,
  ...extra,
});

const state: WriteState = {
  indicators: [
    ind("ind001", { shortLabel: "Water" }),
    ind("ind002", { shortLabel: "Power" }),
    ind("ind003", { variantGroupId: "vg_mode" }),
  ],
  taxonomy: {
    categories: [],
    subCategories: [],
    serviceCategories: [],
    variantGroups: [{ id: "vg_mode", label: "Delivery mode", sortOrder: 0 }],
    variantItems: [
      { id: "campaign", groupId: "vg_mode", label: "Campaign", sortOrder: 0 },
    ],
  },
  code: [
    { indicatorId: "ind001", timePoint: "R1", code: "wat_01 == 1" },
    { indicatorId: "ind002", timePoint: "R1", code: "pow_01 == 1" },
    { indicatorId: "ind003", timePoint: "R1", code: "wat_01 == 1" },
  ],
  variantCode: [
    {
      indicatorId: "ind003",
      timePoint: "R1",
      itemId: "campaign",
      code: "wat_01 == 1",
    },
  ],
  dictionary: {
    timePoints: [{
      timePoint: "R1",
      variables: [{
        variableId: "wat_01",
        variableLabel: "Has water",
        variableType: "select_one",
      }],
      values: [
        {
          variableId: "wat_01",
          value: "1",
          valueLabel: "Yes",
          sentinelClass: "",
        },
        {
          variableId: "wat_01",
          value: "2",
          valueLabel: "No",
          sentinelClass: "",
        },
      ],
    }],
  },
};

const review = { confidence: "quick_check" as const, note: "Checked." };

function basisOf(indicatorId: string): string {
  return hfaIndicatorBasis(
    state.indicators.find((i) => i.indicatorId === indicatorId)!,
    state.code.filter((c) => c.indicatorId === indicatorId),
    state.variantCode.filter((c) => c.indicatorId === indicatorId),
  );
}

Deno.test("an entry with no field saves no edit and reads recorded right as is", () => {
  const check = checkHfaIndicatorUpdates(
    [{ indicatorId: "ind001", ...review }],
    state,
  );
  assertEquals(hfaUpdateSaveEntries(check, state), [
    {
      indicatorId: "ind001",
      ...review,
      basis: basisOf("ind001"),
      edit: undefined,
    },
  ]);
  assertEquals(
    formatHfaUpdateResult(check),
    [
      "ind001: recorded right as is",
      "Edited: (none). Recorded right as is: ind001. Each needs human verification, with your confidence and note.",
    ].join("\n"),
  );
});

Deno.test("fields equal to stored state save no edit and report no change", () => {
  const check = checkHfaIndicatorUpdates(
    [{
      indicatorId: "ind001",
      ...review,
      shortLabel: "Water",
      code: [{ timePoint: "R1", code: "wat_01 == 1" }],
    }],
    state,
  );
  assertEquals(hfaUpdateSaveEntries(check, state)[0].edit, undefined);
  assertEquals(
    formatHfaUpdateResult(check),
    [
      "ind001: recorded right as is",
      "  shortLabel: no change",
      "  R1 code: no change",
      "Edited: (none). Recorded right as is: ind001. Each needs human verification, with your confidence and note.",
    ].join("\n"),
  );
});

Deno.test("a mixed batch saves an edit only for the indicator it changes and leaves the other's issues in place", () => {
  const check = checkHfaIndicatorUpdates(
    [
      { indicatorId: "ind001", ...review, shortLabel: "Clean water" },
      { indicatorId: "ind002", ...review },
    ],
    state,
  );
  assertEquals(hfaUpdateSaveEntries(check, state), [
    {
      indicatorId: "ind001",
      ...review,
      basis: basisOf("ind001"),
      edit: {
        indicator: ind("ind001", { shortLabel: "Clean water" }),
        code: undefined,
        variantCode: undefined,
      },
    },
    {
      indicatorId: "ind002",
      ...review,
      basis: basisOf("ind002"),
      edit: undefined,
    },
  ]);
  const lines = formatHfaUpdateResult(check).split("\n");
  assertEquals(lines.slice(0, 4), [
    "ind001: edited",
    '  shortLabel: "Water" → "Clean water"',
    "ind002: recorded right as is",
    "Edited: ind001. Recorded right as is: ind002. Each needs human verification, with your confidence and note.",
  ]);
  assertEquals(lines.slice(4, 5), ["Issues left in place:"]);
  assertEquals(lines.length, 6);
  assert(
    lines[5].startsWith(
      "ind002 R1 code (unknown_variable): Variable 'pow_01' not found",
    ),
    lines[5],
  );
});

Deno.test("a row naming an unknown round or item refuses even when it clears", () => {
  const refuses = (
    entry: Parameters<typeof checkHfaIndicatorUpdates>[0][number],
    message: string,
  ) =>
    assertThrows(
      () => checkHfaIndicatorUpdates([{ ...review, ...entry }], state),
      AIToolFailure,
      message,
    );
  refuses(
    { indicatorId: "ind001", code: [{ timePoint: "R9", code: "" }] },
    'time point "R9" is not a round of the dataset',
  );
  refuses(
    { indicatorId: "ind001", code: [{ timePoint: "r1", filterCode: "" }] },
    'time point "r1" is not a round of the dataset',
  );
  refuses(
    {
      indicatorId: "ind001",
      shortLabel: "Clean water",
      code: [{ timePoint: "R9", code: "" }],
    },
    'time point "R9" is not a round of the dataset',
  );
  refuses(
    {
      indicatorId: "ind003",
      variantCode: [{ timePoint: "R1", itemId: "zz", code: "" }],
    },
    'variant item "zz" does not exist',
  );
  refuses(
    {
      indicatorId: "ind001",
      variantCode: [{ timePoint: "R1", itemId: "campaign", code: "" }],
    },
    'variant item "campaign" is not in the indicator\'s variant group "(none)"',
  );
});
