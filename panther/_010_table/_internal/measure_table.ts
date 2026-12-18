// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  applyTextColorStrategy,
  CustomFigureStyle,
  type DimensionMember,
  estimateMinSurroundsWidth,
  figureBackgroundOf,
  generateSurroundsPrimitives,
  measureSurrounds,
  measureWidestWord,
  type MergedTableStyle,
  type RectCoordsDims,
  type RenderContext,
  sum,
  type TableCellInfo,
  type TableCellInfoFunc,
  toDimensionMember,
} from "../deps.ts";
import { getTableDataTransformed } from "../get_table_data.ts";
import type { ValueRange } from "../deps.ts";
import type {
  MeasuredCellInfo,
  MeasuredRowInfo,
  MeasuredTable,
  TableColStrip,
  TableDataTransformed,
  TableInputs,
  TableMeasuredInfo,
  TableRowStrip,
} from "../types.ts";
import { buildExcludedRowIndices } from "./excluded_indices.ts";
import { generateTablePrimitives } from "./generate_table_primitives.ts";
import {
  getColGroupHeaderInfos,
  getColHeaderInfos,
  getRowHeaderInfos,
} from "./get_infos.ts";
import {
  normalizeN,
  resolveTableHeadersTransformed,
} from "./resolve_headers.ts";
import {
  type LaidOutColGroup,
  type LaidOutRowGroup,
  tableColGroups,
  tableRowGroups,
} from "../types.ts";

// Word-width and natural-width measurement is the expensive part of table
// measurement. The widths change with font size, so they can't be reused
// across scales, but under autofit the final measure at the chosen scale
// repeats that scale's probe. One cache instance is created per autofit run
// (never shared between runs or items) and keyed by scale.
export type PerScaleMeasureCache = {
  minWordWidths: Map<number, PerColumnMinWordWidths>;
  naturalWidths: Map<number, number[]>;
};

