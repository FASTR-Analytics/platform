// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  buildItem,
  Coordinates,
  hitIdentity,
  itemCoordinate,
  type Primitive,
  RectCoordsDims,
  toDimensionMember,
  withPaintedBounds,
  Z_INDEX,
} from "../deps.ts";
import { tableColGroups, tableRowGroups } from "../types.ts";
import {
  buildColGroupMembersByColIndex,
  buildRowMemberLookups,
} from "./measure_table.ts";
import type { MeasuredTableLayout } from "./measure_table.ts";

export function generateTablePrimitives(
  layout: MeasuredTableLayout,
): Primitive[] {
  const primitives: Primitive[] = [];
  const s = layout.mergedStyle;
  const d = layout.transformedData;
  const m = layout.measuredInfo;
  const colGroups = tableColGroups(d);
  const { rowGroupMembers } = buildRowMemberLookups(tableRowGroups(d));
  const colGroupMembers = buildColGroupMembersByColIndex(colGroups);

  //////////////////////////////////////////
  //                                      //
  //    A. Col group header primitives    //
  //                                      //
  //////////////////////////////////////////

  const colGroupHeaderStrip = m.colGroupHeaderStrip;
  if (colGroupHeaderStrip) {
    m.colGroupHeaderInfos.forEach((cghi, i_colGroup) => {
      const { x, w } = m.colGroupStrips[i_colGroup];
      const colGroupContentWidth = w - s.colHeaderPadding.totalPx();

      const text = cghi.mText === undefined ? {} : {
        mText: cghi.mText,
        position: new Coordinates([
          x + s.colHeaderPadding.pl() + colGroupContentWidth / 2,
          colGroupHeaderStrip.alignRcdY +
          (colGroupHeaderStrip.alignRcdH - cghi.mText.dims.h()),
        ]),
      };

      const member = toDimensionMember(
        colGroups[i_colGroup].id,
        colGroups[i_colGroup].label,
      );
      const rcd = new RectCoordsDims({
        x,
        y: colGroupHeaderStrip.y,
        w,
        h: colGroupHeaderStrip.h,
      });
      primitives.push(withPaintedBounds({
        type: "table-col-header",
        key: `table-col-group-header-${i_colGroup}`,
        ...hitIdentity(
          buildItem([itemCoordinate(d.cols?.groupDimension, member)]),
          "header",
          rcd,
        ),
        rcd,
        zIndex: Z_INDEX.TABLE_HEADER_BG,
        meta: {
          i_col: undefined,
          label: colGroups[i_colGroup].label ?? "",
          isGroupHeader: true,
          i_colGroup,
          member,
        },
        backgroundColor: cghi.headerStyle.backgroundColor,
        ...text,
        alignH: "center",
        alignV: "top",
      }));
    });
  }

  //////////////////////////////////
  //                              //
  //    B. Col header primitives  //
  //                              //
  //////////////////////////////////

  const colHeaderStrip = m.colHeaderStrip;
  if (colHeaderStrip) {
    m.colHeaderInfos.forEach((chi) => {
      const { x, w } = m.colStrips[chi.index];
      const colHeaderContentWidth = w - s.colHeaderPadding.totalPx();

      const text = chi.mText === undefined
        ? { alignH: "center" as const, alignV: "top" as const }
        : chi.mText.rotation !== "horizontal"
        // Rotated headers keep forced placement — alignment of
        // sideways-rendered text is not supported.
        ? {
          mText: chi.mText,
          position: new Coordinates([
            x + s.colHeaderPadding.pl() + colHeaderContentWidth / 2,
            colHeaderStrip.alignRcdY + colHeaderStrip.alignRcdH,
          ]),
          alignH: "center" as const,
          alignV: "bottom" as const,
        }
        : {
          mText: chi.mText,
          alignRcd: new RectCoordsDims({
            x: x + s.colHeaderPadding.pl(),
            y: colHeaderStrip.alignRcdY,
            w: colHeaderContentWidth,
            h: colHeaderStrip.alignRcdH,
          }),
          alignH: chi.headerStyle.alignH,
          alignV: chi.headerStyle.alignV,
        };

      const member = toDimensionMember(chi.id, chi.label);
      const rcd = new RectCoordsDims({
        x,
        y: colHeaderStrip.y,
        w,
        h: colHeaderStrip.h,
      });
      primitives.push(withPaintedBounds({
        type: "table-col-header",
        key: `table-col-header-${chi.index}`,
        ...hitIdentity(
          buildItem([
            itemCoordinate(d.cols?.dimension, member),
            itemCoordinate(
              d.cols?.groupDimension,
              colGroupMembers[chi.index],
            ),
          ]),
          "header",
          rcd,
        ),
        rcd,
        zIndex: Z_INDEX.TABLE_HEADER_BG,
        meta: {
          i_col: chi.index,
          // "\n" keeps multi-line (wrapped or formatter-produced) labels
          // faithful — the column group header's and the row header's
          // meta.label carry the raw resolved label, so the item's member
          // must not diverge.
          label: chi.mText?.lines.map((l) => l.text).join("\n") ?? "",
          isGroupHeader: false,
          member,
        },
        backgroundColor: chi.headerStyle.backgroundColor,
        ...text,
      }));
    });
  }

  /////////////////////////////////////////////
  //                                         //
  //    C. Row header and cell primitives    //
  //                                         //
  /////////////////////////////////////////////

  const rowHeaderStrip = m.rowHeaderStrip;
  let groupHeaderSeqIdx = 0;

  m.measuredRows.forEach((mr, i_rowStrip) => {
    const rhi = mr.rowHeaderInfo;
    const rowStrip = m.rowStrips[i_rowStrip];

    if (rowHeaderStrip && rhi.mText) {
      const isGroupHeader = rhi.index === "group-header";
      const indent = m.hasRowGroupHeaders && !isGroupHeader
        ? s.rowHeaderIndentIfRowGroups
        : 0;

      const key = isGroupHeader
        ? `table-row-group-header-${groupHeaderSeqIdx}`
        : `table-row-header-${rhi.index}`;

      const member = toDimensionMember(rhi.id, rhi.label);
      const rcd = new RectCoordsDims({
        x: rowHeaderStrip.x,
        y: rowStrip.y,
        w: rowHeaderStrip.w,
        h: rowStrip.h,
      });
      const alignX = rowHeaderStrip.x + s.rowHeaderPadding.pl() + indent;
      primitives.push(withPaintedBounds({
        type: "table-row-header",
        key,
        ...hitIdentity(
          buildItem(
            rhi.index === "group-header"
              ? [itemCoordinate(d.rows?.groupDimension, member)]
              : [
                itemCoordinate(d.rows?.dimension, member),
                itemCoordinate(
                  d.rows?.groupDimension,
                  rowGroupMembers[rhi.index],
                ),
              ],
          ),
          "header",
          rcd,
        ),
        rcd,
        zIndex: Z_INDEX.TABLE_TEXT,
        meta: {
          i_row: rhi.index,
          label: rhi.label ?? "",
          isGroupHeader,
          member,
        },
        backgroundColor: rhi.headerStyle.backgroundColor,
        mText: rhi.mText,
        alignRcd: new RectCoordsDims({
          x: alignX,
          y: rowStrip.alignRcdY,
          w: rowHeaderStrip.x + rowHeaderStrip.w - s.rowHeaderPadding.pr() -
            alignX,
          h: rowStrip.alignRcdH,
        }),
        alignH: rhi.headerStyle.alignH,
        alignV: rhi.headerStyle.alignV,
      }));
    }

    if (rhi.index === "group-header") {
      groupHeaderSeqIdx++;
    }

    if (rhi.index !== "group-header") {
      mr.cells.forEach((cell) => {
        const ci = cell.cellInfo;
        const { x, w } = m.colStrips[ci.i_col];
        const rcd = new RectCoordsDims({
          x,
          y: rowStrip.y,
          w,
          h: rowStrip.h,
        });
        primitives.push(withPaintedBounds({
          type: "table-cell",
          key: `table-cell-${ci.i_row}-${ci.i_col}`,
          ...hitIdentity(
            buildItem([
              itemCoordinate(d.rows?.dimension, ci.rowMember),
              itemCoordinate(d.rows?.groupDimension, ci.rowGroupMember),
              itemCoordinate(d.cols?.dimension, ci.colMember),
              itemCoordinate(d.cols?.groupDimension, ci.colGroupMember),
            ]),
            "body",
            rcd,
          ),
          rcd,
          zIndex: Z_INDEX.TABLE_CELL_BG,
          meta: {
            i_row: ci.i_row,
            i_col: ci.i_col,
            rowMember: ci.rowMember,
            colMember: ci.colMember,
            rowGroupMember: ci.rowGroupMember,
            colGroupMember: ci.colGroupMember,
          },
          annotationGroup: cell.cellStyle.annotationGroup,
          annotationBounds: cell.cellStyle.annotationGroup ? rcd : undefined,
          backgroundColor: cell.cellStyle.backgroundColor,
          mText: cell.mText,
          alignRcd: new RectCoordsDims({
            x: x + s.cellPadding.pl(),
            y: rowStrip.alignRcdY,
            w: w - s.cellPadding.pl() - s.cellPadding.pr(),
            h: rowStrip.alignRcdH,
          }),
          alignH: cell.cellStyle.alignH,
          alignV: cell.cellStyle.alignV,
        }));
      });
    }
  });

  ///////////////////////////////
  //                           //
  //    D. Line primitives     //
  //                           //
  ///////////////////////////////

  const borderHLines: { y: number; x1: number; x2: number }[] = [];
  const borderVLines: { x: number; y1: number; y2: number }[] = [];
  const gridHLines: { y: number; x1: number; x2: number }[] = [];
  const gridVLines: { x: number; y1: number; y2: number }[] = [];
  const headerBorderHLines: { y: number; x1: number; x2: number }[] = [];
  const headerBorderVLines: { x: number; y1: number; y2: number }[] = [];

  const cX1 = m.bodyRcd.x();
  const cX2 = m.bodyRcd.rightX();
  const cY1 = m.bodyRcd.y();
  const cY2 = m.bodyRcd.bottomY();

  // Border: top, bottom, left, right
  borderHLines.push({
    y: cY1 + s.borderWidth / 2,
    x1: cX1,
    x2: cX2,
  });
  borderVLines.push({
    x: cX1 + s.borderWidth / 2,
    y1: cY1,
    y2: cY2,
  });

  // Vertical grid lines (inner) and right border. A line between two columns
  // of one group starts below the group's header.
  const colGroupGridLineTopY = colGroupHeaderStrip
    ? colGroupHeaderStrip.y + colGroupHeaderStrip.h
    : cY1 + s.borderWidth;
  const displayCols = colGroups.flatMap((colGroup) =>
    colGroup.cols.map((col, i_col) => ({
      col,
      isLastInGroup: i_col === colGroup.cols.length - 1,
    }))
  );
  displayCols.forEach(({ col, isLastInGroup }, pos) => {
    const { x, w } = m.colStrips[col.index];
    if (pos === displayCols.length - 1) {
      borderVLines.push({
        x: x + w + s.borderWidth / 2,
        y1: cY1,
        y2: cY2,
      });
    } else {
      gridVLines.push({
        x: x + w + s.gridLineWidth / 2,
        y1: isLastInGroup ? cY1 : colGroupGridLineTopY,
        y2: cY2,
      });
    }
  });

  // Col group header axis line (horizontal grid line)
  if (colGroupHeaderStrip) {
    gridHLines.push({
      y: colGroupHeaderStrip.y + colGroupHeaderStrip.h + s.gridLineWidth / 2,
      x1: cX1,
      x2: cX2,
    });
  }

  // Horizontal grid lines (inner) and bottom border
  m.rowStrips.forEach(({ y, h }, i_rowStrip) => {
    if (i_rowStrip === m.rowStrips.length - 1) {
      borderHLines.push({
        y: y + h + s.borderWidth / 2,
        x1: cX1,
        x2: cX2,
      });
    } else {
      gridHLines.push({
        y: y + h + s.gridLineWidth / 2,
        x1: cX1,
        x2: cX2,
      });
    }
  });

  // Header axis lines
  if (rowHeaderStrip) {
    headerBorderVLines.push({
      x: rowHeaderStrip.x + rowHeaderStrip.w + s.headerBorderWidth / 2,
      y1: cY1,
      y2: cY2,
    });
  }
  if (colHeaderStrip) {
    headerBorderHLines.push({
      y: colHeaderStrip.y + colHeaderStrip.h + s.headerBorderWidth / 2,
      x1: cX1,
      x2: cX2,
    });
  }

  // Emit line primitives
  primitives.push(withPaintedBounds({
    type: "table-border",
    key: "table-border",
    zIndex: Z_INDEX.TABLE_BORDER,
    meta: {} as Record<PropertyKey, never>,
    horizontalLines: borderHLines,
    verticalLines: borderVLines,
    style: {
      strokeColor: s.borderColor,
      strokeWidth: s.borderWidth,
    },
  }));

  primitives.push(withPaintedBounds({
    type: "table-grid",
    key: "table-grid",
    zIndex: Z_INDEX.TABLE_GRID_LINE,
    meta: {} as Record<PropertyKey, never>,
    horizontalLines: gridHLines,
    verticalLines: gridVLines,
    style: {
      strokeColor: s.gridLineColor,
      strokeWidth: s.gridLineWidth,
    },
  }));

  if (headerBorderHLines.length > 0 || headerBorderVLines.length > 0) {
    primitives.push(withPaintedBounds({
      type: "table-header-border",
      key: "table-header-border",
      zIndex: Z_INDEX.TABLE_HEADER_AXIS,
      meta: {} as Record<PropertyKey, never>,
      horizontalLines: headerBorderHLines,
      verticalLines: headerBorderVLines,
      style: {
        strokeColor: s.headerBorderColor,
        strokeWidth: s.headerBorderWidth,
      },
    }));
  }

  return primitives;
}
