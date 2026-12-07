import { openAlert, openComponent } from "panther";
import {
  getSnapshotInstanceLocalization,
  resolveScope,
} from "~/state/instance/t1_store";
import { getRunAuthoringContextFromCacheOrFetch } from "~/state/instance/t2_run_authoring_context";
import { resolveFigureBundleInteractively } from "~/generate_visualization/mod";
import { InsertFigureModal } from "./_shared/mod.ts";
import { CreateProductModal } from "./create_product_modal";
import { NameVisualizationModal } from "./name_visualization_modal";

// A new visualization in four steps: the pair (the same dialog a deck or a
// report is created from, returning the pair instead of creating), the
// figure (the insert-figure wizard: metric, preset, configure), its resolve
// under that pair, then its name and folder (NameVisualizationModal, which
// makes the one create carrying the resolved figure). A cancel at any step
// creates nothing, so a visualization never exists without its figure.
export async function createVisualizationInteractively(
  title: string,
): Promise<{ productId: string } | undefined> {
  const picked = await openComponent({
    element: CreateProductModal,
    props: { mode: { kind: "pick" as const }, title },
  });
  if (picked?.kind !== "picked") return undefined;
  const pair = { runId: picked.runId, scopeId: picked.scopeId };

  const contextRes = await getRunAuthoringContextFromCacheOrFetch(
    resolveScope(pair),
  );
  if (!contextRes.success) {
    await openAlert({ text: contextRes.err, intent: "danger" });
    return undefined;
  }

  const figure = await openComponent({
    element: InsertFigureModal,
    props: {
      scope: pair,
      context: contextRes.data,
      preselectedMetricId: null,
    },
  });
  if (!figure) return undefined;

  const resolved = await resolveFigureBundleInteractively(
    pair,
    figure.metric,
    figure.config,
    getSnapshotInstanceLocalization(),
  );
  if (!resolved.ok) {
    await openAlert({ text: resolved.reason, intent: "danger" });
    return undefined;
  }

  // The name and the folder, then the create. The name starts as the metric's
  // label, which a blank name falls back to.
  return await openComponent({
    element: NameVisualizationModal,
    props: {
      title,
      defaultLabel: figure.metric.label,
      runId: pair.runId,
      scopeId: pair.scopeId,
      bundle: resolved.bundle,
    },
  });
}
