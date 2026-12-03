import type { JsonArrayRow, MapJsonDataConfig } from "panther";
import {
  type FigureLocalization,
  figureValueColumns,
  getDisaggregatorDisplayProp,
  type PresentationObjectConfig,
  type ResultsValueForVisualization,
  VALUE_PROPS,
} from "lib";
import {
  getAxisSort,
  getBlankLabelReplacements,
} from "./get_data_config_from_po";

export function getMapJsonDataConfigFromPresentationObjectConfig(
  resultsValue: ResultsValueForVisualization,
  config: PresentationObjectConfig,
  effectiveValueProps: string[],
  indicatorLabelReplacements: Record<string, string>,
  catalogIdOrder: string[],
  localization: Pick<FigureLocalization, "language">,
  jsonArray: JsonArrayRow[],
): MapJsonDataConfig {
  if (config.d.type !== "map") {
    throw new Error("Bad config type");
  }

  const mapAreaProp = getDisaggregatorDisplayProp(
    resultsValue,
    config,
    ["mapArea"],
    effectiveValueProps,
  ) ?? "admin_area_2";

  const paneProp = getDisaggregatorDisplayProp(
    resultsValue,
    config,
    ["cell"],
    effectiveValueProps,
  );
  const laneProp = getDisaggregatorDisplayProp(
    resultsValue,
    config,
    ["col"],
    effectiveValueProps,
  );
  const tierProp = getDisaggregatorDisplayProp(
    resultsValue,
    config,
    ["row"],
    effectiveValueProps,
  );
  // A map stored before bundles named its value prop in its own `valueProp`,
  // which the bundle backfill did not read, so its bundle has no value props;
  // it draws its rows' "value" column, the commonest first value prop.
  const { unpivot, valueProp } = figureValueColumns({
    type: "map",
    valueProps: effectiveValueProps.length > 0
      ? effectiveValueProps
      : ["value"],
    valuePropsOnSlot: [paneProp, laneProp, tierProp].includes(VALUE_PROPS),
    showSampleSizes: false,
    rows: jsonArray,
  });

  const dataConfig: MapJsonDataConfig = {
    unpivot,
    valueProp,
    mapAreaProp,
    mapAreaMatchProp: "area_id",
    paneProp,
    tierProp,
    laneProp,
    labelReplacements: {
      ...getBlankLabelReplacements(localization.language),
      ...indicatorLabelReplacements,
    },
    // Map labelReplacements carry only the blank label and indicator labels,
    // so by-label on other dims sorts on raw values, which is what the map
    // displays, keeping sort key and display consistent.
    sort: {
      pane: getAxisSort(config, paneProp, catalogIdOrder),
      tier: getAxisSort(config, tierProp, catalogIdOrder),
      lane: getAxisSort(config, laneProp, catalogIdOrder),
    },
  };

  return dataConfig;
}
