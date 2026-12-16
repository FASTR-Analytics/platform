// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import "./_4_key_coverage.ts";
import type { MergedSurroundsStyle } from "./_3_merged_style_return_types.ts";
import {
  type DefaultFigureStyle,
  getDefaultFigureStyle,
} from "./_1_default_figure_style.ts";
import {
  type CustomFigureStyleOptions,
  getGlobalFigureStyle,
} from "./_2_custom_figure_style_options.ts";
import type {
  LabelCollisionConfig,
  MergedChartOHStyle,
  MergedChartOVStyle,
  MergedChartStyleBase,
  MergedContentStyle,
  MergedDiagramStyle,
  MergedGridStyle,
  MergedIdealHeightStyle,
  MergedLegendStyle,
  MergedMapStyle,
  MergedPaneStyle,
  MergedPieStyle,
  MergedSankeyStyle,
  MergedScaleLegendStyle,
  MergedScatterStyle,
  MergedTableStyle,
  MergedTimeseriesStyle,
  MergedXPeriodAxisStyle,
  MergedXTextAxisStyle,
  MergedXValueAxisStyle,
  MergedYTextAxisStyle,
  MergedYValueAxisStyle,
} from "./_3_merged_style_return_types.ts";
import {
  type FontInfo,
  getBaseText,
  getBaseTextInfo,
  getColor,
  getFontsToRegister,
  getTextInfo,
  m,
  ms,
  msOrNone,
  msPadding,
  type TextInfo,
} from "./deps.ts";
import {
  type FigureValuesColorFunc,
  getAreaStyleFunc,
  getBarStyleFunc,
  getCascadeArrowStyleFunc,
  getConnectorStyleFunc,
  getErrorBandStyleFunc,
  getErrorBarStyleFunc,
  getLineStyleFunc,
  getMapAreaStyleFunc,
  getPieSliceStyleFunc,
  getPointStyleFunc,
  getReferenceLineStyleFunc,
  getScatterPointStyleFunc,
  getTableCellStyleFunc,
  getTableColHeaderStyleFunc,
  getTableRowHeaderStyleFunc,
} from "./style_func_types.ts";
import { FIGURE_TEXT_STYLE_KEYS } from "./text_style_keys.ts";

export class CustomFigureStyle {
  private _d: DefaultFigureStyle;
  private _g: CustomFigureStyleOptions;
  private _c: CustomFigureStyleOptions;
  private _sf: number;
  private _sfSurrounds: number;
  private _baseText: TextInfo;
  private _baseTextSurrounds: TextInfo;

  // fitScale is the shrink-to-fit factor (default 1, set only by shrink-to-fit).
  // It is the only internal size multiplier; there is no `scale`.
  // Surrounds (title/subtitle/footnote text + padding) are pinned at full
  // size by default while the body still scales; set autofitSurrounds=true to
  // make them scale with the body. The legend always scales with the body.
  constructor(
    customStyle: CustomFigureStyleOptions | undefined,
    fitScale?: number,
    autofitSurrounds?: boolean,
  ) {
    this._d = getDefaultFigureStyle();
    this._g = getGlobalFigureStyle();
    this._c = customStyle ?? {};
    this._sf = fitScale ?? 1;
    this._sfSurrounds = autofitSurrounds === true ? this._sf : 1;
    this._baseText = getBaseTextInfo(
      this._c.text?.base,
      this._g.text?.base,
      getBaseText(),
      this._sf,
    );
    this._baseTextSurrounds = this._sfSurrounds === this._sf
      ? this._baseText
      : getBaseTextInfo(
        this._c.text?.base,
        this._g.text?.base,
        getBaseText(),
        this._sfSurrounds,
      );
  }

  get sf(): number {
    return this._sf;
  }

  get baseFontSize(): number {
    return this._baseText.fontSize;
  }

  getMergedSurroundsStyle(): MergedSurroundsStyle {
    const sf = this._sf;
    // Surrounds scale/base: pinned independently of the body when
    // autofitSurrounds is false; otherwise equal to sf. Applies to
    // title/subtitle/footnote text + their padding/gaps. NOT legendGap or
    // the legend, which ride the body scale.
    const sfSur = this._sfSurrounds;
    const c = this._c;
    const g = this._g;
    const d = this._d;
    const baseTextSur = this._baseTextSurrounds;
    return {
      text: {
        title: getTextInfo(c.text?.title, g.text?.title, baseTextSur),
        subtitle: getTextInfo(
          c.text?.subtitle,
          g.text?.subtitle,
          baseTextSur,
        ),
        footnote: getTextInfo(c.text?.footnote, g.text?.footnote, baseTextSur),
      },
      backgroundColor: getColor(
        m(
          c.surrounds?.backgroundColor,
          g.surrounds?.backgroundColor,
          d.surrounds.backgroundColor,
        ),
      ),
      padding: msPadding(
        sfSur,
        c.surrounds?.padding,
        g.surrounds?.padding,
        d.surrounds.padding,
      ),
      titleGap: ms(
        sfSur,
        c.surrounds?.titleGap,
        g.surrounds?.titleGap,
        d.surrounds.titleGap,
      ),
      subtitleTopPadding: ms(
        sfSur,
        c.surrounds?.subtitleTopPadding,
        g.surrounds?.subtitleTopPadding,
        d.surrounds.subtitleTopPadding,
      ),
      footnoteGap: ms(
        sfSur,
        c.surrounds?.footnoteGap,
        g.surrounds?.footnoteGap,
        d.surrounds.footnoteGap,
      ),
      legendGap: ms(
        sf,
        c.surrounds?.legendGap,
        g.surrounds?.legendGap,
        d.surrounds.legendGap,
      ),
      legendPosition: m(
        c.surrounds?.legendPosition,
        g.surrounds?.legendPosition,
        d.surrounds.legendPosition,
      ),
      titleAlignH: m(
        c.surrounds?.titleAlignH,
        g.surrounds?.titleAlignH,
        d.surrounds.titleAlignH,
      ),
      subtitleAlignH: m(
        c.surrounds?.subtitleAlignH,
        g.surrounds?.subtitleAlignH,
        d.surrounds.subtitleAlignH,
      ),
      footnoteAlignH: m(
        c.surrounds?.footnoteAlignH,
        g.surrounds?.footnoteAlignH,
        d.surrounds.footnoteAlignH,
      ),

      // Nested style objects
      legend: this.getMergedLegendStyle(),
    };
  }

