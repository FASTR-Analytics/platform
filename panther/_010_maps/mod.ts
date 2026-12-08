// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

export { getMapComponentSizes, MapRenderer } from "./map_renderer.ts";
export { getMapDataTransformed } from "./get_map_data.ts";
export { getMapDataConfigIssues } from "./map_data_config_issues.ts";
export {
  buildMapAreaInfo,
  getFeatureMatchKey,
} from "./_internal/label_shared.ts";
export type {
  MapData,
  MapDataJson,
  MapDataTransformed,
  MapGeoInput,
  MapInputs,
  MapJsonDataConfig,
  MeasuredMap,
} from "./types.ts";
export type {
  GeoJSONFeature,
  GeoJSONFeatureCollection,
  GeoJSONGeometry,
  GeoJSONPosition,
  TopoJSONTopology,
} from "./_internal/geojson_types.ts";
