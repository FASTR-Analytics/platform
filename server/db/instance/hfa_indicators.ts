import { Sql } from "postgres";
import { z } from "zod";
import {
  APIResponseNoData,
  APIResponseWithData,
  composeHfaVariantColumnName,
  describeHfaCodeError,
  foldHfaCodeSnippets,
  hfaCodeRowLabel,
  type HfaDictionaryForValidation,
  type HfaIndicator,
  hfaIndicatorBasis,
  type HfaIndicatorCategory,
  type HfaIndicatorCode,
  type HfaIndicatorConfidence,
  type HfaIndicatorFields,
  type HfaIndicatorReview,
  type HfaIndicatorReviewBefore,
  hfaIndicatorReviewBeforeSchema,
  type HfaIndicatorServiceCategory,
  type HfaIndicatorSubCategory,
  type HfaIndicatorVariantCode,
  type HfaIndicatorVariantGroup,
  type HfaIndicatorVariantItem,
  type HfaWorkbookImport,
  type HfaWorkbookImportResult,
  isReservedHfaId,
  nextHfaIndicatorId,
  parseHfaIndicatorReviewBefore,
  type SentinelClass,
  t3,
  unparseableHfaCode,
} from "lib";
import { tryCatchDatabaseAsync } from "./../utils.ts";

export type DBHfaIndicatorCategory = {
  id: string;
  label: string;
  sort_order: number;
};

export type DBHfaIndicatorSubCategory = {
  id: string;
  category_id: string;
  label: string;
  sort_order: number;
};

export type DBHfaIndicatorServiceCategory = {
  id: string;
  label: string;
  sort_order: number;
};

export type DBHfaIndicator = {
  indicator_id: string;
  category_id: string | null;
  sub_category_id: string | null;
  service_category_ids: string; // JSON-encoded string[]
  short_label: string;
  definition: string;
  type: "binary" | "numeric";
  aggregation: "sum" | "avg";
  sort_order: number;
  updated_at: string;
  variant_group_id: string | null;
};

export type DBHfaIndicatorCode = {
  indicator_id: string;
  time_point: string;
  code: string;
  filter_code: string | null;
};

export type DBHfaIndicatorVariantGroup = {
  id: string;
  label: string;
  sort_order: number;
};

export type DBHfaIndicatorVariantItem = {
  id: string;
  group_id: string;
  label: string;
  sort_order: number;
};

export type DBHfaIndicatorVariantCode = {
  indicator_id: string;
  time_point: string;
  item_id: string;
  code: string;
};

// The columns the read returns; the table's CHECKs make the union exact.
type DBHfaIndicatorReview =
  | {
    indicator_id: string;
    state: "needs_human_verification";
    confidence: HfaIndicatorConfidence;
    note: string;
    before_edit: string | null;
  }
  | {
    indicator_id: string;
    state: "verified";
    confidence: null;
    note: null;
    before_edit: null;
  };

export function dbRowToHfaIndicatorCategory(
  row: DBHfaIndicatorCategory,
): HfaIndicatorCategory {
  return {
    id: row.id,
    label: row.label,
    sortOrder: row.sort_order,
  };
}

export function dbRowToHfaIndicatorSubCategory(
  row: DBHfaIndicatorSubCategory,
): HfaIndicatorSubCategory {
  return {
    id: row.id,
    categoryId: row.category_id,
    label: row.label,
    sortOrder: row.sort_order,
  };
}

export function dbRowToHfaIndicatorServiceCategory(
  row: DBHfaIndicatorServiceCategory,
): HfaIndicatorServiceCategory {
  return {
    id: row.id,
    label: row.label,
    sortOrder: row.sort_order,
  };
}

export function dbRowToHfaIndicator(row: DBHfaIndicator): HfaIndicator {
  return {
    indicatorId: row.indicator_id,
    categoryId: row.category_id,
    subCategoryId: row.sub_category_id,
    serviceCategoryIds: z
      .array(z.string())
      .parse(JSON.parse(row.service_category_ids ?? "[]")),
    shortLabel: row.short_label,
    definition: row.definition,
    type: row.type,
    aggregation: row.aggregation,
    sortOrder: row.sort_order,
    variantGroupId: row.variant_group_id,
  };
}

export function dbRowToHfaIndicatorCode(
  row: DBHfaIndicatorCode,
): HfaIndicatorCode {
  return {
    indicatorId: row.indicator_id,
    timePoint: row.time_point,
    code: row.code,
    filterCode: row.filter_code ?? undefined,
  };
}

export function dbRowToHfaIndicatorVariantGroup(
  row: DBHfaIndicatorVariantGroup,
): HfaIndicatorVariantGroup {
  return {
    id: row.id,
    label: row.label,
    sortOrder: row.sort_order,
  };
}

export function dbRowToHfaIndicatorVariantItem(
  row: DBHfaIndicatorVariantItem,
): HfaIndicatorVariantItem {
  return {
    id: row.id,
    groupId: row.group_id,
    label: row.label,
    sortOrder: row.sort_order,
  };
}

export function dbRowToHfaIndicatorVariantCode(
  row: DBHfaIndicatorVariantCode,
): HfaIndicatorVariantCode {
  return {
    indicatorId: row.indicator_id,
    timePoint: row.time_point,
    itemId: row.item_id,
    code: row.code,
  };
}

function dbRowToHfaIndicatorReview(
  row: DBHfaIndicatorReview,
): HfaIndicatorReview {
  return row.state === "verified"
    ? { indicatorId: row.indicator_id, state: "verified" }
    : {
      indicatorId: row.indicator_id,
      state: "needs_human_verification",
      confidence: row.confidence,
      note: row.note,
      before: row.before_edit === null
        ? null
        : parseHfaIndicatorReviewBefore(row.before_edit),
    };
}

export async function getHfaIndicators(
  mainDb: Sql,
): Promise<APIResponseWithData<HfaIndicator[]>> {
  return await tryCatchDatabaseAsync(async () => {
    const rows = await mainDb<DBHfaIndicator[]>`
      SELECT * FROM hfa_indicators ORDER BY sort_order, indicator_id
    `;
    return { success: true, data: rows.map(dbRowToHfaIndicator) };
  });
}

// ============================================================================
// Categories
// ============================================================================

export async function getHfaIndicatorCategories(
  mainDb: Sql,
): Promise<APIResponseWithData<HfaIndicatorCategory[]>> {
  return await tryCatchDatabaseAsync(async () => {
    const rows = await mainDb<DBHfaIndicatorCategory[]>`
      SELECT * FROM hfa_indicator_categories ORDER BY sort_order, label
    `;
    return { success: true, data: rows.map(dbRowToHfaIndicatorCategory) };
  });
}

export async function createHfaIndicatorCategory(
  mainDb: Sql,
  category: HfaIndicatorCategory,
): Promise<APIResponseNoData> {
  return await tryCatchDatabaseAsync(async () => {
    await mainDb.begin(async (sql) => {
      await sql`
        INSERT INTO hfa_indicator_categories (id, label, sort_order)
        VALUES (${category.id}, ${category.label}, ${category.sortOrder})
      `;
      await assertVariantIntegrity(sql);
    });
    return { success: true };
  });
}

export async function updateHfaIndicatorCategory(
  mainDb: Sql,
  oldId: string,
  category: HfaIndicatorCategory,
): Promise<APIResponseNoData> {
  return await tryCatchDatabaseAsync(async () => {
    await mainDb.begin(async (sql) => {
      await sql`
        UPDATE hfa_indicator_categories
        SET id = ${category.id},
            label = ${category.label},
            sort_order = ${category.sortOrder}
        WHERE id = ${oldId}
      `;
      await assertVariantIntegrity(sql);
    });
    return { success: true };
  });
}

export async function deleteHfaIndicatorCategory(
  mainDb: Sql,
  id: string,
): Promise<APIResponseNoData> {
  return await tryCatchDatabaseAsync(async () => {
    // The indicators are cleared here, not by the foreign keys, so that each
    // one's updated_at moves and it needs AI verification. The rows the delete
    // takes are locked first: an indicator write that names one of them waits
    // on its foreign-key check and then fails, where between the clear and the
    // delete it would be cleared by the foreign key without moving updated_at.
    await mainDb.begin(async (sql) => {
      await sql`
        SELECT 1 FROM hfa_indicator_categories WHERE id = ${id} FOR UPDATE
      `;
      await sql`
        SELECT 1 FROM hfa_indicator_sub_categories
        WHERE category_id = ${id}
        FOR UPDATE
      `;
      await sql`
        UPDATE hfa_indicators
        SET category_id = NULLIF(category_id, ${id}),
            sub_category_id = NULL,
            updated_at = CURRENT_TIMESTAMP
        WHERE category_id = ${id}
          OR sub_category_id IN (
            SELECT id FROM hfa_indicator_sub_categories WHERE category_id = ${id}
          )
      `;
      await sql`DELETE FROM hfa_indicator_categories WHERE id = ${id}`;
    });
    return { success: true };
  });
}

export async function reorderHfaIndicatorCategories(
  mainDb: Sql,
  orderedIds: string[],
): Promise<APIResponseNoData> {
  return await tryCatchDatabaseAsync(async () => {
    await mainDb.begin(async (sql) => {
      for (let i = 0; i < orderedIds.length; i++) {
        await sql`
          UPDATE hfa_indicator_categories
          SET sort_order = ${i}
          WHERE id = ${orderedIds[i]}
        `;
      }
    });
    return { success: true };
  });
}

