// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  isOverflow,
  type LayoutNodeId,
  type LayoutOverflowCause,
  type MeasuredPage,
  type PageHeaderFooterPartId,
  type PageOverflowCause,
  type PageStackPartId,
  type TranslatableString,
} from "./deps.ts";
import {
  figurePartSentences,
  pageFigureBelowFloorSentences,
} from "./_internal/figure_sentences.ts";
import {
  type Excess,
  excessOf,
  type Format,
  joinSentences,
  ptOf,
  say,
  type Words,
} from "./_internal/language.ts";

// A node's name starts the sentences about it, its first letter capitalised,
// so in every language it is a noun phrase for one thing that reads there:
// "block a1b", "le bloc a1b", never "a1b". A part's name is set after a colon
// or "for", and may be plural.
export type PageFitNames = {
  node: (id: LayoutNodeId) => TranslatableString;
  part?: (
    id: PageStackPartId | PageHeaderFooterPartId,
  ) => TranslatableString | undefined;
};

type PartId = PageStackPartId | PageHeaderFooterPartId;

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
    th: "วันที่ของส่วนหัว",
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

const FITS: Words<null> = {
  en: () => "The content fits the page.",
  fr: () => "Le contenu tient sur la page.",
  pt: () => "O conteúdo cabe na página.",
  th: () => "เนื้อหาอยู่ในหน้าได้ทั้งหมด",
};

const DOES_NOT_FIT: Words<null> = {
  en: () => "The content does not fit the page.",
  fr: () => "Le contenu ne tient pas sur la page.",
  pt: () => "O conteúdo não cabe na página.",
  th: () => "หน้านี้มีที่ไม่พอสำหรับเนื้อหา",
};

type Names = { names: TranslatableString[] };

function subject(names: TranslatableString[], f: Format): string {
  return f.capital(f.list(names.map(f.name)));
}

// A height need names the space it is a height of, so that "that space"
// after it has something to point at.
const LAYOUT_HEIGHT: Words<Names & { excess: Excess }> = {
  en: ({ names, excess }, f) => {
    if (excess.kind === "no-room") {
      return "The page has no height left for its content.";
    }
    const verb = names.length > 1 ? "together need" : "needs";
    const need = excess.kind === "times"
      ? `about ${f.times(excess.times)} times the height of`
      : `about ${f.percent(excess.share)} more height than`;
    return `${
      subject(names, f)
    } ${verb} ${need} the space the page has for content, so part of the content runs past the bottom of that space.`;
  },
  fr: ({ names, excess }, f) => {
    if (excess.kind === "no-room") {
      return "La page n'a plus de hauteur pour son contenu.";
    }
    const verb = names.length > 1 ? "ont besoin ensemble" : "a besoin";
    const need = excess.kind === "times"
      ? `d'environ ${
        f.times(excess.times)
      } fois la hauteur de l'espace dont la page dispose pour son contenu`
      : `d'une hauteur supérieure d'environ ${
        f.percent(excess.share)
      } à celle de l'espace dont la page dispose pour son contenu`;
    return `${
      subject(names, f)
    } ${verb} ${need}, si bien qu'une partie du contenu dépasse le bas de cet espace.`;
  },
  pt: ({ names, excess }, f) => {
    if (excess.kind === "no-room") {
      return "A página não tem altura que sobre para o seu conteúdo.";
    }
    const verb = names.length > 1 ? "precisam, em conjunto," : "precisa";
    const need = excess.kind === "times"
      ? `de cerca de ${
        f.times(excess.times)
      } vezes a altura do espaço que a página tem para o conteúdo`
      : `de uma altura cerca de ${
        f.percent(excess.share)
      } maior do que a do espaço que a página tem para o conteúdo`;
    return `${
      subject(names, f)
    } ${verb} ${need}, pelo que parte do conteúdo passa para lá do fundo desse espaço.`;
  },
  th: ({ names, excess }, f) => {
    if (excess.kind === "no-room") {
      return "หน้าไม่มีความสูงเหลือสำหรับเนื้อหาเลย";
    }
    const together = names.length > 1 ? "รวมกัน" : "";
    const need = excess.kind === "times"
      ? `ประมาณ ${f.times(excess.times)} เท่าของความสูงของพื้นที่ที่หน้ามีสำหรับเนื้อหา`
      : `มากกว่าความสูงของพื้นที่ที่หน้ามีสำหรับเนื้อหาประมาณ ${f.percent(excess.share)}`;
    return `${
      subject(names, f)
    } ${together}ต้องใช้ความสูง${need} บางส่วนของเนื้อหาจึงเลยขอบล่างของพื้นที่นั้นออกไป`;
  },
};

