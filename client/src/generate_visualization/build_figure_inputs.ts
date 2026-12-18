import {
  CustomFigureStyle,
  FigureInputs,
  formatPeriod,
  type GeoJSONFeatureCollection,
  getChartOHDataTransformed,
  getChartOVDataTransformed,
  getMapDataTransformed,
  getPeriodTypeFromValue,
  getPieDataTransformed,
  getTableDataTransformed,
  getTimeseriesDataTransformed,
  type JsonArrayRow,
  PeriodType,
} from "panther";
import {
  type DeckStyleContext,
  type EffectiveIndicatorFacts,
  type FacilityFamily,
  type FastrChartPalette,
  FigureBundle,
  FigureLocalization,
  type FigureUnavailable,
  getEffectivePOConfig,
  getSingleValueDimsFromItems,
  type IndicatorFormat,
  type IndicatorMetadataDisplay,
  indicatorMetadataToLabelMap,
  PeriodBounds,
  pickLang,
  PresentationObjectConfig,
  resolveEffectiveIndicatorFactsFromItems,
  resolveFigureCalendar,
  ResultsValueForVisualization,
  selectCf,
  type TranslatableString,
  withReplicant,
} from "lib";
import { getLegendFromConfig } from "./conditional_formatting";
import { scaleLegendFormat } from "./conditional_formatting/compile";
import {
  getChartOHJsonDataConfigFromPresentationObjectConfig,
  getChartOVJsonDataConfigFromPresentationObjectConfig,
  getPieJsonDataConfigFromPresentationObjectConfig,
  getTableJsonDataConfigFromPresentationObjectConfig,
  getTimeseriesJsonDataConfigFromPresentationObjectConfig,
} from "./get_data_config_from_po";
import { getStyleFromPresentationObject } from "./get_style_from_po";
import { getMapJsonDataConfigFromPresentationObjectConfig } from "./get_data_config_for_map";
import { getAdminAreaLevelFromMapConfig } from "./get_admin_area_level_from_config";
import {
  isSpecialDisruptionsChartActive,
  isSpecialDisruptionsChartV2Active,
  metricAllowsNegativeScale,
} from "./special_chart_checks";
import { getFigureMapCoverage } from "./map_coverage";
import { getGeoJsonSync } from "~/state/instance/t2_geojson";
import {
  ensureRunGeoJson,
  getRunGeoJsonSync,
} from "~/state/instance/t2_run_geojson";

export type FigureInputsResult =
  | { ok: true; inputs: FigureInputs }
  | { ok: false; unavailable: FigureUnavailable };

// Builds FigureInputs from a FigureBundle. All locale reads come from
// bundle.localization: no ambient singletons. A state the user can act on is
// returned as a reason; anything else is a bug and throws. Every type's data is
// transformed here, so a transform throw lands in the caller's catch, not in
// panther's measure.
export function buildFigureInputs(
  bundle: FigureBundle,
  deckStyle?: DeckStyleContext,
  // A document's own chart palette (see getStandardSeriesColorFunc).
  chartPalette?: FastrChartPalette,
): FigureInputsResult {
  if (bundle.config.d.type !== "map") {
    return {
      ok: true,
      inputs: buildInputs(bundle, undefined, deckStyle, chartPalette),
    };
  }
  const geo = resolveGeoJson(bundle);
  if (!geo.ok) return geo;
  const inputs = buildInputs(bundle, geo.data, deckStyle, chartPalette);
  // A map whose data areas meet no boundary would draw an empty country;
  // any other coverage renders, partial rollouts being legitimate.
  const coverage = getFigureMapCoverage(inputs);
  if (coverage && coverage.dataAreas > 0 && coverage.matchedAreas === 0) {
    return {
      ok: false,
      unavailable: {
        kind: "no_area_matches",
        dataAreas: coverage.dataAreas,
        boundaries: coverage.boundaries,
        source: geo.source,
      },
    };
  }
  return { ok: true, inputs };
}

