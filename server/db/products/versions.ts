import { Sql } from "postgres";
import {
  type APIResponseWithData,
  applySlideDeckThemeToLegacyConfig,
  type AuthorRun,
  type FigureBlock,
  type FigureBundle,
  figureBundleSchema,
  type ImageBlock,
  liveAuthorRunLen,
  parseJsonOrThrow,
  reportFiguresSchema,
  reportImagesSchema,
  type ReportVersionDetail,
  type ReportVersionLineageStep,
  type ReportVersionSummary,
  slideConfigSchema,
  type SlideDeckConfig,
  slideDeckConfigSchema,
  type SlideDeckSlideEditors,
  type SlideDeckVersionDetail,
  type SlideDeckVersionSlide,
  type SlideDeckVersionSummary,
  type VersionEditor,
  type VisualizationVersionDetail,
  type VisualizationVersionSummary,
} from "lib";
import {
  type FigureBlockMut,
  type SlideLayoutNodeLike,
  transformFigureBlock,
  walkSlideLayoutNodes,
} from "../migrations/data_transforms/_figure_block.ts";
import { transformSlideText } from "../migrations/data_transforms/_slide_text.ts";
import { tryCatchDatabaseAsync } from "../utils.ts";
import {
  type DBReportVersion,
  type DBSlideDeckVersion,
  type DBVisualizationVersion,
} from "../instance/_main_database_types.ts";
import {
  generateUniqueProductId,
  generateUniqueSlideId,
} from "../../utils/id_generation.ts";
import { touchProduct } from "./_product_row.ts";
import { requireFolderExists } from "./folders.ts";
import { getSlides, mintSlideIds, reSequence } from "./slides.ts";
import { getSlideDeckDetail } from "./slide_decks.ts";
import { getReportBodyAuthors, getReportDetail } from "./reports.ts";
import {
  getVisualizationDetail,
  visualizationResolvedPair,
} from "./visualizations.ts";

// Newest N versions kept per document; pruned in the writer after each insert.
const VERSIONS_KEEP = 100;

export const VERSION_NOT_FOUND = "Version not found";

// True byte size of stored text, so the detail responses agree with the SQL
// octet_length() the list queries use.
function utf8Bytes(s: string): number {
  return new TextEncoder().encode(s).length;
}

// Version snapshots are stored VERBATIM (no schema re-parse on insert): they
// mirror content already validated when it was written to the live tables,
// and a later schema change must not be able to fail the version write.
// Validation happens on the way OUT: restore and copy parse with the current
// schemas. The parse alone cannot cover a renamed key (Zod strip mode drops
// unknown keys), nor a slide text CommonMark reads as something else than what
// was drawn, so every path that reads a snapshot out runs the shared
// figure-block transforms, and a slide's its text transform, first.

function upgradeSnapshotFigures(
  figures: Record<string, FigureBlock>,
): Record<string, FigureBlock> {
  for (const block of Object.values(figures)) {
    transformFigureBlock(block as unknown as FigureBlockMut);
  }
  return figures;
}

// A deck config snapshotted before 2026-09-24 carries the six style fields and
// no `theme`, and the current schema requires one. Scored with the SAME
// function the slide_deck_config sweep used on the live decks, so a version and
// the deck it was taken from resolve to the same theme.
function upgradeSnapshotDeckConfig(config: SlideDeckConfig): SlideDeckConfig {
  applySlideDeckThemeToLegacyConfig(
    config as unknown as Record<string, unknown>,
  );
  return config;
}

// A visualization snapshot is one figure, upgraded as a report's figures are.
function upgradeSnapshotBundle(bundle: FigureBundle): FigureBundle {
  const block: FigureBlockMut = { type: "figure", bundle };
  transformFigureBlock(block);
  return block.bundle as FigureBundle;
}

function upgradeSnapshotSlideConfig<T>(config: T): T {
  const c = config as { type?: unknown; layout?: unknown } | null;
  if (c && typeof c === "object" && c.type === "content" && c.layout) {
    walkSlideLayoutNodes(c.layout as SlideLayoutNodeLike, (node) => {
      const data = node.data as
        | { type?: unknown; markdown?: unknown }
        | undefined;
      if (data?.type === "figure") {
        transformFigureBlock(data as FigureBlockMut);
      }
      if (data?.type === "text" && typeof data.markdown === "string") {
        data.markdown = transformSlideText(data.markdown);
      }
    });
  }
  return config;
}

// ---------------------------------------------------------------------------
// Report versions
// ---------------------------------------------------------------------------

