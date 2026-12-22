// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type {
  AreaStyle,
  Arrowhead,
  ChartAxisPrimitive,
  ChartCascadeArrowPrimitive,
  ChartConnectorPrimitive,
  ChartGridPrimitive,
  ChartHeaderPrimitive,
  DataLabel,
  DiagramBoxPrimitive,
  DiagramConnectorPrimitive,
  DiagramRegionPrimitive,
  FigureLabelPrimitive,
  FigureLegendPrimitive,
  FigureScaleLegendGradientPrimitive,
  FigureScaleLegendSteppedPrimitive,
  FigureTextPrimitive,
  LabelHalo,
  LineStyle,
  MarkdownBlockPrimitive,
  MarkdownBlockRun,
  MeasuredText,
  PageBackgroundPrimitive,
  PageImagePrimitive,
  PageNumberPrimitive,
  PathSegment,
  PathStyle,
  PieSlicePrimitive,
  Primitive,
  RenderContext,
  SankeyLinkPrimitive,
  SankeyNodePrimitive,
  ShapePrimitive,
  TableBorderPrimitive,
  TableGridPrimitive,
  TableHeaderBorderPrimitive,
} from "./deps.ts";
import {
  arrowheadCoords,
  Coordinates,
  diagramFilledPathStyle,
  diagramRectStyle,
  diagramStrokedPathStyle,
  Dimensions,
  figureLabelLeaderCoords,
  getBackgroundBaseColor,
  haloRectStyle,
  insetRect,
  isPatternConfig,
  labelBoxRcd,
  lineWithArrowheadsCoords,
  markdownRunUnderline,
  plotAreaOf,
  RectCoordsDims,
  renderPattern,
  SCALE_LEGEND_GRADIENT_SLICE_OVERLAP,
  SCALE_LEGEND_TICK_STROKE_WIDTH,
} from "./deps.ts";
import { elementsInPaintOrder } from "./sub_scenes.ts";
import { isSubScene } from "./types.ts";
import type { Scene, SubScene } from "./types.ts";

////////////////////////////////////////////////////////////////////////////////
//                                                                            //
//    Main Rendering Functions                                                //
//                                                                            //
////////////////////////////////////////////////////////////////////////////////

// A sub-scene is painted whole at its own z.
export function renderScene(rc: RenderContext, scene: Scene): void {
  let primitives: Primitive[] = [];
  for (const el of elementsInPaintOrder(scene)) {
    if (isSubScene(el)) {
      paintPrimitives(rc, primitives);
      primitives = [];
      paintSubScene(rc, el);
    } else {
      primitives.push(el);
    }
  }
  paintPrimitives(rc, primitives);
}

// A primitive as a figure draws it: at its opacity, a mark clipped to its plot
// area.
export function renderPrimitive(
  rc: RenderContext,
  primitive: Primitive,
): void {
  paintPrimitives(rc, [primitive]);
}

// One opacity group, under the transform that places it, clipped to its frame
// where it says so. One that holds nothing, as a page's spacer, paints nothing,
// its clip included.
function paintSubScene(rc: RenderContext, sub: SubScene): void {
  const { scene, affine, opacity = 1, clip } = sub;
  if (scene.elements.length === 0) {
    return;
  }
  const paintScene = () => renderScene(rc, scene);
  const paint = () =>
    rc.withTransform(
      affine,
      clip ? () => rc.withClip(scene.frame, paintScene) : paintScene,
    );
  if (opacity >= 1) {
    paint();
  } else {
    rc.withOpacity(opacity, paint);
  }
}

// Primitives in paint order with no sub-scene between them. A run of
// consecutive primitives sharing a group and an opacity below 1 paints inside
// one withOpacity scope, so the run composites as one layer where the context
// can (DOC_SCENE.md "Opacity"). Within such a run, and among consecutive opaque
// primitives alike, each run of consecutive marks with equal plot areas paints
// inside one withClip of it, always; every other primitive is drawn whole.
function paintPrimitives(rc: RenderContext, sorted: Primitive[]): void {
  let i = 0;
  while (i < sorted.length) {
    const alpha = sorted[i].opacity ?? 1;
    const end = opacityRunEnd(sorted, i);
    const run = sorted.slice(i, end);
    if (alpha >= 1) {
      paintInPlotAreas(rc, run);
    } else {
      rc.withOpacity(alpha, () => paintInPlotAreas(rc, run));
    }
    i = end;
  }
}

