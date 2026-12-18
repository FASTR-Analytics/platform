// Every preset and every config the Explore page derives, converted to the
// figure config, and each changed to every other type its metric draws where
// the result passes the validator, laid out by figureAxes and drawn through
// panther's transforms over the rows its query would return, also with each
// laid-out dimension held to one member in the rows: none throws, and where a
// slot holds the value props they are drawn as the members of VALUE_PROPS, in
// the metric's order.
//
//   FASTR_MODULES_LOCAL_DIR=<modules repo> deno test -A --env-file server/tests/figure_config_render_test.ts

import { assert, assertEquals } from "@std/assert";
import {
  type DataDimension,
  getChartOHDataTransformed,
  getChartOVDataTransformed,
  getMapDataTransformed,
  getPieDataTransformed,
  getTableDataTransformed,
  getTimeseriesDataTransformed,
  type TableDataTransformed,
} from "@timroberton/panther";
import {
  changeFigureType,
  convertStoredConfig,
  type Dim,
  type FigureAxes,
  figureAxes,
  type FigureConfig,
  figureFetchConfig,
  figureValueColumns,
  get_PRESENTATION_SELECT_OPTIONS,
  isRollupEligibleResultsValue,
  type MetricWithStatus,
  type PeriodOption,
  periodOptionToPeriodType,
  shownValueProps,
  validateFigureConfig,
  VALUE_PROPS,
} from "lib";
import { exploreItems, metricsOf, presetItems } from "./_figure_config_sets.ts";
import { loadModuleDefinitions } from "./_module_definitions.ts";

const MODULES_DIR = Deno.env.get("FASTR_MODULES_LOCAL_DIR");

type Row = Record<string, string | number>;

const PERIOD_MEMBERS: Partial<Record<Dim, number[]>> = {
  period_id: [202301, 202302, 202303],
  quarter_id: [20231, 20232, 20233],
  year: [2021, 2022, 2023],
};

function membersOf(config: FigureConfig, dim: Dim): (string | number)[] {
  const filter = config.data.filters.find((f) => f.dim === dim);
  if (filter !== undefined) return filter.values.slice(0, 2);
  const replicant = config.layout.replicant;
  if (replicant?.dim === dim) return [replicant.value ?? "UNSELECTED"];
  return PERIOD_MEMBERS[dim] ?? [`${dim}_a`, `${dim}_b`];
}

// The rows the figure's query would return, every grouped dimension crossed,
// with `held` given one member.
function queryRows(
  config: FigureConfig,
  metric: MetricWithStatus,
  held: Dim | undefined,
): Row[] {
  const fetch = figureFetchConfig(config, metric);
  if (!fetch.success) throw new Error(fetch.err);
  const shown = shownValueProps(config, metric.valueProps);
  let rows: Row[] = [{}];
  for (const dim of fetch.data.groupBys) {
    const all = membersOf(config, dim);
    const members = dim === held ? all.slice(0, 1) : all;
    rows = rows.flatMap((r) => members.map((m) => ({ ...r, [dim]: m })));
  }
  return rows.map((r, i) => {
    const row: Row = { ...r };
    shown.forEach((p, j) => {
      row[p] = ((i * 7 + j * 3) % 10) / 10;
    });
    return row;
  });
}

function oneMemberDims(axes: FigureAxes, rows: readonly Row[]): Set<Dim> {
  const out = new Set<Dim>();
  for (const prop of Object.values(axes)) {
    if (prop === undefined || prop === VALUE_PROPS) continue;
    if (new Set(rows.map((r) => r[prop])).size === 1) out.add(prop);
  }
  return out;
}

// A dimension the figure draws, by its name and its member ids in order.
type DrawnDimension = { name: string; memberIds: string[] };

function drawnDimensions(
  dimensions: (DataDimension | undefined)[],
): DrawnDimension[] {
  return dimensions.flatMap((d) =>
    d === undefined
      ? []
      : [{ name: d.name, memberIds: d.members.map((m) => m.id) }]
  );
}

