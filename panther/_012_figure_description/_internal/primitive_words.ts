// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type { Language, Primitive, PrimitivePart } from "../deps.ts";

// A part of a figure named by the common word for it. Each language holds the
// forms its part phrases build on: a noun with its article, and in French and
// Portuguese also its form after "de", which elides or contracts.
type NounForms = {
  en: { a: string };
  fr: { a: string; de: string };
  pt: { a: string; de: string };
  th: { a: string };
};

type PartForms = { [L in Language]: (noun: NounForms[L]) => string };

const PRIMITIVE_TYPE_WORDS: Readonly<Record<Primitive["type"], NounForms>> = {
  "chart-data-point": {
    en: { a: "a data point" },
    fr: { a: "un point de données", de: "d'un point de données" },
    pt: { a: "um ponto de dados", de: "de um ponto de dados" },
    th: { a: "จุดข้อมูล" },
  },
  "chart-line-series": {
    en: { a: "a line" },
    fr: { a: "une ligne", de: "d'une ligne" },
    pt: { a: "uma linha", de: "de uma linha" },
    th: { a: "เส้นกราฟ" },
  },
  "chart-area-series": {
    en: { a: "a shaded area" },
    fr: { a: "une zone ombrée", de: "d'une zone ombrée" },
    pt: { a: "uma área sombreada", de: "de uma área sombreada" },
    th: { a: "พื้นที่แรเงา" },
  },
  "chart-connector": {
    en: { a: "a line joining bars" },
    fr: {
      a: "un trait reliant des barres",
      de: "d'un trait reliant des barres",
    },
    pt: {
      a: "uma linha que liga barras",
      de: "de uma linha que liga barras",
    },
    th: { a: "เส้นเชื่อมแท่งกราฟ" },
  },
  "chart-bar": {
    en: { a: "a bar" },
    fr: { a: "une barre", de: "d'une barre" },
    pt: { a: "uma barra", de: "de uma barra" },
    th: { a: "แท่งกราฟ" },
  },
  "chart-error-bar": {
    en: { a: "an error bar" },
    fr: { a: "une barre d'erreur", de: "d'une barre d'erreur" },
    pt: { a: "uma barra de erro", de: "de uma barra de erro" },
    th: { a: "แถบความคลาดเคลื่อน" },
  },
  "chart-error-band": {
    en: { a: "an error band" },
    fr: { a: "une bande d'erreur", de: "d'une bande d'erreur" },
    pt: { a: "uma faixa de erro", de: "de uma faixa de erro" },
    th: { a: "แถบช่วงความคลาดเคลื่อน" },
  },
  "chart-cascade-arrow": {
    en: { a: "an arrow between bars" },
    fr: {
      a: "une flèche entre des barres",
      de: "d'une flèche entre des barres",
    },
    pt: { a: "uma seta entre barras", de: "de uma seta entre barras" },
    th: { a: "ลูกศรระหว่างแท่งกราฟ" },
  },
  "chart-reference-line": {
    en: { a: "a reference line" },
    fr: { a: "une ligne de référence", de: "d'une ligne de référence" },
    pt: { a: "uma linha de referência", de: "de uma linha de referência" },
    th: { a: "เส้นอ้างอิง" },
  },
  "chart-sub-chart-text": {
    en: { a: "a note inside the chart" },
    fr: {
      a: "une note dans le graphique",
      de: "d'une note dans le graphique",
    },
    pt: {
      a: "uma nota dentro do gráfico",
      de: "de uma nota dentro do gráfico",
    },
    th: { a: "ข้อความในกราฟ" },
  },
  "chart-axis": {
    en: { a: "an axis" },
    fr: { a: "un axe", de: "d'un axe" },
    pt: { a: "um eixo", de: "de um eixo" },
    th: { a: "แกน" },
  },
  "chart-grid": {
    en: { a: "the grid lines" },
    fr: { a: "le quadrillage", de: "du quadrillage" },
    pt: { a: "as linhas de grelha", de: "das linhas de grelha" },
    th: { a: "เส้นตาราง" },
  },
  "chart-header": {
    en: { a: "a heading" },
    fr: { a: "un intitulé", de: "d'un intitulé" },
    pt: { a: "um título de secção", de: "de um título de secção" },
    th: { a: "หัวเรื่อง" },
  },
  "sankey-node": {
    en: { a: "a node" },
    fr: { a: "un nœud", de: "d'un nœud" },
    pt: { a: "um nó", de: "de um nó" },
    th: { a: "โหนด" },
  },
  "sankey-link": {
    en: { a: "a flow" },
    fr: { a: "un flux", de: "d'un flux" },
    pt: { a: "um fluxo", de: "de um fluxo" },
    th: { a: "เส้นทางการไหล" },
  },
  "map-area": {
    en: { a: "an area of the map" },
    fr: { a: "une zone de la carte", de: "d'une zone de la carte" },
    pt: { a: "uma zona do mapa", de: "de uma zona do mapa" },
    th: { a: "พื้นที่บนแผนที่" },
  },
  "pie-slice": {
    en: { a: "a slice" },
    fr: { a: "un secteur", de: "d'un secteur" },
    pt: { a: "uma fatia", de: "de uma fatia" },
    th: { a: "ส่วนของแผนภูมิวงกลม" },
  },
  "scatter-point": {
    en: { a: "a point" },
    fr: { a: "un point", de: "d'un point" },
    pt: { a: "um ponto", de: "de um ponto" },
    th: { a: "จุด" },
  },
  "figure-background": {
    en: { a: "the figure's background" },
    fr: { a: "le fond de la figure", de: "du fond de la figure" },
    pt: { a: "o fundo da figura", de: "do fundo da figura" },
    th: { a: "พื้นหลังของรูป" },
  },
  "figure-text": {
    en: { a: "a title or note" },
    fr: { a: "un titre ou une note", de: "d'un titre ou d'une note" },
    pt: { a: "um título ou uma nota", de: "de um título ou de uma nota" },
    th: { a: "ชื่อหรือหมายเหตุ" },
  },
  "figure-legend": {
    en: { a: "the legend" },
    fr: { a: "la légende", de: "de la légende" },
    pt: { a: "a legenda", de: "da legenda" },
    th: { a: "คำอธิบายสัญลักษณ์" },
  },
  "figure-scale-legend-gradient": {
    en: { a: "the colour scale" },
    fr: { a: "l'échelle de couleurs", de: "de l'échelle de couleurs" },
    pt: { a: "a escala de cores", de: "da escala de cores" },
    th: { a: "แถบสเกลสี" },
  },
  "figure-scale-legend-stepped": {
    en: { a: "the colour scale" },
    fr: { a: "l'échelle de couleurs", de: "de l'échelle de couleurs" },
    pt: { a: "a escala de cores", de: "da escala de cores" },
    th: { a: "แถบสเกลสี" },
  },
  "figure-label": {
    en: { a: "a label" },
    fr: { a: "une étiquette", de: "d'une étiquette" },
    pt: { a: "uma etiqueta", de: "de uma etiqueta" },
    th: { a: "ป้ายกำกับ" },
  },
  "table-cell": {
    en: { a: "a table cell" },
    fr: { a: "une cellule du tableau", de: "d'une cellule du tableau" },
    pt: { a: "uma célula da tabela", de: "de uma célula da tabela" },
    th: { a: "เซลล์ของตาราง" },
  },
  "table-row-header": {
    en: { a: "a row heading" },
    fr: { a: "un intitulé de ligne", de: "d'un intitulé de ligne" },
    pt: { a: "um cabeçalho de linha", de: "de um cabeçalho de linha" },
    th: { a: "หัวแถว" },
  },
  "table-col-header": {
    en: { a: "a column heading" },
    fr: { a: "un intitulé de colonne", de: "d'un intitulé de colonne" },
    pt: { a: "um cabeçalho de coluna", de: "de um cabeçalho de coluna" },
    th: { a: "หัวคอลัมน์" },
  },
  "table-border": {
    en: { a: "the table's border" },
    fr: { a: "la bordure du tableau", de: "de la bordure du tableau" },
    pt: { a: "o contorno da tabela", de: "do contorno da tabela" },
    th: { a: "เส้นขอบตาราง" },
  },
  "table-grid": {
    en: { a: "the lines between the table's cells" },
    fr: {
      a: "les traits entre les cellules du tableau",
      de: "des traits entre les cellules du tableau",
    },
    pt: {
      a: "as linhas entre as células da tabela",
      de: "das linhas entre as células da tabela",
    },
    th: { a: "เส้นแบ่งเซลล์ของตาราง" },
  },
  "table-header-border": {
    en: { a: "the line under the table's headings" },
    fr: {
      a: "le trait sous les intitulés du tableau",
      de: "du trait sous les intitulés du tableau",
    },
    pt: {
      a: "a linha sob os cabeçalhos da tabela",
      de: "da linha sob os cabeçalhos da tabela",
    },
    th: { a: "เส้นใต้หัวตาราง" },
  },
  "markdown-block": {
    en: { a: "a block of text" },
    fr: { a: "un bloc de texte", de: "d'un bloc de texte" },
    pt: { a: "um bloco de texto", de: "de um bloco de texto" },
    th: { a: "บล็อกข้อความ" },
  },
  "page-background": {
    en: { a: "the page's background" },
    fr: { a: "le fond de la page", de: "du fond de la page" },
    pt: { a: "o fundo da página", de: "do fundo da página" },
    th: { a: "พื้นหลังของหน้า" },
  },
  "content-item-background": {
    en: { a: "the background of a piece of content" },
    fr: {
      a: "le fond d'un élément de contenu",
      de: "du fond d'un élément de contenu",
    },
    pt: {
      a: "o fundo de um elemento de conteúdo",
      de: "do fundo de um elemento de conteúdo",
    },
    th: { a: "พื้นหลังของเนื้อหา" },
  },
  "page-image": {
    en: { a: "an image on the page" },
    fr: { a: "une image de la page", de: "d'une image de la page" },
    pt: { a: "uma imagem da página", de: "de uma imagem da página" },
    th: { a: "รูปภาพในหน้า" },
  },
  "page-line": {
    en: { a: "a line on the page" },
    fr: { a: "un trait de la page", de: "d'un trait de la page" },
    pt: { a: "uma linha da página", de: "de uma linha da página" },
    th: { a: "เส้นในหน้า" },
  },
  "page-text": {
    en: { a: "a text on the page" },
    fr: { a: "un texte de la page", de: "d'un texte de la page" },
    pt: { a: "um texto da página", de: "de um texto da página" },
    th: { a: "ข้อความในหน้า" },
  },
  "page-number": {
    en: { a: "the page number" },
    fr: { a: "le numéro de la page", de: "du numéro de la page" },
    pt: { a: "o número da página", de: "do número da página" },
    th: { a: "เลขหน้า" },
  },
  "annotation-rect": {
    en: { a: "an annotation" },
    fr: { a: "une annotation", de: "d'une annotation" },
    pt: { a: "uma anotação", de: "de uma anotação" },
    th: { a: "คำอธิบายประกอบ" },
  },
  "diagram-box": {
    en: { a: "a box" },
    fr: { a: "un cadre", de: "d'un cadre" },
    pt: { a: "uma caixa", de: "de uma caixa" },
    th: { a: "กล่อง" },
  },
  "diagram-connector": {
    en: { a: "a line" },
    fr: { a: "un trait", de: "d'un trait" },
    pt: { a: "uma linha", de: "de uma linha" },
    th: { a: "เส้น" },
  },
  "diagram-region": {
    en: { a: "a box" },
    fr: { a: "un cadre", de: "d'un cadre" },
    pt: { a: "uma caixa", de: "de uma caixa" },
    th: { a: "กล่อง" },
  },
  "diagram-text": {
    en: { a: "a text" },
    fr: { a: "un texte", de: "d'un texte" },
    pt: { a: "um texto", de: "de um texto" },
    th: { a: "ข้อความ" },
  },
  "shape-rect": {
    en: { a: "a box" },
    fr: { a: "un cadre", de: "d'un cadre" },
    pt: { a: "uma caixa", de: "de uma caixa" },
    th: { a: "กล่อง" },
  },
  "shape-text": {
    en: { a: "a text" },
    fr: { a: "un texte", de: "d'un texte" },
    pt: { a: "um texto", de: "de um texto" },
    th: { a: "ข้อความ" },
  },
  "shape-path": {
    en: { a: "a line" },
    fr: { a: "un trait", de: "d'un trait" },
    pt: { a: "uma linha", de: "de uma linha" },
    th: { a: "เส้น" },
  },
  "shape-image": {
    en: { a: "an image" },
    fr: { a: "une image", de: "d'une image" },
    pt: { a: "uma imagem", de: "de uma imagem" },
    th: { a: "รูปภาพ" },
  },
};