export async function insertReportVersion(
  mainDb: Sql,
  args: {
    productId: string;
    createdAt: string;
    label: string;
    body: string;
    figures: Record<string, FigureBlock>;
    images: Record<string, ImageBlock>;
    editors: VersionEditor[];
    contentHash: string;
    restoredFromVersionId?: string | null;
    bodyAuthors?: AuthorRun[] | null;
  },
): Promise<APIResponseWithData<{ versionId: string }>> {
  return await tryCatchDatabaseAsync(async () => {
    const versionId = crypto.randomUUID();
    await mainDb`
      INSERT INTO report_versions
        (id, report_id, created_at, label, body, figures, images, editors, content_hash, restored_from_version_id, body_authors)
      VALUES (
        ${versionId},
        ${args.productId},
        ${args.createdAt},
        ${args.label},
        ${args.body},
        ${JSON.stringify(args.figures)},
        ${JSON.stringify(args.images)},
        ${JSON.stringify(args.editors)},
        ${args.contentHash},
        ${args.restoredFromVersionId ?? null},
        ${args.bodyAuthors ? JSON.stringify(args.bodyAuthors) : null}
      )
    `;
    await mainDb`
      DELETE FROM report_versions
      WHERE report_id = ${args.productId} AND id NOT IN (
        SELECT id FROM report_versions
        WHERE report_id = ${args.productId}
        ORDER BY created_at DESC, id DESC
        LIMIT ${VERSIONS_KEEP}
      )
    `;
    return { success: true, data: { versionId } };
  });
}

export async function latestReportVersionHash(
  mainDb: Sql,
  productId: string,
): Promise<APIResponseWithData<{ hash: string | null }>> {
  return await tryCatchDatabaseAsync(async () => {
    const row = (
      await mainDb<{ content_hash: string }[]>`
        SELECT content_hash FROM report_versions
        WHERE report_id = ${productId}
        ORDER BY created_at DESC, id DESC
        LIMIT 1
      `
    ).at(0);
    return { success: true, data: { hash: row?.content_hash ?? null } };
  });
}

export async function listReportVersions(
  mainDb: Sql,
  productId: string,
): Promise<APIResponseWithData<ReportVersionSummary[]>> {
  return await tryCatchDatabaseAsync(async () => {
    const rows = await mainDb<
      (
        & Pick<
          DBReportVersion,
          "id" | "created_at" | "editors" | "restored_from_version_id"
        >
        & {
          size_bytes: number;
        }
      )[]
    >`
      SELECT id, created_at, editors, restored_from_version_id,
        (octet_length(body) + octet_length(figures) + octet_length(images)) AS size_bytes
      FROM report_versions
      WHERE report_id = ${productId}
      ORDER BY created_at DESC, id DESC
    `;
    return {
      success: true,
      data: rows.map((r) => ({
        id: r.id,
        createdAt: r.created_at,
        editors: parseJsonOrThrow<VersionEditor[]>(r.editors),
        sizeBytes: Number(r.size_bytes),
        restoredFromVersionId: r.restored_from_version_id,
      })),
    };
  });
}

export async function getReportVersion(
  mainDb: Sql,
  productId: string,
  versionId: string,
): Promise<APIResponseWithData<ReportVersionDetail>> {
  return await tryCatchDatabaseAsync(async () => {
    const row = (
      await mainDb<DBReportVersion[]>`
        SELECT * FROM report_versions
        WHERE id = ${versionId} AND report_id = ${productId}
      `
    ).at(0);
    if (!row) {
      throw new Error(VERSION_NOT_FOUND);
    }
    return {
      success: true,
      data: {
        id: row.id,
        createdAt: row.created_at,
        editors: parseJsonOrThrow<VersionEditor[]>(row.editors),
        sizeBytes: utf8Bytes(row.body) + utf8Bytes(row.figures) +
          utf8Bytes(row.images),
        restoredFromVersionId: row.restored_from_version_id,
        label: row.label,
        body: row.body,
        figures: upgradeSnapshotFigures(
          parseJsonOrThrow<Record<string, FigureBlock>>(row.figures),
        ),
        images: parseJsonOrThrow<Record<string, ImageBlock>>(row.images),
        bodyAuthors: row.body_authors
          ? parseJsonOrThrow<AuthorRun[]>(row.body_authors)
          : null,
      },
    };
  });
}

/** The compare view's data: the base version plus every newer version, bodies
 *  and editors only (never the heavy figure/image payloads), oldest first. */
