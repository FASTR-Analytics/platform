// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { formatFiscalYear } from "../deps.ts";
import type {
  FigureType,
  FiscalYearRule,
  Language,
  PeriodType,
  TranslatableString,
} from "../deps.ts";
import { MEMBER_NOUNS, type MemberNoun } from "./figure_sentences.ts";
import type { Format, Words } from "./language.ts";
import type { ValuePhrase } from "./values.ts";

// What a figure shows, in sentences written whole in each language. A label
// of the reader's data is set in as given; a period is written in each
// language's own words.

export type Mark = "bars" | "lines" | "points" | "areas";

// How a figure shows a column it splits by.
export type How =
  | "panels"
  | "chart-rows"
  | "chart-cols"
  | "map-rows"
  | "map-cols"
  | "colours"
  | "across"
  | "down"
  | "slices"
  | "pies"
  | "points"
  | "areas"
  | "rows"
  | "columns";

export type MemberList =
  | { kind: "listed"; labels: string[] }
  | { kind: "summarised"; first: string[]; last: string[] };

export type Place = "chart" | "map" | "pie";

// Where a group of values sits: its chart, map or pie, named by the labels
// that place it, and the colour it is drawn in.
export type Lead = {
  place?: { kind: Place; labels: string[] };
  series?: string;
  secondAxis?: boolean;
};

// The charts a reference line or a note is drawn in.
export type Where =
  | { kind: "one" }
  | { kind: "every" }
  | { kind: "charts"; labels: string[] };

export type ListWhat = "values" | "totals" | "slices" | "areas";

export type Period = {
  id: number;
  type: PeriodType;
  fiscalYear?: FiscalYearRule;
  ethiopian: boolean;
};

export type PointPhrase = {
  name: string;
  x: string;
  y: string;
  rank?: { across: number; up: number; of: number };
};

export type DimensionStatement = {
  name: string;
  how: How;
  count: number;
};

export type LegendStatement =
  | { kind: "entries"; labels: string[] }
  | { kind: "ticks"; ticks: string[] }
  | { kind: "steps"; steps: { min: string; max: string }[] };

export type AnnotationMark =
  | "chart-bar"
  | "chart-data-point"
  | "chart-line-series"
  | "chart-area-series"
  | "chart-connector"
  | "scatter-point"
  | "table-cell";

type L<T> = Readonly<Record<Language, T>>;

////////////////////////////////////////////////////////////////////////////////
// Shared pieces, each in one language
////////////////////////////////////////////////////////////////////////////////

// A figure's kind as a description states it: its type, or a drawing for a
// diagram built by code, whose elements hold no data a description reads.
type Kind = FigureType | "drawing";

const KINDS: L<Readonly<Record<Kind, string>>> = {
  en: {
    "chart-ov": "a chart with categories across and values up",
    "chart-oh": "a chart with categories down and values across",
    timeseries: "a chart over time",
    scatter: "a scatter plot",
    pie: "a pie chart",
    map: "a map",
    table: "a table",
    diagram: "a diagram",
    drawing: "a drawing built by its author",
  },
  fr: {
    "chart-ov":
      "un graphique avec les catégories à l'horizontale et les valeurs à la verticale",
    "chart-oh":
      "un graphique avec les catégories à la verticale et les valeurs à l'horizontale",
    timeseries: "un graphique dans le temps",
    scatter: "un nuage de points",
    pie: "un camembert",
    map: "une carte",
    table: "un tableau",
    diagram: "un diagramme",
    drawing: "un dessin construit par son auteur",
  },
  pt: {
    "chart-ov":
      "um gráfico com as categorias na horizontal e os valores na vertical",
    "chart-oh":
      "um gráfico com as categorias na vertical e os valores na horizontal",
    timeseries: "um gráfico ao longo do tempo",
    scatter: "um gráfico de dispersão",
    pie: "um gráfico circular",
    map: "um mapa",
    table: "uma tabela",
    diagram: "um diagrama",
    drawing: "um desenho construído pelo seu autor",
  },
  th: {
    "chart-ov": "แผนภูมิที่มีหมวดหมู่ตามแนวนอนและค่าตามแนวตั้ง",
    "chart-oh": "แผนภูมิที่มีหมวดหมู่ตามแนวตั้งและค่าตามแนวนอน",
    timeseries: "แผนภูมิตามช่วงเวลา",
    scatter: "แผนภูมิกระจาย",
    pie: "แผนภูมิวงกลม",
    map: "แผนที่",
    table: "ตาราง",
    diagram: "แผนภาพ",
    drawing: "ภาพวาดที่ผู้สร้างวาดขึ้นเอง",
  },
};

const MARKS: L<Readonly<Record<Mark, string>>> = {
  en: {
    bars: "bars",
    lines: "lines",
    points: "data points",
    areas: "shaded areas",
  },
  fr: {
    bars: "barres",
    lines: "lignes",
    points: "points de données",
    areas: "zones ombrées",
  },
  pt: {
    bars: "barras",
    lines: "linhas",
    points: "pontos de dados",
    areas: "áreas sombreadas",
  },
  th: {
    bars: "แท่งกราฟ",
    lines: "เส้นกราฟ",
    points: "จุดข้อมูล",
    areas: "พื้นที่แรเงา",
  },
};

const memberNoun = (
  language: Language,
  the: string,
  noun: MemberNoun,
  after: string,
) => `${the}${MEMBER_NOUNS[language][noun][1]}${after}`;

const HOWS: L<Readonly<Record<How, string>>> = {
  en: {
    panels: "the panels",
    "chart-rows": "the rows of charts",
    "chart-cols": "the columns of charts",
    "map-rows": "the rows of maps",
    "map-cols": "the columns of maps",
    colours: "the colours",
    across: memberNoun(
      "en",
      "the ",
      "categories",
      " along the horizontal axis",
    ),
    down: memberNoun("en", "the ", "categories", " along the vertical axis"),
    slices: "the slices",
    pies: "the pies",
    points: "the points",
    areas: "the areas of the map",
    rows: memberNoun("en", "the ", "rows", ""),
    columns: memberNoun("en", "the ", "columns", ""),
  },
  fr: {
    panels: "les panneaux",
    "chart-rows": "les lignes de graphiques",
    "chart-cols": "les colonnes de graphiques",
    "map-rows": "les lignes de cartes",
    "map-cols": "les colonnes de cartes",
    colours: "les couleurs",
    across: memberNoun(
      "fr",
      "les ",
      "categories",
      " le long de l'axe horizontal",
    ),
    down: memberNoun("fr", "les ", "categories", " le long de l'axe vertical"),
    slices: "les secteurs",
    pies: "les camemberts",
    points: "les points",
    areas: "les zones de la carte",
    rows: memberNoun("fr", "les ", "rows", ""),
    columns: memberNoun("fr", "les ", "columns", ""),
  },
  pt: {
    panels: "os painéis",
    "chart-rows": "as linhas de gráficos",
    "chart-cols": "as colunas de gráficos",
    "map-rows": "as linhas de mapas",
    "map-cols": "as colunas de mapas",
    colours: "as cores",
    across: memberNoun(
      "pt",
      "as ",
      "categories",
      " ao longo do eixo horizontal",
    ),
    down: memberNoun("pt", "as ", "categories", " ao longo do eixo vertical"),
    slices: "as fatias",
    pies: "os gráficos circulares",
    points: "os pontos",
    areas: "as zonas do mapa",
    rows: memberNoun("pt", "as ", "rows", ""),
    columns: memberNoun("pt", "as ", "columns", ""),
  },
  th: {
    panels: "แผง",
    "chart-rows": "แถวของแผนภูมิ",
    "chart-cols": "คอลัมน์ของแผนภูมิ",
    "map-rows": "แถวของแผนที่",
    "map-cols": "คอลัมน์ของแผนที่",
    colours: "สี",
    across: memberNoun("th", "", "categories", "ตามแกนนอน"),
    down: memberNoun("th", "", "categories", "ตามแกนตั้ง"),
    slices: "ส่วน",
    pies: "แผนภูมิวงกลม",
    points: "จุด",
    areas: "พื้นที่บนแผนที่",
    rows: memberNoun("th", "", "rows", ""),
    columns: memberNoun("th", "", "columns", ""),
  },
};

// Never "each mark stands for one ...", which a reader takes for a count of 1.
function standsFor(
  language: Language,
  d: DimensionStatement,
  f: Format,
): string {
  const marks = HOWS[language][d.how];
  const name = f.quote(d.name);
  const n = f.count(d.count);
  return {
    en: `${marks} stand for ${name}, ${n} in all`,
    fr: `${marks} représentent ${name}, ${n} en tout`,
    pt: `${marks} representam ${name}, ${n} no total`,
    th: `${marks}แทน ${name} มีทั้งหมด ${n} รายการ`,
  }[language];
}

const MONTHS: L<readonly string[]> = {
  en: [
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December",
  ],
  fr: [
    "janvier",
    "février",
    "mars",
    "avril",
    "mai",
    "juin",
    "juillet",
    "août",
    "septembre",
    "octobre",
    "novembre",
    "décembre",
  ],
  pt: [
    "janeiro",
    "fevereiro",
    "março",
    "abril",
    "maio",
    "junho",
    "julho",
    "agosto",
    "setembro",
    "outubro",
    "novembro",
    "dezembro",
  ],
  th: [
    "มกราคม",
    "กุมภาพันธ์",
    "มีนาคม",
    "เมษายน",
    "พฤษภาคม",
    "มิถุนายน",
    "กรกฎาคม",
    "สิงหาคม",
    "กันยายน",
    "ตุลาคม",
    "พฤศจิกายน",
    "ธันวาคม",
  ],
};

// The Ethiopian calendar's months, as the period axis writes them in every
// language.
const ETHIOPIAN_MONTHS = [
  "Meskerem",
  "Tikimt",
  "Hidar",
  "Tahsas",
  "Tir",
  "Yekatit",
  "Megabit",
  "Miazia",
  "Ginbot",
  "Sene",
  "Hamle",
  "Nehase",
];

const QUARTER: L<(q: number, year: number) => string> = {
  en: (q, year) => `Q${q} ${year}`,
  fr: (q, year) => `T${q} ${year}`,
  pt: (q, year) => `T${q} ${year}`,
  th: (q, year) => `ไตรมาส ${q} ปี ${year}`,
};

// A fiscal year's label carries its own prefix, so no word for a year is set
// before it.
const FISCAL_QUARTER: L<(q: number, fiscalYear: string) => string> = {
  en: (q, fiscalYear) => `Q${q} ${fiscalYear}`,
  fr: (q, fiscalYear) => `T${q} ${fiscalYear}`,
  pt: (q, fiscalYear) => `T${q} ${fiscalYear}`,
  th: (q, fiscalYear) => `ไตรมาส ${q} ${fiscalYear}`,
};

// A fiscal value's year is written in full, as `formatPeriod` writes it.
export function periodName(period: Period): TranslatableString {
  const { fiscalYear } = period;
  const write = (language: Language): string => {
    switch (period.type) {
      case "year":
        return fiscalYear === undefined
          ? String(period.id)
          : formatFiscalYear(period.id, fiscalYear, "fy-full", language);
      case "year-quarter": {
        const q = period.id % 10;
        const year = Math.floor(period.id / 10);
        return fiscalYear === undefined
          ? QUARTER[language](q, year)
          : FISCAL_QUARTER[language](
            q,
            formatFiscalYear(year, fiscalYear, "fy-full", language),
          );
      }
      case "year-month": {
        const year = Math.floor(period.id / 100);
        const months = period.ethiopian ? ETHIOPIAN_MONTHS : MONTHS[language];
        const month = months[(period.id % 100) - 1];
        return language === "pt" && !period.ethiopian
          ? `${month} de ${year}`
          : `${month} ${year}`;
      }
    }
  };
  return { en: write("en"), fr: write("fr"), pt: write("pt"), th: write("th") };
}