function opacityRunEnd(sorted: Primitive[], start: number): number {
  const first = sorted[start];
  const alpha = first.opacity ?? 1;
  let end = start + 1;
  if (alpha >= 1) {
    while (end < sorted.length && (sorted[end].opacity ?? 1) >= 1) {
      end++;
    }
    return end;
  }
  while (
    first.group !== undefined && end < sorted.length &&
    sorted[end].group === first.group && sorted[end].opacity === alpha
  ) {
    end++;
  }
  return end;
}

function paintInPlotAreas(rc: RenderContext, run: Primitive[]): void {
  let i = 0;
  while (i < run.length) {
    const plotArea = plotAreaOf(run[i]);
    let end = i + 1;
    while (end < run.length && samePlotArea(plotAreaOf(run[end]), plotArea)) {
      end++;
    }
    const clipRun = run.slice(i, end);
    const paint = () => {
      for (const primitive of clipRun) {
        paintPrimitive(rc, primitive);
      }
    };
    if (plotArea === undefined) {
      paint();
    } else {
      rc.withClip(plotArea, paint);
    }
    i = end;
  }
}

function samePlotArea(
  a: RectCoordsDims | undefined,
  b: RectCoordsDims | undefined,
): boolean {
  if (a === undefined || b === undefined) {
    return a === b;
  }
  return a.x() === b.x() && a.y() === b.y() && a.w() === b.w() &&
    a.h() === b.h();
}

function renderLabelBackground(
  rc: RenderContext,
  mText: MeasuredText,
  position: Coordinates,
  alignH: "left" | "center" | "right",
  alignV: "top" | "middle" | "bottom",
  halo: LabelHalo,
): void {
  rc.rRect(
    labelBoxRcd(mText, position, alignH, alignV, halo.padding),
    haloRectStyle(halo),
  );
}

function renderDataLabel(rc: RenderContext, dl: DataLabel): void {
  if (dl.halo) {
    renderLabelBackground(
      rc,
      dl.mText,
      dl.position,
      dl.alignH,
      dl.alignV,
      dl.halo,
    );
  }

  rc.rText(dl.mText, dl.position, dl.alignH, dl.alignV);
}