  private getMergedLegendStyle(): MergedLegendStyle {
    const sf = this._sf;
    const c = this._c;
    const g = this._g;
    const d = this._d;
    const baseText = this._baseText;
    return {
      text: getTextInfo(c.text?.legend, g.text?.legend, baseText),
      seriesColorFunc: m(
        c.seriesColorFunc,
        g.seriesColorFunc,
        d.seriesColorFunc,
      ),
      maxLegendEntriesInOneColumn: m(
        c.legend?.maxLegendEntriesInOneColumn,
        g.legend?.maxLegendEntriesInOneColumn,
        d.legend.maxLegendEntriesInOneColumn,
      ),
      legendColorBoxWidth: ms(
        sf,
        c.legend?.legendColorBoxWidth,
        g.legend?.legendColorBoxWidth,
        d.legend.legendColorBoxWidth,
      ),
      legendEntryVerticalGap: ms(
        sf,
        c.legend?.legendEntryVerticalGap,
        g.legend?.legendEntryVerticalGap,
        d.legend.legendEntryVerticalGap,
      ),
      legendLabelGap: ms(
        sf,
        c.legend?.legendLabelGap,
        g.legend?.legendLabelGap,
        d.legend.legendLabelGap,
      ),
      legendPointRadius: ms(
        sf,
        c.legend?.legendPointRadius,
        g.legend?.legendPointRadius,
        d.legend.legendPointRadius,
      ),
      legendPointStrokeWidth: ms(
        sf,
        c.legend?.legendPointStrokeWidth,
        g.legend?.legendPointStrokeWidth,
        d.legend.legendPointStrokeWidth,
      ),
      legendLineStrokeWidth: ms(
        sf,
        c.legend?.legendLineStrokeWidth,
        g.legend?.legendLineStrokeWidth,
        d.legend.legendLineStrokeWidth,
      ),
      legendPointInnerColorStrategy: m(
        c.legend?.legendPointInnerColorStrategy,
        g.legend?.legendPointInnerColorStrategy,
        d.legend.legendPointInnerColorStrategy,
      ),
      reverseOrder: m(
        c.legend?.reverseOrder,
        g.legend?.reverseOrder,
        d.legend.reverseOrder,
      ),
      legendNoRender: m(
        c.legend?.legendNoRender,
        g.legend?.legendNoRender,
        d.legend.legendNoRender,
      ),
    };
  }

  getMergedScaleLegendStyle(): MergedScaleLegendStyle {
    const sf = this._sf;
    const c = this._c;
    const g = this._g;
    const d = this._d;
    const baseText = this._baseText;
    return {
      alreadyScaledValue: sf,
      text: getTextInfo(c.text?.legend, g.text?.legend, baseText),
      barHeight: ms(
        sf,
        c.scaleLegend?.barHeight,
        g.scaleLegend?.barHeight,
        d.scaleLegend.barHeight,
      ),
      tickLength: ms(
        sf,
        c.scaleLegend?.tickLength,
        g.scaleLegend?.tickLength,
        d.scaleLegend.tickLength,
      ),
      labelGap: ms(
        sf,
        c.scaleLegend?.labelGap,
        g.scaleLegend?.labelGap,
        d.scaleLegend.labelGap,
      ),
      blockGap: ms(
        sf,
        c.scaleLegend?.blockGap,
        g.scaleLegend?.blockGap,
        d.scaleLegend.blockGap,
      ),
      noDataGap: ms(
        sf,
        c.scaleLegend?.noDataGap,
        g.scaleLegend?.noDataGap,
        d.scaleLegend.noDataGap,
      ),
      noDataSwatchWidth: ms(
        sf,
        c.scaleLegend?.noDataSwatchWidth,
        g.scaleLegend?.noDataSwatchWidth,
        d.scaleLegend.noDataSwatchWidth,
      ),
      minBarWidth: ms(
        sf,
        c.scaleLegend?.minBarWidth,
        g.scaleLegend?.minBarWidth,
        d.scaleLegend.minBarWidth,
      ),
    };
  }

  getValuesColorFunc(): FigureValuesColorFunc {
    return m(
      this._c.valuesColorFunc,
      this._g.valuesColorFunc,
      this._d.valuesColorFunc,
    );
  }

  private getMergedChartStyleBase(): MergedChartStyleBase {
    const c = this._c;
    const g = this._g;
    const d = this._d;
    const sf = this._sf;
    const baseText = this._baseText;
    return {
      alreadyScaledValue: sf,
      text: {
        paneHeaders: getTextInfo(
          c.text?.paneHeaders,
          g.text?.paneHeaders,
          baseText,
        ),
        laneHeaders: getTextInfo(
          c.text?.laneHeaders,
          g.text?.laneHeaders,
          baseText,
        ),
        tierHeaders: getTextInfo(
          c.text?.tierHeaders,
          g.text?.tierHeaders,
          baseText,
        ),
        dataLabels: getTextInfo(
          c.text?.dataLabels,
          g.text?.dataLabels,
          baseText,
        ),
        subChartTexts: getTextInfo(
          c.text?.subChartTexts,
          g.text?.subChartTexts,
          baseText,
        ),
      },
      lanes: {
        hideHeaders: m(
          c.lanes?.hideHeaders,
          g.lanes?.hideHeaders,
          d.lanes.hideHeaders,
        ),
        paddingLeft: ms(
          sf,
          c.lanes?.paddingLeft,
          g.lanes?.paddingLeft,
          d.lanes.paddingLeft,
        ),
        paddingRight: ms(
          sf,
          c.lanes?.paddingRight,
          g.lanes?.paddingRight,
          d.lanes.paddingRight,
        ),
        gapX: ms(sf, c.lanes?.gapX, g.lanes?.gapX, d.lanes.gapX),
        headerAlignH: m(
          c.lanes?.headerAlignH,
          g.lanes?.headerAlignH,
          d.lanes.headerAlignH,
        ),
        headerGap: ms(
          sf,
          c.lanes?.headerGap,
          g.lanes?.headerGap,
          d.lanes.headerGap,
        ),
      },
      tiers: {
        hideHeaders: m(
          c.tiers?.hideHeaders,
          g.tiers?.hideHeaders,
          d.tiers.hideHeaders,
        ),
        paddingTop: ms(
          sf,
          c.tiers?.paddingTop,
          g.tiers?.paddingTop,
          d.tiers.paddingTop,
        ),
        paddingBottom: ms(
          sf,
          c.tiers?.paddingBottom,
          g.tiers?.paddingBottom,
          d.tiers.paddingBottom,
        ),
        gapY: ms(sf, c.tiers?.gapY, g.tiers?.gapY, d.tiers.gapY),
        maxHeaderWidthFractionOfPane: m(
          c.tiers?.maxHeaderWidthFractionOfPane,
          g.tiers?.maxHeaderWidthFractionOfPane,
          d.tiers.maxHeaderWidthFractionOfPane,
        ),
        headerAlignH: m(
          c.tiers?.headerAlignH,
          g.tiers?.headerAlignH,
          d.tiers.headerAlignH,
        ),
        headerAlignV: m(
          c.tiers?.headerAlignV,
          g.tiers?.headerAlignV,
          d.tiers.headerAlignV,
        ),
        headerPosition: m(
          c.tiers?.headerPosition,
          g.tiers?.headerPosition,
          d.tiers.headerPosition,
        ),
        headerGap: ms(
          sf,
          c.tiers?.headerGap,
          g.tiers?.headerGap,
          d.tiers.headerGap,
        ),
      },
      idealHeight: this.getMergedIdealHeightStyle(),
      content: this.getMergedContentStyle(),
      grid: this.getMergedGridStyle(),
      panes: this.getMergedPaneStyle(),
    };
  }

  private getMergedIdealHeightStyle(): MergedIdealHeightStyle {
    return {
      idealSubChartHeight: m(
        this._c.idealHeight?.idealSubChartHeight,
        this._g.idealHeight?.idealSubChartHeight,
        this._d.idealHeight.idealSubChartHeight,
      ),
      idealRowThickness: m(
        this._c.idealHeight?.idealRowThickness,
        this._g.idealHeight?.idealRowThickness,
        this._d.idealHeight.idealRowThickness,
      ),
      idealPieDiameter: m(
        this._c.idealHeight?.idealPieDiameter,
        this._g.idealHeight?.idealPieDiameter,
        this._d.idealHeight.idealPieDiameter,
      ),
    };
  }

  getMergedChartOVStyle(): MergedChartOVStyle {
    const yValueAxis = this.getMergedYValueAxisStyle();
    return {
      ...this.getMergedChartStyleBase(),
      yValueAxis,
      secondValueAxis: this.getMergedSecondValueAxisStyle(yValueAxis),
      xTextAxis: this.getMergedXTextAxisStyle(),
    };
  }