// ============================================================================
// Sub-Categories
// ============================================================================

export async function getHfaIndicatorSubCategories(
  mainDb: Sql,
): Promise<APIResponseWithData<HfaIndicatorSubCategory[]>> {
  return await tryCatchDatabaseAsync(async () => {
    const rows = await mainDb<DBHfaIndicatorSubCategory[]>`
      SELECT * FROM hfa_indicator_sub_categories ORDER BY category_id, sort_order, label
    `;
    return { success: true, data: rows.map(dbRowToHfaIndicatorSubCategory) };
  });
}

export async function createHfaIndicatorSubCategory(
  mainDb: Sql,
  subCategory: HfaIndicatorSubCategory,
): Promise<APIResponseNoData> {
  return await tryCatchDatabaseAsync(async () => {
    await mainDb.begin(async (sql) => {
      await sql`
        INSERT INTO hfa_indicator_sub_categories (id, category_id, label, sort_order)
        VALUES (${subCategory.id}, ${subCategory.categoryId}, ${subCategory.label}, ${subCategory.sortOrder})
      `;
      await assertVariantIntegrity(sql);
    });
    return { success: true };
  });
}

export async function updateHfaIndicatorSubCategory(
  mainDb: Sql,
  oldId: string,
  subCategory: HfaIndicatorSubCategory,
): Promise<APIResponseNoData> {
  return await tryCatchDatabaseAsync(async () => {
    await mainDb.begin(async (sql) => {
      await sql`
        UPDATE hfa_indicator_sub_categories
        SET id = ${subCategory.id},
            category_id = ${subCategory.categoryId},
            label = ${subCategory.label},
            sort_order = ${subCategory.sortOrder}
        WHERE id = ${oldId}
      `;
      await assertVariantIntegrity(sql);
    });
    return { success: true };
  });
}

export async function deleteHfaIndicatorSubCategory(
  mainDb: Sql,
  id: string,
): Promise<APIResponseNoData> {
  return await tryCatchDatabaseAsync(async () => {
    // Cleared and locked as in deleteHfaIndicatorCategory, for its reasons.
    await mainDb.begin(async (sql) => {
      await sql`
        SELECT 1 FROM hfa_indicator_sub_categories WHERE id = ${id} FOR UPDATE
      `;
      await sql`
        UPDATE hfa_indicators
        SET sub_category_id = NULL, updated_at = CURRENT_TIMESTAMP
        WHERE sub_category_id = ${id}
      `;
      await sql`DELETE FROM hfa_indicator_sub_categories WHERE id = ${id}`;
    });
    return { success: true };
  });
}

export async function reorderHfaIndicatorSubCategories(
  mainDb: Sql,
  categoryId: string,
  orderedIds: string[],
): Promise<APIResponseNoData> {
  return await tryCatchDatabaseAsync(async () => {
    await mainDb.begin(async (sql) => {
      for (let i = 0; i < orderedIds.length; i++) {
        await sql`
          UPDATE hfa_indicator_sub_categories
          SET sort_order = ${i}
          WHERE id = ${orderedIds[i]} AND category_id = ${categoryId}
        `;
      }
    });
    return { success: true };
  });
}

// ============================================================================
// Service Categories
// ============================================================================

export async function getHfaIndicatorServiceCategories(
  mainDb: Sql,
): Promise<APIResponseWithData<HfaIndicatorServiceCategory[]>> {
  return await tryCatchDatabaseAsync(async () => {
    const rows = await mainDb<DBHfaIndicatorServiceCategory[]>`
      SELECT * FROM hfa_indicator_service_categories ORDER BY sort_order, label
    `;
    return {
      success: true,
      data: rows.map(dbRowToHfaIndicatorServiceCategory),
    };
  });
}

export async function createHfaIndicatorServiceCategory(
  mainDb: Sql,
  serviceCategory: HfaIndicatorServiceCategory,
): Promise<APIResponseNoData> {
  return await tryCatchDatabaseAsync(async () => {
    await mainDb.begin(async (sql) => {
      await sql`
        INSERT INTO hfa_indicator_service_categories (id, label, sort_order)
        VALUES (${serviceCategory.id}, ${serviceCategory.label}, ${serviceCategory.sortOrder})
      `;
      await assertVariantIntegrity(sql);
    });
    return { success: true };
  });
}

export async function updateHfaIndicatorServiceCategory(
  mainDb: Sql,
  oldId: string,
  serviceCategory: HfaIndicatorServiceCategory,
): Promise<APIResponseNoData> {
  return await tryCatchDatabaseAsync(async () => {
    await mainDb.begin(async (sql) => {
      await sql`
        UPDATE hfa_indicator_service_categories
        SET id = ${serviceCategory.id},
            label = ${serviceCategory.label},
            sort_order = ${serviceCategory.sortOrder}
        WHERE id = ${oldId}
      `;
      // No FK on the JSON list; keep indicator tags in sync when the id changes.
      if (serviceCategory.id !== oldId) {
        await rewriteServiceCategoryTags(
          sql,
          oldId,
          (ids) => ids.map((id) => id === oldId ? serviceCategory.id : id),
        );
      }
      await assertVariantIntegrity(sql);
    });
    return { success: true };
  });
}

export async function deleteHfaIndicatorServiceCategory(
  mainDb: Sql,
  id: string,
): Promise<APIResponseNoData> {
  return await tryCatchDatabaseAsync(async () => {
    await mainDb.begin(async (sql) => {
      // No FK on the JSON list; scrub the deleted id from indicator tags
      // (replaces the old ON DELETE SET NULL behaviour).
      await rewriteServiceCategoryTags(
        sql,
        id,
        (ids) => ids.filter((tagged) => tagged !== id),
      );
      await sql`DELETE FROM hfa_indicator_service_categories WHERE id = ${id}`;
    });
    return { success: true };
  });
}

export async function reorderHfaIndicatorServiceCategories(
  mainDb: Sql,
  orderedIds: string[],
): Promise<APIResponseNoData> {
  return await tryCatchDatabaseAsync(async () => {
    await mainDb.begin(async (sql) => {
      for (let i = 0; i < orderedIds.length; i++) {
        await sql`
          UPDATE hfa_indicator_service_categories
          SET sort_order = ${i}
          WHERE id = ${orderedIds[i]}
        `;
      }
    });
    return { success: true };
  });
}

// ============================================================================
// Variant Groups / Items / Code
// ============================================================================

// Variant integrity invariants, rechecked in full inside every mutating
// transaction that can affect them (data volumes are tiny); throws to roll the
// triggering write back. That includes the category-side CRUD: id-namespace
// uniqueness is bidirectional, so creating a category whose id collides with
// an existing variant item must fail at the category write, not poison every
// later variant write. This is the single authoritative enforcement of:
//   - item ids globally unique across all HFA id namespaces (labels resolve
//     through one flat id→label map, so a collision silently mislabels);
//   - composed per-item column names unique against indicator ids, survey
//     variables, and each other, and not reserved (notably the `__status`
//     suffix, which would double-route into the response-status pivot);
//   - every variant code row's item belongs to its indicator's current group;
//   - an indicator with variant code has overall code (a variant-only parent
//     would be silently discarded by the script generator's "no code" skip).
async function assertVariantIntegrity(sql: Sql): Promise<void> {
  const itemRows = await sql<{ id: string }[]>`
    SELECT id FROM hfa_indicator_variant_items
  `;
  if (itemRows.length === 0) {
    return;
  }

  const indicatorIdRows = await sql<{ indicator_id: string }[]>`
    SELECT indicator_id FROM hfa_indicators
  `;
  const indicatorIds = new Set(indicatorIdRows.map((r) => r.indicator_id));
  const namespaces: [string, Set<string>][] = [
    ["an indicator id", indicatorIds],
    [
      "a category id",
      new Set(
        (await sql<{ id: string }[]>`SELECT id FROM hfa_indicator_categories`)
          .map((r) => r.id),
      ),
    ],
    [
      "a sub-category id",
      new Set(
        (await sql<
          { id: string }[]
        >`SELECT id FROM hfa_indicator_sub_categories`).map((r) => r.id),
      ),
    ],
    [
      "a service-category id",
      new Set(
        (await sql<
          { id: string }[]
        >`SELECT id FROM hfa_indicator_service_categories`).map((r) => r.id),
      ),
    ],
  ];
  for (const item of itemRows) {
    for (const [namespace, ids] of namespaces) {
      if (ids.has(item.id)) {
        throw new Error(
          `Variant item id "${item.id}" collides with ${namespace} — item ids must be unique across all HFA id namespaces`,
        );
      }
    }
  }

  const pairs = await sql<{ indicator_id: string; item_id: string }[]>`
    SELECT i.indicator_id, it.id AS item_id
    FROM hfa_indicators i
    JOIN hfa_indicator_variant_items it ON it.group_id = i.variant_group_id
  `;
  if (pairs.length > 0) {
    const variableIdRows = await sql<{ variable_id: string }[]>`
      SELECT DISTINCT variable_id FROM hfa_variables
    `;
    const variableIds = new Set(variableIdRows.map((r) => r.variable_id));
    const composed = new Set<string>();
    for (const p of pairs) {
      const name = composeHfaVariantColumnName(p.indicator_id, p.item_id);
      const source =
        `indicator "${p.indicator_id}" × variant item "${p.item_id}"`;
      if (isReservedHfaId(name)) {
        throw new Error(
          `Composed column name "${name}" (${source}) is reserved — choose a different item id`,
        );
      }
      if (indicatorIds.has(name)) {
        throw new Error(
          `Composed column name "${name}" (${source}) collides with an indicator id`,
        );
      }
      if (variableIds.has(name)) {
        throw new Error(
          `Composed column name "${name}" (${source}) collides with a survey variable`,
        );
      }
      if (composed.has(name)) {
        throw new Error(
          `Composed column name "${name}" (${source}) collides with another composed column name`,
        );
      }
      composed.add(name);
    }
  }

  const orphanCode = await sql<{ indicator_id: string; item_id: string }[]>`
    SELECT c.indicator_id, c.item_id
    FROM hfa_indicator_variant_code c
    JOIN hfa_indicators i ON i.indicator_id = c.indicator_id
    LEFT JOIN hfa_indicator_variant_items it
      ON it.id = c.item_id AND it.group_id = i.variant_group_id
    WHERE it.id IS NULL
    LIMIT 1
  `;
  if (orphanCode.length > 0) {
    throw new Error(
      `Variant code for indicator "${
        orphanCode[0].indicator_id
      }" references item "${
        orphanCode[0].item_id
      }" which is not in the indicator's variant group`,
    );
  }

  const variantOnly = await sql<{ indicator_id: string }[]>`
    SELECT DISTINCT c.indicator_id
    FROM hfa_indicator_variant_code c
    WHERE NOT EXISTS (
      SELECT 1 FROM hfa_indicator_code p
      WHERE p.indicator_id = c.indicator_id AND TRIM(p.code) != ''
    )
    LIMIT 1
  `;
  if (variantOnly.length > 0) {
    throw new Error(
      `Indicator "${
        variantOnly[0].indicator_id
      }" has variant code but no overall code — an indicator with variant code must have overall code`,
    );
  }
}

