import { Hono } from "hono";
import type { Sql } from "postgres";
import {
  cancelDatasetHfaImportRun,
  cancelDatasetHmisImportRun,
  computeHfaCacheHash,
  createDatasetHmisScheduledImport,
  deleteAllDatasetHmisData,
  deleteDatasetHfaData,
  deleteDatasetHmisScheduledImport,
  enqueueDatasetHmisCsvImportRun,
  enqueueDatasetHmisImportRun,
  getDatasetHfaImportRunSummaries,
  getDatasetHfaItemsForDisplay,
  getDatasetHmisImportLedgerItems,
  getDatasetHmisImportRunDetail,
  getDatasetHmisImportRunSummaries,
  getDatasetHmisItemsForDisplay,
  getDatasetHmisScheduledImports,
  getHfaIndicatorReviewsVersion,
  getInstanceDatasetsSummary,
  getInstanceIndicatorsSummary,
  getInstanceStructureSummary,
  getLatestCompleteHfaMappings,
  getStoredDhis2CredentialsDecrypted,
  getStoredDhis2CredentialsInfo,
  getStructureSchema,
  getVersionsForDatasetHmis,
  isDhis2CredentialsEncryptionKeyConfigured,
  launchDatasetHfaCsvImportRun,
  launchDatasetHmisCsvImportRun,
  launchDatasetHmisDhis2ImportRun,
  resolveDatasetHfaReview,
  resolveDatasetHmisCsvReview,
  tryCatchDatabaseAsync,
  updateDatasetHmisScheduledImport,
} from "../../db/mod.ts";
import {
  getHfaRegistryAdminAreaNames,
  previewHfaFacilityChanges,
} from "../../db/instance/hfa_facilities.ts";
import { parseXlsForm } from "../../server_only_funcs_csvs/parse_xlsform.ts";
import { getCsvDetails } from "../../server_only_funcs_csvs/get_csv_components.ts";
import { getXlsxSheetNamesRaw } from "../../server_only_funcs_csvs/read_xlsx_raw.ts";
import {
  type HfaFileFacilityScan,
  scanHfaDuplicates,
  scanHfaFileFacilities,
  scanHfaHeadersWithValues,
  summarizeHfaFacilityColumns,
} from "../../server_only_funcs_csvs/scan_hfa_rows.ts";
import { scanHmisCsvIndicatorValues } from "../../worker_routines/import_hmis_data_csv/scan_indicator_values.ts";
import { classifyElements } from "../../worker_routines/import_hmis_data_dhis2/dispatch.ts";
import { resolveAssetFileOrThrow } from "../../db/instance/assets.ts";
import { log } from "../../middleware/logging.ts";
import {
  notifyInstanceConfigUpdatedFromDb,
  notifyInstanceDatasetsUpdated,
  notifyInstanceIndicatorsUpdated,
  notifyInstanceStructureUpdated,
} from "../../task_management/notify_instance_updated.ts";
import { _FETCH_CACHE_DATASET_HFA_ITEMS } from "../caches/dataset.ts";
import { defineRoute } from "../route-helpers.ts";
import { requireVisibleAssets } from "../../auth/asset_visibility.ts";
import { requirePermission } from "../../auth/guards.ts";
import {
  _RECODABLE_FACILITY_COLUMNS,
  csvCell,
  type HfaCsvMappingParams,
  type HfaFacilityRecodeRow,
  NO_STORED_DHIS2_CONNECTION,
  type StructureSchema,
  throwIfErrWithData,
} from "lib";

export const routesDatasets = new Hono();

//////////////////////////
//                      //
//    Dataset detail    //
//                      //
//////////////////////////

defineRoute(
  routesDatasets,
  "getDatasetHmisVersions",
  log("getDatasetHmisVersions"),
  async (c) => {
    const res = await getVersionsForDatasetHmis(c.var.mainDb);
    return c.json(res);
  },
);

/////////////////////////
//                     //
//    Dataset items    //
//                     //
/////////////////////////

defineRoute(
  routesDatasets,
  "getDatasetHmisImportLedger",
  log("getDatasetHmisImportLedger"),
  async (c) => {
    const res = await getDatasetHmisImportLedgerItems(c.var.mainDb);
    return c.json(res);
  },
);

