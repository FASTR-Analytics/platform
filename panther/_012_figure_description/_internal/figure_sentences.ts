// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type {
  FigureOverflowCause,
  Language,
  MeasuredFigure,
  Primitive,
  PrimitiveItem,
  PrimitivePart,
  TranslatableString,
} from "../deps.ts";
import { isSubScene, walkScene } from "../deps.ts";
import {
  type Excess,
  excessOf,
  type Format,
  largestExcess,
  ptOf,
  say,
  type Words,
} from "./language.ts";
import { primitivePartWords } from "./primitive_words.ts";

type Axis = "width" | "height";
type FloorCause = Extract<FigureOverflowCause, { where: "figure" }>;
type PlaceCause = Extract<FigureOverflowCause, { where: "slot" | "sub-chart" }>;
type PrimitiveCause = Extract<FigureOverflowCause, { where: "primitive" }>;
type ElementCause = Extract<FigureOverflowCause, { where: "element" }>;

// Whose causes a sentence states: the figure's own, on its own or as a page
// draws it in a block, or those of an element of a diagram, a figure it embeds,
// against that figure's own rect. An element is named by the item its author
// gave it, and one given none is an element.
type Subject =
  | { kind: "figure"; onPage: boolean }
  | { kind: "element"; item: PrimitiveItem | undefined };

const FIGURE: Subject = { kind: "figure", onPage: false };
const PAGE_FIGURE: Subject = { kind: "figure", onPage: true };

// The element by its item's members, as a sentence names it mid-sentence.
const THE_ELEMENT: Words<{ item: PrimitiveItem | undefined }> = {
  en: ({ item }, f) =>
    item === undefined ? "an element" : `the element ${members(item, f)}`,
  fr: ({ item }, f) =>
    item === undefined ? "un élément" : `l'élément ${members(item, f)}`,
  pt: ({ item }, f) =>
    item === undefined ? "um elemento" : `o elemento ${members(item, f)}`,
  th: ({ item }, f) =>
    item === undefined ? "องค์ประกอบหนึ่ง" : `องค์ประกอบ ${members(item, f)}`,
};

// What is in the element, at the head of a sentence.
const IN_THE_ELEMENT: Words<{ item: PrimitiveItem | undefined }> = {
  en: ({ item }, f) =>
    item === undefined ? "In an element" : `In the element ${members(item, f)}`,
  fr: ({ item }, f) =>
    item === undefined
      ? "Dans un élément"
      : `Dans l'élément ${members(item, f)}`,
  pt: ({ item }, f) =>
    item === undefined ? "Num elemento" : `No elemento ${members(item, f)}`,
  th: (args, f) => `ใน${THE_ELEMENT.th(args, f)}`,
};

function members(item: PrimitiveItem, f: Format): string {
  return Object.values(item).map(f.quote).join(" / ");
}

const DIMENSION: Readonly<Record<Language, Readonly<Record<Axis, string>>>> = {
  en: { width: "width", height: "height" },
  fr: { width: "largeur", height: "hauteur" },
  pt: { width: "largura", height: "altura" },
  th: { width: "ความกว้าง", height: "ความสูง" },
};

// Every multiple and share a description states is rounded, so each takes
// "about".
const FITS: Words<null> = {
  en: () => "The figure fits the space it is drawn in.",
  fr: () => "La figure tient dans l'espace où elle est dessinée.",
  pt: () => "A figura cabe no espaço em que é desenhada.",
  th: () => "รูปนี้อยู่ในพื้นที่ที่ใช้วาดได้ทั้งหมด",
};

// One sentence, so that a reader who retells it keeps that the figure fits,
// and why. Said as "fits only with its text smaller", readers took it as not
// fitting.
const FITS_DRAWN_SMALLER: Words<{ share: number }> = {
  en: ({ share }, f) =>
    `The figure fits the space it is drawn in, because its text and spacing are shrunk by about ${
      f.percent(share)
    }.`,
  fr: ({ share }, f) =>
    `La figure tient dans l'espace où elle est dessinée, car son texte et ses espacements sont réduits d'environ ${
      f.percent(share)
    } par rapport à leur taille normale.`,
  pt: ({ share }, f) =>
    `A figura cabe no espaço em que é desenhada, porque o texto e os espaçamentos são reduzidos em cerca de ${
      f.percent(share)
    } em relação ao tamanho normal.`,
  th: ({ share }, f) =>
    `รูปนี้อยู่ในพื้นที่ที่ใช้วาดได้ทั้งหมด เพราะย่อข้อความและระยะห่างลงประมาณ ${
      f.percent(share)
    } จากขนาดเต็ม`,
};

// The figure fits its space, and parts inside it do not fit theirs.
const PART_DOES_NOT_FIT: Words<null> = {
  en: () => "Some parts of the figure do not fit the space they are given.",
  fr: () =>
    "Certaines parties de la figure ne tiennent pas dans l'espace qui leur est donné.",
  pt: () => "Algumas partes da figura não cabem no espaço que lhes é dado.",
  th: () => "บางส่วนของรูปนี้ได้พื้นที่ไม่พอ",
};

const FLOOR_HEAD: Words<{ subject: Subject; width: boolean; height: boolean }> =
  {
    en: ({ subject, width, height }, f) => {
      const who = subject.kind === "figure"
        ? "The figure"
        : f.capital(THE_ELEMENT.en(subject, f));
      const room = subject.kind === "figure"
        ? "it is drawn at"
        : "the figure gives it";
      return width && height
        ? `${who} fits neither the width nor the height ${room}.`
        : `${who} does not fit the ${width ? "width" : "height"} ${room}.`;
    },
    fr: ({ subject, width, height }, f) => {
      const [who, room] = subject.kind === "figure"
        ? ["La figure", "dont elle dispose"]
        : [f.capital(THE_ELEMENT.fr(subject, f)), "que lui donne la figure"];
      return width && height
        ? `${who} ne tient ni dans la largeur ni dans la hauteur ${room}.`
        : `${who} ne tient pas dans la ${
          width ? "largeur" : "hauteur"
        } ${room}.`;
    },
    pt: ({ subject, width, height }, f) => {
      const [who, room] = subject.kind === "figure"
        ? ["A figura", "de que dispõe"]
        : [f.capital(THE_ELEMENT.pt(subject, f)), "que a figura lhe dá"];
      return width && height
        ? `${who} não cabe nem na largura nem na altura ${room}.`
        : `${who} não cabe na ${width ? "largura" : "altura"} ${room}.`;
    },
    th: ({ subject, width, height }, f) => {
      const [room, whom] = subject.kind === "figure"
        ? ["ที่ใช้วาด", "รูปนี้"]
        : ["ที่รูปให้ไว้", THE_ELEMENT.th(subject, f)];
      return width && height
        ? `ทั้งความกว้างและความสูง${room}ไม่พอสำหรับ${whom}`
        : `${width ? "ความกว้าง" : "ความสูง"}${room}ไม่พอสำหรับ${whom}`;
    },
  };