export function measureTable(
  rc: RenderContext,
  rcdWithSurrounds: RectCoordsDims,
  inputs: TableInputs,
  fitScale?: number,
  cache?: PerScaleMeasureCache,
) {
  const title = inputs.title;
  const subtitle = inputs.subtitle;
  const footnote = inputs.footnote;
  const customFigureStyle = new CustomFigureStyle(
    inputs.style,
    fitScale,
    inputs.autofitSurrounds,
  );

  // Register the styles that you will need for this class
  const mergedStyle = customFigureStyle.getMergedTableStyle();

  // Add legend entries manually
  const legend = inputs.legend;

  const s = mergedStyle;
  // Label-resolution prelude — before ANY header-label read (the first is
  // hasRowGroupHeaders below, which feeds row-header width and hence column
  // space).
  const resolved = resolveTableHeadersTransformed(
    getTableDataTransformed(inputs.data),
    s,
  );
  const d = resolved.data;

  const measuredSurrounds = measureSurrounds(
    rc,
    rcdWithSurrounds,
    customFigureStyle,
    title,
    subtitle,
    footnote,
    legend,
  );
  const extraHeightDueToSurrounds = measuredSurrounds.extraHeightDueToSurrounds;
  const bodyRcd = measuredSurrounds!.bodyRcd;
  const figureBackground = figureBackgroundOf(measuredSurrounds.s);

  const colGroups = tableColGroups(d);
  const rowGroups = tableRowGroups(d);
  const hasRowGroupHeaders = rowGroups.some((rg) => rg.label);
  const nCols = sum(colGroups.map((cg) => cg.cols.length));
  const maxPossibleRowHeader = 0.5 * bodyRcd.w() -
    (s.rowHeaderPadding.totalPx() +
      (hasRowGroupHeaders ? s.rowHeaderIndentIfRowGroups : 0));
  const rowHeaderInfos = getRowHeaderInfos(
    rc,
    resolved,
    s,
    figureBackground,
    maxPossibleRowHeader,
  );
  const hasRowHeaders = rowHeaderInfos.some((cgh) => cgh.mText);
  const rowHeaderMaxWidth = Math.max(
    ...rowHeaderInfos.map((rhi) => {
      const extraIfIndent = hasRowGroupHeaders && rhi.index !== "group-header"
        ? s.rowHeaderIndentIfRowGroups
        : 0;
      return (rhi.mText?.dims.w() ?? 0) + extraIfIndent;
    }),
  );
  const rowHeadersInnerX = bodyRcd.x() + s.borderWidth;
  const firstCellX = rowHeadersInnerX +
    (hasRowHeaders
      ? s.rowHeaderPadding.totalPx() +
        rowHeaderMaxWidth +
        s.headerBorderWidth
      : 0);
  const nRows = d.aoa.length;
  const allColIndices: number[] = [];
  for (const colGroup of colGroups) {
    for (const col of colGroup.cols) {
      allColIndices.push(col.index);
    }
  }
  // Rows listed in liveDomainExcludeIds (e.g. a total/roll-up row) do not
  // participate in the per-column live min/max fed to cell style funcs. The
  // excluded id can sit on the row itself OR on its row GROUP (when the
  // excluded dimension is displayed as row groups, every row in the group is
  // the excluded dimension's data).
  const excludedRowIndices = buildExcludedRowIndices(
    rowGroups,
    d.liveDomainExcludeIds,
  );
  const columnMinMax = computeColumnMinMax(
    d.aoa,
    nRows,
    allColIndices,
    excludedRowIndices,
  );

  const colSpace = bodyRcd.rightX() - firstCellX;
  const colSpaceBetweenGridLines = colSpace -
    (nCols - 1) * s.gridLineWidth - s.borderWidth;
  const { colInnerWidths, colMinWidths, colsMinWidth } = resolveColumnWidths(
    rc,
    d,
    s,
    nRows,
    columnMinMax,
    inputs.columnWidths,
    nCols,
    allColIndices,
    colSpaceBetweenGridLines,
    fitScale,
    cache,
  );
  const colStrips: TableColStrip[] = [];
  const colGroupStrips: TableColStrip[] = [];
  let colX = firstCellX;
  for (const colGroup of colGroups) {
    const x = colX;
    let rightX = x;
    for (const col of colGroup.cols) {
      const w = colInnerWidths[col.index];
      colStrips[col.index] = { x: colX, w };
      rightX = colX + w;
      colX += w + s.gridLineWidth;
    }
    colGroupStrips.push({ x, w: rightX - x });
  }

  const rowHeaderTotalWidth = firstCellX - rowHeadersInnerX;
  const surroundsWidth = rcdWithSurrounds.w() - bodyRcd.w();
  const colsTotalWidth = colsMinWidth + (nCols - 1) * s.gridLineWidth;
  // The narrowest figure whose bottom legend lays out unshrunk and whose texts
  // hold their widest words is in no rect of a layout at one width.
  const surroundsMinWidth = estimateMinSurroundsWidth(
    rc,
    customFigureStyle,
    title,
    subtitle,
    footnote,
    legend,
  );
  const besideCols = rowHeaderTotalWidth + 2 * s.borderWidth + surroundsWidth;
  const widthAtLeast = Math.max(
    surroundsMinWidth.bottomLegend,
    surroundsMinWidth.figureTexts,
  );
  const minComfortableWidth = Math.max(
    besideCols + colsTotalWidth,
    widthAtLeast,
  );

  const colGroupHeaderInfos = getColGroupHeaderInfos(
    rc,
    resolved,
    s,
    figureBackground,
    colGroupStrips,
  );
  const hasColGroupHeaders = colGroupHeaderInfos.some((cgh) => cgh.mText);
  const colGroupHeaderMaxHeight = Math.max(
    ...colGroupHeaderInfos.map((cgh) => cgh.mText?.dims.h() ?? 0),
  );

  const colHeaderInfos = getColHeaderInfos(
    rc,
    resolved,
    s,
    figureBackground,
    colInnerWidths,
  );
  const hasColHeaders = colHeaderInfos.some((cgh) => cgh.mText);
  const colHeaderMaxHeight = Math.max(
    ...colHeaderInfos.map((rhi) => rhi.mText?.dims.h() ?? 0),
  );

  const colGroupHeadersInnerY = bodyRcd.y() + s.borderWidth;
  const colGroupHeaderGridLineY = colGroupHeadersInnerY +
    (hasColGroupHeaders
      ? s.colHeaderPadding.totalPy() + colGroupHeaderMaxHeight
      : 0);
  const colHeadersInnerY = colGroupHeaderGridLineY +
    (hasColGroupHeaders ? s.gridLineWidth : 0);
  const firstCellY = colHeadersInnerY +
    (hasColHeaders
      ? s.colHeaderPadding.totalPy() +
        colHeaderMaxHeight +
        s.headerBorderWidth
      : 0);

  const rowCellPaddingT = Math.max(s.rowHeaderPadding.pt(), s.cellPadding.pt());
  const rowCellPaddingB = Math.max(s.rowHeaderPadding.pb(), s.cellPadding.pb());

  // Measure all cell content for each row and compute row heights
  const { rowGroupMembers } = buildRowMemberLookups(rowGroups);
  const colGroupMembers = buildColGroupMembersByColIndex(colGroups);

  const naturalRows = rowHeaderInfos.map((rhi) => {
    const cells: MeasuredCellInfo[] = [];
    let maxCellHeight = rhi.mText?.dims.h() ?? 0;

    if (rhi.index !== "group-header") {
      const i_row = rhi.index;
      colGroups.forEach((colGroup) => {
        colGroup.cols.forEach((col) => {
          const value = d.aoa[i_row][col.index];
          const cellInfo = buildTableCellInfo(
            value,
            i_row,
            col.index,
            nRows,
            nCols,
            toDimensionMember(rhi.id, rhi.label),
            toDimensionMember(col.id, col.label),
            rowGroupMembers[i_row],
            colGroupMembers[col.index],
            columnMinMax,
            d.nMatrix,
          );
          const cellStr =
            resolveFormattedCellString(cellInfo, s.tableCells.textFormatter) ??
              String(cellInfo.value);
          const cellContentWidth = colInnerWidths[col.index] -
            s.cellPadding.pl() - s.cellPadding.pr();
          const cellStyle = s.tableCells.getStyle(cellInfo);
          const cellTextInfo = applyTextColorStrategy(
            s.text.cells,
            cellStyle,
            figureBackground,
          );
          const mText = rc.mText(cellStr, cellTextInfo, cellContentWidth);
          cells.push({ mText, cellStyle, cellInfo });
          maxCellHeight = Math.max(maxCellHeight, mText.dims.h());
        });
      });
    }

    return {
      measuredRow: { rowHeaderInfo: rhi, cells },
      alignRcdH: maxCellHeight,
    };
  });
  const measuredRows: MeasuredRowInfo[] = naturalRows.map((row) =>
    row.measuredRow
  );
  const rowAlignRcdHeights = naturalRows.map((row) => row.alignRcdH);

  const naturalRowHeights = rowAlignRcdHeights.map((alignRcdH) =>
    rowCellPaddingT + alignRcdH + rowCellPaddingB
  );
  const maxY = firstCellY +
    sum(
      naturalRowHeights.map((h, index) =>
        h +
        (index === naturalRowHeights.length - 1
          ? s.borderWidth
          : s.gridLineWidth)
      ),
    );
  const finalContentH = maxY - bodyRcd.y();

  // Only body rows stretch to fill available height; col-group/col headers
  // always render at their natural (ideal) height, mirroring how row headers
  // stay a constant width horizontally while cell columns absorb the slack.
  const rowExtraPaddings = shareRowSpace(
    naturalRowHeights,
    bodyRcd.h() - finalContentH,
  );

  const colGroupHeaderStrip: TableRowStrip | undefined = hasColGroupHeaders
    ? {
      y: colGroupHeadersInnerY,
      h: colGroupHeaderMaxHeight + s.colHeaderPadding.pt() +
        s.colHeaderPadding.pb(),
      alignRcdY: colGroupHeadersInnerY + s.colHeaderPadding.pt(),
      alignRcdH: colGroupHeaderMaxHeight,
    }
    : undefined;
  const colHeaderStrip: TableRowStrip | undefined = hasColHeaders
    ? {
      y: colHeadersInnerY,
      h: colHeaderMaxHeight + s.colHeaderPadding.pt() +
        s.colHeaderPadding.pb(),
      alignRcdY: colHeadersInnerY + s.colHeaderPadding.pt(),
      alignRcdH: colHeaderMaxHeight,
    }
    : undefined;
  // The header border beside the row headers lies past the strip, as the one
  // under the column headers lies past theirs.
  const rowHeaderStrip: TableColStrip | undefined = hasRowHeaders
    ? {
      x: rowHeadersInnerX,
      w: s.rowHeaderPadding.totalPx() + rowHeaderMaxWidth,
    }
    : undefined;
  const rowStrips: TableRowStrip[] = [];
  let rowY = firstCellY;
  rowAlignRcdHeights.forEach((alignRcdH, i) => {
    const extraPadding = rowExtraPaddings[i];
    const h = rowCellPaddingT + extraPadding / 2 + alignRcdH +
      extraPadding / 2 + rowCellPaddingB;
    rowStrips.push({
      y: rowY,
      h,
      alignRcdY: rowY + rowCellPaddingT + extraPadding / 2,
      alignRcdH,
    });
    rowY += h + s.gridLineWidth;
  });

  const measuredInfo: TableMeasuredInfo = {
    bodyRcd,
    finalContentH,
    minComfortableWidth,
    membersAlong: {
      ...(colMinWidths === undefined ||
          besideCols + colsTotalWidth < widthAtLeast
        ? {}
        : {
          width: {
            extents: colMinWidths,
            between: s.gridLineWidth,
            beside: besideCols,
            atLeast: widthAtLeast,
          },
        }),
      // A row group's header row is the group's header, not one of its rows,
      // so it takes its height beside the rows.
      height: {
        extents: naturalRowHeights.filter((_, i) =>
          rowHeaderInfos[i].index !== "group-header"
        ),
        between: s.gridLineWidth,
        beside: firstCellY - bodyRcd.y() + s.borderWidth +
          extraHeightDueToSurrounds +
          sum(
            naturalRowHeights.flatMap((h, i) =>
              rowHeaderInfos[i].index === "group-header"
                ? [h + s.gridLineWidth]
                : []
            ),
          ),
        atLeast: 0,
      },
    },
    hasRowGroupHeaders,
    colGroupHeaderInfos,
    colHeaderInfos,
    measuredRows,
    colGroupHeaderStrip,
    colHeaderStrip,
    rowHeaderStrip,
    rowStrips,
    colStrips,
    colGroupStrips,
  };

  const surroundsPrimitives = generateSurroundsPrimitives(measuredSurrounds);

  const mTable: Omit<MeasuredTable, "fitReport" | "floorOverflowCauses"> = {
    inputs,
    bounds: rcdWithSurrounds,
    measuredInfo,
    measuredSurrounds,
    extraHeightDueToSurrounds,
    primitives: [],
    transformedData: d,
    customFigureStyle,
    mergedStyle,
    columnMinMax,
  };

  const tablePrimitives = generateTablePrimitives(mTable);
  mTable.primitives = [...surroundsPrimitives, ...tablePrimitives];

  return mTable;
}

