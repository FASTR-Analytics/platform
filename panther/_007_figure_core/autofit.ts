// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  DEFAULT_MIN_FONT_SIZE_DU,
  type FigureFitReport,
  type FigureOverflowCause,
  isOverflow,
  type Measured,
} from "./deps.ts";
import type { FigureAutofitOptions } from "./types.ts";

const DEFAULT_FIGURE_MIN_SCALE = 0.5;

export type ResolvedFigureAutofitOptions = {
  minScale: number;
  maxScale: number;
  minFontSizeDu: number;
};

export type FitSearchConfig = {
  minScale: number;
  maxScale: number;
  minFontSizeDu: number;
  baseFontSizeDu: number;
};

// shrink-to-fit is the default: undefined / true both enable it. An explicit
// `false` opts out, and the fit search then has one rung, scale 1. It never
// grows (maxScale is clamped to 1).
export function resolveFigureAutofitOptions(
  autofit: boolean | FigureAutofitOptions | undefined,
): ResolvedFigureAutofitOptions {
  if (autofit === false) {
    return {
      minScale: 1,
      maxScale: 1,
      minFontSizeDu: DEFAULT_MIN_FONT_SIZE_DU,
    };
  }
  if (autofit === undefined || autofit === true) {
    return {
      minScale: DEFAULT_FIGURE_MIN_SCALE,
      maxScale: 1.0,
      minFontSizeDu: DEFAULT_MIN_FONT_SIZE_DU,
    };
  }
  return {
    minScale: autofit.minScale ?? DEFAULT_FIGURE_MIN_SCALE,
    maxScale: Math.min(autofit.maxScale ?? 1.0, 1.0),
    minFontSizeDu: autofit.minFontSizeDu ?? DEFAULT_MIN_FONT_SIZE_DU,
  };
}

// The shrink-to-fit floor: never shrink below the larger of minScale and the
// scale at which the base font would hit the min-font floor. Clamped to 1
// (shrink-to-fit never grows).
export function computeFloorScale(config: FitSearchConfig): number {
  const fromFont = config.baseFontSizeDu > 0
    ? config.minFontSizeDu / config.baseFontSizeDu
    : config.minScale;
  const floor = Math.max(config.minScale, fromFont);
  return Math.min(floor, config.maxScale, 1);
}

// The scale a figure's minimum height is measured at. A figure that opted out
// of shrink-to-fit draws at scale 1, so its minimum is its legibility floor at
// scale 1, never its natural height: the comfort between the two is space it
// can give up without overlapping.
export function resolveFigureFloorScale(
  autofit: boolean | FigureAutofitOptions | undefined,
  baseFontSizeDu: number,
): number {
  return computeFloorScale({
    ...resolveFigureAutofitOptions(autofit),
    baseFontSizeDu,
  });
}

// A minimum that grows by half the width it is given, asked at a quarter of
// its fixed point, reaches that point by isOverflow in 29 probes. The bound
// ends a minimum that outgrows every width by a changing excess, as a scene
// that places its content a share of its width past it does.
const SETTLE_PROBE_LIMIT = 64;

// A figure lays itself out in the width it is given, so its minimum width can
// grow with that width (a table's row headers take up to half its body, an
// axis's labels wrap at it), and a minimum wider than the width it was
// measured at need not be a width the figure fits at. Each such minimum is
// probed again as a width until one holds its own minimum, which is the
// settled minimum width. Its excess over the width it is probed at can grow
// before it settles, as an axis's labels unwrap one step at a time, so only an
// excess unchanged from one probe to the next ends the search: that minimum
// moves one-for-one with the width and lies past every width, as a scene built
// at its width does. There, and at the bound, the minimum at the width given
// stands.
export function settleMinWidth(
  width: number,
  minWidthAt: (width: number) => number,
): number {
  const atWidth = minWidthAt(width);
  let probed = width;
  let minWidth = atWidth;
  for (let probes = 1; isOverflow(minWidth, probed); probes++) {
    const next = minWidthAt(minWidth);
    if (!isOverflow(next, minWidth)) {
      return minWidth;
    }
    if (
      isSameLength(next - minWidth, minWidth - probed) ||
      probes === SETTLE_PROBE_LIMIT
    ) {
      return atWidth;
    }
    probed = minWidth;
    minWidth = next;
  }
  return atWidth;
}

function isSameLength(a: number, b: number): boolean {
  return !isOverflow(a, b) && !isOverflow(b, a);
}

export function getDiscreteScales(
  minScale: number,
  maxScale: number,
): number[] {
  const scales: number[] = [];
  for (let s = maxScale; s >= minScale; s -= 0.1) {
    scales.push(Math.round(s * 100) / 100);
  }
  return scales;
}