function drawnTableDimensions(d: TableDataTransformed): DrawnDimension[] {
  const axes = [
    d.cols && {
      ...d.cols,
      members: d.cols.groups.map((g) => ({ id: g.id, items: g.cols })),
    },
    d.rows && {
      ...d.rows,
      members: d.rows.groups.map((g) => ({ id: g.id, items: g.rows })),
    },
  ];
  return axes.flatMap((axis) =>
    axis === undefined ? [] : [
      {
        name: axis.dimension,
        memberIds: [
          ...new Set(axis.members.flatMap((g) => g.items.map((i) => i.id))),
        ],
      },
      ...(axis.groupDimension === undefined ? [] : [{
        name: axis.groupDimension,
        memberIds: axis.members.flatMap((g) =>
          g.id === undefined ? [] : [g.id]
        ),
      }]),
    ]
  );
}

function draw(
  config: FigureConfig,
  shown: string[],
  axes: FigureAxes,
  rows: Row[],
): DrawnDimension[] {
  const { unpivot, valueProp } = figureValueColumns({
    type: config.type,
    valueProps: shown,
    valuePropsOnSlot: Object.values(axes).includes(VALUE_PROPS),
    showSampleSizes: false,
    rows,
  });
  switch (config.type) {
    case "timeseries": {
      const period = axes.period as PeriodOption;
      const stacked = config.style.mode === "standard" &&
        config.style.marks === "bars" && config.style.stacked;
      const d = getTimeseriesDataTransformed(
        {
          jsonArray: rows,
          jsonDataConfig: {
            unpivot,
            valueProp,
            periodProp: period,
            periodType: periodOptionToPeriodType(period),
            seriesProp: axes.series,
            paneProp: axes.pane,
            tierProp: axes.tier,
            laneProp: axes.lane,
          },
        },
        stacked,
        "gregorian",
      );
      return drawnDimensions([d.series, d.pane, d.tier, d.lane]);
    }
    case "chart": {
      const stacked = config.style.marks === "bars" && config.style.stacked;
      const jsonDataConfig = {
        unpivot,
        valueProp,
        indicatorProp: axes.indicator as string,
        seriesProp: axes.series,
        paneProp: axes.pane,
        tierProp: axes.tier,
        laneProp: axes.lane,
      };
      const d = config.style.orientation === "horizontal"
        ? getChartOHDataTransformed(
          { jsonArray: rows, jsonDataConfig },
          stacked,
        )
        : getChartOVDataTransformed(
          { jsonArray: rows, jsonDataConfig },
          stacked,
        );
      return drawnDimensions([d.indicator, d.series, d.pane, d.tier, d.lane]);
    }
    case "table":
      return drawnTableDimensions(getTableDataTransformed({
        jsonArray: rows,
        jsonDataConfig: {
          unpivot,
          valueProp,
          rowProp: axes.row,
          colProp: axes.col,
          rowGroupProp: axes.rowGroup,
          colGroupProp: axes.colGroup,
        },
      }));
    case "pie": {
      const d = getPieDataTransformed({
        jsonArray: rows,
        jsonDataConfig: {
          unpivot,
          valueProp,
          seriesProp: axes.series,
          indicatorProp: axes.indicator,
          paneProp: axes.pane,
          tierProp: axes.tier,
          laneProp: axes.lane,
        },
      });
      return drawnDimensions([d.series, d.indicator, d.pane, d.tier, d.lane]);
    }
    case "map": {
      const area = config.layout.mapArea;
      const ids = [...new Set(rows.map((r) => String(r[area])))];
      const d = getMapDataTransformed({
        geoData: {
          type: "FeatureCollection",
          features: ids.map((id, i) => ({
            type: "Feature",
            properties: { area_id: id },
            geometry: {
              type: "Polygon",
              coordinates: [[[i, 0], [i + 1, 0], [i + 1, 1], [i, 1], [i, 0]]],
            },
          })),
        },
        jsonArray: rows,
        jsonDataConfig: {
          unpivot,
          valueProp,
          mapAreaProp: area,
          mapAreaMatchProp: "area_id",
          paneProp: axes.pane,
          tierProp: axes.tier,
          laneProp: axes.lane,
        },
      });
      return drawnDimensions([d.pane, d.tier, d.lane]);
    }
  }
}