// The room a block in a column is given is said as the width it is given on
// the page: "the page column" read as a table's column.
const LAYOUT_WIDTH: Words<Names & { excess: Excess; inColumn: boolean }> = {
  en: ({ names, excess, inColumn }, f) => {
    if (excess.kind === "no-room") {
      return "The page has no width left for its content.";
    }
    return excess.kind === "times"
      ? `${subject(names, f)} needs about ${f.times(excess.times)} times ${
        inColumn
          ? "the width it is given on the page"
          : "the width the page has for content"
      }.`
      : `${subject(names, f)} needs about ${
        f.percent(excess.share)
      } more width than ${
        inColumn ? "it is given on the page" : "the page has for content"
      }.`;
  },
  fr: ({ names, excess, inColumn }, f) => {
    if (excess.kind === "no-room") {
      return "La page n'a plus de largeur pour son contenu.";
    }
    const room = inColumn
      ? "qui lui est donnée sur la page"
      : "dont la page dispose pour son contenu";
    return excess.kind === "times"
      ? `${subject(names, f)} a besoin d'environ ${
        f.times(excess.times)
      } fois la largeur ${room}.`
      : `${subject(names, f)} a besoin d'une largeur supérieure d'environ ${
        f.percent(excess.share)
      } à celle ${room}.`;
  },
  pt: ({ names, excess, inColumn }, f) => {
    if (excess.kind === "no-room") {
      return "A página não tem largura que sobre para o seu conteúdo.";
    }
    const room = inColumn
      ? "que lhe é dada na página"
      : "que a página tem para o conteúdo";
    return excess.kind === "times"
      ? `${subject(names, f)} precisa de cerca de ${
        f.times(excess.times)
      } vezes a largura ${room}.`
      : `${subject(names, f)} precisa de uma largura cerca de ${
        f.percent(excess.share)
      } maior do que a ${room}.`;
  },
  th: ({ names, excess, inColumn }, f) => {
    if (excess.kind === "no-room") {
      return "หน้าไม่มีความกว้างเหลือสำหรับเนื้อหาเลย";
    }
    const room = inColumn ? "ที่ได้รับบนหน้า" : "ที่หน้ามีสำหรับเนื้อหา";
    return excess.kind === "times"
      ? `${subject(names, f)} ต้องใช้ความกว้างประมาณ ${
        f.times(excess.times)
      } เท่าของความกว้าง${room}`
      : `${subject(names, f)} ต้องใช้ความกว้างมากกว่า${room}ประมาณ ${
        f.percent(excess.share)
      }`;
  },
};

// Whether what a layout cause names fits the page alone, along the cause's
// axis, since one node can fit alone along one axis and not the other. Where
// one part does not, no layout of the page holds it. Where each does, that is
// all there is to say: parts that each fit alone may fit together in no
// layout.
const FAULT: Words<
  {
    axis: LayoutOverflowCause["axis"];
    fault: LayoutOverflowCause["fault"];
    names: TranslatableString[];
  }