defineRoute(
  routesDatasets,
  "getDatasetHmisDisplayInfo",
  log("getDatasetHmisDisplayInfo"),
  async (c, { body }) => {
    // Computed live on every call. Since vizItems moved to the import ledger
    // (~1.4k rows, not a dataset_hmis scan) the read costs a few ms, so the
    // Valkey layer that used to shield it (ds_hmis_v2) was deleted along with
    // its liabilities: the mid-run cache-bypass dance and the prefix-bump
    // obligation on every payload-shape change. Client-side caching remains:
    // the T2 IndexedDB cache keys on versionId + countIndicatorsVersion,
    // which only flip at run end (running-run versions are hidden from
    // readers: see getVersionsForDatasetHmis), and the client bypasses it
    // while a run is active, so mid-run reads stay live end to end. The
    // count stamp, not the full one: a calculated indicator's definition
    // changes nothing about this datatable.
    const res = await getDatasetHmisItemsForDisplay(
      c.var.mainDb,
      body.versionId,
      body.countIndicatorsVersion,
      body.structureSchema,
    );
    return c.json(res);
  },
);

/////////////////////////////////
//                             //
//    DHIS2 import runs        //
//                             //
/////////////////////////////////

defineRoute(
  routesDatasets,
  "launchDatasetHmisDhis2Run",
  log("launchDatasetHmisDhis2Run"),
  async (c, { body }) => {
    // No pre-validation: validating would decrypt the password in the host,
    // and decryption is worker-only; bad stored credentials fail the run
    // loudly within seconds.
    const stored = await getStoredDhis2CredentialsInfo(c.var.mainDb);
    if (!stored) {
      return c.json({ success: false, err: NO_STORED_DHIS2_CONNECTION.en });
    }
    const res = await launchDatasetHmisDhis2ImportRun(c.var.mainDb, {
      dhis2Url: stored.url,
      selection: body.selection,
      trigger: "manual",
      triggeredBy: c.var.globalUser?.email ?? "unknown",
      onComplete: async () => {
        notifyInstanceDatasetsUpdated(
          await getInstanceDatasetsSummary(c.var.mainDb),
        );
      },
    });
    if (res.success) {
      // Flip hmisImportRunActive on every connected client now: their
      // display caches must be bypassed for the run's duration.
      notifyInstanceDatasetsUpdated(
        await getInstanceDatasetsSummary(c.var.mainDb),
      );
    }
    return c.json(res);
  },
);

// C6: explicit queueing while a run is active (the client always asks the
// user first; queueing is never the silent default). Unattended when it
// fires, so it requires stored credentials up front.
defineRoute(
  routesDatasets,
  "enqueueDatasetHmisDhis2Run",
  log("enqueueDatasetHmisDhis2Run"),
  async (c, { body }) => {
    const stored = await getStoredDhis2CredentialsInfo(c.var.mainDb);
    if (!stored) {
      return c.json({
        success: false,
        err: NO_STORED_DHIS2_CONNECTION.en,
      });
    }
    const res = await enqueueDatasetHmisImportRun(c.var.mainDb, {
      dhis2Url: stored.url,
      selection: body.selection,
      triggeredBy: c.var.globalUser?.email ?? "unknown",
    });
    if (res.success) {
      notifyInstanceDatasetsUpdated(
        await getInstanceDatasetsSummary(c.var.mainDb),
      );
    }
    return c.json(res);
  },
);

defineRoute(
  routesDatasets,
  "getDatasetHmisImportRuns",
  async (c) => {
    const res = await getDatasetHmisImportRunSummaries(c.var.mainDb);
    return c.json(res);
  },
);

defineRoute(
  routesDatasets,
  "getDatasetHmisImportRunDetail",
  log("getDatasetHmisImportRunDetail"),
  async (c, { params }) => {
    const res = await getDatasetHmisImportRunDetail(
      c.var.mainDb,
      params.run_id,
    );
    return c.json(res);
  },
);

defineRoute(
  routesDatasets,
  "cancelDatasetHmisDhis2Run",
  log("cancelDatasetHmisDhis2Run"),
  async (c, { body }) => {
    const res = await cancelDatasetHmisImportRun(c.var.mainDb, body.runId);
    if (res.success) {
      notifyInstanceDatasetsUpdated(
        await getInstanceDatasetsSummary(c.var.mainDb),
      );
    }
    return c.json(res);
  },
);