// Changing/nulling an indicator's variant_group_id deletes its code rows whose
// item is not in the new group: else stale code silently re-activates when the
// indicator is later reassigned to the old group.
async function deleteOutOfGroupVariantCode(
  sql: Sql,
  indicatorId: string,
  variantGroupId: string | null,
): Promise<void> {
  if (variantGroupId === null) {
    await sql`
      DELETE FROM hfa_indicator_variant_code WHERE indicator_id = ${indicatorId}
    `;
  } else {
    await sql`
      DELETE FROM hfa_indicator_variant_code
      WHERE indicator_id = ${indicatorId}
        AND item_id NOT IN (
          SELECT id FROM hfa_indicator_variant_items WHERE group_id = ${variantGroupId}
        )
    `;
  }
}

export async function getHfaIndicatorVariantGroups(
  mainDb: Sql,
): Promise<APIResponseWithData<HfaIndicatorVariantGroup[]>> {
  return await tryCatchDatabaseAsync(async () => {
    const rows = await mainDb<DBHfaIndicatorVariantGroup[]>`
      SELECT * FROM hfa_indicator_variant_groups ORDER BY sort_order, label
    `;
    return { success: true, data: rows.map(dbRowToHfaIndicatorVariantGroup) };
  });
}

export async function createHfaIndicatorVariantGroup(
  mainDb: Sql,
  group: HfaIndicatorVariantGroup,
): Promise<APIResponseNoData> {
  return await tryCatchDatabaseAsync(async () => {
    await mainDb`
      INSERT INTO hfa_indicator_variant_groups (id, label, sort_order)
      VALUES (${group.id}, ${group.label}, ${group.sortOrder})
    `;
    return { success: true };
  });
}

export async function updateHfaIndicatorVariantGroup(
  mainDb: Sql,
  oldId: string,
  group: HfaIndicatorVariantGroup,
): Promise<APIResponseNoData> {
  return await tryCatchDatabaseAsync(async () => {
    // An id change cascades to items.group_id and indicators.variant_group_id.
    await mainDb`
      UPDATE hfa_indicator_variant_groups
      SET id = ${group.id},
          label = ${group.label},
          sort_order = ${group.sortOrder}
      WHERE id = ${oldId}
    `;
    return { success: true };
  });
}

export async function deleteHfaIndicatorVariantGroup(
  mainDb: Sql,
  id: string,
): Promise<APIResponseNoData> {
  return await tryCatchDatabaseAsync(async () => {
    const referencing = await mainDb<{ indicator_id: string }[]>`
      SELECT indicator_id FROM hfa_indicators WHERE variant_group_id = ${id} ORDER BY indicator_id
    `;
    if (referencing.length > 0) {
      return {
        success: false,
        err:
          `Cannot delete variant group: still assigned to ${referencing.length} indicator(s) (e.g. "${
            referencing[0].indicator_id
          }")`,
      };
    }
    await mainDb`
      DELETE FROM hfa_indicator_variant_groups WHERE id = ${id}
    `;
    return { success: true };
  });
}

export async function reorderHfaIndicatorVariantGroups(
  mainDb: Sql,
  orderedIds: string[],
): Promise<APIResponseNoData> {
  return await tryCatchDatabaseAsync(async () => {
    await mainDb.begin(async (sql) => {
      for (let i = 0; i < orderedIds.length; i++) {
        await sql`
          UPDATE hfa_indicator_variant_groups
          SET sort_order = ${i}
          WHERE id = ${orderedIds[i]}
        `;
      }
    });
    return { success: true };
  });
}

export async function getHfaIndicatorVariantItems(
  mainDb: Sql,
): Promise<APIResponseWithData<HfaIndicatorVariantItem[]>> {
  return await tryCatchDatabaseAsync(async () => {
    const rows = await mainDb<DBHfaIndicatorVariantItem[]>`
      SELECT * FROM hfa_indicator_variant_items ORDER BY group_id, sort_order, label
    `;
    return { success: true, data: rows.map(dbRowToHfaIndicatorVariantItem) };
  });
}

export async function createHfaIndicatorVariantItem(
  mainDb: Sql,
  item: HfaIndicatorVariantItem,
): Promise<APIResponseNoData> {
  return await tryCatchDatabaseAsync(async () => {
    await mainDb.begin(async (sql) => {
      await sql`
        INSERT INTO hfa_indicator_variant_items (id, group_id, label, sort_order)
        VALUES (${item.id}, ${item.groupId}, ${item.label}, ${item.sortOrder})
      `;
      await assertVariantIntegrity(sql);
    });
    return { success: true };
  });
}

export async function updateHfaIndicatorVariantItem(
  mainDb: Sql,
  oldId: string,
  item: HfaIndicatorVariantItem,
): Promise<APIResponseNoData> {
  return await tryCatchDatabaseAsync(async () => {
    await mainDb.begin(async (sql) => {
      const oldRows = await sql<{ group_id: string }[]>`
        SELECT group_id FROM hfa_indicator_variant_items WHERE id = ${oldId}
      `;
      // Moving an item to another group orphans its code rows (their parents
      // are in the old group): delete them before the move.
      if (oldRows.length > 0 && oldRows[0].group_id !== item.groupId) {
        await sql`
          DELETE FROM hfa_indicator_variant_code WHERE item_id = ${oldId}
        `;
      }
      // An id change cascades to variant code rows.
      await sql`
        UPDATE hfa_indicator_variant_items
        SET id = ${item.id},
            group_id = ${item.groupId},
            label = ${item.label},
            sort_order = ${item.sortOrder}
        WHERE id = ${oldId}
      `;
      await assertVariantIntegrity(sql);
    });
    return { success: true };
  });
}

export async function deleteHfaIndicatorVariantItem(
  mainDb: Sql,
  id: string,
): Promise<APIResponseNoData> {
  return await tryCatchDatabaseAsync(async () => {
    // The item's variant code goes through its foreign key, so the indicators
    // that hold it are touched here, locked as in deleteHfaIndicatorCategory.
    await mainDb.begin(async (sql) => {
      await sql`
        SELECT 1 FROM hfa_indicator_variant_items WHERE id = ${id} FOR UPDATE
      `;
      await sql`
        UPDATE hfa_indicators SET updated_at = CURRENT_TIMESTAMP
        WHERE indicator_id IN (
          SELECT indicator_id FROM hfa_indicator_variant_code WHERE item_id = ${id}
        )
      `;
      await sql`DELETE FROM hfa_indicator_variant_items WHERE id = ${id}`;
    });
    return { success: true };
  });
}

export async function reorderHfaIndicatorVariantItems(
  mainDb: Sql,
  groupId: string,
  orderedIds: string[],
): Promise<APIResponseNoData> {
  return await tryCatchDatabaseAsync(async () => {
    await mainDb.begin(async (sql) => {
      for (let i = 0; i < orderedIds.length; i++) {
        await sql`
          UPDATE hfa_indicator_variant_items
          SET sort_order = ${i}
          WHERE id = ${orderedIds[i]} AND group_id = ${groupId}
        `;
      }
    });
    return { success: true };
  });
}

