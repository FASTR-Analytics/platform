// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type {
  DirectionalExtents,
  LabelCandidate,
  LabelGeometry,
  LabelMode,
  MergedPieStyle,
  OutsideLabelPlacement,
  PieLabelMode,
  RectCoordsDims,
  RenderContext,
} from "../deps.ts";
import {
  buildAutoFormatter,
  buildDataLabelTextStyle,
  circleTrack,
  Coordinates,
  insideLabelBoxDims,
  placeNearestBoxes,
  placeOutsideBoxes,
} from "../deps.ts";
import type { PieDataTransformed } from "../types.ts";
import {
  type LaidOutPie,
  layOutPie,
  type PieIndices,
  sliceId,
} from "./generate_pie_slice_primitives.ts";
import {
  circleEdgeAtY,
  polarPoint,
  type SilhouetteExtents,
  wedgeFitsBox,
} from "./pie_geometry.ts";

// pie.labelMode already names a REGION, so it maps onto the shared vocabulary
// one-to-one. The conversion still lives in one place, mirroring map's.
export function toPieLabelMode(mode: PieLabelMode): LabelMode {
  return mode;
}

// A pie label candidate plus the one slice fact the budget placer needs that
// LabelCandidate cannot carry: the slice's bearing, so anchors can be re-derived
// at any trial radius without re-measuring text.
export type PieLabelEntry = {
  candidate: LabelCandidate;
  midAngle: number;
  // The raw string, so the fit ladder can re-measure it at a trial wrap width
  // without going back to the slice.
  text: string;
};

// The label-bearing facts of one slice, shared by the drawn candidates and
// the autofit floor budget so the two can never disagree on which labels
// exist or what they say.
export type PieLabelSpec = {
  id: string;
  item: LaidOutPie["slices"][number]["item"];
  text: string;
  midAngle: number;
  sweepRadians: number;
  dl: LabelCandidate["dataLabel"];
  markColor: LabelCandidate["markColor"];
};

export function collectPieLabelSpecs(
  pie: LaidOutPie,
  mergedStyle: MergedPieStyle,
): PieLabelSpec[] {
  const formatter = mergedStyle.content.slices.textFormatter;
  // The default label is "<series> <percent>", with the decimal count chosen
  // once across the pie's shares so sibling slices agree.
  const autoPercent = buildAutoFormatter(
    pie.slices.filter((s) => !s.isRemainder).map((s) => s.share),
    "percent",
  );

  const specs: PieLabelSpec[] = [];
  for (const slice of pie.slices) {
    if (slice.isRemainder) continue;
    const dl = slice.style.dataLabel;
    if (!slice.style.show || !dl.show) continue;

    const text = formatter !== "none"
      ? formatter(slice.info)
      : slice.seriesMember
      ? `${slice.seriesMember.label} ${autoPercent(slice.share)}`
      : autoPercent(slice.share);
    if (!text) continue;

    specs.push({
      id: sliceId(slice),
      item: slice.item,
      text,
      midAngle: (slice.angles.startAngle + slice.angles.endAngle) / 2,
      sweepRadians: slice.angles.endAngle - slice.angles.startAngle,
      dl,
      markColor: slice.style.fillColor,
    });
  }
  return specs;
}

export function buildPieLabelCandidates(
  rc: RenderContext,
  pie: LaidOutPie,
  mergedStyle: MergedPieStyle,
  slotRcd: RectCoordsDims,
): PieLabelEntry[] {
  const { cx, cy, innerR, outerR } = pie.geometry;

  const entries: PieLabelEntry[] = [];
  for (const spec of collectPieLabelSpecs(pie, mergedStyle)) {
    const { id, item, text, midAngle, sweepRadians, dl, markColor } = spec;
    const anchor = polarPoint(cx, cy, (innerR + outerR) / 2, midAngle);
    // The leader starts where THIS slice meets the arc, not where the label's
    // final row does: a stub at the label's own y would sit on the circle but
    // point at whichever slice happens to be there, losing the association the
    // leader exists to make.
    const leaderOrigin = polarPoint(cx, cy, outerR, midAngle);
    // Derived from the mid-angle rather than the drawn angles so the test is
    // independent of draw direction.
    const halfSweep = Math.abs(sweepRadians) / 2;

    entries.push({
      candidate: {
        id,
        item,
        mText: rc.mText(
          text,
          buildDataLabelTextStyle(mergedStyle.text.dataLabels, dl),
          slotRcd.w() * mergedStyle.pie.labelWrapFraction,
        ),
        anchor: new Coordinates([anchor.x, anchor.y]),
        leaderOrigin: new Coordinates([leaderOrigin.x, leaderOrigin.y]),
        fitsInside: (w, h) =>
          wedgeFitsBox(
            innerR,
            outerR,
            midAngle - halfSweep,
            midAngle + halfSweep,
            { x: anchor.x - cx, y: anchor.y - cy },
            w,
            h,
            // The label is judged against the DRAWN slice, so a gap narrows
            // the room by its own half-width, just as it narrows the fill.
            mergedStyle.pie.sliceGap / 2,
          ),
        dataLabel: dl,
        markColor,
        // Decided once, from the bearing alone — an anchor-vs-centre test at
        // emission absorbs the ~1e-16 cos term at midAngle ±π/2 into the
        // absolute cx and lands on the wrong flank (adversarial review F1).
        outsideSide: Math.cos(midAngle) <= 0 ? "left" : "right",
      },
      midAngle,
      text,
    });
  }

  return entries;
}