// Header items per row/column INDEX. The three cell-measuring passes address
// rows by index and columns by their enclosing group, so the lookups are
// built once from the same source the headers themselves come from — one
// DimensionMember per header, not one per cell.
export function buildRowMemberLookups(
  rowGroups: LaidOutRowGroup[],
): {
  rowMembers: (DimensionMember | undefined)[];
  rowGroupMembers: (DimensionMember | undefined)[];
} {
  const rowMembers: (DimensionMember | undefined)[] = [];
  const rowGroupMembers: (DimensionMember | undefined)[] = [];
  for (const rowGroup of rowGroups) {
    const groupMember = toDimensionMember(rowGroup.id, rowGroup.label);
    for (const row of rowGroup.rows) {
      rowMembers[row.index] = toDimensionMember(row.id, row.label);
      rowGroupMembers[row.index] = groupMember;
    }
  }
  return { rowMembers, rowGroupMembers };
}

export function buildColGroupMembersByColIndex(
  colGroups: LaidOutColGroup[],
): (DimensionMember | undefined)[] {
  const byCol: (DimensionMember | undefined)[] = [];
  for (const colGroup of colGroups) {
    const member = toDimensionMember(colGroup.id, colGroup.label);
    for (const col of colGroup.cols) {
      byCol[col.index] = member;
    }
  }
  return byCol;
}

