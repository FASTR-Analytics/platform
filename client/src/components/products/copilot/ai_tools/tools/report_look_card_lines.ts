import {
  FASTR_FONT_PAIRS,
  type FastrLook,
  type ReportBackbone,
  t3,
  type TranslatableString,
} from "lib";

// The lines the chat's "new look" question lists (set_report_look,
// adopt_example_report), in plain words for the person deciding: colour
// names, not hex codes; what a page setting does, not its attribute. The
// model's own tool result keeps the exact values (describeLook).

type Words = { en: string; fr: string; pt: string };

// A colour named the way a person would: a hue family, darker or lighter.
// French and Portuguese put the shade after the colour.
const HUES: { upTo: number; name: Words }[] = [
  { upTo: 15, name: { en: "red", fr: "rouge", pt: "vermelho" } },
  { upTo: 45, name: { en: "orange", fr: "orange", pt: "laranja" } },
  { upTo: 70, name: { en: "yellow", fr: "jaune", pt: "amarelo" } },
  { upTo: 165, name: { en: "green", fr: "vert", pt: "verde" } },
  { upTo: 185, name: { en: "teal", fr: "bleu-vert", pt: "verde-azulado" } },
  { upTo: 255, name: { en: "blue", fr: "bleu", pt: "azul" } },
  { upTo: 290, name: { en: "purple", fr: "violet", pt: "roxo" } },
  { upTo: 335, name: { en: "pink", fr: "rose", pt: "rosa" } },
  { upTo: 360, name: { en: "red", fr: "rouge", pt: "vermelho" } },
];
const DARK: Words = { en: "dark", fr: "foncé", pt: "escuro" };
const LIGHT: Words = { en: "light", fr: "clair", pt: "claro" };

function colourName(hex: string): Words {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16 & 255) / 255;
  const g = (n >> 8 & 255) / 255;
  const b = (n & 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (l > 0.93) return { en: "white", fr: "blanc", pt: "branco" };
  if (l < 0.15) return { en: "black", fr: "noir", pt: "preto" };
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  let base: Words;
  if (s < 0.15) base = { en: "grey", fr: "gris", pt: "cinzento" };
  else {
    const h = (max === r
      ? ((g - b) / d + 6) % 6
      : max === g
      ? (b - r) / d + 2
      : (r - g) / d + 4) * 60;
    base = HUES.find((x) =>
      h < x.upTo
    )?.name ?? HUES[0].name;
  }
  const shade = l < 0.3 ? DARK : l > 0.75 ? LIGHT : undefined;
  if (!shade) return base;
  return {
    en: `${shade.en} ${base.en}`,
    fr: `${base.fr} ${shade.fr}`,
    pt: `${base.pt} ${shade.pt}`,
  };
}

function colourLine(look: FastrLook): string | undefined {
  const p = look.palette;
  if (!p) return undefined;
  const parts: TranslatableString[] = [];
  if (p.accent) {
    const c = colourName(p.accent);
    parts.push({
      en: `${c.en} highlights`,
      fr: `${c.fr} pour les éléments mis en avant`,
      pt: `${c.pt} para os destaques`,
    });
  }
  if (p.warm) {
    const c = colourName(p.warm);
    parts.push({
      en: `${c.en} as the second colour`,
      fr: `${c.fr} comme deuxième couleur`,
      pt: `${c.pt} como segunda cor`,
    });
  }
  if (p.ink && p.paper) {
    const ink = colourName(p.ink);
    const paper = colourName(p.paper);
    parts.push({
      en: `${ink.en} text on a ${paper.en} page`,
      fr: `texte ${ink.fr} sur une page ${paper.fr}`,
      pt: `texto ${ink.pt} numa página ${paper.pt}`,
    });
  } else if (p.ink) {
    const ink = colourName(p.ink);
    parts.push({
      en: `${ink.en} text`,
      fr: `texte ${ink.fr}`,
      pt: `texto ${ink.pt}`,
    });
  } else if (p.paper) {
    const paper = colourName(p.paper);
    parts.push({
      en: `a ${paper.en} page`,
      fr: `une page ${paper.fr}`,
      pt: `uma página ${paper.pt}`,
    });
  }
  return `${t3({ en: "Colours", fr: "Couleurs", pt: "Cores" })}: ${
    parts.map((x) => t3(x)).join(", ")
  }`;
}

function headingLine(look: FastrLook): string | undefined {
  const parts: TranslatableString[] = [];
  if (look.headingWeight === "bold") {
    parts.push({ en: "bold", fr: "en gras", pt: "a negrito" });
  } else if (look.headingWeight === "regular") {
    parts.push({ en: "not bold", fr: "sans gras", pt: "sem negrito" });
  }
  if (look.headingCase === "uppercase") {
    parts.push({ en: "in capitals", fr: "en majuscules", pt: "em maiúsculas" });
  }
  if (look.headingColor === "accent") {
    parts.push({
      en: "in the highlight colour",
      fr: "dans la couleur de mise en avant",
      pt: "na cor de destaque",
    });
  }
  if (look.headingAlign === "center") {
    parts.push({ en: "centred", fr: "centrés", pt: "centrados" });
  }
  if (look.headingScale === "compact") {
    parts.push({ en: "smaller", fr: "plus petits", pt: "mais pequenos" });
  }
  if (parts.length === 0) return undefined;
  return `${t3({ en: "Headings", fr: "Titres", pt: "Títulos" })}: ${
    parts.map((x) => t3(x)).join(", ")
  }`;
}