export function findOptimalScale(
  availableWidth: number,
  options: { minScale: number; maxScale: number },
  getMinWidthAtScale: (scale: number) => number,
): number {
  const scales = getDiscreteScales(options.minScale, options.maxScale);
  if (scales.length === 0) {
    return options.maxScale;
  }

  // Fast path probes the LADDER'S TOP RUNG, never a hardcoded 1.0: maxScale is
  // a cap the caller asked for, and content that fits at full size is exactly
  // the case a sub-1 cap exists to hold back. Using scales[0] (not maxScale
  // raw) keeps this probe on the same rung the search below would return, so
  // scale-keyed memo caches see one key per rung.
  const top = scales[0];
  if (!isOverflow(getMinWidthAtScale(top), availableWidth)) {
    return top;
  }

  let lo = 0;
  let hi = scales.length - 1;
  let bestScale = options.minScale;

  while (lo <= hi) {
    const mid = Math.floor((lo + hi) / 2);
    const scale = scales[mid];

    if (!isOverflow(getMinWidthAtScale(scale), availableWidth)) {
      bestScale = scale;
      hi = mid - 1;
    } else {
      lo = mid + 1;
    }
  }

  return bestScale;
}

export function findOptimalScaleForBounds(
  availableWidth: number,
  availableHeight: number,
  options: { minScale: number; maxScale: number },
  getSizeAtScale: (scale: number) => { minWidth: number; idealHeight: number },
): number {
  const scales = getDiscreteScales(options.minScale, options.maxScale);
  if (scales.length === 0) {
    return options.maxScale;
  }

  const fits = (scale: number) =>
    sizeFits(getSizeAtScale(scale), availableWidth, availableHeight);

  // Fast path probes the LADDER'S TOP RUNG, never a hardcoded 1.0 — see
  // findOptimalScale above for why the cap has to win here.
  const top = scales[0];
  if (fits(top)) {
    return top;
  }

  let lo = 0;
  let hi = scales.length - 1;
  let bestScale = options.minScale;

  while (lo <= hi) {
    const mid = Math.floor((lo + hi) / 2);
    const scale = scales[mid];

    if (fits(scale)) {
      bestScale = scale;
      hi = mid - 1;
    } else {
      lo = mid + 1;
    }
  }

  return bestScale;
}

// Per-call memoizer for scale-keyed computations. Constructed per call — not
// at module level — so the cache is correctly scoped and never leaks stale
// results across calls. Scale keys are exact (the discrete-scale ladder rounds
// its values, and floorScale comes from one computation), so Map equality holds.
export function memoizeByScale<T>(
  fn: (scale: number) => T,
): (scale: number) => T {
  const cache = new Map<number, T>();
  return (scale: number): T => {
    const cached = cache.get(scale);
    if (cached !== undefined) return cached;
    const result = fn(scale);
    cache.set(scale, result);
    return result;
  };
}

// Resolves the shrink-to-fit factor with a legibility floor: the largest rung
// that fits, never below the floor, and the floor where no rung fits.
export function findFitScaleWithFloor(
  availableWidth: number,
  availableHeight: number,
  config: FitSearchConfig,
  getSizeAtScale: (scale: number) => { minWidth: number; idealHeight: number },
): { fitScale: number; floorScale: number } {
  const floorScale = computeFloorScale(config);
  const fitScale = findOptimalScaleForBounds(
    availableWidth,
    availableHeight,
    { minScale: floorScale, maxScale: config.maxScale },
    getSizeAtScale,
  );
  return { fitScale, floorScale };
}

export type PlaceOverflowCauses = {
  slotOverflowCauses?: (FigureOverflowCause & { where: "slot" })[];
  subChartOverflowCauses?: (FigureOverflowCause & { where: "sub-chart" })[];
};

function namesPlaceOverflowCause(measured: PlaceOverflowCauses): boolean {
  return (measured.slotOverflowCauses?.length ?? 0) > 0 ||
    (measured.subChartOverflowCauses?.length ?? 0) > 0;
}

// The size function holds a pie's and a map's labels unwrapped, before any
// slot or sub-chart exists, so a pie past its slot or a map past its
// sub-chart shows in the measure alone: a rung whose measure names one does
// not fit, and the search steps down past it, to the first rung below whose
// floor fits and whose measure names none, or else to the floor.
export function stepDownPastPlaceCauses(
  search: { fitScale: number; floorScale: number },
  maxScale: number,
  fitsAt: (scale: number) => boolean,
  measureAt: (scale: number) => PlaceOverflowCauses,
): number {
  if (!namesPlaceOverflowCause(measureAt(search.fitScale))) {
    return search.fitScale;
  }
  return getDiscreteScales(search.floorScale, maxScale).find((scale) =>
    scale < search.fitScale && fitsAt(scale) &&
    !namesPlaceOverflowCause(measureAt(scale))
  ) ?? search.floorScale;
}

// A figure's members laid end to end along one axis, as its size along that
// axis holds them where their extent sets it: each member's extent, the
// extent between two neighbours, the extent beside them that no member takes,
// and the least the figure needs along the axis whatever its members, as a
// bottom legend or a title's widest word holds its width.
export type MembersAlongAxis = {
  extents: number[];
  between: number;
  beside: number;
  atLeast: number;
};

