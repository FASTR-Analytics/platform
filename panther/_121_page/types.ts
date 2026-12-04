// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type {
  ColorKeyOrString,
  CustomPageStyleOptions,
  FigureInputs,
  FigureOverflowCause,
  ImageInputs,
  LayoutGap,
  LayoutNode,
  LayoutNodeId,
  LayoutOverflowCause,
  LineStyle,
  MarkdownRendererInput,
  Measured,
  MeasuredFigure,
  MeasuredImage,
  MeasuredLayoutNode,
  MeasuredMarkdown,
  MeasuredText,
  MergedCoverStyle,
  MergedFreeformStyle,
  MergedSectionStyle,
  PageBackgroundStyle,
  RectCoordsDims,
  RenderContext,
} from "./deps.ts";

// =============================================================================
// Page Primitives (for rendering page decoration elements)
// =============================================================================

export type PagePrimitive =
  | PagePrimitiveBackground
  | PagePrimitiveText
  | PagePrimitiveImage
  | PagePrimitiveLine;

export type PagePrimitiveBackground = {
  type: "background";
  id: string;
  rcd: RectCoordsDims;
  background: PageBackgroundStyle;
};

export type PagePrimitiveText = {
  type: "text";
  id: string; // e.g., "coverTitle", "headerText", "footerText"
  mText: MeasuredText;
  x: number;
  y: number;
  alignH: "left" | "center" | "right";
  alignV?: "top" | "middle" | "bottom";
  maxWidth?: number; // Available width constraint (for full-width hit areas)
};

export type PagePrimitiveImage = {
  type: "image";
  id: string; // e.g., "coverOverlay", "headerLogo1"
  image: HTMLImageElement;
  rcd: RectCoordsDims;
};

export type PagePrimitiveLine = {
  type: "line";
  id: string; // e.g., "headerBorder"
  points: [[number, number], [number, number]];
  style: LineStyle;
};

// =============================================================================
// Page Content Items
// =============================================================================

// Image content for pages
export type PageImageInputs = ImageInputs;

// Spacer content for pages (inline renderer)
export type PageSpacerInputs = {
  spacer: true;
  minH?: number;
  maxH?: number;
};

// Union of all content types that can appear in a page
export type PageContentItem =
  | MarkdownRendererInput
  | FigureInputs
  | PageImageInputs
  | PageSpacerInputs;

// A content item measured into its content rect. A spacer draws nothing, so
// it has none.
export type MeasuredPageContentItem =
  | { type: "markdown"; mMarkdown: MeasuredMarkdown }
  | { type: "figure"; mFigure: MeasuredFigure }
  | { type: "image"; mImage: MeasuredImage };

// =============================================================================
// Page Annotations
// =============================================================================

export type PageAnnotation = PageAnnotationRect;

export type PageAnnotationRect = {
  rect: string;
  borderWidth?: number;
  borderColor?: ColorKeyOrString;
  rectRadius?: number;
};

export function isRectAnnotation(
  ann: PageAnnotation,
): ann is PageAnnotationRect {
  return "rect" in ann;
}

// =============================================================================
// Page Input Types
// =============================================================================

// Base properties shared by all page input types
export type PageInputsBase = {
  overlay?: HTMLImageElement;
  watermark?: string;
  style?: CustomPageStyleOptions;
  annotations?: PageAnnotation[];
  pageNumber?: string;
  splitImage?: HTMLImageElement;
};

// Cover page specific inputs
export type CoverPageInputs = PageInputsBase & {
  type: "cover";
  title?: string;
  subtitle?: string;
  author?: string;
  date?: string;
  titleLogos?: HTMLImageElement[];
};

// Section page specific inputs
export type SectionPageInputs = PageInputsBase & {
  type: "section";
  sectionTitle?: string;
  sectionSubtitle?: string;
};

// The page chrome that decides the content box. Logos are structural so a
// FreeformPageInputs satisfies it without conversion.
export type HeaderFooterInputs = {
  header?: string;
  subHeader?: string;
  date?: string;
  footer?: string;
  headerLogos?: { width: number; height: number }[];
  footerLogos?: { width: number; height: number }[];
};

// Freeform page specific inputs
export type FreeformPageInputs = PageInputsBase & {
  type: "freeform";
  header?: string;
  subHeader?: string;
  date?: string;
  footer?: string;
  headerLogos?: HTMLImageElement[];
  footerLogos?: HTMLImageElement[];
  content: LayoutNode<PageContentItem>;
};

// Discriminated union of all page input types
export type PageInputs =
  | CoverPageInputs
  | SectionPageInputs
  | FreeformPageInputs;

// A page export's size: the page's DU frame, the pair the on-screen
// PageHolder takes, and the output pixel width a slide is drawn for, which
// sets the density of its rasters and never its layout. A raster's pixel
// height follows the frame's aspect.
export type SlideExportSizeOptions = {
  outputWidthPx: number;
  pageWidthDu: number;
  pageHeightDu: number;
};

export type PageRenderContext = { rc: RenderContext; s: MergedFreeformStyle };