// How much room the subject needs along the axis its head sentence names.
export const NEED: Words<{ axis: Axis; excess: Excess }> = {
  en: ({ axis, excess }, f) => {
    switch (excess.kind) {
      case "times":
        return `It needs about ${f.times(excess.times)} times that ${axis}.`;
      case "more":
        return `It needs about ${
          f.percent(excess.share)
        } more ${axis} than that.`;
      case "no-room":
        return `It is given no ${axis} at all.`;
    }
  },
  fr: ({ axis, excess }, f) => {
    const dim = DIMENSION.fr[axis];
    switch (excess.kind) {
      case "times":
        return `Il lui faut environ ${
          f.times(excess.times)
        } fois cette ${dim}.`;
      case "more":
        return `Il lui faut environ ${
          f.percent(excess.share)
        } de ${dim} en plus.`;
      case "no-room":
        return `Aucune ${dim} ne lui est donnée.`;
    }
  },
  pt: ({ axis, excess }, f) => {
    const dim = DIMENSION.pt[axis];
    switch (excess.kind) {
      case "times":
        return `Precisa de cerca de ${
          f.times(excess.times)
        } vezes essa ${dim}.`;
      case "more":
        return `Precisa de cerca de mais ${f.percent(excess.share)} de ${dim}.`;
      case "no-room":
        return `Não lhe é dada nenhuma ${dim}.`;
    }
  },
  th: ({ axis, excess }, f) => {
    const dim = DIMENSION.th[axis];
    switch (excess.kind) {
      case "times":
        return `ต้องใช้${dim}ประมาณ ${f.times(excess.times)} เท่าของ${dim}นี้`;
      case "more":
        return `ต้องใช้${dim}เพิ่มขึ้นอีกประมาณ ${f.percent(excess.share)}`;
      case "no-room":
        return `ไม่มี${dim}ให้เลย`;
    }
  },
};

// The need along a second axis, after sentences about the first: "it" and
// "that height" there read as the width the sentence before names.
const NEED_ALSO: Words<{ axis: Axis; excess: Excess; subject: Subject }> = {
  en: ({ axis, excess, subject }, f) => {
    const [who, room] = subject.kind === "figure"
      ? ["The figure", `the ${axis} it is drawn at`]
      : ["The element", `the ${axis} the figure gives it`];
    switch (excess.kind) {
      case "times":
        return `${who} needs about ${f.times(excess.times)} times ${room}.`;
      case "more":
        return `${who} needs about ${
          f.percent(excess.share)
        } more ${axis} than ${room}.`;
      case "no-room":
        return `${who} is given no ${axis} at all.`;
    }
  },
  fr: ({ axis, excess, subject }, f) => {
    const dim = DIMENSION.fr[axis];
    const [who, room] = subject.kind === "figure"
      ? ["La figure", `la ${dim} dont elle dispose`]
      : ["L'élément", `la ${dim} que lui donne la figure`];
    switch (excess.kind) {
      case "times":
        return `${who} a besoin d'environ ${
          f.times(excess.times)
        } fois ${room}.`;
      case "more":
        return `${who} a besoin d'une ${dim} supérieure d'environ ${
          f.percent(excess.share)
        } à ${room}.`;
      case "no-room":
        return `${who} n'a aucune ${dim}.`;
    }
  },
  pt: ({ axis, excess, subject }, f) => {
    const dim = DIMENSION.pt[axis];
    const [who, room] = subject.kind === "figure"
      ? ["A figura", `a ${dim} de que dispõe`]
      : ["O elemento", `a ${dim} que a figura lhe dá`];
    switch (excess.kind) {
      case "times":
        return `${who} precisa de cerca de ${
          f.times(excess.times)
        } vezes ${room}.`;
      case "more":
        return `${who} precisa de uma ${dim} cerca de ${
          f.percent(excess.share)
        } maior do que ${room}.`;
      case "no-room":
        return `${who} não tem nenhuma ${dim}.`;
    }
  },
  th: ({ axis, excess, subject }, f) => {
    const dim = DIMENSION.th[axis];
    const [who, room] = subject.kind === "figure"
      ? ["รูปนี้", `${dim}ที่ใช้วาด`]
      : ["องค์ประกอบนี้", `${dim}ที่รูปให้ไว้`];
    switch (excess.kind) {
      case "times":
        return `${who}ต้องใช้${dim}ประมาณ ${f.times(excess.times)} เท่าของ${room}`;
      case "more":
        return `${who}ต้องใช้${dim}มากกว่า${room}ประมาณ ${
          f.percent(excess.share)
        }`;
      case "no-room":
        return `${who}ไม่มี${dim}ให้เลย`;
    }
  },
};

// What a figure draws in a rect below its floor, as its renderer lays it out.
// Along its height every figure adds its parts, so the part that takes what
// is short is its type's own; along its width that holds only where its
// members set its need, since a title's or a note's widest word or its bottom
// legend can set it instead, and the measure does not say which.
type WidthDrawsKey =
  | "table-columns"
  | "table-columns-set"
  | "chart-ov-categories"
  | "parts";

type DrawsKey =
  | WidthDrawsKey
  | "table-rows"
  | "chart-oh-categories"
  | "plot-short-bars"
  | "plot-short-plotted"
  | "plot-short-points"
  | "maps-short"
  | "pies-short"
  | "past-bottom";

