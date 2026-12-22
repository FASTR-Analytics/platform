// =============================================================================
// DATA TRANSFORM: slides.config
// =============================================================================
//
// Table:    slides (bumps the slide's and its deck's last_updated)
// Column:   config (JSON)
// Schema:   lib/types/_slide_config.ts
//           → slideConfigSchema
//
// TRANSFORM BLOCKS:
// 1. Rename "heading" → "header" in content slides
// 2. Fix malformed layouts (missing type/id) → default empty text item
// 3. Convert "placeholder" blocks → empty figure blocks
// 4. Convert span from string → number
// 5. Clamp span to valid range 1-12
// 6. Rename source.type "from_metric" → "from_data" and add snapshotAt
// 7. Transform embedded PO configs in figure blocks (reuses po_config transforms)
// 8. Remove per-slide logo fields (now deck-level)
// 9. Migrate figureInputs: yScaleAxisData → scaleAxisLimits + tierHeaders
// 10. (Re)compute scaleAxisLimits from values when missing OR wrong-length
//     (truncated tierLimits/laneLimits → overflow); includes chartOHData
// 11. Convert text block style.textSize number → semantic key
// 12. Normalize figureInputs string[] headers → HeaderItem[] ({ id, label })
// 13. Write each empty list item of a text block as CommonMark reads one
//
// SKIP GATE: figureBlockSchema validates figureInputs against panther's
// zFigureInputs (lib/types figureInputsSchema), so the plain safeParse gate sees
// figureInputs drift: old-shape blobs fail → the transform runs precisely on
// those rows, and a row still stale after the transform aborts startup at the
// final parse. (Replaced the one-time PRE-VALIDATION force block, deleted
// 2026-06.)
//
// =============================================================================

import { slideConfigSchema, TEXT_SIZE_KEYS, TEXT_SIZE_REL } from "lib";
import type { FigureBlock, TextSizeKey } from "lib";
import type { Sql } from "postgres";
import {
  adminArea2OfStoredScope,
  bundleHoldsUnnamedIndicatorMetadata,
  type FigureLocalizationForTransform,
  type FigurePairForTransform,
  getTransformLocalization,
  rawJsonNeedsFigureBlockTransform,
  type SlideLayoutNodeLike,
  transformFigureBlock,
  transformFigureBlockToBundle,
  walkSlideLayoutNodes,
  warnIfFigureInputsStale,
} from "./_figure_block.ts";
import { transformSlideText } from "./_slide_text.ts";
import {
  type MigrationStats,
  rawJsonNeedsForcedTransform,
} from "./po_config.ts";

// Map an old numeric textSize multiplier to the nearest semantic key.
// Old data stored the raw relFontSize numbers (0.41, 1, 1.56, …); the new shape
// stores the key and resolves the number at render time via TEXT_SIZE_REL.
function relToTextSizeKey(value: number): TextSizeKey {
  let closest: TextSizeKey = "m";
  let minDiff = Infinity;
  for (const key of TEXT_SIZE_KEYS) {
    const diff = Math.abs(TEXT_SIZE_REL[key] - value);
    if (diff < minDiff) {
      minDiff = diff;
      closest = key;
    }
  }
  return closest;
}

export type { MigrationStats };

type LayoutNode = {
  type: string;
  data?: {
    type: string;
    markdown?: string;
    figureInputs?: Record<string, unknown>;
    source?: {
      type: string;
      config?: Record<string, unknown>;
      snapshotAt?: string;
    };
  };
  children?: LayoutNode[];
};

// Collect every figure block's figureInputs in a layout tree (read-only) so
// the skip gate can check them against panther's zFigureInputs.
function collectFigureInputs(
  node: LayoutNode,
  out: Record<string, unknown>[],
): void {
  if (
    node.type === "item" &&
    node.data?.type === "figure" &&
    node.data.figureInputs
  ) {
    out.push(node.data.figureInputs);
  }
  if ((node.type === "rows" || node.type === "cols") && node.children) {
    for (const child of node.children) {
      collectFigureInputs(child, out);
    }
  }
}

function getFigureInputsInConfig(
  config: Record<string, unknown>,
): Record<string, unknown>[] {
  const out: Record<string, unknown>[] = [];
  if (config.type === "content" && config.layout) {
    collectFigureInputs(config.layout as LayoutNode, out);
  }
  return out;
}

function slideHoldsUnnamedIndicatorMetadata(
  slide: { type: string; layout?: unknown },
): boolean {
  if (slide.type !== "content") return false;
  let holds = false;
  walkSlideLayoutNodes(slide.layout as SlideLayoutNodeLike, (node) => {
    const block = node.data as FigureBlock | undefined;
    if (
      node.type === "item" &&
      block?.type === "figure" &&
      block.bundle !== undefined &&
      bundleHoldsUnnamedIndicatorMetadata(block.bundle)
    ) {
      holds = true;
    }
  });
  return holds;
}

// Runs only until every instance has booted with it: a text typed since holds
// what its author saw drawn, and must not be read as the ones before it.
function slideHoldsTextToTransform(
  slide: { type: string; layout?: unknown },
): boolean {
  if (slide.type !== "content") return false;
  let holds = false;
  walkSlideLayoutNodes(slide.layout as SlideLayoutNodeLike, (node) => {
    const { type, data } = node as LayoutNode;
    if (
      type === "item" && data?.type === "text" &&
      data.markdown !== undefined &&
      transformSlideText(data.markdown) !== data.markdown
    ) {
      holds = true;
    }
  });
  return holds;
}

