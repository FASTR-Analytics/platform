// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type {
  Affine,
  AlignH,
  AlignV,
  LogosPlacement,
  MeasuredLogos,
  MeasuredText,
  MergedCoverStyle,
  PageTextId,
  RectCoordsDims,
  RenderContext,
  SceneElement,
} from "../../deps.ts";
import {
  affineRect,
  Coordinates,
  measureLogos,
  Padding,
  RectCoordsDims as RCD,
} from "../../deps.ts";
import type {
  CoverPageInputs,
  MeasuredByPageType,
  MeasuredCoverPage,
  PageStackPartId,
} from "../../types.ts";
import {
  pageOverflow,
  stackOverflow,
  type StackPart,
} from "../page_overflow.ts";
import { getStartY, getTextX } from "../stack_placement.ts";
import {
  backgroundSurrounds,
  imageSurround,
  logoSurrounds,
  textSurround,
} from "../surrounds.ts";

export function measureCover(
  rc: RenderContext,
  bounds: RectCoordsDims,
  inputs: CoverPageInputs,
  style: MergedCoverStyle,
  intoScene: Affine,
): MeasuredByPageType<MeasuredCoverPage> {
  const sceneBounds = affineRect(intoScene, bounds);
  const paddedBounds = sceneBounds.getPadded(style.padding);
  const textMaxWidth = paddedBounds.w();

  const mTitle = inputs.title?.trim()
    ? rc.mText(inputs.title.trim(), style.text.coverTitle, textMaxWidth)
    : undefined;

  const mSubtitle = inputs.subtitle?.trim()
    ? rc.mText(inputs.subtitle.trim(), style.text.coverSubtitle, textMaxWidth)
    : undefined;

  const mAuthor = inputs.author?.trim()
    ? rc.mText(inputs.author.trim(), style.text.coverAuthor, textMaxWidth)
    : undefined;

  const mDate = inputs.date?.trim()
    ? rc.mText(inputs.date.trim(), style.text.coverDate, textMaxWidth)
    : undefined;

  const { elements, totalH, parts } = buildCoverStack(
    sceneBounds,
    paddedBounds,
    inputs.titleLogos,
    style,
    mTitle,
    mSubtitle,
    mAuthor,
    mDate,
  );

  return {
    type: "cover",
    inputs,
    bounds,
    style,
    ...pageOverflow(stackOverflow(parts, totalH, paddedBounds)),
    mTitle,
    mSubtitle,
    mAuthor,
    mDate,
    elements: [
      ...backgroundSurrounds("coverBackground", sceneBounds, style.background),
      ...(inputs.overlay
        ? [imageSurround("coverOverlay", inputs.overlay, sceneBounds)]
        : []),
      ...elements,
    ],
  };
}

type CoverStack = {
  elements: SceneElement[];
  totalH: number;
  parts: StackPart[];
};

type StackTextId = Extract<PageStackPartId, PageTextId>;

function buildCoverStack(
  bounds: RectCoordsDims,
  paddedBounds: RectCoordsDims,
  titleLogos: HTMLImageElement[] | undefined,
  s: MergedCoverStyle,
  mTitle?: MeasuredText,
  mSubtitle?: MeasuredText,
  mAuthor?: MeasuredText,
  mDate?: MeasuredText,
): CoverStack {
  const logos = titleLogos && titleLogos.length > 0 ? titleLogos : undefined;
  return logos && isFixedPlacement(s.logosPlacement)
    ? buildFixedLogosCover(
      bounds,
      paddedBounds,
      logos,
      s,
      mTitle,
      mSubtitle,
      mAuthor,
      mDate,
    )
    : buildFlowCover(
      paddedBounds,
      logos,
      s,
      mTitle,
      mSubtitle,
      mAuthor,
      mDate,
    );
}

function isFixedPlacement(p: LogosPlacement): boolean {
  return p.position.startsWith("top-") || p.position.startsWith("bottom-");
}