function paintPrimitive(rc: RenderContext, primitive: Primitive): void {
  switch (primitive.type) {
    case "chart-data-point": {
      rc.rPoint(primitive.coords, primitive.style);
      if (primitive.dataLabel) {
        renderDataLabel(rc, primitive.dataLabel);
      }
      break;
    }

    case "chart-line-series":
      rc.rLine(primitive.coords, primitive.style);
      if (primitive.pointLabels) {
        for (const pointLabel of primitive.pointLabels) {
          renderDataLabel(rc, pointLabel.dataLabel);
        }
      }
      break;

    case "chart-area-series":
      rc.rArea(primitive.coords, primitive.style);
      break;

    case "chart-connector":
      renderConnectorPrimitive(rc, primitive);
      break;

    case "chart-bar":
      rc.rRect(primitive.rcd, primitive.style);
      if (primitive.dataLabel) {
        renderDataLabel(rc, primitive.dataLabel);
      }
      break;

    case "chart-error-bar": {
      const lineStyle = {
        strokeColor: primitive.strokeColor,
        strokeWidth: primitive.strokeWidth,
        lineDash: "solid" as const,
      };
      const halfCap = primitive.capWidth / 2;
      if (primitive.orientation === "vertical") {
        // Vertical line from lower to upper
        rc.rLine(
          [
            new Coordinates([primitive.centerX, primitive.ubY]),
            new Coordinates([primitive.centerX, primitive.lbY]),
          ],
          lineStyle,
        );
        // Top cap
        rc.rLine(
          [
            new Coordinates([primitive.centerX - halfCap, primitive.ubY]),
            new Coordinates([primitive.centerX + halfCap, primitive.ubY]),
          ],
          lineStyle,
        );
        // Bottom cap
        rc.rLine(
          [
            new Coordinates([primitive.centerX - halfCap, primitive.lbY]),
            new Coordinates([primitive.centerX + halfCap, primitive.lbY]),
          ],
          lineStyle,
        );
      } else {
        // Horizontal line from lb to ub
        rc.rLine(
          [
            new Coordinates([primitive.ubX, primitive.centerY]),
            new Coordinates([primitive.lbX, primitive.centerY]),
          ],
          lineStyle,
        );
        // Upper-bound cap (vertical line at ubX)
        rc.rLine(
          [
            new Coordinates([primitive.ubX, primitive.centerY - halfCap]),
            new Coordinates([primitive.ubX, primitive.centerY + halfCap]),
          ],
          lineStyle,
        );
        // Lower-bound cap (vertical line at lbX)
        rc.rLine(
          [
            new Coordinates([primitive.lbX, primitive.centerY - halfCap]),
            new Coordinates([primitive.lbX, primitive.centerY + halfCap]),
          ],
          lineStyle,
        );
      }
      break;
    }

    case "chart-error-band":
      rc.rArea(primitive.coords, primitive.style as AreaStyle);
      break;

    case "chart-grid":
      renderGridPrimitive(rc, primitive);
      break;

    case "chart-axis":
      renderAxisPrimitive(rc, primitive);
      break;

    case "figure-background":
      rc.rRect(primitive.bounds, { fillColor: primitive.fillColor });
      break;

    case "figure-legend":
      renderLegendPrimitive(rc, primitive);
      break;

    case "figure-text":
      renderFigureTextPrimitive(rc, primitive);
      break;

    case "chart-header":
      renderChartHeaderPrimitive(rc, primitive);
      break;

    case "sankey-node":
      renderSankeyNodePrimitive(rc, primitive);
      break;

    case "sankey-link":
      renderSankeyLinkPrimitive(rc, primitive);
      break;

    case "chart-cascade-arrow":
      renderCascadeArrowPrimitive(rc, primitive);
      break;

    case "chart-reference-line":
      rc.rLine(primitive.coords, primitive.style);
      if (primitive.label) {
        renderDataLabel(rc, primitive.label);
      }
      break;

    case "chart-sub-chart-text":
      rc.rText(
        primitive.mText,
        primitive.alignRcd,
        primitive.alignH,
        primitive.alignV,
      );
      break;

    case "map-area":
      rc.rPath(primitive.pathSegments, primitive.pathStyle);
      break;

    case "pie-slice":
      renderPieSlicePrimitive(rc, primitive);
      break;

    case "scatter-point":
      rc.rPoint(primitive.coords, primitive.style);
      break;

    case "figure-label":
      renderFigureLabelPrimitive(rc, primitive);
      break;

    case "table-cell":
      if (primitive.backgroundColor !== "none") {
        rc.rRect(primitive.rcd, { fillColor: primitive.backgroundColor });
      }
      rc.rText(
        primitive.mText,
        primitive.alignRcd,
        primitive.alignH,
        primitive.alignV,
      );
      break;

    case "table-row-header":
      if (primitive.backgroundColor !== "none") {
        rc.rRect(primitive.rcd, { fillColor: primitive.backgroundColor });
      }
      rc.rText(
        primitive.mText,
        primitive.alignRcd,
        primitive.alignH,
        primitive.alignV,
      );
      break;

    case "table-col-header":
      if (primitive.backgroundColor !== "none") {
        rc.rRect(primitive.rcd, { fillColor: primitive.backgroundColor });
      }
      if (primitive.mText !== undefined) {
        rc.rText(
          primitive.mText,
          "alignRcd" in primitive ? primitive.alignRcd : primitive.position,
          primitive.alignH,
          primitive.alignV,
        );
      }
      break;

    case "table-border":
    case "table-grid":
    case "table-header-border":
      renderTableLinePrimitive(rc, primitive);
      break;

    case "markdown-block":
      renderMarkdownBlockPrimitive(rc, primitive);
      break;

    case "page-background":
      renderPageBackgroundPrimitive(rc, primitive);
      break;

    case "content-item-background":
      rc.rRect(primitive.rcd, primitive.style);
      break;

    case "page-image":
      renderPageImagePrimitive(rc, primitive);
      break;

    case "page-line":
      rc.rLine(primitive.points, primitive.style);
      break;

    case "page-text":
      rc.rText(
        primitive.mText,
        primitive.position,
        primitive.alignH,
        primitive.alignV,
      );
      break;

    case "page-number":
      renderPageNumberPrimitive(rc, primitive);
      break;

    case "annotation-rect":
      rc.rRect(primitive.rcd, primitive.style);
      if (primitive.text) {
        rc.rText(
          primitive.text.mText,
          primitive.text.position,
          primitive.text.alignH,
          primitive.text.alignV,
        );
      }
      break;

    case "figure-scale-legend-gradient":
      renderScaleLegendGradientPrimitive(rc, primitive);
      break;

    case "figure-scale-legend-stepped":
      renderScaleLegendSteppedPrimitive(rc, primitive);
      break;

    case "diagram-box":
      renderDiagramBoxPrimitive(rc, primitive);
      break;

    case "diagram-connector":
      renderDiagramConnectorPrimitive(rc, primitive);
      break;

    case "diagram-region":
      renderDiagramRegionPrimitive(rc, primitive);
      break;

    case "diagram-text":
      rc.rText(
        primitive.mText,
        primitive.alignRcd,
        primitive.alignH,
        primitive.alignV,
      );
      break;

    case "shape-rect":
    case "shape-text":
    case "shape-path":
    case "shape-image":
      renderShapePrimitive(rc, primitive);
      break;

    default: {
      const _exhaustive: never = primitive;
      throw new Error(
        `Unknown primitive type: ${(primitive as { type: string }).type}`,
      );
    }
  }
}

