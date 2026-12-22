// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  type AlignH,
  type AlignV,
  Coordinates,
  cutRcd,
  type DataLabel,
  hitIdentity,
  type Primitive,
  RectCoordsDims,
  type ResolvedPointStyle,
  withDataLabelColor,
  withPaintedBounds,
  Z_INDEX,
} from "../deps.ts";
import { chartValueItem } from "../chart_items.ts";
import type { MappedValueCoordinate } from "./calculate_mapped_coordinates.ts";
import {
  type ContentGenerationContext,
  dataLabelBox,
  type ResolvedDataLabel,
  type ResolvedValue,
  type SubChartContent,
} from "./content_generation_types.ts";
import {
  type Orientation,
  slideOffCategoryAxisEnd,
} from "./orientation_helpers.ts";

export function generatePointPrimitives(
  mapped: MappedValueCoordinate[][],
  content: SubChartContent,
  ctx: ContentGenerationContext,
): Primitive[] {
  const primitives: Primitive[] = [];
  const { i_pane, i_tier, i_lane, nValues } = ctx.subChart;

  for (let i_value = 0; i_value < nValues; i_value++) {
    for (let i_series = 0; i_series < mapped.length; i_series++) {
      const mappedValue = mapped[i_series][i_value];
      const resolvedValue = content.resolvedValues[i_series][i_value];
      if (mappedValue === undefined || resolvedValue === undefined) {
        continue;
      }

      const pointStyle = resolvedValue.point;
      if (!pointStyle.show) continue;

      const pointBounds = new RectCoordsDims({
        x: mappedValue.coords.x() - pointStyle.radius,
        y: mappedValue.coords.y() - pointStyle.radius,
        w: pointStyle.radius * 2,
        h: pointStyle.radius * 2,
      });

      const label = resolvedValue.label;
      primitives.push(withPaintedBounds({
        type: "chart-data-point",
        key: `point-${i_pane}-${i_tier}-${i_lane}-${i_series}-${i_value}`,
        ...hitIdentity(
          chartValueItem(ctx.itemDataDimensions, resolvedValue.info),
          "marker",
          pointBounds,
        ),
        plotAreaRcd: ctx.subChart.plotAreaRcd,
        zIndex: Z_INDEX.CONTENT_POINT,
        meta: { value: resolvedValue.info },
        annotationGroup: pointStyle.annotationGroup,
        annotationBounds: pointStyle.annotationGroup
          ? cutRcd(pointBounds, ctx.subChart.plotAreaRcd)
          : undefined,
        coords: mappedValue.coords,
        style: pointStyle,
        dataLabel: label?.owner === "points"
          ? makePointDataLabel(
            {
              ...label,
              mText: withDataLabelColor(
                label.mText,
                pointStyle.dataLabel,
                { color: pointStyle.color, inside: false },
                ctx.figureBackground,
              ),
            },
            pointStyle.dataLabelPosition,
            mappedValue.coords,
            ctx.orientation,
            ctx.subChart.rcd,
          )
          : undefined,
      }));
    }
  }

  return primitives;
}

export function pointLabelPlace(
  centre: Coordinates,
  side: ResolvedPointStyle["dataLabelPosition"],
  offset: number,
): { position: Coordinates; alignH: AlignH; alignV: AlignV } {
  const cx = centre.x();
  const cy = centre.y();
  switch (side) {
    case "top":
      return {
        position: new Coordinates([cx, cy - offset]),
        alignH: "center",
        alignV: "bottom",
      };
    case "bottom":
      return {
        position: new Coordinates([cx, cy + offset]),
        alignH: "center",
        alignV: "top",
      };
    case "left":
      return {
        position: new Coordinates([cx - offset, cy]),
        alignH: "right",
        alignV: "middle",
      };
    case "right":
      return {
        position: new Coordinates([cx + offset, cy]),
        alignH: "left",
        alignV: "middle",
      };
  }
}

// A label beyond its point toward the start side of the value axis an
// orientation names, below it on a vertical one and left of it on a
// horizontal one, has its mirror beyond it toward the end side, which it
// takes where it would stand past that axis's start. Every other label
// stands on the end side or, centred on its value beside its point, slides.
export function pointLabelMirrorOffStart(
  side: ResolvedPointStyle["dataLabelPosition"],
  orientation: Orientation,
): ResolvedPointStyle["dataLabelPosition"] | undefined {
  return orientation === "vertical"
    ? side === "bottom" ? "top" : undefined
    : side === "left"
    ? "right"
    : undefined;
}

// A label beside its point along the category axis, left or right of it on a
// vertical chart and above or below it on a horizontal one, has its mirror on
// the point's other side, which it takes where it would stand past an end of
// that axis that makes no room. Every other label stands centred on its point
// along that axis and slides.
export function pointLabelMirrorAlongCategoryAxis(
  side: ResolvedPointStyle["dataLabelPosition"],
  orientation: Orientation,
): ResolvedPointStyle["dataLabelPosition"] | undefined {
  const mirrors: Partial<
    Record<
      ResolvedPointStyle["dataLabelPosition"],
      ResolvedPointStyle["dataLabelPosition"]
    >
  > = orientation === "vertical"
    ? { left: "right", right: "left" }
    : { top: "bottom", bottom: "top" };
  return mirrors[side];
}

// A label that would stand past the value axis's start takes its mirror, or,
// centred on its value beside its point, slides along the value axis until
// its box's start-side edge stands at the sub-chart's edge there, keeping its
// place across the axis. One that would stand past an end of the category
// axis that makes no room takes its mirror along that axis, or, centred on
// its point along it, slides along it until its box's edge stands at the
// sub-chart's edge at that end.
function makePointDataLabel(
  label: Extract<ResolvedDataLabel, { owner: "points" }>,
  dataLabelPosition: ResolvedValue["point"]["dataLabelPosition"],
  coords: Coordinates,
  orientation: Orientation,
  subChartRcd: RectCoordsDims,
): DataLabel {
  const valueMirror = label.movedOffStart
    ? pointLabelMirrorOffStart(dataLabelPosition, orientation)
    : undefined;
  const categoryMirror = label.movedOffCategoryEnd === undefined
    ? undefined
    : pointLabelMirrorAlongCategoryAxis(dataLabelPosition, orientation);
  const placed: DataLabel = {
    mText: label.mText,
    ...pointLabelPlace(
      coords,
      valueMirror ?? categoryMirror ?? dataLabelPosition,
      label.offset,
    ),
    halo: label.halo,
  };
  return slideOffCategoryAxisEnd(
    label.movedOffStart && valueMirror === undefined
      ? slideToValueAxisStart(placed, subChartRcd, orientation)
      : placed,
    categoryMirror === undefined ? label.movedOffCategoryEnd : undefined,
    subChartRcd,
    orientation,
  );
}

// A label slid along the value axis until its box's start-side edge stands at
// the sub-chart's edge there, keeping its place across the axis.
function slideToValueAxisStart(
  label: DataLabel,
  subChartRcd: RectCoordsDims,
  orientation: Orientation,
): DataLabel {
  const box = dataLabelBox(label, label);
  const position = orientation === "vertical"
    ? new Coordinates([
      label.position.x(),
      label.position.y() + subChartRcd.bottomY() - box.bottomY(),
    ])
    : new Coordinates([
      label.position.x() + subChartRcd.x() - box.x(),
      label.position.y(),
    ]);
  return { ...label, position };
}