export async function getReportVersionLineage(
  mainDb: Sql,
  productId: string,
  versionId: string,
): Promise<APIResponseWithData<ReportVersionLineageStep[]>> {
  return await tryCatchDatabaseAsync(async () => {
    type LineageRow = Pick<
      DBReportVersion,
      "id" | "created_at" | "editors" | "body" | "body_authors"
    >;
    const base = (
      await mainDb<LineageRow[]>`
        SELECT id, created_at, editors, body, body_authors FROM report_versions
        WHERE id = ${versionId} AND report_id = ${productId}
      `
    ).at(0);
    if (!base) {
      throw new Error(VERSION_NOT_FOUND);
    }
    // Strictly after the base by the SAME (created_at, id) order every other
    // version query uses: a plain created_at >= would pull in an equal-stamp
    // version that the list shows as OLDER, reversing a diff step.
    const newer = await mainDb<LineageRow[]>`
      SELECT id, created_at, editors, body, body_authors FROM report_versions
      WHERE report_id = ${productId}
        AND (created_at, id) > (${base.created_at}, ${base.id})
      ORDER BY created_at ASC, id ASC
    `;
    const toStep = (r: LineageRow): ReportVersionLineageStep => ({
      id: r.id,
      createdAt: r.created_at,
      editors: parseJsonOrThrow<VersionEditor[]>(r.editors),
      body: r.body,
      bodyAuthors: r.body_authors
        ? parseJsonOrThrow<AuthorRun[]>(r.body_authors)
        : null,
    });
    return { success: true, data: [toStep(base), ...newer.map(toStep)] };
  });
}

/** Overwrite a report's content with a version snapshot (restore, no-room
 *  path). Bumping the product's last_updated alone invalidates any stored
 *  crdt_state, so the next collab open re-seeds from this content. */
export async function restoreReportContent(
  mainDb: Sql,
  productId: string,
  content: {
    label: string;
    body: string;
    figures: Record<string, FigureBlock>;
    images: Record<string, ImageBlock>;
  },
): Promise<APIResponseWithData<{ lastUpdated: string }>> {
  return await tryCatchDatabaseAsync(async () => {
    const lastUpdated = new Date().toISOString();
    const figures = JSON.stringify(
      reportFiguresSchema.parse(upgradeSnapshotFigures(content.figures)),
    );
    const images = JSON.stringify(reportImagesSchema.parse(content.images));
    await mainDb.begin(async (sql) => {
      await touchProduct(sql, productId, "report", lastUpdated, content.label);
      await sql`
        UPDATE reports
        SET body = ${content.body}, figures = ${figures}, images = ${images}
        WHERE id = ${productId}
      `;
    });
    return { success: true, data: { lastUpdated } };
  });
}

/** "Restore as copy": a brand-new report PRODUCT from a version snapshot,
 *  in one transaction, since the schema does not enforce that the detail row
 *  exists. It carries the source report's current config (versions store
 *  none) and, through INSERT ... SELECT, the source product's (run_id,
 *  scope_id) pair verbatim. Whoever made the copy owns it, nobody else can
 *  see it, and no grant is copied. */
export async function copyReportFromVersion(
  mainDb: Sql,
  args: {
    productId: string;
    versionId: string;
    label: string;
    folderId: string | null;
    createdBy: string;
  },
): Promise<APIResponseWithData<{ productId: string; lastUpdated: string }>> {
  return await tryCatchDatabaseAsync(async () => {
    const version = (
      await mainDb<DBReportVersion[]>`
        SELECT * FROM report_versions
        WHERE id = ${args.versionId} AND report_id = ${args.productId}
      `
    ).at(0);
    if (!version) {
      throw new Error(VERSION_NOT_FOUND);
    }
    const source = (
      await mainDb<{ config: string | null }[]>`
        SELECT config FROM reports WHERE id = ${args.productId}
      `
    ).at(0);

    const figures = reportFiguresSchema.parse(
      upgradeSnapshotFigures(
        parseJsonOrThrow<Record<string, FigureBlock>>(version.figures),
      ),
    );
    const images = reportImagesSchema.parse(parseJsonOrThrow(version.images));

    const newProductId = await generateUniqueProductId(mainDb);
    const lastUpdated = new Date().toISOString();
    await mainDb.begin(async (sql) => {
      await requireFolderExists(sql, args.folderId);
      await sql`
        INSERT INTO products
          (id, type, label, folder_id, run_id, scope_id, created_by, created_at,
           last_updated, owner, default_access)
        SELECT
          ${newProductId}, 'report', ${args.label.trim()}, ${args.folderId},
          run_id, scope_id, ${args.createdBy}, ${lastUpdated}, ${lastUpdated},
          ${args.createdBy}, 'none'
        FROM products WHERE id = ${args.productId}
      `;
      await sql`
        INSERT INTO reports (id, body, figures, images, config)
        VALUES (
          ${newProductId},
          ${version.body},
          ${JSON.stringify(figures)},
          ${JSON.stringify(images)},
          ${source?.config ?? null}
        )
      `;
    });
    return { success: true, data: { productId: newProductId, lastUpdated } };
  });
}

