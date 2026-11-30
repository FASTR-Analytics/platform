import type {
  ContentBlock,
  CoverSlide,
  DeckStyleContext,
  LogoVisibility,
  SectionSlide,
  Slide,
  SlideDeckConfig,
  SlideFontFamily,
  TextBackgroundKey,
} from "lib";
import {
  _CF_RED,
  _SLIDE_BACKGROUND_COLOR,
  COVER_TEXT_STYLES,
  createDeckStyleContext,
  DEFAULT_TEXT_SIZE_KEY,
  getLetterSpacing,
  getSlideDeckThemeColorPreset,
  getSlideDeckThemeSpec,
  getSlideFontInfo,
  getTextColorForBackground,
  resolveLogoSizing,
  SECTION_TEXT_STYLES,
  slideRenderMarkdown,
  TEXT_BACKGROUND_KEYS,
  TEXT_SIZE_REL,
} from "lib";
import type {
  APIResponseWithData,
  ContainerStyleOptions,
  CustomPageStyleOptions,
  FontInfo,
  ImageInputs,
  LayoutNode,
  PageContentItem,
  PageInputs,
  PatternConfig,
  SplitConfig,
} from "panther";
import { getBaseText, resolvePageStyle } from "panther";
import {
  awaitFigureBoundaries,
  buildFigureInputs,
} from "~/generate_visualization/mod";
import { _SERVER_HOST } from "~/server_actions";
import { getImgFromCacheOrFetch } from "~/state/products/t2_images";
import { FASTR_LOGO_VALUES, resolveLogoUrl } from "./fastr_logos";
import { unavailableItemMarkdown } from "~/generate_report/mod";
import { getBackgroundDetail } from "./get_overlay_image";

const MARKDOWN_TEXT_SIZE_SCALE = 1.6;

function getFont(
  fontFamily: SlideFontFamily,
  bold?: boolean,
  italic?: boolean,
  defaultBold = false,
): FontInfo {
  return getSlideFontInfo(fontFamily, bold ?? defaultBold, italic ?? false);
}

function getSlideSplit(
  slide: Slide,
  primaryColor: string,
): SplitConfig | undefined {
  if (slide.type !== "content" || !slide.split) return undefined;
  const { placement, sizeAsPct, fill } = slide.split;
  const size = sizeAsPct / 100;
  if (fill.type === "plain") {
    return { placement, sizeAsPct: size, background: primaryColor };
  }
  if (fill.type === "pattern") {
    return {
      placement,
      sizeAsPct: size,
      background: { type: fill.patternType, baseColor: primaryColor },
    };
  }
  return { placement, sizeAsPct: size, background: primaryColor };
}