const BY_PERIOD: L<Readonly<Record<PeriodType, string>>> = {
  en: {
    "year-month": "by month",
    "year-quarter": "by quarter",
    year: "by year",
  },
  fr: {
    "year-month": "par mois",
    "year-quarter": "par trimestre",
    year: "par année",
  },
  pt: {
    "year-month": "por mês",
    "year-quarter": "por trimestre",
    year: "por ano",
  },
  th: { "year-month": "รายเดือน", "year-quarter": "รายไตรมาส", year: "รายปี" },
};

const BY_FISCAL_PERIOD: L<
  Readonly<Record<Exclude<PeriodType, "year-month">, string>>
> = {
  en: { "year-quarter": "by fiscal quarter", year: "by fiscal year" },
  fr: { "year-quarter": "par trimestre fiscal", year: "par exercice fiscal" },
  pt: { "year-quarter": "por trimestre fiscal", year: "por ano fiscal" },
  th: { "year-quarter": "รายไตรมาสของปีงบประมาณ", year: "รายปีงบประมาณ" },
};

function byPeriod(language: Language, period: Period): string {
  return period.fiscalYear === undefined || period.type === "year-month"
    ? BY_PERIOD[language][period.type]
    : BY_FISCAL_PERIOD[language][period.type];
}

const SEPARATOR: L<string> = { en: "; ", fr: " ; ", pt: "; ", th: "; " };

function joinPhrases(language: Language, phrases: readonly string[]): string {
  return phrases.join(SEPARATOR[language]);
}

function rankText(
  language: Language,
  rank: NonNullable<ValuePhrase["rank"]>,
): string {
  const { rank: n, of, inColumn } = rank;
  switch (language) {
    case "en":
      return `the ${n === 1 ? "" : `${englishOrdinal(n)} `}highest of ${of}${
        inColumn ? " in its column" : ""
      }`;
    case "fr":
      return `la ${n === 1 ? "" : `${n}e `}plus élevée des ${of}${
        inColumn ? " de sa colonne" : ""
      }`;
    case "pt":
      return `o ${n === 1 ? "" : `${n}.º `}mais alto de ${of}${
        inColumn ? " da sua coluna" : ""
      }`;
    case "th":
      return `${n === 1 ? "สูงที่สุด" : `สูงเป็นอันดับที่ ${n} `}จาก ${of} ค่า${
        inColumn ? "ในคอลัมน์" : ""
      }`;
  }
}

function englishOrdinal(n: number): string {
  const teen = n % 100 >= 11 && n % 100 <= 13;
  const suffix = teen
    ? "th"
    : n % 10 === 1
    ? "st"
    : n % 10 === 2
    ? "nd"
    : n % 10 === 3
    ? "rd"
    : "th";
  return `${n}${suffix}`;
}

function ordinalOf(language: Language, n: number): string {
  switch (language) {
    case "en":
      return englishOrdinal(n);
    case "fr":
      return n === 1 ? "1er" : `${n}e`;
    case "pt":
      return `${n}.º`;
    case "th":
      return `อันดับที่ ${n}`;
  }
}

// A value's bounds and its share of its pie, after the value.
function valueTail(language: Language, p: ValuePhrase): string {
  const bounds = p.bounds === undefined ? "" : {
    en: `, with an uncertainty range of ${p.bounds.lb} to ${p.bounds.ub}`,
    fr: `, avec une marge d'incertitude de ${p.bounds.lb} à ${p.bounds.ub}`,
    pt: `, com uma margem de incerteza de ${p.bounds.lb} a ${p.bounds.ub}`,
    th: ` มีช่วงความไม่แน่นอน ${p.bounds.lb} ถึง ${p.bounds.ub}`,
  }[language];
  const share = p.share === undefined ? "" : {
    en: `, ${p.share} of the pie`,
    fr: `, soit ${p.share} du camembert`,
    pt: `, ${p.share} do gráfico circular`,
    th: ` คิดเป็น ${p.share} ของแผนภูมิวงกลม`,
  }[language];
  return `${bounds}${share}`;
}

function named(language: Language, name: string, value: string): string {
  return name === ""
    ? value
    : `${name}${language === "fr" ? " : " : ": "}${value}`;
}

export function phraseText(
  language: Language,
  p: ValuePhrase,
  f: Format,
): string {
  const name = f.name(p.name);
  const rank = p.rank === undefined
    ? ""
    : `${language === "th" ? " " : ", "}${rankText(language, p.rank)}`;
  return `${named(language, name, p.value)}${valueTail(language, p)}${rank}`;
}

function phrases(
  language: Language,
  values: readonly ValuePhrase[],
  f: Format,
): string {
  return joinPhrases(language, values.map((p) => phraseText(language, p, f)));
}

const PLACE_IN: L<Readonly<Record<Place, string>>> = {
  en: {
    chart: "In the chart for",
    map: "In the map for",
    pie: "In the pie for",
  },
  fr: {
    chart: "Dans le graphique pour",
    map: "Dans la carte pour",
    pie: "Dans le camembert pour",
  },
  pt: {
    chart: "No gráfico para",
    map: "No mapa para",
    pie: "No gráfico circular para",
  },
  th: { chart: "ในแผนภูมิของ", map: "ในแผนที่ของ", pie: "ในแผนภูมิวงกลมของ" },
};

// The clause that places a group, and the words that give its colour, each
// in one language.
function leadIn(language: Language, lead: Lead, f: Format): string {
  if (lead.place === undefined) {
    return "";
  }
  const labels = f.list(lead.place.labels);
  const opening = PLACE_IN[language][lead.place.kind];
  return language === "th" ? `${opening} ${labels} ` : `${opening} ${labels}, `;
}

function forSeries(language: Language, lead: Lead): string {
  if (lead.series === undefined) {
    return "";
  }
  return {
    en: ` for ${lead.series}`,
    fr: ` pour ${lead.series}`,
    pt: ` para ${lead.series}`,
    th: `ของ ${lead.series} `,
  }[language];
}

function onSecondAxis(language: Language, lead: Lead): string {
  if (lead.secondAxis !== true) {
    return "";
  }
  return {
    en: " on the second value axis",
    fr: " sur le second axe des valeurs",
    pt: " no segundo eixo dos valores",
    th: "บนแกนค่าที่สอง ",
  }[language];
}

// A sentence whose lead may be empty starts with a capital either way.
function sentence(language: Language, text: string, f: Format): string {
  return language === "th" ? text.trimEnd() : f.capital(text);
}

////////////////////////////////////////////////////////////////////////////////
// What every figure states
////////////////////////////////////////////////////////////////////////////////

export const KIND: Words<{ kind: Kind; mark: Mark | undefined }> = {
  en: ({ kind, mark }) =>
    kind === "drawing"
      ? "The figure is a drawing built by its author, and it holds no data."
      : `The figure is ${KINDS.en[kind]}${
        mark === undefined ? "" : `, drawn as ${MARKS.en[mark]}`
      }.`,
  fr: ({ kind, mark }) =>
    kind === "drawing"
      ? "La figure est un dessin construit par son auteur, et elle ne contient aucune donnée."
      : `La figure est ${KINDS.fr[kind]}${
        mark === undefined ? "" : `, dessiné en ${MARKS.fr[mark]}`
      }.`,
  pt: ({ kind, mark }) =>
    kind === "drawing"
      ? "A figura é um desenho construído pelo seu autor e não contém dados."
      : `A figura é ${KINDS.pt[kind]}${
        mark === undefined ? "" : `, desenhado com ${MARKS.pt[mark]}`
      }.`,
  th: ({ kind, mark }) =>
    kind === "drawing"
      ? "รูปนี้เป็นภาพวาดที่ผู้สร้างวาดขึ้นเอง และไม่มีข้อมูล"
      : `รูปนี้เป็น${KINDS.th[kind]}${
        mark === undefined ? "" : ` วาดเป็น${MARKS.th[mark]}`
      }`,
};

export type FigureTextPart = "title" | "subtitle" | "footnote";

export const TEXT: Words<{ part: FigureTextPart; texts: string[] }> = {
  en: ({ part, texts }, f) => {
    const q = f.list(texts.map(f.quote));
    switch (part) {
      case "title":
        return `Its title is ${q}.`;
      case "subtitle":
        return `Its subtitle is ${q}.`;
      case "footnote":
        return texts.length === 1
          ? `Its footnote is ${q}.`
          : `Its footnotes are ${q}.`;
    }
  },
  fr: ({ part, texts }, f) => {
    const q = f.list(texts.map(f.quote));
    switch (part) {
      case "title":
        return `Son titre est ${q}.`;
      case "subtitle":
        return `Son sous-titre est ${q}.`;
      case "footnote":
        return texts.length === 1
          ? `Sa note de bas de page est ${q}.`
          : `Ses notes de bas de page sont ${q}.`;
    }
  },
  pt: ({ part, texts }, f) => {
    const q = f.list(texts.map(f.quote));
    switch (part) {
      case "title":
        return `O seu título é ${q}.`;
      case "subtitle":
        return `O seu subtítulo é ${q}.`;
      case "footnote":
        return texts.length === 1
          ? `A sua nota de rodapé é ${q}.`
          : `As suas notas de rodapé são ${q}.`;
    }
  },
  th: ({ part, texts }, f) => {
    const q = f.list(texts.map(f.quote));
    switch (part) {
      case "title":
        return `ชื่อเรื่องของรูปคือ ${q}`;
      case "subtitle":
        return `ชื่อรองของรูปคือ ${q}`;
      case "footnote":
        return `เชิงอรรถของรูปคือ ${q}`;
    }
  },
};

export const DIMENSION: Words<
  DimensionStatement & { members: MemberList | undefined }
> = {
  en: ({ name, how, count, members }, f) => {
    const head = f.capital(standsFor("en", { name, how, count }, f));
    if (members === undefined) {
      return `${head}.`;
    }
    return members.kind === "listed"
      ? `${head}: ${f.list(members.labels)}.`
      : `${head}; the first three are ${
        f.list(members.first)
      }, and the last three ${f.list(members.last)}.`;
  },
  fr: ({ name, how, count, members }, f) => {
    const head = f.capital(standsFor("fr", { name, how, count }, f));
    if (members === undefined) {
      return `${head}.`;
    }
    return members.kind === "listed"
      ? `${head} : ${f.list(members.labels)}.`
      : `${head} ; les trois premiers sont ${
        f.list(members.first)
      }, et les trois derniers ${f.list(members.last)}.`;
  },
  pt: ({ name, how, count, members }, f) => {
    const head = f.capital(standsFor("pt", { name, how, count }, f));
    if (members === undefined) {
      return `${head}.`;
    }
    return members.kind === "listed"
      ? `${head}: ${f.list(members.labels)}.`
      : `${head}; os três primeiros são ${
        f.list(members.first)
      }, e os três últimos ${f.list(members.last)}.`;
  },
  th: ({ name, how, count, members }, f) => {
    const head = standsFor("th", { name, how, count }, f);
    if (members === undefined) {
      return head;
    }
    return members.kind === "listed"
      ? `${head} ได้แก่ ${f.list(members.labels)}`
      : `${head} สามรายการแรกคือ ${f.list(members.first)} และสามรายการสุดท้ายคือ ${
        f.list(members.last)
      }`;
  },
};