// What a report version freezes, read from the live rows: the safety version
// a restore writes before overwriting anything, and (from 7a) what the
// version tracker captures at session end. Authorship is best-effort, and a
// ledger whose live length disagrees with the body is a silently SHIFTED
// attribution, so a mismatched pair is never frozen.
export async function loadReportVersionData(
  mainDb: Sql,
  productId: string,
): Promise<
  APIResponseWithData<{
    label: string;
    body: string;
    figures: Record<string, FigureBlock>;
    images: Record<string, ImageBlock>;
    bodyAuthors: AuthorRun[] | null;
  }>
> {
  const res = await getReportDetail(mainDb, productId);
  if (!res.success) {
    return res;
  }
  const authorsRes = await getReportBodyAuthors(mainDb, productId);
  const authors = authorsRes.success ? authorsRes.data.authors : null;
  return {
    success: true,
    data: {
      label: res.data.label,
      body: res.data.body,
      figures: res.data.figures,
      images: res.data.images,
      bodyAuthors:
        authors !== null && liveAuthorRunLen(authors) === res.data.body.length
          ? authors
          : null,
    },
  };
}

// ---------------------------------------------------------------------------
// Slide deck versions
// ---------------------------------------------------------------------------

// What a deck version freezes, read from the live rows, in capture form:
// slides renumbered (i + 1) * 10 in order, so the hash of the live state
// matches the hash a restore or the tracker computes.
export async function loadSlideDeckVersionData(
  mainDb: Sql,
  productId: string,
): Promise<
  APIResponseWithData<{
    label: string;
    deckConfig: SlideDeckConfig;
    slides: SlideDeckVersionSlide[];
  }>
> {
  const deckRes = await getSlideDeckDetail(mainDb, productId);
  if (!deckRes.success) {
    return deckRes;
  }
  const slidesRes = await getSlides(mainDb, productId);
  if (!slidesRes.success) {
    return slidesRes;
  }
  return {
    success: true,
    data: {
      label: deckRes.data.label,
      deckConfig: deckRes.data.config,
      slides: slidesRes.data.map((s, i) => ({
        id: s.id,
        sortOrder: (i + 1) * 10,
        config: s.slide,
      })),
    },
  };
}

export async function insertSlideDeckVersion(
  mainDb: Sql,
  args: {
    productId: string;
    createdAt: string;
    label: string;
    deckConfig: SlideDeckConfig;
    slides: SlideDeckVersionSlide[];
    editors: VersionEditor[];
    contentHash: string;
    restoredFromVersionId?: string | null;
    slideEditors?: SlideDeckSlideEditors | null;
  },
): Promise<APIResponseWithData<{ versionId: string }>> {
  return await tryCatchDatabaseAsync(async () => {
    const versionId = crypto.randomUUID();
    await mainDb`
      INSERT INTO slide_deck_versions
        (id, slide_deck_id, created_at, label, slide_deck_config, slides, editors, content_hash, restored_from_version_id, slide_editors, slide_count)
      VALUES (
        ${versionId},
        ${args.productId},
        ${args.createdAt},
        ${args.label},
        ${JSON.stringify(args.deckConfig)},
        ${JSON.stringify(args.slides)},
        ${JSON.stringify(args.editors)},
        ${args.contentHash},
        ${args.restoredFromVersionId ?? null},
        ${args.slideEditors ? JSON.stringify(args.slideEditors) : null},
        ${args.slides.length}
      )
    `;
    await mainDb`
      DELETE FROM slide_deck_versions
      WHERE slide_deck_id = ${args.productId} AND id NOT IN (
        SELECT id FROM slide_deck_versions
        WHERE slide_deck_id = ${args.productId}
        ORDER BY created_at DESC, id DESC
        LIMIT ${VERSIONS_KEEP}
      )
    `;
    return { success: true, data: { versionId } };
  });
}