const PRIMITIVE_PART_WORDS: Readonly<Record<PrimitivePart, PartForms>> = {
  body: {
    en: (n) => n.a,
    fr: (n) => n.a,
    pt: (n) => n.a,
    th: (n) => n.a,
  },
  label: {
    en: (n) => `the label of ${n.a}`,
    fr: (n) => `l'étiquette ${n.de}`,
    pt: (n) => `a etiqueta ${n.de}`,
    th: (n) => `ป้ายกำกับของ${n.a}`,
  },
  value: {
    en: (n) => `the value of ${n.a}`,
    fr: (n) => `la valeur ${n.de}`,
    pt: (n) => `o valor ${n.de}`,
    th: (n) => `ค่าของ${n.a}`,
  },
  marker: {
    en: (n) => `the marker of ${n.a}`,
    fr: (n) => `le marqueur ${n.de}`,
    pt: (n) => `o marcador ${n.de}`,
    th: (n) => `เครื่องหมายของ${n.a}`,
  },
  link: {
    en: (n) => `the link of ${n.a}`,
    fr: (n) => `le lien ${n.de}`,
    pt: (n) => `a ligação ${n.de}`,
    th: (n) => `ลิงก์ของ${n.a}`,
  },
  header: {
    en: (n) => `the heading of ${n.a}`,
    fr: (n) => `l'intitulé ${n.de}`,
    pt: (n) => `o cabeçalho ${n.de}`,
    th: (n) => `หัวเรื่องของ${n.a}`,
  },
  line: {
    en: (n) => `the line of ${n.a}`,
    fr: (n) => `le trait ${n.de}`,
    pt: (n) => `a linha ${n.de}`,
    th: (n) => `เส้นของ${n.a}`,
  },
  "tick-labels": {
    en: (n) => `the labels of ${n.a}`,
    fr: (n) => `les étiquettes ${n.de}`,
    pt: (n) => `as etiquetas ${n.de}`,
    th: (n) => `ข้อความกำกับของ${n.a}`,
  },
  "axis-label": {
    en: (n) => `the title of ${n.a}`,
    fr: (n) => `le titre ${n.de}`,
    pt: (n) => `o título ${n.de}`,
    th: (n) => `ชื่อของ${n.a}`,
  },
};

export function primitivePartWords(
  language: Language,
  type: Primitive["type"],
  part: PrimitivePart,
): string {
  const noun = PRIMITIVE_TYPE_WORDS[type];
  const forms = PRIMITIVE_PART_WORDS[part];
  switch (language) {
    case "en":
      return forms.en(noun.en);
    case "fr":
      return forms.fr(noun.fr);
    case "pt":
      return forms.pt(noun.pt);
    case "th":
      return forms.th(noun.th);
  }
}