  getMergedChartOHStyle(): MergedChartOHStyle {
    const xValueAxis = this.getMergedXValueAxisStyle();
    return {
      ...this.getMergedChartStyleBase(),
      xValueAxis,
      secondValueAxis: this.getMergedSecondValueAxisStyle(xValueAxis),
      yTextAxis: this.getMergedYTextAxisStyle(),
    };
  }

  getMergedScatterStyle(): MergedScatterStyle {
    return {
      ...this.getMergedChartStyleBase(),
      xValueAxis: this.getMergedXValueAxisStyle(),
      yValueAxis: this.getMergedYValueAxisStyle(),
    };
  }

  getMergedTimeseriesStyle(): MergedTimeseriesStyle {
    const yValueAxis = this.getMergedYValueAxisStyle();
    return {
      ...this.getMergedChartStyleBase(),
      yValueAxis,
      secondValueAxis: this.getMergedSecondValueAxisStyle(yValueAxis),
      xPeriodAxis: this.getMergedXPeriodAxisStyle(),
    };
  }

  getMergedMapStyle(): MergedMapStyle {
    const c = this._c;
    const g = this._g;
    const d = this._d;
    const sf = this._sf;
    return {
      ...this.getMergedChartStyleBase(),
      map: {
        projection: m(c.map?.projection, g.map?.projection, d.map.projection),
        fit: m(c.map?.fit, g.map?.fit, d.map.fit),
        dataLabelMode: m(
          c.map?.dataLabelMode,
          g.map?.dataLabelMode,
          d.map.dataLabelMode,
        ),
        calloutMargin: ms(
          sf,
          c.map?.calloutMargin,
          g.map?.calloutMargin,
          d.map.calloutMargin,
        ),
        labelCollision: mergeLabelCollision(
          sf,
          c.map?.labelCollision,
          g.map?.labelCollision,
          d.map.labelCollision,
        ),
        // Placement policy: enums, ratios and angles are scale-invariant; only
        // the clearance floor is a length.
        outsideLabelPlacement: m(
          c.map?.outsideLabelPlacement,
          g.map?.outsideLabelPlacement,
          d.map.outsideLabelPlacement,
        ),
        labelClearanceFloor: ms(
          sf,
          c.map?.labelClearanceFloor,
          g.map?.labelClearanceFloor,
          d.map.labelClearanceFloor,
        ),
        labelAlignmentSwitchAngle: m(
          c.map?.labelAlignmentSwitchAngle,
          g.map?.labelAlignmentSwitchAngle,
          d.map.labelAlignmentSwitchAngle,
        ),
        maxLabelLines: m(
          c.map?.maxLabelLines,
          g.map?.maxLabelLines,
          d.map.maxLabelLines,
        ),
        insideFitFraction: m(
          c.map?.insideFitFraction,
          g.map?.insideFitFraction,
          d.map.insideFitFraction,
        ),
        labelWrapFraction: m(
          c.map?.labelWrapFraction,
          g.map?.labelWrapFraction,
          d.map.labelWrapFraction,
        ),
      },
    };
  }

  getMergedPieStyle(): MergedPieStyle {
    const c = this._c;
    const g = this._g;
    const d = this._d;
    const sf = this._sf;
    const baseText = this._baseText;
    return {
      ...this.getMergedChartStyleBase(),
      pie: {
        text: {
          indicatorHeaders: getTextInfo(
            c.text?.indicatorHeaders,
            g.text?.indicatorHeaders,
            baseText,
          ),
        },
        indicators: {
          hideHeaders: m(
            c.pie?.indicators?.hideHeaders,
            g.pie?.indicators?.hideHeaders,
            d.pie.indicators.hideHeaders,
          ),
          headerAlignH: m(
            c.pie?.indicators?.headerAlignH,
            g.pie?.indicators?.headerAlignH,
            d.pie.indicators.headerAlignH,
          ),
          headerGap: ms(
            sf,
            c.pie?.indicators?.headerGap,
            g.pie?.indicators?.headerGap,
            d.pie.indicators.headerGap,
          ),
          headerPosition: m(
            c.pie?.indicators?.headerPosition,
            g.pie?.indicators?.headerPosition,
            d.pie.indicators.headerPosition,
          ),
          gapX: ms(
            sf,
            c.pie?.indicators?.gapX,
            g.pie?.indicators?.gapX,
            d.pie.indicators.gapX,
          ),
          gapY: ms(
            sf,
            c.pie?.indicators?.gapY,
            g.pie?.indicators?.gapY,
            d.pie.indicators.gapY,
          ),
          nCols: m(
            c.pie?.indicators?.nCols,
            g.pie?.indicators?.nCols,
            d.pie.indicators.nCols,
          ),
        },
        // Ratios and angles are scale-invariant — only lengths take sf.
        innerRadiusRatio: m(
          c.pie?.innerRadiusRatio,
          g.pie?.innerRadiusRatio,
          d.pie.innerRadiusRatio,
        ),
        startAngle: m(c.pie?.startAngle, g.pie?.startAngle, d.pie.startAngle),
        sweepAngle: m(c.pie?.sweepAngle, g.pie?.sweepAngle, d.pie.sweepAngle),
        direction: m(c.pie?.direction, g.pie?.direction, d.pie.direction),
        sliceGap: ms(sf, c.pie?.sliceGap, g.pie?.sliceGap, d.pie.sliceGap),
        cornerRadius: ms(
          sf,
          c.pie?.cornerRadius,
          g.pie?.cornerRadius,
          d.pie.cornerRadius,
        ),
        labelMode: m(c.pie?.labelMode, g.pie?.labelMode, d.pie.labelMode),
        calloutMargin: ms(
          sf,
          c.pie?.calloutMargin,
          g.pie?.calloutMargin,
          d.pie.calloutMargin,
        ),
        centerLabel: m(
          c.pie?.centerLabel,
          g.pie?.centerLabel,
          d.pie.centerLabel,
        ),
        labelCollision: mergeLabelCollision(
          sf,
          c.pie?.labelCollision,
          g.pie?.labelCollision,
          d.pie.labelCollision,
        ),
        // Placement policy: enums, ratios and angles are scale-invariant; only
        // the clearance floor is a length.
        outsideLabelPlacement: m(
          c.pie?.outsideLabelPlacement,
          g.pie?.outsideLabelPlacement,
          d.pie.outsideLabelPlacement,
        ),
        labelClearanceFloor: ms(
          sf,
          c.pie?.labelClearanceFloor,
          g.pie?.labelClearanceFloor,
          d.pie.labelClearanceFloor,
        ),
        labelAlignmentSwitchAngle: m(
          c.pie?.labelAlignmentSwitchAngle,
          g.pie?.labelAlignmentSwitchAngle,
          d.pie.labelAlignmentSwitchAngle,
        ),
        maxLabelLines: m(
          c.pie?.maxLabelLines,
          g.pie?.maxLabelLines,
          d.pie.maxLabelLines,
        ),
        insideFitFraction: m(
          c.pie?.insideFitFraction,
          g.pie?.insideFitFraction,
          d.pie.insideFitFraction,
        ),
        labelWrapFraction: m(
          c.pie?.labelWrapFraction,
          g.pie?.labelWrapFraction,
          d.pie.labelWrapFraction,
        ),
        remainder: {
          mode: m(
            c.pie?.remainder?.mode,
            g.pie?.remainder?.mode,
            d.pie.remainder.mode,
          ),
          fillColor: m(
            c.pie?.remainder?.fillColor,
            g.pie?.remainder?.fillColor,
            d.pie.remainder.fillColor,
          ),
        },
      },
    };
  }

