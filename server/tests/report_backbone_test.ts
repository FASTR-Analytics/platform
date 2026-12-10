// Pins report backbones (lib/types/report_backbone.ts, lib/report_backbone.ts):
// the schema, the theme, the page map's bars and the plain waiver a backbone
// sets, the `:::report` line it writes into a body, a body holding only that
// line still counting as untouched, the style snapshot carrying it, and the
// house-style section of the report AI's brief.
//
// The backbone here is the one Phase 1 seeds by hand from the Mamou district
// bulletin (Guinea, July 2026).
//
// Run: deno test -A server/tests/report_backbone_test.ts

import { assert, assertEquals, assertStringIncludes } from "@std/assert";
import {
  applyReportBackboneHeader,
  backboneFromDraft,
  describeReportBackboneForBrief,
  FASTR_DEFAULT_PAGE_LIMITS,
  getEditingReportInstructions,
  getReportBackbone,
  isUntouchedReport,
  measureReportBackbone,
  readFastrDocumentSettings,
  renderFastrMarkdownToHtml,
  type ReportBackbone,
  reportBackboneAllowsPlain,
  type ReportBackboneDraftOutput,
  reportBackboneHeaderAttrs,
  reportBackbonePageLimits,
  reportBackboneSchema,
  reportBackboneTheme,
  reportConfigSchema,
  reportStyleBodySchema,
} from "lib";

const MAMOU: ReportBackbone = {
  version: 1,
  look: {
    theme: "default",
    report: {
      figures: "numbered",
      captions: "above",
      source: "DHIS2 SNIS",
      frame: "double",
      header: "Bulletin mensuel · {Place} · {Period}",
    },
  },
  cover: {
    layout: "bulletin",
    fill: true,
    issue: "N°{Issue}/{Year}",
    date: "{Period}",
    masthead: [
      "Ministère de la Santé et de l'Hygiène Publique",
      "Direction préfectorale de la santé",
    ],
    logoSlots: 2,
  },
  signoff: { labels: ["Le Gestionnaire des données"] },
  length: {
    pagesMin: 10,
    pagesMax: 16,
    wordsPerPage: 120,
    wordsPerFigure: 50,
    minPageFill: 0.35,
  },
  structure: {
    outline: [
      {
        role: "Reporting",
        purpose: "completeness and timeliness by facility",
      },
      {
        role: "Indicator",
        purpose: "one figure by facility and its analysis",
        repeat: true,
      },
    ],
    oneFigurePerSection: true,
    figureLeadIn: "Analyse :",
  },
  templates: { use: "never" },
  widgets: { band: "never", tiles: "never", callout: "rare", quote: "never" },
  charts: {
    preferred: ["chart", "table"],
    breakdown: "by health facility",
    comparison: "same_period_last_year",
    approximated: ["a national target line across the bars"],
  },
  voice: { language: "fr", register: "formal" },
};

Deno.test("the schema takes a full backbone and refuses a bad one", () => {
  assertEquals(reportBackboneSchema.parse(MAMOU), MAMOU);
  assert(
    !reportBackboneSchema.safeParse({
      ...MAMOU,
      templates: { use: "sometimes" },
    }).success,
  );
  // Every library style is a backbone: a body without one is refused.
  const body = {
    label: "Bulletin de district",
    description: "",
    brief: "",
    referenceCss: null,
    colors: null,
    productIds: null,
  };
  assert(!reportStyleBodySchema.safeParse(body).success);
  assert(
    reportStyleBodySchema.safeParse({
      ...body,
      backbone: MAMOU,
      backboneSource: "pdf",
    }).success,
  );
});

Deno.test("the theme it names, when the engine knows it", () => {
  assertEquals(reportBackboneTheme(MAMOU), "default");
  assertEquals(
    reportBackboneTheme({ ...MAMOU, look: { theme: "no-such-theme" } }),
    undefined,
  );
});