// A sentence names what it is about where "its" would point at more than one
// thing: the figure, a category, an axis, or an element inside the figure.
const DRAWS: Words<{ key: DrawsKey; subject: Subject }> = {
  en: ({ key, subject }) => {
    switch (key) {
      case "table-columns":
        return "Its columns are too narrow for their text, so the text of its cells runs into or over the cells beside them.";
      case "table-columns-set":
        return "Its columns keep the widths set for them, so they run past its right edge.";
      case "table-rows":
        return "Its rows are too short for their text, so the text of its rows runs into or over the rows next to them.";
      case "chart-ov-categories":
        return "Each category is narrower than its label, so the labels along the horizontal axis run into or over each other.";
      case "chart-oh-categories":
        return "Each category is shorter than its label, so the labels along the vertical axis run into or over each other.";
      case "plot-short-bars":
        return "The part of the chart where the bars are drawn is too short, so the bars are squeezed and the chart's labels are crowded or drawn over each other.";
      case "plot-short-plotted":
        return "The part of the chart where the data is drawn is too short, so the data is squeezed and the chart's labels are crowded or drawn over each other.";
      case "plot-short-points":
        return "The part of the chart where the points are drawn is too short, so the points are crowded together and the chart's labels are crowded or drawn over each other.";
      case "maps-short":
        return "Each map is drawn too small for that height, and any labels on it run into or over each other.";
      case "pies-short":
        return "Each pie keeps its smallest size, so it is drawn taller than the room it has, over what is above or below it.";
      case "past-bottom":
        return "Part of the figure is drawn past the figure's bottom edge.";
      case "parts":
        return subject.kind === "figure"
          ? "Parts of the figure are drawn over each other or past the figure's edges."
          : "Parts of the element are drawn over each other or past the element's edges.";
    }
  },
  fr: ({ key, subject }) => {
    switch (key) {
      case "table-columns":
        return "Ses colonnes sont trop étroites pour leur texte, si bien que le texte de ses cellules empiète sur les cellules voisines ou les recouvre.";
      case "table-columns-set":
        return "Ses colonnes gardent les largeurs fixées pour elles, si bien qu'elles dépassent son bord droit.";
      case "table-rows":
        return "Ses lignes ne sont pas assez hautes pour leur texte, si bien que le texte de chaque ligne empiète sur les lignes voisines ou les recouvre.";
      case "chart-ov-categories":
        return "Chaque catégorie est plus étroite que son étiquette, si bien que les étiquettes de l'axe horizontal empiètent les unes sur les autres ou se superposent.";
      case "chart-oh-categories":
        return "Chaque catégorie est moins haute que son étiquette, si bien que les étiquettes de l'axe vertical empiètent les unes sur les autres ou se superposent.";
      case "plot-short-bars":
        return "La partie du graphique où sont dessinées les barres n'est pas assez haute, si bien que les barres sont écrasées et que les étiquettes sont serrées ou se superposent.";
      case "plot-short-plotted":
        return "La partie du graphique où sont dessinées les données n'est pas assez haute, si bien que les données sont écrasées et que les étiquettes sont serrées ou se superposent.";
      case "plot-short-points":
        return "La partie du graphique où sont dessinés les points n'est pas assez haute, si bien que les points sont tassés et que les étiquettes sont serrées ou se superposent.";
      case "maps-short":
        return "Chaque carte est dessinée trop petite pour cette hauteur, et ses éventuelles étiquettes empiètent les unes sur les autres ou se superposent.";
      case "pies-short":
        return "Chaque camembert garde sa plus petite taille, si bien qu'il est dessiné plus haut que la place dont il dispose, par-dessus ce qui se trouve au-dessus ou en dessous.";
      case "past-bottom":
        return "Une partie de la figure est dessinée au-delà de son bord inférieur.";
      case "parts":
        return subject.kind === "figure"
          ? "Certaines parties de la figure sont dessinées les unes sur les autres ou au-delà de ses bords."
          : "Certaines parties de l'élément sont dessinées les unes sur les autres ou au-delà de ses bords.";
    }
  },
  pt: ({ key, subject }) => {
    switch (key) {
      case "table-columns":
        return "As colunas são demasiado estreitas para o texto que contêm, pelo que o texto das células invade as células vizinhas ou fica por cima delas.";
      case "table-columns-set":
        return "As colunas mantêm as larguras definidas para elas, pelo que ultrapassam o limite direito da figura.";
      case "table-rows":
        return "As linhas não têm altura suficiente para o texto que contêm, pelo que o texto de cada linha invade as linhas vizinhas ou fica por cima delas.";
      case "chart-ov-categories":
        return "Cada categoria é mais estreita do que a sua etiqueta, pelo que as etiquetas do eixo horizontal se tocam ou se sobrepõem.";
      case "chart-oh-categories":
        return "Cada categoria tem menos altura do que a sua etiqueta, pelo que as etiquetas do eixo vertical se tocam ou se sobrepõem.";
      case "plot-short-bars":
        return "A parte do gráfico onde as barras são desenhadas não tem altura suficiente, pelo que as barras ficam esmagadas e as etiquetas ficam apertadas ou sobrepostas.";
      case "plot-short-plotted":
        return "A parte do gráfico onde os dados são desenhados não tem altura suficiente, pelo que os dados ficam esmagados e as etiquetas ficam apertadas ou sobrepostas.";
      case "plot-short-points":
        return "A parte do gráfico onde os pontos são desenhados não tem altura suficiente, pelo que os pontos ficam amontoados e as etiquetas ficam apertadas ou sobrepostas.";
      case "maps-short":
        return "Cada mapa é desenhado demasiado pequeno para essa altura, e as etiquetas que tiver tocam-se ou sobrepõem-se.";
      case "pies-short":
        return "Cada gráfico circular mantém o seu tamanho mínimo, pelo que é desenhado mais alto do que o espaço que tem, por cima do que está acima ou abaixo dele.";
      case "past-bottom":
        return "Parte da figura é desenhada para lá do seu limite inferior.";
      case "parts":
        return subject.kind === "figure"
          ? "Algumas partes da figura são desenhadas umas sobre as outras ou para lá dos limites da figura."
          : "Algumas partes do elemento são desenhadas umas sobre as outras ou para lá dos limites do elemento.";
    }
  },
  th: ({ key, subject }) => {
    switch (key) {
      case "table-columns":
        return "คอลัมน์แคบเกินไปสำหรับข้อความ ข้อความในเซลล์จึงยื่นเข้าไปหรือทับเซลล์ข้างเคียง";
      case "table-columns-set":
        return "คอลัมน์ยังคงความกว้างที่กำหนดไว้ จึงเลยขอบขวาของรูปออกไป";
      case "table-rows":
        return "แถวเตี้ยเกินไปสำหรับข้อความ ข้อความในแถวจึงยื่นเข้าไปหรือทับแถวข้างเคียง";
      case "chart-ov-categories":
        return "แต่ละหมวดหมู่แคบกว่าป้ายกำกับของตัวเอง ป้ายกำกับตามแกนนอนจึงเบียดหรือซ้อนทับกัน";
      case "chart-oh-categories":
        return "แต่ละหมวดหมู่เตี้ยกว่าป้ายกำกับของตัวเอง ป้ายกำกับตามแกนตั้งจึงเบียดหรือซ้อนทับกัน";
      case "plot-short-bars":
        return "ส่วนของแผนภูมิที่วาดแท่งกราฟเตี้ยเกินไป แท่งกราฟจึงถูกบีบ และป้ายกำกับเบียดกันหรือซ้อนทับกัน";
      case "plot-short-plotted":
        return "ส่วนของแผนภูมิที่วาดข้อมูลเตี้ยเกินไป ข้อมูลจึงถูกบีบ และป้ายกำกับเบียดกันหรือซ้อนทับกัน";
      case "plot-short-points":
        return "ส่วนของแผนภูมิที่วาดจุดเตี้ยเกินไป จุดจึงอัดกันแน่น และป้ายกำกับเบียดกันหรือซ้อนทับกัน";
      case "maps-short":
        return "แผนที่แต่ละแผ่นวาดเล็กเกินไปสำหรับความสูงนี้ และป้ายกำกับบนแผนที่ถ้ามีจะเบียดหรือซ้อนทับกัน";
      case "pies-short":
        return "แผนภูมิวงกลมแต่ละอันคงขนาดเล็กที่สุดไว้ จึงวาดสูงกว่าพื้นที่ที่มี และทับสิ่งที่อยู่ด้านบนหรือด้านล่าง";
      case "past-bottom":
        return "บางส่วนของรูปเลยขอบล่างของรูปออกไป";
      case "parts":
        return subject.kind === "figure"
          ? "บางส่วนของรูปซ้อนทับกันหรือเลยขอบรูปออกไป"
          : "บางส่วนขององค์ประกอบนี้ซ้อนทับกันหรือเลยขอบขององค์ประกอบออกไป";
    }
  },
};