> = {
  en: ({ axis, fault, names }, f) => {
    const several = names.length > 1;
    if (fault === "arrangement") {
      return several
        ? `Each of them fits the page's ${axis} on its own.`
        : `${subject(names, f)} fits the page's ${axis} on its own.`;
    }
    return several
      ? `${
        subject(names, f)
      } do not fit the page's ${axis} even on their own, so no layout of the page holds them.`
      : `${
        subject(names, f)
      } does not fit the page's ${axis} even on its own, so no layout of the page holds it.`;
  },
  fr: ({ axis, fault, names }, f) => {
    const several = names.length > 1;
    const along = axis === "height" ? "en hauteur" : "en largeur";
    if (fault === "arrangement") {
      return several
        ? `Chacun d'eux tient sur la page ${along} quand rien d'autre n'y figure.`
        : `${
          subject(names, f)
        } tient sur la page ${along} quand rien d'autre n'y figure.`;
    }
    return several
      ? `${
        subject(names, f)
      } ne tiennent pas sur la page ${along}, même quand rien d'autre n'y figure, donc aucune mise en page ne permet de les y faire tenir.`
      : `${
        subject(names, f)
      } ne tient pas sur la page ${along}, même quand rien d'autre n'y figure, donc aucune mise en page ne permet de l'y faire tenir.`;
  },
  pt: ({ axis, fault, names }, f) => {
    const several = names.length > 1;
    const dim = axis === "height" ? "altura" : "largura";
    if (fault === "arrangement") {
      return several
        ? `Cada um deles cabe sozinho na ${dim} da página.`
        : `${
          subject(names, f)
        } cabe na ${dim} da página quando nada mais está nela.`;
    }
    return several
      ? `${
        subject(names, f)
      } não cabem na ${dim} da página nem quando nada mais está nela, pelo que não cabem em nenhuma disposição da página.`
      : `${
        subject(names, f)
      } não cabe na ${dim} da página nem quando nada mais está nela, pelo que não cabe em nenhuma disposição da página.`;
  },
  th: ({ axis, fault, names }, f) => {
    const dim = axis === "height" ? "ความสูง" : "ความกว้าง";
    if (fault === "arrangement") {
      return names.length > 1
        ? `หน้านี้มี${dim}พอสำหรับแต่ละอันเมื่อไม่มีสิ่งอื่นอยู่ในหน้า`
        : `หน้านี้มี${dim}พอสำหรับ${f.list(names.map(f.name))} เมื่อไม่มีสิ่งอื่นอยู่ในหน้า`;
    }
    return `หน้านี้มี${dim}ไม่พอสำหรับ${
      f.list(names.map(f.name))
    } แม้ไม่มีสิ่งอื่นอยู่ในหน้า จึงไม่มีการจัดหน้าแบบใดที่ใส่ได้`;
  },
};

// The lead of a figure's own causes, which name "the figure" as theirs. A
// lead that said only that a block holds a figure was a sentence readers
// could not place, and "its place" named a location, not room.
const FIGURE_PART_DOES_NOT_FIT: Words<Names> = {
  en: ({ names }, f) =>
    `${
      subject(names, f)
    } holds a figure, and not all of that figure fits the space it has on the page.`,
  fr: ({ names }, f) =>
    `${
      subject(names, f)
    } contient une figure qui ne tient pas tout entière dans l'espace qu'elle a sur la page.`,
  pt: ({ names }, f) =>
    `${
      subject(names, f)
    } contém uma figura que não cabe toda no espaço que tem na página.`,
  th: ({ names }, f) =>
    `${subject(names, f)} มีรูปอยู่หนึ่งรูป และพื้นที่ที่รูปนั้นได้รับในหน้าไม่พอสำหรับรูปทั้งหมด`,
};

