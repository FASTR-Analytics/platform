// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type { MeasuredMarkdown, TranslatableString } from "./deps.ts";
import { NEED, OTHER_AXIS_FITS } from "./_internal/figure_sentences.ts";
import {
  type Excess,
  excessOf,
  joinSentences,
  say,
  type Words,
} from "./_internal/language.ts";

const FITS: Words<null> = {
  en: () => "The text fits the space it is drawn in.",
  fr: () => "Le texte tient dans l'espace où il est dessiné.",
  pt: () => "O texto cabe no espaço em que é desenhado.",
  th: () => "ข้อความอยู่ในพื้นที่ที่ใช้วาดได้ทั้งหมด",
};

const HEAD: Words<{ width: boolean; height: boolean }> = {
  en: ({ width, height }) =>
    width && height
      ? "The text fits neither the width nor the height it is drawn at."
      : `The text does not fit the ${
        width ? "width" : "height"
      } it is drawn at.`,
  fr: ({ width, height }) =>
    width && height
      ? "Le texte ne tient ni dans la largeur ni dans la hauteur dont il dispose."
      : `Le texte ne tient pas dans la ${
        width ? "largeur" : "hauteur"
      } dont il dispose.`,
  pt: ({ width, height }) =>
    width && height
      ? "O texto não cabe nem na largura nem na altura de que dispõe."
      : `O texto não cabe na ${width ? "largura" : "altura"} de que dispõe.`,
  th: ({ width, height }) =>
    width && height
      ? "ทั้งความกว้างและความสูงที่ใช้วาดไม่พอสำหรับข้อความ"
      : `${width ? "ความกว้าง" : "ความสูง"}ที่ใช้วาดไม่พอสำหรับข้อความ`,
};

// The height a text needs after its longest word's width: "it" and "that
// height" there would read as the word and its width.
const HEIGHT_ALSO: Words<Excess> = {
  en: (excess, f) => {
    switch (excess.kind) {
      case "times":
        return `The text needs about ${
          f.times(excess.times)
        } times the height it is drawn at.`;
      case "more":
        return `The text needs about ${
          f.percent(excess.share)
        } more height than it is drawn at.`;
      case "no-room":
        return "The text is given no height at all.";
    }
  },
  fr: (excess, f) => {
    switch (excess.kind) {
      case "times":
        return `Le texte a besoin d'environ ${
          f.times(excess.times)
        } fois la hauteur dont il dispose.`;
      case "more":
        return `Le texte a besoin d'une hauteur supérieure d'environ ${
          f.percent(excess.share)
        } à celle dont il dispose.`;
      case "no-room":
        return "Le texte n'a aucune hauteur.";
    }
  },
  pt: (excess, f) => {
    switch (excess.kind) {
      case "times":
        return `O texto precisa de cerca de ${
          f.times(excess.times)
        } vezes a altura de que dispõe.`;
      case "more":
        return `O texto precisa de uma altura cerca de ${
          f.percent(excess.share)
        } maior do que a de que dispõe.`;
      case "no-room":
        return "O texto não tem nenhuma altura.";
    }
  },
  th: (excess, f) => {
    switch (excess.kind) {
      case "times":
        return `ข้อความต้องใช้ความสูงประมาณ ${
          f.times(excess.times)
        } เท่าของความสูงที่ใช้วาด`;
      case "more":
        return `ข้อความต้องใช้ความสูงมากกว่าความสูงที่ใช้วาดประมาณ ${
          f.percent(excess.share)
        }`;
      case "no-room":
        return "ข้อความไม่มีความสูงให้เลย";
    }
  },
};

const LONGEST_WORD: Words<Excess> = {
  en: (excess, f) => {
    switch (excess.kind) {
      case "times":
        return `Its longest word needs about ${
          f.times(excess.times)
        } times that width.`;
      case "more":
        return `Its longest word needs about ${
          f.percent(excess.share)
        } more width than that.`;
      case "no-room":
        return "It is given no width at all.";
    }
  },
  fr: (excess, f) => {
    switch (excess.kind) {
      case "times":
        return `Son mot le plus long a besoin d'environ ${
          f.times(excess.times)
        } fois cette largeur.`;
      case "more":
        return `Son mot le plus long a besoin d'environ ${
          f.percent(excess.share)
        } de largeur en plus.`;
      case "no-room":
        return "Aucune largeur ne lui est donnée.";
    }
  },
  pt: (excess, f) => {
    switch (excess.kind) {
      case "times":
        return `A sua palavra mais longa precisa de cerca de ${
          f.times(excess.times)
        } vezes essa largura.`;
      case "more":
        return `A sua palavra mais longa precisa de cerca de mais ${
          f.percent(excess.share)
        } de largura.`;
      case "no-room":
        return "Não lhe é dada nenhuma largura.";
    }
  },
  th: (excess, f) => {
    switch (excess.kind) {
      case "times":
        return `คำที่ยาวที่สุดต้องใช้ความกว้างประมาณ ${
          f.times(excess.times)
        } เท่าของความกว้างนี้`;
      case "more":
        return `คำที่ยาวที่สุดต้องใช้ความกว้างเพิ่มขึ้นอีกประมาณ ${f.percent(excess.share)}`;
      case "no-room":
        return "ไม่มีความกว้างให้เลย";
    }
  },
};

export function describeMarkdownFit(
  measured: MeasuredMarkdown,
): TranslatableString {
  const width = measured.overflowCauses.find((c) => c.axis === "width");
  const height = measured.overflowCauses.find((c) => c.axis === "height");
  if (width === undefined && height === undefined) {
    return say(FITS, null);
  }
  return joinSentences([
    say(HEAD, { width: width !== undefined, height: height !== undefined }),
    ...(width === undefined
      ? []
      : [say(LONGEST_WORD, excessOf(width.need, width.available))]),
    ...(height === undefined ? [] : width === undefined
      ? [say(NEED, {
        axis: "height",
        excess: excessOf(height.need, height.available),
      })]
      : [say(HEIGHT_ALSO, excessOf(height.need, height.available))]),
    ...(height === undefined
      ? [say(OTHER_AXIS_FITS, { axis: "height", subject: "text" })]
      : width === undefined
      ? [say(OTHER_AXIS_FITS, { axis: "width", subject: "text" })]
      : []),
  ]);
}