export async function getHfaIndicatorVariantCode(
  mainDb: Sql,
  indicatorId: string,
): Promise<APIResponseWithData<HfaIndicatorVariantCode[]>> {
  return await tryCatchDatabaseAsync(async () => {
    const rows = await mainDb<DBHfaIndicatorVariantCode[]>`
      SELECT * FROM hfa_indicator_variant_code
      WHERE indicator_id = ${indicatorId}
      ORDER BY time_point, item_id
    `;
    return { success: true, data: rows.map(dbRowToHfaIndicatorVariantCode) };
  });
}

export async function getAllHfaIndicatorVariantCode(
  mainDb: Sql,
): Promise<HfaIndicatorVariantCode[]> {
  const rows = await mainDb<DBHfaIndicatorVariantCode[]>`
    SELECT * FROM hfa_indicator_variant_code ORDER BY indicator_id, time_point, item_id
  `;
  return rows.map(dbRowToHfaIndicatorVariantCode);
}

// ============================================================================
// Indicators
// ============================================================================

// A person's create, at the end of the set order.
export async function createHfaIndicator(
  mainDb: Sql,
  indicator: Omit<HfaIndicatorFields, "indicatorId">,
): Promise<APIResponseWithData<{ indicatorId: string }>> {
  return await tryCatchDatabaseAsync(async () => {
    const indicatorId = await mainDb.begin(async (sql) => {
      // Serialises id and place assignment: two concurrent creates would
      // otherwise read the same highest id and the second insert would fail
      // on the key, or take the same place.
      await sql`LOCK TABLE hfa_indicators IN EXCLUSIVE MODE`;
      const taken = await sql<{ id: string }[]>`
        SELECT indicator_id AS id FROM hfa_indicators
        UNION
        SELECT DISTINCT variable_id FROM hfa_variables WHERE variable_id ~ '^ind[0-9]+$'
      `;
      const indicatorId = nextHfaIndicatorId(taken.map((r) => r.id));
      await sql`
        INSERT INTO hfa_indicators (indicator_id, category_id, sub_category_id, service_category_ids, short_label, definition, type, aggregation, sort_order, variant_group_id, updated_at)
        VALUES (${indicatorId}, ${indicator.categoryId}, ${indicator.subCategoryId}, ${
        JSON.stringify(indicator.serviceCategoryIds)
      }, ${indicator.shortLabel}, ${indicator.definition}, ${indicator.type}, ${indicator.aggregation}, (SELECT COALESCE(MAX(sort_order) + 1, 0) FROM hfa_indicators), ${indicator.variantGroupId}, CURRENT_TIMESTAMP)
      `;
      await assertVariantIntegrity(sql);
      return indicatorId;
    });
    return { success: true, data: { indicatorId } };
  });
}

export async function updateHfaIndicator(
  mainDb: Sql,
  indicator: HfaIndicatorFields,
): Promise<APIResponseNoData> {
  return await tryCatchDatabaseAsync(async () => {
    await mainDb.begin(async (sql) => {
      await deleteOutOfGroupVariantCode(
        sql,
        indicator.indicatorId,
        indicator.variantGroupId,
      );
      await sql`
        UPDATE hfa_indicators
        SET category_id = ${indicator.categoryId},
            sub_category_id = ${indicator.subCategoryId},
            service_category_ids = ${
        JSON.stringify(indicator.serviceCategoryIds)
      },
            short_label = ${indicator.shortLabel},
            definition = ${indicator.definition},
            type = ${indicator.type},
            aggregation = ${indicator.aggregation},
            variant_group_id = ${indicator.variantGroupId},
            updated_at = CURRENT_TIMESTAMP
        WHERE indicator_id = ${indicator.indicatorId}
      `;
      await assertVariantIntegrity(sql);
    });
    return { success: true };
  });
}

export async function deleteHfaIndicators(
  mainDb: Sql,
  indicatorIds: string[],
): Promise<APIResponseNoData> {
  return await tryCatchDatabaseAsync(async () => {
    if (indicatorIds.length === 0) {
      return { success: true };
    }
    await mainDb`
      DELETE FROM hfa_indicators WHERE indicator_id = ANY(${indicatorIds})
    `;
    return { success: true };
  });
}

// Why `ids` is not every stored indicator once, or undefined when it is.
function refuseIncompleteOrder(
  ids: string[],
  stored: Set<string>,
): string | undefined {
  const named = new Set<string>();
  const twice = new Set<string>();
  for (const id of ids) (named.has(id) ? twice : named).add(id);
  const unknown = [...named].filter((id) => !stored.has(id));
  const missing = [...stored].filter((id) => !named.has(id));
  const faults = [
    twice.size > 0 ? `named twice: ${[...twice].join(", ")}` : undefined,
    unknown.length > 0 ? `unknown: ${unknown.join(", ")}` : undefined,
    missing.length > 0 ? `missing: ${missing.join(", ")}` : undefined,
  ].filter((f) => f !== undefined);
  return faults.length === 0
    ? undefined
    : `The order must name every indicator exactly once; ${faults.join("; ")}.`;
}

// The set order: `indicatorIds` names every indicator once, and each takes
// its index as its sort order, in one statement. Refused, writing nothing,
// when the list misses an indicator, names one twice or names an id no
// indicator has; the table lock holds back a create or a delete between the
// check and the write. It moves no updated_at, so no indicator's
// verification state changes.
export async function reorderHfaIndicators(
  mainDb: Sql,
  indicatorIds: string[],
): Promise<APIResponseNoData> {
  return await tryCatchDatabaseAsync(async () =>
    await mainDb.begin(async (sql): Promise<APIResponseNoData> => {
      await sql`LOCK TABLE hfa_indicators IN EXCLUSIVE MODE`;
      const stored = await sql<{ indicator_id: string }[]>`
        SELECT indicator_id FROM hfa_indicators
      `;
      const refusal = refuseIncompleteOrder(
        indicatorIds,
        new Set(stored.map((r) => r.indicator_id)),
      );
      if (refusal) {
        return { success: false, err: refusal };
      }
      await sql`
        UPDATE hfa_indicators i
        SET sort_order = o.place - 1
        FROM unnest(${indicatorIds}::text[]) WITH ORDINALITY AS o(indicator_id, place)
        WHERE i.indicator_id = o.indicator_id
      `;
      return { success: true };
    })
  );
}

// The AI's create. Inserts only the ids not yet stored, at the end of the set
// order, read under the table lock a reorder takes, and returns the ids it
// created: an id taken between the caller's read and this insert is reported,
// not re-coded. Each created indicator needs human verification with its
// review, written in the same transaction.
export async function batchUploadHfaIndicators(
  mainDb: Sql,
  indicators: HfaIndicatorFields[],
  givenCode: HfaIndicatorCode[],
  givenVariantCode: HfaIndicatorVariantCode[],
  reviews: HfaIndicatorAiReview[],
): Promise<APIResponseWithData<{ createdIndicatorIds: string[] }>> {
  return await tryCatchDatabaseAsync(async () => {
    const code = givenCode.map(foldHfaCodeSnippets);
    const variantCode = givenVariantCode.map(foldHfaCodeSnippets);
    const refusal = refuseCode(code, variantCode) ??
      refuseUngroupedVariantCode(indicators, variantCode);
    if (refusal) {
      return { success: false, err: refusal };
    }
    const createdIndicatorIds: string[] = [];
    await mainDb.begin(async (sql) => {
      await sql`LOCK TABLE hfa_indicators IN EXCLUSIVE MODE`;
      const maxResult = await sql<{ max_order: number | null }[]>`
        SELECT MAX(sort_order) as max_order FROM hfa_indicators
      `;
      let nextSortOrder = (maxResult[0]?.max_order ?? -1) + 1;
      for (const ind of indicators) {
        const sortOrder = nextSortOrder;
        const inserted = await sql<{ indicator_id: string }[]>`
          INSERT INTO hfa_indicators (indicator_id, category_id, sub_category_id, service_category_ids, short_label, definition, type, aggregation, sort_order, variant_group_id, updated_at)
          VALUES (${ind.indicatorId}, ${ind.categoryId}, ${ind.subCategoryId}, ${
          JSON.stringify(ind.serviceCategoryIds)
        }, ${ind.shortLabel}, ${ind.definition}, ${ind.type}, ${ind.aggregation}, ${sortOrder}, ${ind.variantGroupId}, CURRENT_TIMESTAMP)
          ON CONFLICT (indicator_id) DO NOTHING
          RETURNING indicator_id
        `;
        if (inserted.length > 0) nextSortOrder++;
        for (const row of inserted) {
          createdIndicatorIds.push(row.indicator_id);
        }
      }

      const created = new Set(createdIndicatorIds);
      for (const c of code) {
        if (!c.code.trim() || !created.has(c.indicatorId)) continue;
        await sql`
          INSERT INTO hfa_indicator_code (indicator_id, time_point, code, filter_code)
          VALUES (${c.indicatorId}, ${c.timePoint}, ${c.code}, ${
          c.filterCode ?? null
        })
        `;
      }
      for (const c of variantCode) {
        if (!c.code.trim() || !created.has(c.indicatorId)) continue;
        await sql`
          INSERT INTO hfa_indicator_variant_code (indicator_id, time_point, item_id, code)
          VALUES (${c.indicatorId}, ${c.timePoint}, ${c.itemId}, ${c.code})
        `;
      }
      await assertVariantIntegrity(sql);
      await writeHumanVerificationRows(
        sql,
        reviews
          .filter((r) => created.has(r.indicatorId))
          .map((r) => ({ ...r, before: CREATED_BEFORE })),
      );
    });
    return { success: true, data: { createdIndicatorIds } };
  });
}