const CORNERS: Record<string, TranslatableString> = {
  sharp: {
    en: "Boxes with square corners",
    fr: "Encadrés à angles droits",
    pt: "Caixas com cantos retos",
  },
  soft: {
    en: "Boxes with slightly rounded corners",
    fr: "Encadrés aux coins légèrement arrondis",
    pt: "Caixas com cantos ligeiramente arredondados",
  },
  round: {
    en: "Boxes with rounded corners",
    fr: "Encadrés aux coins arrondis",
    pt: "Caixas com cantos arredondados",
  },
};

// The theme, the look over it: colours, fonts, headings, corners.
export function lookCardLines(
  theme: string,
  look: FastrLook | undefined,
): string[] {
  const out: string[] = [];
  if (theme !== "default") {
    const name = theme.charAt(0).toUpperCase() + theme.slice(1);
    out.push(t3({
      en: `Based on the ${name} theme`,
      fr: `Basé sur le thème ${name}`,
      pt: `Baseado no tema ${name}`,
    }));
  }
  if (!look) return out;
  const colours = colourLine(look);
  if (colours) out.push(colours);
  if (look.fonts) {
    out.push(
      `${t3({ en: "Font", fr: "Police", pt: "Tipo de letra" })}: ${
        t3(FASTR_FONT_PAIRS[look.fonts].label)
      }`,
    );
  }
  const headings = headingLine(look);
  if (headings) out.push(headings);
  if (look.corners && CORNERS[look.corners]) {
    out.push(t3(CORNERS[look.corners]));
  }
  return out;
}

// A backbone's {Place} {Period} {Year} {Issue} as the words they stand for.
function plainTokens(s: string): string {
  return s
    .replaceAll(
      "{Place}",
      t3({ en: "[place]", fr: "[lieu]", pt: "[local]" }),
    )
    .replaceAll(
      "{Period}",
      t3({ en: "[period]", fr: "[période]", pt: "[período]" }),
    )
    .replaceAll("{Year}", t3({ en: "[year]", fr: "[année]", pt: "[ano]" }))
    .replaceAll(
      "{Issue}",
      t3({ en: "[issue number]", fr: "[numéro]", pt: "[número]" }),
    );
}

const LANGUAGES: Record<string, TranslatableString> = {
  en: { en: "English", fr: "anglais", pt: "inglês" },
  fr: { en: "French", fr: "français", pt: "francês" },
  pt: { en: "Portuguese", fr: "portugais", pt: "português" },
};

// The page setup (the `:::report` attributes), one line per setting a
// person would notice; ones with no plain meaning are left out.
// The bars' colour by name: a tone through the look's palette (the ink when
// absent), a hex as itself. Undefined when the colour is not known here
// (the theme's own, with no palette over it).
function barColourName(
  barcolor: string | undefined,
  palette: FastrLook["palette"],
): Words | undefined {
  const v = (barcolor ?? "ink").trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(v)) return colourName(v);
  const hex = v === "accent"
    ? palette?.accent
    : v === "warm"
    ? palette?.warm
    : v === "paper"
    ? palette?.paper
    : v === "ink"
    ? palette?.ink
    : undefined;
  return hex ? colourName(hex) : undefined;
}