export function buildStyleForSlide(
  slide: Slide,
  config: SlideDeckConfig,
  pattern?: Omit<PatternConfig, "baseColor">,
): CustomPageStyleOptions {
  const themeSpec = getSlideDeckThemeSpec(config.theme);
  const preset = getSlideDeckThemeColorPreset(config.theme);
  const { style: presetStyle } = resolvePageStyle(
    themeSpec.layout,
    themeSpec.coverAndSectionTreatment,
    themeSpec.freeformTreatment,
    preset,
    pattern ? { pattern } : undefined,
  );

  const coverFontSizes = slide.type === "cover"
    ? (slide as CoverSlide)
    : ({} as Partial<CoverSlide>);

  const sectionFontSizes = slide.type === "section"
    ? (slide as SectionSlide)
    : ({} as Partial<SectionSlide>);

  const footerText = slide.type === "content"
    ? (config.globalFooterText ?? slide.footer)
    : undefined;
  const hasFooter = !!footerText?.trim();
  const fontFamily = themeSpec.fontFamily;

  return {
    text: {
      coverTitle: {
        font: getFont(
          fontFamily,
          coverFontSizes.titleBold,
          coverFontSizes.titleItalic,
          COVER_TEXT_STYLES.title.boldDefault,
        ),
        color: presetStyle.text!.coverTitle!.color,
        relFontSize: (coverFontSizes.titleTextRelFontSize ??
          COVER_TEXT_STYLES.title.sizeDefault) / 2,
        letterSpacing: getLetterSpacing(fontFamily),
        lineHeight: 1,
      },
      coverSubtitle: {
        font: getFont(
          fontFamily,
          coverFontSizes.subTitleBold,
          coverFontSizes.subTitleItalic,
          COVER_TEXT_STYLES.subtitle.boldDefault,
        ),
        color: presetStyle.text!.coverSubtitle!.color,
        relFontSize: (coverFontSizes.subTitleTextRelFontSize ??
          COVER_TEXT_STYLES.subtitle.sizeDefault) / 2,
        letterSpacing: getLetterSpacing(fontFamily),
        lineHeight: 1.1,
      },
      coverAuthor: {
        font: getFont(
          fontFamily,
          coverFontSizes.presenterBold,
          coverFontSizes.presenterItalic,
          COVER_TEXT_STYLES.presenter.boldDefault,
        ),
        color: presetStyle.text!.coverAuthor!.color,
        relFontSize: (coverFontSizes.presenterTextRelFontSize ??
          COVER_TEXT_STYLES.presenter.sizeDefault) / 2,
        lineHeight: 1.2,
      },
      coverDate: {
        font: getFont(
          fontFamily,
          coverFontSizes.dateBold,
          coverFontSizes.dateItalic,
          COVER_TEXT_STYLES.date.boldDefault,
        ),
        color: presetStyle.text!.coverDate!.color,
        relFontSize: (coverFontSizes.dateTextRelFontSize ??
          COVER_TEXT_STYLES.date.sizeDefault) / 2,
        lineHeight: 1.1,
      },
      sectionTitle: {
        font: getFont(
          fontFamily,
          sectionFontSizes.sectionTitleBold,
          sectionFontSizes.sectionTitleItalic,
          SECTION_TEXT_STYLES.sectionTitle.boldDefault,
        ),
        color: presetStyle.text!.sectionTitle!.color,
        relFontSize: (sectionFontSizes.sectionTextRelFontSize ??
          SECTION_TEXT_STYLES.sectionTitle.sizeDefault) / 2,
        letterSpacing: getLetterSpacing(fontFamily),
        lineHeight: 1.05,
      },
      sectionSubtitle: {
        font: getFont(
          fontFamily,
          sectionFontSizes.sectionSubTitleBold,
          sectionFontSizes.sectionSubTitleItalic,
          SECTION_TEXT_STYLES.sectionSubtitle.boldDefault,
        ),
        color: presetStyle.text!.sectionSubtitle!.color,
        relFontSize: (sectionFontSizes.smallerSectionTextRelFontSize ??
          SECTION_TEXT_STYLES.sectionSubtitle.sizeDefault) / 2,
        letterSpacing: getLetterSpacing(fontFamily),
        lineHeight: 1.1,
      },
      header: {
        font: getFont(fontFamily, undefined, undefined, true),
        color: presetStyle.text!.header!.color,
        relFontSize: 3.5,
        letterSpacing: getLetterSpacing(fontFamily),
        lineHeight: 1,
      },
      subHeader: {
        font: getFont(fontFamily, undefined, undefined, false),
        color: presetStyle.text!.subHeader!.color,
        relFontSize: 2,
        letterSpacing: getLetterSpacing(fontFamily),
        lineHeight: 1,
      },
      date: {
        font: getFont(fontFamily, undefined, undefined, false),
        color: presetStyle.text!.date!.color,
        relFontSize: 1,
        lineHeight: 1,
      },
      footer: {
        font: getFont(fontFamily, undefined, undefined, false),
        color: presetStyle.text!.footer!.color,
        relFontSize: 1,
      },
      pageNumber: {
        font: getFont(fontFamily, undefined, undefined, false),
        color: hasFooter
          ? presetStyle.text!.footer!.color
          : presetStyle.text!.header!.color,
        relFontSize: 0.8,
      },
    },
    cover: {
      background: presetStyle.cover!.background,
      padding: presetStyle.cover!.padding,
      split: presetStyle.cover!.split,
      logosSizing: {
        ...presetStyle.cover!.logosSizing,
        ...resolveLogoSizing(config.logos.cover.sizing),
        maxHeight: Infinity,
        maxWidth: Infinity,
      },
      logosPlacement: presetStyle.cover!.logosPlacement,
      titleBottomPadding: presetStyle.cover!.titleBottomPadding,
      subtitleBottomPadding: presetStyle.cover!.subtitleBottomPadding,
      authorBottomPadding: presetStyle.cover!.authorBottomPadding,
      alignH: presetStyle.cover!.alignH,
      alignV: presetStyle.cover!.alignV,
    },
    section: {
      background: presetStyle.section!.background,
      padding: presetStyle.section!.padding,
      split: presetStyle.section!.split,
      sectionTitleBottomPadding: presetStyle.section!.sectionTitleBottomPadding,
      alignH: presetStyle.section!.alignH,
      alignV: presetStyle.section!.alignV,
    },
    freeform: {
      split: getSlideSplit(slide, preset.primary),
      header: {
        background: presetStyle.freeform!.header!.background,
        padding: presetStyle.freeform!.header!.padding,
        logosSizing: {
          ...presetStyle.freeform!.header!.logosSizing,
          ...resolveLogoSizing(config.logos.header.sizing),
          maxHeight: Infinity,
          maxWidth: Infinity,
        },
        headerBottomPadding: presetStyle.freeform!.header!.headerBottomPadding,
        subHeaderBottomPadding:
          presetStyle.freeform!.header!.subHeaderBottomPadding,
        bottomBorderStrokeWidth:
          presetStyle.freeform!.header!.bottomBorderStrokeWidth,
        bottomBorderColor: presetStyle.freeform!.header!.bottomBorderColor,
        alignH: presetStyle.freeform!.header!.alignH,
      },
      content: {
        background: presetStyle.freeform!.content!.background,
        padding: presetStyle.freeform!.content!.padding,
        gapX: presetStyle.freeform!.content!.gapX,
        gapY: presetStyle.freeform!.content!.gapY,
      },
      footer: {
        background: presetStyle.freeform!.footer!.background,
        padding: presetStyle.freeform!.footer!.padding,
        logosSizing: {
          ...presetStyle.freeform!.footer!.logosSizing,
          ...resolveLogoSizing(config.logos.footer.sizing),
          maxHeight: Infinity,
          maxWidth: Infinity,
        },
        alignH: presetStyle.freeform!.footer!.alignH,
      },
    },
  };
}

