import { Sql } from "postgres";
import { getStoredDhis2CredentialsInfo } from "./instance_dhis2_credentials.ts";
import {
  APIResponseWithData,
  type DatasetType,
  type FacilityFamily,
  type InstanceDatasetsSummary,
  InstanceDetail,
  type InstanceIndicatorsSummary,
  type InstanceStructureSummary,
  OtherUser,
  type StructureFamilyCounts,
  throwIfErrWithData,
} from "lib";
import {
  _INSTANCE_COUNTRY_ISO3,
  _INSTANCE_ID,
  _INSTANCE_NAME,
} from "../../exposed_env_vars.ts";
import { detectHasAnyRows, tryCatchDatabaseAsync } from "./../utils.ts";
import type { DBUser } from "./_main_database_types.ts";
import { getGeoJsonMapSummaries } from "./geojson_maps.ts";
import {
  getAdminAreaLabelsConfig,
  getAiContextConfig,
  getStructureSchema,
} from "./config.ts";
import { getCurrentDatasetHmisMaxVersionId } from "./dataset_hmis.ts";
import {
  countQueuedDatasetHmisImportRuns,
  hasRunningDatasetHmisImportRun,
} from "./dataset_hmis_import_runs.ts";
import { hasScheduledImportAttention } from "./dataset_hmis_scheduled_imports.ts";
import { computeHfaCacheHash } from "./dataset_hfa.ts";
import { getHfaWeightsCoverage } from "./hfa_facility_weights.ts";
import { getIcehCacheHash } from "./dataset_iceh.ts";
import { getScopeGrantsByEmail, otherUserFromRow } from "./users.ts";
import { getTeamIdsByEmail } from "./teams.ts";

// Every indicator row's sort order is hashed because a reorder moves no
// updated_at, and the run reads the indicators in the set order. Each row's
// updated_at is hashed, not their MAX, because updated_at is its
// transaction's start: a write that commits after a later-started one lands
// below the MAX.
export async function getHfaIndicatorsVersion(mainDb: Sql): Promise<string> {
  const result = await mainDb<{ version: string | null }[]>`
    SELECT MD5(
      COALESCE((
        SELECT string_agg(indicator_id || ':' || sort_order || ':' || updated_at::text, ',' ORDER BY indicator_id)
        FROM hfa_indicators
      ), '') || '|' ||
      COALESCE((
        SELECT string_agg(id || ':' || label || ':' || sort_order, ',' ORDER BY id)
        FROM hfa_indicator_categories
      ), '') || '|' ||
      COALESCE((
        SELECT string_agg(id || ':' || category_id || ':' || label || ':' || sort_order, ',' ORDER BY id)
        FROM hfa_indicator_sub_categories
      ), '') || '|' ||
      COALESCE((
        SELECT string_agg(id || ':' || label || ':' || sort_order, ',' ORDER BY id)
        FROM hfa_indicator_service_categories
      ), '') || '|' ||
      -- Variant group/item edits don't touch hfa_indicators.updated_at, so
      -- they must feed the hash directly (same reason as the label tables
      -- above). Variant CODE needs no term: every code write rides a write
      -- that bumps the parent's updated_at (saveHfaIndicatorFull, imports,
      -- group reassignment) or cascades from an item/group row change that
      -- alters these aggregates.
      COALESCE((
        SELECT string_agg(id || ':' || label || ':' || sort_order, ',' ORDER BY id)
        FROM hfa_indicator_variant_groups
      ), '') || '|' ||
      COALESCE((
        SELECT string_agg(id || ':' || group_id || ':' || label || ':' || sort_order, ',' ORDER BY id)
        FROM hfa_indicator_variant_items
      ), '')
    ) as version
  `;
  return result[0]?.version ?? "none";
}

// Apart from getHfaIndicatorsVersion, so that a review moves no package's
// recorded hfaIndicatorsVersion. Every write of a review row sets its
// updated_at. A hash of every row, not of MAX and COUNT: updated_at is its
// transaction's start, so a write that commits after a later-started one
// lands below the MAX and would move neither.
export async function getHfaIndicatorReviewsVersion(
  mainDb: Sql,
): Promise<string> {
  const result = await mainDb<{ version: string | null }[]>`
    SELECT MD5(COALESCE((
      SELECT string_agg(indicator_id || ':' || updated_at::text, ',' ORDER BY indicator_id)
      FROM hfa_indicator_reviews
    ), '')) as version
  `;
  return result[0]?.version ?? "none";
}

// The full dictionary stamp: every indicator row, whatever its type. Keys
// the indicator manager's cache and rides the SSE summary.
export async function getIndicatorsVersion(
  mainDb: Sql,
): Promise<string> {
  const result = await mainDb<{ version: string | null }[]>`
    SELECT MD5(
      COALESCE((SELECT MAX(updated_at) FROM indicators)::text, '') || '|' ||
      (SELECT COUNT(*) FROM indicators)::text
    ) as version
  `;
  return result[0]?.version ?? "none";
}