// Draws the config over its query's rows, and again with each laid-out
// dimension held to one member; returns what threw, and each drawing whose
// value props on a slot are not the members of VALUE_PROPS in the metric's
// order.
function drawEveryWay(
  id: string,
  config: FigureConfig,
  metric: MetricWithStatus,
): { drawn: number; valuePropsDrawn: number; failures: string[] } {
  const shown = shownValueProps(config, metric.valueProps);
  const unheld = figureAxes(config, shown, new Set());
  const baseRows = queryRows(config, metric, undefined);
  const laidOut = Object.values(
    figureAxes(config, shown, oneMemberDims(unheld, baseRows)),
  ).filter((p): p is Dim => p !== undefined && p !== VALUE_PROPS);
  const failures: string[] = [];
  let drawn = 0;
  let valuePropsDrawn = 0;
  for (const held of [undefined, ...laidOut]) {
    const rows = held === undefined
      ? baseRows
      : queryRows(config, metric, held);
    const at = `${id}${held === undefined ? "" : ` (${held} held)`}`;
    const axes = figureAxes(config, shown, oneMemberDims(unheld, rows));
    try {
      const dimensions = draw(config, shown, axes, rows);
      drawn++;
      if (Object.values(axes).includes(VALUE_PROPS)) {
        const members = dimensions
          .filter((d) => d.name === VALUE_PROPS)
          .map((d) => d.memberIds.join(","));
        if (members.length !== 1 || members[0] !== shown.join(",")) {
          failures.push(
            `${at}: ${VALUE_PROPS} draws [${
              members.join("; ")
            }], not the value props [${shown.join(",")}]`,
          );
        }
        valuePropsDrawn++;
      }
    } catch (e) {
      failures.push(`${at}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  return { drawn, valuePropsDrawn, failures };
}

Deno.test({
  name:
    "every preset and Explore config, and each changed to every type it passes as, draws",
  ignore: MODULES_DIR === undefined,
  async fn() {
    const definitions = await loadModuleDefinitions(MODULES_DIR ?? "");
    const metrics = metricsOf(definitions);
    const items = [
      ...presetItems(metrics),
      ...exploreItems(definitions, metrics),
    ];
    const failures: string[] = [];
    const drawnByType = new Map<string, number>();
    const valuePropsDrawnByType = new Map<string, number>();
    const run = (
      id: string,
      config: FigureConfig,
      metric: MetricWithStatus,
    ) => {
      const result = drawEveryWay(id, config, metric);
      failures.push(...result.failures);
      drawnByType.set(
        config.type,
        (drawnByType.get(config.type) ?? 0) + result.drawn,
      );
      valuePropsDrawnByType.set(
        config.type,
        (valuePropsDrawnByType.get(config.type) ?? 0) + result.valuePropsDrawn,
      );
    };
    for (const item of items) {
      const converted = convertStoredConfig(item.config, {
        valueProps: item.metric.valueProps,
        canRollUp: isRollupEligibleResultsValue(item.metric),
        singleValueDims: new Set(),
        yearly:
          item.metric.mostGranularTimePeriodColumnInResultsFile === "year",
      });
      if (!converted.ok) {
        failures.push(`${item.id}: ${converted.failure}`);
        continue;
      }
      run(item.id, converted.config, item.metric);
      for (
        const { value: type } of get_PRESENTATION_SELECT_OPTIONS(
          item.metric.disaggregationOptions,
        )
      ) {
        if (type === converted.config.type) continue;
        const changed = changeFigureType(converted.config, type, item.metric);
        if (validateFigureConfig(changed, item.metric).length > 0) continue;
        run(`${item.id} -> ${type}`, changed, item.metric);
      }
    }
    assertEquals(failures, []);
    for (const type of ["table", "timeseries", "chart", "map", "pie"]) {
      assert((drawnByType.get(type) ?? 0) > 0, `no ${type} drawn`);
    }
    // A map shows one value prop, which no slot of the figure config holds.
    for (const type of ["table", "timeseries", "chart", "pie"]) {
      assert(
        (valuePropsDrawnByType.get(type) ?? 0) > 0,
        `no ${type} drawn with the value props on a slot`,
      );
    }
  },
});