// What a figure on a page draws in a block smaller than its floor, with the
// figure in the block as its subject: after sentences about the block, "its
// columns" read as the block's. A name is set after "in" in English, after
// "que" in French, whose "de" would contract with the article a name begins
// with, and in Portuguese after "de" contracted with it.
const PAGE_DRAWS: Words<{ key: DrawsKey; name: TranslatableString }> = {
  en: ({ key, name }, f) => {
    const node = f.name(name);
    switch (key) {
      case "table-columns":
        return `The table in ${node} has columns too narrow for their text, so the text of its cells runs into or over the cells beside them.`;
      case "table-columns-set":
        return `The table in ${node} keeps the widths set for its columns, so they run past its right edge.`;
      case "table-rows":
        return `The table in ${node} has rows too short for their text, so the text of its rows runs into or over the rows next to them.`;
      case "chart-ov-categories":
        return `The chart in ${node} has categories narrower than their labels, so the labels along the horizontal axis run into or over each other.`;
      case "chart-oh-categories":
        return `The chart in ${node} has categories shorter than their labels, so the labels along the vertical axis run into or over each other.`;
      case "plot-short-bars":
        return `The part of the chart in ${node} where the bars are drawn is too short, so the bars are squeezed and the chart's labels are crowded or drawn over each other.`;
      case "plot-short-plotted":
        return `The part of the chart in ${node} where the data is drawn is too short, so the data is squeezed and the chart's labels are crowded or drawn over each other.`;
      case "plot-short-points":
        return `The part of the chart in ${node} where the points are drawn is too short, so the points are crowded together and the chart's labels are crowded or drawn over each other.`;
      case "maps-short":
        return `Each map in ${node} is drawn too small, and any labels on it run into or over each other.`;
      case "pies-short":
        return `Each pie in ${node} keeps its smallest size, so it is drawn taller than the room it has, over what is above or below it.`;
      case "past-bottom":
        return `Part of the figure in ${node} is drawn past the figure's bottom edge.`;
      case "parts":
        return `The figure in ${node} has parts drawn over each other or past the figure's edges.`;
    }
  },
  fr: ({ key, name }, f) => {
    const node = f.name(name);
    switch (key) {
      case "table-columns":
        return `Le tableau que contient ${node} a des colonnes trop étroites pour leur texte, si bien que le texte de ses cellules empiète sur les cellules voisines ou les recouvre.`;
      case "table-columns-set":
        return `Le tableau que contient ${node} garde les largeurs fixées pour ses colonnes, si bien qu'elles dépassent son bord droit.`;
      case "table-rows":
        return `Le tableau que contient ${node} a des lignes qui ne sont pas assez hautes pour leur texte, si bien que le texte de chaque ligne empiète sur les lignes voisines ou les recouvre.`;
      case "chart-ov-categories":
        return `Le graphique que contient ${node} a des catégories plus étroites que leurs étiquettes, si bien que les étiquettes de l'axe horizontal empiètent les unes sur les autres ou se superposent.`;
      case "chart-oh-categories":
        return `Le graphique que contient ${node} a des catégories moins hautes que leurs étiquettes, si bien que les étiquettes de l'axe vertical empiètent les unes sur les autres ou se superposent.`;
      case "plot-short-bars":
        return `Dans le graphique que contient ${node}, la partie où sont dessinées les barres n'est pas assez haute, si bien que les barres sont écrasées et que les étiquettes sont serrées ou se superposent.`;
      case "plot-short-plotted":
        return `Dans le graphique que contient ${node}, la partie où sont dessinées les données n'est pas assez haute, si bien que les données sont écrasées et que les étiquettes sont serrées ou se superposent.`;
      case "plot-short-points":
        return `Dans le graphique que contient ${node}, la partie où sont dessinés les points n'est pas assez haute, si bien que les points sont tassés et que les étiquettes sont serrées ou se superposent.`;
      case "maps-short":
        return `Chaque carte que contient ${node} est dessinée trop petite, et ses éventuelles étiquettes empiètent les unes sur les autres ou se superposent.`;
      case "pies-short":
        return `Chaque camembert que contient ${node} garde sa plus petite taille, si bien qu'il est dessiné plus haut que la place dont il dispose, par-dessus ce qui se trouve au-dessus ou en dessous.`;
      case "past-bottom":
        return `Une partie de la figure que contient ${node} est dessinée au-delà du bord inférieur de la figure.`;
      case "parts":
        return `La figure que contient ${node} a des parties dessinées les unes sur les autres ou au-delà de ses bords.`;
    }
  },
  pt: ({ key, name }, f) => {
    const of = ptOf(f.name(name));
    switch (key) {
      case "table-columns":
        return `A tabela ${of} tem colunas demasiado estreitas para o texto que contêm, pelo que o texto das células invade as células vizinhas ou fica por cima delas.`;
      case "table-columns-set":
        return `A tabela ${of} mantém as larguras definidas para as colunas, pelo que estas ultrapassam o limite direito da tabela.`;
      case "table-rows":
        return `A tabela ${of} tem linhas sem altura suficiente para o texto que contêm, pelo que o texto de cada linha invade as linhas vizinhas ou fica por cima delas.`;
      case "chart-ov-categories":
        return `O gráfico ${of} tem categorias mais estreitas do que as etiquetas, pelo que as etiquetas do eixo horizontal se tocam ou se sobrepõem.`;
      case "chart-oh-categories":
        return `O gráfico ${of} tem categorias com menos altura do que as etiquetas, pelo que as etiquetas do eixo vertical se tocam ou se sobrepõem.`;
      case "plot-short-bars":
        return `A parte do gráfico ${of} onde as barras são desenhadas não tem altura suficiente, pelo que as barras ficam esmagadas e as etiquetas ficam apertadas ou sobrepostas.`;
      case "plot-short-plotted":
        return `A parte do gráfico ${of} onde os dados são desenhados não tem altura suficiente, pelo que os dados ficam esmagados e as etiquetas ficam apertadas ou sobrepostas.`;
      case "plot-short-points":
        return `A parte do gráfico ${of} onde os pontos são desenhados não tem altura suficiente, pelo que os pontos ficam amontoados e as etiquetas ficam apertadas ou sobrepostas.`;
      case "maps-short":
        return `Cada mapa ${of} é desenhado demasiado pequeno, e as etiquetas que tiver tocam-se ou sobrepõem-se.`;
      case "pies-short":
        return `Cada gráfico circular ${of} mantém o seu tamanho mínimo, pelo que é desenhado mais alto do que o espaço que tem, por cima do que está acima ou abaixo dele.`;
      case "past-bottom":
        return `Parte da figura ${of} é desenhada para lá do limite inferior da figura.`;
      case "parts":
        return `A figura ${of} tem partes desenhadas umas sobre as outras ou para lá dos limites da figura.`;
    }
  },
  th: ({ key, name }, f) => {
    const node = f.name(name);
    switch (key) {
      case "table-columns":
        return `ตารางใน${node} มีคอลัมน์แคบเกินไปสำหรับข้อความ ข้อความในเซลล์จึงยื่นเข้าไปหรือทับเซลล์ข้างเคียง`;
      case "table-columns-set":
        return `ตารางใน${node} ยังคงความกว้างของคอลัมน์ตามที่กำหนดไว้ คอลัมน์จึงเลยขอบขวาออกไป`;
      case "table-rows":
        return `ตารางใน${node} มีแถวที่เตี้ยเกินไปสำหรับข้อความ ข้อความในแถวจึงยื่นเข้าไปหรือทับแถวข้างเคียง`;
      case "chart-ov-categories":
        return `แผนภูมิใน${node} มีหมวดหมู่ที่แคบกว่าป้ายกำกับ ป้ายกำกับตามแกนนอนจึงเบียดหรือซ้อนทับกัน`;
      case "chart-oh-categories":
        return `แผนภูมิใน${node} มีหมวดหมู่ที่เตี้ยกว่าป้ายกำกับ ป้ายกำกับตามแกนตั้งจึงเบียดหรือซ้อนทับกัน`;
      case "plot-short-bars":
        return `ส่วนของแผนภูมิใน${node} ที่วาดแท่งกราฟเตี้ยเกินไป แท่งกราฟจึงถูกบีบ และป้ายกำกับเบียดกันหรือซ้อนทับกัน`;
      case "plot-short-plotted":
        return `ส่วนของแผนภูมิใน${node} ที่วาดข้อมูลเตี้ยเกินไป ข้อมูลจึงถูกบีบ และป้ายกำกับเบียดกันหรือซ้อนทับกัน`;
      case "plot-short-points":
        return `ส่วนของแผนภูมิใน${node} ที่วาดจุดเตี้ยเกินไป จุดจึงอัดกันแน่น และป้ายกำกับเบียดกันหรือซ้อนทับกัน`;
      case "maps-short":
        return `แผนที่แต่ละแผ่นใน${node} วาดเล็กเกินไป และป้ายกำกับบนแผนที่ถ้ามีจะเบียดหรือซ้อนทับกัน`;
      case "pies-short":
        return `แผนภูมิวงกลมแต่ละอันใน${node} คงขนาดเล็กที่สุดไว้ จึงวาดสูงกว่าพื้นที่ที่มี และทับสิ่งที่อยู่ด้านบนหรือด้านล่าง`;
      case "past-bottom":
        return `บางส่วนของรูปใน${node} เลยขอบล่างของรูปออกไป`;
      case "parts":
        return `รูปใน${node} มีบางส่วนที่ซ้อนทับกันหรือเลยขอบรูปออกไป`;
    }
  },
};