// Imports an entire HFA indicator workbook (categories + sub-categories +
// indicators + per-time-point code) in one transaction, under the table lock
// a reorder takes, so appended indicators go after the order it writes. Under
// Replace all, row order in each list defines sort_order, so reordering rows
// in the source spreadsheet reorders them in the app. Categories/sub-categories
// are written before indicators so the foreign keys always resolve.
export async function importHfaIndicatorsWorkbook(
  mainDb: Sql,
  data: HfaWorkbookImport,
): Promise<APIResponseWithData<HfaWorkbookImportResult>> {
  return await tryCatchDatabaseAsync(async () => {
    const storedIds = data.replaceAll ? new Set<string>() : new Set(
      (await mainDb<{ indicator_id: string }[]>`
        SELECT indicator_id FROM hfa_indicators
      `).map((r) => r.indicator_id),
    );
    const code = data.code.map(foldHfaCodeSnippets);
    const variantCode = data.variantCode.map(foldHfaCodeSnippets);
    const refusal = refuseCode(
      code.filter((c) => !storedIds.has(c.indicatorId)),
      variantCode.filter((c) => !storedIds.has(c.indicatorId)),
    );
    if (refusal) {
      return { success: false, err: refusal };
    }
    const skippedExisting: string[] = [];
    let imported = 0;
    await mainDb.begin(async (sql) => {
      await sql`LOCK TABLE hfa_indicators IN EXCLUSIVE MODE`;
      const {
        categories,
        subCategories,
        serviceCategories,
        variantGroups,
        variantItems,
        indicators,
        replaceAll,
      } = data;

      if (replaceAll) {
        // Deleting indicators cascades to hfa_indicator_code and
        // hfa_indicator_variant_code; delete in FK-safe order (indicators ->
        // sub-categories -> categories; variant groups only after indicators
        // no longer reference them, items cascade from groups).
        await sql`DELETE FROM hfa_indicators`;
        await sql`DELETE FROM hfa_indicator_sub_categories`;
        await sql`DELETE FROM hfa_indicator_categories`;
        await sql`DELETE FROM hfa_indicator_service_categories`;
        await sql`DELETE FROM hfa_indicator_variant_groups`;

        for (let i = 0; i < categories.length; i++) {
          const cat = categories[i];
          await sql`
            INSERT INTO hfa_indicator_categories (id, label, sort_order)
            VALUES (${cat.id}, ${cat.label}, ${i})
          `;
        }

        for (let i = 0; i < variantGroups.length; i++) {
          const vg = variantGroups[i];
          await sql`
            INSERT INTO hfa_indicator_variant_groups (id, label, sort_order)
            VALUES (${vg.id}, ${vg.label}, ${i})
          `;
        }

        const itemOrderByGroup = new Map<string, number>();
        for (const vi of variantItems) {
          const order = itemOrderByGroup.get(vi.groupId) ?? 0;
          itemOrderByGroup.set(vi.groupId, order + 1);
          await sql`
            INSERT INTO hfa_indicator_variant_items (id, group_id, label, sort_order)
            VALUES (${vi.id}, ${vi.groupId}, ${vi.label}, ${order})
          `;
        }

        for (let i = 0; i < serviceCategories.length; i++) {
          const svcCat = serviceCategories[i];
          await sql`
            INSERT INTO hfa_indicator_service_categories (id, label, sort_order)
            VALUES (${svcCat.id}, ${svcCat.label}, ${i})
          `;
        }

        const subOrderByCat = new Map<string, number>();
        for (const sc of subCategories) {
          const order = subOrderByCat.get(sc.categoryId) ?? 0;
          subOrderByCat.set(sc.categoryId, order + 1);
          await sql`
            INSERT INTO hfa_indicator_sub_categories (id, category_id, label, sort_order)
            VALUES (${sc.id}, ${sc.categoryId}, ${sc.label}, ${order})
          `;
        }
      } else {
        // Upsert categories, preserving existing order; new ones appended.
        const existingCatRows = await sql<{ id: string }[]>`
          SELECT id FROM hfa_indicator_categories
        `;
        const existingCatIds = new Set(existingCatRows.map((r) => r.id));
        const maxCatRow = await sql<{ m: number | null }[]>`
          SELECT MAX(sort_order) as m FROM hfa_indicator_categories
        `;
        let nextCatOrder = (maxCatRow[0]?.m ?? -1) + 1;
        for (const cat of categories) {
          if (existingCatIds.has(cat.id)) {
            await sql`
              UPDATE hfa_indicator_categories SET label = ${cat.label} WHERE id = ${cat.id}
            `;
          } else {
            await sql`
              INSERT INTO hfa_indicator_categories (id, label, sort_order)
              VALUES (${cat.id}, ${cat.label}, ${nextCatOrder++})
            `;
          }
        }

        // Upsert sub-categories, preserving existing order; new ones appended
        // within their category.
        const existingSubRows = await sql<
          { id: string; category_id: string; sort_order: number }[]
        >`
          SELECT id, category_id, sort_order FROM hfa_indicator_sub_categories
        `;
        const existingSubIds = new Set(existingSubRows.map((r) => r.id));
        const maxSubOrderByCat = new Map<string, number>();
        for (const r of existingSubRows) {
          maxSubOrderByCat.set(
            r.category_id,
            Math.max(maxSubOrderByCat.get(r.category_id) ?? -1, r.sort_order),
          );
        }
        for (const sc of subCategories) {
          if (existingSubIds.has(sc.id)) {
            await sql`
              UPDATE hfa_indicator_sub_categories
              SET category_id = ${sc.categoryId}, label = ${sc.label}
              WHERE id = ${sc.id}
            `;
          } else {
            const order = (maxSubOrderByCat.get(sc.categoryId) ?? -1) + 1;
            maxSubOrderByCat.set(sc.categoryId, order);
            await sql`
              INSERT INTO hfa_indicator_sub_categories (id, category_id, label, sort_order)
              VALUES (${sc.id}, ${sc.categoryId}, ${sc.label}, ${order})
            `;
          }
        }

        // Upsert service categories, preserving existing order; new ones appended.
        const existingSvcCatRows = await sql<{ id: string }[]>`
          SELECT id FROM hfa_indicator_service_categories
        `;
        const existingSvcCatIds = new Set(existingSvcCatRows.map((r) => r.id));
        const maxSvcCatRow = await sql<{ m: number | null }[]>`
          SELECT MAX(sort_order) as m FROM hfa_indicator_service_categories
        `;
        let nextSvcCatOrder = (maxSvcCatRow[0]?.m ?? -1) + 1;
        for (const svcCat of serviceCategories) {
          if (existingSvcCatIds.has(svcCat.id)) {
            await sql`
              UPDATE hfa_indicator_service_categories SET label = ${svcCat.label} WHERE id = ${svcCat.id}
            `;
          } else {
            await sql`
              INSERT INTO hfa_indicator_service_categories (id, label, sort_order)
              VALUES (${svcCat.id}, ${svcCat.label}, ${nextSvcCatOrder++})
            `;
          }
        }

        // Upsert variant groups, preserving existing order; new ones appended.
        const existingVgRows = await sql<{ id: string }[]>`
          SELECT id FROM hfa_indicator_variant_groups
        `;
        const existingVgIds = new Set(existingVgRows.map((r) => r.id));
        const maxVgRow = await sql<{ m: number | null }[]>`
          SELECT MAX(sort_order) as m FROM hfa_indicator_variant_groups
        `;
        let nextVgOrder = (maxVgRow[0]?.m ?? -1) + 1;
        for (const vg of variantGroups) {
          if (existingVgIds.has(vg.id)) {
            await sql`
              UPDATE hfa_indicator_variant_groups SET label = ${vg.label} WHERE id = ${vg.id}
            `;
          } else {
            await sql`
              INSERT INTO hfa_indicator_variant_groups (id, label, sort_order)
              VALUES (${vg.id}, ${vg.label}, ${nextVgOrder++})
            `;
          }
        }

        // Upsert variant items, preserving existing order; new ones appended
        // within their group. Moving an item to another group orphans its code
        // rows (their parents are in the old group): delete them first.
        const existingViRows = await sql<
          { id: string; group_id: string; sort_order: number }[]
        >`
          SELECT id, group_id, sort_order FROM hfa_indicator_variant_items
        `;
        const existingViById = new Map(existingViRows.map((r) => [r.id, r]));
        const maxViOrderByGroup = new Map<string, number>();
        for (const r of existingViRows) {
          maxViOrderByGroup.set(
            r.group_id,
            Math.max(maxViOrderByGroup.get(r.group_id) ?? -1, r.sort_order),
          );
        }
        for (const vi of variantItems) {
          const existing = existingViById.get(vi.id);
          if (existing) {
            if (existing.group_id !== vi.groupId) {
              await sql`
                DELETE FROM hfa_indicator_variant_code WHERE item_id = ${vi.id}
              `;
            }
            await sql`
              UPDATE hfa_indicator_variant_items
              SET group_id = ${vi.groupId}, label = ${vi.label}
              WHERE id = ${vi.id}
            `;
          } else {
            const order = (maxViOrderByGroup.get(vi.groupId) ?? -1) + 1;
            maxViOrderByGroup.set(vi.groupId, order);
            await sql`
              INSERT INTO hfa_indicator_variant_items (id, group_id, label, sort_order)
              VALUES (${vi.id}, ${vi.groupId}, ${vi.label}, ${order})
            `;
          }
        }
      }

      // Indicators
      let nextSortOrder = 0;
      if (!replaceAll) {
        const maxResult = await sql<{ max_order: number | null }[]>`
          SELECT MAX(sort_order) as max_order FROM hfa_indicators
        `;
        nextSortOrder = (maxResult[0]?.max_order ?? -1) + 1;
      }

      const insertedIndicatorIds = new Set<string>();
      for (let i = 0; i < indicators.length; i++) {
        const ind = indicators[i];
        if (storedIds.has(ind.indicatorId)) {
          skippedExisting.push(ind.indicatorId);
          continue;
        }
        const sortOrder = replaceAll ? i : nextSortOrder++;
        const inserted = await sql<{ indicator_id: string }[]>`
          INSERT INTO hfa_indicators (indicator_id, category_id, sub_category_id, service_category_ids, short_label, definition, type, aggregation, sort_order, variant_group_id, updated_at)
          VALUES (${ind.indicatorId}, ${ind.categoryId}, ${ind.subCategoryId}, ${
          JSON.stringify(ind.serviceCategoryIds)
        }, ${ind.shortLabel}, ${ind.definition}, ${ind.type}, ${ind.aggregation}, ${sortOrder}, ${ind.variantGroupId}, CURRENT_TIMESTAMP)
          ON CONFLICT (indicator_id) DO NOTHING
          RETURNING indicator_id
        `;
        // An id another write stored after the read above belongs to that
        // write: skip it, so its code is not replaced with this workbook's.
        if (inserted.length === 0) {
          skippedExisting.push(ind.indicatorId);
        } else {
          insertedIndicatorIds.add(ind.indicatorId);
        }
      }
      imported = insertedIndicatorIds.size;

      for (const indicatorId of insertedIndicatorIds) {
        await sql`DELETE FROM hfa_indicator_code WHERE indicator_id = ${indicatorId}`;
      }
      for (const c of code) {
        if (!c.code.trim() || !insertedIndicatorIds.has(c.indicatorId)) {
          continue;
        }
        await sql`
          INSERT INTO hfa_indicator_code (indicator_id, time_point, code, filter_code)
          VALUES (${c.indicatorId}, ${c.timePoint}, ${c.code}, ${
          c.filterCode ?? null
        })
        `;
      }
      for (const indicatorId of insertedIndicatorIds) {
        await sql`DELETE FROM hfa_indicator_variant_code WHERE indicator_id = ${indicatorId}`;
      }
      for (const vc of variantCode) {
        if (!vc.code.trim()) continue;
        if (!insertedIndicatorIds.has(vc.indicatorId)) continue;
        await sql`
          INSERT INTO hfa_indicator_variant_code (indicator_id, time_point, item_id, code)
          VALUES (${vc.indicatorId}, ${vc.timePoint}, ${vc.itemId}, ${vc.code})
        `;
      }
      await assertVariantIntegrity(sql);
    });
    return { success: true, data: { imported, skippedExisting } };
  });
}