const STACK: Words<Names & { axis: "height" | "width"; excess: Excess }> = {
  en: ({ names, axis, excess }, f) => {
    const parts = f.list(names.map(f.name));
    if (excess.kind === "no-room") {
      return `The page has no ${axis} left for ${parts} once its padding is taken.`;
    }
    if (axis === "height") {
      // The parts lead, since readers could not place them set after a colon,
      // and the height is of the space the page has, as a layout's is.
      const need = excess.kind === "times"
        ? `about ${f.times(excess.times)} times the height of`
        : `about ${f.percent(excess.share)} more height than`;
      return `${subject(names, f)} ${
        names.length > 1 ? "together need" : "needs"
      } ${need} the space the page has for its content.`;
    }
    const need = excess.kind === "times"
      ? `about ${f.times(excess.times)} times the ${axis} it has`
      : `about ${f.percent(excess.share)} more ${axis} than it has`;
    return `The page is too narrow for ${parts}, whose longest word needs ${need}.`;
  },
  fr: ({ names, axis, excess }, f) => {
    const parts = f.list(names.map(f.name));
    if (excess.kind === "no-room") {
      return `La page n'a plus de ${
        axis === "height" ? "hauteur" : "largeur"
      } pour ${parts} une fois ses marges déduites.`;
    }
    if (axis === "height") {
      const need = excess.kind === "times"
        ? `d'environ ${
          f.times(excess.times)
        } fois la hauteur de l'espace dont la page dispose pour son contenu`
        : `d'une hauteur supérieure d'environ ${
          f.percent(excess.share)
        } à celle de l'espace dont la page dispose pour son contenu`;
      return `${subject(names, f)} ${
        names.length > 1 ? "ont besoin ensemble" : "a besoin"
      } ${need}.`;
    }
    const need = excess.kind === "times"
      ? `d'environ ${f.times(excess.times)} fois la largeur dont elle dispose`
      : `d'une largeur supérieure d'environ ${
        f.percent(excess.share)
      } à celle dont elle dispose`;
    return `La page est trop étroite pour ${parts}, dont le mot le plus long a besoin ${need}.`;
  },
  pt: ({ names, axis, excess }, f) => {
    const parts = f.list(names.map(f.name));
    if (excess.kind === "no-room") {
      return `A página não tem ${
        axis === "height" ? "altura" : "largura"
      } que sobre para ${parts} depois das suas margens.`;
    }
    if (axis === "height") {
      const need = excess.kind === "times"
        ? `de cerca de ${
          f.times(excess.times)
        } vezes a altura do espaço que a página tem para o seu conteúdo`
        : `de uma altura cerca de ${
          f.percent(excess.share)
        } maior do que a do espaço que a página tem para o seu conteúdo`;
      return `${subject(names, f)} ${
        names.length > 1 ? "precisam, em conjunto," : "precisa"
      } ${need}.`;
    }
    const need = excess.kind === "times"
      ? `de cerca de ${f.times(excess.times)} vezes a largura que tem`
      : `de uma largura cerca de ${
        f.percent(excess.share)
      } maior do que a que tem`;
    return `A página é demasiado estreita para ${parts}, cuja palavra mais longa precisa ${need}.`;
  },
  th: ({ names, axis, excess }, f) => {
    const parts = f.list(names.map(f.name));
    const dim = axis === "height" ? "ความสูง" : "ความกว้าง";
    if (excess.kind === "no-room") {
      return `หน้าไม่มี${dim}เหลือสำหรับ ${parts} หลังหักระยะขอบ`;
    }
    if (axis === "height") {
      const need = excess.kind === "times"
        ? `ความสูงประมาณ ${
          f.times(excess.times)
        } เท่าของความสูงของพื้นที่ที่หน้ามีสำหรับเนื้อหา`
        : `ความสูงมากกว่าความสูงของพื้นที่ที่หน้ามีสำหรับเนื้อหาประมาณ ${
          f.percent(excess.share)
        }`;
      return `${subject(names, f)}${
        names.length > 1 ? "รวมกัน" : ""
      }ต้องใช้${need}`;
    }
    const need = excess.kind === "times"
      ? `${dim}ประมาณ ${f.times(excess.times)} เท่าของที่มี`
      : `${dim}มากกว่าที่มีประมาณ ${f.percent(excess.share)}`;
    return `หน้าแคบเกินไปสำหรับ ${parts} ซึ่งคำที่ยาวที่สุดต้องใช้${need}`;
  },
};

// A header's or a footer's texts wrap at its width, so only the longest word
// of one, which cannot wrap, makes it too narrow, with the space it keeps for
// its logo row beside that word.
type HeaderFooterNeed =
  | {
    kind: "word";
    texts: TranslatableString[];
    logos: TranslatableString | undefined;
  }
  | { kind: "logos"; logos: TranslatableString };

type HeaderFooterArgs = {
  need: HeaderFooterNeed;
  where: "header" | "footer";
  excess: Excess;
};

function headerFooterNeed(
  ids: PageHeaderFooterPartId[],
  partName: (id: PartId) => TranslatableString,
): HeaderFooterNeed {
  const logos = ids.find((id) => id === "headerLogos" || id === "footerLogos");
  const texts = ids.filter((id) => id !== logos).map(partName);
  return texts.length === 0 && logos !== undefined
    ? { kind: "logos", logos: partName(logos) }
    : {
      kind: "word",
      texts,
      logos: logos === undefined ? undefined : partName(logos),
    };
}