export type MemberNoun = "columns" | "rows" | "categories";

export const MEMBER_NOUNS: Readonly<
  Record<Language, Readonly<Record<MemberNoun, readonly [string, string]>>>
> = {
  en: {
    columns: ["column", "columns"],
    rows: ["row", "rows"],
    categories: ["category", "categories"],
  },
  fr: {
    columns: ["colonne", "colonnes"],
    rows: ["ligne", "lignes"],
    categories: ["catégorie", "catégories"],
  },
  pt: {
    columns: ["coluna", "colunas"],
    rows: ["linha", "linhas"],
    categories: ["categoria", "categorias"],
  },
  th: {
    columns: ["คอลัมน์", "คอลัมน์"],
    rows: ["แถว", "แถว"],
    categories: ["หมวดหมู่", "หมวด"],
  },
};

// How many of its members the room a figure has would hold: any that many of
// them, and no more, said once, so a reader need not read a trailing clause
// again to find that any of them will do. Never how many members the figure
// has: what the figure shows states that, and a reader given both reads it
// there first.
const MEMBERS: Words<
  {
    axis: Axis;
    fitCount: number;
    noun: MemberNoun;
    subject: Subject;
  }
> = {
  en: ({ axis, fitCount, noun, subject }, f) => {
    const [one, many] = MEMBER_NOUNS.en[noun];
    const room = subject.kind === "figure"
      ? `The ${axis} it is drawn at`
      : `The ${axis} the element has`;
    if (fitCount === 0) {
      return `${room} would not hold even one ${one}.`;
    }
    return `${room} would hold any ${
      f.count(fitCount)
    } of its ${many}, but no more.`;
  },
  fr: ({ axis, fitCount, noun, subject }, f) => {
    const [one, many] = MEMBER_NOUNS.fr[noun];
    const dim = DIMENSION.fr[axis];
    const room = subject.kind === "figure"
      ? `La ${dim} dont elle dispose`
      : `La ${dim} dont dispose l'élément`;
    if (fitCount === 0) {
      return `${room} ne pourrait pas contenir une seule ${one}.`;
    }
    return fitCount === 1
      ? `${room} ne pourrait contenir que ${
        f.count(fitCount)
      } de ses ${many}, quelle qu'elle soit.`
      : `${room} ne pourrait contenir que ${
        f.count(fitCount)
      } de ses ${many}, quelles qu'elles soient.`;
  },
  pt: ({ axis, fitCount, noun, subject }, f) => {
    const [one, many] = MEMBER_NOUNS.pt[noun];
    const dim = DIMENSION.pt[axis];
    const room = subject.kind === "figure"
      ? `A ${dim} de que dispõe`
      : `A ${dim} de que o elemento dispõe`;
    if (fitCount === 0) {
      return `${room} não comportaria sequer uma ${one}.`;
    }
    return fitCount === 1
      ? `${room} comportaria qualquer ${
        f.count(fitCount)
      } das suas ${many}, mas não mais.`
      : `${room} comportaria quaisquer ${
        f.count(fitCount)
      } das suas ${many}, mas não mais.`;
  },
  th: ({ axis, fitCount, noun, subject }, f) => {
    const [word, unit] = MEMBER_NOUNS.th[noun];
    const dim = DIMENSION.th[axis];
    const room = subject.kind === "figure" ? `${dim}ที่มี` : `${dim}ที่องค์ประกอบนี้มี`;
    if (fitCount === 0) {
      return `${room}ไม่พอสำหรับ${word}แม้แต่${unit}เดียว`;
    }
    return `${room}พอสำหรับ${word}ใดก็ได้ ${
      f.count(fitCount)
    } ${unit} แต่ไม่พอสำหรับมากกว่านั้น`;
  },
};

// How many members of a figure on a page the room its block gives it along an
// axis would hold, said of the figure in the block, as its draws sentence is,
// and never how many it has, as MEMBERS never does.
const PAGE_MEMBERS: Words<
  {
    axis: Axis;
    fitCount: number;
    noun: MemberNoun;
    name: TranslatableString;
  }
> = {
  en: ({ axis, fitCount, noun, name }, f) => {
    const [one, many] = MEMBER_NOUNS.en[noun];
    const owner = noun === "categories" ? "chart" : "table";
    const room = `The ${axis} ${f.name(name)} gives the ${owner}`;
    if (fitCount === 0) {
      return `${room} would not hold even one ${one}.`;
    }
    return `${room} would hold any ${
      f.count(fitCount)
    } of its ${many}, but no more.`;
  },
  fr: ({ axis, fitCount, noun, name }, f) => {
    const [one, many] = MEMBER_NOUNS.fr[noun];
    const toOwner = noun === "categories" ? "au graphique" : "au tableau";
    const room = `La ${DIMENSION.fr[axis]} que ${
      f.name(name)
    } donne ${toOwner}`;
    if (fitCount === 0) {
      return `${room} ne pourrait pas contenir une seule ${one}.`;
    }
    return fitCount === 1
      ? `${room} ne pourrait contenir que ${
        f.count(fitCount)
      } de ses ${many}, quelle qu'elle soit.`
      : `${room} ne pourrait contenir que ${
        f.count(fitCount)
      } de ses ${many}, quelles qu'elles soient.`;
  },
  pt: ({ axis, fitCount, noun, name }, f) => {
    const [one, many] = MEMBER_NOUNS.pt[noun];
    const toOwner = noun === "categories" ? "ao gráfico" : "à tabela";
    const room = `A ${DIMENSION.pt[axis]} que ${f.name(name)} dá ${toOwner}`;
    if (fitCount === 0) {
      return `${room} não comportaria sequer uma ${one}.`;
    }
    return fitCount === 1
      ? `${room} comportaria qualquer ${
        f.count(fitCount)
      } das suas ${many}, mas não mais.`
      : `${room} comportaria quaisquer ${
        f.count(fitCount)
      } das suas ${many}, mas não mais.`;
  },
  th: ({ axis, fitCount, noun, name }, f) => {
    const [word, unit] = MEMBER_NOUNS.th[noun];
    const owner = noun === "categories" ? "แผนภูมิ" : "ตาราง";
    const room = `${DIMENSION.th[axis]}ที่${f.name(name)} ให้แก่${owner}`;
    if (fitCount === 0) {
      return `${room}ไม่พอสำหรับ${word}แม้แต่${unit}เดียว`;
    }
    return `${room}พอสำหรับ${word}ใดก็ได้ ${
      f.count(fitCount)
    } ${unit} แต่ไม่พอสำหรับมากกว่านั้น`;
  },
};

// A figure set not to shrink states the setting, that it is drawn at full
// size, and that it cannot be drawn smaller while it is set so: never that
// it cannot be drawn smaller at all, since the setting can change. Readers
// told only that it is drawn at full size did not say whether it could be
// drawn smaller.
const SMALLEST: Words<{ optedOut: boolean }> = {
  en: ({ optedOut }) =>
    optedOut
      ? "The figure is set not to shrink to fit, so it is drawn at its full size and, while it is set so, cannot be drawn smaller."
      : "The figure is already drawn at its smallest size.",
  fr: ({ optedOut }) =>
    optedOut
      ? "La figure est réglée pour ne pas rétrécir, si bien qu'elle est dessinée à sa taille normale et ne peut pas être dessinée plus petite tant qu'elle est réglée ainsi."
      : "La figure est déjà dessinée à sa plus petite taille.",
  pt: ({ optedOut }) =>
    optedOut
      ? "A figura está definida para não encolher, pelo que é desenhada no tamanho normal e não pode ser desenhada mais pequena enquanto estiver assim definida."
      : "A figura já está desenhada no seu tamanho mínimo.",
  th: ({ optedOut }) =>
    optedOut
      ? "รูปนี้ตั้งค่าไว้ไม่ให้ย่อขนาด จึงวาดที่ขนาดเต็ม และวาดให้เล็กลงไม่ได้ตราบที่ตั้งค่าไว้แบบนี้"
      : "รูปนี้วาดที่ขนาดเล็กที่สุดแล้ว",
};

