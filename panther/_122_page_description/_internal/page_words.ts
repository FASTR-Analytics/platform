// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type { Format, PageInputs, TranslatableString, Words } from "../deps.ts";

// What a page shows, in sentences written whole in each language. A page's
// own text is set in as its author wrote it; a node or a part is set in under
// the caller's name for it, or panther's words for a part.

const lead = (name: TranslatableString, f: Format) => f.capital(f.name(name));

// A sentence that ends with a quoted text ending a sentence of its own takes
// no second full stop.
const stop = (text: string) => /[.!?…]$/.test(text) ? "" : ".";

export const PAGE_KIND: Words<PageInputs["type"]> = {
  en: (kind) =>
    ({
      cover: "The page is a cover.",
      section: "The page is a section page.",
      freeform: "The page is a content page.",
    })[kind],
  fr: (kind) =>
    ({
      cover: "La page est une couverture.",
      section: "La page est une page de section.",
      freeform: "La page est une page de contenu.",
    })[kind],
  pt: (kind) =>
    ({
      cover: "A página é uma capa.",
      section: "A página é uma página de secção.",
      freeform: "A página é uma página de conteúdo.",
    })[kind],
  th: (kind) =>
    ({
      cover: "หน้านี้เป็นหน้าปก",
      section: "หน้านี้เป็นหน้าแบ่งส่วน",
      freeform: "หน้านี้เป็นหน้าเนื้อหา",
    })[kind],
};

export const PART_TEXT: Words<{ part: TranslatableString; text: string }> = {
  en: ({ part, text }, f) =>
    `${lead(part, f)} is ${f.quote(text)}${stop(text)}`,
  fr: ({ part, text }, f) =>
    `${lead(part, f)} est ${f.quote(text)}${stop(text)}`,
  pt: ({ part, text }, f) => `${lead(part, f)} é ${f.quote(text)}${stop(text)}`,
  th: ({ part, text }, f) => `${f.name(part)} คือ ${f.quote(text)}`,
};

// Where a page's logo row stands.
export type LogoRow = "cover" | "header" | "footer";

export const LOGOS: Words<{ row: LogoRow; count: number }> = {
  en: ({ row, count }, f) =>
    `The ${row} has ${f.count(count)} ${count === 1 ? "logo" : "logos"}.`,
  fr: ({ row, count }, f) =>
    `${
      {
        cover: "La couverture",
        header: "L'en-tête",
        footer: "Le pied de page",
      }[
        row
      ]
    } a ${f.count(count)} ${count === 1 ? "logo" : "logos"}.`,
  pt: ({ row, count }, f) =>
    `${
      { cover: "A capa", header: "O cabeçalho", footer: "O rodapé" }[row]
    } tem ${f.count(count)} ${count === 1 ? "logótipo" : "logótipos"}.`,
  th: ({ row, count }, f) =>
    `${{ cover: "หน้าปก", header: "ส่วนหัว", footer: "ส่วนท้าย" }[row]}มีโลโก้ ${
      f.count(count)
    } รายการ`,
};

export const WATERMARK: Words<{ text: string }> = {
  en: ({ text }, f) => `The page's watermark is ${f.quote(text)}${stop(text)}`,
  fr: ({ text }, f) =>
    `Le filigrane de la page est ${f.quote(text)}${stop(text)}`,
  pt: ({ text }, f) =>
    `A marca de água da página é ${f.quote(text)}${stop(text)}`,
  th: ({ text }, f) => `ลายน้ำของหน้าคือ ${f.quote(text)}`,
};

export const PAGE_NUMBER: Words<{ text: string }> = {
  en: ({ text }, f) => `The page number is ${f.quote(text)}${stop(text)}`,
  fr: ({ text }, f) => `Le numéro de la page est ${f.quote(text)}${stop(text)}`,
  pt: ({ text }, f) => `O número da página é ${f.quote(text)}${stop(text)}`,
  th: ({ text }, f) => `เลขหน้าคือ ${f.quote(text)}`,
};