  getMergedTableStyle(): MergedTableStyle {
    const c = this._c;
    const g = this._g;
    const d = this._d;
    const sf = this._sf;
    const baseText = this._baseText;

    return {
      alreadyScaledValue: sf,
      text: {
        colHeaders: getTextInfo(
          c.text?.colHeaders,
          g.text?.colHeaders,
          baseText,
        ),
        colGroupHeaders: getTextInfo(
          c.text?.colGroupHeaders,
          g.text?.colGroupHeaders,
          baseText,
        ),
        rowHeaders: getTextInfo(
          c.text?.rowHeaders,
          g.text?.rowHeaders,
          baseText,
        ),
        rowGroupHeaders: getTextInfo(
          c.text?.rowGroupHeaders,
          g.text?.rowGroupHeaders,
          baseText,
        ),
        cells: getTextInfo(c.text?.cells, g.text?.cells, baseText),
      },
      rowHeaderIndentIfRowGroups: ms(
        sf,
        c.table?.rowHeaderIndentIfRowGroups,
        g.table?.rowHeaderIndentIfRowGroups,
        d.table.rowHeaderIndentIfRowGroups,
      ),
      verticalColHeaders: m(
        c.table?.verticalColHeaders,
        g.table?.verticalColHeaders,
        d.table.verticalColHeaders,
      ),
      maxHeightForVerticalColHeaders: ms(
        sf,
        c.table?.maxHeightForVerticalColHeaders,
        g.table?.maxHeightForVerticalColHeaders,
        d.table.maxHeightForVerticalColHeaders,
      ),
      tableCells: {
        getStyle: getTableCellStyleFunc(sf, c, g, d),
        textFormatter: m(
          c.content?.tableCells?.textFormatter,
          g.content?.tableCells?.textFormatter,
          d.content.tableCells.textFormatter,
        ),
      },
      tableRowHeaders: {
        getStyle: getTableRowHeaderStyleFunc(sf, c, g, d),
        textFormatter: m(
          c.content?.tableRowHeaders?.textFormatter,
          g.content?.tableRowHeaders?.textFormatter,
          d.content.tableRowHeaders.textFormatter,
        ),
      },
      tableColHeaders: {
        getStyle: getTableColHeaderStyleFunc(sf, c, g, d),
        textFormatter: m(
          c.content?.tableColHeaders?.textFormatter,
          g.content?.tableColHeaders?.textFormatter,
          d.content.tableColHeaders.textFormatter,
        ),
      },
      colHeaderPadding: msPadding(
        sf,
        c.table?.colHeaderPadding,
        g.table?.colHeaderPadding,
        d.table.colHeaderPadding,
      ),
      rowHeaderPadding: msPadding(
        sf,
        c.table?.rowHeaderPadding,
        g.table?.rowHeaderPadding,
        d.table.rowHeaderPadding,
      ),
      cellPadding: msPadding(
        sf,
        c.table?.cellPadding,
        g.table?.cellPadding,
        d.table.cellPadding,
      ),
      headerBorderWidth: ms(
        sf,
        c.table?.headerBorderWidth,
        g.table?.headerBorderWidth,
        d.table.headerBorderWidth,
      ),
      gridLineWidth: ms(
        sf,
        c.table?.gridLineWidth,
        g.table?.gridLineWidth,
        d.table.gridLineWidth,
      ),
      borderWidth: ms(
        sf,
        c.table?.borderWidth,
        g.table?.borderWidth,
        d.table.borderWidth,
      ),
      headerBorderColor: getColor(
        m(
          c.table?.headerBorderColor,
          g.table?.headerBorderColor,
          d.table.headerBorderColor,
        ),
      ),
      gridLineColor: getColor(
        m(
          c.table?.gridLineColor,
          g.table?.gridLineColor,
          d.table.gridLineColor,
        ),
      ),
      borderColor: getColor(
        m(c.table?.borderColor, g.table?.borderColor, d.table.borderColor),
      ),
    };
  }

  private getMergedYValueAxisStyle(): MergedYValueAxisStyle {
    const c = this._c;
    const g = this._g;
    const d = this._d;
    const sf = this._sf;
    const baseText = this._baseText;
    return {
      text: {
        yValueAxisTickLabels: getTextInfo(
          c.text?.yValueAxisTickLabels,
          g.text?.yValueAxisTickLabels,
          baseText,
        ),
        yValueAxisLabel: getTextInfo(
          c.text?.yValueAxisLabel,
          g.text?.yValueAxisLabel,
          baseText,
        ),
      },
      max: m(c.yValueAxis?.max, g.yValueAxis?.max, d.yValueAxis.max),
      min: m(c.yValueAxis?.min, g.yValueAxis?.min, d.yValueAxis.min),
      axisLabelGap: ms(
        sf,
        c.yValueAxis?.axisLabelGap,
        g.yValueAxis?.axisLabelGap,
        d.yValueAxis.axisLabelGap,
      ),
      tickLength: ms(
        sf,
        c.yValueAxis?.tickLength,
        g.yValueAxis?.tickLength,
        d.yValueAxis.tickLength,
      ),
      tickLabelGap: ms(
        sf,
        c.yValueAxis?.tickLabelGap,
        g.yValueAxis?.tickLabelGap,
        d.yValueAxis.tickLabelGap,
      ),
      tickLabelFormatter: m(
        c.yValueAxis?.tickLabelFormatter,
        g.yValueAxis?.tickLabelFormatter,
        d.yValueAxis.tickLabelFormatter,
      ),
      tickLabelAlignment: m(
        c.yValueAxis?.tickLabelAlignment,
        g.yValueAxis?.tickLabelAlignment,
        d.yValueAxis.tickLabelAlignment,
      ),
      maxOverhangClearanceFractionOfExtent: m(
        c.yValueAxis?.maxOverhangClearanceFractionOfExtent,
        g.yValueAxis?.maxOverhangClearanceFractionOfExtent,
        d.yValueAxis.maxOverhangClearanceFractionOfExtent,
      ),
      allowIndividualTierLimits: m(
        c.yValueAxis?.allowIndividualTierLimits,
        g.yValueAxis?.allowIndividualTierLimits,
        d.yValueAxis.allowIndividualTierLimits,
      ),
      exactAxisX: msOrNone(
        sf,
        c.yValueAxis?.exactAxisX,
        g.yValueAxis?.exactAxisX,
        d.yValueAxis.exactAxisX,
      ),
    };
  }

  // The second value axis is drawn as the first is: only its limits and its
  // tick label formatter, which depend on the series it measures, are its own.
  private getMergedSecondValueAxisStyle<
    T extends MergedYValueAxisStyle | MergedXValueAxisStyle,
  >(firstValueAxis: T): T {
    const c = this._c.secondValueAxis;
    const g = this._g.secondValueAxis;
    const d = this._d.secondValueAxis;
    return {
      ...firstValueAxis,
      max: m(c?.max, g?.max, d.max),
      min: m(c?.min, g?.min, d.min),
      tickLabelFormatter: m(
        c?.tickLabelFormatter,
        g?.tickLabelFormatter,
        d.tickLabelFormatter,
      ),
    };
  }

