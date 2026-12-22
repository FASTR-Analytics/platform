// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  type Affine,
  affineRect,
  Coordinates,
  type MeasuredText,
  measureLogos,
  type MergedFreeformStyle,
  Padding,
  type PageTextId,
  RectCoordsDims,
  type RenderContext,
  type SceneElement,
} from "../../deps.ts";
import {
  backgroundSurrounds,
  imageSurround,
  lineSurround,
  logoSurrounds,
  textSurround,
} from "../surrounds.ts";
import { allotLogoRow } from "./logo_row.ts";
import type {
  FreeformPageInputs,
  HeaderFooterInputs,
  PageOverflowCause,
} from "../../types.ts";

export type MeasuredHeader = {
  mHeader?: MeasuredText;
  mSubHeader?: MeasuredText;
  mDate?: MeasuredText;
  rcdHeaderOuter: RectCoordsDims;
  yOffsetHeader: number;
  yOffsetRightPlacementLogos: number;
  maxWidthForHeaderText: number;
  logosMaxWidth: number;
  overflowCauses: PageOverflowCause[];
};

export function measureHeader(
  rc: RenderContext,
  rcdOuter: RectCoordsDims,
  inputs: HeaderFooterInputs,
  s: MergedFreeformStyle,
): MeasuredHeader | undefined {
  if (
    !inputs.header?.trim() &&
    !inputs.subHeader?.trim() &&
    !inputs.date?.trim() &&
    (!inputs.headerLogos || inputs.headerLogos.length === 0)
  ) {
    return undefined;
  }

  const padHeader = new Padding(s.header.padding);
  let mHeader: MeasuredText | undefined;
  let mSubHeader: MeasuredText | undefined;
  let mDate: MeasuredText | undefined;
  let totalInnerHeaderHeight = 0;
  let lastExtraToChop = 0;
  let yOffsetHeader = 0;
  const yOffsetRightPlacementLogos = 0;

  const logos = inputs.headerLogos ?? [];
  const hasLogos = logos.length > 0;
  const row = allotLogoRow(
    rc,
    "header",
    rcdOuter.w() - padHeader.totalPx(),
    [
      { id: "headerText", text: inputs.header, textInfo: s.text.header },
      {
        id: "subHeaderText",
        text: inputs.subHeader,
        textInfo: s.text.subHeader,
      },
      { id: "dateText", text: inputs.date, textInfo: s.text.date },
    ],
    hasLogos
      ? { id: "headerLogos", images: logos, sizing: s.header.logosSizing }
      : undefined,
  );
  const maxWidthForHeaderText = row.textMaxWidth;
  const logosHeight = row.logosHeight;

  if (inputs.header?.trim()) {
    mHeader = rc.mText(
      inputs.header.trim(),
      s.text.header,
      maxWidthForHeaderText,
    );
    totalInnerHeaderHeight += mHeader.dims.h() + s.header.headerBottomPadding;
    lastExtraToChop = s.header.headerBottomPadding;
  }

  if (inputs.subHeader?.trim()) {
    mSubHeader = rc.mText(
      inputs.subHeader.trim(),
      s.text.subHeader,
      maxWidthForHeaderText,
    );
    totalInnerHeaderHeight += mSubHeader.dims.h() +
      s.header.subHeaderBottomPadding;
    lastExtraToChop = s.header.subHeaderBottomPadding;
  }

  if (inputs.date?.trim()) {
    mDate = rc.mText(inputs.date.trim(), s.text.date, maxWidthForHeaderText);
    totalInnerHeaderHeight += mDate.dims.h();
  } else {
    totalInnerHeaderHeight -= lastExtraToChop;
  }

  if (hasLogos) {
    yOffsetHeader = Math.max(0, (logosHeight - totalInnerHeaderHeight) / 2);
    // Logos are top-aligned (yOffsetRightPlacementLogos stays 0).
    totalInnerHeaderHeight = Math.max(totalInnerHeaderHeight, logosHeight);
  }

  const totalHeaderHeight = totalInnerHeaderHeight +
    padHeader.totalPy() +
    s.header.bottomBorderStrokeWidth;

  const rcdHeaderOuter = new RectCoordsDims([
    rcdOuter.x(),
    rcdOuter.y(),
    rcdOuter.w(),
    totalHeaderHeight,
  ]);

  return {
    mHeader,
    mSubHeader,
    mDate,
    rcdHeaderOuter,
    yOffsetHeader,
    yOffsetRightPlacementLogos,
    maxWidthForHeaderText,
    logosMaxWidth: row.logosMaxWidth,
    overflowCauses: row.overflowCauses,
  };
}

