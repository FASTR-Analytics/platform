// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  buildDataDimension,
  getDimensionId,
  getDimensionMembers,
  getMemberIndex,
  getMemberIndices,
  getReadRowsOrThrow,
  getValidNumberOrUndefined,
  type JsonArrayRow,
  type MemberSortConfig,
} from "./deps.ts";
import type { GeoJSONFeature } from "./_internal/geojson_types.ts";
import { decodeTopojson } from "./_internal/topojson_decode.ts";
import {
  getMapReadRowsCheck,
  hasBlankMapArea,
} from "./map_data_config_issues.ts";
import type { MapData, MapDataJson, MapDataTransformed } from "./types.ts";

export function getMapDataTransformed(mapData: MapData): MapDataTransformed {
  if ("isTransformed" in mapData) return mapData;
  return transformMapData(mapData);
}

function transformMapData(data: MapDataJson): MapDataTransformed {
  const { rows } = getReadRowsOrThrow(getMapReadRowsCheck(data));
  const geoFeatures = resolveGeoFeatures(data);
  const config = data.jsonDataConfig;

  const isLeftOut = (row: JsonArrayRow) =>
    hasBlankMapArea(row, config.mapAreaProp);
  const placedRows = rows.map(({ row }) => row).filter((row) =>
    !isLeftOut(row)
  );
  // A given row is counted once, however many made rows it gives.
  const nBlankRows = new Set(
    rows.filter(({ row }) => isLeftOut(row)).map(({ index }) => index),
  ).size;
  const buildDimension = (prop: string | undefined, sort?: MemberSortConfig) =>
    buildDataDimension(placedRows, prop, config.labelReplacements, sort);
  const pane = buildDimension(config.paneProp, config.sort?.pane);
  const tier = buildDimension(config.tierProp, config.sort?.tier);
  const lane = buildDimension(config.laneProp, config.sort?.lane);
  const nPanes = getDimensionMembers(pane).length;
  const nTiers = getDimensionMembers(tier).length;
  const nLanes = getDimensionMembers(lane).length;
  const paneMembers = getMemberIndices(pane);
  const tierMembers = getMemberIndices(tier);
  const laneMembers = getMemberIndices(lane);

  const valueMaps: Record<string, number | undefined>[][][] = [];
  let globalMin = Infinity;
  let globalMax = -Infinity;

  for (let ip = 0; ip < nPanes; ip++) {
    valueMaps[ip] = [];
    for (let it = 0; it < nTiers; it++) {
      valueMaps[ip][it] = [];
      for (let il = 0; il < nLanes; il++) {
        valueMaps[ip][it][il] = {};
      }
    }
  }

  for (const row of placedRows) {
    const mapAreaId = getDimensionId(row, config.mapAreaProp);
    const value = getValidNumberOrUndefined(row[config.valueProp]);

    const ip = getMemberIndex(paneMembers, row);
    const it = getMemberIndex(tierMembers, row);
    const il = getMemberIndex(laneMembers, row);

    valueMaps[ip][it][il][mapAreaId] = value;
    if (value !== undefined) {
      if (value < globalMin) globalMin = value;
      if (value > globalMax) globalMax = value;
    }
  }

  if (!isFinite(globalMin)) globalMin = 0;
  if (!isFinite(globalMax)) globalMax = 1;

  return {
    isTransformed: true,
    geoFeatures,
    mapArea: {
      name: config.mapAreaProp,
      matchProp: config.mapAreaMatchProp,
      nBlankRows,
    },
    pane,
    tier,
    lane,
    valueMaps,
    valueRange: { valueMin: globalMin, valueMax: globalMax },
  };
}

function resolveGeoFeatures(data: MapDataJson): GeoJSONFeature[] {
  if (data.geoData.type === "FeatureCollection") {
    return data.geoData.features;
  }
  const decoded = decodeTopojson(
    data.geoData.topology,
    data.geoData.objectName,
  );
  return decoded.features;
}