  private getMergedXTextAxisStyle(): MergedXTextAxisStyle {
    const sf = this._sf;
    const c = this._c;
    const g = this._g;
    const d = this._d;
    const baseText = this._baseText;
    return {
      text: {
        xTextAxisTickLabels: getTextInfo(
          c.text?.xTextAxisTickLabels,
          g.text?.xTextAxisTickLabels,
          baseText,
        ),
      },
      verticalTickLabels: m(
        c.xTextAxis?.verticalTickLabels,
        g.xTextAxis?.verticalTickLabels,
        d.xTextAxis.verticalTickLabels,
      ),
      tickLength: ms(
        sf,
        c.xTextAxis?.tickLength,
        g.xTextAxis?.tickLength,
        d.xTextAxis.tickLength,
      ),
      tickPosition: m(
        c.xTextAxis?.tickPosition,
        g.xTextAxis?.tickPosition,
        d.xTextAxis.tickPosition,
      ),
      tickLabelGap: ms(
        sf,
        c.xTextAxis?.tickLabelGap,
        g.xTextAxis?.tickLabelGap,
        d.xTextAxis.tickLabelGap,
      ),
      maxTickLabelHeightFractionOfPane: m(
        c.xTextAxis?.maxTickLabelHeightFractionOfPane,
        g.xTextAxis?.maxTickLabelHeightFractionOfPane,
        d.xTextAxis.maxTickLabelHeightFractionOfPane,
      ),
    };
  }

  private getMergedXPeriodAxisStyle(): MergedXPeriodAxisStyle {
    const sf = this._sf;
    const c = this._c;
    const g = this._g;
    const d = this._d;
    const baseText = this._baseText;
    return {
      text: {
        xPeriodAxisTickLabels: getTextInfo(
          c.text?.xPeriodAxisTickLabels,
          g.text?.xPeriodAxisTickLabels,
          baseText,
        ),
      },
      forceSideTicksWhenYear: m(
        c.xPeriodAxis?.forceSideTicksWhenYear,
        g.xPeriodAxis?.forceSideTicksWhenYear,
        d.xPeriodAxis.forceSideTicksWhenYear,
      ),
      showEveryNthTick: m(
        c.xPeriodAxis?.showEveryNthTick,
        g.xPeriodAxis?.showEveryNthTick,
        d.xPeriodAxis.showEveryNthTick,
      ),
      tickLength: ms(
        sf,
        c.xPeriodAxis?.tickLength,
        g.xPeriodAxis?.tickLength,
        d.xPeriodAxis.tickLength,
      ),
      periodLabelSmallTopPadding: ms(
        sf,
        c.xPeriodAxis?.periodLabelSmallTopPadding,
        g.xPeriodAxis?.periodLabelSmallTopPadding,
        d.xPeriodAxis.periodLabelSmallTopPadding,
      ),
      periodLabelLargeTopPadding: ms(
        sf,
        c.xPeriodAxis?.periodLabelLargeTopPadding,
        g.xPeriodAxis?.periodLabelLargeTopPadding,
        d.xPeriodAxis.periodLabelLargeTopPadding,
      ),
      calendar: m(
        c.xPeriodAxis?.calendar,
        g.xPeriodAxis?.calendar,
        d.xPeriodAxis.calendar,
      ),
    };
  }

  private getMergedXValueAxisStyle(): MergedXValueAxisStyle {
    const sf = this._sf;
    const c = this._c;
    const g = this._g;
    const d = this._d;
    const baseText = this._baseText;
    return {
      text: {
        xValueAxisTickLabels: getTextInfo(
          c.text?.xValueAxisTickLabels,
          g.text?.xValueAxisTickLabels,
          baseText,
        ),
        xValueAxisLabel: getTextInfo(
          c.text?.xValueAxisLabel,
          g.text?.xValueAxisLabel,
          baseText,
        ),
      },
      max: m(c.xValueAxis?.max, g.xValueAxis?.max, d.xValueAxis.max),
      min: m(c.xValueAxis?.min, g.xValueAxis?.min, d.xValueAxis.min),
      axisLabelGap: ms(
        sf,
        c.xValueAxis?.axisLabelGap,
        g.xValueAxis?.axisLabelGap,
        d.xValueAxis.axisLabelGap,
      ),
      tickLength: ms(
        sf,
        c.xValueAxis?.tickLength,
        g.xValueAxis?.tickLength,
        d.xValueAxis.tickLength,
      ),
      tickLabelGap: ms(
        sf,
        c.xValueAxis?.tickLabelGap,
        g.xValueAxis?.tickLabelGap,
        d.xValueAxis.tickLabelGap,
      ),
      tickLabelFormatter: m(
        c.xValueAxis?.tickLabelFormatter,
        g.xValueAxis?.tickLabelFormatter,
        d.xValueAxis.tickLabelFormatter,
      ),
      tickLabelAlignment: m(
        c.xValueAxis?.tickLabelAlignment,
        g.xValueAxis?.tickLabelAlignment,
        d.xValueAxis.tickLabelAlignment,
      ),
      maxOverhangClearanceFractionOfExtent: m(
        c.xValueAxis?.maxOverhangClearanceFractionOfExtent,
        g.xValueAxis?.maxOverhangClearanceFractionOfExtent,
        d.xValueAxis.maxOverhangClearanceFractionOfExtent,
      ),
      allowIndividualLaneLimits: m(
        c.xValueAxis?.allowIndividualLaneLimits,
        g.xValueAxis?.allowIndividualLaneLimits,
        d.xValueAxis.allowIndividualLaneLimits,
      ),
      exactAxisY: msOrNone(
        sf,
        c.xValueAxis?.exactAxisY,
        g.xValueAxis?.exactAxisY,
        d.xValueAxis.exactAxisY,
      ),
    };
  }

  private getMergedYTextAxisStyle(): MergedYTextAxisStyle {
    const sf = this._sf;
    const c = this._c;
    const g = this._g;
    const d = this._d;
    const baseText = this._baseText;
    return {
      text: {
        yTextAxisTickLabels: getTextInfo(
          c.text?.yTextAxisTickLabels,
          g.text?.yTextAxisTickLabels,
          baseText,
        ),
      },
      tickLength: ms(
        sf,
        c.yTextAxis?.tickLength,
        g.yTextAxis?.tickLength,
        d.yTextAxis.tickLength,
      ),
      tickLabelGap: ms(
        sf,
        c.yTextAxis?.tickLabelGap,
        g.yTextAxis?.tickLabelGap,
        d.yTextAxis.tickLabelGap,
      ),
      tickPosition: m(
        c.yTextAxis?.tickPosition,
        g.yTextAxis?.tickPosition,
        d.yTextAxis.tickPosition,
      ),
      paddingTop: ms(
        sf,
        c.yTextAxis?.paddingTop,
        g.yTextAxis?.paddingTop,
        d.yTextAxis.paddingTop,
      ),
      paddingBottom: ms(
        sf,
        c.yTextAxis?.paddingBottom,
        g.yTextAxis?.paddingBottom,
        d.yTextAxis.paddingBottom,
      ),
      maxTickLabelWidthFractionOfPane: m(
        c.yTextAxis?.maxTickLabelWidthFractionOfPane,
        g.yTextAxis?.maxTickLabelWidthFractionOfPane,
        d.yTextAxis.maxTickLabelWidthFractionOfPane,
      ),
    };
  }

