import {
  describePageFit,
  type MeasuredPage,
  type PageFitNames,
  type PageHeaderFooterPartId,
  type PageStackPartId,
  type TranslatableString,
} from "@timroberton/panther";
import { resolveTS } from "../translate/mod.ts";

// Each logo row a page can name, by the deck setting that picks its logos.
const LOGO_ROWS: Partial<
  Record<PageStackPartId | PageHeaderFooterPartId, TranslatableString>
> = {
  coverLogos: {
    en: "the cover's logos (logos.cover)",
    fr: "les logos de la couverture (logos.cover)",
    pt: "os logótipos da capa (logos.cover)",
    th: "โลโก้บนหน้าปก (logos.cover)",
  },
  headerLogos: {
    en: "the header's logos (logos.header)",
    fr: "les logos de l'en-tête (logos.header)",
    pt: "os logótipos do cabeçalho (logos.header)",
    th: "โลโก้ของส่วนหัว (logos.header)",
  },
  footerLogos: {
    en: "the footer's logos (logos.footer)",
    fr: "les logos du pied de page (logos.footer)",
    pt: "os logótipos do rodapé (logos.footer)",
    th: "โลโก้ของส่วนท้าย (logos.footer)",
  },
};

function blockName(id: string): TranslatableString {
  return {
    en: `block ${id}`,
    fr: `le bloc ${id}`,
    pt: `o bloco ${id}`,
    th: `บล็อก ${id}`,
  };
}

function fieldName(field: string): TranslatableString {
  return {
    en: `the ${field} field`,
    fr: `le champ ${field}`,
    pt: `o campo ${field}`,
    th: `ช่อง ${field}`,
  };
}

// The slide's names in the words the model writes with: a block by its id, a
// cover's, a section's, a header's or a footer's text by the slide field
// `slideFieldOf` maps its primitive id to, and a logo row by its deck setting.
export function slidePageFitNames(
  slideFieldOf: (primitiveId: string) => string | undefined,
): PageFitNames {
  return {
    node: blockName,
    part: (id) => {
      const logos = LOGO_ROWS[id];
      if (logos !== undefined) return logos;
      const field = slideFieldOf(id);
      return field === undefined ? undefined : fieldName(field);
    },
  };
}

// What every slide tool tells the model of how a slide fits its page: which
// slide, then panther's description of its measured page under the slide's
// names, in English, as the rest of what the model reads is written.
// `slideId` is null for a draft, which has none.
export function describeSlideFitForAI(
  slideId: string | null,
  page: MeasuredPage | Error,
  slideFieldOf: (primitiveId: string) => string | undefined,
): string {
  const subject = slideId === null ? "Draft slide" : `Slide ${slideId}`;
  if (page instanceof Error) {
    return `${subject}: could not be measured: ${page.message}`;
  }
  const fit = resolveTS(
    describePageFit(page, slidePageFitNames(slideFieldOf)),
    "en",
  );
  return page.overflow
    ? `${subject}: ${fit} The slide is broken until it fits.`
    : `${subject}: ${fit}`;
}

// The deck outline says only whether a slide fits: how it fits is a
// paragraph, which the slide's own read gives.
export function describeSlideFitInOutline(page: MeasuredPage | Error): string {
  if (page instanceof Error) {
    return `Could not be measured: ${page.message}`;
  }
  return page.overflow ? "Does not fit the page." : "Fits the page.";
}
