// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type { Coordinates } from "./coordinates.ts";
import { Padding } from "./padding.ts";
import type { PaddingOptions } from "./padding.ts";
import { RectCoordsDims } from "./rect_coords_dims.ts";

export type DimensionsOptions =
  | {
    w: number;
    h: number;
  }
  | [number, number]
  | Dimensions;

export class Dimensions {
  private _w: number;
  private _h: number;

  constructor(dims: DimensionsOptions) {
    if (dims instanceof Dimensions) {
      this._w = dims._w;
      this._h = dims._h;
      return;
    }
    if (Array.isArray(dims)) {
      if (dims.length === 2) {
        this._w = dims[0];
        this._h = dims[1];
        return;
      }
      throw new Error(`Bad Dimensions input: ${JSON.stringify(dims)}`);
    }
    if (typeof dims === "object") {
      this._w = dims.w;
      this._h = dims.h;
      return;
    }
    throw new Error(`Bad Dimensions input: ${JSON.stringify(dims)}`);
  }

  w(): number {
    return this._w;
  }

  h(): number {
    return this._h;
  }

  asArray(): [number, number] {
    return [this._w, this._h];
  }

  asObject(): {
    w: number;
    h: number;
  } {
    return { w: this._w, h: this._h };
  }

  asRectCoordsDims(coords: Coordinates): RectCoordsDims {
    return new RectCoordsDims({
      x: coords.x(),
      y: coords.y(),
      w: this._w,
      h: this._h,
    });
  }

  getTransposed(): Dimensions {
    return new Dimensions({ w: this._h, h: this._w });
  }

  getPadded(pad: PaddingOptions): Dimensions {
    const p = new Padding(pad);
    return new Dimensions({
      w: this._w - p.totalPx(),
      h: this._h - p.totalPy(),
    });
  }

  getHeightToWidthRatio(): number {
    if (this._w === 0) {
      throw new Error("getHeightToWidthRatio: width is 0");
    }
    return this._h / this._w;
  }

  getWidthToHeightRatio(): number {
    if (this._h === 0) {
      throw new Error("getWidthToHeightRatio: height is 0");
    }
    return this._w / this._h;
  }
}