function buildInputs(
  bundle: FigureBundle,
  geoJson: GeoJSONFeatureCollection | undefined,
  deckStyle: DeckStyleContext | undefined,
  chartPalette: FastrChartPalette | undefined,
): FigureInputs {
  const {
    config,
    items,
    resultsValue,
    indicatorMetadata,
    dateRange,
    localization,
    scope,
  } = bundle;

  const indicatorLabelReplacements = indicatorMetadataToLabelMap(
    indicatorMetadata,
  );
  const catalogIdOrder = buildCatalogIdOrder(indicatorMetadata);

  const effectiveFormat = resolveEffectiveIndicatorFactsFromItems({
    metricFormatAs: resultsValue.formatAs,
    config,
    items,
    indicatorMetadata,
  });
  const legend = () =>
    getLegendFromConfig(
      config,
      effectiveFormat.axisFormat,
      effectiveFormat,
      localization,
      chartPalette,
    );

  const allowNegativeScale = metricAllowsNegativeScale(bundle.metricId);

  const { config: effectiveConfig, effectiveValueProps } = getEffectivePOConfig(
    config,
    {
      dateRange,
      valueProps: resultsValue.valueProps,
      singleValueDims: getSingleValueDimsFromItems(config, items),
    },
  );

  // The disruptions chart compares two data values (actual vs expected) as two
  // series and shades the diff between them: a single data value has nothing to
  // compare. Fail with a clear message rather than a cryptic render crash.
  if (
    isSpecialDisruptionsChartActive(config) && effectiveValueProps.length < 2
  ) {
    throw new Error(
      "Disruptions chart needs both data values (actual and expected). Add the second data value, or turn off disruptions mode.",
    );
  }

  // The V2 chart's diff pairs address series by POSITION, which on the value
  // props' axis is the effective value-props order: a filtered subset would
  // silently pair the wrong series. Require the full m011 shape exactly.
  if (isSpecialDisruptionsChartV2Active(config)) {
    const required = ["observed", "expected", "ppi_lwr", "ppi_upr"];
    if (
      effectiveValueProps.length !== required.length ||
      required.some((p, i) => effectiveValueProps[i] !== p)
    ) {
      throw new Error(
        "Disruptions chart needs all four data values (observed, expected, lower and upper bounds). Clear the data value filter, or turn off disruptions mode.",
      );
    }
  }

  if (effectiveConfig.d.type === "timeseries") {
    const j = getTimeseriesJsonDataConfigFromPresentationObjectConfig(
      resultsValue,
      effectiveConfig,
      effectiveValueProps,
      indicatorLabelReplacements,
      catalogIdOrder,
      localization,
      scope,
      items,
    );
    const d = getTimeseriesDataTransformed(
      { jsonArray: items, jsonDataConfig: j },
      effectiveConfig.s.content === "bars" && effectiveConfig.s.barsStacked,
      resolveFigureCalendar(config, localization),
    );
    return {
      figureType: "timeseries",
      data: d,
      title: withDateRange(
        withReplicant(
          config.t.caption,
          config,
          indicatorLabelReplacements,
          localization.countryIso3,
        ),
        dateRange,
        localization,
      ),
      subtitle: withDateRange(
        withReplicant(
          config.t.subCaption,
          config,
          indicatorLabelReplacements,
          localization.countryIso3,
        ),
        dateRange,
        localization,
      ),
      footnote: withBlankRowsNote(
        withDateRange(
          withReplicant(
            config.t.footnote,
            config,
            indicatorLabelReplacements,
            localization.countryIso3,
          ),
          dateRange,
          localization,
        ),
        d.period.nBlankRows,
        noPeriodNote,
        localization,
      ),
      style: getStyleFromPresentationObject(
        config,
        effectiveFormat,
        localization,
        deckStyle,
        allowNegativeScale,
        effectiveValueProps,
        chartPalette,
      ),
      legend: legend(),
    };
  }

  if (effectiveConfig.d.type === "table") {
    return {
      figureType: "table",
      data: getTableDataTransformed({
        jsonArray: items,
        jsonDataConfig: getTableJsonDataConfigFromPresentationObjectConfig(
          resultsValue,
          effectiveConfig,
          effectiveValueProps,
          indicatorLabelReplacements,
          catalogIdOrder,
          localization,
          scope,
          items,
        ),
      }),
      title: withDateRange(
        withReplicant(
          config.t.caption,
          config,
          indicatorLabelReplacements,
          localization.countryIso3,
        ),
        dateRange,
        localization,
      ),
      subtitle: withDateRange(
        withReplicant(
          config.t.subCaption,
          config,
          indicatorLabelReplacements,
          localization.countryIso3,
        ),
        dateRange,
        localization,
      ),
      footnote: withDateRange(
        withReplicant(
          config.t.footnote,
          config,
          indicatorLabelReplacements,
          localization.countryIso3,
        ),
        dateRange,
        localization,
      ),
      style: getStyleFromPresentationObject(
        config,
        effectiveFormat,
        localization,
        deckStyle,
        allowNegativeScale,
        effectiveValueProps,
        chartPalette,
      ),
      legend: legend(),
    };
  }

  if (effectiveConfig.d.type === "chart") {
    const style = getStyleFromPresentationObject(
      config,
      effectiveFormat,
      localization,
      deckStyle,
      allowNegativeScale,
      effectiveValueProps,
      chartPalette,
    );
    const surrounds = {
      title: withDateRange(
        withReplicant(
          config.t.caption,
          config,
          indicatorLabelReplacements,
          localization.countryIso3,
        ),
        dateRange,
        localization,
      ),
      subtitle: withDateRange(
        withReplicant(
          config.t.subCaption,
          config,
          indicatorLabelReplacements,
          localization.countryIso3,
        ),
        dateRange,
        localization,
      ),
      footnote: withDateRange(
        withReplicant(
          config.t.footnote,
          config,
          indicatorLabelReplacements,
          localization.countryIso3,
        ),
        dateRange,
        localization,
      ),
      style,
      legend: legend(),
    };
    // Transformed under the stacking panther's measure derives from the same
    // style, so the scale limits match the bars drawn.
    if (effectiveConfig.s.horizontal) {
      return {
        figureType: "chart-oh",
        data: getChartOHDataTransformed(
          {
            jsonArray: items,
            jsonDataConfig:
              getChartOHJsonDataConfigFromPresentationObjectConfig(
                resultsValue,
                effectiveConfig,
                effectiveValueProps,
                indicatorLabelReplacements,
                catalogIdOrder,
                localization,
                scope,
                items,
              ),
          },
          new CustomFigureStyle(style).getMergedChartOHStyle().content.bars
            .stacking === "stacked",
        ),
        ...surrounds,
      };
    }
    return {
      figureType: "chart-ov",
      data: getChartOVDataTransformed(
        {
          jsonArray: items,
          jsonDataConfig: getChartOVJsonDataConfigFromPresentationObjectConfig(
            resultsValue,
            effectiveConfig,
            effectiveValueProps,
            indicatorLabelReplacements,
            catalogIdOrder,
            localization,
            scope,
            items,
          ),
        },
        new CustomFigureStyle(style).getMergedChartOVStyle().content.bars
          .stacking === "stacked",
      ),
      ...surrounds,
    };
  }

  if (effectiveConfig.d.type === "map") {
    if (!geoJson) throw new Error("Map figure built without boundaries");
    const mapDataConfig = getMapJsonDataConfigFromPresentationObjectConfig(
      resultsValue,
      effectiveConfig,
      effectiveValueProps,
      indicatorLabelReplacements,
      catalogIdOrder,
      localization,
      items,
    );
    // A backfilled bundle holds its values as strings, a missing one as "".
    // panther reads a numeric string itself, so this parse changes only "",
    // which Number reads as 0 and panther as no value (SYSTEM_10 Open items).
    // It reads the given column, which the unpivot copies unchanged.
    const valueColumn = mapDataConfig.unpivot?.from.at(0) ??
      mapDataConfig.valueProp;
    const mapItems: JsonArrayRow[] = items.map((row) => {
      const raw = row[valueColumn];
      if (raw !== undefined && raw !== null) {
        const num = Number(raw);
        if (!isNaN(num)) {
          return { ...row, [valueColumn]: num };
        }
      }
      return row;
    });
    // Transformed here, once: the coverage tally reads it, and panther's own
    // transform passes a transformed input through.
    const d = getMapDataTransformed({
      geoData: geoJson,
      jsonArray: mapItems,
      jsonDataConfig: mapDataConfig,
    });
    return {
      figureType: "map",
      data: d,
      title: withDateRange(
        withReplicant(
          config.t.caption,
          config,
          indicatorLabelReplacements,
          localization.countryIso3,
        ),
        dateRange,
        localization,
      ),
      subtitle: withDateRange(
        withReplicant(
          config.t.subCaption,
          config,
          indicatorLabelReplacements,
          localization.countryIso3,
        ),
        dateRange,
        localization,
      ),
      footnote: withBlankRowsNote(
        withDateRange(
          withReplicant(
            config.t.footnote,
            config,
            indicatorLabelReplacements,
            localization.countryIso3,
          ),
          dateRange,
          localization,
        ),
        d.mapArea.nBlankRows,
        noAreaNote,
        localization,
      ),
      style: getStyleFromPresentationObject(
        config,
        effectiveFormat,
        localization,
        deckStyle,
        allowNegativeScale,
        effectiveValueProps,
        chartPalette,
      ),
      legend: config.s.hideLegend ? undefined : buildMapAutoLegend(
        config,
        effectiveFormat,
        localization,
        chartPalette,
      ),
    };
  }

  if (effectiveConfig.d.type === "pie") {
    const j = getPieJsonDataConfigFromPresentationObjectConfig(
      resultsValue,
      effectiveConfig,
      effectiveValueProps,
      indicatorLabelReplacements,
      catalogIdOrder,
      localization,
      scope,
      effectiveFormat.axisFormat,
      items,
    );
    // The transform coerces string values itself: no numeric parse needed.
    const d = getPieDataTransformed({ jsonArray: items, jsonDataConfig: j });
    return {
      figureType: "pie",
      data: d,
      title: withDateRange(
        withReplicant(
          config.t.caption,
          config,
          indicatorLabelReplacements,
          localization.countryIso3,
        ),
        dateRange,
        localization,
      ),
      subtitle: withDateRange(
        withReplicant(
          config.t.subCaption,
          config,
          indicatorLabelReplacements,
          localization.countryIso3,
        ),
        dateRange,
        localization,
      ),
      footnote: withDateRange(
        withReplicant(
          config.t.footnote,
          config,
          indicatorLabelReplacements,
          localization.countryIso3,
        ),
        dateRange,
        localization,
      ),
      style: getStyleFromPresentationObject(
        config,
        effectiveFormat,
        localization,
        deckStyle,
        allowNegativeScale,
        effectiveValueProps,
        chartPalette,
      ),
      // Never pass an explicit legend: CF is unwired for slices (they color
      // via the series sentinel), so a cf* state carried over from a
      // chart/map conversion would show threshold/scale colors that appear
      // nowhere on the figure, and an explicit legend would suppress the
      // categorical slice legend panther derives from series headers.
      legend: undefined,
    };
  }

  throw new Error("Bad presentation type");
}

