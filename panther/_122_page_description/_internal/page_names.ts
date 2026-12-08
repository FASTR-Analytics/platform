// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type {
  LayoutNodeId,
  PageHeaderFooterPartId,
  PageStackPartId,
  TranslatableString,
} from "../deps.ts";

// The caller's names for a page's layout nodes and for its stack, header and
// footer parts, which both of a page's descriptions name them by. Each is a
// noun phrase for one thing that reads in every language where a sentence
// starts with it, its first letter capitalised: "block a1b", "le bloc a1b",
// never "a1b". A part's name may be plural, as its logos are.
export type PageNames = {
  node: (id: LayoutNodeId) => TranslatableString;
  part?: (
    id: PageStackPartId | PageHeaderFooterPartId,
  ) => TranslatableString | undefined;
};

export type PartId = PageStackPartId | PageHeaderFooterPartId;

// panther's own words for a part, where the caller gives it no name.
const PART_WORDS: Readonly<Record<PartId, TranslatableString>> = {
  coverTitle: {
    en: "the cover's title",
    fr: "le titre de la couverture",
    pt: "o título da capa",
    th: "ชื่อเรื่องบนหน้าปก",
  },
  coverSubtitle: {
    en: "the cover's subtitle",
    fr: "le sous-titre de la couverture",
    pt: "o subtítulo da capa",
    th: "ชื่อรองบนหน้าปก",
  },
  coverAuthor: {
    en: "the cover's author",
    fr: "l'auteur de la couverture",
    pt: "o autor da capa",
    th: "ชื่อผู้เขียนบนหน้าปก",
  },
  coverDate: {
    en: "the cover's date",
    fr: "la date de la couverture",
    pt: "a data da capa",
    th: "วันที่บนหน้าปก",
  },
  coverLogos: {
    en: "the cover's logos",
    fr: "les logos de la couverture",
    pt: "os logótipos da capa",
    th: "โลโก้บนหน้าปก",
  },
  sectionTitle: {
    en: "the section's title",
    fr: "le titre de la section",
    pt: "o título da secção",
    th: "ชื่อหัวข้อของส่วนนี้",
  },
  sectionSubtitle: {
    en: "the section's subtitle",
    fr: "le sous-titre de la section",
    pt: "o subtítulo da secção",
    th: "ชื่อรองของส่วนนี้",
  },
  headerText: {
    en: "the header's text",
    fr: "le texte de l'en-tête",
    pt: "o texto do cabeçalho",
    th: "ข้อความของส่วนหัว",
  },
  subHeaderText: {
    en: "the header's subtitle",
    fr: "le sous-titre de l'en-tête",
    pt: "o subtítulo do cabeçalho",
    th: "ข้อความรองของส่วนหัว",
  },
  dateText: {
    en: "the header's date",
    fr: "la date de l'en-tête",
    pt: "a data do cabeçalho",
    th: "วันที่ที่เขียนในส่วนหัว",
  },
  headerLogos: {
    en: "the header's logos",
    fr: "les logos de l'en-tête",
    pt: "os logótipos do cabeçalho",
    th: "โลโก้ของส่วนหัว",
  },
  footerText: {
    en: "the footer's text",
    fr: "le texte du pied de page",
    pt: "o texto do rodapé",
    th: "ข้อความของส่วนท้าย",
  },
  footerLogos: {
    en: "the footer's logos",
    fr: "les logos du pied de page",
    pt: "os logótipos do rodapé",
    th: "โลโก้ของส่วนท้าย",
  },
};

export function partName(names: PageNames, id: PartId): TranslatableString {
  return names.part?.(id) ?? PART_WORDS[id];
}