Deno.test("its page bars: never above the defaults, only what it says", () => {
  const limits = reportBackbonePageLimits(MAMOU);
  assertEquals(limits.shortShare, 0.35);
  assertEquals(limits.breakShortShare, 0.35);
  assert(limits.holeShare! <= FASTR_DEFAULT_PAGE_LIMITS.holeShare);
  assertEquals(limits.figureMinProseWords, 50);
  assertEquals(reportBackbonePageLimits(undefined), {});
  assertEquals(reportBackbonePageLimits({ version: 1, look: {} }), {});
  // A generous fill is capped at the default bar, never raised.
  assertEquals(
    reportBackbonePageLimits({
      version: 1,
      look: {},
      length: { minPageFill: 0.9 },
    })
      .shortShare,
    FASTR_DEFAULT_PAGE_LIMITS.shortShare,
  );
});

Deno.test("a backbone of quiet blocks writes plain reports", () => {
  assert(reportBackboneAllowsPlain(MAMOU));
  assert(
    !reportBackboneAllowsPlain({ ...MAMOU, widgets: { callout: "often" } }),
  );
  assert(!reportBackboneAllowsPlain({ version: 1, look: {} }));
});

Deno.test("its `:::report` line goes into a body, patched or put first", () => {
  const fresh = applyReportBackboneHeader("# Bulletin\n\n", MAMOU);
  const settings = readFastrDocumentSettings(fresh);
  assertEquals(settings.page.furniture?.frame?.style, "double");
  assertStringIncludes(fresh.split("\n")[0], "figures=numbered");
  assertStringIncludes(fresh, "# Bulletin");
  // An existing header keeps its other attributes.
  const patched = applyReportBackboneHeader(
    ":::report{orientation=landscape}\n\n# B\n",
    MAMOU,
  );
  assertStringIncludes(patched.split("\n")[0], "orientation=landscape");
  assertStringIncludes(patched.split("\n")[0], "captions=above");
  // Applied twice: unchanged.
  assertEquals(applyReportBackboneHeader(patched, MAMOU), patched);
  // A body that holds only that line and a title is still untouched.
  const none = { figures: {}, images: {} };
  assert(isUntouchedReport({ body: fresh, ...none }));
  assert(!isUntouchedReport({ body: `${fresh}A sentence.\n`, ...none }));
});

Deno.test("the style snapshot carries it, and a broken one reads as none", () => {
  const config = reportConfigSchema.parse({
    version: 1,
    format: "fastr",
    fastrTheme: "default",
    customStyle: { id: "s1", label: "Bulletin", brief: "", backbone: MAMOU },
  });
  assertEquals(getReportBackbone(config)?.cover?.layout, "bulletin");
  assertEquals(
    getReportBackbone({
      customStyle: {
        id: "s1",
        label: "B",
        brief: "",
        backbone: { version: 2 } as unknown as ReportBackbone,
      },
    }),
    undefined,
  );
});

Deno.test("the house-style section overrides the guide's defaults", () => {
  const text = describeReportBackboneForBrief("Bulletin de district", MAMOU);
  for (
    const s of [
      'house style: "Bulletin de district"',
      "THE HOUSE STYLE WINS",
      "figures=numbered",
      'header="Bulletin mensuel · {Place} · {Period}"',
      "Replace the {Place}",
      "`layout=bulletin`",
      "then these ministry lines, one per line",
      "Ministère de la Santé et de l'Hygiène Publique",
      '"Le Gestionnaire des données"',
      "never invent a name",
      "about 50 words that read each chart",
      "filled to 35%",
      "completeness and timeliness by facility",
      "**Analyse :**",
      "Page templates.** Use none",
      "`band` never",
      "bar charts, then tables",
      "by health facility",
      "same period a year earlier",
      'language "fr"',
    ]
  ) assertStringIncludes(text, s);
  // It reaches the brief only with a backbone.
  assertStringIncludes(
    getEditingReportInstructions("R", {
      backbone: { label: "Bulletin de district", backbone: MAMOU },
    }),
    "THE HOUSE STYLE WINS",
  );
  assert(!getEditingReportInstructions("R").includes("house style"));
});