// ── Helpers ──────────────────────────────────────────────────────────────────

// A bundle that carries its geometry draws it. One that names a level draws
// its own package's boundaries, keyed by provenance.runId and not by the
// container's package, so a stale figure keeps the boundaries it was built
// with for as long as its package exists; only a package without a capture,
// or a run that is gone, falls back to the instance's. Each facility registry
// carries its OWN boundaries, so the reason names the family as well as the
// level.
function resolveGeoJson(
  bundle: FigureBundle,
):
  | {
    ok: true;
    data: GeoJSONFeatureCollection;
    source: "instance" | "package";
  }
  | { ok: false; unavailable: FigureUnavailable } {
  if (bundle.geo?.kind === "data") {
    return {
      ok: true,
      data: bundle.geo.data as GeoJSONFeatureCollection,
      source: "package",
    };
  }
  const level = getAdminAreaLevelFromMapConfig(bundle.config);
  if (level === undefined) {
    throw new Error("Map figure has no admin-area map dimension");
  }
  const family = geoFamily(bundle.geo);
  const read = getRunGeoJsonSync(bundle.provenance.runId, family, level);
  if (read.state === "ready") {
    return { ok: true, data: read.data, source: "package" };
  }
  if (read.state === "loading") {
    return {
      ok: false,
      unavailable: { kind: "boundaries_loading", family, level },
    };
  }
  if (read.state === "not_in_package") {
    return {
      ok: false,
      unavailable: { kind: "no_boundaries", family, level, source: "package" },
    };
  }
  const instance = getGeoJsonSync(family, level);
  return instance !== undefined
    ? { ok: true, data: instance, source: "instance" }
    : {
      ok: false,
      unavailable: { kind: "no_boundaries", family, level, source: "instance" },
    };
}