// Never — and this is an invariant, not a default anyone may relax. On a pie
// the angular order is not a seed to be improved, it IS the meaning: a slice's
// label has to sit beside its own slice, so exchanging two labels' track slots
// would move a label away from the thing it names. Pie measures zero crossing
// leaders on every case under this placer because the placement is right, not
// because it got lucky, and tests/place_outside_nearest_test.ts pins it.
const PIE_UNTANGLES_LEADERS = false;

// A pie's silhouette is a disc, so its track is analytically a circle of
// radius outerR + calloutMargin about the disc centre. The circle is a
// CONSEQUENCE of the shape, never the model.
//
// A partial sweep (a gauge) keeps the whole circle here, along with
// `outsideStrip` and `circleEdgeAtY` below: the outside-label FRAME stays
// notionally circular even when the drawn sector is not. That is conservative,
// not wrong — anchors come from slice mid-angles so they stay inside the sweep,
// and `pieExtentsAt` measures the boxes the placer actually produced, so sizing
// and centring stay correct. A gauge's labels simply get marginally more room
// than they need. Do not narrow it to the sector without a visual target.
function pieTrack(
  cx: number,
  cy: number,
  outerR: number,
  mergedStyle: MergedPieStyle,
): LabelGeometry["outsideTrack"] {
  return {
    track: circleTrack(cx, cy, outerR, mergedStyle.pie.calloutMargin),
    clearanceFloor: mergedStyle.pie.labelClearanceFloor,
    alignmentSwitchAngleDeg: mergedStyle.pie.labelAlignmentSwitchAngle,
  };
}

// Pie's geometry hooks. outsideEdgeAtY is analytic where map ray-casts, and it
// gives BETTER leader lines than a fixed radial offset: every line starts
// exactly on the arc. It is the FLANK path's hook and stays wired either way —
// `outsideTrack` is what selects the nearest-point placer.
export function buildPieLabelGeometry(
  pie: LaidOutPie,
  slotRcd: RectCoordsDims,
  mergedStyle: MergedPieStyle,
  placement: OutsideLabelPlacement,
): LabelGeometry {
  const { cx, cy, outerR } = pie.geometry;
  return {
    hostRcd: slotRcd,
    centerX: cx,
    outsideStrip: { minY: cy - outerR, maxY: cy + outerR },
    outsideEdgeAtY: (side, y) => circleEdgeAtY(cx, cy, outerR, side, y),
    outsideClearance: mergedStyle.pie.calloutMargin,
    untangleLeaders: PIE_UNTANGLES_LEADERS,
    outsideTrack: placement === "nearest"
      ? pieTrack(cx, cy, outerR, mergedStyle)
      : undefined,
  };
}

// Top-left of one label's TEXT box, which is all the extents pass needs and the
// one shape both placers can state. (The flank placer's OutsidePlacedBox is
// this plus its side, so it satisfies it as-is.)
export type PieOutsideBox = { x: number; y: number };