////////////////////////////////////////////////////////////////////////////////
//                                                                            //
//    Diagram Rendering                                                       //
//                                                                            //
////////////////////////////////////////////////////////////////////////////////

// Its rect, its texts, then each badge's pill and text, a badge at an opacity
// as a layer of its own inside the box's.
function renderDiagramBoxPrimitive(
  rc: RenderContext,
  primitive: DiagramBoxPrimitive,
): void {
  const { style } = primitive;
  if (primitive.path === undefined) {
    rc.rRect(primitive.rcd, diagramRectStyle(style));
  } else {
    rc.rPath(primitive.path, diagramFilledPathStyle(style));
  }
  for (const { mText, position } of primitive.texts) {
    rc.rText(mText, position, style.alignH, "top");
  }
  for (const badge of primitive.badges) {
    if (badge.opacity === 0) {
      continue;
    }
    const paint = () => {
      rc.rRect(
        insetRect(badge.rcd, style.badge.strokeWidth / 2),
        diagramRectStyle({
          fillColor: badge.fillColor,
          strokeColor: badge.strokeColor,
          strokeWidth: style.badge.strokeWidth,
          rectRadius: badge.rcd.h() / 2,
          dashed: false,
        }),
      );
      rc.rText(badge.mText, badge.rcd.centerCoords(), "center", "middle");
    };
    if (badge.opacity === undefined || badge.opacity >= 1) {
      paint();
    } else {
      rc.withOpacity(badge.opacity, paint);
    }
  }
}

// Its shaft and heads, then its label on its halo.
function renderDiagramConnectorPrimitive(
  rc: RenderContext,
  primitive: DiagramConnectorPrimitive,
): void {
  renderPathWithArrowheads(
    rc,
    primitive.pathSegments,
    diagramStrokedPathStyle(primitive.style),
    primitive.arrowheads,
  );
  const { label } = primitive;
  if (label === undefined) {
    return;
  }
  rc.rRect(
    label.rcd,
    diagramRectStyle({
      fillColor: label.fillColor,
      strokeColor: "none",
      strokeWidth: 0,
      rectRadius: 0,
      dashed: false,
    }),
  );
  rc.rText(label.mText, label.position, "center", "middle");
}

// Its rect or its paths, then its label.
function renderDiagramRegionPrimitive(
  rc: RenderContext,
  primitive: DiagramRegionPrimitive,
): void {
  const { style, label } = primitive;
  if (primitive.rcd !== undefined) {
    rc.rRect(primitive.rcd, diagramRectStyle(style));
  } else {
    const pathStyle = primitive.shape === "bracket"
      ? diagramStrokedPathStyle(style)
      : diagramFilledPathStyle(style);
    for (const segments of primitive.paths ?? []) {
      rc.rPath(segments, pathStyle);
    }
  }
  if (label !== undefined) {
    rc.rText(label.mText, label.position, label.alignH, label.alignV);
  }
}

////////////////////////////////////////////////////////////////////////////////
//                                                                            //
//    Shape Rendering                                                         //
//                                                                            //
////////////////////////////////////////////////////////////////////////////////