export function createPerScaleMeasureCache(): PerScaleMeasureCache {
  return { minWordWidths: new Map(), naturalWidths: new Map() };
}

type PerColumnMinWordWidths = {
  minColWidthByIndex: Map<number, number>;
  // Widest word per col-group label, in col group order (0 when unlabelled):
  // a label wraps within its own group's columns.
  groupLabelWidestWordByGroup: number[];
};

// Small minimum so a near-empty "auto" column doesn't collapse to ~0 next to
// a wide sibling; a DU value, scaled by fitScale like any other authored
// size. Cap mirrors the existing 50%-of-content-width precedent already used
// for row headers (see maxPossibleRowHeader above) — keeps one outlier cell
// (e.g. a long URL) from starving its siblings down to nothing.
const MIN_AUTO_COLUMN_WIDTH_FLOOR_DU = 20;
const MAX_AUTO_COLUMN_WIDTH_FRACTION = 0.5;

// Each row's share of the space the body has beyond its rows' heights, or
// lacks: a surplus is shared evenly; a shortfall in proportion to each row's
// height, as flex-shrink shares it, so that no row's height falls below 0 and
// the rows end at the body's bottom wherever its headers leave them room.
function shareRowSpace(rowHeights: number[], extraSpace: number): number[] {
  if (extraSpace >= 0) {
    return rowHeights.map(() => extraSpace / rowHeights.length);
  }
  const total = sum(rowHeights);
  const shrink = total > 0 ? Math.min(1, -extraSpace / total) : 0;
  return rowHeights.map((h) => -h * shrink);
}

// One cell-info builder for the cells measureTable draws and the passes that
// measure their word and natural widths, so a column is sized by the strings
// it draws.
export function buildTableCellInfo(
  value: string | number,
  i_row: number,
  i_col: number,
  nRows: number,
  nCols: number,
  rowMember: DimensionMember | undefined,
  colMember: DimensionMember | undefined,
  rowGroupMember: DimensionMember | undefined,
  colGroupMember: DimensionMember | undefined,
  columnMinMax: Map<number, ValueRange>,
  nMatrix: (number | undefined)[][] | undefined,
): TableCellInfo {
  const valueAsNumber = Number(value);
  const mm = columnMinMax.get(i_col);
  return {
    value,
    valueAsNumber: isNaN(valueAsNumber) ? undefined : valueAsNumber,
    valueMin: mm?.valueMin ?? 0,
    valueMax: mm?.valueMax ?? 0,
    i_row,
    i_col,
    nRows,
    nCols,
    rowMember,
    colMember,
    rowGroupMember,
    colGroupMember,
    sampleN: normalizeN(nMatrix?.[i_row]?.[i_col]),
  };
}

