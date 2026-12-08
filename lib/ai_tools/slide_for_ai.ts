import {
  describePage,
  describePageFit,
  type LayoutNode,
  type LayoutNodeId,
  type MeasuredPage,
  type PageContentItem,
  type PageHeaderFooterPartId,
  type PageInputs,
  type PageNames,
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

const LIST = {
  en: new Intl.ListFormat("en", { type: "conjunction" }),
  fr: new Intl.ListFormat("fr", { type: "conjunction" }),
  pt: new Intl.ListFormat("pt", { type: "conjunction" }),
};

// Thai is joined by hand, as panther joins it: CLDR runs the last id into
// the word before it.
function thaiList(ids: readonly string[]): string {
  return ids.length < 2
    ? ids.join("")
    : `${ids.slice(0, -1).join(" ")} และ ${ids[ids.length - 1]}`;
}

// A rows or cols node holding one block is that block's cell, as a row of
// spans gives each block one; one holding more is a stack, its nodes top to
// bottom, or a row, its nodes side by side.
function containerName(
  type: "rows" | "cols",
  blockIds: readonly string[],
): TranslatableString {
  if (blockIds.length === 0) {
    return type === "rows"
      ? {
        en: "an empty stack",
        fr: "une pile vide",
        pt: "uma pilha vazia",
        th: "กลุ่มแนวตั้งที่ว่าง",
      }
      : {
        en: "an empty row",
        fr: "une rangée vide",
        pt: "uma linha vazia",
        th: "แถวที่ว่าง",
      };
  }
  if (blockIds.length === 1) {
    const id = blockIds[0];
    return {
      en: `the cell of block ${id}`,
      fr: `la cellule du bloc ${id}`,
      pt: `a célula do bloco ${id}`,
      th: `ช่องของบล็อก ${id}`,
    };
  }
  const en = LIST.en.format(blockIds);
  const fr = LIST.fr.format(blockIds);
  const pt = LIST.pt.format(blockIds);
  const th = thaiList(blockIds);
  return type === "rows"
    ? {
      en: `the stack of blocks ${en}`,
      fr: `la pile des blocs ${fr}`,
      pt: `a pilha dos blocos ${pt}`,
      th: `กลุ่มแนวตั้งของบล็อก ${th}`,
    }
    : {
      en: `the row of blocks ${en}`,
      fr: `la rangée des blocs ${fr}`,
      pt: `a linha dos blocos ${pt}`,
      th: `แถวของบล็อก ${th}`,
    };
}

function blockIdsOf(node: LayoutNode<PageContentItem>): string[] {
  return node.type === "item" ? [node.id] : node.children.flatMap(blockIdsOf);
}

function containerNames(
  node: LayoutNode<PageContentItem>,
): [LayoutNodeId, TranslatableString][] {
  return node.type === "item" ? [] : [
    [node.id, containerName(node.type, blockIdsOf(node))],
    ...node.children.flatMap(containerNames),
  ];
}

// The slide's names in the words the model writes with: a block by its id, a
// rows or cols node by the blocks it holds, since the model never sees a
// container's id, a cover's, a section's, a header's or a footer's text by
// the slide field `slideFieldOf` maps its primitive id to, and a logo row by
// its deck setting.
export function slidePageNames(
  page: PageInputs,
  slideFieldOf: (primitiveId: string) => string | undefined,
): PageNames {
  const containers = new Map(
    page.type === "freeform" ? containerNames(page.content) : [],
  );
  return {
    node: (id) => containers.get(id) ?? blockName(id),
    part: (id) => {
      const logos = LOGO_ROWS[id];
      if (logos !== undefined) return logos;
      const field = slideFieldOf(id);
      return field === undefined ? undefined : fieldName(field);
    },
  };
}

// What every slide tool tells the model of a slide: which slide, then
// panther's descriptions of what its measured page shows and of how it fits,
// under the slide's names, in English, as the rest of what the model reads
// is written. Both are resolved before the line is written from the slide's
// id, since a write resolves its result before it lands and learns a created
// slide's id after. `slideId` is null for a draft, which has none.
export function describeSlideForAI(
  page: MeasuredPage | Error,
  slideFieldOf: (primitiveId: string) => string | undefined,
): (slideId: string | null) => string {
  if (page instanceof Error) {
    return (slideId) =>
      `${slideSubject(slideId)}: could not be measured: ${page.message}`;
  }
  const names = slidePageNames(page.inputs, slideFieldOf);
  const shows = resolveTS(describePage(page.inputs, names), "en");
  const fit = resolveTS(describePageFit(page, names), "en");
  const broken = page.overflow ? " The slide is broken until it fits." : "";
  return (slideId) => `${slideSubject(slideId)}: ${shows} ${fit}${broken}`;
}

function slideSubject(slideId: string | null): string {
  return slideId === null ? "Draft slide" : `Slide ${slideId}`;
}

// The deck outline says only whether a slide fits: how it fits is a
// paragraph, which the slide's own read gives.
export function describeSlideFitInOutline(page: MeasuredPage | Error): string {
  if (page instanceof Error) {
    return `Could not be measured: ${page.message}`;
  }
  return page.overflow ? "Does not fit the page." : "Fits the page.";
}