function renderShapePrimitive(rc: RenderContext, primitive: ShapePrimitive) {
  switch (primitive.type) {
    case "shape-rect":
      rc.rRect(primitive.rcd, primitive.style);
      break;
    case "shape-text":
      rc.rText(
        primitive.mText,
        "alignRcd" in primitive ? primitive.alignRcd : primitive.position,
        primitive.alignH,
        primitive.alignV,
      );
      break;
    case "shape-path":
      renderPathWithArrowheads(
        rc,
        primitive.pathSegments,
        primitive.pathStyle,
        primitive.arrowheads,
      );
      break;
    case "shape-image":
      rc.rImage(
        primitive.image,
        primitive.rcd.x(),
        primitive.rcd.y(),
        primitive.rcd.w(),
        primitive.rcd.h(),
      );
      break;
  }
}

function renderPathWithArrowheads(
  rc: RenderContext,
  pathSegments: PathSegment[],
  pathStyle: PathStyle,
  arrowheads: { start?: Arrowhead; end?: Arrowhead } | undefined,
): void {
  rc.rPath(pathSegments, pathStyle);
  const stroke = pathStyle.stroke;
  if (stroke === undefined) {
    return;
  }
  const lineStyle: LineStyle = {
    strokeWidth: stroke.width,
    strokeColor: stroke.color,
    // Solid even when the shaft is dashed: a dashed arrowhead reads as broken.
    lineDash: "solid",
  };
  if (arrowheads?.start) {
    renderArrowhead(rc, arrowheads.start, lineStyle);
  }
  if (arrowheads?.end) {
    renderArrowhead(rc, arrowheads.end, lineStyle);
  }
}

////////////////////////////////////////////////////////////////////////////////
//                                                                            //
//    Grid Rendering                                                          //
//                                                                            //
////////////////////////////////////////////////////////////////////////////////

function renderGridPrimitive(
  rc: RenderContext,
  primitive: ChartGridPrimitive,
): void {
  const r = primitive.rcd;

  if (primitive.style.backgroundColor !== "none") {
    rc.rRect(r, {
      fillColor: primitive.style.backgroundColor,
    });
  }

  const lineStyle = (line: { strokeWidth?: number }) => ({
    strokeColor: primitive.style.strokeColor,
    strokeWidth: line.strokeWidth ?? primitive.style.strokeWidth,
    lineDash: "solid" as const,
  });

  primitive.horizontalLines.forEach((line) => {
    rc.rLine(
      [
        [r.x(), line.y],
        [r.rightX(), line.y],
      ],
      lineStyle(line),
    );
  });

  primitive.verticalLines.forEach((line) => {
    rc.rLine(
      [
        [line.x, r.y()],
        [line.x, r.bottomY()],
      ],
      lineStyle(line),
    );
  });
}

////////////////////////////////////////////////////////////////////////////////
//                                                                            //
//    Axis Rendering (Pure Data - No .render() method)                       //
//                                                                            //
////////////////////////////////////////////////////////////////////////////////

function renderAxisPrimitive(
  rc: RenderContext,
  primitive: ChartAxisPrimitive,
): void {
  // Draw axis line
  rc.rLine(primitive.axisLine.coords, primitive.axisLine.style);

  // Draw ticks and labels
  for (const tick of primitive.ticks) {
    // Draw tick line (if present)
    if (tick.tickLine) {
      rc.rLine([tick.tickLine.start, tick.tickLine.end], {
        ...primitive.tickStyle,
        strokeWidth: tick.tickLine.strokeWidth ??
          primitive.tickStyle.strokeWidth,
      });
    }

    // Draw tick label
    if (tick.label) {
      rc.rText(
        tick.label.mText,
        tick.label.position,
        tick.label.alignH,
        tick.label.alignV,
      );
    }
  }

  // Draw axis label
  if (primitive.axisLabel) {
    rc.rText(
      primitive.axisLabel.mText,
      primitive.axisLabel.position,
      primitive.axisLabel.alignH,
      primitive.axisLabel.alignV,
    );
  }
}

////////////////////////////////////////////////////////////////////////////////
//                                                                            //
//    Legend Rendering (Pure Data - No .render() method)                     //
//                                                                            //
////////////////////////////////////////////////////////////////////////////////

function renderLegendPrimitive(
  rc: RenderContext,
  primitive: FigureLegendPrimitive,
): void {
  for (const entry of primitive.entries) {
    // Draw label text
    rc.rText(entry.mText, entry.labelPosition, "left");

    // Draw symbol
    switch (entry.symbol.type) {
      case "point":
        rc.rPoint(entry.symbol.position, entry.symbol.style);
        break;
      case "line":
        rc.rLine(entry.symbol.coords, entry.symbol.style);
        break;
      case "rect":
        rc.rRect(entry.symbol.position, entry.symbol.style);
        break;
    }
  }
}