// Places every frozen-outside label at content scale s in a frame centred on
// (cx, cy), through the same placer core the driver draws with — the reserve IS
// the draw (one placer). Anchors are re-derived analytically from each
// slice's bearing; text is never re-measured.
//
// Undefined only under "nearest", and only when the track at this s cannot hold
// the labels: that is the flank-fallback signal, not an error.
export function placePieOutsideBoxesAt(
  outside: PieLabelEntry[],
  s: number,
  cx: number,
  cy: number,
  clampedInnerRadiusRatio: number,
  mergedStyle: MergedPieStyle,
  placement: OutsideLabelPlacement,
): PieOutsideBox[] | undefined {
  const midR = (s * clampedInnerRadiusRatio + s) / 2;
  const gap = mergedStyle.pie.labelCollision.gap;
  const calloutMargin = mergedStyle.pie.calloutMargin;
  const anchorOf = (e: PieLabelEntry) => polarPoint(cx, cy, midR, e.midAngle);

  if (placement === "nearest") {
    const nearest = placeNearestBoxes(
      outside.map((e) => ({
        anchor: anchorOf(e),
        width: e.candidate.mText.dims.w(),
        height: e.candidate.mText.dims.h(),
        padLeft: e.candidate.dataLabel.padding.pl(),
        padRight: e.candidate.dataLabel.padding.pr(),
        padTop: e.candidate.dataLabel.padding.pt(),
        padBottom: e.candidate.dataLabel.padding.pb(),
      })),
      circleTrack(cx, cy, s, calloutMargin),
      {
        gap,
        clearance: calloutMargin,
        clearanceFloor: mergedStyle.pie.labelClearanceFloor,
        alignmentSwitchAngleDeg: mergedStyle.pie.labelAlignmentSwitchAngle,
        untangleLeaders: PIE_UNTANGLES_LEADERS,
      },
    );
    if (nearest.kind !== "ok") return undefined;
    return nearest.boxes.map((box, i) => {
      const w = outside[i].candidate.mText.dims.w();
      const h = outside[i].candidate.mText.dims.h();
      return {
        x: box.align.h === "left"
          ? box.position.x
          : box.align.h === "right"
          ? box.position.x - w
          : box.position.x - w / 2,
        y: box.position.y - h / 2,
      };
    });
  }

  return placeOutsideBoxes(
    outside.map((e) => {
      const anchor = anchorOf(e);
      return {
        anchorX: anchor.x,
        anchorY: anchor.y,
        width: e.candidate.mText.dims.w(),
        height: e.candidate.mText.dims.h(),
        padLeft: e.candidate.dataLabel.padding.pl(),
        padRight: e.candidate.dataLabel.padding.pr(),
        side: e.candidate.outsideSide,
      };
    }),
    {
      centerX: cx,
      outsideStrip: { minY: cy - s, maxY: cy + s },
      outsideEdgeAtY: (side, y) => circleEdgeAtY(cx, cy, s, side, y),
      outsideClearance: calloutMargin,
    },
    gap,
  );
}

// The label terms of the autofit floor, measured UNWRAPPED
// (maxWidth Infinity) so the floor is exactly proportional to the font scale
// (monotone) and has no slot dependence (no circularity). Under
// `labelMode: "inside"`, budgets each label's inside box alone; otherwise
// budgets every shown label as outside: with no slot in existence there is
// nothing to resolve `auto` against, and the conservative side is the only
// safe one; the draw freezes at s0, so floor ≥ draw.
export type PieLabelFloorBudget = {
  // Extra width beyond the content disc that outside labels demand.
  horizontal: number;
  // Extra height. What this MEANS differs by placer, and so does how the
  // consumer combines it:
  //   flank    the tallest single-flank stack, which the slot must be at least
  //            as tall as — outside labels can outgrow the disc vertically.
  //   nearest  labels sit above and below the content as well as beside it, so
  //            the demand is ADDITIVE: the slot must be the content plus this.
  vertical: number;
  // The widest and the tallest box an inside label draws. Inside labels are
  // confined to the slot, so it must be at least this wide and this tall: a
  // floor of its own, never added to the content's. Zero unless every label
  // is inside: `auto` keeps a label inside only when its text fits its own
  // slice, which lies inside the slot.
  insideBoxWidth: number;
  insideBoxHeight: number;
};