// Awaits the boundaries a map bundle names, for a caller that builds after an
// await, where a sync read tracks nothing and would build the loading state.
export async function awaitFigureBoundaries(
  bundle: FigureBundle,
): Promise<void> {
  if (bundle.config.d.type !== "map" || bundle.geo?.kind === "data") return;
  const level = getAdminAreaLevelFromMapConfig(bundle.config);
  if (level === undefined) return;
  await ensureRunGeoJson(
    bundle.provenance.runId,
    geoFamily(bundle.geo),
    level,
  );
}

// Stored bundles without a family predate the split and are hmis (same
// ruling as an absent ResultsValue.datasetFamily).
function geoFamily(geo: FigureBundle["geo"]): FacilityFamily {
  return geo?.kind === "level" ? geo.family ?? "hmis" : "hmis";
}

// A map's legend: a bucket list for the two rule-based sources, else the
// gradient/stepped scale legend over the live or fixed domain.
function buildMapAutoLegend(
  config: PresentationObjectConfig,
  facts: EffectiveIndicatorFacts,
  localization: Pick<FigureLocalization, "language">,
  chartPalette: FastrChartPalette | undefined,
) {
  const cf = selectCf(config.s);
  const formatAs: IndicatorFormat = facts.axisFormat;
  if (cf.type === "thresholds" || cf.type === "indicator") {
    return getLegendFromConfig(
      config,
      formatAs,
      facts,
      localization,
      chartPalette,
    );
  }
  const noData = {
    color: "#f0f0f0",
    label: pickLang(localization.language, {
      en: "No data",
      fr: "Aucune donnée",
      pt: "Sem dados",
    }),
  };
  const domain = cf.type === "scale" && cf.domain.kind === "fixed"
    ? { min: cf.domain.min, max: cf.domain.max }
    : undefined;
  const steps = cf.type === "scale" ? cf.steps : undefined;
  const format = scaleLegendFormat(formatAs);
  if (steps !== undefined && steps >= 2) {
    return {
      type: "stepped-auto" as const,
      nSteps: steps,
      domain,
      ...format,
      noData,
    };
  }
  return {
    type: "gradient-auto" as const,
    nTicks: 5,
    domain,
    ...format,
    noData,
  };
}