function buildFixedLogosCover(
  bounds: RectCoordsDims,
  paddedBounds: RectCoordsDims,
  logos: HTMLImageElement[],
  s: MergedCoverStyle,
  mTitle?: MeasuredText,
  mSubtitle?: MeasuredText,
  mAuthor?: MeasuredText,
  mDate?: MeasuredText,
): CoverStack {
  const padding = s.padding;
  const placement = s.logosPlacement;

  const { alignH: logoAlignH, alignV: logoAlignV } = getFixedPlacementAlignment(
    placement,
  );
  const mLogos = measureLogos(paddedBounds, {
    images: logos,
    style: s.logosSizing,
    alignH: logoAlignH,
    alignV: logoAlignV,
  });

  const logoSpace = mLogos.totalHeight + placement.gap;
  const isTop = placement.position.startsWith("top-");

  const contentBounds = isTop
    ? new RCD([
      bounds.x(),
      bounds.y() + padding.pt() + logoSpace,
      bounds.w(),
      bounds.h() - padding.pt() - logoSpace,
    ])
    : new RCD([
      bounds.x(),
      bounds.y(),
      bounds.w(),
      bounds.h() - padding.pb() - logoSpace,
    ]);

  const contentPadding = isTop
    ? new Padding([0, padding.pr(), padding.pb(), padding.pl()])
    : new Padding([padding.pt(), padding.pr(), 0, padding.pl()]);

  const content = buildContentStack(
    contentBounds,
    contentPadding,
    s.alignH,
    s.alignV,
    mTitle,
    mSubtitle,
    mAuthor,
    mDate,
    s.titleBottomPadding,
    s.subtitleBottomPadding,
    s.authorBottomPadding,
  );

  const totalH = content.totalH > 0
    ? logoSpace + content.totalH
    : mLogos.totalHeight;
  const logoRow: StackPart = {
    id: "coverLogos",
    height: mLogos.totalHeight,
    width: 0,
  };
  return {
    elements: [...logoSurrounds("coverLogo", mLogos), ...content.elements],
    totalH,
    parts: isTop ? [logoRow, ...content.parts] : [...content.parts, logoRow],
  };
}

function buildFlowCover(
  paddedBounds: RectCoordsDims,
  logos: HTMLImageElement[] | undefined,
  s: MergedCoverStyle,
  mTitle?: MeasuredText,
  mSubtitle?: MeasuredText,
  mAuthor?: MeasuredText,
  mDate?: MeasuredText,
): CoverStack {
  const elements: SceneElement[] = [];
  const placement = s.logosPlacement;
  const textMaxWidth = paddedBounds.w();

  let mLogos: MeasuredLogos<HTMLImageElement> | undefined;
  if (logos && logos.length > 0) {
    mLogos = measureLogos(new RCD([0, 0, textMaxWidth, 10000]), {
      images: logos,
      style: s.logosSizing,
      alignH: "left",
      alignV: "top",
    });
  }

  type StackItem =
    & { h: number; gap: number }
    & (
      | { id: StackTextId; mText: MeasuredText }
      | { id: "coverLogos"; mText?: undefined }
    );
  const items: StackItem[] = [];

  const addItem = (item: StackItem) => {
    if (item.h > 0) {
      items.push(item);
    }
  };
  const addText = (
    id: StackTextId,
    mText: MeasuredText | undefined,
    gap: number,
  ) => {
    if (mText) {
      addItem({ id, h: mText.dims.h(), gap, mText });
    }
  };

  if (placement.position === "above-content" && mLogos) {
    addItem({ id: "coverLogos", h: mLogos.totalHeight, gap: placement.gap });
  }

  addText("coverTitle", mTitle, s.titleBottomPadding);
  addText("coverSubtitle", mSubtitle, s.subtitleBottomPadding);
  addText("coverAuthor", mAuthor, s.authorBottomPadding);
  addText("coverDate", mDate, 0);

  if (placement.position === "below-content" && mLogos) {
    const last = items.at(-1);
    if (last) last.gap = placement.gap;
    addItem({ id: "coverLogos", h: mLogos.totalHeight, gap: 0 });
  }

  let totalH = 0;
  for (let i = 0; i < items.length; i++) {
    totalH += items[i].h;
    if (i < items.length - 1) {
      totalH += items[i].gap;
    }
  }

  const textX = getTextX(paddedBounds, s.alignH);
  let currentY = getStartY(paddedBounds, s.alignV, totalH);

  for (let i = 0; i < items.length; i++) {
    const item = items[i];

    if (item.mText) {
      elements.push(textSurround(item.id, {
        mText: item.mText,
        position: new Coordinates([textX, currentY]),
        alignH: s.alignH,
        alignV: "top",
      }, textMaxWidth));
    } else if (logos) {
      elements.push(...logoSurrounds(
        "coverLogo",
        measureLogos(
          new RCD([paddedBounds.x(), currentY, textMaxWidth, item.h]),
          {
            images: logos,
            style: s.logosSizing,
            alignH: s.alignH,
            alignV: "top",
          },
        ),
      ));
    }

    currentY += item.h;
    if (i < items.length - 1) {
      currentY += item.gap;
    }
  }

  return {
    elements,
    totalH,
    parts: items.map(({ id, h, mText }) => ({
      id,
      height: h,
      width: mText?.dims.w() ?? 0,
    })),
  };
}