defineRoute(
  routesDatasets,
  "classifyDatasetHmisDhis2Selection",
  log("classifyDatasetHmisDhis2Selection"),
  async (c, { body }) => {
    try {
      const dataIds = [...new Set(body.dataIds)];
      // One attempt and a 15 s budget per call: the wizard waits on this, and
      // the run retries its own classification.
      const routes = await classifyElements(dataIds, {
        dhis2Credentials: await getStoredDhis2CredentialsDecrypted(
          c.var.mainDb,
        ),
        retryOptions: { maxAttempts: 1 },
        timeout: 15000,
      });
      const idsRefusedFor = (reason: "dhis2_indicator" | "not_found") =>
        dataIds.filter((id) => {
          const route = routes.get(id);
          return route?.kind === "unknown" && route.reason === reason;
        });
      return c.json({
        success: true,
        data: {
          formulaIds: idsRefusedFor("dhis2_indicator"),
          notFoundIds: idsRefusedFor("not_found"),
        },
      });
    } catch (e) {
      return c.json({
        success: false,
        err: e instanceof Error ? e.message : String(e),
      });
    }
  },
);

/////////////////////////////////////////
//                                     //
//    DHIS2 credentials + schedules    //
//                                     //
/////////////////////////////////////////

defineRoute(
  routesDatasets,
  "getDatasetHmisDhis2Scheduling",
  log("getDatasetHmisDhis2Scheduling"),
  async (c) => {
    const stored = await getStoredDhis2CredentialsInfo(c.var.mainDb);
    const res = {
      success: true as const,
      data: {
        schedules: await getDatasetHmisScheduledImports(c.var.mainDb),
        storedCredentials: stored ?? undefined,
        encryptionKeyConfigured: isDhis2CredentialsEncryptionKeyConfigured(),
      },
    };
    return c.json(res);
  },
);

// Schedules fire unattended, so they cannot be created or re-enabled
// before the instance has stored credentials.
async function assertUnattendedReady(mainDb: Sql): Promise<string | null> {
  const stored = await getStoredDhis2CredentialsInfo(mainDb);
  if (!stored) {
    return NO_STORED_DHIS2_CONNECTION.en;
  }
  return null;
}

defineRoute(
  routesDatasets,
  "createDatasetHmisDhis2Schedule",
  log("createDatasetHmisDhis2Schedule"),
  async (c, { body }) => {
    const blocked = await assertUnattendedReady(c.var.mainDb);
    if (blocked) {
      return c.json({ success: false, err: blocked });
    }
    const res = await createDatasetHmisScheduledImport(
      c.var.mainDb,
      body.schedule,
      c.var.globalUser?.email ?? "unknown",
    );
    if (res.success) {
      notifyInstanceDatasetsUpdated(
        await getInstanceDatasetsSummary(c.var.mainDb),
      );
    }
    return c.json(res);
  },
);

defineRoute(
  routesDatasets,
  "updateDatasetHmisDhis2Schedule",
  log("updateDatasetHmisDhis2Schedule"),
  async (c, { body }) => {
    // Editing a one-shot re-enables it (the re-arm gesture), so it goes
    // through the same unattended gate as create/enable.
    if (body.schedule.kind === "one_shot") {
      const blocked = await assertUnattendedReady(c.var.mainDb);
      if (blocked) {
        return c.json({ success: false, err: blocked });
      }
    }
    const res = await updateDatasetHmisScheduledImport(
      c.var.mainDb,
      body.id,
      body.schedule,
    );
    if (res.success) {
      // The edit clears the last-fire outcome: the instance-wide attention
      // banner must clear with it.
      notifyInstanceDatasetsUpdated(
        await getInstanceDatasetsSummary(c.var.mainDb),
      );
    }
    return c.json(res);
  },
);

defineRoute(
  routesDatasets,
  "deleteDatasetHmisDhis2Schedule",
  log("deleteDatasetHmisDhis2Schedule"),
  async (c, { body }) => {
    const res = await deleteDatasetHmisScheduledImport(c.var.mainDb, body.id);
    if (res.success) {
      notifyInstanceDatasetsUpdated(
        await getInstanceDatasetsSummary(c.var.mainDb),
      );
    }
    return c.json(res);
  },
);

// New deletion endpoints
defineRoute(
  routesDatasets,
  "deleteAllDatasetHmisData",
  log("deleteAllDatasetHmisData"),
  async (c, { body }) => {
    const res = await deleteAllDatasetHmisData(c.var.mainDb, body.windowing);
    if (res.success) {
      notifyInstanceDatasetsUpdated(
        await getInstanceDatasetsSummary(c.var.mainDb),
      );
    }
    return c.json(res);
  },
);