// The count stamp: the rows an HMIS extract is actually built from, the
// analysed counts (`is_count AND include_in_analysis`). Editing a calculated
// definition does not move it, so the datatable caches it keys never churn on
// a formula edit.
export async function getCountIndicatorsVersion(
  mainDb: Sql,
): Promise<string> {
  const result = await mainDb<{ version: string | null }[]>`
    SELECT MD5(
      COALESCE((SELECT MAX(updated_at) FROM indicators WHERE is_count AND include_in_analysis)::text, '') || '|' ||
      (SELECT COUNT(*) FROM indicators WHERE is_count AND include_in_analysis)::text
    ) as version
  `;
  return result[0]?.version ?? "none";
}

export async function getInstanceUsers(mainDb: Sql): Promise<OtherUser[]> {
  const [rows, grants, teams] = await Promise.all([
    mainDb<DBUser[]>`SELECT * FROM users ORDER BY email`,
    getScopeGrantsByEmail(mainDb),
    getTeamIdsByEmail(mainDb),
  ]);
  return rows.map((row) =>
    otherUserFromRow(
      row,
      grants.get(row.email) ?? [],
      teams.get(row.email) ?? [],
    )
  );
}

export async function getInstanceIndicatorsSummary(
  mainDb: Sql,
): Promise<InstanceIndicatorsSummary> {
  const hmisIndicators = (
    await mainDb<
      { count: number }[]
    >`SELECT COUNT(*) as count FROM indicators`
  )[0]?.count ?? 0;
  const hfaIndicators = (
    await mainDb<
      { count: number }[]
    >`SELECT COUNT(*) as count FROM hfa_indicators`
  )[0]?.count ?? 0;
  const indicatorsVersion = await getIndicatorsVersion(mainDb);
  const countIndicatorsVersion = await getCountIndicatorsVersion(mainDb);
  const hfaIndicatorsVersion = await getHfaIndicatorsVersion(mainDb);
  const hfaIndicatorReviewsVersion = await getHfaIndicatorReviewsVersion(
    mainDb,
  );
  return {
    indicators: {
      hmisIndicators,
      hfaIndicators,
    },
    indicatorsVersion,
    countIndicatorsVersion,
    hfaIndicatorsVersion,
    hfaIndicatorReviewsVersion,
  };
}

async function getStructureFamilyCounts(
  mainDb: Sql,
  family: FacilityFamily,
): Promise<StructureFamilyCounts> {
  const row = (
    await mainDb.unsafe<
      {
        admin_area_1s: number;
        admin_area_2s: number;
        admin_area_3s: number;
        admin_area_4s: number;
        facilities: number;
      }[]
    >(`
      SELECT
        (SELECT COUNT(*) FROM admin_areas_${family}_1)::int AS admin_area_1s,
        (SELECT COUNT(*) FROM admin_areas_${family}_2)::int AS admin_area_2s,
        (SELECT COUNT(*) FROM admin_areas_${family}_3)::int AS admin_area_3s,
        (SELECT COUNT(*) FROM admin_areas_${family}_4)::int AS admin_area_4s,
        (SELECT COUNT(*) FROM facilities_${family})::int AS facilities
    `)
  )[0];
  return {
    adminArea1s: row?.admin_area_1s ?? 0,
    adminArea2s: row?.admin_area_2s ?? 0,
    adminArea3s: row?.admin_area_3s ?? 0,
    adminArea4s: row?.admin_area_4s ?? 0,
    facilities: row?.facilities ?? 0,
  };
}

export async function getInstanceStructureSummary(
  mainDb: Sql,
): Promise<InstanceStructureSummary> {
  const hmis = await getStructureFamilyCounts(mainDb, "hmis");
  const hfa = await getStructureFamilyCounts(mainDb, "hfa");
  // "Structure set up" = either family's tree is non-empty
  const hasData = hmis.adminArea1s > 0 || hfa.adminArea1s > 0;
  if (!hasData) {
    return {
      structure: undefined,
      structureLastUpdated: undefined,
      hfaWeights: [],
    };
  }
  const lastUpdatedRow = (
    await mainDb<{ config_json_value: string }[]>`
      SELECT config_json_value FROM instance_config WHERE config_key = 'structure_last_updated'
    `
  ).at(0);
  return {
    structure: { hmis, hfa },
    structureLastUpdated: lastUpdatedRow
      ? JSON.parse(lastUpdatedRow.config_json_value)
      : "legacy",
    hfaWeights: await getHfaWeightsCoverage(mainDb),
  };
}

