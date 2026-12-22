// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type {
  AlignH,
  AlignV,
  Padding,
  PageBackgroundStyle,
  TextInfoUnkeyed,
} from "./deps.ts";
import type {
  LogosPlacement,
  LogosSizing,
  PageNumberBackground,
} from "./types.ts";

export type { LogosSizing };

export type MergedPageNumberStyle = {
  placement: "bottom-right" | "bottom-left" | "bottom-center";
  padding: Padding;
  background: PageNumberBackground;
  backgroundColor: string;
};

export type MergedFreeformHeaderStyle = {
  padding: Padding;
  logosSizing: LogosSizing;
  background: PageBackgroundStyle;
  headerBottomPadding: number;
  subHeaderBottomPadding: number;
  bottomBorderStrokeWidth: number;
  bottomBorderColor: string;
  alignH: AlignH;
};

export type MergedFreeformFooterStyle = {
  padding: Padding;
  logosSizing: LogosSizing;
  background: PageBackgroundStyle;
  alignH: AlignH;
};

export type MergedFreeformContentStyle = {
  padding: Padding;
  background: PageBackgroundStyle;
  gapX: number;
  gapY: number;
  // Layout stretch ceiling for figures: maxH = idealH × this. Owns the
  // stretch-beyond-ideal policy (figures own ideal height; fill-figures —
  // sankey/map/image — report Infinity and are left uncapped).
  figureMaxStretch: number;
  minFontSize: number;
};

export type MergedFreeformLayoutContainersStyle = {
  padding: Padding;
  backgroundColor: string;
  borderColor: string;
  borderWidth: number;
  rectRadius: number;
};

export type MergedSplitConfig = {
  placement: "none" | "left" | "right" | "top" | "bottom";
  sizeAsPct: number;
  background: PageBackgroundStyle;
};

export type MergedCoverStyle = {
  alreadyScaledValue: number;
  padding: Padding;
  background: PageBackgroundStyle;
  split: MergedSplitConfig;
  logosSizing: LogosSizing;
  logosPlacement: LogosPlacement;
  titleBottomPadding: number;
  subtitleBottomPadding: number;
  authorBottomPadding: number;
  alignH: AlignH;
  alignV: AlignV;
  text: {
    coverTitle: TextInfoUnkeyed;
    coverSubtitle: TextInfoUnkeyed;
    coverAuthor: TextInfoUnkeyed;
    coverDate: TextInfoUnkeyed;
    pageNumber: TextInfoUnkeyed;
    watermark: TextInfoUnkeyed;
  };
  pageNumber: MergedPageNumberStyle;
};

export type MergedSectionStyle = {
  alreadyScaledValue: number;
  padding: Padding;
  background: PageBackgroundStyle;
  split: MergedSplitConfig;
  sectionTitleBottomPadding: number;
  alignH: AlignH;
  alignV: AlignV;
  text: {
    sectionTitle: TextInfoUnkeyed;
    sectionSubtitle: TextInfoUnkeyed;
    pageNumber: TextInfoUnkeyed;
    watermark: TextInfoUnkeyed;
  };
  pageNumber: MergedPageNumberStyle;
};

export type MergedFreeformStyle = {
  alreadyScaledValue: number;
  split: MergedSplitConfig;
  header: MergedFreeformHeaderStyle;
  footer: MergedFreeformFooterStyle;
  content: MergedFreeformContentStyle;
  layoutContainers: MergedFreeformLayoutContainersStyle;
  text: {
    header: TextInfoUnkeyed;
    subHeader: TextInfoUnkeyed;
    date: TextInfoUnkeyed;
    footer: TextInfoUnkeyed;
    pageNumber: TextInfoUnkeyed;
    watermark: TextInfoUnkeyed;
  };
  pageNumber: MergedPageNumberStyle;
};
