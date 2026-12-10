// Migration 232: every HFA variable id is stored lowercase, as staging now
// composes it, and every name in stored HFA code is lowercased where it
// stands, as every write now stores it, so code names each variable by the id
// it has. Most instances hold few capitals or none, so every read selects
// only the rows that may hold one, and an instance with none writes nothing.
//
// It refuses, naming every case and writing nothing, where an id has no safe
// lowercase form. An indicator id cannot be renamed: results packages name it
// and no reference to it cascades. A variable id cannot take a lowercase form
// that another variable of its round holds, that is reserved, or that is an
// indicator id or a composed variant column, since the folded code would then
// name that instead.
//
// A renamed variable cascades into hfa_variable_values and hfa_data. Every
// indicator whose code changed has its `updated_at` bumped, since that is
// what moves `hfaIndicatorsVersion`. A run held for review whose staged
// dictionary holds a capitalised id would integrate it, so it is cancelled.

import type { Sql } from "postgres";
import {
  composeHfaVariantColumnName,
  ExpressionSyntaxError,
  foldHfaIndicatorCode,
  isReservedHfaId,
  lowercaseIdentifiers,
} from "lib";
import {
  dropHfaStagingTables,
  hfaStagingTableNames,
} from "../../../worker_routines/import_hfa_data_csv/stage_csv.ts";

// Every character toLowerCase changes is A to Z or outside ASCII, so this
// selects every row that may hold a capital whatever the database's locale,
// and the exact test is TypeScript's.
const MAY_HOLD_CAPITAL = "[A-Z]|[^\\x01-\\x7f]";

const CANCELLED_MESSAGE =
  "Cancelled by the release that stores HFA variable ids in lowercase. Start the import again.";

export type HfaVariableKey = { timePoint: string; variableId: string };

export type HfaSnippet =
  | {
    field: "code" | "filter";
    indicatorId: string;
    timePoint: string;
    code: string;
  }
  | {
    field: "variant";
    indicatorId: string;
    timePoint: string;
    itemId: string;
    code: string;
  };

// A list may hold entries with no capital letter (the clash reads, the other
// snippet of a code row one snippet's capital selects, every held run, and the
// rows outside ASCII that MAY_HOLD_CAPITAL selects): the plan looks for the
// capitals itself.
export type HfaLowercaseIdsReads = {
  indicatorIds: string[];
  variables: HfaVariableKey[];
  variantItems: { indicatorId: string; itemId: string }[];
  snippets: HfaSnippet[];
  heldRuns: { runId: number; stagedVariableIds: string[] }[];
};

export type HfaLowercaseIdsPlan = {
  refusals: string[];
  renames: (HfaVariableKey & { lowercaseId: string })[];
  folds: HfaSnippet[];
  touchedIndicatorIds: string[];
  untokenized: HfaSnippet[];
  cancelledRunIds: number[];
};

const holdsCapital = (text: string) => text !== text.toLowerCase();

function tokenizes(source: string): boolean {
  try {
    lowercaseIdentifiers(source);
    return true;
  } catch (e) {
    if (e instanceof ExpressionSyntaxError) return false;
    throw e;
  }
}

export function planHfaLowercaseIds(
  reads: HfaLowercaseIdsReads,
): HfaLowercaseIdsPlan {
  const refusals = reads.indicatorIds.filter(holdsCapital).map((id) =>
    `indicator id "${id}" holds a capital letter, and an indicator id cannot be renamed`
  );

  const renames = reads.variables
    .filter((v) => holdsCapital(v.variableId))
    .map((v) => ({ ...v, lowercaseId: v.variableId.toLowerCase() }));

  const idsByLowercase = Map.groupBy(
    reads.variables,
    (v) => JSON.stringify([v.timePoint, v.variableId.toLowerCase()]),
  );
  for (const group of idsByLowercase.values()) {
    if (group.length < 2) continue;
    refusals.push(
      `round "${group[0].timePoint}": variable ids ${
        group.map((v) => `"${v.variableId}"`).join(", ")
      } lowercase to the same id, "${group[0].variableId.toLowerCase()}"`,
    );
  }

  const indicatorIds = new Set(reads.indicatorIds);
  const variantColumns = new Map(
    reads.variantItems.map((v) => [
      composeHfaVariantColumnName(v.indicatorId, v.itemId),
      v,
    ]),
  );
  for (const r of renames) {
    const variant = variantColumns.get(r.lowercaseId);
    const clash = isReservedHfaId(r.lowercaseId)
      ? "a reserved name"
      : indicatorIds.has(r.lowercaseId)
      ? "an indicator id"
      : variant
      ? `the variant column of indicator "${variant.indicatorId}" and item "${variant.itemId}"`
      : undefined;
    if (clash) {
      refusals.push(
        `round "${r.timePoint}": variable id "${r.variableId}" lowercases to "${r.lowercaseId}", which is ${clash}`,
      );
    }
  }

  const folds = reads.snippets.flatMap((s) => {
    const code = foldHfaIndicatorCode(s.code);
    return code === s.code ? [] : [{ ...s, code }];
  });

  return {
    refusals,
    renames,
    folds,
    touchedIndicatorIds: [...new Set(folds.map((s) => s.indicatorId))],
    untokenized: reads.snippets.filter((s) =>
      holdsCapital(s.code) && !tokenizes(s.code)
    ),
    cancelledRunIds: reads.heldRuns
      .filter((r) => r.stagedVariableIds.some(holdsCapital))
      .map((r) => r.runId),
  };
}