// The most of its members a figure holds along an axis in `available`,
// whichever they are: its largest counted first, beside everything else it
// needs there, and none where that alone does not fit.
function countMembersFitting(
  members: MembersAlongAxis,
  available: number,
): number {
  const fits = (need: number) =>
    !isOverflow(Math.max(members.atLeast, need), available);
  if (!fits(members.beside)) {
    return 0;
  }
  const largestFirst = members.extents.toSorted((a, b) => b - a);
  let need = members.beside;
  let count = 0;
  for (const extent of largestFirst) {
    need += extent + (count === 0 ? 0 : members.between);
    if (!fits(need)) {
      break;
    }
    count++;
  }
  return count;
}

function membersFitting(
  members: MembersAlongAxis | undefined,
  available: number,
): { members?: { count: number; fitCount: number } } {
  return members === undefined || members.extents.length === 0 ? {} : {
    members: {
      count: members.extents.length,
      fitCount: countMembersFitting(members, available),
    },
  };
}

// A figure's "figure" causes, height then width. The search draws a figure
// above its floor scale only at a rung that fits, so one that does not fit is
// at its floor, and its floor is stated as one rect it fits: where the floor
// is wider than the rect, the settled minimum width, and the height at the
// width it needs. `floorSizeAt` is the size function at the floor scale, in a
// rect of the width given, with the members it lays end to end along each
// axis where their extent sets its size there. The members that fit the
// rect's width are counted at that width, and those that fit its height at
// the width the height is stated at.
export function floorOverflowCauses(
  availableWidth: number,
  availableHeight: number,
  { fitScale, floorScale }: { fitScale: number; floorScale: number },
  floorSizeAt: (width: number) => {
    minWidth: number;
    idealHeight: number;
    membersAlong?: Partial<Record<"height" | "width", MembersAlongAxis>>;
  },
): Extract<FigureOverflowCause, { where: "figure" }>[] {
  if (fitScale !== floorScale) {
    return [];
  }
  // The height is read at the width settleMinWidth settles on, which it has
  // already measured.
  const sizeAt = memoizeByScale(floorSizeAt);
  const atWidth = sizeAt(availableWidth);
  const widthNeed = isOverflow(atWidth.minWidth, availableWidth)
    ? settleMinWidth(availableWidth, (width) => sizeAt(width).minWidth)
    : undefined;
  const atNeededWidth = sizeAt(widthNeed ?? availableWidth);
  return [
    ...(isOverflow(atNeededWidth.idealHeight, availableHeight)
      ? [{
        where: "figure" as const,
        axis: "height" as const,
        need: atNeededWidth.idealHeight,
        available: availableHeight,
        ...membersFitting(
          atNeededWidth.membersAlong?.height,
          availableHeight,
        ),
      }]
      : []),
    ...(widthNeed === undefined ? [] : [{
      where: "figure" as const,
      axis: "width" as const,
      need: widthNeed,
      available: availableWidth,
      ...membersFitting(atWidth.membersAlong?.width, availableWidth),
    }]),
  ];
}

// The fit report states the figure's size at the scale it is drawn at, how
// snug the drawing is, and its natural height at scale 1, which a figure whose
// size function holds its floor rather than its natural height, as a chart's
// does, passes as `naturalH`.
export function runFitSearch<
  TMeasured extends Measured<unknown> & PlaceOverflowCauses,
>(
  availableWidth: number,
  availableHeight: number,
  config: FitSearchConfig,
  getSizeAtScale: (scale: number) => { minWidth: number; idealHeight: number },
  getSizeInWidth: (
    scale: number,
    width: number,
  ) => {
    minWidth: number;
    idealHeight: number;
    membersAlong?: Partial<Record<"height" | "width", MembersAlongAxis>>;
  },
  measureAtScale: (scale: number) => TMeasured,
  naturalH?: number,
): TMeasured & {
  fitReport: FigureFitReport;
  floorOverflowCauses: Extract<FigureOverflowCause, { where: "figure" }>[];
} {
  const getSize = memoizeByScale(getSizeAtScale);
  const measureAt = memoizeByScale(measureAtScale);
  const search = findFitScaleWithFloor(
    availableWidth,
    availableHeight,
    config,
    getSize,
  );
  const fit = {
    fitScale: stepDownPastPlaceCauses(
      search,
      config.maxScale,
      (scale) => sizeFits(getSize(scale), availableWidth, availableHeight),
      measureAt,
    ),
    floorScale: search.floorScale,
  };
  return {
    ...measureAt(fit.fitScale),
    fitReport: {
      ...fit,
      minW: getSize(fit.fitScale).minWidth,
      minH: getSize(fit.fitScale).idealHeight,
      naturalH: naturalH ?? getSize(1.0).idealHeight,
    },
    floorOverflowCauses: floorOverflowCauses(
      availableWidth,
      availableHeight,
      fit,
      (width) => getSizeInWidth(fit.floorScale, width),
    ),
  };
}

function sizeFits(
  size: { minWidth: number; idealHeight: number },
  availableWidth: number,
  availableHeight: number,
): boolean {
  return !isOverflow(size.minWidth, availableWidth) &&
    !isOverflow(size.idealHeight, availableHeight);
}
