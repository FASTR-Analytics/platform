// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type {
  Affine,
  AlignH,
  AlignV,
  ColorAdjustmentStrategy,
  ColorKeyOrString,
  CoordinatesOptions,
  Dimensions,
  RectCoordsDimsOptions,
  TextInfoUnkeyed,
} from "./deps.ts";

export type MeasuredText = {
  lines: MeasuredTextLine[];
  dims: Dimensions;
  ti: TextInfoUnkeyed;
  rotation: "horizontal" | "anticlockwise" | "clockwise";
};

export type MeasuredTextLine = {
  text: string;
  w: number;
  y: number;
};

export type LineStyle = {
  show?: boolean;
  strokeWidth: number;
  strokeColor: ColorKeyOrString;
  lineDash: "solid" | "dashed";
};

export type RectStyle = {
  show?: boolean;
  fillColor: ColorKeyOrString;
  strokeColor?: ColorKeyOrString;
  strokeWidth?: number;
  rectRadius?: number;
};

export type AreaStyle = {
  show?: boolean;
  to: "zero-line" | "previous-series-or-zero" | "previous-series-or-skip";
  fillColor: ColorKeyOrString;
  fillColorAdjustmentStrategy: ColorAdjustmentStrategy;
};

export const POINT_TYPES: PointType[] = [
  "circle",
  "crossRot",
  "rectRot",
  "cross",
  "rect",
  "triangle",
];

export type PointType =
  | "circle"
  | "crossRot"
  | "rectRot"
  | "cross"
  | "rect"
  | "triangle";

export type PointStyle = {
  show?: boolean;
  pointStyle: PointType;
  radius: number;
  color: ColorKeyOrString;
  strokeWidth: number;
  innerColorStrategy: ColorAdjustmentStrategy;
  dataLabelPosition: "top" | "left" | "bottom" | "right";
};

export type PathSegment =
  | { type: "moveTo"; x: number; y: number }
  | { type: "lineTo"; x: number; y: number }
  | {
    type: "bezierCurveTo";
    cp1x: number;
    cp1y: number;
    cp2x: number;
    cp2y: number;
    x: number;
    y: number;
  };

export type PathStyle = {
  fill?: {
    color: ColorKeyOrString;
    fillRule?: "nonzero" | "evenodd";
  };
  stroke?: {
    color: ColorKeyOrString;
    width: number;
    lineDash?: "solid" | "dashed"; // dash pattern derives from width
    //   (×5 on / ×4 off), matching LineStyle's convention
  };
};

export type RenderContext = {
  mText: (
    text: string | null | undefined,
    ti: TextInfoUnkeyed,
    maxWidth: number,
    opts?: {
      rotation?: "horizontal" | "anticlockwise" | "clockwise";
      // Keep runs of spaces and a line's leading whitespace as written, where
      // by default each run is drawn as one space and a line is trimmed.
      preserveWhitespace?: boolean;
    },
  ) => MeasuredText;

  // A RectCoordsDimsOptions position is a box: the anchor is resolved from it
  // per alignH/alignV (getRectAlignmentCoords). A CoordinatesOptions position
  // is a pre-computed anchor point used as-is.
  rText: (
    mText: MeasuredText,
    coordsOrBounds: CoordinatesOptions | RectCoordsDimsOptions,
    alignH: AlignH,
    alignV?: AlignV,
    link?: string,
  ) => void;

  rLine: (coordArray: CoordinatesOptions[], s: LineStyle) => void;

  rArea: (coordArray: CoordinatesOptions[], s: AreaStyle) => void;

  rRect: (rcd: RectCoordsDimsOptions, s: RectStyle) => void;

  rPoint: (coords: CoordinatesOptions, s: PointStyle) => void;

  rImage: {
    (
      image: HTMLImageElement | HTMLCanvasElement | string,
      dx: number,
      dy: number,
      dw: number,
      dh: number,
    ): void;
    (
      image: HTMLImageElement | HTMLCanvasElement | string,
      sx: number,
      sy: number,
      sw: number,
      sh: number,
      dx: number,
      dy: number,
      dw: number,
      dh: number,
    ): void;
  };

  rPath: (segments: PathSegment[], style: PathStyle) => void;

  withClip: (bounds: RectCoordsDimsOptions, fn: () => void) => void;

  // A group alpha: what fn paints composites over what is beneath it at
  // alpha. Nested calls multiply.
  withOpacity: (alpha: number, fn: () => void) => void;

  // What fn draws is mapped by the affine, then by the transform in force.
  // Nested calls compose.
  withTransform: (affine: Affine, fn: () => void) => void;
};

// The widest run of a text that cannot break: wrapped at no width, each run
// stands on a line of its own.
export function measureWidestWord(
  rc: RenderContext,
  text: string | undefined,
  ti: TextInfoUnkeyed,
): number {
  return rc.mText(text, ti, 0).dims.w();
}