const MARK_THE: L<Readonly<Record<AnnotationMark, readonly [string, string]>>> =
  {
    en: {
      "chart-bar": ["the bar", "the bars"],
      "chart-data-point": ["the data point", "the data points"],
      "chart-line-series": ["the line", "the lines"],
      "chart-area-series": ["the shaded area", "the shaded areas"],
      "chart-connector": [
        "the line joining the values",
        "the lines joining the values",
      ],
      "scatter-point": ["the point", "the points"],
      "table-cell": ["the table cell", "the table cells"],
    },
    fr: {
      "chart-bar": ["la barre", "les barres"],
      "chart-data-point": ["le point de données", "les points de données"],
      "chart-line-series": ["la ligne", "les lignes"],
      "chart-area-series": ["la zone ombrée", "les zones ombrées"],
      "chart-connector": [
        "la ligne qui relie les valeurs",
        "les lignes qui relient les valeurs",
      ],
      "scatter-point": ["le point", "les points"],
      "table-cell": ["la cellule du tableau", "les cellules du tableau"],
    },
    pt: {
      "chart-bar": ["a barra", "as barras"],
      "chart-data-point": ["o ponto de dados", "os pontos de dados"],
      "chart-line-series": ["a linha", "as linhas"],
      "chart-area-series": ["a área sombreada", "as áreas sombreadas"],
      "chart-connector": [
        "a linha que liga os valores",
        "as linhas que ligam os valores",
      ],
      "scatter-point": ["o ponto", "os pontos"],
      "table-cell": ["a célula da tabela", "as células da tabela"],
    },
    th: {
      "chart-bar": ["แท่งกราฟ", "แท่งกราฟ"],
      "chart-data-point": ["จุดข้อมูล", "จุดข้อมูล"],
      "chart-line-series": ["เส้นกราฟ", "เส้นกราฟ"],
      "chart-area-series": ["พื้นที่แรเงา", "พื้นที่แรเงา"],
      "chart-connector": ["เส้นที่เชื่อมค่า", "เส้นที่เชื่อมค่า"],
      "scatter-point": ["จุด", "จุด"],
      "table-cell": ["เซลล์ของตาราง", "เซลล์ของตาราง"],
    },
  };

export type AnnotationTarget = {
  mark: AnnotationMark;
  names: TranslatableString[];
};

function targetsText(
  language: Language,
  targets: readonly AnnotationTarget[],
  f: Format,
): string {
  const of = { en: "for", fr: "pour", pt: "de", th: "ของ" }[language];
  return f.list(targets.map(({ mark, names }) => {
    const [one, many] = MARK_THE[language][mark];
    return `${names.length === 1 ? one : many} ${of} ${
      f.list(names.map(f.name))
    }`;
  }));
}

export const ANNOTATION: Words<
  { targets: AnnotationTarget[]; text: string | undefined }
> = {
  en: ({ targets, text }, f) => {
    const several = targets.length > 1 || targets[0].names.length > 1;
    return `${f.capital(targetsText("en", targets, f))} ${
      several ? "are" : "is"
    } highlighted with a surrounding box${
      text === undefined ? "" : `, with the text ${f.quote(text)}`
    }.`;
  },
  fr: ({ targets, text }, f) =>
    `Un cadre de mise en évidence entoure ${targetsText("fr", targets, f)}${
      text === undefined ? "" : `, avec le texte ${f.quote(text)}`
    }.`,
  pt: ({ targets, text }, f) =>
    `Uma caixa de destaque rodeia ${targetsText("pt", targets, f)}${
      text === undefined ? "" : `, com o texto ${f.quote(text)}`
    }.`,
  th: ({ targets, text }, f) =>
    `มีกรอบล้อมรอบ${targetsText("th", targets, f)}เพื่อเน้น${
      text === undefined ? "" : ` พร้อมข้อความ ${f.quote(text)}`
    }`,
};

export const LEGEND: Words<
  { legend: LegendStatement; noData: string | undefined }
> = {
  en: ({ legend, noData }, f) => {
    const main = ((): string => {
      switch (legend.kind) {
        case "entries":
          return `The legend lists ${f.list(legend.labels.map(f.quote))}.`;
        case "ticks":
          return `The legend is a colour scale marked at ${
            f.list(legend.ticks)
          }.`;
        case "steps":
          return `The legend is a colour scale in ${
            f.count(legend.steps.length)
          } steps: ${f.list(legend.steps.map((s) => `${s.min} to ${s.max}`))}.`;
      }
    })();
    return noData === undefined
      ? main
      : `${main} It shows ${f.quote(noData)} where there is no value.`;
  },
  fr: ({ legend, noData }, f) => {
    const main = ((): string => {
      switch (legend.kind) {
        case "entries":
          return `La légende indique ${f.list(legend.labels.map(f.quote))}.`;
        case "ticks":
          return `La légende est une échelle de couleurs graduée à ${
            f.list(legend.ticks)
          }.`;
        case "steps":
          return `La légende est une échelle de couleurs en ${
            f.count(legend.steps.length)
          } paliers : ${
            f.list(legend.steps.map((s) => `de ${s.min} à ${s.max}`))
          }.`;
      }
    })();
    return noData === undefined
      ? main
      : `${main} Elle indique ${f.quote(noData)} là où il n'y a pas de valeur.`;
  },
  pt: ({ legend, noData }, f) => {
    const main = ((): string => {
      switch (legend.kind) {
        case "entries":
          return `A legenda indica ${f.list(legend.labels.map(f.quote))}.`;
        case "ticks":
          return `A legenda é uma escala de cores marcada em ${
            f.list(legend.ticks)
          }.`;
        case "steps":
          return `A legenda é uma escala de cores em ${
            f.count(legend.steps.length)
          } escalões: ${
            f.list(legend.steps.map((s) => `de ${s.min} a ${s.max}`))
          }.`;
      }
    })();
    return noData === undefined
      ? main
      : `${main} Indica ${f.quote(noData)} onde não há valor.`;
  },
  th: ({ legend, noData }, f) => {
    const main = ((): string => {
      switch (legend.kind) {
        case "entries":
          return `คำอธิบายสัญลักษณ์แสดง ${f.list(legend.labels.map(f.quote))}`;
        case "ticks":
          return `คำอธิบายสัญลักษณ์เป็นแถบสีที่มีค่ากำกับ ${f.list(legend.ticks)}`;
        case "steps":
          return `คำอธิบายสัญลักษณ์เป็นแถบสี ${
            f.count(legend.steps.length)
          } ช่วง ได้แก่ ${
            f.list(legend.steps.map((s) => `${s.min} ถึง ${s.max}`))
          }`;
      }
    })();
    return noData === undefined
      ? main
      : `${main} และแสดง ${f.quote(noData)} ในที่ที่ไม่มีค่า`;
  },
};

////////////////////////////////////////////////////////////////////////////////
// Values, listed and summarised
////////////////////////////////////////////////////////////////////////////////

export const VALUE_LIST: Words<
  { lead: Lead; what: ListWhat; values: ValuePhrase[] }
> = {
  en: ({ lead, what, values }, f) => {
    const l = leadIn("en", lead, f);
    if (values.length === 0) {
      return sentence(
        "en",
        `${l}there is no value${forSeries("en", lead)}.`,
        f,
      );
    }
    const ps = phrases("en", values, f);
    switch (what) {
      case "values":
        return sentence(
          "en",
          `${l}the values${forSeries("en", lead)} are ${ps}.`,
          f,
        );
      case "totals":
        return sentence(
          "en",
          `${l}the stacks' totals${onSecondAxis("en", lead)} are ${ps}.`,
          f,
        );
      case "slices":
        return sentence("en", `${l}the slices are ${ps}.`, f);
      case "areas":
        return sentence(
          "en",
          `${l}the areas of the map have the values ${ps}.`,
          f,
        );
    }
  },
  fr: ({ lead, what, values }, f) => {
    const l = leadIn("fr", lead, f);
    if (values.length === 0) {
      return sentence(
        "fr",
        `${l}il n'y a aucune valeur${forSeries("fr", lead)}.`,
        f,
      );
    }
    const ps = phrases("fr", values, f);
    switch (what) {
      case "values":
        return sentence(
          "fr",
          `${l}les valeurs${forSeries("fr", lead)} sont ${ps}.`,
          f,
        );
      case "totals":
        return sentence(
          "fr",
          `${l}les totaux des piles${onSecondAxis("fr", lead)} sont ${ps}.`,
          f,
        );
      case "slices":
        return sentence("fr", `${l}les secteurs sont ${ps}.`, f);
      case "areas":
        return sentence(
          "fr",
          `${l}les zones de la carte ont les valeurs ${ps}.`,
          f,
        );
    }
  },
  pt: ({ lead, what, values }, f) => {
    const l = leadIn("pt", lead, f);
    if (values.length === 0) {
      return sentence(
        "pt",
        `${l}não há nenhum valor${forSeries("pt", lead)}.`,
        f,
      );
    }
    const ps = phrases("pt", values, f);
    switch (what) {
      case "values":
        return sentence(
          "pt",
          `${l}os valores${forSeries("pt", lead)} são ${ps}.`,
          f,
        );
      case "totals":
        return sentence(
          "pt",
          `${l}os totais das pilhas${onSecondAxis("pt", lead)} são ${ps}.`,
          f,
        );
      case "slices":
        return sentence("pt", `${l}as fatias são ${ps}.`, f);
      case "areas":
        return sentence("pt", `${l}as zonas do mapa têm os valores ${ps}.`, f);
    }
  },
  th: ({ lead, what, values }, f) => {
    const l = leadIn("th", lead, f);
    if (values.length === 0) {
      return sentence("th", `${l}ไม่มีค่า${forSeries("th", lead)}`, f);
    }
    const ps = phrases("th", values, f);
    switch (what) {
      case "values":
        return sentence("th", `${l}ค่า${forSeries("th", lead)}คือ ${ps}`, f);
      case "totals":
        return sentence(
          "th",
          `${l}ผลรวมของแต่ละกอง${onSecondAxis("th", lead)}คือ ${ps}`,
          f,
        );
      case "slices":
        return sentence("th", `${l}ส่วนของแผนภูมิวงกลมคือ ${ps}`, f);
      case "areas":
        return sentence("th", `${l}ค่าของพื้นที่บนแผนที่คือ ${ps}`, f);
    }
  },
};

export type Summary = {
  lead: Lead;
  what: ListWhat;
  count: number;
  top: ValuePhrase[];
  bottom: ValuePhrase[];
  median: string | undefined;
  range: { min: string; max: string } | undefined;
};