type HfaIndicatorMainCode = {
  timePoint: string;
  code: string;
  filterCode?: string | undefined;
};

// Why the code a write would store is refused, or nothing: a filter without
// main code, or a snippet that does not parse, every failing row listed.
// Unknown variables are not refused here; the editor and the tools report them.
function refuseCode(
  code: HfaIndicatorCode[],
  variantCode: HfaIndicatorVariantCode[],
): string | undefined {
  const lines = [
    ...code
      .filter((c) => (c.filterCode?.trim() ?? "") !== "" && !c.code.trim())
      .map((c) =>
        `${c.indicatorId}, time point "${c.timePoint}": filter code requires indicator code`
      ),
    ...unparseableHfaCode([
      ...code.flatMap((c) => [
        {
          indicatorId: c.indicatorId,
          timePoint: c.timePoint,
          field: "code" as const,
          code: c.code,
        },
        {
          indicatorId: c.indicatorId,
          timePoint: c.timePoint,
          field: "filterCode" as const,
          code: c.filterCode ?? "",
        },
      ]),
      ...variantCode.map((c) => ({
        indicatorId: c.indicatorId,
        timePoint: c.timePoint,
        field: `variant:${c.itemId}` as const,
        code: c.code,
      })),
    ]).map((f) =>
      `${f.indicatorId}, time point "${f.timePoint}", ${
        hfaCodeRowLabel(f.field)
      }: ${describeHfaCodeError(f.error).en}`
    ),
  ];
  return lines.length === 0
    ? undefined
    : [`${lines.length} code snippet(s) refused:`, ...lines].join("\n");
}

type HfaIndicatorItemCode = {
  timePoint: string;
  itemId: string;
  code: string;
};

// One indicator's write: its row, and its main and variant code when given.
// An omitted list keeps the stored rows, but variant code outside the
// indicator's group is always deleted, since it is no longer its code.
export type HfaIndicatorBatchEntry = {
  indicator: HfaIndicatorFields;
  code?: HfaIndicatorMainCode[];
  variantCode?: HfaIndicatorItemCode[];
};

function refuseUngroupedVariantCode(
  indicators: HfaIndicatorFields[],
  variantCode: { indicatorId: string; code: string }[],
): string | undefined {
  const ungrouped = new Set(
    indicators.filter((i) => i.variantGroupId === null).map((i) =>
      i.indicatorId
    ),
  );
  const ids = [
    ...new Set(
      variantCode
        .filter((c) => c.code.trim() !== "" && ungrouped.has(c.indicatorId))
        .map((c) => c.indicatorId),
    ),
  ];
  return ids.length === 0
    ? undefined
    : `Variant code requires the indicator to be assigned a variant group: ${
      ids.join(", ")
    }`;
}

// The updated_at bump on the row is what makes a code change visible to
// hfaIndicatorsVersion: neither code table is hashed on its own.
async function writeHfaIndicatorEntry(
  sql: Sql,
  { indicator, code, variantCode }: HfaIndicatorBatchEntry,
): Promise<void> {
  const id = indicator.indicatorId;
  await deleteOutOfGroupVariantCode(sql, id, indicator.variantGroupId);
  await sql`
    UPDATE hfa_indicators
    SET category_id = ${indicator.categoryId},
        sub_category_id = ${indicator.subCategoryId},
        service_category_ids = ${JSON.stringify(indicator.serviceCategoryIds)},
        short_label = ${indicator.shortLabel},
        definition = ${indicator.definition},
        type = ${indicator.type},
        aggregation = ${indicator.aggregation},
        variant_group_id = ${indicator.variantGroupId},
        updated_at = CURRENT_TIMESTAMP
    WHERE indicator_id = ${id}
  `;
  if (code !== undefined) {
    await sql`DELETE FROM hfa_indicator_code WHERE indicator_id = ${id}`;
    for (const c of code) {
      if (!c.code.trim()) continue;
      await sql`
        INSERT INTO hfa_indicator_code (indicator_id, time_point, code, filter_code)
        VALUES (${id}, ${c.timePoint}, ${c.code}, ${c.filterCode ?? null})
      `;
    }
  }
  if (variantCode !== undefined) {
    await sql`DELETE FROM hfa_indicator_variant_code WHERE indicator_id = ${id}`;
    for (const c of variantCode) {
      if (!c.code.trim()) continue;
      await sql`
        INSERT INTO hfa_indicator_variant_code (indicator_id, time_point, item_id, code)
        VALUES (${id}, ${c.timePoint}, ${c.itemId}, ${c.code})
      `;
    }
  }
}

// The entries with every snippet folded as the write stores it, and why the
// code they would store is refused, if it is.
function foldHfaIndicatorEntries(given: HfaIndicatorBatchEntry[]): {
  entries: HfaIndicatorBatchEntry[];
  refusal: string | undefined;
} {
  const entries = given.map((e) => ({
    ...e,
    code: e.code?.map(foldHfaCodeSnippets),
    variantCode: e.variantCode?.map(foldHfaCodeSnippets),
  }));
  const variantCode = entries.flatMap((e) =>
    (e.variantCode ?? []).map((c) => ({
      ...c,
      indicatorId: e.indicator.indicatorId,
    }))
  );
  const refusal = refuseCode(
    entries.flatMap((e) =>
      (e.code ?? []).map((c) => ({
        ...c,
        indicatorId: e.indicator.indicatorId,
      }))
    ),
    variantCode,
  ) ?? refuseUngroupedVariantCode(
    entries.map((e) => e.indicator),
    variantCode,
  );
  return { entries, refusal };
}

// The write the editor's save and the AI's batch share, inside the caller's
// transaction.
async function writeHfaIndicatorEntries(
  sql: Sql,
  entries: HfaIndicatorBatchEntry[],
): Promise<void> {
  for (const entry of entries) {
    await writeHfaIndicatorEntry(sql, entry);
  }
  await assertVariantIntegrity(sql);
}

