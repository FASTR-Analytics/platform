// Pins what update_hfa_indicators checks, saves and says, over one round: an
// entry with no field and one whose fields equal stored state each save with
// no edit and read as recorded right as is; a mixed batch saves an edit only
// for the indicator it changes; the issues of an indicator recorded right as
// is are left in place; a row that names an unknown round or item is refused
// even when it clears, so nothing is saved; an entry whose basis is not its
// indicator's refuses the call before any merge, naming every such indicator;
// the save entries carry each entry's given basis; each result line ends with
// the indicator's basis with the write applied; and the create result names
// each created id with the basis of what was sent, and each id not created.
//
//   deno test -A server/tests/hfa_write_checks_test.ts

import { assert, assertEquals, assertThrows } from "@std/assert";
import { AIToolFailure } from "@timroberton/panther";
import {
  checkHfaIndicatorUpdates,
  formatHfaCreateResult,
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

// An entry made against its indicator as `state` holds it.
const fresh = (indicatorId: string) => ({
  indicatorId,
  basis: basisOf(indicatorId),
  ...review,
});

Deno.test("an entry with no field saves no edit and reads recorded right as is", () => {
  const check = checkHfaIndicatorUpdates([fresh("ind001")], state);
  assertEquals(hfaUpdateSaveEntries(check), [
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
      `ind001: recorded right as is (basis ${basisOf("ind001")})`,
      "Edited: (none). Recorded right as is: ind001. Each needs human verification, with your confidence and note.",
    ].join("\n"),
  );
});

Deno.test("fields equal to stored state save no edit and report no change", () => {
  const check = checkHfaIndicatorUpdates(
    [{
      ...fresh("ind001"),
      shortLabel: "Water",
      code: [{ timePoint: "R1", code: "wat_01 == 1" }],
    }],
    state,
  );
  assertEquals(hfaUpdateSaveEntries(check)[0].edit, undefined);
  assertEquals(
    formatHfaUpdateResult(check),
    [
      `ind001: recorded right as is (basis ${basisOf("ind001")})`,
      "  shortLabel: no change",
      "  R1 code: no change",
      "Edited: (none). Recorded right as is: ind001. Each needs human verification, with your confidence and note.",
    ].join("\n"),
  );
});

Deno.test("a mixed batch saves an edit only for the indicator it changes and leaves the other's issues in place", () => {
  const check = checkHfaIndicatorUpdates(
    [
      { ...fresh("ind001"), shortLabel: "Clean water" },
      fresh("ind002"),
    ],
    state,
  );
  assertEquals(hfaUpdateSaveEntries(check), [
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
    `ind001: edited (basis ${
      hfaIndicatorBasis(
        ind("ind001", { shortLabel: "Clean water" }),
        [{ timePoint: "R1", code: "wat_01 == 1" }],
        [],
      )
    })`,
    '  shortLabel: "Water" → "Clean water"',
    `ind002: recorded right as is (basis ${basisOf("ind002")})`,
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
      () => checkHfaIndicatorUpdates([entry], state),
      AIToolFailure,
      message,
    );
  refuses(
    { ...fresh("ind001"), code: [{ timePoint: "R9", code: "" }] },
    'time point "R9" is not a round of the dataset',
  );
  refuses(
    { ...fresh("ind001"), code: [{ timePoint: "r1", filterCode: "" }] },
    'time point "r1" is not a round of the dataset',
  );
  refuses(
    {
      ...fresh("ind001"),
      shortLabel: "Clean water",
      code: [{ timePoint: "R9", code: "" }],
    },
    'time point "R9" is not a round of the dataset',
  );
  refuses(
    {
      ...fresh("ind003"),
      variantCode: [{ timePoint: "R1", itemId: "zz", code: "" }],
    },
    'variant item "zz" does not exist',
  );
  refuses(
    {
      ...fresh("ind001"),
      variantCode: [{ timePoint: "R1", itemId: "campaign", code: "" }],
    },
    'variant item "campaign" is not in the indicator\'s variant group "(none)"',
  );
});

Deno.test("an entry whose basis is not its indicator's refuses the call before any merge, naming every such indicator among fresh ones", () => {
  const stale = (indicatorId: string) => ({
    ...fresh(indicatorId),
    basis: hfaIndicatorBasis(ind(indicatorId), [], []),
  });
  assertThrows(
    () =>
      checkHfaIndicatorUpdates(
        [
          { ...stale("ind001"), shortLabel: "Clean water" },
          fresh("ind002"),
          stale("ind003"),
        ],
        state,
      ),
    AIToolFailure,
    "Nothing was saved: these indicators changed after the read your basis for them comes from: ind001, ind003. Read them again with get_hfa_indicator_details, judge them again and call again with their new basis.",
  );
  const twice = [
    { timePoint: "R1", code: "wat_01 == 2" },
    { timePoint: "R1", code: "wat_01 == 1" },
  ];
  assertThrows(
    () =>
      checkHfaIndicatorUpdates([{ ...fresh("ind001"), code: twice }], state),
    AIToolFailure,
    'round "R1" is listed twice',
  );
  assertThrows(
    () =>
      checkHfaIndicatorUpdates([{ ...stale("ind001"), code: twice }], state),
    AIToolFailure,
    "comes from: ind001.",
  );
});

Deno.test("each result line ends with the indicator's basis with the write applied", () => {
  const check = checkHfaIndicatorUpdates(
    [
      { ...fresh("ind001"), code: [{ timePoint: "R1", code: "WAT_01 == 2" }] },
      { ...fresh("ind002"), code: [{ timePoint: "R1", code: "" }] },
      { ...fresh("ind003"), variantGroupId: null },
    ],
    state,
  );
  const firstLines = formatHfaUpdateResult(check).split("\n")
    .filter((l) => /^ind\d{3}: /.test(l));
  assertEquals(firstLines, [
    `ind001: edited (basis ${
      hfaIndicatorBasis(
        ind("ind001", { shortLabel: "Water" }),
        [{ timePoint: "R1", code: "wat_01 == 2" }],
        [],
      )
    })`,
    `ind002: edited (basis ${
      hfaIndicatorBasis(ind("ind002", { shortLabel: "Power" }), [], [])
    })`,
    `ind003: edited (basis ${
      hfaIndicatorBasis(
        ind("ind003"),
        [{ timePoint: "R1", code: "wat_01 == 1" }],
        [],
      )
    })`,
  ]);
});

Deno.test("an entry that changes nothing keeps its indicator's basis, its code differing from the stored only in whitespace included", () => {
  const check = checkHfaIndicatorUpdates(
    [{ ...fresh("ind001"), code: [{ timePoint: "R1", code: "wat_01 == 1 " }] }],
    state,
  );
  assertEquals(hfaUpdateSaveEntries(check)[0].edit, undefined);
  assertEquals(
    formatHfaUpdateResult(check).split("\n")[0],
    `ind001: recorded right as is (basis ${basisOf("ind001")})`,
  );
});

Deno.test("the create result names each created id with the basis of what was sent, and each id another save took", () => {
  const created = [
    {
      indicator: ind("ind101", { variantGroupId: "vg_mode" }),
      code: [{ timePoint: "R1", code: "wat_01 == 1" }],
      variantCode: [{
        timePoint: "R1",
        itemId: "campaign",
        code: "wat_01 == 2",
      }],
    },
    {
      indicator: ind("ind102"),
      code: [{
        timePoint: "R1",
        code: "wat_01 == 2",
        filterCode: "wat_01 > 0",
      }],
      variantCode: [],
    },
    { indicator: ind("ind103"), code: [], variantCode: [] },
  ];
  const basisSent = (i: number) =>
    hfaIndicatorBasis(
      created[i].indicator,
      created[i].code,
      created[i].variantCode,
    );
  assertEquals(
    formatHfaCreateResult(created, ["ind101", "ind102"], ["ind101 R1 warning"]),
    [
      `Created: ind101 (basis ${basisSent(0)}), ind102 (basis ${
        basisSent(1)
      }). Each needs human verification, with your confidence and note.`,
      "Not created: ind103 (Long ind103): another save took this id first.",
      "Warnings:",
      "ind101 R1 warning",
    ].join("\n"),
  );
});