export const SUMMARY: Words<Summary> = {
  en: ({ lead, what, count, top, bottom, median, range }, f) => {
    const l = leadIn("en", lead, f);
    const n = f.count(count);
    const head = {
      values: `${l}there are ${n} values${forSeries("en", lead)}.`,
      totals: `${l}there are ${n} stack totals${onSecondAxis("en", lead)}.`,
      slices: `${l}there are ${n} slices.`,
      areas: `${l}${n} areas of the map have a value.`,
    }[what];
    const [hi, lo] = what === "slices"
      ? ["largest", "smallest"]
      : ["highest", "lowest"];
    return [
      sentence("en", head, f),
      `The ${hi} three are ${phrases("en", top, f)}.`,
      `The ${lo} three are ${phrases("en", bottom, f)}.`,
      ...(median === undefined ? [] : [
        `The median ${what === "totals" ? "total" : "value"} is ${median}.`,
      ]),
      ...(range === undefined
        ? []
        : [`They range from ${range.min} to ${range.max}.`]),
    ].join(" ");
  },
  fr: ({ lead, what, count, top, bottom, median, range }, f) => {
    const l = leadIn("fr", lead, f);
    const n = f.count(count);
    const head = {
      values: `${l}il y a ${n} valeurs${forSeries("fr", lead)}.`,
      totals: `${l}il y a ${n} totaux de piles${onSecondAxis("fr", lead)}.`,
      slices: `${l}il y a ${n} secteurs.`,
      areas: `${l}${n} zones de la carte ont une valeur.`,
    }[what];
    const [hi, lo] = {
      values: [
        "Les trois valeurs les plus élevées",
        "Les trois valeurs les plus basses",
      ],
      totals: [
        "Les trois totaux les plus élevés",
        "Les trois totaux les plus bas",
      ],
      slices: [
        "Les trois secteurs les plus grands",
        "Les trois secteurs les plus petits",
      ],
      areas: [
        "Les trois valeurs les plus élevées",
        "Les trois valeurs les plus basses",
      ],
    }[what];
    return [
      sentence("fr", head, f),
      `${hi} sont ${phrases("fr", top, f)}.`,
      `${lo} sont ${phrases("fr", bottom, f)}.`,
      ...(median === undefined ? [] : [
        `${
          what === "totals" ? "Le total médian" : "La valeur médiane"
        } est ${median}.`,
      ]),
      ...(range === undefined
        ? []
        : [`Les valeurs vont de ${range.min} à ${range.max}.`]),
    ].join(" ");
  },
  pt: ({ lead, what, count, top, bottom, median, range }, f) => {
    const l = leadIn("pt", lead, f);
    const n = f.count(count);
    const head = {
      values: `${l}há ${n} valores${forSeries("pt", lead)}.`,
      totals: `${l}há ${n} totais de pilhas${onSecondAxis("pt", lead)}.`,
      slices: `${l}há ${n} fatias.`,
      areas: `${l}${n} zonas do mapa têm um valor.`,
    }[what];
    const [hi, lo] = {
      values: ["Os três valores mais altos", "Os três valores mais baixos"],
      totals: ["Os três totais mais altos", "Os três totais mais baixos"],
      slices: ["As três fatias maiores", "As três fatias menores"],
      areas: ["Os três valores mais altos", "Os três valores mais baixos"],
    }[what];
    return [
      sentence("pt", head, f),
      `${hi} são ${phrases("pt", top, f)}.`,
      `${lo} são ${phrases("pt", bottom, f)}.`,
      ...(median === undefined ? [] : [
        `${
          what === "totals" ? "O total mediano" : "O valor mediano"
        } é ${median}.`,
      ]),
      ...(range === undefined
        ? []
        : [`Os valores vão de ${range.min} a ${range.max}.`]),
    ].join(" ");
  },
  th: ({ lead, what, count, top, bottom, median, range }, f) => {
    const l = leadIn("th", lead, f);
    const n = f.count(count);
    const head = {
      values: `${l}มี ${n} ค่า${forSeries("th", lead)}`,
      totals: `${l}มีผลรวม ${n} กอง${onSecondAxis("th", lead)}`,
      slices: `${l}มี ${n} ส่วน`,
      areas: `${l}พื้นที่บนแผนที่ ${n} แห่งมีค่า`,
    }[what];
    const [hi, lo] = {
      values: ["สามค่าที่สูงที่สุดคือ", "สามค่าที่ต่ำที่สุดคือ"],
      totals: ["ผลรวมสามกองที่สูงที่สุดคือ", "ผลรวมสามกองที่ต่ำที่สุดคือ"],
      slices: ["สามส่วนที่ใหญ่ที่สุดคือ", "สามส่วนที่เล็กที่สุดคือ"],
      areas: ["สามค่าที่สูงที่สุดคือ", "สามค่าที่ต่ำที่สุดคือ"],
    }[what];
    return [
      sentence("th", head, f),
      `${hi} ${phrases("th", top, f)}`,
      `${lo} ${phrases("th", bottom, f)}`,
      ...(median === undefined
        ? []
        : [`${what === "totals" ? "ผลรวมมัธยฐาน" : "ค่ามัธยฐาน"}คือ ${median}`]),
      ...(range === undefined
        ? []
        : [`ค่าอยู่ระหว่าง ${range.min} ถึง ${range.max}`]),
    ].join(" ");
  },
};

// An always-stated value of a summarised group, with its rank.
export const RANKED: Words<{ phrase: ValuePhrase }> = {
  en: ({ phrase }, f) =>
    `The value for ${f.name(phrase.name)} is ${phrase.value}${
      valueTail("en", phrase)
    }${phrase.rank === undefined ? "" : `, ${rankText("en", phrase.rank)}`}.`,
  fr: ({ phrase }, f) =>
    `La valeur pour ${f.name(phrase.name)} est ${phrase.value}${
      valueTail("fr", phrase)
    }${phrase.rank === undefined ? "" : `, ${rankText("fr", phrase.rank)}`}.`,
  pt: ({ phrase }, f) =>
    `O valor para ${f.name(phrase.name)} é ${phrase.value}${
      valueTail("pt", phrase)
    }${phrase.rank === undefined ? "" : `, ${rankText("pt", phrase.rank)}`}.`,
  th: ({ phrase }, f) =>
    `ค่าของ ${f.name(phrase.name)} คือ ${phrase.value}${valueTail("th", phrase)}${
      phrase.rank === undefined ? "" : ` ${rankText("th", phrase.rank)}`
    }`,
};

export const STACKED: Words<{ along: "categories" | "periods" }> = {
  en: ({ along }) =>
    `The bars of each ${
      along === "categories" ? "category" : "period"
    } are stacked.`,
  fr: ({ along }) =>
    `Les barres de chaque ${
      along === "categories" ? "catégorie" : "période"
    } sont empilées.`,
  pt: ({ along }) =>
    `As barras de cada ${
      along === "categories" ? "categoria" : "período"
    } estão empilhadas.`,
  th: ({ along }) =>
    `แท่งกราฟของแต่ละ${along === "categories" ? "หมวดหมู่" : "ช่วงเวลา"}ซ้อนกัน`,
};

export type AxisName = "value" | "second" | "horizontal" | "vertical";

const AXIS: L<Readonly<Record<AxisName, string>>> = {
  en: {
    value: "the value axis",
    second: "the second value axis",
    horizontal: "the horizontal axis",
    vertical: "the vertical axis",
  },
  fr: {
    value: "l'axe des valeurs",
    second: "le second axe des valeurs",
    horizontal: "l'axe horizontal",
    vertical: "l'axe vertical",
  },
  pt: {
    value: "o eixo dos valores",
    second: "o segundo eixo dos valores",
    horizontal: "o eixo horizontal",
    vertical: "o eixo vertical",
  },
  th: {
    value: "แกนค่า",
    second: "แกนค่าที่สอง",
    horizontal: "แกนนอน",
    vertical: "แกนตั้ง",
  },
};

export const AXIS_LABEL: Words<{ axis: AxisName; label: string }> = {
  en: ({ axis, label }, f) =>
    `${f.capital(AXIS.en[axis])} is labelled ${f.quote(label)}.`,
  fr: ({ axis, label }, f) =>
    `${f.capital(AXIS.fr[axis])} est intitulé ${f.quote(label)}.`,
  pt: ({ axis, label }, f) =>
    `${f.capital(AXIS.pt[axis])} tem o título ${f.quote(label)}.`,
  th: ({ axis, label }, f) => `${AXIS.th[axis]}มีชื่อว่า ${f.quote(label)}`,
};

export const SECOND_AXIS: Words<
  { label: string | undefined; series: string[] }
> = {
  en: ({ label, series }, f) =>
    `A second value axis${
      label === undefined ? "" : `, labelled ${f.quote(label)},`
    } measures ${f.list(series)}.`,
  fr: ({ label, series }, f) =>
    `Un second axe des valeurs${
      label === undefined ? "" : `, intitulé ${f.quote(label)},`
    } mesure ${f.list(series)}.`,
  pt: ({ label, series }, f) =>
    `Um segundo eixo dos valores${
      label === undefined ? "" : `, com o título ${f.quote(label)},`
    } mede ${f.list(series)}.`,
  th: ({ label, series }, f) =>
    `แกนค่าที่สอง${label === undefined ? "" : ` ชื่อ ${f.quote(label)}`} ใช้วัด ${
      f.list(series)
    }`,
};

function whereText(language: Language, where: Where, f: Format): string {
  switch (where.kind) {
    case "one":
      return "";
    case "every":
      return {
        en: " in every chart",
        fr: " dans chaque graphique",
        pt: " em cada gráfico",
        th: " ในทุกแผนภูมิ",
      }[language];
    case "charts": {
      const labels = f.list(where.labels);
      const several = where.labels.length > 1;
      return {
        en: ` in the chart${several ? "s" : ""} for ${labels}`,
        fr: ` dans ${
          several ? "les graphiques" : "le graphique"
        } pour ${labels}`,
        pt: ` ${several ? "nos gráficos" : "no gráfico"} para ${labels}`,
        th: ` ในแผนภูมิของ ${labels}`,
      }[language];
    }
  }
}

export const REFERENCE_LINE: Words<
  { value: string; label: string | undefined; axis: AxisName; where: Where }
> = {
  en: ({ value, label, axis, where }, f) =>
    `A reference line marks ${value} on ${AXIS.en[axis]}${
      label === undefined ? "" : `, labelled ${f.quote(label)}`
    }${whereText("en", where, f)}.`,
  fr: ({ value, label, axis, where }, f) =>
    `Une ligne de référence marque ${value} sur ${AXIS.fr[axis]}${
      label === undefined ? "" : `, avec le libellé ${f.quote(label)}`
    }${whereText("fr", where, f)}.`,
  pt: ({ value, label, axis, where }, f) =>
    `Uma linha de referência marca ${value} n${AXIS.pt[axis]}${
      label === undefined ? "" : `, com o rótulo ${f.quote(label)}`
    }${whereText("pt", where, f)}.`,
  th: ({ value, label, axis, where }, f) =>
    `เส้นอ้างอิงอยู่ที่ ${value} บน${AXIS.th[axis]}${
      label === undefined ? "" : ` ชื่อ ${f.quote(label)}`
    }${whereText("th", where, f)}`,
};

export const NOTE: Words<{ text: string; where: Where }> = {
  en: ({ text, where }, f) => {
    const q = f.quote(text);
    switch (where.kind) {
      case "one":
        return `The chart holds the note ${q}.`;
      case "every":
        return `Every chart holds the note ${q}.`;
      case "charts":
        return where.labels.length === 1
          ? `The chart for ${where.labels[0]} holds the note ${q}.`
          : `The charts for ${f.list(where.labels)} hold the note ${q}.`;
    }
  },
  fr: ({ text, where }, f) => {
    const q = f.quote(text);
    switch (where.kind) {
      case "one":
        return `Le graphique porte la note ${q}.`;
      case "every":
        return `Chaque graphique porte la note ${q}.`;
      case "charts":
        return where.labels.length === 1
          ? `Le graphique pour ${where.labels[0]} porte la note ${q}.`
          : `Les graphiques pour ${f.list(where.labels)} portent la note ${q}.`;
    }
  },
  pt: ({ text, where }, f) => {
    const q = f.quote(text);
    switch (where.kind) {
      case "one":
        return `O gráfico tem a nota ${q}.`;
      case "every":
        return `Cada gráfico tem a nota ${q}.`;
      case "charts":
        return where.labels.length === 1
          ? `O gráfico para ${where.labels[0]} tem a nota ${q}.`
          : `Os gráficos para ${f.list(where.labels)} têm a nota ${q}.`;
    }
  },
  th: ({ text, where }, f) => {
    const q = f.quote(text);
    switch (where.kind) {
      case "one":
        return `แผนภูมินี้มีหมายเหตุว่า ${q}`;
      case "every":
        return `ทุกแผนภูมิมีหมายเหตุว่า ${q}`;
      case "charts":
        return `แผนภูมิของ ${f.list(where.labels)} มีหมายเหตุว่า ${q}`;
    }
  },
};

////////////////////////////////////////////////////////////////////////////////
// A chart over time
////////////////////////////////////////////////////////////////////////////////

// A period axis under the Ethiopian calendar names its months in it, which a
// reader numbers only when told the calendar. Fiscal values are stated as
// fiscal quarters or fiscal years, since a reader told only of quarters or
// years would read them as calendar ones.
export const TIME_SPAN: Words<{ first: Period; last: Period }> = {
  en: ({ first, last }, f) =>
    `It shows the data ${byPeriod("en", first)}${
      first.ethiopian ? " of the Ethiopian calendar" : ""
    }, from ${f.name(periodName(first))} to ${f.name(periodName(last))}.`,
  fr: ({ first, last }, f) =>
    `Il présente les données ${byPeriod("fr", first)}${
      first.ethiopian ? " du calendrier éthiopien" : ""
    }, de ${f.name(periodName(first))} à ${f.name(periodName(last))}.`,
  pt: ({ first, last }, f) =>
    `Apresenta os dados ${byPeriod("pt", first)}${
      first.ethiopian ? " do calendário etíope" : ""
    }, de ${f.name(periodName(first))} a ${f.name(periodName(last))}.`,
  th: ({ first, last }, f) =>
    `แสดงข้อมูล${byPeriod("th", first)}${
      first.ethiopian ? "ตามปฏิทินเอธิโอเปีย" : ""
    } ตั้งแต่ ${f.name(periodName(first))} ถึง ${f.name(periodName(last))}`,
};