const DRAFT: ReportBackboneDraftOutput = {
  traits: [
    "figuresNumbered",
    "captionsAbove",
    "captionsBold",
    "noPageNumbers",
    "oneFigurePerSection",
    "justified",
    "coverFillsPage",
    "coverTitleCapitals",
    "signoffRight",
  ],
  name: "Bulletin mensuel de district",
  description: "Un bulletin mensuel par formation sanitaire.",
  pageColor: "#FFFFFF",
  inkColor: "#222222",
  accentColor: "#15225e",
  warmColor: "",
  fonts: "office",
  theme: "no-such-theme",
  sourceLine: "Source : DHIS2 SNIS",
  headerText: "",
  footerText: "",
  frame: "heavy",
  frameColor: "navy #0070C0",
  footerRuleColors: ["#ce1126", "#fcd116", "#009460", "bad"],
  sectionBarColor: "",
  coverLayout: "bulletin",
  coverGround: "white",
  coverColors: "#C4E0A0 #548235",
  coverKicker: "",
  coverSub: "District sanitaire de {Place}",
  coverIssue: "N°{Issue}/{Year}",
  coverDate: "{Period}",
  ministryLines: ["Ministère de la Santé", ""],
  logoCount: 2,
  signoffLabels: ["Le Gestionnaire des données"],
  pagesTypical: 15,
  wordsPerPage: 110,
  wordsPerFigure: 60,
  leastPageFillPercent: 30,
  outline: [{
    role: "Indicateur",
    purpose: "une figure et son analyse",
    repeat: true,
  }],
  figureLeadIn: "Analyse :",
  templates: "never",
  widgets: {
    callout: "never",
    tiles: "never",
    stat: "never",
    columns: "never",
    quote: "never",
    band: "never",
    steps: "never",
    contents: "",
    logos: "rare",
    signoff: "rare",
  },
  chartTypes: ["chart", "table", "chart"],
  chartBreakdown: "par formation sanitaire",
  chartComparison: "same_period_last_year",
  chartsNotPossible: ["une ligne d'objectif"],
  language: "FR",
  register: "formal",
  notes: "Chaque analyse ouvre sur le chiffre du district.",
};

Deno.test("a draft becomes a checked backbone, and what does not fit is said", () => {
  const d = backboneFromDraft(DRAFT);
  assertEquals(d.label, "Bulletin mensuel de district");
  assertEquals(d.colors, {
    page: "#ffffff",
    ink: "#222222",
    accent: "#15225e",
  });
  assertEquals(d.backbone.look.theme, undefined);
  assertEquals(d.backbone.look.report?.frame, "heavy");
  // The outer colour is not a hex: the one that is stands alone.
  assertEquals(d.backbone.look.report?.framecolor, "#0070c0");
  assertEquals(d.backbone.look.report?.captionstyle, "bold");
  // The label is the report's to print; only the source is kept.
  assertEquals(d.backbone.look.report?.source, "DHIS2 SNIS");
  assertEquals(d.backbone.look.report?.pagenumbers, "none");
  assertEquals(d.backbone.look.report?.footer, "none");
  assertEquals(d.backbone.cover?.tone, "default");
  assertEquals(d.backbone.cover?.boxColor, "#c4e0a0 #548235");
  assertEquals(d.backbone.cover?.upperTitle, true);
  assertEquals(d.backbone.signoff?.right, true);
  assertEquals(d.backbone.structure?.headings, false);
  assertEquals(d.backbone.structure?.introduction, false);
  assertEquals(d.backbone.structure?.conclusion, false);
  assertEquals(d.backbone.structure?.figureIntro, false);
  assertEquals(d.backbone.structure?.justified, true);
  // The traits an example shares with the format's defaults are not said.
  const usual = backboneFromDraft({
    ...DRAFT,
    traits: [
      // Page numbers unnamed either way: they stay.
      ...DRAFT.traits.filter((t) => t !== "justified" && t !== "noPageNumbers"),
      "sectionHeadings",
      "introduction",
      "conclusion",
      "figureIntroSentence",
    ],
  }).backbone;
  assertEquals(usual.structure?.headings, undefined);
  assertEquals(usual.structure?.introduction, undefined);
  assertEquals(usual.structure?.justified, undefined);
  assertEquals(usual.look.report?.pagenumbers, undefined);
  assertEquals(usual.look.report?.footer, undefined);
  assertEquals(
    d.backbone.look.report?.footerrule,
    "#ce1126 #fcd116 #009460",
  );
  assertEquals(d.backbone.cover?.masthead, ["Ministère de la Santé"]);
  assertEquals(d.backbone.length?.minPageFill, 0.3);
  assertEquals(d.backbone.charts?.preferred, ["chart", "table"]);
  assertEquals(d.backbone.widgets?.contents, undefined);
  assertEquals(d.backbone.voice?.language, "fr");
  assert(d.warnings.some((w) => w.includes("no-such-theme")));
  assert(d.warnings.some((w) => w.includes("navy")));
  assert(d.warnings.some((w) => w.includes('"bad"')));
});