export async function latestSlideDeckVersionHash(
  mainDb: Sql,
  productId: string,
): Promise<APIResponseWithData<{ hash: string | null }>> {
  return await tryCatchDatabaseAsync(async () => {
    const row = (
      await mainDb<{ content_hash: string }[]>`
        SELECT content_hash FROM slide_deck_versions
        WHERE slide_deck_id = ${productId}
        ORDER BY created_at DESC, id DESC
        LIMIT 1
      `
    ).at(0);
    return { success: true, data: { hash: row?.content_hash ?? null } };
  });
}

export async function listSlideDeckVersions(
  mainDb: Sql,
  productId: string,
): Promise<APIResponseWithData<SlideDeckVersionSummary[]>> {
  return await tryCatchDatabaseAsync(async () => {
    const rows = await mainDb<
      (
        & Pick<
          DBSlideDeckVersion,
          | "id"
          | "created_at"
          | "editors"
          | "restored_from_version_id"
          | "slide_count"
        >
        & { size_bytes: number }
      )[]
    >`
      SELECT id, created_at, editors, restored_from_version_id, slide_count,
        (octet_length(slide_deck_config) + octet_length(slides)) AS size_bytes
      FROM slide_deck_versions
      WHERE slide_deck_id = ${productId}
      ORDER BY created_at DESC, id DESC
    `;
    return {
      success: true,
      data: rows.map((r) => ({
        id: r.id,
        createdAt: r.created_at,
        editors: parseJsonOrThrow<VersionEditor[]>(r.editors),
        slideCount: r.slide_count,
        sizeBytes: Number(r.size_bytes),
        restoredFromVersionId: r.restored_from_version_id,
      })),
    };
  });
}

export async function getSlideDeckVersion(
  mainDb: Sql,
  productId: string,
  versionId: string,
): Promise<APIResponseWithData<SlideDeckVersionDetail>> {
  return await tryCatchDatabaseAsync(async () => {
    const row = (
      await mainDb<DBSlideDeckVersion[]>`
        SELECT * FROM slide_deck_versions
        WHERE id = ${versionId} AND slide_deck_id = ${productId}
      `
    ).at(0);
    if (!row) {
      throw new Error(VERSION_NOT_FOUND);
    }
    const slides = parseJsonOrThrow<SlideDeckVersionSlide[]>(row.slides);
    for (const s of slides) {
      upgradeSnapshotSlideConfig(s.config);
    }
    return {
      success: true,
      data: {
        id: row.id,
        createdAt: row.created_at,
        editors: parseJsonOrThrow<VersionEditor[]>(row.editors),
        slideCount: slides.length,
        sizeBytes: utf8Bytes(row.slide_deck_config) + utf8Bytes(row.slides),
        restoredFromVersionId: row.restored_from_version_id,
        label: row.label,
        deckConfig: upgradeSnapshotDeckConfig(
          parseJsonOrThrow<SlideDeckConfig>(row.slide_deck_config),
        ),
        slides,
        slideEditors: row.slide_editors
          ? parseJsonOrThrow<SlideDeckSlideEditors>(row.slide_editors)
          : null,
      },
    };
  });
}

// ---------------------------------------------------------------------------
// Slide deck restore
// ---------------------------------------------------------------------------

/** How a deck restore reconciles the current slide rows with a snapshot.
 *  Pure so it is harness-testable; the route derives room handling from it
 *  (toDelete and toInsert rooms are closed; toUpdate rooms merge live). */
export type SlideDeckRestorePlan = {
  toDelete: string[];
  toInsert: SlideDeckVersionSlide[];
  toUpdate: SlideDeckVersionSlide[];
};

export function planSlideDeckRestore(
  currentIds: string[],
  snapshotSlides: SlideDeckVersionSlide[],
): SlideDeckRestorePlan {
  const current = new Set(currentIds);
  const snapshot = new Set(snapshotSlides.map((s) => s.id));
  return {
    toDelete: currentIds.filter((id) => !snapshot.has(id)),
    toInsert: snapshotSlides.filter((s) => !current.has(s.id)),
    toUpdate: snapshotSlides.filter((s) => current.has(s.id)),
  };
}

/** Slide ids are short nanoids whose uniqueness is only checked against LIVE
 *  rows: a snapshot slide that was deleted may have had its id reused by a
 *  slide in another deck, so re-inserting it verbatim would violate the PK
 *  and abort the restore forever. Replace any colliding toInsert id with a
 *  fresh one. Call BEFORE closing rooms: the colliding id's live room
 *  belongs to another deck and must not be touched. */
export async function remapCollidingSlideIds(
  mainDb: Sql,
  plan: SlideDeckRestorePlan,
): Promise<
  APIResponseWithData<{ plan: SlideDeckRestorePlan; remapped: number }>