export const NO_VALUE_IN: Words<{ lead: Lead; periods: TranslatableString[] }> =
  {
    en: ({ lead, periods }, f) =>
      sentence(
        "en",
        `${leadIn("en", lead, f)}there is no value${forSeries("en", lead)} in ${
          f.list(periods.map(f.name))
        }.`,
        f,
      ),
    fr: ({ lead, periods }, f) =>
      sentence(
        "fr",
        `${leadIn("fr", lead, f)}il n'y a aucune valeur${
          forSeries("fr", lead)
        } en ${f.list(periods.map(f.name))}.`,
        f,
      ),
    pt: ({ lead, periods }, f) =>
      sentence(
        "pt",
        `${leadIn("pt", lead, f)}não há nenhum valor${
          forSeries("pt", lead)
        } em ${f.list(periods.map(f.name))}.`,
        f,
      ),
    th: ({ lead, periods }, f) =>
      sentence(
        "th",
        `${leadIn("th", lead, f)}ไม่มีค่า${forSeries("th", lead)}ใน ${
          f.list(periods.map(f.name))
        }`,
        f,
      ),
  };

export type AtPeriod = { value: string; period: TranslatableString };

export const RUN_SUMMARY: Words<
  {
    lead: Lead;
    first: AtPeriod;
    last: AtPeriod;
    highest: AtPeriod;
    lowest: AtPeriod;
    noValue: number;
  }
> = {
  en: ({ lead, first, last, highest, lowest, noValue }, f) =>
    [
      sentence(
        "en",
        `${leadIn("en", lead, f)}the first value${
          forSeries("en", lead)
        } is ${first.value}, in ${
          f.name(first.period)
        }, and the last is ${last.value}, in ${f.name(last.period)}.`,
        f,
      ),
      `The highest is ${highest.value}, in ${
        f.name(highest.period)
      }, and the lowest is ${lowest.value}, in ${f.name(lowest.period)}.`,
      ...(noValue === 0 ? [] : [
        noValue === 1
          ? "1 period has no value."
          : `${f.count(noValue)} periods have no value.`,
      ]),
    ].join(" "),
  fr: ({ lead, first, last, highest, lowest, noValue }, f) =>
    [
      sentence(
        "fr",
        `${leadIn("fr", lead, f)}la première valeur${
          forSeries("fr", lead)
        } est ${first.value}, en ${
          f.name(first.period)
        }, et la dernière ${last.value}, en ${f.name(last.period)}.`,
        f,
      ),
      `La plus élevée est ${highest.value}, en ${
        f.name(highest.period)
      }, et la plus basse ${lowest.value}, en ${f.name(lowest.period)}.`,
      ...(noValue === 0 ? [] : [
        noValue === 1
          ? "1 période n'a aucune valeur."
          : `${f.count(noValue)} périodes n'ont aucune valeur.`,
      ]),
    ].join(" "),
  pt: ({ lead, first, last, highest, lowest, noValue }, f) =>
    [
      sentence(
        "pt",
        `${leadIn("pt", lead, f)}o primeiro valor${
          forSeries("pt", lead)
        } é ${first.value}, em ${
          f.name(first.period)
        }, e o último ${last.value}, em ${f.name(last.period)}.`,
        f,
      ),
      `O mais alto é ${highest.value}, em ${
        f.name(highest.period)
      }, e o mais baixo ${lowest.value}, em ${f.name(lowest.period)}.`,
      ...(noValue === 0 ? [] : [
        noValue === 1
          ? "1 período não tem valor."
          : `${f.count(noValue)} períodos não têm valor.`,
      ]),
    ].join(" "),
  th: ({ lead, first, last, highest, lowest, noValue }, f) =>
    [
      sentence(
        "th",
        `${leadIn("th", lead, f)}ค่าแรก${
          forSeries("th", lead)
        }คือ ${first.value} ใน ${
          f.name(first.period)
        } และค่าสุดท้ายคือ ${last.value} ใน ${f.name(last.period)}`,
        f,
      ),
      `ค่าสูงสุดคือ ${highest.value} ใน ${
        f.name(highest.period)
      } และค่าต่ำสุดคือ ${lowest.value} ใน ${f.name(lowest.period)}`,
      ...(noValue === 0 ? [] : [`มี ${f.count(noValue)} ช่วงเวลาที่ไม่มีค่า`]),
    ].join(" "),
};

////////////////////////////////////////////////////////////////////////////////
// A scatter plot
////////////////////////////////////////////////////////////////////////////////

function pointText(language: Language, p: PointPhrase): string {
  const at = {
    en: `${p.x} across and ${p.y} up`,
    fr: `${p.x} à l'horizontale et ${p.y} à la verticale`,
    pt: `${p.x} na horizontal e ${p.y} na vertical`,
    th: `แนวนอน ${p.x} แนวตั้ง ${p.y}`,
  }[language];
  const colon = language === "fr" ? " : " : ": ";
  const named = p.name === "" ? at : `${p.name}${colon}${at}`;
  if (p.rank === undefined) {
    return named;
  }
  const { across, up, of } = p.rank;
  const rank = {
    en: `, ranking ${ordinalOf("en", across)} across and ${
      ordinalOf("en", up)
    } up of ${of}`,
    fr: `, au ${ordinalOf("fr", across)} rang à l'horizontale et au ${
      ordinalOf("fr", up)
    } à la verticale sur ${of}`,
    pt:
      `, na ${across}.ª posição na horizontal e na ${up}.ª na vertical de ${of}`,
    th: ` อยู่${ordinalOf("th", across)}ตามแนวนอนและ${
      ordinalOf("th", up)
    }ตามแนวตั้งจาก ${of} จุด`,
  }[language];
  return `${named}${rank}`;
}

export const POINT_LIST: Words<{ lead: Lead; points: PointPhrase[] }> = {
  en: ({ lead, points }, f) =>
    sentence(
      "en",
      `${leadIn("en", lead, f)}the points${forSeries("en", lead)} are ${
        joinPhrases("en", points.map((p) => pointText("en", p)))
      }.`,
      f,
    ),
  fr: ({ lead, points }, f) =>
    sentence(
      "fr",
      `${leadIn("fr", lead, f)}les points${forSeries("fr", lead)} sont ${
        joinPhrases("fr", points.map((p) => pointText("fr", p)))
      }.`,
      f,
    ),
  pt: ({ lead, points }, f) =>
    sentence(
      "pt",
      `${leadIn("pt", lead, f)}os pontos${forSeries("pt", lead)} são ${
        joinPhrases("pt", points.map((p) => pointText("pt", p)))
      }.`,
      f,
    ),
  th: ({ lead, points }, f) =>
    sentence(
      "th",
      `${leadIn("th", lead, f)}จุด${forSeries("th", lead)}คือ ${
        joinPhrases("th", points.map((p) => pointText("th", p)))
      }`,
      f,
    ),
};

export type AxisEnds = {
  min: { value: string; name: string };
  max: { value: string; name: string };
};

function endsText(language: Language, ends: AxisEnds): string {
  const { min, max } = ends;
  return {
    en: `${min.value} (${min.name}) to ${max.value} (${max.name})`,
    fr: `${min.value} (${min.name}) à ${max.value} (${max.name})`,
    pt: `${min.value} (${min.name}) a ${max.value} (${max.name})`,
    th: `${min.value} (${min.name}) ถึง ${max.value} (${max.name})`,
  }[language];
}

const ACROSS_AND_UP: Words<{ across: AxisEnds; up: AxisEnds }> = {
  en: ({ across, up }) =>
    `Across, they run from ${endsText("en", across)}, and up, from ${
      endsText("en", up)
    }.`,
  fr: ({ across, up }) =>
    `À l'horizontale, ils vont de ${
      endsText("fr", across)
    }, et à la verticale, de ${endsText("fr", up)}.`,
  pt: ({ across, up }) =>
    `Na horizontal, vão de ${endsText("pt", across)} e, na vertical, de ${
      endsText("pt", up)
    }.`,
  th: ({ across, up }) =>
    `แนวนอนอยู่ระหว่าง ${endsText("th", across)} และแนวตั้งอยู่ระหว่าง ${
      endsText("th", up)
    }`,
};

export const POINT_SUMMARY: Words<
  { lead: Lead; count: number; across: AxisEnds; up: AxisEnds }
> = {
  en: ({ lead, count, across, up }, f) =>
    `${
      sentence(
        "en",
        `${leadIn("en", lead, f)}there are ${f.count(count)} points${
          forSeries("en", lead)
        }.`,
        f,
      )
    } ${ACROSS_AND_UP.en({ across, up }, f)}`,
  fr: ({ lead, count, across, up }, f) =>
    `${
      sentence(
        "fr",
        `${leadIn("fr", lead, f)}il y a ${f.count(count)} points${
          forSeries("fr", lead)
        }.`,
        f,
      )
    } ${ACROSS_AND_UP.fr({ across, up }, f)}`,
  pt: ({ lead, count, across, up }, f) =>
    `${
      sentence(
        "pt",
        `${leadIn("pt", lead, f)}há ${f.count(count)} pontos${
          forSeries("pt", lead)
        }.`,
        f,
      )
    } ${ACROSS_AND_UP.pt({ across, up }, f)}`,
  th: ({ lead, count, across, up }, f) =>
    `${
      sentence(
        "th",
        `${leadIn("th", lead, f)}มี ${f.count(count)} จุด${
          forSeries("th", lead)
        }`,
        f,
      )
    } ${ACROSS_AND_UP.th({ across, up }, f)}`,
};

export const POINT_STATED: Words<{ point: PointPhrase }> = {
  en: ({ point }) => `The point ${pointText("en", point)}.`,
  fr: ({ point }) => `Le point ${pointText("fr", point)}.`,
  pt: ({ point }) => `O ponto ${pointText("pt", point)}.`,
  th: ({ point }) => `จุด ${pointText("th", point)}`,
};

////////////////////////////////////////////////////////////////////////////////
// A pie chart and a map
////////////////////////////////////////////////////////////////////////////////

export const PIE_TOTAL: Words<{ total: string }> = {
  en: ({ total }) => `Each pie's total is set at ${total}.`,
  fr: ({ total }) => `Le total de chaque camembert est fixé à ${total}.`,
  pt: ({ total }) =>
    `O total de cada gráfico circular está fixado em ${total}.`,
  th: ({ total }) => `ผลรวมของแผนภูมิวงกลมแต่ละอันกำหนดไว้ที่ ${total}`,
};

export const GROUPED_SLICE: Words<{ label: string }> = {
  en: ({ label }, f) =>
    `The slice ${f.quote(label)} groups the smaller slices.`,
  fr: ({ label }, f) =>
    `Le secteur ${f.quote(label)} regroupe les secteurs plus petits.`,
  pt: ({ label }, f) =>
    `A fatia ${f.quote(label)} agrupa as fatias mais pequenas.`,
  th: ({ label }, f) => `ส่วน ${f.quote(label)} รวมส่วนที่เล็กกว่าไว้ด้วยกัน`,
};

export const NO_VALUE_AREAS: Words<{ lead: Lead; count: number }> = {
  en: ({ lead, count }, f) =>
    sentence(
      "en",
      `${leadIn("en", lead, f)}${f.count(count)} ${
        count === 1 ? "area of the map has" : "areas of the map have"
      } no value.`,
      f,
    ),
  fr: ({ lead, count }, f) =>
    sentence(
      "fr",
      `${leadIn("fr", lead, f)}${f.count(count)} ${
        count === 1 ? "zone de la carte n'a" : "zones de la carte n'ont"
      } aucune valeur.`,
      f,
    ),
  pt: ({ lead, count }, f) =>
    sentence(
      "pt",
      `${leadIn("pt", lead, f)}${f.count(count)} ${
        count === 1 ? "zona do mapa não tem" : "zonas do mapa não têm"
      } valor.`,
      f,
    ),
  th: ({ lead, count }, f) =>
    sentence(
      "th",
      `${leadIn("th", lead, f)}พื้นที่บนแผนที่ ${f.count(count)} แห่งไม่มีค่า`,
      f,
    ),
};

