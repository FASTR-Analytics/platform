import type { JsonArrayRow, UnpivotConfig } from "@timroberton/panther";
import { type FigureType, VALUE_PROPS } from "./figure_config/schema.ts";
import { sampleNProp } from "./sample_n.ts";

// A figure's rows stay wide, one row for each group, because the CSV download,
// the grid encoding and the AI's data tool read them that way. A figure that
// splits by its value props folds them through panther's unpivot into these
// columns, the value props' names under VALUE_PROPS. A column of the rows never
// takes one of these names: the module loader refuses a value prop that does.
export const UNPIVOT_VALUES_COLUMN = "__value";
export const UNPIVOT_SAMPLE_N_COLUMN = "__n";
export const UNPIVOT_MADE_COLUMNS: readonly string[] = [
  VALUE_PROPS,
  UNPIVOT_VALUES_COLUMN,
  UNPIVOT_SAMPLE_N_COLUMN,
];

export type FigureValueColumns = {
  unpivot: UnpivotConfig | undefined;
  valueProp: string;
  nProp: string | undefined;
};

// Two or more value props shown are unpivoted even when no slot holds them,
// and none gives an empty `from`, so panther refuses a figure that has values
// with no place to draw or none to draw. A map draws one value, its first.
// A sample size is stated only where a row holds its `__n_` column, since
// panther refuses a column no row holds.
export function figureValueColumns(p: {
  type: FigureType;
  valueProps: readonly string[];
  valuePropsOnSlot: boolean;
  showSampleSizes: boolean;
  rows: readonly JsonArrayRow[];
}): FigureValueColumns {
  const from = p.type === "map" ? p.valueProps.slice(0, 1) : [...p.valueProps];
  const nColumns = p.showSampleSizes
    ? from.flatMap((valueProp) => {
      const nColumn = sampleNProp(valueProp);
      return p.rows.some((row) => Object.hasOwn(row, nColumn))
        ? [[valueProp, nColumn] as const]
        : [];
    })
    : [];
  if (from.length === 1 && !p.valuePropsOnSlot) {
    return {
      unpivot: undefined,
      valueProp: from[0],
      nProp: nColumns.at(0)?.[1],
    };
  }
  const hasSampleSizes = nColumns.length > 0;
  return {
    unpivot: {
      from,
      namesTo: VALUE_PROPS,
      valuesTo: UNPIVOT_VALUES_COLUMN,
      ...(hasSampleSizes
        ? {
          companions: {
            [UNPIVOT_SAMPLE_N_COLUMN]: Object.fromEntries(nColumns),
          },
        }
        : {}),
    },
    valueProp: UNPIVOT_VALUES_COLUMN,
    nProp: hasSampleSizes ? UNPIVOT_SAMPLE_N_COLUMN : undefined,
  };
}
