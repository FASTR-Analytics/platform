// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type { Pt } from "./types.ts";

export type CoordinatesOptions = Pt | [number, number] | Coordinates;

export type CoordsOffset =
  | (
    & {
      left?: number;
      top?: number;
    }
    & Not<{
      right: number;
      bottom: number;
    }>
  )
  | (
    & {
      left?: number;
      bottom?: number;
    }
    & Not<{
      right: number;
      top: number;
    }>
  )
  | (
    & {
      right?: number;
      top?: number;
    }
    & Not<{
      left: number;
      bottom: number;
    }>
  )
  | (
    & {
      right?: number;
      bottom?: number;
    }
    & Not<{
      left: number;
      top: number;
    }>
  );

export class Coordinates {
  private _x: number;
  private _y: number;

  constructor(coords: CoordinatesOptions) {
    if (coords instanceof Coordinates) {
      this._x = coords._x;
      this._y = coords._y;
      return;
    }
    if (Array.isArray(coords)) {
      if (coords.length === 2) {
        this._x = coords[0];
        this._y = coords[1];
        return;
      }
      throw new Error(`Bad Coordinates input: ${JSON.stringify(coords)}`);
    }
    if (typeof coords === "object") {
      this._x = coords.x;
      this._y = coords.y;
      return;
    }
    throw new Error(`Bad Coordinates input: ${JSON.stringify(coords)}`);
  }

  x(): number {
    return this._x;
  }

  y(): number {
    return this._y;
  }

  asArray(): [number, number] {
    return [this._x, this._y];
  }

  asObject(): Pt {
    return { x: this._x, y: this._y };
  }

  getOffsetted(
    offset: CoordsOffset | undefined,
    offsetScaleFactor?: number,
  ): Coordinates {
    if (!offset) {
      return this;
    }
    const sf = offsetScaleFactor ?? 1;
    return new Coordinates({
      x: this._x + ((offset.right ?? 0) - (offset.left ?? 0)) * sf,
      y: this._y + ((offset.bottom ?? 0) - (offset.top ?? 0)) * sf,
    });
  }
}

type Not<T> = {
  [P in keyof T]?: never;
};