// A row whose period or area is blank has no place on the plot, so panther
// leaves it off and counts it; without this sentence the figure would read as
// if it showed every row.
function withBlankRowsNote(
  footnote: string,
  nBlankRows: number,
  note: (n: number) => TranslatableString,
  localization: Pick<FigureLocalization, "language">,
): string {
  if (nBlankRows === 0) return footnote;
  const sentence = pickLang(localization.language, note(nBlankRows));
  return footnote === "" ? sentence : `${footnote} ${sentence}`;
}

function noPeriodNote(n: number): TranslatableString {
  return n === 1
    ? {
      en: "1 row has no period and is not shown.",
      fr: "1 ligne n'a pas de période et n'est pas affichée.",
      pt: "1 linha não tem período e não é mostrada.",
    }
    : {
      en: `${n} rows have no period and are not shown.`,
      fr: `${n} lignes n'ont pas de période et ne sont pas affichées.`,
      pt: `${n} linhas não têm período e não são mostradas.`,
    };
}

function noAreaNote(n: number): TranslatableString {
  return n === 1
    ? {
      en: "1 row has no area and is not shown.",
      fr: "1 ligne n'a pas de zone et n'est pas affichée.",
      pt: "1 linha não tem área e não é mostrada.",
    }
    : {
      en: `${n} rows have no area and are not shown.`,
      fr: `${n} lignes n'ont pas de zone et ne sont pas affichées.`,
      pt: `${n} linhas não têm área e não são mostradas.`,
    };
}

function withDateRange(
  str: string,
  dateRange: PeriodBounds | undefined,
  localization: Pick<FigureLocalization, "calendar" | "language">,
): string {
  if (
    !str.includes("DATE_RANGE") && !str.includes("PLAGE_DE_DATES") &&
    !str.includes("INTERVALO_DE_DATAS")
  ) {
    return str;
  }
  if (!dateRange) return str;
  const { calendar, language } = localization;
  const periodType: PeriodType = getPeriodTypeFromValue(dateRange.min) ??
    "year";
  if (dateRange.min === dateRange.max) {
    const d = formatPeriod(dateRange.min, periodType, calendar);
    return str.replaceAll("DATE_RANGE", d).replaceAll("PLAGE_DE_DATES", d)
      .replaceAll("INTERVALO_DE_DATAS", d);
  }
  const separator = pickLang(language, { en: " to ", fr: " à ", pt: " a " });
  const d = formatPeriod(dateRange.min, periodType, calendar) + separator +
    formatPeriod(dateRange.max, periodType, calendar);
  return str.replaceAll("DATE_RANGE", d).replaceAll("PLAGE_DE_DATES", d)
    .replaceAll("INTERVALO_DE_DATAS", d);
}

// The package catalog's own order, ids only: what every catalog-ordered axis
// sorts by. Entries with no stamped order follow, by id, so a mixed catalog is
// still deterministic.
function buildCatalogIdOrder(metadata: IndicatorMetadataDisplay[]): string[] {
  return [...metadata]
    .sort(
      (a, b) =>
        (a.sort_order ?? Number.MAX_SAFE_INTEGER) -
          (b.sort_order ?? Number.MAX_SAFE_INTEGER) || a.id.localeCompare(b.id),
    )
    .map((m) => m.id);
}