Deno.test("a draft carries the example's look: colours, faces, headings, corners", () => {
  const d = backboneFromDraft({
    ...DRAFT,
    theme: "default",
    warmColor: "#C0392B",
    traits: [...DRAFT.traits, "headingsCapitals"],
  });
  assertEquals(d.backbone.look.style, {
    palette: {
      paper: "#ffffff",
      ink: "#222222",
      accent: "#15225e",
      warm: "#c0392b",
    },
    fonts: "office",
    headingCase: "uppercase",
    headingWeight: "bold",
    corners: "sharp",
  });
  // A theme on its own body takes no typefaces: the colours and corners stay
  // and the reviewer is told.
  const own = backboneFromDraft({
    ...DRAFT,
    theme: "assessment",
    traits: [...DRAFT.traits, "roundedCorners", "headingsLight"],
  });
  assertEquals(own.backbone.look.style?.fonts, undefined);
  assertEquals(own.backbone.look.style?.headingWeight, undefined);
  assertEquals(own.backbone.look.style?.corners, "round");
  assert(own.warnings.some((w) => w.includes("assessment")));
  // A stored backbone whose look no longer parses keeps the rest.
  const parsed = reportBackboneSchema.parse({
    ...d.backbone,
    look: { ...d.backbone.look, style: { fonts: "retired-pair" } },
  });
  assertEquals(parsed.look.style, undefined);
  assertEquals(parsed.look.report?.frame, "heavy");
});

Deno.test("tokens named in the example's language become the brief's own", () => {
  const d = backboneFromDraft({
    ...DRAFT,
    coverIssue: "N° : {Numéro}-DPS-{Place}-{Année}",
    coverDate: "{Mois} {Année}",
    headerText: "Bulletin de {Préfecture} · {Période} · {Autre}",
  });
  assertEquals(d.backbone.cover?.issue, "N° : {Issue}-DPS-{Place}-{Year}");
  assertEquals(d.backbone.cover?.date, "{Period} {Year}");
  // A name it does not know is left for the reviewer to see.
  assertEquals(
    d.backbone.look.report?.header,
    "Bulletin de {Place} · {Period} · {Autre}",
  );
});

Deno.test("a bulletin with no headings is briefed as one", () => {
  const b = backboneFromDraft({ ...DRAFT, frameColor: "#000080 #0070C0" })
    .backbone;
  // The labels follow the report's language.
  assertEquals(reportBackboneHeaderAttrs(b).lang, "fr");
  assertEquals(reportBackboneHeaderAttrs(b).framecolor, "#000080 #0070c0");
  const text = describeReportBackboneForBrief("Bulletin", b);
  for (
    const s of [
      "lang=fr",
      "captionstyle=bold",
      "pagenumbers=none",
      "`tone=default`",
      "`boxcolor=#c4e0a0` (its title box)",
      "`issuecolor=#548235` (its issue number's strip)",
      "NO kicker",
      "title in CAPITALS",
      "`:::signoff`{align=right}",
      "No heading over it",
      "NO section headings",
      "no introduction",
      "no conclusion",
      "No sentence announces a figure",
      "{align=justify}",
    ]
  ) assertStringIncludes(text, s);
  // A body written to it prints its labels in French and its cover
  // in its own colours.
  const body = applyReportBackboneHeader(
    `:::cover{layout=bulletin tone=default boxcolor="${b.cover?.boxColor}" issue="N°7"}\n# BULLETIN\n:::\n\n![Complétude](figure:a)\n`,
    b,
  );
  const html = renderFastrMarkdownToHtml(body, { lineAnchors: false });
  assertStringIncludes(html, "Figure 1\u00a0:");
  assertStringIncludes(html, "fm-caption--bold");
  assertStringIncludes(html, "background-color: #548235");
});