function pageLines(
  report: Partial<Record<string, string>>,
  palette: FastrLook["palette"],
): string[] {
  const out: string[] = [];
  const add = (s: TranslatableString) => out.push(t3(s));
  if (report.figures === "numbered") {
    add({
      en: "Figures and tables are numbered (Figure 1, Figure 2…)",
      fr: "Figures et tableaux numérotés (Figure 1, Figure 2…)",
      pt: "Figuras e tabelas numeradas (Figura 1, Figura 2…)",
    });
  }
  if (report.captions === "above") {
    add({
      en: "Figure titles sit above the figures",
      fr: "Titres des figures au-dessus des figures",
      pt: "Títulos das figuras por cima das figuras",
    });
  }
  if (report.captionstyle === "bold") {
    add({
      en: "Figure titles in bold",
      fr: "Titres des figures en gras",
      pt: "Títulos das figuras a negrito",
    });
  }
  if (report.source) {
    const src = plainTokens(report.source);
    add({
      en: `A source line under each figure: ${src}`,
      fr: `Une ligne de source sous chaque figure : ${src}`,
      pt: `Uma linha de fonte por baixo de cada figura: ${src}`,
    });
  }
  if (report.numbering === "sections") {
    add({
      en: "Numbered sections",
      fr: "Sections numérotées",
      pt: "Secções numeradas",
    });
  }
  if (report.sections === "bar") {
    const bar = barColourName(report.barcolor, palette);
    add(
      bar
        ? {
          en: `Section titles set in ${bar.en} bars`,
          fr: `Titres de section en bandeau, sur fond ${bar.fr}`,
          pt: `Títulos de secção em faixa, sobre fundo ${bar.pt}`,
        }
        : {
          en: "Section titles set in coloured bars",
          fr: "Titres de section dans des bandeaux de couleur",
          pt: "Títulos de secção em barras coloridas",
        },
    );
  }
  if (report.tables === "grid") {
    add({
      en: "Tables with vertical lines between the columns",
      fr: "Tableaux avec des lignes verticales entre les colonnes",
      pt: "Tabelas com linhas verticais entre as colunas",
    });
  }
  if (report.frame && report.frame !== "none") {
    add({
      en: "A border around every page",
      fr: "Une bordure autour de chaque page",
      pt: "Uma moldura à volta de cada página",
    });
  }
  if (report.footerrule) {
    add({
      en: "A coloured stripe along the bottom of every page",
      fr: "Une bande de couleur en bas de chaque page",
      pt: "Uma faixa colorida no fundo de cada página",
    });
  }
  if (report.header && report.header !== "none") {
    const h = plainTokens(report.header);
    add({
      en: `Text at the top of every page: ${h}`,
      fr: `Texte en haut de chaque page : ${h}`,
      pt: `Texto no topo de cada página: ${h}`,
    });
  }
  if (report.footer && report.footer !== "none") {
    const f = plainTokens(report.footer);
    add({
      en: `Text at the bottom of every page: ${f}`,
      fr: `Texte en bas de chaque page : ${f}`,
      pt: `Texto no fundo de cada página: ${f}`,
    });
  }
  if (report.orientation === "landscape") {
    add({
      en: "Landscape pages",
      fr: "Pages à l'italienne",
      pt: "Páginas na horizontal",
    });
  }
  if (report.pagenumbers === "none") {
    add({
      en: "No page numbers",
      fr: "Pas de numéros de page",
      pt: "Sem números de página",
    });
  }
  const lang = report.lang === undefined ? undefined : LANGUAGES[report.lang];
  if (lang) {
    out.push(
      `${t3({ en: "Written in", fr: "Rédigé en", pt: "Escrito em" })} ${
        t3(lang)
      }`,
    );
  }
  return out;
}

const COVERS: Record<string, TranslatableString> = {
  bulletin: {
    en: "A cover with a logo on each side and the title in a coloured box",
    fr:
      "Une couverture avec un logo de chaque côté et le titre dans un encadré de couleur",
    pt: "Uma capa com um logótipo de cada lado e o título numa caixa colorida",
  },
  letterhead: {
    en: "A cover with the logos along the top and the title on the left",
    fr: "Une couverture avec les logos en haut et le titre à gauche",
    pt: "Uma capa com os logótipos no topo e o título à esquerda",
  },
  seal: {
    en: "A cover with the logos centred above the title",
    fr: "Une couverture avec les logos centrés au-dessus du titre",
    pt: "Uma capa com os logótipos centrados por cima do título",
  },
  banner: {
    en: "A cover with a coloured band across the top holding the logos",
    fr: "Une couverture avec un bandeau de couleur en haut portant les logos",
    pt: "Uma capa com uma faixa colorida no topo com os logótipos",
  },
};

// Everything the example's style brings: its look, then its page setup,
// cover, length and sections.
export function backboneCardLines(
  theme: string,
  b: ReportBackbone,
): string[] {
  const out = lookCardLines(theme, b.look.style);
  out.push(...pageLines(b.look.report ?? {}, b.look.style?.palette));
  if (b.cover?.layout) {
    out.push(t3(
      COVERS[b.cover.layout] ?? {
        en: "A cover page",
        fr: "Une page de couverture",
        pt: "Uma página de capa",
      },
    ));
  }
  const min = b.length?.pagesMin;
  const max = b.length?.pagesMax;
  if (min !== undefined && max !== undefined) {
    out.push(
      min === max
        ? t3({
          en: `About ${min} pages long`,
          fr: `Environ ${min} pages`,
          pt: `Cerca de ${min} páginas`,
        })
        : t3({
          en: `About ${min} to ${max} pages long`,
          fr: `Environ ${min} à ${max} pages`,
          pt: `Cerca de ${min} a ${max} páginas`,
        }),
    );
  }
  const sections = b.structure?.outline?.map((o) => o.role) ?? [];
  if (sections.length > 0) {
    out.push(
      `${t3({ en: "Sections", fr: "Sections", pt: "Secções" })}: ${
        sections.join(", ")
      }`,
    );
  }
  return out;
}
