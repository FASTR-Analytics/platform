// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  buildColGroupMembersByColIndex,
  buildExcludedRowIndices,
  buildRowMemberLookups,
  buildTableCellInfo,
  computeColumnMinMax,
  CustomFigureStyle,
  type LaidOutColGroup,
  type LaidOutRowGroup,
  NO_VALUE_CELL_TEXT,
  type PrimitiveItem,
  resolveFormattedCellString,
  resolveTableHeaders,
  tableColGroups,
  type TableDataTransformed,
  type TableInputs,
  tableRowGroups,
  toDimensionMember,
} from "../deps.ts";
import {
  annotationSentences,
  type DescriptionParts,
  figureTextSentences,
  type GroupCarrier,
  itemOf,
  legendSentences,
  memberList,
  nameOf,
  present,
} from "./common.ts";
import {
  ALT_KIND,
  ALT_SHOWS,
  ALT_TABLE_EXTREMES,
  type CellPhrase,
  type DimensionStatement,
  KIND,
  TABLE_ROW,
  TABLE_SIDE,
  TABLE_SIDE_GROUPS,
  type TableSide,
} from "./figure_words.ts";
import { say } from "./language.ts";
import {
  byValueDescending,
  firstAndLast,
  isAlwaysStated,
  isListed,
  isSummarised,
  rankOf,
  type ResolvedOptions,
  same,
} from "./values.ts";

type Cell = {
  item: PrimitiveItem;
  i_col: number;
  // Its column's header, where the table has columns of a dimension.
  column: string | undefined;
  // Its number, where the cell holds one.
  value: number | undefined;
  phrase: CellPhrase;
  group: string | undefined;
};

// A cell the transform writes as having no value, or one that draws no text.
function holdsNoValue(cell: string | number): boolean {
  return typeof cell === "string" &&
    (cell === NO_VALUE_CELL_TEXT || cell.trim() === "");
}

type Row = {
  label: string | undefined;
  group: string | undefined;
  // A row the table keeps out of its columns' ranges, such as a total.
  excluded: boolean;
  cells: Cell[];
};

// The table as it draws it: its headers through their formatters, its rows
// under their groups and each row's cells under their columns' groups, each
// cell written as the table writes it.
function tableOf(inputs: TableInputs) {
  const style = new CustomFigureStyle(inputs.style).getMergedTableStyle();
  const d: TableDataTransformed = resolveTableHeaders(inputs.data, inputs.style)
    .data;
  const colGroups = tableColGroups(d);
  const rowGroups = tableRowGroups(d);
  const nRows = d.aoa.length;
  const cols = colGroups.flatMap((g) => g.cols.map((col) => ({ col, g })));
  const excluded = buildExcludedRowIndices(rowGroups, d.liveDomainExcludeIds);
  const columnMinMax = computeColumnMinMax(
    d.aoa,
    nRows,
    cols.map(({ col }) => col.index),
    excluded,
  );
  const { rowGroupMembers } = buildRowMemberLookups(rowGroups);
  const colGroupMembers = buildColGroupMembersByColIndex(colGroups);
  const rows = rowGroups.flatMap((rg) =>
    rg.rows.map((row): Row => {
      const rowMember = toDimensionMember(row.id, row.label);
      return {
        label: rowMember?.label,
        group: rg.label,
        excluded: excluded.has(row.index),
        cells: cols.map(({ col, g }): Cell => {
          const colMember = toDimensionMember(col.id, col.label);
          const cell = d.aoa[row.index][col.index];
          const info = buildTableCellInfo(
            cell,
            row.index,
            col.index,
            nRows,
            cols.length,
            rowMember,
            colMember,
            rowGroupMembers[row.index],
            colGroupMembers[col.index],
            columnMinMax,
            d.nMatrix,
          );
          const name = same(nameOf([colMember?.label, g.label]));
          return {
            item: itemOf([
              [d.rows?.dimension, row.id],
              [d.rows?.groupDimension, rg.id],
              [d.cols?.dimension, col.id],
              [d.cols?.groupDimension, g.id],
            ]),
            i_col: col.index,
            column: colMember?.label,
            value: info.valueAsNumber,
            phrase: holdsNoValue(cell) ? { name, value: undefined } : {
              name,
              value: resolveFormattedCellString(
                info,
                style.tableCells.textFormatter,
              ) ?? String(info.value),
            },
            group: style.tableCells.getStyle(info).annotationGroup,
          };
        }),
      };
    })
  );
  return { d, colGroups, rowGroups, rows, nCols: cols.length };
}