export function computeColumnMinMax(
  aoa: (string | number)[][],
  nRows: number,
  colIndices: number[],
  excludedRowIndices: Set<number>,
): Map<number, ValueRange> {
  const result = new Map<number, ValueRange>();
  for (const colIdx of colIndices) {
    let min = 0;
    let max = 0;
    let hasNumeric = false;
    for (let r = 0; r < nRows; r++) {
      if (excludedRowIndices.has(r)) {
        continue;
      }
      const value = aoa[r][colIdx];
      const num = Number(value);
      if (!isNaN(num)) {
        if (!hasNumeric) {
          min = num;
          max = num;
          hasNumeric = true;
        } else {
          if (num < min) min = num;
          if (num > max) max = num;
        }
      }
    }
    result.set(colIdx, { valueMin: min, valueMax: max });
  }
  return result;
}

export function resolveFormattedCellString(
  cellInfo: TableCellInfo,
  textFormatter: TableCellInfoFunc<string> | "none",
): string | undefined {
  if (textFormatter === "none" || cellInfo.valueAsNumber === undefined) {
    return undefined;
  }
  return textFormatter(cellInfo) ?? "";
}

// Resolves the authored columnWidths array to exactly nCols entries: numbers
// are scaled by fitScale (DU, like every other authored size); missing
// trailing entries resolve to "auto"; entries beyond nCols are ignored.
function resolveColumnWidthEntries(
  columnWidths: (number | "auto")[],
  nCols: number,
  sf: number,
): (number | "auto")[] {
  const entries: (number | "auto")[] = [];
  for (let i = 0; i < nCols; i++) {
    const raw = columnWidths[i];
    if (typeof raw === "number") {
      if (!Number.isFinite(raw) || raw < 0) {
        throw new Error(
          `columnWidths[${i}] must be a finite non-negative number, got ${raw}`,
        );
      }
      entries.push(raw * sf);
    } else {
      entries.push("auto");
    }
  }
  return entries;
}

function getPerColumnMinWordWidthsCached(
  rc: RenderContext,
  d: TableDataTransformed,
  s: MergedTableStyle,
  nRows: number,
  nCols: number,
  columnMinMax: Map<number, ValueRange>,
  sf: number,
  cache: PerScaleMeasureCache | undefined,
): PerColumnMinWordWidths {
  const cached = cache?.minWordWidths.get(sf);
  if (cached) {
    return cached;
  }
  const result = computePerColumnMinWordWidths(
    rc,
    d,
    s,
    nRows,
    nCols,
    columnMinMax,
  );
  cache?.minWordWidths.set(sf, result);
  return result;
}

// Per-column legibility floor inputs: each column's widest word, of its
// header and of every cell's rendered string (the same `?? String(value)`
// fallback measureTable itself renders with), as the measurer breaks them,
// plus the widest word of each col-group label (spans multiple columns, so
// not attributable to one).
function computePerColumnMinWordWidths(
  rc: RenderContext,
  d: TableDataTransformed,
  s: MergedTableStyle,
  nRows: number,
  nCols: number,
  columnMinMax: Map<number, ValueRange>,
): PerColumnMinWordWidths {
  const colGroups = tableColGroups(d);
  const { rowMembers, rowGroupMembers } = buildRowMemberLookups(
    tableRowGroups(d),
  );
  const colGroupMembers = buildColGroupMembersByColIndex(colGroups);

  const groupLabelWidestWordByGroup: number[] = [];
  const minColWidthByIndex = new Map<number, number>();
  // All cell values share s.text.cells, so one memo is valid for the whole
  // pass, and real tables repeat their strings heavily.
  const cellWidestWordByText = new Map<string, number>();
  for (const colGroup of colGroups) {
    const groupLabelWidestWord = measureWidestWord(
      rc,
      colGroup.label,
      s.text.colGroupHeaders,
    );
    groupLabelWidestWordByGroup.push(groupLabelWidestWord);
    for (const col of colGroup.cols) {
      // A header that will render rotated claims vertical space, not column
      // width (same reasoning as measureNaturalColumnWidths; the "auto"
      // rotation case is decided from the very widths being computed, so it
      // stays measured).
      let colMinWidth = s.verticalColHeaders === "always"
        ? 0
        : measureWidestWord(rc, col.label, s.text.colHeaders);
      for (let i_row = 0; i_row < nRows; i_row++) {
        const value = d.aoa[i_row][col.index];
        const cellInfo = buildTableCellInfo(
          value,
          i_row,
          col.index,
          nRows,
          nCols,
          rowMembers[i_row],
          toDimensionMember(col.id, col.label),
          rowGroupMembers[i_row],
          colGroupMembers[col.index],
          columnMinMax,
          d.nMatrix,
        );
        const valueStr =
          resolveFormattedCellString(cellInfo, s.tableCells.textFormatter) ??
            String(cellInfo.value);
        let cellWidestWord = cellWidestWordByText.get(valueStr);
        if (cellWidestWord === undefined) {
          cellWidestWord = measureWidestWord(rc, valueStr, s.text.cells);
          cellWidestWordByText.set(valueStr, cellWidestWord);
        }
        colMinWidth = Math.max(colMinWidth, cellWidestWord);
      }
      minColWidthByIndex.set(col.index, colMinWidth);
    }
  }
  return { minColWidthByIndex, groupLabelWidestWordByGroup };
}