function headerFooterParts(need: HeaderFooterNeed): TranslatableString[] {
  return need.kind === "logos"
    ? [need.logos]
    : [...need.texts, ...(need.logos === undefined ? [] : [need.logos])];
}

const HEADER_FOOTER: Words<HeaderFooterArgs> = {
  en: ({ need, where, excess }, f) => {
    if (excess.kind === "no-room") {
      return `The ${where} has no width left for ${
        f.list(headerFooterParts(need).map(f.name))
      }.`;
    }
    const room = excess.kind === "times"
      ? `about ${f.times(excess.times)} times the width of the ${where}`
      : `about ${f.percent(excess.share)} more width than the ${where} has`;
    if (need.kind === "logos") {
      return `The space kept for ${f.name(need.logos)} needs ${room}.`;
    }
    const word = `The longest word of ${f.list(need.texts.map(f.name))}`;
    return need.logos === undefined
      ? `${word} needs ${room}.`
      : `${word} and the space kept for ${
        f.name(need.logos)
      } beside that word together need ${room}.`;
  },
  fr: ({ need, where, excess }, f) => {
    if (excess.kind === "no-room") {
      return `${
        where === "header" ? "L'en-tête" : "Le pied de page"
      } n'a plus de largeur pour ${
        f.list(headerFooterParts(need).map(f.name))
      }.`;
    }
    const of = where === "header" ? "de l'en-tête" : "du pied de page";
    const room = excess.kind === "times"
      ? `d'environ ${f.times(excess.times)} fois la largeur ${of}`
      : `d'une largeur supérieure d'environ ${
        f.percent(excess.share)
      } à celle ${of}`;
    if (need.kind === "logos") {
      return `L'espace réservé pour ${f.name(need.logos)} a besoin ${room}.`;
    }
    const word = `Dans ${f.list(need.texts.map(f.name))}, le mot le plus long`;
    return need.logos === undefined
      ? `${word} a besoin ${room}.`
      : `${word} et l'espace réservé à côté de ce mot pour ${
        f.name(need.logos)
      } ont besoin ensemble ${room}.`;
  },
  pt: ({ need, where, excess }, f) => {
    if (excess.kind === "no-room") {
      return `${
        where === "header" ? "O cabeçalho" : "O rodapé"
      } não tem largura que sobre para ${
        f.list(headerFooterParts(need).map(f.name))
      }.`;
    }
    const of = where === "header" ? "do cabeçalho" : "do rodapé";
    const room = excess.kind === "times"
      ? `de cerca de ${f.times(excess.times)} vezes a largura ${of}`
      : `de uma largura cerca de ${
        f.percent(excess.share)
      } maior do que a ${of}`;
    if (need.kind === "logos") {
      return `O espaço reservado para ${f.name(need.logos)} precisa ${room}.`;
    }
    const word = `A palavra mais longa ${
      f.list(need.texts.map((text) => ptOf(f.name(text))))
    }`;
    return need.logos === undefined
      ? `${word} precisa ${room}.`
      : `${word} e o espaço reservado ao lado dela para ${
        f.name(need.logos)
      } precisam, em conjunto, ${room}.`;
  },
  th: ({ need, where, excess }, f) => {
    const who = where === "header" ? "ส่วนหัว" : "ส่วนท้าย";
    if (excess.kind === "no-room") {
      return `${who}ไม่มีความกว้างเหลือสำหรับ ${
        f.list(headerFooterParts(need).map(f.name))
      }`;
    }
    const room = excess.kind === "times"
      ? `ความกว้างประมาณ ${f.times(excess.times)} เท่าของความกว้างของ${who}`
      : `ความกว้างมากกว่าที่${who}มีประมาณ ${f.percent(excess.share)}`;
    if (need.kind === "logos") {
      return `พื้นที่ที่เว้นไว้สำหรับ${f.name(need.logos)}ต้องใช้${room}`;
    }
    const word = `คำที่ยาวที่สุดใน${f.list(need.texts.map(f.name))}`;
    return need.logos === undefined
      ? `${word}ต้องใช้${room}`
      : `${word} รวมกับพื้นที่ที่เว้นไว้ข้างคำนั้นสำหรับ${f.name(need.logos)} ต้องใช้${room}`;
  },
};