function shouldShowLogos(
  slideOverride: LogoVisibility | undefined,
  showByDefault: boolean,
): boolean {
  if (slideOverride === "show") return true;
  if (slideOverride === "hide") return false;
  return showByDefault;
}

// Whether a deck draws a selected logo: a built-in one, or one of the deck's
// custom logos. Any other selection is skipped.
export function isDrawnLogo(
  logo: string,
  availableCustomLogos: readonly string[],
): boolean {
  return FASTR_LOGO_VALUES.includes(logo) ||
    availableCustomLogos.includes(logo);
}

async function loadLogos(
  selectedLogos: string[],
  availableCustomLogos: string[],
): Promise<HTMLImageElement[]> {
  const result: HTMLImageElement[] = [];
  for (const logo of selectedLogos) {
    if (isDrawnLogo(logo, availableCustomLogos)) {
      const resImg = await getImgFromCacheOrFetch(resolveLogoUrl(logo));
      if (resImg.success) {
        result.push(resImg.data);
      }
    }
  }
  return result;
}

export async function convertSlideToPageInputs(
  slide: Slide,
  slideIndex: number | undefined,
  config: SlideDeckConfig,
): Promise<APIResponseWithData<PageInputs>> {
  const backgroundDetail = slide.type !== "content"
    ? await getBackgroundDetail(config)
    : {};
  const style = buildStyleForSlide(slide, config, backgroundDetail.pattern);
  const watermark = config.useWatermark ? config.watermarkText : undefined;

  if (slide.type === "cover") {
    const showCoverLogos = shouldShowLogos(
      slide.showLogos,
      config.logos.cover.showByDefault,
    );
    const titleLogos = showCoverLogos
      ? await loadLogos(
        config.logos.cover.selected,
        config.logos.availableCustom,
      )
      : [];
    return {
      success: true,
      data: {
        type: "cover",
        title: slide.title,
        subtitle: slide.subtitle,
        author: slide.presenter,
        date: slide.date,
        titleLogos,
        style,
        watermark,
        overlay: backgroundDetail.overlay,
      },
    };
  }

  if (slide.type === "section") {
    return {
      success: true,
      data: {
        type: "section",
        sectionTitle: slide.sectionTitle,
        sectionSubtitle: slide.sectionSubtitle,
        style,
        watermark,
        overlay: backgroundDetail.overlay,
      },
    };
  }

  const preset = getSlideDeckThemeColorPreset(config.theme);
  const deckStyle = createDeckStyleContext(config);
  const convertedLayout = await convertLayoutNode(
    slide.layout,
    preset.primary,
    deckStyle,
  );
  const footerText = config.globalFooterText ?? slide.footer;

  const showHeaderLogos = shouldShowLogos(
    slide.showHeaderLogos,
    config.logos.header.showByDefault,
  );
  const showFooterLogos = shouldShowLogos(
    slide.showFooterLogos,
    config.logos.footer.showByDefault,
  );

  const headerLogos = showHeaderLogos
    ? await loadLogos(
      config.logos.header.selected,
      config.logos.availableCustom,
    )
    : [];
  const footerLogos = showFooterLogos
    ? await loadLogos(
      config.logos.footer.selected,
      config.logos.availableCustom,
    )
    : [];

  let splitImage: HTMLImageElement | undefined;
  if (slide.split?.fill.type === "image" && slide.split.fill.imgFile) {
    const res = await getImgFromCacheOrFetch(
      `${_SERVER_HOST}/${slide.split.fill.imgFile}`,
    );
    if (res.success) {
      splitImage = res.data;
    }
  }

  return {
    success: true,
    data: {
      type: "freeform",
      header: slide.header,
      subHeader: slide.subHeader,
      date: slide.date,
      footer: footerText,
      headerLogos,
      footerLogos,
      content: convertedLayout,
      style,
      watermark,
      overlay: backgroundDetail.overlay,
      splitImage,
    },
  };
}