  private getMergedGridStyle(): MergedGridStyle {
    const c = this._c;
    const g = this._g;
    const d = this._d;
    return {
      showGridLines: m(
        c.grid?.showGridLines,
        g.grid?.showGridLines,
        d.grid.showGridLines,
      ),
      axisStrokeWidth: ms(
        this._sf,
        c.grid?.axisStrokeWidth,
        g.grid?.axisStrokeWidth,
        d.grid.axisStrokeWidth,
      ),
      gridLineStrokeWidth: ms(
        this._sf,
        c.grid?.gridLineStrokeWidth,
        g.grid?.gridLineStrokeWidth,
        d.grid.gridLineStrokeWidth,
      ),
      axisColor: getColor(
        m(c.grid?.axisColor, g.grid?.axisColor, d.grid.axisColor),
      ),
      gridLineColor: getColor(
        m(c.grid?.gridLineColor, g.grid?.gridLineColor, d.grid.gridLineColor),
      ),
      backgroundColor: getColor(
        m(
          c.grid?.backgroundColor,
          g.grid?.backgroundColor,
          d.grid.backgroundColor,
        ),
      ),
    };
  }

  private getMergedPaneStyle(): MergedPaneStyle {
    const c = this._c;
    const g = this._g;
    const d = this._d;
    const sf = this._sf;
    return {
      hideHeaders: m(
        c.panes?.hideHeaders,
        g.panes?.hideHeaders,
        d.panes.hideHeaders,
      ),
      nCols: m(c.panes?.nCols, g.panes?.nCols, d.panes.nCols),
      minWidth: ms(
        sf,
        c.panes?.minWidth,
        g.panes?.minWidth,
        d.panes.minWidth,
      ),
      gapX: ms(sf, c.panes?.gapX, g.panes?.gapX, d.panes.gapX),
      gapY: ms(sf, c.panes?.gapY, g.panes?.gapY, d.panes.gapY),
      padding: msPadding(
        sf,
        c.panes?.padding,
        g.panes?.padding,
        d.panes.padding,
      ),
      backgroundColor: getColor(
        m(
          c.panes?.backgroundColor,
          g.panes?.backgroundColor,
          d.panes.backgroundColor,
        ),
      ),
      headerGap: ms(
        sf,
        c.panes?.headerGap,
        g.panes?.headerGap,
        d.panes.headerGap,
      ),
      headerAlignH: m(
        c.panes?.headerAlignH,
        g.panes?.headerAlignH,
        d.panes.headerAlignH,
      ),
    };
  }

  private getMergedContentStyle(): MergedContentStyle {
    const c = this._c;
    const g = this._g;
    const d = this._d;
    const sf = this._sf;
    const baseText = this._baseText;
    return {
      points: {
        getStyle: getPointStyleFunc(sf, c, g, d),
        textFormatter: m(
          c.content?.points?.textFormatter,
          g.content?.points?.textFormatter,
          d.content.points.textFormatter,
        ),
      },
      bars: {
        getStyle: getBarStyleFunc(sf, c, g, d),
        textFormatter: m(
          c.content?.bars?.textFormatter,
          g.content?.bars?.textFormatter,
          d.content.bars.textFormatter,
        ),
        stacking: m(
          c.content?.bars?.stacking,
          g.content?.bars?.stacking,
          d.content.bars.stacking,
        ),
        barGroupThicknessFractionOfSlot: m(
          c.content?.bars?.barGroupThicknessFractionOfSlot,
          g.content?.bars?.barGroupThicknessFractionOfSlot,
          d.content.bars.barGroupThicknessFractionOfSlot,
        ),
        barThicknessFractionOfSeriesOuterThickness: m(
          c.content?.bars?.barThicknessFractionOfSeriesOuterThickness,
          g.content?.bars?.barThicknessFractionOfSeriesOuterThickness,
          d.content.bars.barThicknessFractionOfSeriesOuterThickness,
        ),
        maxBarThickness: ms(
          sf,
          c.content?.bars?.maxBarThickness,
          g.content?.bars?.maxBarThickness,
          d.content.bars.maxBarThickness,
        ),
      },
      lines: {
        getStyle: getLineStyleFunc(sf, c, g, d),
        textFormatter: m(
          c.content?.lines?.textFormatter,
          g.content?.lines?.textFormatter,
          d.content.lines.textFormatter,
        ),
        joinAcrossGaps: m(
          c.content?.lines?.joinAcrossGaps,
          g.content?.lines?.joinAcrossGaps,
          d.content.lines.joinAcrossGaps,
        ),
      },
      areas: {
        getStyle: getAreaStyleFunc(sf, c, g, d),
        joinAcrossGaps: m(
          c.content?.areas?.joinAcrossGaps,
          g.content?.areas?.joinAcrossGaps,
          d.content.areas.joinAcrossGaps,
        ),
        diff: {
          enabled: m(
            c.content?.areas?.diff?.enabled,
            g.content?.areas?.diff?.enabled,
            d.content.areas.diff.enabled,
          ),
          pairs: m(
            c.content?.areas?.diff?.pairs,
            g.content?.areas?.diff?.pairs,
            d.content.areas.diff.pairs,
          ),
        },
      },
      errorBars: {
        getStyle: getErrorBarStyleFunc(sf, c, g, d),
      },
      errorBands: {
        getStyle: getErrorBandStyleFunc(sf, c, g, d),
      },
      cascadeArrows: {
        text: {
          labels: getTextInfo(
            c.text?.dataLabels,
            g.text?.dataLabels,
            baseText,
          ),
        },
        getStyle: getCascadeArrowStyleFunc(sf, c, g, d),
        textFormatter: m(
          c.content?.cascadeArrows?.textFormatter,
          g.content?.cascadeArrows?.textFormatter,
          d.content.cascadeArrows.textFormatter,
        ),
      },
      connectors: {
        getStyle: getConnectorStyleFunc(sf, c, g, d),
        joinAcrossGaps: m(
          c.content?.connectors?.joinAcrossGaps,
          g.content?.connectors?.joinAcrossGaps,
          d.content.connectors.joinAcrossGaps,
        ),
        arrowheadFitFallback: m(
          c.content?.connectors?.arrowheadFitFallback,
          g.content?.connectors?.arrowheadFitFallback,
          d.content.connectors.arrowheadFitFallback,
        ),
        arrowheadFitMinLineLength: ms(
          sf,
          c.content?.connectors?.arrowheadFitMinLineLength,
          g.content?.connectors?.arrowheadFitMinLineLength,
          d.content.connectors.arrowheadFitMinLineLength,
        ),
      },
      referenceLines: {
        getStyle: getReferenceLineStyleFunc(sf, c, g, d),
      },
      subChartTexts: {
        padding: msPadding(
          sf,
          c.content?.subChartTexts?.padding,
          g.content?.subChartTexts?.padding,
          d.content.subChartTexts.padding,
        ),
      },
      mapAreas: {
        getStyle: getMapAreaStyleFunc(sf, c, g, d),
        textFormatter: m(
          c.content?.mapAreas?.textFormatter,
          g.content?.mapAreas?.textFormatter,
          d.content.mapAreas.textFormatter,
        ),
      },
      slices: {
        getStyle: getPieSliceStyleFunc(sf, c, g, d),
        textFormatter: m(
          c.content?.slices?.textFormatter,
          g.content?.slices?.textFormatter,
          d.content.slices.textFormatter,
        ),
      },
      scatterPoints: {
        getStyle: getScatterPointStyleFunc(sf, c, g, d),
        textFormatter: m(
          c.content?.scatterPoints?.textFormatter,
          g.content?.scatterPoints?.textFormatter,
          d.content.scatterPoints.textFormatter,
        ),
        labelCollision: mergeLabelCollision(
          sf,
          c.content?.scatterPoints?.labelCollision,
          g.content?.scatterPoints?.labelCollision,
          d.content.scatterPoints.labelCollision,
        ),
      },
    };
  }

