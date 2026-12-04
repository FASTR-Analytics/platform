// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type { ValueRange } from "../types.ts";

// A value within a millionth of a value range of a tick, of an end of the
// range or of the zero line stands on it. A millionth is above the noise
// values carry, float error and the single precision many sources store,
// whose shares of a whole sum to 100.00001, and below anything drawn: a
// hundredth of a pixel on a value axis ten thousand pixels long.
const NEAR_FRACTION = 1e-6;

export function nearDistance({ valueMin, valueMax }: ValueRange): number {
  return (valueMax - valueMin) * NEAR_FRACTION;
}

export function isNear(value: number, to: number, range: ValueRange): boolean {
  return Math.abs(value - to) <= nearDistance(range);
}

export function isInOrNearValueRange(
  value: number,
  range: ValueRange,
): boolean {
  const near = nearDistance(range);
  return value >= range.valueMin - near && value <= range.valueMax + near;
}

// The bounds a value axis's ticks must hold: the given ones less half the
// near distance at each end. So a bound that noise carried past a tick buys
// no further increment, and a bound the ticks leave past their end is near
// that end on the range the ticks make, which is shorter than the bounds' by
// no more than the near distance.
export function heldBounds(valueMin: number, valueMax: number): ValueRange {
  const half = nearDistance({ valueMin, valueMax }) / 2;
  return { valueMin: valueMin + half, valueMax: valueMax - half };
}