const SNIPPET_LABELS: Record<HfaSnippet["field"], string> = {
  code: "main code",
  filter: "filter code",
  variant: "variant code",
};

function describeSnippet(s: HfaSnippet): string {
  return `${
    SNIPPET_LABELS[s.field]
  } of indicator ${s.indicatorId}, round ${s.timePoint}${
    s.field === "variant" ? `, item ${s.itemId}` : ""
  }`;
}

// The stored rows a capitalised variable id's lowercase form may meet: a
// variable of its round, an indicator id, and every composed variant column,
// which cannot be matched by its parts.
async function readLowercaseClashes(
  tx: Sql,
  capitalVariables: { time_point: string; variable_id: string }[],
): Promise<{
  twins: { time_point: string; variable_id: string }[];
  indicatorIds: { indicator_id: string }[];
  variantItems: { indicator_id: string; item_id: string }[];
}> {
  if (capitalVariables.length === 0) {
    return { twins: [], indicatorIds: [], variantItems: [] };
  }
  const lowercase = capitalVariables.map((v) => v.variable_id.toLowerCase());
  return {
    twins: await tx<{ time_point: string; variable_id: string }[]>`
      SELECT time_point, variable_id FROM hfa_variables
      WHERE (time_point, variable_id) IN (
        SELECT * FROM unnest(
          ${capitalVariables.map((v) => v.time_point)}::text[],
          ${lowercase}::text[]
        )
      )
    `,
    indicatorIds: await tx<{ indicator_id: string }[]>`
      SELECT indicator_id FROM hfa_indicators
      WHERE indicator_id = ANY(${lowercase}::text[])
    `,
    variantItems: await tx<{ indicator_id: string; item_id: string }[]>`
      SELECT i.indicator_id, it.id AS item_id
      FROM hfa_indicators i
      JOIN hfa_indicator_variant_items it ON it.group_id = i.variant_group_id
    `,
  };
}

async function readHfaLowercaseIds(tx: Sql): Promise<HfaLowercaseIdsReads> {
  const capitalIndicatorIds = await tx<{ indicator_id: string }[]>`
    SELECT indicator_id FROM hfa_indicators
    WHERE indicator_id ~ ${MAY_HOLD_CAPITAL}
  `;
  const capitalVariables = (
    await tx<{ time_point: string; variable_id: string }[]>`
      SELECT time_point, variable_id FROM hfa_variables
      WHERE variable_id ~ ${MAY_HOLD_CAPITAL}
    `
  ).filter((v) => holdsCapital(v.variable_id));

  const clashes = await readLowercaseClashes(tx, capitalVariables);

  const codeRows = await tx<
    {
      indicator_id: string;
      time_point: string;
      code: string;
      filter_code: string | null;
    }[]
  >`
    SELECT indicator_id, time_point, code, filter_code FROM hfa_indicator_code
    WHERE code ~ ${MAY_HOLD_CAPITAL} OR filter_code ~ ${MAY_HOLD_CAPITAL}
  `;
  const variantRows = await tx<
    {
      indicator_id: string;
      time_point: string;
      item_id: string;
      code: string;
    }[]
  >`
    SELECT indicator_id, time_point, item_id, code
    FROM hfa_indicator_variant_code
    WHERE code ~ ${MAY_HOLD_CAPITAL}
  `;

  const heldRuns: HfaLowercaseIdsReads["heldRuns"] = [];
  for (
    const { id } of await tx<{ id: number }[]>`
      SELECT id FROM hfa_import_runs WHERE status = 'needs_review' ORDER BY id
    `
  ) {
    const table = hfaStagingTableNames(id).dictVars;
    const [{ staged }] = await tx<{ staged: boolean }[]>`
      SELECT to_regclass(${table}::text) IS NOT NULL AS staged
    `;
    const stagedVariableIds = staged
      ? (await tx<{ variable_id: string }[]>`
        SELECT variable_id FROM ${tx(table)}
        WHERE variable_id ~ ${MAY_HOLD_CAPITAL}
      `).map((r) => r.variable_id)
      : [];
    heldRuns.push({ runId: id, stagedVariableIds });
  }

  return {
    indicatorIds: [...capitalIndicatorIds, ...clashes.indicatorIds].map((r) =>
      r.indicator_id
    ),
    variables: [...capitalVariables, ...clashes.twins].map((v) => ({
      timePoint: v.time_point,
      variableId: v.variable_id,
    })),
    variantItems: clashes.variantItems.map((v) => ({
      indicatorId: v.indicator_id,
      itemId: v.item_id,
    })),
    snippets: [
      ...codeRows.flatMap((r): HfaSnippet[] => [
        {
          field: "code",
          indicatorId: r.indicator_id,
          timePoint: r.time_point,
          code: r.code,
        },
        ...(r.filter_code === null ? [] : [{
          field: "filter" as const,
          indicatorId: r.indicator_id,
          timePoint: r.time_point,
          code: r.filter_code,
        }]),
      ]),
      ...variantRows.map((r): HfaSnippet => ({
        field: "variant",
        indicatorId: r.indicator_id,
        timePoint: r.time_point,
        itemId: r.item_id,
        code: r.code,
      })),
    ],
    heldRuns,
  };
}