// =============================================================================
// Measured Page Types
// =============================================================================

// A text or the logo row of a cover's or a section's stack. A text's id is the
// id its page primitive and hit target carry; the logo row's primitives are
// coverLogo0 to coverLogo<n-1>.
export type PageStackPartId =
  | "coverLogos"
  | "coverTitle"
  | "coverSubtitle"
  | "coverAuthor"
  | "coverDate"
  | "sectionTitle"
  | "sectionSubtitle";

export type PageStackPartNeed = { id: PageStackPartId; need: number };

// A text or the logo row of a freeform page's header or footer. A text's id
// is the id its page primitive and hit target carry; the header's logo row's
// primitives are headerLogo0 to headerLogo<n-1>, the footer's footerLogo0 to
// footerLogo<n-1>.
export type PageHeaderFooterPartId =
  | "headerText"
  | "subHeaderText"
  | "dateText"
  | "headerLogos"
  | "footerText"
  | "footerLogos";

export type PageHeaderFooterPartNeed = {
  id: PageHeaderFooterPartId;
  need: number;
};

export type PageOverflowCause =
  | ({ where: "layout" } & LayoutOverflowCause)
  | {
    where: "stack";
    axis: "height" | "width";
    need: number;
    available: number;
    // Height: every part of the stack, top to bottom, each adding its height.
    // Width: the part wider than the page less its padding.
    neededBy: PageStackPartNeed[];
  }
  | {
    where: "header" | "footer";
    axis: "width";
    need: number;
    available: number;
    // The texts whose widest word is the widest (every one of them where they
    // tie), and the logo row with the gap it keeps from them.
    neededBy: PageHeaderFooterPartNeed[];
  }
  // A cause of a figure as it is measured into its content rect, by its
  // content item's layout node id: every one but its floor's, which the
  // layout's cause for the item states with what it needs alone.
  | {
    where: "figure";
    item: LayoutNodeId;
    cause: Exclude<FigureOverflowCause, { where: "figure" }>;
  };

// Base type for all measured pages (shared fields, no style - each page type has its own)
type MeasuredPageBase = Measured<PageInputs> & {
  // overflowCauses.length > 0, set by pageOverflow.
  overflow: boolean;
  overflowCauses: PageOverflowCause[];
  fullPageBounds: RectCoordsDims;
  mWatermark?: MeasuredText;
  measuredSplitImage?: MeasuredImage;
  splitImageBounds?: RectCoordsDims;
  splitBackground?: PageBackgroundStyle;
};

// Cover page specific measured data
export type MeasuredCoverPage = MeasuredPageBase & {
  type: "cover";
  inputs: CoverPageInputs;
  style: MergedCoverStyle;
  primitives: PagePrimitive[];
  mTitle?: MeasuredText;
  mSubtitle?: MeasuredText;
  mAuthor?: MeasuredText;
  mDate?: MeasuredText;
};

// Section page specific measured data
export type MeasuredSectionPage = MeasuredPageBase & {
  type: "section";
  inputs: SectionPageInputs;
  style: MergedSectionStyle;
  primitives: PagePrimitive[];
  mSectionTitle?: MeasuredText;
  mSectionSubtitle?: MeasuredText;
};

// Freeform page specific measured data
export type MeasuredFreeformPage = MeasuredPageBase & {
  type: "freeform";
  inputs: FreeformPageInputs;
  style: MergedFreeformStyle;
  primitives: PagePrimitive[];
  header?: {
    mHeader?: MeasuredText;
    mSubHeader?: MeasuredText;
    mDate?: MeasuredText;
    rcdHeaderOuter: RectCoordsDims;
    yOffsetHeader: number;
    yOffsetRightPlacementLogos: number;
    // The width the logo row is drawn in: its own where it fits beside the
    // texts' widest word, the room they leave where it does not.
    logosMaxWidth: number;
  };
  footer?: {
    mFooter?: MeasuredText;
    rcdFooterOuter: RectCoordsDims;
    logosMaxWidth: number;
  };
  // Each item as it is measured: its autofit floor is the page's
  // content.minFontSize, unless its own autofit names one or is off.
  mLayout: MeasuredLayoutNode<PageContentItem>;
  // Each item of mLayout measured into its content rect, by layout node id,
  // which every drawing of the page draws. A spacer has none.
  mItems: Map<LayoutNodeId, MeasuredPageContentItem>;
  rcdContentOuter: RectCoordsDims;
  rcdContentInner: RectCoordsDims;
  gaps: LayoutGap[];
};

// Discriminated union of all measured page types
export type MeasuredPage =
  | MeasuredCoverPage
  | MeasuredSectionPage
  | MeasuredFreeformPage;

// =============================================================================
// Content Item Type Detection
// =============================================================================

export type PageContentItemType = "markdown" | "figure" | "image" | "spacer";

export function isSpacerItem(item: PageContentItem): item is PageSpacerInputs {
  return (
    typeof item === "object" &&
    item !== null &&
    "spacer" in item &&
    (item as PageSpacerInputs).spacer === true
  );
}