////////////////////////////////////////////////////////////////////////////////
// A table
////////////////////////////////////////////////////////////////////////////////

// A table's columns or rows: the column of the data they stand for, and the
// one their groups stand for, where they have groups. Their headers are
// listed under their groups where any group has a header the table draws.
export type TableSide = {
  side: "columns" | "rows";
  count: number;
  name: string | undefined;
  groupName: string | undefined;
  headers:
    | { kind: "none" }
    | { kind: "listed"; headers: string[] }
    | {
      kind: "grouped";
      groups: { label: string | undefined; headers: string[] }[];
    }
    | { kind: "summarised"; first: string[]; last: string[] };
};

// A side's groups where its headers are not listed under them, each by its
// header.
export type TableSideGroups = {
  side: "columns" | "rows";
  groupName: string | undefined;
  count: number;
  labels: MemberList;
};

// A header whose label is blank draws no text.
function hasText(label: string | undefined): label is string {
  return label !== undefined && label.trim() !== "";
}

function headerText(
  language: Language,
  side: "columns" | "rows",
  label: string,
): string {
  if (hasText(label)) {
    return label;
  }
  const one = MEMBER_NOUNS[language][side][0];
  return {
    en: `a ${one} with no name`,
    fr: `une ${one} sans nom`,
    pt: `uma ${one} sem nome`,
    th: `${one}ที่ไม่มีชื่อ`,
  }[language];
}

function headersText(
  language: Language,
  side: "columns" | "rows",
  labels: readonly string[],
  f: Format,
): string {
  return f.list(labels.map((l) => headerText(language, side, l)));
}

function groupText(language: Language, label: string | undefined): string {
  return hasText(label) ? label : {
    en: "one with no name",
    fr: "un sans nom",
    pt: "um sem nome",
    th: "กลุ่มที่ไม่มีชื่อ",
  }[language];
}

function sideHead(language: Language, side: TableSide, f: Format): string {
  const { count, name, groupName, headers } = side;
  const [one, many] = MEMBER_NOUNS[language][side.side];
  const noun = count === 1 ? one : many;
  const n = f.count(count);
  const nGroups = headers.kind === "grouped" ? headers.groups.length : 0;
  const g = f.count(nGroups);
  const q = groupName === undefined ? undefined : f.quote(groupName);
  switch (language) {
    case "en":
      return `The table has ${n} ${noun}${
        name === undefined ? "" : `, one for each ${f.quote(name)}`
      }${
        nGroups === 0
          ? ""
          : `, in ${nGroups === 1 ? "one group" : `${g} groups`}${
            q === undefined ? "" : ` by ${q}`
          }`
      }`;
    case "fr":
      return `Le tableau a ${n} ${noun}${
        name === undefined ? "" : `, une pour chaque ${f.quote(name)}`
      }${
        nGroups === 0
          ? ""
          : `, en ${nGroups === 1 ? "un seul groupe" : `${g} groupes`}${
            q === undefined ? "" : ` par ${q}`
          }`
      }`;
    case "pt":
      return `A tabela tem ${n} ${noun}${
        name === undefined ? "" : `, uma para cada ${f.quote(name)}`
      }${
        nGroups === 0
          ? ""
          : `, ${nGroups === 1 ? "num só grupo" : `em ${g} grupos`}${
            q === undefined ? "" : ` por ${q}`
          }`
      }`;
    case "th":
      return `ตารางมี ${n} ${one}${
        name === undefined ? "" : ` ตาม ${f.quote(name)}`
      }${
        nGroups === 0
          ? ""
          : ` ${nGroups === 1 ? "ในกลุ่มเดียว" : `ใน ${g} กลุ่ม`}${
            q === undefined ? "" : `ตาม ${q}`
          }`
      }`;
  }
}

function groupsText(
  language: Language,
  side: "columns" | "rows",
  groups: { label: string | undefined; headers: string[] }[],
  f: Format,
): string {
  const holding = { en: "holding", fr: "avec", pt: "com", th: "มี" }[language];
  return joinPhrases(
    language,
    groups.map((g) =>
      `${groupText(language, g.label)}${
        language === "th" ? "" : ","
      } ${holding} ${headersText(language, side, g.headers, f)}`
    ),
  );
}

export const TABLE_SIDE: Words<TableSide> = {
  en: (side, f) => {
    const head = sideHead("en", side, f);
    const { headers } = side;
    switch (headers.kind) {
      case "none":
        return `${head}.`;
      case "listed":
        return `${head}: ${headersText("en", side.side, headers.headers, f)}.`;
      case "grouped":
        return `${head}: ${groupsText("en", side.side, headers.groups, f)}.`;
      case "summarised":
        return `${head}; the first three are ${
          headersText("en", side.side, headers.first, f)
        }, and the last three ${
          headersText("en", side.side, headers.last, f)
        }.`;
    }
  },
  fr: (side, f) => {
    const head = sideHead("fr", side, f);
    const { headers } = side;
    switch (headers.kind) {
      case "none":
        return `${head}.`;
      case "listed":
        return `${head} : ${headersText("fr", side.side, headers.headers, f)}.`;
      case "grouped":
        return `${head} : ${groupsText("fr", side.side, headers.groups, f)}.`;
      case "summarised":
        return `${head} ; les trois premières sont ${
          headersText("fr", side.side, headers.first, f)
        }, et les trois dernières ${
          headersText("fr", side.side, headers.last, f)
        }.`;
    }
  },
  pt: (side, f) => {
    const head = sideHead("pt", side, f);
    const { headers } = side;
    switch (headers.kind) {
      case "none":
        return `${head}.`;
      case "listed":
        return `${head}: ${headersText("pt", side.side, headers.headers, f)}.`;
      case "grouped":
        return `${head}: ${groupsText("pt", side.side, headers.groups, f)}.`;
      case "summarised":
        return `${head}; as três primeiras são ${
          headersText("pt", side.side, headers.first, f)
        }, e as três últimas ${headersText("pt", side.side, headers.last, f)}.`;
    }
  },
  th: (side, f) => {
    const head = sideHead("th", side, f);
    const { headers } = side;
    switch (headers.kind) {
      case "none":
        return head;
      case "listed":
        return `${head} ได้แก่ ${
          headersText("th", side.side, headers.headers, f)
        }`;
      case "grouped":
        return `${head} ได้แก่ ${groupsText("th", side.side, headers.groups, f)}`;
      case "summarised":
        return `${head} สามรายการแรกคือ ${
          headersText("th", side.side, headers.first, f)
        } และสามรายการสุดท้ายคือ ${headersText("th", side.side, headers.last, f)}`;
    }
  },
};

export const TABLE_SIDE_GROUPS: Words<TableSideGroups> = {
  en: ({ side, groupName, count, labels }, f) => {
    const many = MEMBER_NOUNS.en[side][1];
    const by = groupName === undefined ? "" : ` by ${f.quote(groupName)}`;
    const head = count === 1
      ? `All its ${many} are in one group${by}`
      : `Its ${many} are in ${f.count(count)} groups${by}`;
    const text = (l: string[]) => f.list(l.map((g) => groupText("en", g)));
    return labels.kind === "listed"
      ? `${head}: ${text(labels.labels)}.`
      : `${head}; the first three are ${
        text(labels.first)
      }, and the last three ${text(labels.last)}.`;
  },
  fr: ({ side, groupName, count, labels }, f) => {
    const many = MEMBER_NOUNS.fr[side][1];
    const by = groupName === undefined ? "" : ` par ${f.quote(groupName)}`;
    const head = count === 1
      ? `Toutes ses ${many} sont dans un seul groupe${by}`
      : `Ses ${many} sont réparties en ${f.count(count)} groupes${by}`;
    const text = (l: string[]) => f.list(l.map((g) => groupText("fr", g)));
    return labels.kind === "listed"
      ? `${head} : ${text(labels.labels)}.`
      : `${head} ; les trois premiers sont ${
        text(labels.first)
      }, et les trois derniers ${text(labels.last)}.`;
  },
  pt: ({ side, groupName, count, labels }, f) => {
    const many = MEMBER_NOUNS.pt[side][1];
    const by = groupName === undefined ? "" : ` por ${f.quote(groupName)}`;
    const head = count === 1
      ? `Todas as suas ${many} estão num só grupo${by}`
      : `As suas ${many} estão divididas em ${f.count(count)} grupos${by}`;
    const text = (l: string[]) => f.list(l.map((g) => groupText("pt", g)));
    return labels.kind === "listed"
      ? `${head}: ${text(labels.labels)}.`
      : `${head}; os três primeiros são ${
        text(labels.first)
      }, e os três últimos ${text(labels.last)}.`;
  },
  th: ({ side, groupName, count, labels }, f) => {
    const many = MEMBER_NOUNS.th[side][1];
    const by = groupName === undefined ? "" : `ตาม ${f.quote(groupName)}`;
    const head = count === 1
      ? `${many}ทั้งหมดอยู่ในกลุ่มเดียว${by}`
      : `${many}แบ่งเป็น ${f.count(count)} กลุ่ม${by}`;
    const text = (l: string[]) => f.list(l.map((g) => groupText("th", g)));
    return labels.kind === "listed"
      ? `${head} ได้แก่ ${text(labels.labels)}`
      : `${head} สามกลุ่มแรกคือ ${text(labels.first)} และสามกลุ่มสุดท้ายคือ ${
        text(labels.last)
      }`;
  },
};

// A table cell: its value as the table writes it, or none where the table's
// rows hold no value for it.
export type CellPhrase = ValuePhrase | {
  name: TranslatableString;
  value: undefined;
};

const NO_VALUE: L<string> = {
  en: "no value",
  fr: "aucune valeur",
  pt: "sem valor",
  th: "ไม่มีค่า",
};

function cellsText(
  language: Language,
  cells: readonly CellPhrase[],
  f: Format,
): string {
  return joinPhrases(
    language,
    cells.map((c) =>
      c.value === undefined
        ? named(language, f.name(c.name), NO_VALUE[language])
        : phraseText(language, c, f)
    ),
  );
}

export const TABLE_ROW: Words<
  { row: string | undefined; group: string | undefined; cells: CellPhrase[] }
> = {
  en: ({ row, group, cells }, f) =>
    row === undefined
      ? `The cells are ${cellsText("en", cells, f)}.`
      : `The row ${hasText(row) ? row : "with no name"}${
        hasText(group) ? ` in ${group}` : ""
      } holds ${cellsText("en", cells, f)}.`,
  fr: ({ row, group, cells }, f) =>
    row === undefined
      ? `Les cellules sont ${cellsText("fr", cells, f)}.`
      : `La ligne ${hasText(row) ? row : "sans nom"}${
        hasText(group) ? ` du groupe ${group}` : ""
      } contient ${cellsText("fr", cells, f)}.`,
  pt: ({ row, group, cells }, f) =>
    row === undefined
      ? `As células são ${cellsText("pt", cells, f)}.`
      : `A linha ${hasText(row) ? row : "sem nome"}${
        hasText(group) ? ` do grupo ${group}` : ""
      } contém ${cellsText("pt", cells, f)}.`,
  th: ({ row, group, cells }, f) =>
    row === undefined
      ? `เซลล์คือ ${cellsText("th", cells, f)}`
      : `${hasText(row) ? `แถว ${row}` : "แถวที่ไม่มีชื่อ"}${
        hasText(group) ? ` ในกลุ่ม ${group}` : ""
      } มี ${cellsText("th", cells, f)}`,
};

////////////////////////////////////////////////////////////////////////////////
// A diagram
////////////////////////////////////////////////////////////////////////////////

export type BoxStatement = { title: string; texts: string[] };