export type FitsSubject = "figure" | "element" | "text";

export const OTHER_AXIS_FITS: Words<{ axis: Axis; subject: FitsSubject }> = {
  en: ({ axis, subject }) =>
    subject === "element" ? `The element's ${axis} fits.` : `Its ${axis} fits.`,
  fr: ({ axis, subject }) => {
    const dim = DIMENSION.fr[axis];
    switch (subject) {
      case "figure":
        return `En ${dim}, elle tient.`;
      case "text":
        return `En ${dim}, il tient.`;
      case "element":
        return `En ${dim}, l'élément tient.`;
    }
  },
  pt: ({ axis, subject }) =>
    subject === "element"
      ? `Em ${DIMENSION.pt[axis]}, o elemento cabe.`
      : `Em ${DIMENSION.pt[axis]}, cabe.`,
  th: ({ axis, subject }) =>
    subject === "element"
      ? `ส่วน${DIMENSION.th[axis]}ขององค์ประกอบนี้พอ`
      : `ส่วน${DIMENSION.th[axis]}พอ`,
};

type PlacesArgs = {
  kind: "pie" | "map";
  items: (PrimitiveItem | undefined)[];
  axis: Axis;
  excess: Excess;
  element: { item: PrimitiveItem | undefined } | undefined;
};

// Which pies or maps, by their items: the members, then the dimensions they
// are values of, said as the data's fields. A dimension set before its
// member, as in `ind "Ind 0"` or `where ind is "Ind 0"`, was a word readers
// could not place.
type ItemsNamed = {
  members: string;
  fields: string;
  severalMembers: boolean;
  severalFields: boolean;
};

function itemsNamed(
  items: (PrimitiveItem | undefined)[],
  f: Format,
): ItemsNamed | undefined {
  const named = items.flatMap((item) => item === undefined ? [] : [item]);
  if (named.length === 0 || named.length < items.length) {
    return undefined;
  }
  const fields = [...new Set(named.flatMap((item) => Object.keys(item)))];
  return {
    members: f.list(
      named.map((item) => Object.values(item).map(f.quote).join(" / ")),
    ),
    fields: f.list(fields.map(f.quote)),
    severalMembers: named.length > 1,
    severalFields: fields.length > 1,
  };
}

const VALUES_OF: Words<ItemsNamed> = {
  en: ({ members, fields, severalMembers, severalFields }) =>
    `${members}, ${severalMembers ? "values" : "a value"} of the data ${
      severalFields ? "fields" : "field"
    } ${fields},`,
  fr: ({ members, fields, severalMembers, severalFields }) =>
    `${members}, ${severalMembers ? "valeurs" : "une valeur"} ${
      severalFields ? "des champs de données" : "du champ de données"
    } ${fields},`,
  pt: ({ members, fields, severalMembers, severalFields }) =>
    `${members}, ${severalMembers ? "valores" : "um valor"} ${
      severalFields ? "dos campos de dados" : "do campo de dados"
    } ${fields},`,
  th: ({ members, fields }) => `${members} ซึ่งเป็นค่าของฟิลด์ข้อมูล ${fields}`,
};

function itemsWords(
  language: Language,
  items: (PrimitiveItem | undefined)[],
  f: Format,
): string | undefined {
  const named = itemsNamed(items, f);
  return named === undefined ? undefined : VALUES_OF[language](named, f);
}

// The room a pie or a map is given is said as what the figure, or the
// element, gives each of them: "their places" named a location.
const PLACES: Words<PlacesArgs> = {
  en: ({ kind, items, axis, excess, element }, f) => {
    const several = items.length > 1;
    const noun = `${kind}${several ? "s" : ""}`;
    const named = itemsWords("en", items, f);
    const which = `the ${noun}${named === undefined ? "" : ` for ${named}`}`;
    const lead = element === undefined
      ? f.capital(which)
      : `${IN_THE_ELEMENT.en(element, f)}, ${which}`;
    const giver = element === undefined ? "the figure" : "the element";
    if (excess.kind === "no-room") {
      return `${lead} ${several ? "are" : "is"} given no ${axis} at all.`;
    }
    if (several) {
      const most = excess.kind === "times"
        ? `${f.times(excess.times)} times as much`
        : `${f.percent(excess.share)} more`;
      return `${lead} need more ${axis} than ${giver} gives each of them, up to about ${most}.`;
    }
    return excess.kind === "times"
      ? `${lead} needs about ${
        f.times(excess.times)
      } times the ${axis} ${giver} gives it.`
      : `${lead} needs about ${
        f.percent(excess.share)
      } more ${axis} than ${giver} gives it.`;
  },
  fr: ({ kind, items, axis, excess, element }, f) => {
    const several = items.length > 1;
    const dim = DIMENSION.fr[axis];
    const named = itemsWords("fr", items, f);
    const noun = kind === "pie"
      ? (several ? "les camemberts" : "le camembert")
      : (several ? "les cartes" : "la carte");
    const which = `${noun}${named === undefined ? "" : ` pour ${named}`}`;
    const lead = element === undefined
      ? f.capital(which)
      : `${IN_THE_ELEMENT.fr(element, f)}, ${which}`;
    const giver = element === undefined ? "la figure" : "l'élément";
    if (excess.kind === "no-room") {
      return `${lead} ${
        several ? "ne disposent" : "ne dispose"
      } d'aucune ${dim}.`;
    }
    if (several) {
      const most = excess.kind === "times"
        ? `${f.times(excess.times)} fois plus`
        : `${f.percent(excess.share)} de plus`;
      return `${lead} ont besoin de plus de ${dim} que ${giver} n'en donne à ${
        kind === "pie" ? "chacun" : "chacune"
      }, jusqu'à environ ${most}.`;
    }
    return excess.kind === "times"
      ? `${lead} a besoin d'environ ${
        f.times(excess.times)
      } fois la ${dim} que lui donne ${giver}.`
      : `${lead} a besoin d'une ${dim} supérieure d'environ ${
        f.percent(excess.share)
      } à celle que lui donne ${giver}.`;
  },
  pt: ({ kind, items, axis, excess, element }, f) => {
    const several = items.length > 1;
    const dim = DIMENSION.pt[axis];
    const named = itemsWords("pt", items, f);
    const noun = kind === "pie"
      ? (several ? "os gráficos circulares" : "o gráfico circular")
      : (several ? "os mapas" : "o mapa");
    const which = `${noun}${named === undefined ? "" : ` de ${named}`}`;
    const lead = element === undefined
      ? f.capital(which)
      : `${IN_THE_ELEMENT.pt(element, f)}, ${which}`;
    const giver = element === undefined ? "a figura" : "o elemento";
    if (excess.kind === "no-room") {
      return `${lead} não ${several ? "têm" : "tem"} nenhuma ${dim}.`;
    }
    if (several) {
      const most = excess.kind === "times"
        ? `${f.times(excess.times)} vezes mais`
        : `${f.percent(excess.share)} a mais`;
      return `${lead} precisam de mais ${dim} do que ${giver} dá a cada um, até cerca de ${most}.`;
    }
    return excess.kind === "times"
      ? `${lead} precisa de cerca de ${
        f.times(excess.times)
      } vezes a ${dim} que ${giver} lhe dá.`
      : `${lead} precisa de uma ${dim} cerca de ${
        f.percent(excess.share)
      } maior do que a que ${giver} lhe dá.`;
  },
  th: ({ kind, items, axis, excess, element }, f) => {
    const several = items.length > 1;
    const dim = DIMENSION.th[axis];
    const named = itemsWords("th", items, f);
    const noun = kind === "pie" ? "แผนภูมิวงกลม" : "แผนที่";
    const each = kind === "pie" ? "แต่ละแผนภูมิ" : "แต่ละแผนที่";
    const which = `${noun}${named === undefined ? "" : `สำหรับ ${named} `}`;
    const lead = element === undefined
      ? which
      : `${IN_THE_ELEMENT.th(element, f)} ${which}`;
    const giver = element === undefined ? "รูป" : "องค์ประกอบนี้";
    if (excess.kind === "no-room") {
      return `${lead}ไม่มี${dim}ให้เลย`;
    }
    if (several) {
      const most = excess.kind === "times"
        ? `${f.times(excess.times)} เท่า`
        : f.percent(excess.share);
      return `${lead}ต้องใช้${dim}มากกว่าที่${giver}ให้${each}ไว้ มากที่สุดประมาณ ${most}`;
    }
    return excess.kind === "times"
      ? `${lead}ต้องใช้${dim}ประมาณ ${
        f.times(excess.times)
      } เท่าของ${dim}ที่${giver}ให้ไว้`
      : `${lead}ต้องใช้${dim}มากกว่าที่${giver}ให้ไว้ประมาณ ${
        f.percent(excess.share)
      }`;
  },
};