// The editor's save: the whole indicator, its main and variant code, refused
// before any write by refuseCode and refuseUngroupedVariantCode. With
// verify, a verified row at the indicator's new updated_at is written in the
// same transaction; without it, no row is written, so the indicator's row
// stops being current and it needs AI verification.
export async function saveHfaIndicatorFull(
  mainDb: Sql,
  indicator: HfaIndicatorFields,
  code: HfaIndicatorMainCode[],
  variantCode: HfaIndicatorItemCode[],
  verify: boolean,
): Promise<APIResponseNoData> {
  return await tryCatchDatabaseAsync(async () => {
    const { entries, refusal } = foldHfaIndicatorEntries([
      { indicator, code, variantCode },
    ]);
    if (refusal) {
      return { success: false, err: refusal };
    }
    await mainDb.begin(async (sql) => {
      await writeHfaIndicatorEntries(sql, entries);
      if (verify) {
        await writeVerifiedRow(sql, indicator.indicatorId);
      }
    });
    return { success: true };
  });
}

// A person's verification of the indicator as they saw it, `basis`
// (hfaIndicatorBasis). Refused for an id no indicator has, and when the
// stored indicator is no longer the one they saw, so a verify never covers a
// change, the AI's or another person's, that they have not seen.
export async function verifyHfaIndicator(
  mainDb: Sql,
  indicatorId: string,
  basis: string,
): Promise<APIResponseNoData> {
  return await tryCatchDatabaseAsync(async () =>
    await mainDb.begin(async (sql): Promise<APIResponseNoData> => {
      const stored = (await lockStoredIndicators(sql, [indicatorId])).get(
        indicatorId,
      );
      if (stored === undefined) {
        return { success: false, err: `Unknown indicator: ${indicatorId}` };
      }
      if (storedBasis(stored) !== basis) {
        return {
          success: false,
          err: t3({
            en:
              "This indicator has changed since you opened it, so it was not marked as verified. Open it again to see the change.",
            fr:
              "Cet indicateur a changé depuis que vous l'avez ouvert, il n'a donc pas été marqué comme vérifié. Ouvrez-le à nouveau pour voir la modification.",
            pt:
              "Este indicador mudou desde que o abriu, por isso não foi marcado como verificado. Abra-o novamente para ver a alteração.",
          }),
        };
      }
      await writeVerifiedRow(sql, indicatorId);
      return { success: true };
    })
  );
}

// A verified row at the indicator's updated_at, replacing any row it had,
// with its stamp copied in SQL (writeHumanVerificationRows says why).
async function writeVerifiedRow(
  sql: Sql,
  indicatorId: string,
): Promise<void> {
  await sql`
    INSERT INTO hfa_indicator_reviews
      (indicator_id, state, confidence, note, before_edit, indicator_updated_at)
    SELECT indicator_id, 'verified', NULL, NULL, NULL, updated_at
    FROM hfa_indicators WHERE indicator_id = ${indicatorId}
    ON CONFLICT (indicator_id) DO UPDATE SET
      state = EXCLUDED.state,
      confidence = EXCLUDED.confidence,
      note = EXCLUDED.note,
      before_edit = EXCLUDED.before_edit,
      indicator_updated_at = EXCLUDED.indicator_updated_at,
      updated_at = CURRENT_TIMESTAMP
  `;
}

// An indicator as stored, with its main and variant code.
type StoredHfaIndicator = {
  indicator: HfaIndicator;
  code: HfaIndicatorCode[];
  variantCode: HfaIndicatorVariantCode[];
};

// The indicators of `ids` as stored, by id, locked with their code until the
// caller's transaction ends, so what the caller compares and snapshots is
// what it replaces. The indicator rows take FOR UPDATE, not the FOR NO KEY
// UPDATE an UPDATE takes, because only FOR UPDATE holds back the foreign-key
// check of a code row inserted for them, as a time point's carry-forward
// inserts one. The code rows are locked as well because a time point's rename
// and a variant item's id change or delete reach them through their own
// foreign keys, without touching the indicator row.
async function lockStoredIndicators(
  sql: Sql,
  ids: string[],
): Promise<Map<string, StoredHfaIndicator>> {
  const rows = await sql<DBHfaIndicator[]>`
    SELECT * FROM hfa_indicators WHERE indicator_id = ANY(${ids})
    FOR UPDATE
  `;
  const code = Map.groupBy(
    (await sql<DBHfaIndicatorCode[]>`
      SELECT * FROM hfa_indicator_code WHERE indicator_id = ANY(${ids})
      ORDER BY indicator_id, time_point
      FOR UPDATE
    `).map(dbRowToHfaIndicatorCode),
    (c) => c.indicatorId,
  );
  const variantCode = Map.groupBy(
    (await sql<DBHfaIndicatorVariantCode[]>`
      SELECT * FROM hfa_indicator_variant_code WHERE indicator_id = ANY(${ids})
      ORDER BY indicator_id, time_point, item_id
      FOR UPDATE
    `).map(dbRowToHfaIndicatorVariantCode),
    (c) => c.indicatorId,
  );
  return new Map(rows.map((row) => [row.indicator_id, {
    indicator: dbRowToHfaIndicator(row),
    code: code.get(row.indicator_id) ?? [],
    variantCode: variantCode.get(row.indicator_id) ?? [],
  }]));
}

function storedBasis(stored: StoredHfaIndicator): string {
  return hfaIndicatorBasis(stored.indicator, stored.code, stored.variantCode);
}

// The review an AI write records for an indicator.
export type HfaIndicatorAiReview = {
  indicatorId: string;
  confidence: HfaIndicatorConfidence;
  note: string;
};

// One indicator of the AI's batch: its review, the basis (hfaIndicatorBasis)
// the AI made it against, and its edit when the AI changed it.
export type HfaIndicatorReviewedEntry = HfaIndicatorAiReview & {
  basis: string;
  edit?: HfaIndicatorBatchEntry;
};

// The AI's save, for update_hfa_indicators: every edit, then a needs human
// verification row for every entry, in one transaction, so every AI write
// lands there whatever the model asked. An entry without an edit moves
// nothing of its indicator. Refused before any write by refuseCode and
// refuseUngroupedVariantCode, for an id no indicator has, and when a stored
// indicator is no longer its entry's basis, so the AI's save never writes
// over, or leaves for a person, a version other than the one its entry names.
// A refusal applies nothing.
export async function saveHfaIndicatorsBatch(
  mainDb: Sql,
  given: HfaIndicatorReviewedEntry[],
): Promise<APIResponseNoData> {
  return await tryCatchDatabaseAsync(async () => {
    const { entries, refusal } = foldHfaIndicatorEntries(
      given.flatMap((e) => e.edit === undefined ? [] : [e.edit]),
    );
    if (refusal) {
      return { success: false, err: refusal };
    }
    return await mainDb.begin(async (sql): Promise<APIResponseNoData> => {
      const ids = given.map((e) => e.indicatorId);
      const stored = await lockStoredIndicators(sql, ids);
      const unknown = ids.filter((id) => !stored.has(id));
      if (unknown.length > 0) {
        return {
          success: false,
          err: `Unknown indicator(s): ${unknown.join(", ")}`,
        };
      }
      const basis = new Map(
        [...stored].map(([id, s]) => [id, storedBasis(s)]),
      );
      const changed = given
        .filter((e) => basis.get(e.indicatorId) !== e.basis)
        .map((e) => e.indicatorId);
      if (changed.length > 0) {
        return {
          success: false,
          err: `Indicator(s) changed after the read their basis comes from: ${
            changed.join(", ")
          }`,
        };
      }
      const before = await beforeSnapshots(
        sql,
        stored,
        new Set(entries.map((e) => e.indicator.indicatorId)),
      );
      if (entries.length > 0) {
        await writeHfaIndicatorEntries(sql, entries);
      }
      await writeHumanVerificationRows(
        sql,
        given.map((e) => ({
          indicatorId: e.indicatorId,
          confidence: e.confidence,
          note: e.note,
          before: before.get(e.indicatorId) ?? null,
        })),
      );
      return { success: true };
    });
  });
}

const CREATED_BEFORE = JSON.stringify(
  { kind: "created" } satisfies HfaIndicatorReviewBefore,
);

// The before snapshot each entry's row keeps, as JSON text: the snapshot of
// the indicator's current needs human verification row, so the person sees
// every AI change since the indicator was last at needs AI verification or
// verified; otherwise, for an entry that edits, the indicator as stored before
// this write. An entry with neither keeps none.
async function beforeSnapshots(
  sql: Sql,
  stored: Map<string, StoredHfaIndicator>,
  editedIds: Set<string>,
): Promise<Map<string, string>> {
  const kept = await sql<{ indicator_id: string; before_edit: string }[]>`
    SELECT r.indicator_id, r.before_edit
    FROM hfa_indicator_reviews r
    JOIN hfa_indicators i
      ON i.indicator_id = r.indicator_id
      AND i.updated_at = r.indicator_updated_at
    WHERE r.indicator_id = ANY(${[...stored.keys()]})
      AND r.state = 'needs_human_verification'
      AND r.before_edit IS NOT NULL
  `;
  const snapshots = new Map(kept.map((r) => [r.indicator_id, r.before_edit]));
  for (const [id, s] of stored) {
    if (!editedIds.has(id) || snapshots.has(id)) continue;
    const { indicatorId: _id, sortOrder: _sortOrder, ...indicator } =
      s.indicator;
    const snapshot: HfaIndicatorReviewBefore = {
      kind: "edited",
      indicator,
      code: s.code.map((c) => ({
        timePoint: c.timePoint,
        code: c.code,
        ...(c.filterCode === undefined ? {} : { filterCode: c.filterCode }),
      })),
      variantCode: s.variantCode.map((c) => ({
        timePoint: c.timePoint,
        itemId: c.itemId,
        code: c.code,
      })),
    };
    snapshots.set(
      id,
      JSON.stringify(hfaIndicatorReviewBeforeSchema.parse(snapshot)),
    );
  }
  return snapshots;
}