export const BOXES: Words<{ boxes: BoxStatement[] }> = {
  en: ({ boxes }, f) =>
    `The diagram has ${f.count(boxes.length)} ${
      boxes.length === 1 ? "box" : "boxes"
    }: ${
      joinPhrases(
        "en",
        boxes.map((b) =>
          b.texts.length === 0
            ? f.quote(b.title)
            : `${f.quote(b.title)}, with ${
              f.list(b.texts.map(f.quote))
            } also written in it`
        ),
      )
    }.`,
  fr: ({ boxes }, f) =>
    `Le diagramme a ${f.count(boxes.length)} ${
      boxes.length === 1 ? "cadre" : "cadres"
    } : ${
      joinPhrases(
        "fr",
        boxes.map((b) =>
          b.texts.length === 0
            ? f.quote(b.title)
            : `${f.quote(b.title)}, qui porte aussi ${
              f.list(b.texts.map(f.quote))
            }`
        ),
      )
    }.`,
  pt: ({ boxes }, f) =>
    `O diagrama tem ${f.count(boxes.length)} ${
      boxes.length === 1 ? "caixa" : "caixas"
    }: ${
      joinPhrases(
        "pt",
        boxes.map((b) =>
          b.texts.length === 0
            ? f.quote(b.title)
            : `${f.quote(b.title)}, que também tem ${
              f.list(b.texts.map(f.quote))
            }`
        ),
      )
    }.`,
  th: ({ boxes }, f) =>
    `แผนภาพมี ${f.count(boxes.length)} กล่อง ได้แก่ ${
      joinPhrases(
        "th",
        boxes.map((b) =>
          b.texts.length === 0
            ? f.quote(b.title)
            : `${f.quote(b.title)} ซึ่งมีข้อความ ${
              f.list(b.texts.map(f.quote))
            } ด้วย`
        ),
      )
    }`,
};

export type LineStatement = {
  from: string;
  to: string;
  label: string | undefined;
};

export const LINES: Words<{ lines: LineStatement[] }> = {
  en: ({ lines }, f) =>
    `${f.count(lines.length)} ${
      lines.length === 1 ? "line joins" : "lines join"
    } the boxes: ${
      joinPhrases(
        "en",
        lines.map((l) =>
          `${f.quote(l.from)} to ${f.quote(l.to)}${
            l.label === undefined ? "" : `, labelled ${f.quote(l.label)}`
          }`
        ),
      )
    }.`,
  fr: ({ lines }, f) =>
    `${f.count(lines.length)} ${
      lines.length === 1 ? "trait relie" : "traits relient"
    } les cadres : ${
      joinPhrases(
        "fr",
        lines.map((l) =>
          `${f.quote(l.from)} à ${f.quote(l.to)}${
            l.label === undefined ? "" : `, avec le libellé ${f.quote(l.label)}`
          }`
        ),
      )
    }.`,
  pt: ({ lines }, f) =>
    `${f.count(lines.length)} ${
      lines.length === 1 ? "linha liga" : "linhas ligam"
    } as caixas: ${
      joinPhrases(
        "pt",
        lines.map((l) =>
          `${f.quote(l.from)} a ${f.quote(l.to)}${
            l.label === undefined ? "" : `, com o rótulo ${f.quote(l.label)}`
          }`
        ),
      )
    }.`,
  th: ({ lines }, f) =>
    `มีเส้น ${f.count(lines.length)} เส้นเชื่อมกล่อง ได้แก่ ${
      joinPhrases(
        "th",
        lines.map((l) =>
          `${f.quote(l.from)} ไปยัง ${f.quote(l.to)}${
            l.label === undefined ? "" : ` ชื่อ ${f.quote(l.label)}`
          }`
        ),
      )
    }`,
};

export type HolderStatement = {
  label: string | undefined;
  boxes: string[];
  parent: string | undefined;
};

export const BANDS: Words<{ bands: HolderStatement[] }> = {
  en: ({ bands }, f) =>
    `The boxes are arranged in ${f.count(bands.length)} ${
      bands.length === 1 ? "band" : "bands"
    }: ${
      joinPhrases(
        "en",
        bands.map((b) =>
          `${
            b.label === undefined ? "one without a label" : f.quote(b.label)
          }, holding ${f.list(b.boxes.map(f.quote))}`
        ),
      )
    }.`,
  fr: ({ bands }, f) =>
    `Les cadres sont disposés en ${f.count(bands.length)} ${
      bands.length === 1 ? "bande" : "bandes"
    } : ${
      joinPhrases(
        "fr",
        bands.map((b) =>
          `${
            b.label === undefined ? "une sans libellé" : f.quote(b.label)
          }, avec ${f.list(b.boxes.map(f.quote))}`
        ),
      )
    }.`,
  pt: ({ bands }, f) =>
    `As caixas estão dispostas em ${f.count(bands.length)} ${
      bands.length === 1 ? "faixa" : "faixas"
    }: ${
      joinPhrases(
        "pt",
        bands.map((b) =>
          `${
            b.label === undefined ? "uma sem rótulo" : f.quote(b.label)
          }, com ${f.list(b.boxes.map(f.quote))}`
        ),
      )
    }.`,
  th: ({ bands }, f) =>
    `กล่องจัดอยู่ใน ${f.count(bands.length)} แถบ ได้แก่ ${
      joinPhrases(
        "th",
        bands.map((b) =>
          `${b.label === undefined ? "แถบที่ไม่มีชื่อ" : f.quote(b.label)} มี ${
            f.list(b.boxes.map(f.quote))
          }`
        ),
      )
    }`,
};

export const GROUP: Words<HolderStatement> = {
  en: ({ label, boxes, parent }, f) =>
    `${
      label === undefined
        ? "A group without a label"
        : `The group ${f.quote(label)}`
    }${
      parent === undefined ? "" : `, inside the group ${f.quote(parent)},`
    } holds ${f.list(boxes.map(f.quote))}.`,
  fr: ({ label, boxes, parent }, f) =>
    `${
      label === undefined
        ? "Un groupe sans libellé"
        : `Le groupe ${f.quote(label)}`
    }${
      parent === undefined ? "" : `, dans le groupe ${f.quote(parent)},`
    } contient ${f.list(boxes.map(f.quote))}.`,
  pt: ({ label, boxes, parent }, f) =>
    `${
      label === undefined ? "Um grupo sem rótulo" : `O grupo ${f.quote(label)}`
    }${
      parent === undefined ? "" : `, dentro do grupo ${f.quote(parent)},`
    } contém ${f.list(boxes.map(f.quote))}.`,
  th: ({ label, boxes, parent }, f) =>
    `${label === undefined ? "กลุ่มที่ไม่มีชื่อ" : `กลุ่ม ${f.quote(label)}`}${
      parent === undefined ? "" : ` ซึ่งอยู่ในกลุ่ม ${f.quote(parent)}`
    } ประกอบด้วย ${f.list(boxes.map(f.quote))}`,
};

// A diagram laid out left to right draws a column as a row.
export type DiagramTextAt =
  | { kind: "beside"; box: string }
  | { kind: "head"; across: "column" | "row"; boxes: string[] };

export const DIAGRAM_TEXT: Words<{ text: string; at: DiagramTextAt }> = {
  en: ({ text, at }, f) => {
    const q = f.quote(text);
    if (at.kind === "beside") {
      return `The text ${q} is written beside ${f.quote(at.box)}.`;
    }
    const where = at.across === "column" ? "above" : "left of";
    return at.boxes.length === 0
      ? `The text ${q} is written ${where} an empty ${at.across}.`
      : `The text ${q} is written ${where} the ${at.across} holding ${
        f.list(at.boxes.map(f.quote))
      }.`;
  },
  fr: ({ text, at }, f) => {
    const q = f.quote(text);
    if (at.kind === "beside") {
      return `Le texte ${q} est écrit à côté de ${f.quote(at.box)}.`;
    }
    const column = at.across === "column";
    return at.boxes.length === 0
      ? `Le texte ${q} est écrit ${
        column ? "au-dessus d'une colonne vide" : "à gauche d'une ligne vide"
      }.`
      : `Le texte ${q} est écrit ${
        column ? "au-dessus de la colonne" : "à gauche de la ligne"
      } qui contient ${f.list(at.boxes.map(f.quote))}.`;
  },
  pt: ({ text, at }, f) => {
    const q = f.quote(text);
    if (at.kind === "beside") {
      return `O texto ${q} está escrito junto a ${f.quote(at.box)}.`;
    }
    const column = at.across === "column";
    return at.boxes.length === 0
      ? `O texto ${q} está escrito ${
        column
          ? "por cima de uma coluna vazia"
          : "à esquerda de uma linha vazia"
      }.`
      : `O texto ${q} está escrito ${
        column ? "por cima da coluna" : "à esquerda da linha"
      } que contém ${f.list(at.boxes.map(f.quote))}.`;
  },
  th: ({ text, at }, f) => {
    const q = f.quote(text);
    if (at.kind === "beside") {
      return `ข้อความ ${q} เขียนอยู่ข้าง ${f.quote(at.box)}`;
    }
    const where = at.across === "column" ? "เหนือคอลัมน์" : "ทางซ้ายของแถว";
    return at.boxes.length === 0
      ? `ข้อความ ${q} เขียนอยู่${where}ที่ว่างเปล่า`
      : `ข้อความ ${q} เขียนอยู่${where}ที่มีกล่อง ${f.list(at.boxes.map(f.quote))}`;
  },
};

////////////////////////////////////////////////////////////////////////////////
// Alt text
////////////////////////////////////////////////////////////////////////////////

export const ALT_KIND: Words<
  { kind: Kind; mark: Mark | undefined; title: string | undefined }
> = {
  en: ({ kind, mark, title }, f) =>
    `${f.capital(KINDS.en[kind])}${
      mark === undefined ? "" : `, drawn as ${MARKS.en[mark]}`
    }${title === undefined ? "" : `, titled ${f.quote(title)}`}.`,
  fr: ({ kind, mark, title }, f) =>
    `${f.capital(KINDS.fr[kind])}${
      mark === undefined ? "" : `, dessiné en ${MARKS.fr[mark]}`
    }${title === undefined ? "" : `, avec le titre ${f.quote(title)}`}.`,
  pt: ({ kind, mark, title }, f) =>
    `${f.capital(KINDS.pt[kind])}${
      mark === undefined ? "" : `, desenhado com ${MARKS.pt[mark]}`
    }${title === undefined ? "" : `, com o título ${f.quote(title)}`}.`,
  th: ({ kind, mark, title }, f) =>
    `${KINDS.th[kind]}${mark === undefined ? "" : ` วาดเป็น${MARKS.th[mark]}`}${
      title === undefined ? "" : ` ชื่อ ${f.quote(title)}`
    }`,
};

// Clauses that hold commas of their own: two joined by a comma and "and",
// more by semicolons.
function clauses(
  language: Language,
  parts: readonly string[],
  and: string,
): string {
  if (parts.length < 3) {
    return parts.join(language === "th" ? ` ${and}` : `, ${and} `);
  }
  const semicolon = language === "fr" ? " ; " : language === "th" ? " " : "; ";
  return `${parts.slice(0, -1).join(semicolon)}${semicolon}${and}${
    language === "th" ? "" : " "
  }${parts[parts.length - 1]}`;
}

// A pie's slices are one for each member, since readers told that the slices
// stand for a column took the two slices the alt text then names for what the
// pie compares.
function comparedBy(
  language: Language,
  d: DimensionStatement,
  f: Format,
): string {
  if (d.how !== "slices") {
    return standsFor(language, d, f);
  }
  const name = f.quote(d.name);
  const n = f.count(d.count);
  return {
    en: `there is a slice for each ${name}, ${n} in all`,
    fr: `il y a un secteur pour chaque ${name}, ${n} en tout`,
    pt: `há uma fatia para cada ${name}, ${n} no total`,
    th: `มีส่วนหนึ่งส่วนสำหรับแต่ละ ${name} มีทั้งหมด ${n} ส่วน`,
  }[language];
}

export const ALT_SHOWS: Words<{ dimensions: DimensionStatement[] }> = {
  en: ({ dimensions }, f) =>
    `${
      f.capital(
        clauses("en", dimensions.map((d) => comparedBy("en", d, f)), "and"),
      )
    }.`,
  fr: ({ dimensions }, f) =>
    `${
      f.capital(
        clauses("fr", dimensions.map((d) => comparedBy("fr", d, f)), "et"),
      )
    }.`,
  pt: ({ dimensions }, f) =>
    `${
      f.capital(
        clauses("pt", dimensions.map((d) => comparedBy("pt", d, f)), "e"),
      )
    }.`,
  th: ({ dimensions }, f) =>
    clauses("th", dimensions.map((d) => comparedBy("th", d, f)), "และ"),
};