/////////////////////////////
//                         //
//    CSV import runs      //
//                         //
/////////////////////////////

// Stateless: parses headers from the named asset for the wizard's Columns
// step: no pin check, the wizard always wants current bytes. Nothing is
// persisted by this call.
defineRoute(
  routesDatasets,
  "parseDatasetHmisCsvHeaders",
  requireVisibleAssets("fileName"),
  log("parseDatasetHmisCsvHeaders"),
  async (c, { body }) => {
    let filePath: string;
    try {
      ({ filePath } = await resolveAssetFileOrThrow(body.fileName, null));
    } catch (e) {
      return c.json({
        success: false,
        err: e instanceof Error ? e.message : String(e),
      });
    }
    const res = await getCsvDetails(filePath, body.fileName);
    if (!res.success) {
      return c.json(res);
    }
    return c.json({ success: true, data: { headers: res.data.headers } });
  },
);

// Stateless: the distinct values of the indicator column with their row
// counts, for the wizard's mapping step, and the pin of the bytes read,
// which the launch passes back. Nothing is persisted.
defineRoute(
  routesDatasets,
  "scanDatasetHmisCsvIndicatorValues",
  requireVisibleAssets("fileName"),
  log("scanDatasetHmisCsvIndicatorValues"),
  async (c, { body }) => {
    try {
      const { filePath, pin } = await resolveAssetFileOrThrow(
        body.fileName,
        null,
      );
      const values = await scanHmisCsvIndicatorValues({
        csvFilePath: filePath,
        columns: body.columns,
      });
      return c.json({ success: true, data: { pin, values } });
    } catch (e) {
      return c.json({
        success: false,
        err: e instanceof Error ? e.message : String(e),
      });
    }
  },
);

defineRoute(
  routesDatasets,
  "launchDatasetHmisCsvRun",
  requireVisibleAssets("config.fileName"),
  log("launchDatasetHmisCsvRun"),
  async (c, { body }) => {
    const res = await launchDatasetHmisCsvImportRun(c.var.mainDb, {
      config: body.config,
      triggeredBy: c.var.globalUser?.email ?? "unknown",
      onComplete: async () => {
        notifyInstanceDatasetsUpdated(
          await getInstanceDatasetsSummary(c.var.mainDb),
        );
      },
    });
    if (res.success) {
      // Flip hmisImportRunActive on every connected client now: their
      // display caches must be bypassed for the run's duration.
      notifyInstanceDatasetsUpdated(
        await getInstanceDatasetsSummary(c.var.mainDb),
      );
    }
    return c.json(res);
  },
);

defineRoute(
  routesDatasets,
  "enqueueDatasetHmisCsvRun",
  requireVisibleAssets("config.fileName"),
  log("enqueueDatasetHmisCsvRun"),
  async (c, { body }) => {
    const res = await enqueueDatasetHmisCsvImportRun(c.var.mainDb, {
      config: body.config,
      triggeredBy: c.var.globalUser?.email ?? "unknown",
    });
    if (res.success) {
      notifyInstanceDatasetsUpdated(
        await getInstanceDatasetsSummary(c.var.mainDb),
      );
    }
    return c.json(res);
  },
);

defineRoute(
  routesDatasets,
  "resolveDatasetHmisCsvReview",
  log("resolveDatasetHmisCsvReview"),
  async (c, { body }) => {
    const res = await resolveDatasetHmisCsvReview(c.var.mainDb, {
      runId: body.runId,
      action: body.action,
      onComplete: async () => {
        notifyInstanceDatasetsUpdated(
          await getInstanceDatasetsSummary(c.var.mainDb),
        );
      },
    });
    if (res.success) {
      notifyInstanceDatasetsUpdated(
        await getInstanceDatasetsSummary(c.var.mainDb),
      );
    }
    return c.json(res);
  },
);

// ============================================================================
// HFA Dataset Routes
// ============================================================================

//////////////////////////
//                      //
//    HFA Dataset detail    //
//                      //
//////////////////////////

/////////////////////////
//                     //
//    HFA Dataset items    //
//                     //
/////////////////////////