////////////////////////////////////////////////////////////////////////////////
//                                                                            //
//    Scale Legend Rendering                                                   //
//                                                                            //
////////////////////////////////////////////////////////////////////////////////

function renderScaleLegendGradientPrimitive(
  rc: RenderContext,
  primitive: FigureScaleLegendGradientPrimitive,
): void {
  const N = 50;
  const barX = primitive.barRect.x();
  const barY = primitive.barRect.y();
  const barW = primitive.barRect.w();
  const barH = primitive.barRect.h();
  const sliceW = barW / N;

  for (let i = 0; i < N; i++) {
    const t = i / (N - 1);
    const color = interpolateColorStops(primitive.colorStops, t);
    rc.rRect(
      new RectCoordsDims({
        x: barX + i * sliceW,
        y: barY,
        w: sliceW + SCALE_LEGEND_GRADIENT_SLICE_OVERLAP,
        h: barH,
      }),
      { fillColor: color },
    );
  }

  for (const tick of primitive.ticks) {
    rc.rLine(
      [
        new Coordinates({ x: barX + tick.pixelOffset, y: barY + barH }),
        new Coordinates({
          x: barX + tick.pixelOffset,
          y: barY + barH + primitive.tickLength,
        }),
      ],
      {
        strokeColor: "#000000",
        strokeWidth: SCALE_LEGEND_TICK_STROKE_WIDTH,
        lineDash: "solid",
      },
    );
    rc.rText(tick.mText, tick.labelPosition, "center");
  }

  if (primitive.noData) {
    rc.rRect(primitive.noData.rect, primitive.noData.style);
    rc.rText(primitive.noData.mText, primitive.noData.labelPosition, "left");
  }
}

function renderScaleLegendSteppedPrimitive(
  rc: RenderContext,
  primitive: FigureScaleLegendSteppedPrimitive,
): void {
  for (const step of primitive.steps) {
    rc.rRect(step.rect, step.style);
  }

  for (const label of primitive.labels) {
    rc.rText(label.mText, label.position, "center");
  }

  if (primitive.noData) {
    rc.rRect(primitive.noData.rect, primitive.noData.style);
    rc.rText(primitive.noData.mText, primitive.noData.labelPosition, "left");
  }
}

function interpolateColorStops(
  stops: { t: number; color: string }[],
  t: number,
): string {
  if (stops.length === 0) return "#000000";
  if (t <= stops[0].t) return stops[0].color;
  if (t >= stops[stops.length - 1].t) return stops[stops.length - 1].color;
  for (let i = 0; i < stops.length - 1; i++) {
    if (t >= stops[i].t && t <= stops[i + 1].t) {
      const segT = (t - stops[i].t) / (stops[i + 1].t - stops[i].t);
      return lerpHex(stops[i].color, stops[i + 1].color, segT);
    }
  }
  return stops[stops.length - 1].color;
}

function lerpHex(a: string, b: string, t: number): string {
  const ar = parseInt(a.slice(1, 3), 16);
  const ag = parseInt(a.slice(3, 5), 16);
  const ab = parseInt(a.slice(5, 7), 16);
  const br = parseInt(b.slice(1, 3), 16);
  const bg = parseInt(b.slice(3, 5), 16);
  const bb = parseInt(b.slice(5, 7), 16);
  const r = Math.round(ar + (br - ar) * t);
  const g = Math.round(ag + (bg - ag) * t);
  const bl = Math.round(ab + (bb - ab) * t);
  return `#${r.toString(16).padStart(2, "0")}${
    g.toString(16).padStart(2, "0")
  }${bl.toString(16).padStart(2, "0")}`;
}

////////////////////////////////////////////////////////////////////////////////
//                                                                            //
//    Figure Text Rendering (Pure Data - No .render() method)                //
//                                                                            //
////////////////////////////////////////////////////////////////////////////////

function renderFigureTextPrimitive(
  rc: RenderContext,
  primitive: FigureTextPrimitive,
): void {
  rc.rText(
    primitive.mText,
    primitive.alignRcd,
    primitive.alignH,
    primitive.alignV,
  );
}

////////////////////////////////////////////////////////////////////////////////
//                                                                            //
//    Label Rendering (Pure Data - No .render() method)                      //
//                                                                            //
////////////////////////////////////////////////////////////////////////////////