// The distribution's per-column minimum for an "auto" column: its legibility
// floor (padding + widest word) or the small absolute floor, whichever is
// larger.
function getAutoColumnMinWidth(
  widestWord: number,
  perColumnPadding: number,
  sf: number,
): number {
  return Math.max(
    MIN_AUTO_COLUMN_WIDTH_FLOOR_DU * sf,
    perColumnPadding + widestWord,
  );
}

// A group's label wraps across its columns and the grid lines between them,
// inside the header's padding.
function minColGroupColsWidth(
  labelWidestWord: number,
  nColsInGroup: number,
  s: MergedTableStyle,
): number {
  return labelWidestWord > 0 && nColsInGroup > 0
    ? s.colHeaderPadding.totalPx() + labelWidestWord -
      (nColsInGroup - 1) * s.gridLineWidth
    : 0;
}

// The complete per-auto-column minimums, INCLUDING group-label reservations:
// each labelled col-group's columns must together hold its label
// (minColGroupColsWidth), so any deficit is split equally among the group's
// auto columns. Fixed columns are authored and exempt: in a table with an
// auto column, a group with no auto column keeps its authored widths, where
// all-fixed columns stretch, and a too-wide label overflows, same as any
// fixed-width content.
function computeAutoColumnMins(
  d: TableDataTransformed,
  s: MergedTableStyle,
  entries: (number | "auto")[],
  minWordWidths: PerColumnMinWordWidths,
  perColumnPadding: number,
  sf: number,
): Map<number, number> {
  const mins = new Map<number, number>();
  let pos = 0;
  tableColGroups(d).forEach((colGroup, iGroup) => {
    const groupAutoColIndices: number[] = [];
    let groupWidthSum = 0;
    for (const col of colGroup.cols) {
      const entry = entries[pos];
      pos++;
      if (typeof entry === "number") {
        groupWidthSum += entry;
      } else {
        const base = getAutoColumnMinWidth(
          minWordWidths.minColWidthByIndex.get(col.index) ?? 0,
          perColumnPadding,
          sf,
        );
        mins.set(col.index, base);
        groupAutoColIndices.push(col.index);
        groupWidthSum += base;
      }
    }
    if (groupAutoColIndices.length > 0) {
      const deficit = minColGroupColsWidth(
        minWordWidths.groupLabelWidestWordByGroup[iGroup],
        colGroup.cols.length,
        s,
      ) - groupWidthSum;
      if (deficit > 0) {
        const bump = deficit / groupAutoColIndices.length;
        for (const i_col of groupAutoColIndices) {
          mins.set(i_col, mins.get(i_col)! + bump);
        }
      }
    }
  });
  return mins;
}