export function calculatePieLabelFloorBudget(
  rc: RenderContext,
  data: PieDataTransformed,
  mergedStyle: MergedPieStyle,
  indicesPerPie: PieIndices[],
): PieLabelFloorBudget {
  const mode = toPieLabelMode(mergedStyle.pie.labelMode);
  if (mode === "none") {
    return {
      horizontal: 0,
      vertical: 0,
      insideBoxWidth: 0,
      insideBoxHeight: 0,
    };
  }
  const gap = mergedStyle.pie.labelCollision.gap;
  const calloutMargin = mergedStyle.pie.calloutMargin;
  const nearest = mergedStyle.pie.outsideLabelPlacement === "nearest";

  let maxLeftW = 0;
  let maxRightW = 0;
  let tallestStack = 0;
  // Nearest-point labels can land on any side, so the floor is side-blind:
  // the widest and the tallest label, budgeted on both sides. Still unwrapped,
  // still monotone in the font scale, still free of any slot dependence — the
  // three properties that make a floor sound.
  let maxW = 0;
  let maxH = 0;
  let insideBoxWidth = 0;
  let insideBoxHeight = 0;
  for (const indices of indicesPerPie) {
    // Angles are geometry-independent; a unit disc is enough to collect specs.
    const pie = layOutPie(data, mergedStyle, indices, {
      cx: 0,
      cy: 0,
      innerR: 0,
      outerR: 1,
    });
    let leftStack = 0;
    let rightStack = 0;
    let nLeft = 0;
    let nRight = 0;
    for (const spec of collectPieLabelSpecs(pie, mergedStyle)) {
      const mText = rc.mText(
        spec.text,
        buildDataLabelTextStyle(mergedStyle.text.dataLabels, spec.dl),
        Infinity,
      );
      const pad = spec.dl.padding;
      const w = mText.dims.w() + pad.pl() + pad.pr();
      const h = mText.dims.h();
      maxW = Math.max(maxW, w);
      maxH = Math.max(maxH, h + pad.pt() + pad.pb());
      const insideBox = insideLabelBoxDims(mText, spec.dl);
      insideBoxWidth = Math.max(insideBoxWidth, insideBox.w());
      insideBoxHeight = Math.max(insideBoxHeight, insideBox.h());
      if (Math.cos(spec.midAngle) <= 0) {
        maxLeftW = Math.max(maxLeftW, w);
        leftStack += h;
        nLeft++;
      } else {
        maxRightW = Math.max(maxRightW, w);
        rightStack += h;
        nRight++;
      }
    }
    tallestStack = Math.max(
      tallestStack,
      leftStack + Math.max(0, nLeft - 1) * gap,
      rightStack + Math.max(0, nRight - 1) * gap,
    );
  }

  if (mode === "inside") {
    return { horizontal: 0, vertical: 0, insideBoxWidth, insideBoxHeight };
  }
  const noInsideBox = { insideBoxWidth: 0, insideBoxHeight: 0 };

  const horizontal = (maxLeftW > 0 ? calloutMargin + maxLeftW : 0) +
    (maxRightW > 0 ? calloutMargin + maxRightW : 0);
  if (!nearest || maxW === 0) {
    return { horizontal, vertical: tallestStack, ...noInsideBox };
  }

  // Under nearest the floor must cover BOTH placers, because any pie may fall
  // back to flank and the floor is what autofit shrinks the type against.
  // Budgeting nearest alone is how a 47-label map starved: the floor asked for
  // 94 DU of height, nothing was shrunk, the map then fell back to flank and
  // needed 612 with full-size type. "Floor >= draw" is the property that makes
  // a floor a floor, and a fallback is part of the draw.
  return {
    horizontal: Math.max(horizontal, 2 * (calloutMargin + maxW)),
    vertical: Math.max(tallestStack, 2 * (calloutMargin + maxH)),
    ...noInsideBox,
  };
}

// Union bbox of (the DECLARED sector at s) ∪ (outside label boxes at s), outward
// from the content centre — the label half derived from the placer's own output,
// never re-derived alongside it. Halo padding is included unconditionally: the
// placement offset applies it whether or not a halo is drawn.
//
// `silhouette` seeds each direction, so a gauge's labels are budgeted against
// its declared footprint rather than the notional disc. Declared, not drawn: a
// `remainder.mode: "gap"` pie whose values reach a third of its `total` still
// reserves the whole sweep, which is what keeps a gauge's frame from moving as
// its value changes (see `resolvePieSilhouette`). For a full pie every component
// is 1 and `s * 1` is exactly `s`, so those extents are unchanged.
export function pieExtentsAt(
  outside: PieLabelEntry[],
  s: number,
  clampedInnerRadiusRatio: number,
  mergedStyle: MergedPieStyle,
  placement: OutsideLabelPlacement,
  silhouette: SilhouetteExtents,
): DirectionalExtents | undefined {
  const boxes = placePieOutsideBoxesAt(
    outside,
    s,
    0,
    0,
    clampedInnerRadiusRatio,
    mergedStyle,
    placement,
  );
  if (!boxes) return undefined;
  let left = s * silhouette.left;
  let right = s * silhouette.right;
  let top = s * silhouette.top;
  let bottom = s * silhouette.bottom;
  for (let i = 0; i < outside.length; i++) {
    const { candidate } = outside[i];
    const box = boxes[i];
    const pad = candidate.dataLabel.padding;
    const w = candidate.mText.dims.w();
    const h = candidate.mText.dims.h();
    left = Math.max(left, -(box.x - pad.pl()));
    right = Math.max(right, box.x + w + pad.pr());
    top = Math.max(top, -(box.y - pad.pt()));
    bottom = Math.max(bottom, box.y + h + pad.pb());
  }
  return { left, right, top, bottom };
}