function renderChartHeaderPrimitive(
  rc: RenderContext,
  primitive: ChartHeaderPrimitive,
): void {
  rc.rText(
    primitive.mText,
    primitive.alignRcd,
    primitive.alignH,
    primitive.alignV,
  );
}

function renderConnectorPrimitive(
  rc: RenderContext,
  primitive: ChartConnectorPrimitive,
): void {
  renderLineWithArrowheads(
    rc,
    primitive.coords,
    primitive.style,
    primitive.arrowheads,
  );
}

function renderLineWithArrowheads(
  rc: RenderContext,
  pathCoords: Coordinates[],
  lineStyle: LineStyle,
  arrowheads: { start?: Arrowhead; end?: Arrowhead } | undefined,
): void {
  if (pathCoords.length < 2) return;

  rc.rLine(
    lineWithArrowheadsCoords(pathCoords, lineStyle.strokeWidth, arrowheads),
    lineStyle,
  );

  if (arrowheads?.start) {
    renderArrowhead(rc, arrowheads.start, lineStyle);
  }
  if (arrowheads?.end) {
    renderArrowhead(rc, arrowheads.end, lineStyle);
  }
}

function renderArrowhead(
  rc: RenderContext,
  arrowhead: Arrowhead,
  lineStyle: LineStyle,
): void {
  if (arrowhead.size === 0) return;
  rc.rLine(arrowheadCoords(arrowhead), lineStyle);
}

////////////////////////////////////////////////////////////////////////////////
//                                                                            //
//    Sankey Node Rendering                                                   //
//                                                                            //
////////////////////////////////////////////////////////////////////////////////

function renderSankeyNodePrimitive(
  rc: RenderContext,
  primitive: SankeyNodePrimitive,
): void {
  rc.rRect(primitive.rcd, {
    fillColor: primitive.fillColor,
  });

  if (primitive.label) {
    rc.rText(
      primitive.label.mText,
      primitive.label.position,
      primitive.label.alignH,
      "middle",
    );
  }
}

////////////////////////////////////////////////////////////////////////////////
//                                                                            //
//    Sankey Link Rendering                                                   //
//                                                                            //
////////////////////////////////////////////////////////////////////////////////

function renderSankeyLinkPrimitive(
  rc: RenderContext,
  primitive: SankeyLinkPrimitive,
): void {
  rc.rPath(primitive.pathSegments, primitive.pathStyle);
}

////////////////////////////////////////////////////////////////////////////////
//                                                                            //
//    Cascade Arrow Rendering                                                 //
//                                                                            //
////////////////////////////////////////////////////////////////////////////////

function renderCascadeArrowPrimitive(
  rc: RenderContext,
  primitive: ChartCascadeArrowPrimitive,
): void {
  rc.rPath(primitive.pathSegments, primitive.pathStyle);

  if (primitive.arrowhead) {
    const lineStyle: LineStyle = {
      strokeColor: primitive.pathStyle.stroke?.color ?? "black",
      strokeWidth: primitive.pathStyle.stroke?.width ?? 1,
      lineDash: "solid",
    };
    renderArrowhead(rc, primitive.arrowhead, lineStyle);
  }

  if (primitive.dataLabel) {
    renderDataLabel(rc, primitive.dataLabel);
  }
}

////////////////////////////////////////////////////////////////////////////////
//                                                                            //
//    Pie Slice Rendering                                                     //
//                                                                            //
////////////////////////////////////////////////////////////////////////////////

function renderPieSlicePrimitive(
  rc: RenderContext,
  primitive: PieSlicePrimitive,
): void {
  rc.rPath(primitive.pathSegments, primitive.pathStyle);
}

////////////////////////////////////////////////////////////////////////////////
//                                                                            //
//    Figure Label Rendering                                                  //
//                                                                            //
////////////////////////////////////////////////////////////////////////////////

function renderFigureLabelPrimitive(
  rc: RenderContext,
  primitive: FigureLabelPrimitive,
): void {
  const leader = figureLabelLeaderCoords(primitive);
  if (leader !== undefined && primitive.leaderLine !== undefined) {
    rc.rLine(leader, {
      strokeColor: primitive.leaderLine.strokeColor,
      strokeWidth: primitive.leaderLine.strokeWidth,
      lineDash: "solid",
    });
  }

  if (primitive.halo) {
    renderLabelBackground(
      rc,
      primitive.mText,
      primitive.position,
      primitive.alignH,
      primitive.alignV,
      primitive.halo,
    );
  }

  rc.rText(
    primitive.mText,
    primitive.position,
    primitive.alignH,
    primitive.alignV,
  );
}