export function buildHeaderSurrounds(
  measured: MeasuredHeader,
  inputs: FreeformPageInputs,
  s: MergedFreeformStyle,
  intoScene: Affine,
): SceneElement[] {
  const rcdHeaderOuter = affineRect(intoScene, measured.rcdHeaderOuter);
  const elements: SceneElement[] = [
    ...backgroundSurrounds(
      "headerBackground",
      rcdHeaderOuter,
      s.header.background,
    ),
    ...(inputs.overlay
      ? [
        imageSurround(
          "headerOverlay",
          inputs.overlay,
          getOverlayRcd(inputs.overlay, rcdHeaderOuter),
        ),
      ]
      : []),
  ];

  const paddedRcd = rcdHeaderOuter.getPadded(new Padding(s.header.padding));
  const x = s.header.alignH === "center"
    ? paddedRcd.x() + measured.maxWidthForHeaderText / 2
    : s.header.alignH === "right"
    ? paddedRcd.x() + measured.maxWidthForHeaderText
    : paddedRcd.x();
  let currentY = paddedRcd.y() + measured.yOffsetHeader;

  const addText = (id: PageTextId, mText: MeasuredText) => {
    elements.push(textSurround(id, {
      mText,
      position: new Coordinates([x, currentY]),
      alignH: s.header.alignH,
      alignV: "top",
    }, measured.maxWidthForHeaderText));
  };

  if (measured.mHeader) {
    addText("headerText", measured.mHeader);
    currentY += measured.mHeader.dims.h() + s.header.headerBottomPadding;
  }

  if (measured.mSubHeader) {
    addText("subHeaderText", measured.mSubHeader);
    currentY += measured.mSubHeader.dims.h() + s.header.subHeaderBottomPadding;
  }

  if (measured.mDate) {
    addText("dateText", measured.mDate);
  }

  // Logos (always right-aligned)
  if (inputs.headerLogos && inputs.headerLogos.length > 0) {
    const logoBounds = new RectCoordsDims([
      paddedRcd.x(),
      paddedRcd.y() + measured.yOffsetRightPlacementLogos,
      paddedRcd.w(),
      10000,
    ]);
    const mLogos = measureLogos(logoBounds, {
      images: inputs.headerLogos,
      style: s.header.logosSizing,
      alignH: "right",
      alignV: "top",
      rowMaxWidth: measured.logosMaxWidth,
    });
    elements.push(...logoSurrounds("headerLogo", mLogos));
  }

  // Bottom border
  if (s.header.bottomBorderStrokeWidth > 0) {
    const y = rcdHeaderOuter.bottomY() - s.header.bottomBorderStrokeWidth / 2;
    elements.push(lineSurround(
      "headerBorder",
      [
        new Coordinates([rcdHeaderOuter.x(), y]),
        new Coordinates([rcdHeaderOuter.rightX(), y]),
      ],
      {
        strokeWidth: s.header.bottomBorderStrokeWidth,
        strokeColor: s.header.bottomBorderColor,
        lineDash: "solid",
      },
    ));
  }

  return elements;
}

// The overlay covers the header at its own aspect: as wide as it, reaching past
// its top, where that is tall enough, and as tall as it, centred, where not.
function getOverlayRcd(
  overlay: HTMLImageElement,
  rcdHeaderOuter: RectCoordsDims,
): RectCoordsDims {
  const h = rcdHeaderOuter.w() * (overlay.height / overlay.width);
  if (h > rcdHeaderOuter.h()) {
    return rcdHeaderOuter.getAdjusted((r) => ({ y: r.y() - (h - r.h()), h }));
  }
  const w = rcdHeaderOuter.h() * (overlay.width / overlay.height);
  return rcdHeaderOuter.getAdjusted((r) => ({ x: r.x() - (w - r.w()) / 2, w }));
}