function transformLayoutNode(
  node: LayoutNode,
  localization: FigureLocalizationForTransform,
  pair: FigurePairForTransform,
): void {
  // Recursion is shared with the consolidation planner via
  // walkSlideLayoutNodes so the two cannot drift; this wrapper only supplies
  // the per-node work.
  walkSlideLayoutNodes(
    node as SlideLayoutNodeLike,
    (n) => transformOneLayoutNode(n as LayoutNode, localization, pair),
  );
}

function transformOneLayoutNode(
  node: LayoutNode,
  localization: FigureLocalizationForTransform,
  pair: FigurePairForTransform,
): void {
  // Block 3: Convert span from string → number (or delete if invalid)
  const nodeAny = node as Record<string, unknown>;
  if (typeof nodeAny.span === "string") {
    const parsed = Number(nodeAny.span);
    if (Number.isNaN(parsed)) {
      delete nodeAny.span;
    } else {
      nodeAny.span = parsed;
    }
  }

  // Block 6: Clamp numeric span to valid range 1-12
  if (typeof nodeAny.span === "number") {
    nodeAny.span = Math.max(1, Math.min(12, Math.round(nodeAny.span)));
  }

  if (node.type === "item" && node.data) {
    // Block 3: Convert "placeholder" → empty figure block
    if (node.data.type === "placeholder") {
      node.data = { type: "figure" };
    }
    // Blocks 4/5/9/10/12: figure-block transforms (source rename + snapshotAt,
    // embedded PO config, figureInputs normalization): shared with the
    // report sweep via _figure_block.ts.
    if (node.data.type === "figure") {
      transformFigureBlock(node.data);
      transformFigureBlockToBundle(node.data, localization, pair);
    }
    // Block 11: Convert text block style.textSize number → semantic key
    if (node.data.type === "text") {
      const style = (node.data as Record<string, unknown>).style as
        | { textSize?: unknown }
        | undefined;
      if (style && typeof style.textSize === "number") {
        style.textSize = relToTextSizeKey(style.textSize);
      }
      // Block 13: Write each empty list item as CommonMark reads one
      if (node.data.markdown !== undefined) {
        node.data.markdown = transformSlideText(node.data.markdown);
      }
    }
  }
}

export async function migrateSlideConfigs(
  tx: Sql,
  countryIso3: string,
): Promise<MigrationStats> {
  // countryIso3 is read once at startup from the main DB (db_startup) and threaded
  // in, so backfilled figures carry the real value (drives Nigeria admin-area
  // relabelling + admin replicant labels at render).
  const localization = getTransformLocalization(countryIso3);

  const rows = await tx<
    {
      id: string;
      slide_deck_id: string;
      config: string;
      run_id: string;
      scope_definition: string;
    }[]
  >`
    SELECT s.id, s.slide_deck_id, s.config, p.run_id,
           sc.definition AS scope_definition
    FROM slides s
    JOIN products p ON p.id = s.slide_deck_id
    JOIN scopes sc ON sc.id = p.scope_id
  `;
  const now = new Date().toISOString();
  let rowsTransformed = 0;

  for (const row of rows) {
    const config = JSON.parse(row.config);
    const storedCanonical = JSON.stringify(config);

    // Already valid? Skip: unless legacy keys (which safeParse silently
    // strips) still need the embedded-config rename, or a figure holds
    // catalog entries it does not name, or a text holds an empty item that
    // CommonMark reads as something else. figureInputs drift is
    // covered by this same safeParse: figureBlockSchema validates figureInputs
    // against panther's zFigureInputs (lib/types figureInputsSchema).
    const current = slideConfigSchema.safeParse(config);
    if (
      current.success &&
      !rawJsonNeedsForcedTransform(row.config) &&
      !rawJsonNeedsFigureBlockTransform(row.config) &&
      !slideHoldsUnnamedIndicatorMetadata(current.data) &&
      !slideHoldsTextToTransform(current.data)
    ) {
      continue;
    }

    // Block 1: Rename "heading" → "header" in content slides
    if (config.type === "content" && config.heading !== undefined) {
      config.header = config.heading;
      delete config.heading;
    }

    // Block 2: Fix malformed layouts (missing type/id)
    if (config.type === "content" && config.layout && !config.layout.type) {
      config.layout = {
        type: "item",
        id: "a1a",
        data: { type: "text", markdown: "" },
      };
    }

    // Block 3+: Transform embedded PO configs in content slides
    if (config.type === "content" && config.layout) {
      transformLayoutNode(config.layout as LayoutNode, localization, {
        runId: row.run_id,
        adminArea2: adminArea2OfStoredScope(row.scope_definition),
      });
    }

    // Block 8: Remove per-slide logo fields (now deck-level)
    if (config.type === "cover") {
      delete config.logos;
    }
    if (config.type === "content") {
      delete config.headerLogos;
      delete config.footerLogos;
    }

    // P2: figureInputs removed by transformFigureBlockToBundle; nothing to warn.

    // Throws if the row is still invalid after every transform (including
    // figureInputs drift the upgrader does not fix): the runner then refuses
    // to start the server. The warn above names the offending figure block.
    const validated = slideConfigSchema.parse(config);

    // Output identical to stored (e.g. a forced-scan false positive)? Skip the
    // write so the row doesn't churn last_updated on every boot.
    const out = JSON.stringify(validated);
    if (out === storedCanonical) {
      continue;
    }

    await tx`
      UPDATE slides
      SET config = ${out}, last_updated = ${now}
      WHERE id = ${row.id}
    `;
    await tx`UPDATE products SET last_updated = ${now} WHERE id = ${row.slide_deck_id}`;
    rowsTransformed++;
  }

  return { rowsChecked: rows.length, rowsTransformed };
}