> {
  return await tryCatchDatabaseAsync(async () => {
    const ids = plan.toInsert.map((s) => s.id);
    if (ids.length === 0) {
      return { success: true, data: { plan, remapped: 0 } };
    }
    const colliding = new Set(
      (
        await mainDb<{ id: string }[]>`
          SELECT id FROM slides WHERE id = ANY(${ids})
        `
      ).map((r) => r.id),
    );
    if (colliding.size === 0) {
      return { success: true, data: { plan, remapped: 0 } };
    }
    // generateUniqueSlideId only checks LIVE rows: also avoid the plan's own
    // not-yet-inserted ids and fresh ids picked earlier in this loop.
    const taken = new Set(ids);
    const toInsert: SlideDeckVersionSlide[] = [];
    for (const s of plan.toInsert) {
      if (!colliding.has(s.id)) {
        toInsert.push(s);
        continue;
      }
      let freshId = await generateUniqueSlideId(mainDb);
      while (taken.has(freshId)) {
        freshId = await generateUniqueSlideId(mainDb);
      }
      taken.add(freshId);
      toInsert.push({ ...s, id: freshId });
    }
    return {
      success: true,
      data: { plan: { ...plan, toInsert }, remapped: colliding.size },
    };
  });
}

/** Deck restore, structural half: one transaction that deletes and
 *  re-inserts slide rows (ids taken verbatim from the plan, after
 *  remapCollidingSlideIds), restores every slide's snapshot sort_order, and
 *  restores the deck config and the product label. Configs of surviving
 *  (toUpdate) slides are NOT written here: the route applies them afterwards
 *  through the live-room chokepoint so co-editors follow the restore live.
 *  Checkpoints never write sort_order, so a straggler checkpoint after this
 *  transaction can only touch config. */
export async function restoreSlideDeckStructure(
  mainDb: Sql,
  productId: string,
  label: string,
  deckConfig: SlideDeckConfig,
  plan: SlideDeckRestorePlan,
): Promise<APIResponseWithData<{ lastUpdated: string }>> {
  return await tryCatchDatabaseAsync(async () => {
    const lastUpdated = new Date().toISOString();
    const parsedConfig = slideDeckConfigSchema.parse(deckConfig);
    const insertConfigs = plan.toInsert.map((s) =>
      JSON.stringify(slideConfigSchema.parse(s.config))
    );

    await mainDb.begin(async (sql) => {
      await touchProduct(sql, productId, "slide_deck", lastUpdated, label);
      if (plan.toDelete.length > 0) {
        await sql`
          DELETE FROM slides
          WHERE slide_deck_id = ${productId} AND id = ANY(${plan.toDelete})
        `;
      }
      for (const [i, s] of plan.toInsert.entries()) {
        await sql`
          INSERT INTO slides (id, slide_deck_id, sort_order, config, last_updated)
          VALUES (${s.id}, ${productId}, ${s.sortOrder}, ${
          insertConfigs[i]
        }, ${lastUpdated})
        `;
      }
      for (const s of plan.toUpdate) {
        await sql`
          UPDATE slides SET sort_order = ${s.sortOrder}
          WHERE id = ${s.id} AND slide_deck_id = ${productId}
        `;
      }
      await sql`
        UPDATE slide_decks
        SET config = ${JSON.stringify(parsedConfig)}
        WHERE id = ${productId}
      `;
      await reSequence(sql, productId);
    });

    return { success: true, data: { lastUpdated } };
  });
}

/** "Restore as copy": a brand-new deck PRODUCT, plus slides with FRESH ids
 *  (the originals may still exist in the source deck), from a version
 *  snapshot, in one transaction. The source product's (run_id, scope_id)
 *  pair is cloned verbatim by INSERT ... SELECT. Owner and access as
 *  copyReportFromVersion. */