function buildContentStack(
  bounds: RectCoordsDims,
  padding: Padding,
  alignH: AlignH,
  alignV: AlignV,
  mTitle?: MeasuredText,
  mSubtitle?: MeasuredText,
  mAuthor?: MeasuredText,
  mDate?: MeasuredText,
  titleGap: number = 0,
  subtitleGap: number = 0,
  authorGap: number = 0,
): CoverStack {
  const elements: SceneElement[] = [];
  const paddedBounds = bounds.getPadded(padding);
  const textMaxWidth = paddedBounds.w();

  type StackItem = { id: StackTextId; mText: MeasuredText; gap: number };
  const items: StackItem[] = [];

  if (mTitle) {
    items.push({ id: "coverTitle", mText: mTitle, gap: titleGap });
  }
  if (mSubtitle) {
    items.push({ id: "coverSubtitle", mText: mSubtitle, gap: subtitleGap });
  }
  if (mAuthor) {
    items.push({ id: "coverAuthor", mText: mAuthor, gap: authorGap });
  }
  if (mDate) {
    items.push({ id: "coverDate", mText: mDate, gap: 0 });
  }

  let totalH = 0;
  for (let i = 0; i < items.length; i++) {
    totalH += items[i].mText.dims.h();
    if (i < items.length - 1) {
      totalH += items[i].gap;
    }
  }

  const textX = getTextX(paddedBounds, alignH);
  let currentY = getStartY(paddedBounds, alignV, totalH);

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    elements.push(textSurround(item.id, {
      mText: item.mText,
      position: new Coordinates([textX, currentY]),
      alignH,
      alignV: "top",
    }, textMaxWidth));
    currentY += item.mText.dims.h();
    if (i < items.length - 1) {
      currentY += item.gap;
    }
  }

  return {
    elements,
    totalH,
    parts: items.map(({ id, mText }) => ({
      id,
      height: mText.dims.h(),
      width: mText.dims.w(),
    })),
  };
}

function getFixedPlacementAlignment(placement: LogosPlacement): {
  alignH: AlignH;
  alignV: AlignV;
} {
  switch (placement.position) {
    case "top-left":
      return { alignH: "left", alignV: "top" };
    case "top-center":
      return { alignH: "center", alignV: "top" };
    case "top-right":
      return { alignH: "right", alignV: "top" };
    case "bottom-left":
      return { alignH: "left", alignV: "bottom" };
    case "bottom-center":
      return { alignH: "center", alignV: "bottom" };
    case "bottom-right":
      return { alignH: "right", alignV: "bottom" };
    default:
      return { alignH: "center", alignV: "top" };
  }
}