export const ALT_BOXES: Words<{ boxes: number; lines: number }> = {
  en: ({ boxes, lines }, f) =>
    `It has ${f.count(boxes)} ${boxes === 1 ? "box" : "boxes"} joined by ${
      f.count(lines)
    } ${lines === 1 ? "line" : "lines"}.`,
  fr: ({ boxes, lines }, f) =>
    `Il compte ${f.count(boxes)} ${
      boxes === 1 ? "cadre relié" : "cadres reliés"
    } par ${f.count(lines)} ${lines === 1 ? "trait" : "traits"}.`,
  pt: ({ boxes, lines }, f) =>
    `Tem ${f.count(boxes)} ${
      boxes === 1 ? "caixa ligada" : "caixas ligadas"
    } por ${f.count(lines)} ${lines === 1 ? "linha" : "linhas"}.`,
  th: ({ boxes, lines }, f) =>
    `มี ${f.count(boxes)} กล่อง เชื่อมกันด้วยเส้น ${f.count(lines)} เส้น`,
};

function alsoStated(
  language: Language,
  always: readonly ValuePhrase[],
  f: Format,
): string {
  if (always.length === 0) {
    return "";
  }
  const each = always.map((p) =>
    ({
      en: `the value for ${f.name(p.name)} is ${p.value}`,
      fr: `la valeur pour ${f.name(p.name)} est ${p.value}`,
      pt: `o valor para ${f.name(p.name)} é ${p.value}`,
      th: `ค่าของ ${f.name(p.name)} คือ ${p.value}`,
    })[language]
  );
  return {
    en: `, and ${f.list(each)}`,
    fr: `, et ${f.list(each)}`,
    pt: `, e ${f.list(each)}`,
    th: ` และ${f.list(each)}`,
  }[language];
}

export const ALT_EXTREMES: Words<
  {
    what: "value" | "slice";
    top: ValuePhrase;
    bottom: ValuePhrase | undefined;
    always: ValuePhrase[];
  }
> = {
  en: ({ what, top, bottom, always }, f) =>
    bottom === undefined
      ? `The only ${what} is ${phraseText("en", top, f)}${
        alsoStated("en", always, f)
      }.`
      : `The ${what === "slice" ? "largest slice" : "highest value"} is ${
        phraseText("en", top, f)
      } and the ${what === "slice" ? "smallest" : "lowest"} is ${
        phraseText("en", bottom, f)
      }${alsoStated("en", always, f)}.`,
  fr: ({ what, top, bottom, always }, f) =>
    bottom === undefined
      ? `${what === "slice" ? "Le seul secteur" : "La seule valeur"} est ${
        phraseText("fr", top, f)
      }${alsoStated("fr", always, f)}.`
      : `${
        what === "slice"
          ? "Le secteur le plus grand"
          : "La valeur la plus élevée"
      } est ${phraseText("fr", top, f)} et ${
        what === "slice" ? "le plus petit" : "la plus basse"
      } ${phraseText("fr", bottom, f)}${alsoStated("fr", always, f)}.`,
  pt: ({ what, top, bottom, always }, f) =>
    bottom === undefined
      ? `${what === "slice" ? "A única fatia" : "O único valor"} é ${
        phraseText("pt", top, f)
      }${alsoStated("pt", always, f)}.`
      : `${what === "slice" ? "A fatia maior" : "O valor mais alto"} é ${
        phraseText("pt", top, f)
      } e ${what === "slice" ? "a menor" : "o mais baixo"} ${
        phraseText("pt", bottom, f)
      }${alsoStated("pt", always, f)}.`,
  th: ({ what, top, bottom, always }, f) =>
    bottom === undefined
      ? `${what === "slice" ? "ส่วนเดียวคือ" : "ค่าเดียวคือ"} ${
        phraseText("th", top, f)
      }${alsoStated("th", always, f)}`
      : `${what === "slice" ? "ส่วนที่ใหญ่ที่สุดคือ" : "ค่าสูงสุดคือ"} ${
        phraseText("th", top, f)
      } และ${what === "slice" ? "ส่วนที่เล็กที่สุดคือ" : "ค่าต่ำสุดคือ"} ${
        phraseText("th", bottom, f)
      }${alsoStated("th", always, f)}`,
};

// A table cell an alt text names, by its value as the table writes it and the
// headers of its row and its column: never their groups, which an alt text
// does not say the table has. A header is blank where it draws no text, and
// absent where the table has no rows or no columns of a dimension.
export type CellAt = {
  value: string;
  row: string | undefined;
  column: string | undefined;
};

function cellPlace(language: Language, cell: CellAt): string | undefined {
  const row = cell.row === undefined ? [] : [
    hasText(cell.row)
      ? {
        en: `the row ${cell.row}`,
        fr: `la ligne ${cell.row}`,
        pt: `na linha ${cell.row}`,
        th: `แถว ${cell.row}`,
      }[language]
      : {
        en: "a row with no name",
        fr: "une ligne sans nom",
        pt: "numa linha sem nome",
        th: "แถวที่ไม่มีชื่อ",
      }[language],
  ];
  const column = cell.column === undefined ? [] : [
    hasText(cell.column)
      ? {
        en: `the column ${cell.column}`,
        fr: `la colonne ${cell.column}`,
        pt: `na coluna ${cell.column}`,
        th: `คอลัมน์ ${cell.column}`,
      }[language]
      : {
        en: "a column with no name",
        fr: "une colonne sans nom",
        pt: "numa coluna sem nome",
        th: "คอลัมน์ที่ไม่มีชื่อ",
      }[language],
  ];
  const parts = [...row, ...column];
  return parts.length === 0 ? undefined : {
    en: `in ${parts.join(" and ")}`,
    fr: `dans ${parts.join(" et ")}`,
    pt: parts.join(" e "),
    th: `ใน${parts.join(" ")}`,
  }[language];
}

function cellAtText(language: Language, cell: CellAt): string {
  const place = cellPlace(language, cell);
  return place === undefined
    ? cell.value
    : `${cell.value}${language === "th" ? " " : ", "}${place}`;
}

function alwaysAt(
  cells: readonly CellAt[],
  say: (place: string, value: string) => string,
  language: Language,
): string[] {
  return cells.flatMap((c) => {
    const place = cellPlace(language, c);
    return place === undefined ? [] : [say(place, c.value)];
  });
}

export const ALT_TABLE_EXTREMES: Words<
  { top: CellAt; bottom: CellAt | undefined; always: CellAt[] }
> = {
  en: ({ top, bottom, always }) =>
    `${
      clauses("en", [
        bottom === undefined
          ? `The only value is ${cellAtText("en", top)}`
          : `The highest value is ${cellAtText("en", top)}`,
        ...(bottom === undefined
          ? []
          : [`the lowest is ${cellAtText("en", bottom)}`]),
        ...alwaysAt(
          always,
          (at, value) => `the value ${at} is ${value}`,
          "en",
        ),
      ], "and")
    }.`,
  fr: ({ top, bottom, always }) =>
    `${
      clauses("fr", [
        bottom === undefined
          ? `La seule valeur est ${cellAtText("fr", top)}`
          : `La valeur la plus élevée est ${cellAtText("fr", top)}`,
        ...(bottom === undefined
          ? []
          : [`la plus basse est ${cellAtText("fr", bottom)}`]),
        ...alwaysAt(
          always,
          (at, value) => `la valeur ${at} est ${value}`,
          "fr",
        ),
      ], "et")
    }.`,
  pt: ({ top, bottom, always }) =>
    `${
      clauses("pt", [
        bottom === undefined
          ? `O único valor é ${cellAtText("pt", top)}`
          : `O valor mais alto é ${cellAtText("pt", top)}`,
        ...(bottom === undefined
          ? []
          : [`o mais baixo é ${cellAtText("pt", bottom)}`]),
        ...alwaysAt(always, (at, value) => `o valor ${at} é ${value}`, "pt"),
      ], "e")
    }.`,
  th: ({ top, bottom, always }) =>
    clauses("th", [
      bottom === undefined
        ? `ค่าเดียวคือ ${cellAtText("th", top)}`
        : `ค่าสูงสุดคือ ${cellAtText("th", top)}`,
      ...(bottom === undefined ? [] : [`ค่าต่ำสุดคือ ${cellAtText("th", bottom)}`]),
      ...alwaysAt(always, (at, value) => `ค่า${at} คือ ${value}`, "th"),
    ], "และ"),
};

export type Run = { name: string | undefined; first: AtPeriod; last: AtPeriod };

export const ALT_RUNS: Words<{ runs: Run[]; always: ValuePhrase[] }> = {
  en: ({ runs, always }, f) =>
    `${
      joinPhrases(
        "en",
        runs.map((r, i) => {
          const who = r.name === undefined
            ? `${i === 0 ? "The" : "the"} values start`
            : `${r.name} starts`;
          const end = r.name === undefined ? "end" : "ends";
          return `${who} at ${r.first.value} in ${
            f.name(r.first.period)
          } and ${end} at ${r.last.value} in ${f.name(r.last.period)}`;
        }),
      )
    }${alsoStated("en", always, f)}.`,
  fr: ({ runs, always }, f) =>
    `${
      joinPhrases(
        "fr",
        runs.map((r, i) =>
          r.name === undefined
            ? `${
              i === 0 ? "Les" : "les"
            } valeurs commencent à ${r.first.value} en ${
              f.name(r.first.period)
            } et finissent à ${r.last.value} en ${f.name(r.last.period)}`
            : `${r.name} commence à ${r.first.value} en ${
              f.name(r.first.period)
            } et finit à ${r.last.value} en ${f.name(r.last.period)}`
        ),
      )
    }${alsoStated("fr", always, f)}.`,
  pt: ({ runs, always }, f) =>
    `${
      joinPhrases(
        "pt",
        runs.map((r, i) =>
          r.name === undefined
            ? `${
              i === 0 ? "Os" : "os"
            } valores começam em ${r.first.value} em ${
              f.name(r.first.period)
            } e terminam em ${r.last.value} em ${f.name(r.last.period)}`
            : `${r.name} começa em ${r.first.value} em ${
              f.name(r.first.period)
            } e termina em ${r.last.value} em ${f.name(r.last.period)}`
        ),
      )
    }${alsoStated("pt", always, f)}.`,
  th: ({ runs, always }, f) =>
    `${
      joinPhrases(
        "th",
        runs.map((r) =>
          `${
            r.name === undefined ? "ค่าในแผนภูมิ" : `${r.name} `
          }เริ่มที่ ${r.first.value} ใน ${
            f.name(r.first.period)
          } และจบที่ ${r.last.value} ใน ${f.name(r.last.period)}`
        ),
      )
    }${alsoStated("th", always, f)}`,
};

export const ALT_POINTS: Words<
  { across: AxisEnds; up: AxisEnds; always: PointPhrase[] }
> = {
  en: ({ across, up, always }) =>
    `Across, the points run from ${endsText("en", across)}, and up, from ${
      endsText("en", up)
    }${always.map((p) => `; the point ${pointText("en", p)}`).join("")}.`,
  fr: ({ across, up, always }) =>
    `À l'horizontale, les points vont de ${
      endsText("fr", across)
    }, et à la verticale, de ${endsText("fr", up)}${
      always.map((p) => ` ; le point ${pointText("fr", p)}`).join("")
    }.`,
  pt: ({ across, up, always }) =>
    `Na horizontal, os pontos vão de ${
      endsText("pt", across)
    } e, na vertical, de ${endsText("pt", up)}${
      always.map((p) => `; o ponto ${pointText("pt", p)}`).join("")
    }.`,
  th: ({ across, up, always }) =>
    `แนวนอนจุดอยู่ระหว่าง ${endsText("th", across)} และแนวตั้งอยู่ระหว่าง ${
      endsText("th", up)
    }${always.map((p) => `; จุด ${pointText("th", p)}`).join("")}`,
};