// One needs human verification row per review, replacing any row the
// indicator has. Its indicator_updated_at is copied from the indicator in
// SQL, after the transaction's writes: a copy through a JS Date holds
// milliseconds where the stamp holds microseconds, and would never be
// current.
async function writeHumanVerificationRows(
  sql: Sql,
  rows: (HfaIndicatorAiReview & { before: string | null })[],
): Promise<void> {
  if (rows.length === 0) {
    return;
  }
  await sql`
    INSERT INTO hfa_indicator_reviews
      (indicator_id, state, confidence, note, before_edit, indicator_updated_at)
    SELECT i.indicator_id, 'needs_human_verification', v.confidence, v.note,
      v.before_edit, i.updated_at
    FROM unnest(
      ${rows.map((r) => r.indicatorId)}::text[],
      ${rows.map((r) => r.confidence)}::text[],
      ${rows.map((r) => r.note)}::text[],
      ${rows.map((r) => r.before)}::text[]
    ) AS v(indicator_id, confidence, note, before_edit), hfa_indicators i
    WHERE i.indicator_id = v.indicator_id
    ON CONFLICT (indicator_id) DO UPDATE SET
      state = EXCLUDED.state,
      confidence = EXCLUDED.confidence,
      note = EXCLUDED.note,
      before_edit = EXCLUDED.before_edit,
      indicator_updated_at = EXCLUDED.indicator_updated_at,
      updated_at = CURRENT_TIMESTAMP
  `;
}

// ============================================================================
// Indicator Code (per time_point)
// ============================================================================

export async function getHfaIndicatorCode(
  mainDb: Sql,
  indicatorId: string,
): Promise<APIResponseWithData<HfaIndicatorCode[]>> {
  return await tryCatchDatabaseAsync(async () => {
    const rows = await mainDb<DBHfaIndicatorCode[]>`
      SELECT * FROM hfa_indicator_code WHERE indicator_id = ${indicatorId} ORDER BY time_point
    `;
    return { success: true, data: rows.map(dbRowToHfaIndicatorCode) };
  });
}

export async function getAllHfaIndicatorCode(
  mainDb: Sql,
): Promise<HfaIndicatorCode[]> {
  const rows = await mainDb<DBHfaIndicatorCode[]>`
    SELECT * FROM hfa_indicator_code ORDER BY indicator_id, time_point
  `;
  return rows.map(dbRowToHfaIndicatorCode);
}

// Each indicator's source is the latest other round with code for it, not the
// latest round: a round that did not ask a question holds no code for it, and
// a later round that asks it again should start from the code an earlier round
// had. The variant code comes from that same round. Code is blank as in
// resetHfaIndicatorReviewsForTimePoint.
export async function carryHfaIndicatorCodeForward(
  sql: Sql,
  timePoint: string,
): Promise<void> {
  const sources = () =>
    sql`
      SELECT DISTINCT ON (c.indicator_id) c.indicator_id, c.time_point
      FROM hfa_indicator_code c
      JOIN hfa_time_points tp ON tp.label = c.time_point
      WHERE c.time_point != ${timePoint} AND c.code ~ '[^[:space:]]'
      ORDER BY c.indicator_id, tp.sort_order DESC
    `;
  await sql`
    INSERT INTO hfa_indicator_code (indicator_id, time_point, code, filter_code)
    SELECT c.indicator_id, ${timePoint}, c.code, c.filter_code
    FROM hfa_indicator_code c
    JOIN (${sources()}) s
      ON s.indicator_id = c.indicator_id AND s.time_point = c.time_point
    ON CONFLICT DO NOTHING
  `;
  await sql`
    INSERT INTO hfa_indicator_variant_code (indicator_id, time_point, item_id, code)
    SELECT v.indicator_id, ${timePoint}, v.item_id, v.code
    FROM hfa_indicator_variant_code v
    JOIN (${sources()}) s
      ON s.indicator_id = v.indicator_id AND s.time_point = v.time_point
    ON CONFLICT DO NOTHING
  `;
}

// ============================================================================
// Reviews
// ============================================================================

// A write to an indicator that writes no review row of its own leaves the
// old row in place, so the join is what drops a row whose indicator has been
// written since, leaving that indicator at needs AI verification.
export async function getHfaIndicatorReviews(
  mainDb: Sql,
): Promise<APIResponseWithData<HfaIndicatorReview[]>> {
  return await tryCatchDatabaseAsync(async () => {
    const rows = await mainDb<DBHfaIndicatorReview[]>`
      SELECT r.indicator_id, r.state, r.confidence, r.note, r.before_edit
      FROM hfa_indicator_reviews r
      JOIN hfa_indicators i
        ON i.indicator_id = r.indicator_id
        AND i.updated_at = r.indicator_updated_at
      ORDER BY r.indicator_id
    `;
    return { success: true, data: rows.map(dbRowToHfaIndicatorReview) };
  });
}

// A survey import replaces the time point's variables, so any code that
// reads them may now mean something else, whether or not it changed. Code is
// blank as JS trim reads it, which strips newlines and tabs that TRIM keeps.
export async function resetHfaIndicatorReviewsForTimePoint(
  sql: Sql,
  timePoint: string,
): Promise<void> {
  await sql`
    DELETE FROM hfa_indicator_reviews
    WHERE indicator_id IN (
      SELECT indicator_id FROM hfa_indicator_code
      WHERE time_point = ${timePoint} AND code ~ '[^[:space:]]'
      UNION
      SELECT indicator_id FROM hfa_indicator_variant_code
      WHERE time_point = ${timePoint} AND code ~ '[^[:space:]]'
    )
  `;
}

// ============================================================================
// Dictionary for Validation
// ============================================================================

export async function getHfaDictionaryForValidation(
  mainDb: Sql,
): Promise<APIResponseWithData<HfaDictionaryForValidation>> {
  return await tryCatchDatabaseAsync(async () => {
    const tpRows = await mainDb<{ label: string }[]>`
      SELECT label FROM hfa_time_points ORDER BY sort_order
    `;
    const variableRows = await mainDb<
      {
        time_point: string;
        variable_id: string;
        variable_label: string;
        variable_type: string;
      }[]
    >`
      SELECT time_point, variable_id, variable_label, variable_type FROM hfa_variables ORDER BY time_point, variable_id
    `;
    const valueRows = await mainDb<
      {
        time_point: string;
        variable_id: string;
        value: string;
        value_label: string;
        sentinel_class: SentinelClass | "";
      }[]
    >`
      SELECT time_point, variable_id, value, value_label, sentinel_class FROM hfa_variable_values ORDER BY time_point, variable_id, value
    `;

    const timePoints = tpRows.map((tp) => {
      return {
        timePoint: tp.label,
        variables: variableRows
          .filter((v) => v.time_point === tp.label)
          .map((v) => ({
            variableId: v.variable_id,
            variableLabel: v.variable_label,
            variableType: v.variable_type,
          })),
        values: valueRows
          .filter((v) => v.time_point === tp.label)
          .map((v) => ({
            variableId: v.variable_id,
            value: v.value,
            valueLabel: v.value_label,
            sentinelClass: v.sentinel_class,
          })),
      };
    });

    return { success: true, data: { timePoints } };
  });
}

// Rewrites the service-category list of every indicator tagged with `id`,
// in one read and one write. The rows are locked so an indicator saved
// alongside cannot be written back with the old list, at the strength a
// plain UPDATE takes, so inserts that reference an indicator are not held.
async function rewriteServiceCategoryTags(
  sql: Sql,
  id: string,
  rewrite: (ids: string[]) => string[],
): Promise<void> {
  const rows = await sql<
    Pick<DBHfaIndicator, "indicator_id" | "service_category_ids">[]
  >`
    SELECT indicator_id, service_category_ids FROM hfa_indicators
    FOR NO KEY UPDATE
  `;
  const changed = rows.flatMap((row) => {
    const ids = z.array(z.string()).parse(JSON.parse(row.service_category_ids));
    return ids.includes(id)
      ? [{ indicatorId: row.indicator_id, ids: JSON.stringify(rewrite(ids)) }]
      : [];
  });
  if (changed.length === 0) {
    return;
  }
  await sql`
    UPDATE hfa_indicators AS h
    SET service_category_ids = v.ids, updated_at = CURRENT_TIMESTAMP
    FROM unnest(
      ${changed.map((c) => c.indicatorId)}::text[],
      ${changed.map((c) => c.ids)}::text[]
    ) AS v(indicator_id, ids)
    WHERE h.indicator_id = v.indicator_id
  `;
}