export async function hfaLowercaseIds(tx: Sql): Promise<void> {
  const plan = planHfaLowercaseIds(await readHfaLowercaseIds(tx));
  if (plan.refusals.length > 0) {
    throw new Error(
      `HFA ids cannot all be stored in lowercase, so nothing was changed:\n${
        plan.refusals.join("\n")
      }`,
    );
  }

  if (plan.renames.length > 0) {
    await tx`
      UPDATE hfa_variables AS v SET variable_id = u.lowercase_id
      FROM unnest(
        ${plan.renames.map((r) => r.timePoint)}::text[],
        ${plan.renames.map((r) => r.variableId)}::text[],
        ${plan.renames.map((r) => r.lowercaseId)}::text[]
      ) AS u(time_point, variable_id, lowercase_id)
      WHERE v.time_point = u.time_point AND v.variable_id = u.variable_id
    `;
  }

  const code = plan.folds.filter((s) => s.field === "code");
  const filter = plan.folds.filter((s) => s.field === "filter");
  const variant = plan.folds.flatMap((s) => s.field === "variant" ? [s] : []);
  if (code.length > 0) {
    await tx`
      UPDATE hfa_indicator_code AS t SET code = u.code
      FROM unnest(
        ${code.map((s) => s.indicatorId)}::text[],
        ${code.map((s) => s.timePoint)}::text[],
        ${code.map((s) => s.code)}::text[]
      ) AS u(indicator_id, time_point, code)
      WHERE t.indicator_id = u.indicator_id AND t.time_point = u.time_point
    `;
  }
  if (filter.length > 0) {
    await tx`
      UPDATE hfa_indicator_code AS t SET filter_code = u.code
      FROM unnest(
        ${filter.map((s) => s.indicatorId)}::text[],
        ${filter.map((s) => s.timePoint)}::text[],
        ${filter.map((s) => s.code)}::text[]
      ) AS u(indicator_id, time_point, code)
      WHERE t.indicator_id = u.indicator_id AND t.time_point = u.time_point
    `;
  }
  if (variant.length > 0) {
    await tx`
      UPDATE hfa_indicator_variant_code AS t SET code = u.code
      FROM unnest(
        ${variant.map((s) => s.indicatorId)}::text[],
        ${variant.map((s) => s.timePoint)}::text[],
        ${variant.map((s) => s.itemId)}::text[],
        ${variant.map((s) => s.code)}::text[]
      ) AS u(indicator_id, time_point, item_id, code)
      WHERE t.indicator_id = u.indicator_id AND t.time_point = u.time_point
        AND t.item_id = u.item_id
    `;
  }
  if (plan.touchedIndicatorIds.length > 0) {
    await tx`
      UPDATE hfa_indicators SET updated_at = CURRENT_TIMESTAMP
      WHERE indicator_id = ANY(${plan.touchedIndicatorIds}::text[])
    `;
  }

  if (plan.cancelledRunIds.length > 0) {
    await tx`
      UPDATE hfa_import_runs
      SET status = 'cancelled', ended_at = now(), progress = NULL,
        error = ${CANCELLED_MESSAGE}
      WHERE id = ANY(${plan.cancelledRunIds}::int[])
    `;
  }
  for (const runId of plan.cancelledRunIds) {
    await dropHfaStagingTables(tx, runId, { keepFinal: false });
  }

  for (const s of plan.untokenized) {
    console.log(
      `  [232_hfa_lowercase_ids] left as it was, since it does not tokenize: ${
        describeSnippet(s)
      }`,
    );
  }
  console.log(
    `  [232_hfa_lowercase_ids] ${plan.renames.length} variable ids renamed, ${plan.folds.length} snippets folded, ${plan.touchedIndicatorIds.length} indicators touched, ${plan.cancelledRunIds.length} held import runs cancelled`,
  );
}
