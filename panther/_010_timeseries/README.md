# _010_timeseries

Time-based **Chart** with period handling (monthly, quarterly, yearly).

Timeseries is a **Chart** (Figure with panes/tiers/lanes support), not just a simple Figure. See `DOC_FIGURE_ARCHITECTURE.md` for the Figure taxonomy.

## Purpose

Specialized Chart renderer for time-series data with:

- Period-based X-axis (monthly, quarterly, yearly)
- Automatic period label formatting
- Calendar system support (Gregorian, Ethiopian, etc.)

## Key Exports

### Timeseries Renderer

```typescript
const TimeseriesRenderer: Renderer<TimeseriesInputs, MeasuredTimeseries>;
```

Object-based renderer implementing the standard Panther renderer pattern:

- `measure()` - Calculate chart dimensions with period axis
- `render()` - Draw the time-series chart
- `measureAndRender()` - Combined operation

### Data Transformation

```typescript
getTimeseriesDataTransformed(
  data: TimeseriesData,
  stacked: boolean,
  calendar: CalendarType,
): TimeseriesDataTransformed

getTimeseriesDataJsonTransformed(
  jsonArray: JsonArray,
  config: TimeseriesJsonDataConfig,
  stacked: boolean,
): TimeseriesDataTransformed

getTimeseriesDataConfigIssues(data: TimeseriesDataJson): DataConfigIssue[]
```

Transform raw time data into chart-ready format. The JSON transform first reads the rows through the data config's `unpivot`, if it states one, which folds rows of several value columns into rows of one (with `periodProp` on its names column, each value column's name is its period), then checks the data config against those rows and throws a `DataConfigError` holding every issue; `getTimeseriesDataConfigIssues` returns them without the throw (DOC_FIGURE_ARCHITECTURE.md "Data config issues"). Among them are `fiscalYear` stated on a `year-month` period (`fiscal-year-on-month`) and a `fiscalYear.startMonth` that is not an integer from 2 to 12 (`not-a-fiscal-start-month`). `calendar` is the period axis's: data in either form whose periods are fiscal values is refused under `gregorian-fy-july`, JSON data after its check, and transformed data, which has no check, on a `year-month` period too (DOC_FIGURE_ARCHITECTURE.md "Timeseries period and map area").

## Usage

```typescript
import {
  type TimeseriesInputs,
  TimeseriesRenderer,
} from "@timroberton/panther";

const inputs: TimeseriesInputs = {
  figureType: "timeseries",
  data: {
    jsonArray: [
      { month: 202401, region: "North", revenue: 120 },
      { month: 202402, region: "North", revenue: 135 },
      { month: 202401, region: "South", revenue: 90 },
      { month: 202402, region: "South", revenue: 104 },
    ],
    jsonDataConfig: {
      valueProp: "revenue",
      periodProp: "month",
      periodType: "year-month",
      seriesProp: "region",
    },
  },
};

TimeseriesRenderer.measureAndRender(renderContext, boundingBox, inputs);
```

## Module Dependencies

- `_007_figure_core` - Core chart framework
- `_003_figure_style` - Chart styling
- `_001_render_system` - Rendering primitives
- `_000_utils` - Period utilities