export async function copySlideDeckFromVersion(
  mainDb: Sql,
  args: {
    productId: string;
    versionId: string;
    label: string;
    folderId: string | null;
    createdBy: string;
  },
): Promise<APIResponseWithData<{ productId: string; lastUpdated: string }>> {
  return await tryCatchDatabaseAsync(async () => {
    const version = (
      await mainDb<DBSlideDeckVersion[]>`
        SELECT * FROM slide_deck_versions
        WHERE id = ${args.versionId} AND slide_deck_id = ${args.productId}
      `
    ).at(0);
    if (!version) {
      throw new Error(VERSION_NOT_FOUND);
    }

    const config = upgradeSnapshotDeckConfig(
      parseJsonOrThrow<SlideDeckConfig>(version.slide_deck_config),
    );
    const slides = parseJsonOrThrow<SlideDeckVersionSlide[]>(version.slides)
      .slice()
      .sort((a, b) => a.sortOrder - b.sortOrder);

    // Validate and prepare EVERYTHING before writing anything: a mid-loop
    // failure (an old snapshot config the current schema rejects) must not
    // leave a half-copied deck.
    const parsedDeckConfig = JSON.stringify(
      slideDeckConfigSchema.parse(config),
    );
    const parsedSlideConfigs = slides.map((s) =>
      JSON.stringify(
        slideConfigSchema.parse(upgradeSnapshotSlideConfig(s.config)),
      )
    );
    const newProductId = await generateUniqueProductId(mainDb);
    const newSlideIds = await mintSlideIds(mainDb, slides.length);
    const lastUpdated = new Date().toISOString();

    await mainDb.begin(async (sql) => {
      await requireFolderExists(sql, args.folderId);
      await sql`
        INSERT INTO products
          (id, type, label, folder_id, run_id, scope_id, created_by, created_at,
           last_updated, owner, default_access)
        SELECT
          ${newProductId}, 'slide_deck', ${args.label.trim()}, ${args.folderId},
          run_id, scope_id, ${args.createdBy}, ${lastUpdated}, ${lastUpdated},
          ${args.createdBy}, 'none'
        FROM products WHERE id = ${args.productId}
      `;
      await sql`
        INSERT INTO slide_decks (id, plan, config)
        VALUES (${newProductId}, '', ${parsedDeckConfig})
      `;
      await Promise.all(slides.map((slide, i) =>
        sql`
          INSERT INTO slides (id, slide_deck_id, sort_order, config, last_updated)
          VALUES (
            ${newSlideIds[i]},
            ${newProductId},
            ${slide.sortOrder},
            ${parsedSlideConfigs[i]},
            ${lastUpdated}
          )
        `
      ));
    });

    return { success: true, data: { productId: newProductId, lastUpdated } };
  });
}

// ---------------------------------------------------------------------------
// Visualization versions
// ---------------------------------------------------------------------------

// What a visualization version freezes, read from the live rows.
export async function loadVisualizationVersionData(
  mainDb: Sql,
  productId: string,
): Promise<APIResponseWithData<{ label: string; bundle: FigureBundle }>> {
  const res = await getVisualizationDetail(mainDb, productId);
  if (!res.success) {
    return res;
  }
  return {
    success: true,
    data: { label: res.data.label, bundle: res.data.bundle },
  };
}

export async function insertVisualizationVersion(
  mainDb: Sql,
  args: {
    productId: string;
    createdAt: string;
    label: string;
    bundle: FigureBundle;
    editors: VersionEditor[];
    contentHash: string;
    restoredFromVersionId?: string | null;
  },
): Promise<APIResponseWithData<{ versionId: string }>> {
  return await tryCatchDatabaseAsync(async () => {
    const versionId = crypto.randomUUID();
    await mainDb`
      INSERT INTO visualization_versions
        (id, visualization_id, created_at, label, bundle, editors, content_hash, restored_from_version_id)
      VALUES (
        ${versionId},
        ${args.productId},
        ${args.createdAt},
        ${args.label},
        ${JSON.stringify(args.bundle)},
        ${JSON.stringify(args.editors)},
        ${args.contentHash},
        ${args.restoredFromVersionId ?? null}
      )
    `;
    await mainDb`
      DELETE FROM visualization_versions
      WHERE visualization_id = ${args.productId} AND id NOT IN (
        SELECT id FROM visualization_versions
        WHERE visualization_id = ${args.productId}
        ORDER BY created_at DESC, id DESC
        LIMIT ${VERSIONS_KEEP}
      )
    `;
    return { success: true, data: { versionId } };
  });
}

export async function latestVisualizationVersionHash(
  mainDb: Sql,
  productId: string,
): Promise<APIResponseWithData<{ hash: string | null }>> {
  return await tryCatchDatabaseAsync(async () => {
    const row = (
      await mainDb<{ content_hash: string }[]>`
        SELECT content_hash FROM visualization_versions
        WHERE visualization_id = ${productId}
        ORDER BY created_at DESC, id DESC
        LIMIT 1
      `
    ).at(0);
    return { success: true, data: { hash: row?.content_hash ?? null } };
  });
}