  getMergedDiagramStyle(): MergedDiagramStyle {
    const c = this._c;
    const g = this._g;
    const d = this._d;
    const sf = this._sf;
    const baseText = this._baseText;
    return {
      text: {
        boxTitle: getTextInfo(
          c.text?.diagramBoxTitle,
          g.text?.diagramBoxTitle,
          baseText,
          d.diagram.text.boxTitle,
        ),
        boxSub: getTextInfo(
          c.text?.diagramBoxSub,
          g.text?.diagramBoxSub,
          baseText,
          d.diagram.text.boxSub,
        ),
        boxLine: getTextInfo(
          c.text?.diagramBoxLine,
          g.text?.diagramBoxLine,
          baseText,
          d.diagram.text.boxLine,
        ),
        badge: getTextInfo(
          c.text?.diagramBadge,
          g.text?.diagramBadge,
          baseText,
          d.diagram.text.badge,
        ),
        regionLabel: getTextInfo(
          c.text?.diagramRegionLabel,
          g.text?.diagramRegionLabel,
          baseText,
          d.diagram.text.regionLabel,
        ),
        connectorLabel: getTextInfo(
          c.text?.diagramConnectorLabel,
          g.text?.diagramConnectorLabel,
          baseText,
          d.diagram.text.connectorLabel,
        ),
        text: getTextInfo(
          c.text?.diagramText,
          g.text?.diagramText,
          baseText,
          d.diagram.text.text,
        ),
      },
      boxes: {
        fillColor: getColor(
          m(
            c.diagram?.boxes?.fillColor,
            g.diagram?.boxes?.fillColor,
            d.diagram.boxes.fillColor,
          ),
        ),
        strokeColor: getColor(
          m(
            c.diagram?.boxes?.strokeColor,
            g.diagram?.boxes?.strokeColor,
            d.diagram.boxes.strokeColor,
          ),
        ),
        strokeWidth: ms(
          sf,
          c.diagram?.boxes?.strokeWidth,
          g.diagram?.boxes?.strokeWidth,
          d.diagram.boxes.strokeWidth,
        ),
        rectRadius: ms(
          sf,
          c.diagram?.boxes?.rectRadius,
          g.diagram?.boxes?.rectRadius,
          d.diagram.boxes.rectRadius,
        ),
        padding: msPadding(
          sf,
          c.diagram?.boxes?.padding,
          g.diagram?.boxes?.padding,
          d.diagram.boxes.padding,
        ),
        textGap: ms(
          sf,
          c.diagram?.boxes?.textGap,
          g.diagram?.boxes?.textGap,
          d.diagram.boxes.textGap,
        ),
        gap: ms(
          sf,
          c.diagram?.boxes?.gap,
          g.diagram?.boxes?.gap,
          d.diagram.boxes.gap,
        ),
        alignH: m(
          c.diagram?.boxes?.alignH,
          g.diagram?.boxes?.alignH,
          d.diagram.boxes.alignH,
        ),
      },
      badges: {
        fillColor: getColor(
          m(
            c.diagram?.badges?.fillColor,
            g.diagram?.badges?.fillColor,
            d.diagram.badges.fillColor,
          ),
        ),
        strokeColor: getColor(
          m(
            c.diagram?.badges?.strokeColor,
            g.diagram?.badges?.strokeColor,
            d.diagram.badges.strokeColor,
          ),
        ),
        strokeWidth: ms(
          sf,
          c.diagram?.badges?.strokeWidth,
          g.diagram?.badges?.strokeWidth,
          d.diagram.badges.strokeWidth,
        ),
        padding: msPadding(
          sf,
          c.diagram?.badges?.padding,
          g.diagram?.badges?.padding,
          d.diagram.badges.padding,
        ),
        gap: ms(
          sf,
          c.diagram?.badges?.gap,
          g.diagram?.badges?.gap,
          d.diagram.badges.gap,
        ),
      },
      connectors: {
        strokeColor: getColor(
          m(
            c.diagram?.connectors?.strokeColor,
            g.diagram?.connectors?.strokeColor,
            d.diagram.connectors.strokeColor,
          ),
        ),
        strokeWidth: ms(
          sf,
          c.diagram?.connectors?.strokeWidth,
          g.diagram?.connectors?.strokeWidth,
          d.diagram.connectors.strokeWidth,
        ),
        lineDash: m(
          c.diagram?.connectors?.lineDash,
          g.diagram?.connectors?.lineDash,
          d.diagram.connectors.lineDash,
        ),
        headSize: ms(
          sf,
          c.diagram?.connectors?.headSize,
          g.diagram?.connectors?.headSize,
          d.diagram.connectors.headSize,
        ),
        gap: ms(
          sf,
          c.diagram?.connectors?.gap,
          g.diagram?.connectors?.gap,
          d.diagram.connectors.gap,
        ),
        cornerRadius: ms(
          sf,
          c.diagram?.connectors?.cornerRadius,
          g.diagram?.connectors?.cornerRadius,
          d.diagram.connectors.cornerRadius,
        ),
        labelFillColor: getColor(
          m(
            c.diagram?.connectors?.labelFillColor,
            g.diagram?.connectors?.labelFillColor,
            d.diagram.connectors.labelFillColor,
          ),
        ),
        labelPadding: msPadding(
          sf,
          c.diagram?.connectors?.labelPadding,
          g.diagram?.connectors?.labelPadding,
          d.diagram.connectors.labelPadding,
        ),
      },
      regions: {
        labelInset: ms(
          sf,
          c.diagram?.regions?.labelInset,
          g.diagram?.regions?.labelInset,
          d.diagram.regions.labelInset,
        ),
        rect: {
          fillColor: getColor(
            m(
              c.diagram?.regions?.rect?.fillColor,
              g.diagram?.regions?.rect?.fillColor,
              d.diagram.regions.rect.fillColor,
            ),
          ),
          strokeColor: getColor(
            m(
              c.diagram?.regions?.rect?.strokeColor,
              g.diagram?.regions?.rect?.strokeColor,
              d.diagram.regions.rect.strokeColor,
            ),
          ),
          strokeWidth: ms(
            sf,
            c.diagram?.regions?.rect?.strokeWidth,
            g.diagram?.regions?.rect?.strokeWidth,
            d.diagram.regions.rect.strokeWidth,
          ),
          rectRadius: ms(
            sf,
            c.diagram?.regions?.rect?.rectRadius,
            g.diagram?.regions?.rect?.rectRadius,
            d.diagram.regions.rect.rectRadius,
          ),
        },
        panel: {
          fillColor: getColor(
            m(
              c.diagram?.regions?.panel?.fillColor,
              g.diagram?.regions?.panel?.fillColor,
              d.diagram.regions.panel.fillColor,
            ),
          ),
          strokeColor: getColor(
            m(
              c.diagram?.regions?.panel?.strokeColor,
              g.diagram?.regions?.panel?.strokeColor,
              d.diagram.regions.panel.strokeColor,
            ),
          ),
          strokeWidth: ms(
            sf,
            c.diagram?.regions?.panel?.strokeWidth,
            g.diagram?.regions?.panel?.strokeWidth,
            d.diagram.regions.panel.strokeWidth,
          ),
          rectRadius: ms(
            sf,
            c.diagram?.regions?.panel?.rectRadius,
            g.diagram?.regions?.panel?.rectRadius,
            d.diagram.regions.panel.rectRadius,
          ),
        },
        band: {
          fillColor: getColor(
            m(
              c.diagram?.regions?.band?.fillColor,
              g.diagram?.regions?.band?.fillColor,
              d.diagram.regions.band.fillColor,
            ),
          ),
          strokeColor: getColor(
            m(
              c.diagram?.regions?.band?.strokeColor,
              g.diagram?.regions?.band?.strokeColor,
              d.diagram.regions.band.strokeColor,
            ),
          ),
          strokeWidth: ms(
            sf,
            c.diagram?.regions?.band?.strokeWidth,
            g.diagram?.regions?.band?.strokeWidth,
            d.diagram.regions.band.strokeWidth,
          ),
          rectRadius: ms(
            sf,
            c.diagram?.regions?.band?.rectRadius,
            g.diagram?.regions?.band?.rectRadius,
            d.diagram.regions.band.rectRadius,
          ),
        },
        bracket: {
          strokeColor: getColor(
            m(
              c.diagram?.regions?.bracket?.strokeColor,
              g.diagram?.regions?.bracket?.strokeColor,
              d.diagram.regions.bracket.strokeColor,
            ),
          ),
          strokeWidth: ms(
            sf,
            c.diagram?.regions?.bracket?.strokeWidth,
            g.diagram?.regions?.bracket?.strokeWidth,
            d.diagram.regions.bracket.strokeWidth,
          ),
          depth: ms(
            sf,
            c.diagram?.regions?.bracket?.depth,
            g.diagram?.regions?.bracket?.depth,
            d.diagram.regions.bracket.depth,
          ),
        },
        ring: {
          fillColor: getColor(
            m(
              c.diagram?.regions?.ring?.fillColor,
              g.diagram?.regions?.ring?.fillColor,
              d.diagram.regions.ring.fillColor,
            ),
          ),
          strokeColor: getColor(
            m(
              c.diagram?.regions?.ring?.strokeColor,
              g.diagram?.regions?.ring?.strokeColor,
              d.diagram.regions.ring.strokeColor,
            ),
          ),
          strokeWidth: ms(
            sf,
            c.diagram?.regions?.ring?.strokeWidth,
            g.diagram?.regions?.ring?.strokeWidth,
            d.diagram.regions.ring.strokeWidth,
          ),
          rectRadius: ms(
            sf,
            c.diagram?.regions?.ring?.rectRadius,
            g.diagram?.regions?.ring?.rectRadius,
            d.diagram.regions.ring.rectRadius,
          ),
        },
      },
      maxNodeTextWidth: ms(
        sf,
        c.diagram?.maxNodeTextWidth,
        g.diagram?.maxNodeTextWidth,
        d.diagram.maxNodeTextWidth,
      ),
      groupPad: ms(
        sf,
        c.diagram?.groupPad,
        g.diagram?.groupPad,
        d.diagram.groupPad,
      ),
      nodeInfo: (info) => {
        const raw = m(
          c.diagram?.nodeInfo,
          g.diagram?.nodeInfo,
          d.diagram.nodeInfo,
        )(info);
        return {
          fillColor: raw.fillColor === undefined
            ? undefined
            : getColor(raw.fillColor),
          strokeColor: raw.strokeColor === undefined
            ? undefined
            : getColor(raw.strokeColor),
          strokeWidth: raw.strokeWidth === undefined
            ? undefined
            : raw.strokeWidth * sf,
          rectRadius: raw.rectRadius === undefined
            ? undefined
            : raw.rectRadius * sf,
          textColor: raw.textColor === undefined
            ? undefined
            : getColor(raw.textColor),
          opacity: raw.opacity,
        };
      },
      badgeInfo: (info) => {
        const raw = m(
          c.diagram?.badgeInfo,
          g.diagram?.badgeInfo,
          d.diagram.badgeInfo,
        )(info);
        return {
          fillColor: raw.fillColor === undefined
            ? undefined
            : getColor(raw.fillColor),
          strokeColor: raw.strokeColor === undefined
            ? undefined
            : getColor(raw.strokeColor),
          textColor: raw.textColor === undefined
            ? undefined
            : getColor(raw.textColor),
          opacity: raw.opacity,
        };
      },
      edgeInfo: (info) => {
        const raw = m(
          c.diagram?.edgeInfo,
          g.diagram?.edgeInfo,
          d.diagram.edgeInfo,
        )(info);
        return {
          thickness: raw.thickness === undefined
            ? undefined
            : raw.thickness * sf,
          strokeColor: raw.strokeColor === undefined
            ? undefined
            : getColor(raw.strokeColor),
          lineDash: raw.lineDash,
          opacity: raw.opacity,
        };
      },
      textInfo: (info) => {
        const raw = m(
          c.diagram?.textInfo,
          g.diagram?.textInfo,
          d.diagram.textInfo,
        )(info);
        return {
          textColor: raw.textColor === undefined
            ? undefined
            : getColor(raw.textColor),
          opacity: raw.opacity,
        };
      },
    };
  }