defineRoute(
  routesDatasets,
  "getDatasetHfaDisplayInfo",
  log("getDatasetHfaDisplayInfo"),
  async (c) => {
    const tpRows = await c.var.mainDb<
      { label: string; sort_order: number; imported_at: string | null }[]
    >`
      SELECT label, sort_order, imported_at FROM hfa_time_points ORDER BY sort_order
    `;
    const hash = computeHfaCacheHash(tpRows);

    const existing = await _FETCH_CACHE_DATASET_HFA_ITEMS.get(
      {},
      { hash },
    );

    if (existing) {
      return c.json(existing);
    }

    const newPromise = getDatasetHfaItemsForDisplay(
      c.var.mainDb,
    );

    _FETCH_CACHE_DATASET_HFA_ITEMS.setPromise(
      newPromise,
      {},
      { hash },
    );

    const res = await newPromise;
    return c.json(res);
  },
);

defineRoute(
  routesDatasets,
  "deleteDatasetHfaData",
  log("deleteDatasetHfaData"),
  async (c, { body }) => {
    const res = await deleteDatasetHfaData(c.var.mainDb, body.timePoint);
    if (res.success) {
      notifyInstanceDatasetsUpdated(
        await getInstanceDatasetsSummary(c.var.mainDb),
      );
    }
    return c.json(res);
  },
);

/////////////////////////////
//                         //
//    HFA import runs      //
//                         //
/////////////////////////////

// Stateless: parses the CSV headers from the named assets and checks the
// XLSForm's sheets, for the wizard's mappings step: no pin check, the
// wizard always wants current bytes. Nothing is persisted by this call.
defineRoute(
  routesDatasets,
  "parseDatasetHfaCsvHeaders",
  requireVisibleAssets("csvFileName", "xlsFormFileName"),
  log("parseDatasetHfaCsvHeaders"),
  async (c, { body }) => {
    let csvFilePath: string;
    let xlsFormFilePath: string;
    try {
      ({ filePath: csvFilePath } = await resolveAssetFileOrThrow(
        body.csvFileName,
        null,
      ));
      ({ filePath: xlsFormFilePath } = await resolveAssetFileOrThrow(
        body.xlsFormFileName,
        null,
      ));
    } catch (e) {
      return c.json({
        success: false,
        err: e instanceof Error ? e.message : String(e),
      });
    }
    const sheetNames = getXlsxSheetNamesRaw(xlsFormFilePath);
    if (!sheetNames.includes("survey") || !sheetNames.includes("choices")) {
      return c.json({
        success: false,
        err:
          "The XLSForm file must contain both 'survey' and 'choices' sheets.",
      });
    }
    const res = await getCsvDetails(csvFilePath, body.csvFileName);
    if (!res.success) {
      return c.json(res);
    }
    return c.json(
      await tryCatchDatabaseAsync(async () => ({
        success: true as const,
        data: {
          headers: res.data.headers,
          headersWithValues: await scanHfaHeadersWithValues(csvFilePath),
        },
      })),
    );
  },
);

// The kept row of every facility in the named assets, read through the
// facility columns. Stateless, like every wizard preview.
async function scanHfaFacilitiesForPreview(
  mainDb: Sql,
  body:
    & Pick<
      HfaCsvMappingParams,
      | "facilityIdColumn"
      | "rowFilters"
      | "dedupStrategy"
      | "dedupOverrides"
      | "facilityColumns"
    >
    & { csvFileName: string; xlsFormFileName: string },
  contextHeaders: string[],
): Promise<{ scan: HfaFileFacilityScan; schema: StructureSchema }> {
  const csvFile = await resolveAssetFileOrThrow(body.csvFileName, null);
  const xlsFormFile = await resolveAssetFileOrThrow(body.xlsFormFileName, null);
  const resSchema = await getStructureSchema(mainDb, "hfa");
  throwIfErrWithData(resSchema);
  const scan = await scanHfaFileFacilities({
    csvFilePath: csvFile.filePath,
    mappings: body,
    facilityColumns: body.facilityColumns,
    adminDepth: resSchema.data.adminDepth,
    xlsForm: parseXlsForm(xlsFormFile.filePath),
    contextHeaders,
  });
  return { scan, schema: resSchema.data };
}