// "equal"/undefined always divides evenly: a caller that never touches
// columnWidths is immune to any change in what "auto" means. Beside the
// widths, each branch returns the columns' term of the floor, the least its
// columns sum to with every minimum it honours, and each column's minimum in
// display order where those sum to that term, which they do not where a
// group's label stretches all-fixed columns past their authored widths: one
// function measures the word widths and resolves the per-column minimums for
// both, so the fit search and the distribution cannot disagree about what
// fits.
function resolveColumnWidths(
  rc: RenderContext,
  d: TableDataTransformed,
  s: MergedTableStyle,
  nRows: number,
  columnMinMax: Map<number, ValueRange>,
  columnWidths: TableInputs["columnWidths"],
  nCols: number,
  allColIndices: number[],
  colSpaceBetweenGridLines: number,
  fitScale: number | undefined,
  cache: PerScaleMeasureCache | undefined,
): {
  colInnerWidths: number[];
  colMinWidths: number[] | undefined;
  colsMinWidth: number;
} {
  const sf = fitScale ?? 1;
  const minWordWidths = getPerColumnMinWordWidthsCached(
    rc,
    d,
    s,
    nRows,
    nCols,
    columnMinMax,
    sf,
    cache,
  );
  const perColumnPadding = Math.max(
    s.cellPadding.totalPx(),
    s.colHeaderPadding.totalPx(),
  );

  if (columnWidths === undefined || columnWidths === "equal") {
    // Equal division gives every column the same width, so the table is only
    // comfortable when that width holds every column's widest word and every
    // column group's share of what its label needs.
    const minEqualColWidth = Math.max(
      perColumnPadding,
      ...allColIndices.map((i) =>
        perColumnPadding + (minWordWidths.minColWidthByIndex.get(i) ?? 0)
      ),
      ...tableColGroups(d).map((colGroup, iGroup) =>
        colGroup.cols.length === 0 ? 0 : minColGroupColsWidth(
          minWordWidths.groupLabelWidestWordByGroup[iGroup],
          colGroup.cols.length,
          s,
        ) / colGroup.cols.length
      ),
    );
    return {
      colInnerWidths: Array(nCols).fill(colSpaceBetweenGridLines / nCols),
      colMinWidths: Array(nCols).fill(minEqualColWidth),
      colsMinWidth: nCols * minEqualColWidth,
    };
  }

  const entries = resolveColumnWidthEntries(columnWidths, nCols, sf);

  // Authored entries are positional (final display order, per README), but
  // widths are consumed by col.index (colInnerWidths[col.index]) — map
  // explicitly through allColIndices, which is in display order. The
  // JSON/markdown transforms assign index = display position, but
  // hand-authored TableDataTransformed may not, and the authored width must
  // land on the DISPLAYED column, not whichever column happens to carry that
  // index.
  const fixedColIndices: number[] = [];
  const autoColIndices: number[] = [];
  const widths = new Array<number>(nCols);
  allColIndices.forEach((i_col, pos) => {
    const entry = entries[pos];
    if (typeof entry === "number") {
      widths[i_col] = entry;
      fixedColIndices.push(i_col);
    } else {
      autoColIndices.push(i_col);
    }
  });
  // A fixed column counts in the floor at its authored width: its content is
  // exempt, since the authored width and the text shrink together under
  // autofit, so no scale can make a too-narrow fixed column comfortable.
  const sumFixed = sum(fixedColIndices.map((i) => widths[i]));

  if (autoColIndices.length === 0) {
    // All-fixed columns stretch in proportion to their authored widths, so a
    // group's columns hold its label once all the columns hold its need
    // scaled by their sum over the group's.
    const colsMinWidth = Math.max(
      sumFixed,
      ...tableColGroups(d).map((colGroup, iGroup) => {
        const groupFixed = sum(colGroup.cols.map((col) => widths[col.index]));
        return groupFixed > 0
          ? minColGroupColsWidth(
            minWordWidths.groupLabelWidestWordByGroup[iGroup],
            colGroup.cols.length,
            s,
          ) * sumFixed / groupFixed
          : 0;
      }),
    );
    const colMinWidths = colsMinWidth > sumFixed
      ? undefined
      : fixedColIndices.map((i) => widths[i]);
    // No auto column to absorb slack: stretch fixed columns to fill a
    // shortfall (preserving their ratios), or leave them as-is on overflow
    // and let the existing shrink-to-fit autofit handle it.
    if (sumFixed > 0 && sumFixed < colSpaceBetweenGridLines) {
      const scale = colSpaceBetweenGridLines / sumFixed;
      fixedColIndices.forEach((i) => {
        widths[i] *= scale;
      });
    }
    return { colInnerWidths: widths, colMinWidths, colsMinWidth };
  }

  const minsByColIndex = computeAutoColumnMins(
    d,
    s,
    entries,
    minWordWidths,
    perColumnPadding,
    sf,
  );
  const colMinWidths = entries.map((entry, i) =>
    typeof entry === "number" ? entry : minsByColIndex.get(allColIndices[i])!
  );
  const colsMinWidth = sum(colMinWidths);

  // Natural widths are measured only when a column is "auto": they weight
  // its share of the surplus.
  const naturalWidths = cache?.naturalWidths.get(sf) ??
    measureNaturalColumnWidths(
      rc,
      d,
      s,
      nRows,
      nCols,
      columnMinMax,
    );
  cache?.naturalWidths.set(sf, naturalWidths);

  const minFloor = MIN_AUTO_COLUMN_WIDTH_FLOOR_DU * sf;
  const remaining = Math.max(0, colSpaceBetweenGridLines - sumFixed);

  // Every auto column is guaranteed its minimum FIRST (padding + widest
  // word, plus any group-label reservation), the minimums colsMinWidth sums,
  // so at a width the fit search calls comfortable every one is satisfiable
  // here. Only the surplus beyond the minimums is divided proportionally to
  // content — this is what keeps one column's huge natural width from
  // starving a sibling below its own unbreakable content.
  const mins = autoColIndices.map((i) => minsByColIndex.get(i)!);
  const sumMins = sum(mins);

  if (remaining < sumMins) {
    // Not enough space for every column's floor: the table is below its own,
    // which its width cause states, and the floors scale down
    // proportionally.
    const scale = sumMins > 0 ? remaining / sumMins : 0;
    autoColIndices.forEach((i, idx) => {
      widths[i] = mins[idx] * scale;
    });
    return { colInnerWidths: widths, colMinWidths, colsMinWidth };
  }

  const surplus = remaining - sumMins;
  const maxCap = MAX_AUTO_COLUMN_WIDTH_FRACTION * colSpaceBetweenGridLines;
  // The cap bounds a column's TOTAL width (min + extra), never below its own
  // minimum — legibility wins over fairness when they conflict.
  const headrooms = mins.map((m) => Math.max(maxCap, m) - m);
  const weights = autoColIndices.map((i) =>
    Math.max(naturalWidths[i], minFloor)
  );
  const extras = distributeWithCaps(weights, surplus, headrooms);
  autoColIndices.forEach((i, idx) => {
    widths[i] = mins[idx] + extras[idx];
  });
  return { colInnerWidths: widths, colMinWidths, colsMinWidth };
}