type PastEdgeArgs = {
  parts: { type: Primitive["type"]; part: PrimitivePart }[];
  axis: Axis;
  // The room along the axis that holds every part, against the room it has;
  // undefined where the rect has no extent.
  excess: Exclude<Excess, { kind: "no-room" }> | undefined;
  subject: Subject;
};

// What is drawn past the edge, then the room the figure and all of it need
// together, as every other size is stated: a reader given how far past the
// edge a part reaches did not read it as room needed. In French and
// Portuguese the figure draws the part, since a part's noun carries a gender
// a passive would have to agree with.
const PAST_EDGE: Words<PastEdgeArgs> = {
  en: ({ parts, axis, excess, subject }, f) => {
    const what = f.list(
      parts.map((p) => primitivePartWords("en", p.type, p.part)),
    );
    const several = parts.length > 1;
    const owner = subject.kind === "figure"
      ? "the figure"
      : THE_ELEMENT.en(subject, f);
    const edge = several ? "edges" : "edge";
    const drawn = `${f.capital(what)} ${
      several ? "are" : "is"
    } drawn past the ${edge} of ${owner}.`;
    if (excess === undefined) {
      return drawn;
    }
    const room = subject.kind === "element"
      ? `the ${axis} the figure gives the element`
      : subject.onPage
      ? `the ${axis} the figure has on the page`
      : `the ${axis} the figure is drawn at`;
    const need = excess.kind === "times"
      ? `about ${f.times(excess.times)} times ${room}`
      : `about ${f.percent(excess.share)} more ${axis} than ${room}`;
    return `${drawn} ${
      f.capital(owner)
    } and what is drawn past its ${edge} together need ${need}.`;
  },
  fr: ({ parts, axis, excess, subject }, f) => {
    const what = f.list(
      parts.map((p) => primitivePartWords("fr", p.type, p.part)),
    );
    const dim = DIMENSION.fr[axis];
    const edge = parts.length > 1 ? "ses bords" : "son bord";
    const who = subject.kind === "figure"
      ? "La figure"
      : f.capital(THE_ELEMENT.fr(subject, f));
    const drawn = `${who} dessine ${what} au-delà de ${edge}.`;
    if (excess === undefined) {
      return drawn;
    }
    const room = subject.kind === "element"
      ? `la ${dim} que lui donne la figure`
      : subject.onPage
      ? `la ${dim} dont la figure dispose sur la page`
      : `la ${dim} dont la figure dispose`;
    const need = excess.kind === "times"
      ? `d'environ ${f.times(excess.times)} fois ${room}`
      : `d'une ${dim} supérieure d'environ ${
        f.percent(excess.share)
      } à ${room}`;
    return `${drawn} ${who} et ce qui est dessiné au-delà de ${edge} ont besoin ensemble ${need}.`;
  },
  pt: ({ parts, axis, excess, subject }, f) => {
    const what = f.list(
      parts.map((p) => primitivePartWords("pt", p.type, p.part)),
    );
    const dim = DIMENSION.pt[axis];
    const edge = parts.length > 1 ? "dos seus limites" : "do seu limite";
    const who = subject.kind === "figure"
      ? "A figura"
      : f.capital(THE_ELEMENT.pt(subject, f));
    const drawn = `${who} desenha ${what} para lá ${edge}.`;
    if (excess === undefined) {
      return drawn;
    }
    const room = subject.kind === "element"
      ? `a ${dim} que a figura lhe dá`
      : subject.onPage
      ? `a ${dim} de que a figura dispõe na página`
      : `a ${dim} de que a figura dispõe`;
    const need = excess.kind === "times"
      ? `de cerca de ${f.times(excess.times)} vezes ${room}`
      : `de uma ${dim} cerca de ${
        f.percent(excess.share)
      } maior do que ${room}`;
    return `${drawn} ${who} e o que é desenhado para lá ${edge} precisam, em conjunto, ${need}.`;
  },
  th: ({ parts, axis, excess, subject }, f) => {
    const what = f.list(
      parts.map((p) => primitivePartWords("th", p.type, p.part)),
    );
    const dim = DIMENSION.th[axis];
    const owner = subject.kind === "figure"
      ? "รูป"
      : `${THE_ELEMENT.th(subject, f)} `;
    const drawn = `มี${what}ที่วาดเลยขอบของ${owner}ออกไป`;
    if (excess === undefined) {
      return drawn;
    }
    const room = subject.kind === "element"
      ? `${dim}ที่รูปให้องค์ประกอบนี้ไว้`
      : subject.onPage
      ? `${dim}ที่รูปได้รับในหน้า`
      : `${dim}ที่ใช้วาดรูป`;
    const need = excess.kind === "times"
      ? `${dim}ประมาณ ${f.times(excess.times)} เท่าของ${room}`
      : `${dim}มากกว่า${room}ประมาณ ${f.percent(excess.share)}`;
    return `${drawn} ${owner}รวมกับ${what}ต้องใช้${need}`;
  },
};

// The draws sentence of a figure along an axis it does not fit. A figure an
// element draws is known by its causes alone, so its sentence is the one that
// holds of every figure.
function drawsKey(
  measured: MeasuredFigure | undefined,
  cause: FloorCause,
): DrawsKey {
  if (measured === undefined) {
    return "parts";
  }
  if (cause.axis === "width") {
    return widthDrawsKey(measured, cause);
  }
  const inputs = measured.inputs;
  switch (inputs.figureType) {
    case "table":
      return cause.members === undefined ? "parts" : "table-rows";
    case "chart-ov":
    case "chart-oh":
      return inputs.figureType === "chart-oh" && cause.members !== undefined
        ? "chart-oh-categories"
        : walkScene(measured.scene).some(({ element }) =>
            !isSubScene(element) && element.type === "chart-bar"
          )
        ? "plot-short-bars"
        : "plot-short-plotted";
    case "timeseries":
      return "plot-short-plotted";
    case "scatter":
      return "plot-short-points";
    case "map":
      return "maps-short";
    case "pie":
      return "pies-short";
    case "diagram":
      return "past-bottom";
  }
}