defineRoute(
  routesDatasets,
  "previewDatasetHfaFacilityColumns",
  requireVisibleAssets("csvFileName", "xlsFormFileName"),
  log("previewDatasetHfaFacilityColumns"),
  async (c, { body }) => {
    return c.json(
      await tryCatchDatabaseAsync(async () => {
        const { scan } = await scanHfaFacilitiesForPreview(
          c.var.mainDb,
          body,
          [],
        );
        return {
          success: true as const,
          data: summarizeHfaFacilityColumns({
            scan,
            facilityColumns: body.facilityColumns,
            registryAdminNames: await getHfaRegistryAdminAreaNames(
              c.var.mainDb,
            ),
          }),
        };
      }),
    );
  },
);

// The recode rows are the new facilities and those with a change in a
// recodable column, the cells a recode may name.
defineRoute(
  routesDatasets,
  "previewDatasetHfaFacilityChanges",
  requireVisibleAssets("csvFileName", "xlsFormFileName"),
  log("previewDatasetHfaFacilityChanges"),
  async (c, { body }) => {
    return c.json(
      await tryCatchDatabaseAsync(async () => {
        const { scan, schema } = await scanHfaFacilitiesForPreview(
          c.var.mainDb,
          body,
          body.contextHeaders,
        );
        const preview = await previewHfaFacilityChanges(c.var.mainDb, {
          file: scan.facilities,
          facilityColumns: body.facilityColumns,
          schema,
          timePoint: body.timePoint.trim(),
          decisions: body.facilityChanges,
        });
        const recodable = _RECODABLE_FACILITY_COLUMNS.filter((col) =>
          body.facilityColumns.optional[col] !== undefined
        );
        const newIds = new Set(preview.newFacilityIds);
        const changedIds = new Set(
          preview.changes
            .filter((g) => recodable.some((col) => col === g.column))
            .flatMap((g) => g.facilities.map((f) => f.facilityId)),
        );
        const recodeRows: HfaFacilityRecodeRow[] = scan.facilities
          .filter((f) =>
            newIds.has(f.facilityId) || changedIds.has(f.facilityId)
          )
          .map((f) => ({
            facilityId: f.facilityId,
            isNew: newIds.has(f.facilityId),
            values: Object.fromEntries(
              recodable.map((col) => [col, f.optional[col] ?? ""]),
            ),
            context: f.context,
          }));
        return { success: true as const, data: { preview, recodeRows } };
      }),
    );
  },
);

defineRoute(
  routesDatasets,
  "getDatasetHfaLatestMappings",
  async (c) => {
    return c.json(await getLatestCompleteHfaMappings(c.var.mainDb));
  },
);

type HfaImportSnapshot = {
  structureLastUpdated: string | undefined;
  hfaSchema: string;
  hfaIndicatorReviewsVersion: string;
};

// An HFA import writes the facility registry, may switch on facility columns
// and resets the reviews of the indicators with code in its time point, so a
// run that completes with the structure stamp moved also tells the structure
// channel, one that changed the HFA schema the config channel, and one that
// moved the review stamp the indicators channel.
async function notifyHfaImportFinished(
  mainDb: Sql,
  before: HfaImportSnapshot,
): Promise<void> {
  notifyInstanceDatasetsUpdated(await getInstanceDatasetsSummary(mainDb));
  const structure = await getInstanceStructureSummary(mainDb);
  if (structure.structureLastUpdated !== before.structureLastUpdated) {
    notifyInstanceStructureUpdated(structure);
  }
  if ((await readHfaSchemaText(mainDb)) !== before.hfaSchema) {
    await notifyInstanceConfigUpdatedFromDb(mainDb);
  }
  if (
    (await getHfaIndicatorReviewsVersion(mainDb)) !==
      before.hfaIndicatorReviewsVersion
  ) {
    notifyInstanceIndicatorsUpdated(await getInstanceIndicatorsSummary(mainDb));
  }
}

async function readHfaSchemaText(mainDb: Sql): Promise<string> {
  const res = await getStructureSchema(mainDb, "hfa");
  return res.success ? JSON.stringify(res.data) : "";
}

async function snapshotBeforeHfaImport(
  mainDb: Sql,
): Promise<HfaImportSnapshot> {
  return {
    structureLastUpdated: (await getInstanceStructureSummary(mainDb))
      .structureLastUpdated,
    hfaSchema: await readHfaSchemaText(mainDb),
    hfaIndicatorReviewsVersion: await getHfaIndicatorReviewsVersion(mainDb),
  };
}