type LayoutCause = Extract<PageOverflowCause, { where: "layout" }>;
type FigureCause = Extract<PageOverflowCause, { where: "figure" }>;

function layoutSentences(
  measured: MeasuredPage,
  cause: LayoutCause,
  names: PageFitNames,
): TranslatableString[] {
  const excess = excessOf(cause.need, cause.available);
  const named = cause.neededBy.map((n) => names.node(n.id));
  if (excess.kind === "no-room") {
    return [
      cause.axis === "height"
        ? say(LAYOUT_HEIGHT, { names: named, excess })
        : say(LAYOUT_WIDTH, { names: named, excess, inColumn: false }),
    ];
  }
  const notAlone = cause.neededBy.filter((n) =>
    isOverflow(n.needAlone, cause.availableAlone)
  );
  const fault = say(FAULT, {
    axis: cause.axis,
    fault: cause.fault,
    names: cause.fault === "arrangement"
      ? named
      : notAlone.map((n) => names.node(n.id)),
  });
  const figures = cause.neededBy.flatMap((n) =>
    figureBelowFloor(measured, n.id, names, cause.axis)
  );
  if (cause.axis === "height") {
    return [say(LAYOUT_HEIGHT, { names: named, excess }), fault, ...figures];
  }
  return [
    say(LAYOUT_WIDTH, {
      names: named,
      excess,
      inColumn: cause.available < cause.availableAlone,
    }),
    fault,
    ...figures,
  ];
}

// What the figure an item holds draws in its content rect, which the item's
// cause says is smaller than it needs along `axis`, and how many of its
// members fit there along it, each said of the figure in the item.
function figureBelowFloor(
  measured: MeasuredPage,
  id: LayoutNodeId,
  names: PageFitNames,
  axis: LayoutCause["axis"],
): TranslatableString[] {
  const item = measured.type === "freeform"
    ? measured.mItems.get(id)
    : undefined;
  if (item?.type !== "figure") {
    return [];
  }
  const mFigure = item.mFigure;
  return mFigure.overflowCauses.flatMap((c) =>
    c.where === "figure" && c.axis === axis
      ? pageFigureBelowFloorSentences(mFigure, c, names.node(id))
      : []
  );
}

function figureSentences(
  causes: FigureCause[],
  names: PageFitNames,
): TranslatableString[] {
  const byItem = new Map<LayoutNodeId, FigureCause["cause"][]>();
  for (const { item, cause } of causes) {
    byItem.set(item, [...(byItem.get(item) ?? []), cause]);
  }
  return [...byItem].flatMap(([id, itemCauses]) => [
    say(FIGURE_PART_DOES_NOT_FIT, { names: [names.node(id)] }),
    ...figurePartSentences(itemCauses),
  ]);
}

export function describePageFit(
  measured: MeasuredPage,
  names: PageFitNames,
): TranslatableString {
  const causes = measured.overflowCauses;
  if (causes.length === 0) {
    return say(FITS, null);
  }
  const partName = (id: PartId) => names.part?.(id) ?? PART_WORDS[id];
  return joinSentences([
    say(DOES_NOT_FIT, null),
    ...causes.flatMap((c) =>
      c.where === "layout" ? layoutSentences(measured, c, names) : []
    ),
    ...causes.flatMap((c) => {
      switch (c.where) {
        case "stack":
          return [say(STACK, {
            names: c.neededBy.map((n) => partName(n.id)),
            axis: c.axis,
            excess: excessOf(c.need, c.available),
          })];
        case "header":
        case "footer":
          return [say(HEADER_FOOTER, {
            need: headerFooterNeed(c.neededBy.map((n) => n.id), partName),
            where: c.where,
            excess: excessOf(c.need, c.available),
          })];
        default:
          return [];
      }
    }),
    ...figureSentences(
      causes.flatMap((c) => c.where === "figure" ? [c] : []),
      names,
    ),
  ]);
}