export async function listVisualizationVersions(
  mainDb: Sql,
  productId: string,
): Promise<APIResponseWithData<VisualizationVersionSummary[]>> {
  return await tryCatchDatabaseAsync(async () => {
    const rows = await mainDb<
      (
        & Pick<
          DBVisualizationVersion,
          "id" | "created_at" | "editors" | "restored_from_version_id"
        >
        & { size_bytes: number }
      )[]
    >`
      SELECT id, created_at, editors, restored_from_version_id,
        octet_length(bundle) AS size_bytes
      FROM visualization_versions
      WHERE visualization_id = ${productId}
      ORDER BY created_at DESC, id DESC
    `;
    return {
      success: true,
      data: rows.map((r) => ({
        id: r.id,
        createdAt: r.created_at,
        editors: parseJsonOrThrow<VersionEditor[]>(r.editors),
        sizeBytes: Number(r.size_bytes),
        restoredFromVersionId: r.restored_from_version_id,
      })),
    };
  });
}

export async function getVisualizationVersion(
  mainDb: Sql,
  productId: string,
  versionId: string,
): Promise<APIResponseWithData<VisualizationVersionDetail>> {
  return await tryCatchDatabaseAsync(async () => {
    const row = (
      await mainDb<DBVisualizationVersion[]>`
        SELECT * FROM visualization_versions
        WHERE id = ${versionId} AND visualization_id = ${productId}
      `
    ).at(0);
    if (!row) {
      throw new Error(VERSION_NOT_FOUND);
    }
    return {
      success: true,
      data: {
        id: row.id,
        createdAt: row.created_at,
        editors: parseJsonOrThrow<VersionEditor[]>(row.editors),
        sizeBytes: utf8Bytes(row.bundle),
        restoredFromVersionId: row.restored_from_version_id,
        label: row.label,
        bundle: upgradeSnapshotBundle(
          parseJsonOrThrow<FigureBundle>(row.bundle),
        ),
      },
    };
  });
}

/** Overwrite a visualization's label and bundle with a version snapshot
 *  (restore, no-room path). The bundle is parsed here; bumping the product
 *  alone leaves the CRDT state stale, so the next room open re-seeds. */
export async function restoreVisualizationContent(
  mainDb: Sql,
  productId: string,
  content: { label: string; bundle: FigureBundle },
): Promise<APIResponseWithData<{ lastUpdated: string }>> {
  return await tryCatchDatabaseAsync(async () => {
    const lastUpdated = new Date().toISOString();
    const parsed = figureBundleSchema.parse(content.bundle);
    await mainDb.begin(async (sql) => {
      await touchProduct(
        sql,
        productId,
        "visualization",
        lastUpdated,
        content.label,
      );
      await sql`
        UPDATE visualizations
        SET ${
        sql({
          bundle: JSON.stringify(parsed),
          ...visualizationResolvedPair(parsed),
        })
      }
        WHERE id = ${productId}
      `;
    });
    return { success: true, data: { lastUpdated } };
  });
}

/** "Restore as copy": a brand-new visualization PRODUCT from a version
 *  snapshot, on the source product's pair. Owner and access as
 *  copyReportFromVersion. */
export async function copyVisualizationFromVersion(
  mainDb: Sql,
  args: {
    productId: string;
    versionId: string;
    label: string;
    folderId: string | null;
    createdBy: string;
  },
): Promise<APIResponseWithData<{ productId: string; lastUpdated: string }>> {
  return await tryCatchDatabaseAsync(async () => {
    const version = (
      await mainDb<DBVisualizationVersion[]>`
        SELECT * FROM visualization_versions
        WHERE id = ${args.versionId} AND visualization_id = ${args.productId}
      `
    ).at(0);
    if (!version) {
      throw new Error(VERSION_NOT_FOUND);
    }
    const bundle = figureBundleSchema.parse(
      upgradeSnapshotBundle(parseJsonOrThrow<FigureBundle>(version.bundle)),
    );
    const newProductId = await generateUniqueProductId(mainDb);
    const lastUpdated = new Date().toISOString();
    await mainDb.begin((sql) => [
      sql`
        INSERT INTO products
          (id, type, label, folder_id, run_id, scope_id, created_by, created_at,
           last_updated, owner, default_access)
        SELECT
          ${newProductId}, 'visualization', ${args.label.trim()}, ${args.folderId},
          run_id, scope_id, ${args.createdBy}, ${lastUpdated}, ${lastUpdated},
          ${args.createdBy}, 'none'
        FROM products WHERE id = ${args.productId}
      `,
      sql`
        INSERT INTO visualizations ${
        sql({
          id: newProductId,
          bundle: JSON.stringify(bundle),
          ...visualizationResolvedPair(bundle),
        })
      }
      `,
    ]);
    return { success: true, data: { productId: newProductId, lastUpdated } };
  });
}
