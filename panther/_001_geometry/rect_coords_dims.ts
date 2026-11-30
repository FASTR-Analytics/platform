// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { assertNever } from "./deps.ts";
import { getAlignedX, getAlignedY } from "./alignment.ts";
import type { AlignH, AlignV } from "./alignment.ts";
import { Coordinates } from "./coordinates.ts";
import type { Dimensions } from "./dimensions.ts";
import { isOverflow } from "./overflow.ts";
import { Padding } from "./padding.ts";
import type { PaddingOptions } from "./padding.ts";
import type { Rect } from "./types.ts";

export type RectCoordsDimsOptions =
  | Rect
  | RectCoordsDims
  | [number, number, number, number];

export class RectCoordsDims {
  private _x: number;
  private _y: number;
  private _w: number;
  private _h: number;

  constructor(rcd: RectCoordsDimsOptions) {
    if (rcd instanceof RectCoordsDims) {
      this._x = rcd._x;
      this._y = rcd._y;
      this._w = rcd._w;
      this._h = rcd._h;
      return;
    }
    if (Array.isArray(rcd)) {
      if (rcd.length === 4) {
        this._x = rcd[0];
        this._y = rcd[1];
        this._w = rcd[2];
        this._h = rcd[3];
        return;
      }
      throw new Error(`Bad RectCoordsDims input: ${JSON.stringify(rcd)}`);
    }
    if (typeof rcd === "object") {
      this._x = rcd.x;
      this._y = rcd.y;
      this._w = rcd.w;
      this._h = rcd.h;
      return;
    }
    throw new Error(`Bad RectCoordsDims input: ${JSON.stringify(rcd)}`);
  }

  x(): number {
    return this._x;
  }

  y(): number {
    return this._y;
  }

  w(): number {
    return this._w;
  }

  h(): number {
    return this._h;
  }

  centerX(): number {
    return this._x + this._w / 2;
  }

  rightX(): number {
    return this._x + this._w;
  }

  centerY(): number {
    return this._y + this._h / 2;
  }

  bottomY(): number {
    return this._y + this._h;
  }

  topLeftCoords(): Coordinates {
    return new Coordinates([this.x(), this.y()]);
  }

  topCenterCoords(): Coordinates {
    return new Coordinates([this.centerX(), this.y()]);
  }

  topRightCoords(): Coordinates {
    return new Coordinates([this.rightX(), this.y()]);
  }

  bottomLeftCoords(): Coordinates {
    return new Coordinates([this.x(), this.bottomY()]);
  }

  bottomCenterCoords(): Coordinates {
    return new Coordinates([this.centerX(), this.bottomY()]);
  }

  bottomRightCoords(): Coordinates {
    return new Coordinates([this.rightX(), this.bottomY()]);
  }

  leftCenterCoords(): Coordinates {
    return new Coordinates([this.x(), this.centerY()]);
  }

  rightCenterCoords(): Coordinates {
    return new Coordinates([this.rightX(), this.centerY()]);
  }

  centerCoords(): Coordinates {
    return new Coordinates([this.centerX(), this.centerY()]);
  }

  asArray(): [number, number, number, number] {
    return [this._x, this._y, this._w, this._h];
  }

  asObject(): Rect {
    return { x: this._x, y: this._y, w: this._w, h: this._h };
  }

  contains(x: number, y: number): boolean {
    return (
      x >= this._x && y >= this._y && x <= this.rightX() && y <= this.bottomY()
    );
  }

  getPadded(pad: PaddingOptions): RectCoordsDims {
    const p = new Padding(pad);
    return new RectCoordsDims({
      x: this._x + p.pl(),
      y: this._y + p.pt(),
      w: this._w - p.totalPx(),
      h: this._h - p.totalPy(),
    });
  }

  getAdjusted(
    adjustments: Partial<Rect> | ((prev: RectCoordsDims) => Partial<Rect>),
  ): RectCoordsDims {
    const adj = typeof adjustments === "function"
      ? adjustments(this)
      : adjustments;
    return new RectCoordsDims({
      x: adj.x ?? this._x,
      y: adj.y ?? this._y,
      w: adj.w ?? this._w,
      h: adj.h ?? this._h,
    });
  }

  getScaledAndCenteredInnerDimsAsRcd(dims: Dimensions): RectCoordsDims {
    if (dims.w() <= 0 || dims.h() <= 0) {
      throw new Error(
        `Inner dimensions must be positive to scale: ${dims.w()} x ${dims.h()}`,
      );
    }
    const heightBound = dims.h() / dims.w() > this._h / this._w;
    return getInnerPositioned(
      this,
      heightBound ? (dims.w() / dims.h()) * this._h : this._w,
      heightBound ? this._h : (dims.h() / dims.w()) * this._w,
      "center",
      "middle",
    );
  }

  getInnerPositionedRcd1Arg(
    innerDims: Dimensions,
    position:
      | "center"
      | "left"
      | "right"
      | "top"
      | "bottom"
      | "top-left"
      | "top-center"
      | "top-right"
      | "bottom-left"
      | "bottom-center"
      | "bottom-right",
  ): RectCoordsDims {
    switch (position) {
      case "center":
        return this.getInnerPositionedRcd2Args(innerDims, "center", "middle");
      case "left":
        return this.getInnerPositionedRcd2Args(innerDims, "left", "middle");
      case "right":
        return this.getInnerPositionedRcd2Args(innerDims, "right", "middle");
      case "top":
        return this.getInnerPositionedRcd2Args(innerDims, "center", "top");
      case "bottom":
        return this.getInnerPositionedRcd2Args(innerDims, "center", "bottom");
      case "top-left":
        return this.getInnerPositionedRcd2Args(innerDims, "left", "top");
      case "top-center":
        return this.getInnerPositionedRcd2Args(innerDims, "center", "top");
      case "top-right":
        return this.getInnerPositionedRcd2Args(innerDims, "right", "top");
      case "bottom-left":
        return this.getInnerPositionedRcd2Args(innerDims, "left", "bottom");
      case "bottom-center":
        return this.getInnerPositionedRcd2Args(innerDims, "center", "bottom");
      case "bottom-right":
        return this.getInnerPositionedRcd2Args(innerDims, "right", "bottom");
      default:
        return assertNever(position);
    }
  }

  getInnerPositionedRcd2Args(
    innerDims: Dimensions,
    horizontalPosition: AlignH,
    verticalPosition: AlignV,
  ): RectCoordsDims {
    return getInnerPositioned(
      this,
      innerDims.w(),
      innerDims.h(),
      horizontalPosition,
      verticalPosition,
    );
  }
}

function getInnerPositioned(
  outer: RectCoordsDims,
  innerW: number,
  innerH: number,
  alignH: AlignH,
  alignV: AlignV,
): RectCoordsDims {
  if (isOverflow(innerW, outer.w()) || isOverflow(innerH, outer.h())) {
    throw new Error(
      `Inner ${innerW} x ${innerH} does not fit outer ${outer.w()} x ${outer.h()}`,
    );
  }
  return new RectCoordsDims({
    x: getAlignedX(outer.x(), outer.w() - innerW, alignH),
    y: getAlignedY(outer.y(), outer.h() - innerH, alignV),
    w: innerW,
    h: innerH,
  });
}
