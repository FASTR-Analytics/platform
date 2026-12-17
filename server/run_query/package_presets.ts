import { z } from "zod";
import {
  type DerivedPreset,
  derivePresetsForModule,
  requestedDisaggregationOptions,
  type RunManifest,
  type RunMetric,
  type RunResultsObject,
  type VizPreset,
  vizPresetInstalled,
} from "lib";
import { _INSTANCE_LANGUAGE } from "../exposed_env_vars.ts";

// Presets are pure projections of a package's manifest: every metric preset
// the package can draw, derived per read with no stored rows. They serve
// getRunAuthoringContext.presets.

// Runs are immutable → derive at most once per runId (mirrors manifest_cache).
const MAX_CACHED_RUNS = 20;
const DERIVED_CACHE = new Map<string, DerivedPreset[]>();

// A module's output columns depend on how the package ran it (m001's
// GEOLEVEL, the facility structure's depth), so an available metric drops a
// preset that asks for a dimension its results object lacks. An unavailable
// metric keeps every preset: each shows the metric's stamped reason.
export function packageVizPresets(
  metric: RunMetric,
  ro: RunResultsObject | undefined,
  available: boolean,
): VizPreset[] {
  const presets = metric.viz_presets
    ? z.array(vizPresetInstalled).parse(JSON.parse(metric.viz_presets))
    : [];
  if (!available) return presets;
  const options = new Set(ro?.availableDisaggregationOptions ?? []);
  return presets.filter((preset) =>
    requestedDisaggregationOptions(preset.config).every((disOpt) =>
      options.has(disOpt)
    )
  );
}

export function derivePackagePresets(
  manifest: RunManifest,
): DerivedPreset[] {
  const hit = DERIVED_CACHE.get(manifest.runId);
  if (hit) return hit;
  const resultsObjects = new Map(
    manifest.resultsObjects.map((ro) => [ro.id, ro]),
  );
  const availableMetricIds = new Set(
    manifest.metricAvailability
      .filter((a) => a.status === "available")
      .map((a) => a.metricId),
  );
  const derived: DerivedPreset[] = [];
  for (const mod of manifest.modules) {
    const metrics = manifest.metrics
      .filter((m) => m.module_id === mod.id)
      .map((m) => ({
        id: m.id,
        vizPresets: packageVizPresets(
          m,
          resultsObjects.get(m.results_object_id),
          availableMetricIds.has(m.id),
        ),
      }));
    derived.push(
      ...derivePresetsForModule(metrics, _INSTANCE_LANGUAGE),
    );
  }
  DERIVED_CACHE.set(manifest.runId, derived);
  if (DERIVED_CACHE.size > MAX_CACHED_RUNS) {
    DERIVED_CACHE.delete(DERIVED_CACHE.keys().next().value!);
  }
  return derived;
}