export async function getInstanceDatasetsSummary(
  mainDb: Sql,
): Promise<InstanceDatasetsSummary> {
  const datasetsWithData: DatasetType[] = [];
  if (await detectHasAnyRows(mainDb, "dataset_hmis")) {
    datasetsWithData.push("hmis");
  }
  if (await detectHasAnyRows(mainDb, "hfa_data")) {
    datasetsWithData.push("hfa");
  }
  if (await detectHasAnyRows(mainDb, "iceh_data")) {
    datasetsWithData.push("iceh");
  }
  const hmis = await getCurrentDatasetHmisMaxVersionId(mainDb);
  // Running-run versions excluded, same as every version reader: see
  // getVersionsForDatasetHmis.
  const hmisNVersions = (
    await mainDb<
      { count: number }[]
    >`SELECT COUNT(*) as count FROM dataset_hmis_versions
        WHERE id NOT IN (
          SELECT version_id FROM dataset_hmis_import_runs
          WHERE status = 'running' AND version_id IS NOT NULL
        )`
  )[0]?.count ?? 0;
  const hfaTimePointRows = await mainDb<
    {
      label: string;
      period_id: string;
      sort_order: number;
      imported_at: string | null;
    }[]
  >`
    SELECT label, period_id, sort_order, imported_at FROM hfa_time_points ORDER BY sort_order
  `;
  const hfaCacheHash = computeHfaCacheHash(hfaTimePointRows);
  const icehCacheHash = await getIcehCacheHash(mainDb);
  return {
    datasetsWithData,
    datasetVersions: {
      hmis,
      hfa: hfaTimePointRows.length > 0 ? hfaTimePointRows.length : undefined,
    },
    hmisNVersions,
    hmisImportRunActive: await hasRunningDatasetHmisImportRun(mainDb),
    hmisImportRunsQueued: await countQueuedDatasetHmisImportRuns(mainDb),
    hmisScheduledImportAttention: await hasScheduledImportAttention(mainDb),
    hfaTimePoints: hfaTimePointRows.map((r) => ({
      label: r.label,
      periodId: r.period_id,
      sortOrder: r.sort_order,
      importedAt: r.imported_at ?? undefined,
    })),
    hfaCacheHash,
    icehCacheHash,
  };
}

export async function getInstanceDetail(
  mainDb: Sql,
): Promise<APIResponseWithData<InstanceDetail>> {
  return await tryCatchDatabaseAsync(async () => {
    // The per-family structure schemas. A missing row (near-zero probability,
    // guarded by the pre-deploy check) renders as null rather than failing the
    // whole instance detail.
    const hmisSchemaRes = await getStructureSchema(mainDb, "hmis");
    const hfaSchemaRes = await getStructureSchema(mainDb, "hfa");
    const structureSchemaHmis = hmisSchemaRes.success
      ? hmisSchemaRes.data
      : null;
    const structureSchemaHfa = hfaSchemaRes.success ? hfaSchemaRes.data : null;

    // Get admin area labels config
    const adminAreaLabelsRes = await getAdminAreaLabelsConfig(mainDb);
    throwIfErrWithData(adminAreaLabelsRes);
    const adminAreaLabels = adminAreaLabelsRes.data;

    // Absent = "", never an error (getAiContextConfig): a missing context
    // must not fail the whole instance read.
    const aiContextRes = await getAiContextConfig(mainDb);
    throwIfErrWithData(aiContextRes);
    const aiContext = aiContextRes.data;

    // Per-family counts + last-updated, shared with the SSE structure summary
    const structureSummary = await getInstanceStructureSummary(mainDb);
    const structure = structureSummary.structure;

    const hmisIndicatorsCount = (
      await mainDb<{ total_count: number }[]>`
        SELECT count(*) AS total_count
        FROM indicators
      `
    ).at(0)?.total_count ?? 0;

    const hfaIndicatorsCount = (
      await mainDb<{ total_count: number }[]>`
        SELECT count(*) AS total_count
        FROM hfa_indicators
      `
    ).at(0)?.total_count ?? 0;

    const datasetsWithData: DatasetType[] = [];
    if (await detectHasAnyRows(mainDb, "dataset_hmis")) {
      datasetsWithData.push("hmis");
    }
    if (await detectHasAnyRows(mainDb, "hfa_data")) {
      datasetsWithData.push("hfa");
    }
    if (await detectHasAnyRows(mainDb, "iceh_data")) {
      datasetsWithData.push("iceh");
    }

    const hmisVersion = await getCurrentDatasetHmisMaxVersionId(mainDb);
    const hfaTimePointCount = (
      await mainDb<
        { count: number }[]
      >`SELECT COUNT(*) as count FROM hfa_time_points`
    )[0].count;

    const instanceDetails: InstanceDetail = {
      instanceId: _INSTANCE_ID,
      instanceName: _INSTANCE_NAME,
      countryIso3: _INSTANCE_COUNTRY_ISO3,
      structureSchemaHmis,
      structureSchemaHfa,
      adminAreaLabels,
      aiContext,
      structure,
      structureLastUpdated: structureSummary.structureLastUpdated,
      hfaWeights: structureSummary.hfaWeights,
      indicators: {
        hmisIndicators: hmisIndicatorsCount,
        hfaIndicators: hfaIndicatorsCount,
      },
      dhis2ConnectionUrl: (await getStoredDhis2CredentialsInfo(mainDb))?.url ??
        null,
      geojsonMaps: await getGeoJsonMapSummaries(mainDb),
      datasetsWithData,
      datasetVersions: {
        hmis: hmisVersion,
        hfa: hfaTimePointCount > 0 ? hfaTimePointCount : undefined,
      },
    };
    return { success: true, data: instanceDetails };
  });
}