type ResolvedTextBackground = {
  containerStyle: ContainerStyleOptions;
  textColor: string;
};

const TEXT_BACKGROUND_PADDING: [number, number] = [15, 20];

const TEXT_BACKGROUNDS: Record<
  Exclude<TextBackgroundKey, "none">,
  (primaryColor: string) => ResolvedTextBackground
> = {
  grey: () => ({
    containerStyle: {
      backgroundColor: { key: "base200" },
      padding: TEXT_BACKGROUND_PADDING,
    },
    textColor: "#1E1E1E",
  }),
  primary: (primaryColor) => solidTextBackground(primaryColor),
  success: () => solidTextBackground(_SLIDE_BACKGROUND_COLOR),
  danger: () => solidTextBackground(_CF_RED),
};

function solidTextBackground(color: string): ResolvedTextBackground {
  return {
    containerStyle: {
      backgroundColor: color,
      padding: TEXT_BACKGROUND_PADDING,
    },
    textColor: getTextColorForBackground(color),
  };
}

function resolveTextBackground(
  bg: string | undefined,
  primaryColor: string,
): ResolvedTextBackground | undefined {
  const key = TEXT_BACKGROUND_KEYS.find((k) => k === bg);
  return key === undefined || key === "none"
    ? undefined
    : TEXT_BACKGROUNDS[key](primaryColor);
}

async function convertLayoutNode(
  node: LayoutNode<ContentBlock>,
  primaryColor: string,
  deckStyle: DeckStyleContext,
): Promise<LayoutNode<PageContentItem>> {
  if (node.type === "item") {
    if (!node.data) {
      return {
        type: "item",
        id: node.id,
        span: node.span,
        data: { spacer: true },
      };
    }
    const resolved = node.data.type === "text"
      ? resolveTextBackground(node.data.style?.textBackground, primaryColor)
      : undefined;
    return {
      type: "item",
      id: node.id,
      span: node.span,
      data: await convertBlockToPageContentItem(
        node.data,
        resolved?.textColor,
        deckStyle,
      ),
      style: resolved?.containerStyle,
    };
  }

  return {
    type: node.type,
    id: node.id,
    span: node.span,
    children: Array.isArray(node.children)
      ? await Promise.all(
        node.children.map((c) => convertLayoutNode(c, primaryColor, deckStyle)),
      )
      : [],
  };
}

function makePlaceholderTextItem(
  textColor: string | undefined,
  deckStyle: DeckStyleContext,
): PageContentItem {
  return {
    markdown: unavailableItemMarkdown(),
    style: {
      text: {
        base: {
          font: getSlideFontInfo(deckStyle.fontFamily, false, false),
          fontSize: getBaseText().fontSize * MARKDOWN_TEXT_SIZE_SCALE,
          ...(textColor ? { color: textColor } : {}),
        },
      },
    },
  };
}

async function convertBlockToPageContentItem(
  block: ContentBlock,
  textColor: string | undefined,
  deckStyle: DeckStyleContext,
): Promise<PageContentItem> {
  if (block.type === "text") {
    const baseFontSize = getBaseText().fontSize * MARKDOWN_TEXT_SIZE_SCALE;
    // TEXT_SIZE_REL[block.style?.textSize ?? DEFAULT_TEXT_SIZE_KEY];
    const fontFamily = deckStyle.fontFamily;
    return {
      markdown: slideRenderMarkdown(block.markdown),
      style: {
        text: {
          base: {
            font: getSlideFontInfo(fontFamily, false, false),
            fontSize: baseFontSize,
            ...(textColor ? { color: textColor } : {}),
          },
        },
      },
    };
  }

  if (block.type === "image") {
    if (!block.imgFile) {
      return { spacer: true };
    }
    const resImg = await getImgFromCacheOrFetch(
      `${_SERVER_HOST}/${block.imgFile}`,
    );
    if (!resImg.success) {
      return makePlaceholderTextItem(textColor, deckStyle);
    }
    const imageItem: ImageInputs = {
      image: resImg.data,
      fit: block.style?.imgFit ?? "contain",
      align: block.style?.imgAlign,
    };
    return imageItem;
  }

  if (!block.bundle) {
    return { spacer: true };
  }

  try {
    await awaitFigureBoundaries(block.bundle);
    const built = buildFigureInputs(block.bundle, deckStyle);
    return built.ok
      ? built.inputs as PageContentItem
      : makePlaceholderTextItem(textColor, deckStyle);
  } catch {
    return makePlaceholderTextItem(textColor, deckStyle);
  }
}