Deno.test("a FASTR report is measured into a backbone", () => {
  const body = [
    ":::report{figures=numbered frame=line numbering=sections}",
    "",
    ':::cover{layout=bulletin fill=page issue="N°07/2026"}',
    ':::logos{src="image:a image:b"}',
    "Ministère de la Santé",
    "Direction préfectorale",
    "# Bulletin",
    ":::",
    "",
    "## Complétude",
    "",
    "![Complétude](figure:a)",
    "",
    "**Analyse :** la complétude est de 100 % pour ce mois dans le district.",
    "",
    ":::signoff",
    ':::signer{label="Rédacteur"}',
    "**Nom**",
    ":::",
    ":::",
  ].join("\n");
  const m = measureReportBackbone({
    label: "Bulletin de Mamou",
    body,
    theme: "ministry",
    colors: null,
    look: { fonts: "times", corners: "soft" },
    figureTypes: ["chart"],
    pages: 2,
  });
  const b = m.backbone;
  assertEquals(b.look.theme, "ministry");
  assertEquals(b.look.style, { fonts: "times", corners: "soft" });
  assertEquals(b.look.report, { figures: "numbered", frame: "line" });
  assertEquals(b.structure?.numberedSections, true);
  assertEquals(b.cover?.layout, "bulletin");
  assertEquals(b.cover?.issue, "N°07/2026");
  // The official cover's own lines and logos.
  assertEquals(b.cover?.masthead, [
    "Ministère de la Santé",
    "Direction préfectorale",
  ]);
  assertEquals(b.cover?.logoSlots, 2);
  assertEquals(b.signoff?.labels, ["Rédacteur"]);
  // The retired masthead block is not measured as a block.
  assertEquals(b.widgets?.masthead, undefined);
  assertEquals(b.widgets?.band, "never");
  assertEquals(b.templates?.use, "never");
  assertEquals(b.charts?.preferred, ["chart"]);
  assertEquals(b.structure?.outline?.map((o) => o.role), ["Complétude"]);
  assert(m.warnings[0].includes("{Place}"));
  // A cover saved with the retired masthead block keeps its lines.
  const old = measureReportBackbone({
    label: "Ancien",
    body: [
      ":::cover{layout=bulletin}",
      ":::masthead",
      ":::logos",
      "Ministère de la Santé",
      ":::",
      "",
      "# Bulletin",
      ":::",
    ].join("\n"),
    theme: undefined,
    colors: null,
    figureTypes: [],
    pages: 1,
  }).backbone;
  assertEquals(old.cover?.masthead, ["Ministère de la Santé"]);
});

Deno.test("a page counter read into a header or footer is dropped", () => {
  // Read off a French bulletin (2026-12-09): the page number prints by
  // itself, and {n} {N} would have printed as typed.
  const d = backboneFromDraft({
    ...DRAFT,
    traits: DRAFT.traits.filter((t) => t !== "noPageNumbers"),
    headerText: "{Lieu} | Page {p} de {total}",
    footerText: "Page {n} sur {N}",
  });
  assertEquals(d.backbone.look.report?.header, "{Place}");
  assertEquals(d.backbone.look.report?.footer, undefined);
});

Deno.test("an example's section bar colour is read as a tone when it is one", () => {
  const traits: typeof DRAFT.traits = [
    ...DRAFT.traits.filter((t) => t !== "sectionBars"),
    "sectionBars",
  ];
  const read = (sectionBarColor: string) =>
    backboneFromDraft({ ...DRAFT, traits, sectionBarColor }).backbone.look
      .report?.barcolor;
  // The example's accent: the tone, so a re-theme keeps the bars readable.
  assertEquals(read(DRAFT.accentColor), "accent");
  // Another colour: as itself.
  assertEquals(read("#C00000"), "#c00000");
  // The text colour is the bars' default, and nothing: no attribute.
  assertEquals(read(DRAFT.inkColor), undefined);
  assertEquals(read(""), undefined);
});

Deno.test("an example's gridded tables are read as tables=grid", () => {
  const traits: typeof DRAFT.traits = [...DRAFT.traits, "tableGrid"];
  const b = backboneFromDraft({ ...DRAFT, traits }).backbone;
  assertEquals(b.look.report?.tables, "grid");
  assertStringIncludes(applyReportBackboneHeader("# B\n", b), "tables=grid");
  assertEquals(
    backboneFromDraft(DRAFT).backbone.look.report?.tables,
    undefined,
  );
});