// Distributes `total` across `weights` proportionally, but never gives item i
// more than caps[i] UNLESS it's the only item left to absorb the remainder
// (capping it then would just waste space with no sibling to give it to).
// Each round locks ALL items whose round-start proportional share exceeds
// their cap (round-start budget/weight-sum for every comparison, so the
// outcome is order-independent), then re-distributes what's left among the
// rest. Converges in at most `weights.length` rounds. The locked caps of one
// round always sum to less than that round's budget (each was strictly below
// its item's share, and shares sum to the budget), so budget stays >= 0.
// Callers guarantee sum(caps) >= total for length >= 2 (see the cap/space
// arithmetic at the call site); the empty-pool branch is defense in depth.
function distributeWithCaps(
  weights: number[],
  total: number,
  caps: number[],
): number[] {
  const result = new Array<number>(weights.length).fill(0);
  const active = new Set<number>(weights.map((_, i) => i));
  let budget = total;

  while (active.size > 1) {
    const activeIndices = [...active];
    const activeWeightSum = sum(activeIndices.map((i) => weights[i]));
    const violators = activeIndices.filter(
      (i) => budget * (weights[i] / activeWeightSum) > caps[i],
    );
    if (violators.length === 0) {
      break;
    }
    for (const i of violators) {
      result[i] = caps[i];
      active.delete(i);
      budget -= caps[i];
    }
  }

  const remainingIndices = [...active];
  if (remainingIndices.length === 0) {
    // Shouldn't happen at the current call site (sum of caps covers the
    // total); if it ever does, spread the leftover over everyone by weight
    // rather than silently dropping space.
    const weightSum = sum(weights);
    weights.forEach((w, i) => {
      result[i] += budget * (w / weightSum);
    });
    return result;
  }
  const remainingWeightSum = sum(remainingIndices.map((i) => weights[i]));
  remainingIndices.forEach((i) => {
    result[i] = budget * (weights[i] / remainingWeightSum);
  });

  return result;
}

// Phase B: natural (unwrapped) content width per column — header label and
// every cell's rendered string, mirroring measureTable's own cellStr
// resolution so the "auto" width reflects what will actually render. Used as
// a proportional-distribution weight; never called unless at least one
// column is "auto".
function measureNaturalColumnWidths(
  rc: RenderContext,
  d: TableDataTransformed,
  s: MergedTableStyle,
  nRows: number,
  nCols: number,
  columnMinMax: Map<number, ValueRange>,
): number[] {
  const colGroups = tableColGroups(d);
  const { rowMembers, rowGroupMembers } = buildRowMemberLookups(
    tableRowGroups(d),
  );
  const colGroupMembers = buildColGroupMembersByColIndex(colGroups);

  const textFormatter = s.tableCells.textFormatter;
  const naturalWidths = new Array<number>(nCols).fill(0);

  for (const colGroup of colGroups) {
    for (const col of colGroup.cols) {
      // Headers that will render rotated don't claim horizontal width, so
      // they must not inflate the column's natural-width weight. Only the
      // unconditional case is knowable here — "auto" rotation is decided
      // later from the very widths being computed, so it stays measured.
      let width = s.verticalColHeaders === "always"
        ? 0
        : rc.mText(col.label, s.text.colHeaders, Infinity).dims.w();

      for (let i_row = 0; i_row < nRows; i_row++) {
        const value = d.aoa[i_row][col.index];
        const cellInfo = buildTableCellInfo(
          value,
          i_row,
          col.index,
          nRows,
          nCols,
          rowMembers[i_row],
          toDimensionMember(col.id, col.label),
          rowGroupMembers[i_row],
          colGroupMembers[col.index],
          columnMinMax,
          d.nMatrix,
        );
        const cellStr = resolveFormattedCellString(cellInfo, textFormatter) ??
          String(cellInfo.value);
        width = Math.max(
          width,
          rc.mText(cellStr, s.text.cells, Infinity).dims.w(),
        );
      }

      naturalWidths[col.index] = width;
    }
  }

  return naturalWidths;
}