// Stateless: streams the named asset through the wizard's filters and reports
// the facilities left with several rows (the wizard's duplicates step).
defineRoute(
  routesDatasets,
  "previewDatasetHfaDuplicates",
  requireVisibleAssets("csvFileName"),
  log("previewDatasetHfaDuplicates"),
  async (c, { body }) => {
    let filePath: string;
    try {
      ({ filePath } = await resolveAssetFileOrThrow(body.csvFileName, null));
    } catch (e) {
      return c.json({
        success: false,
        err: e instanceof Error ? e.message : String(e),
      });
    }
    const data = await scanHfaDuplicates(
      filePath,
      body.facilityIdColumn,
      body.rowFilters,
    );
    return c.json({ success: true, data });
  },
);

defineRoute(
  routesDatasets,
  "launchDatasetHfaCsvRun",
  requireVisibleAssets("config.csvFileName", "config.xlsFormFileName"),
  log("launchDatasetHfaCsvRun"),
  async (c, { body }) => {
    const before = await snapshotBeforeHfaImport(c.var.mainDb);
    const res = await launchDatasetHfaCsvImportRun(c.var.mainDb, {
      input: body.config,
      triggeredBy: c.var.globalUser?.email ?? "unknown",
      onComplete: () => notifyHfaImportFinished(c.var.mainDb, before),
    });
    return c.json(res);
  },
);

defineRoute(
  routesDatasets,
  "getDatasetHfaImportRuns",
  async (c) => {
    const res = await getDatasetHfaImportRunSummaries(c.var.mainDb);
    return c.json(res);
  },
);

defineRoute(
  routesDatasets,
  "resolveDatasetHfaReview",
  log("resolveDatasetHfaReview"),
  async (c, { body }) => {
    const before = await snapshotBeforeHfaImport(c.var.mainDb);
    const res = await resolveDatasetHfaReview(c.var.mainDb, {
      runId: body.runId,
      action: body.action,
      onComplete: () => notifyHfaImportFinished(c.var.mainDb, before),
    });
    return c.json(res);
  },
);

defineRoute(
  routesDatasets,
  "cancelDatasetHfaRun",
  log("cancelDatasetHfaRun"),
  async (c, { body }) => {
    const res = await cancelDatasetHfaImportRun(c.var.mainDb, body.runId);
    return c.json(res);
  },
);

// A cursor, not a COPY stream: a `COPY ... TO STDOUT` read through
// postgres.js `.readable()` leaves its pooled connection unable to answer
// the next query.
export function buildDatasetCsvResponse(
  mainDb: Sql,
  family: "hmis" | "hfa",
): Response {
  const query = family === "hmis"
    ? mainDb<Record<string, string | number>[]>`
      SELECT d.facility_id, i.indicator_common_id, d.period_id, d.count
      FROM dataset_hmis d
      JOIN indicators i ON i.data_id = d.data_id
    `
    : mainDb<Record<string, string | number>[]>`
      SELECT facility_id, time_point, variable_id, value FROM hfa_data
    `;
  const header = family === "hmis"
    ? "facility_id,indicator_common_id,period_id,count\n"
    : "facility_id,time_point,variable_id,value\n";
  const batches = query.cursor(10_000)[Symbol.asyncIterator]();
  let fetching: Promise<unknown> = Promise.resolve();
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(encoder.encode(header));
    },
    async pull(controller) {
      const batch = batches.next();
      fetching = batch;
      const { done, value } = await batch;
      if (done) {
        controller.close();
        return;
      }
      controller.enqueue(
        encoder.encode(
          value
            .map((row) =>
              Object.values(row).map((cell) => csvCell(String(cell))).join(
                ",",
              ) + "\n"
            )
            .join(""),
        ),
      );
    },
    // postgres.js closes a cursor through the batch it last delivered, so a
    // batch still being fetched lands first: closing before it would leave
    // its portal suspended and the connection waiting forever.
    async cancel() {
      await fetching.catch(() => undefined);
      await batches.return?.();
    },
  });
  return new Response(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${family}_data.csv"`,
    },
  });
}

routesDatasets.get(
  "/datasets/:family/export/csv",
  requirePermission("can_view_data"),
  log("exportDatasetCsv"),
  (c) => {
    const family = c.req.param("family");
    if (family !== "hmis" && family !== "hfa") {
      return c.notFound();
    }
    return buildDatasetCsvResponse(c.var.mainDb, family);
  },
);