// What an annotation means, never where it lies: a page annotation names no
// content, only a rect of the page.
export const BOXES: Words<{ count: number }> = {
  en: ({ count }, f) =>
    count === 1
      ? "A surrounding box highlights part of the page."
      : `${f.count(count)} surrounding boxes each highlight part of the page.`,
  fr: ({ count }, f) =>
    count === 1
      ? "Un cadre de mise en évidence entoure une partie de la page."
      : `${
        f.count(count)
      } cadres de mise en évidence entourent chacun une partie de la page.`,
  pt: ({ count }, f) =>
    count === 1
      ? "Uma caixa de destaque rodeia uma parte da página."
      : `${
        f.count(count)
      } caixas de destaque rodeiam, cada uma, uma parte da página.`,
  th: ({ count }, f) =>
    count === 1
      ? "มีกรอบล้อมรอบส่วนหนึ่งของหน้าเพื่อเน้น"
      : `มีกรอบ ${f.count(count)} กรอบ แต่ละกรอบล้อมรอบส่วนหนึ่งของหน้าเพื่อเน้น`,
};

export const CONTENT: Words<{ name: TranslatableString }> = {
  en: ({ name }, f) => `The page's content is ${f.name(name)}.`,
  fr: ({ name }, f) => `Le contenu de la page est ${f.name(name)}.`,
  pt: ({ name }, f) => `O conteúdo da página é ${f.name(name)}.`,
  th: ({ name }, f) => `เนื้อหาของหน้าคือ ${f.name(name)}`,
};

// A rows node stacks the nodes it holds from top to bottom, and a cols node
// sets them side by side from left to right.
export type Arrangement = "stacked" | "side by side";

export const HOLDS: Words<
  {
    name: TranslatableString;
    nodes: TranslatableString[];
    arrangement: Arrangement;
  }
> = {
  en: ({ name, nodes, arrangement }, f) => {
    const held = f.list(nodes.map(f.name));
    return nodes.length === 1
      ? `${lead(name, f)} holds ${held}.`
      : `${lead(name, f)} holds ${held}, ${
        arrangement === "stacked"
          ? "stacked from top to bottom"
          : "side by side from left to right"
      }.`;
  },
  fr: ({ name, nodes, arrangement }, f) => {
    const held = f.list(nodes.map(f.name));
    return nodes.length === 1
      ? `${lead(name, f)} contient ${held}.`
      : `${lead(name, f)} contient, ${
        arrangement === "stacked"
          ? "de haut en bas"
          : "côte à côte de gauche à droite"
      }, ${held}.`;
  },
  pt: ({ name, nodes, arrangement }, f) => {
    const held = f.list(nodes.map(f.name));
    return nodes.length === 1
      ? `${lead(name, f)} contém ${held}.`
      : `${lead(name, f)} contém, ${
        arrangement === "stacked"
          ? "de cima para baixo"
          : "lado a lado da esquerda para a direita"
      }, ${held}.`;
  },
  th: ({ name, nodes, arrangement }, f) => {
    const held = f.list(nodes.map(f.name));
    return nodes.length === 1
      ? `${f.name(name)} มี ${held}`
      : `${f.name(name)} มี ${held} ${
        arrangement === "stacked" ? "เรียงจากบนลงล่าง" : "วางเคียงกันจากซ้ายไปขวา"
      }`;
  },
};

export const TEXT_ITEM: Words<
  { name: TranslatableString; markdown: string }
> = {
  en: ({ name, markdown }, f) =>
    `${lead(name, f)} is a text: ${f.quote(markdown)}${stop(markdown)}`,
  fr: ({ name, markdown }, f) =>
    `${lead(name, f)} est un texte : ${f.quote(markdown)}${stop(markdown)}`,
  pt: ({ name, markdown }, f) =>
    `${lead(name, f)} é um texto: ${f.quote(markdown)}${stop(markdown)}`,
  th: ({ name, markdown }, f) =>
    `${f.name(name)} เป็นข้อความ ${f.quote(markdown)}`,
};

export const FIGURE_ITEM: Words<{ name: TranslatableString }> = {
  en: ({ name }, f) => `${lead(name, f)} is a figure.`,
  fr: ({ name }, f) => `${lead(name, f)} est une figure.`,
  pt: ({ name }, f) => `${lead(name, f)} é uma figura.`,
  th: ({ name }, f) => `${f.name(name)} เป็นรูป`,
};

export const IMAGE_ITEM: Words<{ name: TranslatableString }> = {
  en: ({ name }, f) => `${lead(name, f)} is an image.`,
  fr: ({ name }, f) => `${lead(name, f)} est une image.`,
  pt: ({ name }, f) => `${lead(name, f)} é uma imagem.`,
  th: ({ name }, f) => `${f.name(name)} เป็นภาพ`,
};