////////////////////////////////////////////////////////////////////////////////
//                                                                            //
//    Table Line Rendering                                                    //
//                                                                            //
////////////////////////////////////////////////////////////////////////////////

function renderTableLinePrimitive(
  rc: RenderContext,
  primitive:
    | TableBorderPrimitive
    | TableGridPrimitive
    | TableHeaderBorderPrimitive,
): void {
  const lineStyle = {
    strokeColor: primitive.style.strokeColor,
    strokeWidth: primitive.style.strokeWidth,
    lineDash: "solid" as const,
  };
  for (const line of primitive.horizontalLines) {
    rc.rLine(
      [
        [line.x1, line.y],
        [line.x2, line.y],
      ],
      lineStyle,
    );
  }
  for (const line of primitive.verticalLines) {
    rc.rLine(
      [
        [line.x, line.y1],
        [line.x, line.y2],
      ],
      lineStyle,
    );
  }
}

////////////////////////////////////////////////////////////////////////////////
//                                                                            //
//    Markdown Block Rendering                                                //
//                                                                            //
////////////////////////////////////////////////////////////////////////////////

function renderMarkdownBlockPrimitive(
  rc: RenderContext,
  { background, bar, marker, texts }: MarkdownBlockPrimitive,
): void {
  if (background) {
    rc.rRect(background.rcd, { fillColor: background.color });
  }
  if (bar) {
    rc.rLine([bar.from, bar.to], {
      strokeColor: bar.color,
      strokeWidth: bar.strokeWidth,
      lineDash: "solid",
    });
  }
  if (marker) {
    renderMarkdownRun(rc, marker);
  }
  for (const text of texts) {
    // A text's boxes come before all its runs, so a padded box on one line
    // never covers the descenders of the line above.
    for (const box of text.boxes) {
      rc.rRect(box.rcd, { fillColor: box.color, rectRadius: box.radius });
    }
    for (const line of text.lines) {
      for (const run of line.runs) {
        renderMarkdownRun(rc, run);
      }
    }
  }
}

// The run's text is handed over with its baseline at its own top, so the
// place it is drawn at is the baseline.
function renderMarkdownRun(rc: RenderContext, run: MarkdownBlockRun): void {
  rc.rText(
    {
      lines: [{ text: run.text, w: run.width, y: 0 }],
      dims: new Dimensions({ w: run.width, h: run.ascent + run.descent }),
      ti: run.ti,
      rotation: "horizontal",
    },
    { x: run.x, y: run.baseline },
    "left",
    "top",
    run.link,
  );
  const underline = markdownRunUnderline(run);
  if (underline) {
    rc.rLine(underline.coords, underline.style);
  }
}

////////////////////////////////////////////////////////////////////////////////
//                                                                            //
//    Page Rendering                                                          //
//                                                                            //
////////////////////////////////////////////////////////////////////////////////

function renderPageBackgroundPrimitive(
  rc: RenderContext,
  { rcd, background }: PageBackgroundPrimitive,
): void {
  rc.rRect(rcd, { fillColor: getBackgroundBaseColor(background) });
  if (isPatternConfig(background)) {
    renderPattern(rc, rcd, background);
  }
}

function renderPageImagePrimitive(
  rc: RenderContext,
  { image, rcd, sourceRcd }: PageImagePrimitive,
): void {
  if (sourceRcd === undefined) {
    rc.rImage(image, rcd.x(), rcd.y(), rcd.w(), rcd.h());
  } else {
    rc.rImage(
      image,
      sourceRcd.x(),
      sourceRcd.y(),
      sourceRcd.w(),
      sourceRcd.h(),
      rcd.x(),
      rcd.y(),
      rcd.w(),
      rcd.h(),
    );
  }
}

function renderPageNumberPrimitive(
  rc: RenderContext,
  { badge, mText, position, alignH }: PageNumberPrimitive,
): void {
  if (badge) {
    if ("rcd" in badge) {
      rc.rRect(badge.rcd, {
        fillColor: badge.color,
        rectRadius: badge.rectRadius,
      });
    } else {
      rc.rPath(badge.path, { fill: { color: badge.color } });
    }
  }
  rc.rText(mText, position, alignH, "bottom");
}