  getMergedSankeyStyle(): MergedSankeyStyle {
    const c = this._c;
    const g = this._g;
    const d = this._d;
    const sf = this._sf;
    return {
      alreadyScaledValue: sf,
      nodeWidth: ms(
        sf,
        c.sankey?.nodeWidth,
        g.sankey?.nodeWidth,
        d.sankey.nodeWidth,
      ),
      nodeGap: ms(sf, c.sankey?.nodeGap, g.sankey?.nodeGap, d.sankey.nodeGap),
      columnGap: m(
        c.sankey?.columnGap,
        g.sankey?.columnGap,
        d.sankey.columnGap,
      ),
      labelGap: ms(
        sf,
        c.sankey?.labelGap,
        g.sankey?.labelGap,
        d.sankey.labelGap,
      ),
      linkOpacity: m(
        c.sankey?.linkOpacity,
        g.sankey?.linkOpacity,
        d.sankey.linkOpacity,
      ),
      defaultNodeColor: getColor(
        m(
          c.sankey?.defaultNodeColor,
          g.sankey?.defaultNodeColor,
          d.sankey.defaultNodeColor,
        ),
      ),
      defaultLinkColor: getColor(
        m(
          c.sankey?.defaultLinkColor,
          g.sankey?.defaultLinkColor,
          d.sankey.defaultLinkColor,
        ),
      ),
      layoutMode: m(
        c.sankey?.layoutMode,
        g.sankey?.layoutMode,
        d.sankey.layoutMode,
      ),
    };
  }

  getFontsToRegister(): FontInfo[] {
    const diagramText = this._d.diagram.text;
    return getFontsToRegister(
      FIGURE_TEXT_STYLE_KEYS,
      this._c.text,
      this._g.text,
      getBaseText().font,
      {
        diagramBoxTitle: diagramText.boxTitle.font,
        diagramBoxSub: diagramText.boxSub.font,
        diagramBoxLine: diagramText.boxLine.font,
        diagramBadge: diagramText.badge.font,
        diagramRegionLabel: diagramText.regionLabel.font,
        diagramConnectorLabel: diagramText.connectorLabel.font,
        diagramText: diagramText.text.font,
      },
    );
  }
}

// The gap and the displacement are lengths, so they scale; the iteration
// count does not.
function mergeLabelCollision(
  sf: number,
  c: Partial<LabelCollisionConfig> | undefined,
  g: Partial<LabelCollisionConfig> | undefined,
  d: LabelCollisionConfig,
): LabelCollisionConfig {
  return {
    gap: ms(sf, c?.gap, g?.gap, d.gap),
    maxCentroidDisplacement: ms(
      sf,
      c?.maxCentroidDisplacement,
      g?.maxCentroidDisplacement,
      d.maxCentroidDisplacement,
    ),
    maxIterations: m(c?.maxIterations, g?.maxIterations, d.maxIterations),
  };
}