// A side's headers, and its groups' headers, are listed where they number at
// most the bound or at most six, as a dimension's members are. Its headers
// are listed under their groups where it has more than one group or its one
// group has a header; where they are not, the groups are stated in a
// sentence of their own.
function sideSentences(
  side: "columns" | "rows",
  dimension: { dimension: string; groupDimension?: string } | undefined,
  groups: (LaidOutColGroup | LaidOutRowGroup)[],
  options: ResolvedOptions,
): DescriptionParts {
  const members = groups.map((g) => ({
    label: g.label,
    headers: ("cols" in g ? g.cols : g.rows).flatMap((m) =>
      m.label === undefined ? [] : [m.label]
    ),
  }));
  const headers = members.flatMap((g) => g.headers);
  const listed = (labels: readonly string[]) =>
    isListed(labels.length, options) || !isSummarised(labels);
  const grouped = groups.length > 1 || groups.some((g) => present(g.label));
  const shown: TableSide["headers"] = headers.length === 0
    ? { kind: "none" }
    : !listed(headers)
    ? { kind: "summarised", ...firstAndLast(headers) }
    : grouped
    ? { kind: "grouped", groups: members }
    : { kind: "listed", headers };
  const groupLabels = groups.map((g) => g.label ?? "");
  return [
    say(TABLE_SIDE, {
      side,
      count: groups.reduce(
        (n, g) => n + ("cols" in g ? g.cols : g.rows).length,
        0,
      ),
      name: dimension?.dimension,
      groupName: dimension?.groupDimension,
      headers: shown,
    }),
    ...(!grouped || shown.kind === "grouped" ? [] : [
      say(TABLE_SIDE_GROUPS, {
        side,
        groupName: dimension?.groupDimension,
        count: groups.length,
        labels: memberList(groupLabels, listed(groupLabels)),
      }),
    ]),
  ];
}

// An always-stated cell's rank among its column's numbers, the rows the
// table keeps out of its columns' ranges left out.
function rankedInColumn(
  rows: Row[],
  options: ResolvedOptions,
): (cell: Cell) => Cell {
  const columns = new Map<number, number[]>();
  for (const row of rows.filter((r) => !r.excluded)) {
    for (const c of row.cells) {
      if (c.value !== undefined) {
        const column = columns.get(c.i_col) ?? [];
        column.push(c.value);
        columns.set(c.i_col, column);
      }
    }
  }
  return (cell) => {
    if (
      cell.value === undefined || cell.phrase.value === undefined ||
      !isAlwaysStated(cell.item, options)
    ) {
      return cell;
    }
    const column = columns.get(cell.i_col) ?? [cell.value];
    return {
      ...cell,
      phrase: {
        ...cell.phrase,
        rank: {
          rank: rankOf(cell.value, column),
          of: column.length,
          inColumn: true,
        },
      },
    };
  };
}

export function describeTable(
  inputs: TableInputs,
  options: ResolvedOptions,
): DescriptionParts {
  const { d, colGroups, rowGroups, rows, nCols } = tableOf(inputs);
  const listed = isListed(rows.length * nCols, options);
  const ranked = rankedInColumn(rows, options);
  return [
    say(KIND, { kind: "table", mark: undefined }),
    ...figureTextSentences(inputs),
    ...sideSentences("columns", d.cols, colGroups, options),
    ...sideSentences("rows", d.rows, rowGroups, options),
    ...legendSentences(inputs),
    ...rows.flatMap((row) => {
      const cells = (listed
        ? row.cells
        : row.cells.filter((c) =>
          isAlwaysStated(c.item, options)
        ))
        .map(ranked);
      return cells.length === 0 ? [] : [say(TABLE_ROW, {
        row: row.label,
        group: row.group,
        cells: cells.map((c) => c.phrase),
      })];
    }),
    ...annotationSentences(
      inputs,
      rows.flatMap((row) =>
        row.cells.map((c): GroupCarrier => ({
          group: c.group,
          mark: "table-cell",
          name: same(nameOf([row.label, row.group, c.phrase.name.en])),
        }))
      ),
    ),
  ];
}

export function tableAltText(
  inputs: TableInputs,
  options: ResolvedOptions,
): DescriptionParts {
  const { d, rows, nCols } = tableOf(inputs);
  const statements: DimensionStatement[] = [
    ...(d.rows === undefined
      ? []
      : [{ name: d.rows.dimension, how: "rows" as const, count: rows.length }]),
    ...(d.cols === undefined
      ? []
      : [{ name: d.cols.dimension, how: "columns" as const, count: nCols }]),
  ];
  const cells = rows.flatMap((row) =>
    row.cells.flatMap((c) =>
      c.value === undefined || c.phrase.value === undefined ? [] : [{
        item: c.item,
        value: c.value,
        excluded: row.excluded,
        at: {
          value: c.phrase.value,
          row: d.rows === undefined ? undefined : row.label ?? "",
          column: d.cols === undefined ? undefined : c.column ?? "",
        },
      }]
    )
  );
  // A row kept out of its columns' ranges, such as a total, is not one of the
  // values compared, as the description's ranks leave it out.
  const sorted = byValueDescending(cells.filter((c) => !c.excluded));
  return [
    say(ALT_KIND, {
      kind: "table",
      mark: undefined,
      title: present(inputs.title) ? inputs.title.trim() : undefined,
    }),
    ...(statements.length === 0
      ? []
      : [say(ALT_SHOWS, { dimensions: statements })]),
    ...(sorted.length === 0 ? [] : [say(ALT_TABLE_EXTREMES, {
      top: sorted[0].at,
      bottom: sorted.length === 1 ? undefined : sorted[sorted.length - 1].at,
      always: cells.filter((c) => isAlwaysStated(c.item, options)).map((c) =>
        c.at
      ),
    })]),
  ];
}