function widthDrawsKey(
  measured: MeasuredFigure,
  cause: FloorCause,
): WidthDrawsKey {
  if (cause.members === undefined) {
    return "parts";
  }
  const inputs = measured.inputs;
  switch (inputs.figureType) {
    case "table":
      return everyColumnWidthSet(inputs.columnWidths, cause.members.count)
        ? "table-columns-set"
        : "table-columns";
    case "chart-ov":
      return "chart-ov-categories";
    default:
      return "parts";
  }
}

// A table keeps the width set for a column, so one whose every column has a
// set width draws them past its right edge where they do not fit.
function everyColumnWidthSet(
  columnWidths: "equal" | (number | "auto")[] | undefined,
  nColumns: number,
): boolean {
  return Array.isArray(columnWidths) && columnWidths.length >= nColumns &&
    columnWidths.slice(0, nColumns).every((w) => typeof w === "number");
}

function memberNoun(
  measured: MeasuredFigure | undefined,
  axis: Axis,
): MemberNoun {
  const type = measured?.inputs.figureType;
  return type === "chart-ov" || type === "chart-oh"
    ? "categories"
    : axis === "width"
    ? "columns"
    : "rows";
}

function memberSentences(
  measured: MeasuredFigure | undefined,
  cause: FloorCause,
  subject: Subject,
): TranslatableString[] {
  return cause.members === undefined ? [] : [say(MEMBERS, {
    axis: cause.axis,
    fitCount: cause.members.fitCount,
    noun: memberNoun(measured, cause.axis),
    subject,
  })];
}

// What the figure in a page's block draws in a rect smaller than its floor
// along the cause's axis, and how many of its members that rect would hold
// along it, for a reader already told how much room the block needs.
export function pageFigureBelowFloorSentences(
  measured: MeasuredFigure,
  cause: FloorCause,
  name: TranslatableString,
): TranslatableString[] {
  return [
    say(PAGE_DRAWS, { key: drawsKey(measured, cause), name }),
    ...(cause.members === undefined ? [] : [say(PAGE_MEMBERS, {
      axis: cause.axis,
      fitCount: cause.members.fitCount,
      noun: memberNoun(measured, cause.axis),
      name,
    })]),
  ];
}

function floorSentences(
  floor: FloorCause[],
  subject: Subject,
  measured: MeasuredFigure | undefined,
): TranslatableString[] {
  const width = floor.find((c) => c.axis === "width");
  const height = floor.find((c) => c.axis === "height");
  const drawn = new Set<DrawsKey>();
  const along = (cause: FloorCause, first: boolean): TranslatableString[] => {
    const key = drawsKey(measured, cause);
    const draws = drawn.has(key) ? [] : [say(DRAWS, { key, subject })];
    drawn.add(key);
    const excess = excessOf(cause.need, cause.available);
    return [
      first
        ? say(NEED, { axis: cause.axis, excess })
        : say(NEED_ALSO, { axis: cause.axis, excess, subject }),
      ...draws,
      ...memberSentences(measured, cause, subject),
    ];
  };
  const fits: FitsSubject = subject.kind === "figure" ? "figure" : "element";
  return [
    say(FLOOR_HEAD, {
      subject,
      width: width !== undefined,
      height: height !== undefined,
    }),
    ...(width === undefined ? [] : along(width, true)),
    ...(height === undefined ? [] : along(height, width === undefined)),
    ...(measured === undefined
      ? []
      : [say(SMALLEST, { optedOut: measured.inputs.autofit === false })]),
    ...(width !== undefined && height === undefined
      ? [say(OTHER_AXIS_FITS, { axis: "height", subject: fits })]
      : []),
    ...(height !== undefined && width === undefined
      ? [say(OTHER_AXIS_FITS, { axis: "width", subject: fits })]
      : []),
  ];
}

const AXES: Axis[] = ["width", "height"];

function placeSentences(
  causes: PlaceCause[],
  subject: Subject,
): TranslatableString[] {
  return (["slot", "sub-chart"] as const).flatMap((where) =>
    AXES.flatMap((axis) => {
      const group = causes.filter((c) => c.where === where && c.axis === axis);
      return group.length === 0 ? [] : [say(PLACES, {
        kind: where === "slot" ? "pie" : "map",
        items: group.map((c) => c.item),
        axis,
        excess: largestExcess(group),
        element: subject.kind === "element" ? subject : undefined,
      })];
    })
  );
}

function pastEdgeSentences(
  causes: PrimitiveCause[],
  subject: Subject,
): TranslatableString[] {
  return AXES.flatMap((axis) => {
    const group = causes.filter((c) => c.axis === axis);
    if (group.length === 0) {
      return [];
    }
    const parts = [
      ...new Map(
        group.map((c) => [
          `${c.primitive.type} ${c.part}`,
          { type: c.primitive.type, part: c.part },
        ]),
      ).values(),
    ];
    const excess = largestExcess(group);
    return [say(PAST_EDGE, {
      parts,
      axis,
      excess: excess.kind === "no-room" ? undefined : excess,
      subject,
    })];
  });
}

// A cause an element nested in an element returned is the inner element's,
// found by the path of keys, as the inner element's primitives are keyed, and
// named by the innermost item on that path.
type UnwrappedCause = {
  path: string;
  item: PrimitiveItem | undefined;
  cause: Exclude<FigureOverflowCause, ElementCause>;
};

function unwrapElement(cause: ElementCause): UnwrappedCause {
  const { key, item } = cause.element;
  if (cause.cause.where !== "element") {
    return { path: key, item, cause: cause.cause };
  }
  const inner = unwrapElement(cause.cause);
  return {
    path: `${key}/${inner.path}`,
    item: inner.item ?? item,
    cause: inner.cause,
  };
}

function elementSentences(causes: ElementCause[]): TranslatableString[] {
  const byElement = new Map<
    string,
    { item: PrimitiveItem | undefined; causes: FigureOverflowCause[] }
  >();
  for (const { path, item, cause } of causes.map(unwrapElement)) {
    const element = byElement.get(path) ?? { item, causes: [] };
    byElement.set(path, { item, causes: [...element.causes, cause] });
  }
  return [...byElement.values()].flatMap(({ item, causes: inner }) => {
    const subject: Subject = { kind: "element", item };
    const floor = inner.flatMap((c) => c.where === "figure" ? [c] : []);
    return [
      ...(floor.length === 0 ? [] : floorSentences(floor, subject, undefined)),
      ...otherCauseSentences(inner, subject),
    ];
  });
}

function otherCauseSentences(
  causes: FigureOverflowCause[],
  subject: Subject,
): TranslatableString[] {
  return [
    ...placeSentences(
      causes.flatMap((c) =>
        c.where === "slot" || c.where === "sub-chart" ? [c] : []
      ),
      subject,
    ),
    ...pastEdgeSentences(
      causes.flatMap((c) => c.where === "primitive" ? [c] : []),
      subject,
    ),
    ...elementSentences(
      causes.flatMap((c) => c.where === "element" ? [c] : []),
    ),
  ];
}

// A figure's causes but its floor's, which a page states through its layout.
export function figurePartSentences(
  causes: Exclude<FigureOverflowCause, FloorCause>[],
): TranslatableString[] {
  return otherCauseSentences(causes, PAGE_FIGURE);
}

export function figureFitSentences(
  measured: MeasuredFigure,
): TranslatableString[] {
  const causes = measured.overflowCauses;
  if (causes.length === 0) {
    const { fitScale } = measured.fitReport;
    return [
      fitScale < 1
        ? say(FITS_DRAWN_SMALLER, { share: 1 - fitScale })
        : say(FITS, null),
    ];
  }
  const floor = causes.flatMap((c) => c.where === "figure" ? [c] : []);
  return [
    ...(floor.length === 0
      ? [say(PART_DOES_NOT_FIT, null)]
      : floorSentences(floor, FIGURE, measured)),
    ...otherCauseSentences(causes, FIGURE),
  ];
}
