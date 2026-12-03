// ⚠️  SYNCED FROM report-forge (github.com/NicholasWillmott/report-forge)
// ⚠️  DO NOT EDIT HERE - changes are overwritten on the next sync.
//     Edit the report-forge repo, then run its ./sync.

// Pins a document's own look over its theme (engine/report_fastr_looks.ts):
// that it resolves without touching the registry, that only a measured type
// applies, and that every export reads it.
//
// Run: deno test -A report-forge/tests/report_fastr_looks_test.ts

import {
  assert,
  assertEquals,
  assertNotEquals,
  assertStringIncludes,
} from "@std/assert";
import JSZip from "jszip";
import { Packer } from "docx";
import { buildFastrReportCss } from "../engine/report_fastr_css.ts";
import { FASTR_LOOK_FITS } from "../engine/report_fastr_look_fits.ts";
import { fastrLookNotes } from "../engine/report_fastr_look_notes.ts";
import {
  FASTR_FONT_PAIR_IDS,
  FASTR_FONT_PAIRS,
  FASTR_HEADING_OUTSIDE_COVER_RE,
  FASTR_LOOK_COMPACT_HEADINGS,
  type FastrLook,
  fastrLookFitKey,
  fastrLookKey,
  fastrLookMatrix,
  fastrLookProblems,
  fastrResolveThemeTokens,
  normalizeFastrLook,
} from "../engine/report_fastr_looks.ts";
import {
  FASTR_HEADING_TAGS,
  FASTR_REPORT_THEMES,
  FASTR_THEME_TOKENS,
  fastrChartPalette,
  fastrHeadingFit,
  fastrHeadingStyle,
  fastrThemeTokens,
} from "../engine/report_fastr_themes.ts";
import {
  buildFastrWordDocument,
  createFastrMarkdownIt,
} from "../engine/mod.ts";

Deno.test("no look, or an empty one, is the theme exactly", () => {
  for (const theme of FASTR_REPORT_THEMES) {
    assert(fastrResolveThemeTokens(theme) === fastrThemeTokens(theme));
    assert(fastrResolveThemeTokens(theme, {}) === fastrThemeTokens(theme));
    assertEquals(
      buildFastrReportCss(theme, undefined, "", { look: {} }),
      buildFastrReportCss(theme),
    );
  }
});

Deno.test("resolving a look leaves the registry as it was", () => {
  const before = JSON.stringify(FASTR_THEME_TOKENS.default);
  const t = fastrResolveThemeTokens("default", {
    palette: { accent: "#aa3322" },
    fonts: "office",
    corners: "sharp",
  });
  assertEquals(t.accent, "#aa3322");
  assertEquals(t.radius, "0px");
  assertStringIncludes(t.fontBody, "Carlito");
  assertEquals(JSON.stringify(FASTR_THEME_TOKENS.default), before);
  assertNotEquals(fastrThemeTokens("default").fontBody, t.fontBody);
});

Deno.test("normalizeFastrLook drops what it cannot use", () => {
  assertEquals(normalizeFastrLook(null), undefined);
  assertEquals(normalizeFastrLook({ fonts: "comic-sans" }), undefined);
  assertEquals(
    normalizeFastrLook({
      palette: { paper: "#FFFFFF", ink: "red", accent: "#12345" },
      headingCase: "uppercase",
      corners: "round",
      extra: 1,
    }),
    { palette: { paper: "#ffffff" }, headingCase: "uppercase", corners: "round" },
  );
  assertEquals(
    fastrLookKey({ corners: "soft", fonts: "times" }),
    fastrLookKey({ fonts: "times", corners: "soft" }),
  );
});

Deno.test("a dark paper turns the tints the other way", () => {
  const t = fastrResolveThemeTokens("default", {
    palette: { paper: "#101820", ink: "#f2f2f2" },
  });
  assertEquals(t.scheme, "dark");
  assertEquals(t.page, "#101820");
});

Deno.test("every look the harness lists has measured fits", () => {
  const missing: string[] = [];
  for (const theme of FASTR_REPORT_THEMES) {
    for (const look of fastrLookMatrix(theme)) {
      const key = fastrLookFitKey(theme, look)!;
      if (FASTR_LOOK_FITS[key] === undefined) missing.push(key);
      assertEquals(fastrLookProblems(theme, look), []);
    }
  }
  assertEquals(missing, []);
  for (const pair of FASTR_FONT_PAIR_IDS) {
    assertStringIncludes(FASTR_FONT_PAIRS[pair].fontImport, "fonts.googleapis");
  }
});

Deno.test("a measured look sets its face at its fits", () => {
  const look: FastrLook = { fonts: "times", headingWeight: "bold" };
  const fit = FASTR_LOOK_FITS[fastrLookFitKey("default", look)!];
  const t = fastrResolveThemeTokens("default", look);
  assertEquals(t.bodyTracking, fit.bodyTracking);
  assertEquals(t.textFit, fit.textFit);
  assertStringIncludes(t.fontHeading, "Tinos");
  assertStringIncludes(
    buildFastrReportCss("default", undefined, "", { look }),
    "family=Tinos",
  );
});

Deno.test("a theme on its own body takes colours and corners, never type", () => {
  const look: FastrLook = {
    fonts: "office",
    palette: { accent: "#336699" },
    corners: "round",
  };
  assertEquals(fastrLookProblems("assessment", look).length, 1);
  const t = fastrResolveThemeTokens("assessment", look);
  assertEquals(t.fontBody, fastrThemeTokens("assessment").fontBody);
  assertEquals(t.accent, "#336699");
  assertEquals(t.radius, "10px");
  // Colours and corners alone are fine anywhere.
  assertEquals(
    fastrLookProblems("assessment", { palette: { accent: "#336699" } }),
    [],
  );
});

Deno.test("a look's colours reach the chart palette", () => {
  const tokens = fastrResolveThemeTokens("ministry", {
    palette: { accent: "#7a1f5c", warm: "#c76b1d" },
  });
  const p = fastrChartPalette("ministry", undefined, tokens);
  assertEquals(p.good, "#7a1f5c");
  assertEquals(p.bad, "#c76b1d");
  assertEquals(p.series[0], "#7a1f5c");
});

Deno.test("the Word export names a look's faces", async () => {
  const body = "# Title\n\nSome text.\n";
  const doc = buildFastrWordDocument({
    tokens: createFastrMarkdownIt().parse(body, {}),
    body,
    title: "T",
    theme: "default",
    look: { fonts: "word-classic" },
    footer: { title: "T", pageWord: "Page", ofWord: "of" },
    figure: () => undefined,
    image: () => undefined,
  });
  const zip = await JSZip.loadAsync(
    await (await Packer.toBlob(doc)).arrayBuffer(),
  );
  const xml = await zip.file("word/document.xml")!.async("string");
  assertStringIncludes(xml, "Carlito");
  assertStringIncludes(xml, "Caladea");
});

// The last line of the sheet's vars block for a heading level.
function headingSizeVar(css: string, tag: string): string {
  return new RegExp(`--fm-${tag}-size: ([^;]+);`).exec(css)?.[1] ?? "";
}

Deno.test("a look's heading colour and alignment are rules after the theme's own", () => {
  const plain = buildFastrReportCss("ministry");
  // Ministry centres its h1 and colours its h2 itself.
  assertStringIncludes(plain, "h1 { text-align: center; }");
  assertEquals(plain.includes(":where(:not(.fm-cover h1))"), false);

  const look: FastrLook = { headingColor: "accent", headingAlign: "left" };
  const css = buildFastrReportCss("ministry", undefined, "", { look });
  const sel = FASTR_HEADING_TAGS.map((t) => `${t}:where(:not(.fm-cover ${t}))`)
    .join(", ");
  const color = `${sel} { color: var(--fm-accent-text); }`;
  const align = `${sel} { text-align: left; }`;
  assertStringIncludes(css, color);
  assertStringIncludes(css, align);
  // After the theme's own heading rules, so at equal specificity they win.
  assert(css.indexOf(align) > css.indexOf("h1 { text-align: center; }"));
  // Nothing else in the sheet moved: the look's two rules are all it adds.
  const lines = (sheet: string) =>
    sheet.split("\n").filter((l) => l.trim().length > 0);
  assertEquals(
    lines(css).filter((l) => l !== color && l !== align),
    lines(plain),
  );

  // "ink" and "center" are rules too: they overrule a theme that says
  // otherwise.
  const other = buildFastrReportCss("ministry", undefined, "", {
    look: { headingColor: "ink", headingAlign: "center" },
  });
  assertStringIncludes(other, `${sel} { color: var(--fm-ink); }`);
  assertStringIncludes(other, `${sel} { text-align: center; }`);

  // A scoped sheet (the editor's surface, a picker tile) scopes every
  // selector of the list, and the live surface's re-targeting drops the
  // cover suffix to reach the editor's heading lines.
  const scoped = buildFastrReportCss("default", undefined, ".scope", { look });
  const scopedSel = FASTR_HEADING_TAGS.map((t) =>
    `.scope ${t}:where(:not(.fm-cover ${t}))`
  ).join(", ");
  assertStringIncludes(scoped, `${scopedSel} { text-align: left; }`);
  assertEquals(
    scopedSel.replace(FASTR_HEADING_OUTSIDE_COVER_RE, ""),
    FASTR_HEADING_TAGS.map((t) => `.scope ${t}`).join(", "),
  );
});

Deno.test("compact headings re-cut the section levels and keep the fits", () => {
  const base = fastrThemeTokens("default");
  const t = fastrResolveThemeTokens("default", { headingScale: "compact" });
  for (const tag of FASTR_HEADING_TAGS) {
    const cut = fastrHeadingStyle(t, tag);
    const was = fastrHeadingStyle(base, tag);
    assertEquals(cut.size, FASTR_LOOK_COMPACT_HEADINGS[tag] ?? was.size);
    assertEquals(cut.weight, was.weight);
    assertEquals(cut.lineHeight, was.lineHeight);
  }
  // Smaller than the theme's cut, and still in order.
  const em = (tag: "h1" | "h2" | "h3" | "h4") =>
    Number.parseFloat(fastrHeadingStyle(t, tag).size);
  assert(em("h1") < Number.parseFloat(fastrHeadingStyle(base, "h1").size));
  assert(em("h1") > em("h2") && em("h2") > em("h3") && em("h3") > em("h4"));
  // "normal" is the theme's cut.
  const normal = fastrResolveThemeTokens("default", { headingScale: "normal" });
  assertEquals(normal.headings, base.headings);
  assertEquals(
    buildFastrReportCss("default", undefined, "", {
      look: { headingScale: "normal" },
    }),
    buildFastrReportCss("default"),
  );

  // With a measured type the cut is divided by the same fit as the default
  // cut is: a fit is a ratio of widths, whatever the size.
  const typed: FastrLook = { fonts: "times", headingWeight: "regular" };
  const plain = fastrResolveThemeTokens("default", typed);
  const compact = fastrResolveThemeTokens("default", {
    ...typed,
    headingScale: "compact",
  });
  assertEquals(compact.headingFit, plain.headingFit);
  const fit = fastrHeadingFit(compact, "h1");
  assertEquals(
    fastrHeadingStyle(compact, "h1").size,
    `${Number((1.35 / fit).toFixed(4))}em`,
  );
  assertEquals(fastrLookProblems("default", { headingScale: "compact" }), []);
  // A theme on its own body takes it too: it needs no fit.
  assertEquals(
    fastrLookProblems("assessment", {
      headingScale: "compact",
      headingColor: "accent",
      headingAlign: "center",
    }),
    [],
  );
  const css = buildFastrReportCss("default", undefined, "", {
    look: { headingScale: "compact" },
  });
  assertEquals(headingSizeVar(css, "h1"), "1.35em");
  assertEquals(headingSizeVar(css, "h2"), "1.18em");
  assertEquals(headingSizeVar(css, "h4"), "1em");
});

Deno.test("the heading traits are normalised, keyed and memoised apart", () => {
  assertEquals(
    normalizeFastrLook({
      headingColor: "accent",
      headingAlign: "middle",
      headingScale: "tiny",
    }),
    { headingColor: "accent" },
  );
  const keys = new Set([
    fastrLookKey({}),
    fastrLookKey({ headingColor: "accent" }),
    fastrLookKey({ headingColor: "ink" }),
    fastrLookKey({ headingAlign: "center" }),
    fastrLookKey({ headingScale: "compact" }),
    fastrLookKey({ headingColor: "accent", headingScale: "compact" }),
  ]);
  assertEquals(keys.size, 6);
  // A look stored before the traits existed reads as it did.
  const old: unknown = {
    fonts: "office",
    headingWeight: "regular",
    corners: "soft",
  };
  assertEquals(normalizeFastrLook(old), old as FastrLook);
  const a = fastrResolveThemeTokens("default", { headingColor: "accent" });
  const b = fastrResolveThemeTokens("default", { headingColor: "ink" });
  assertEquals(a.headingColor, "accent");
  assertEquals(b.headingColor, "ink");
  assertEquals(fastrThemeTokens("default").headingColor, undefined);
});

Deno.test("an accent too pale for text is noted, not refused", () => {
  assertEquals(
    fastrLookNotes("default", { headingColor: "accent" }),
    [],
  );
  const pale: FastrLook = {
    headingColor: "accent",
    palette: { accent: "#ffff66" },
  };
  assertEquals(fastrLookProblems("default", pale), []);
  assertEquals(fastrLookNotes("default", pale).length, 1);
  assertStringIncludes(fastrLookNotes("default", pale)[0], "#ffff66");
  // Only when the look asks for accent headings.
  assertEquals(
    fastrLookNotes("default", { palette: { accent: "#ffff66" } }),
    [],
  );
});

Deno.test("the Word export colours and centres a look's headings, never a cover's", async () => {
  const body =
    ":::cover\n# Cover\n:::\n\n# Section\n\nText.\n\n## Left {align=left}\n\nText.\n";
  const build = async (look?: FastrLook) => {
    const doc = buildFastrWordDocument({
      tokens: createFastrMarkdownIt().parse(body, {}),
      body,
      title: "T",
      theme: "default",
      look,
      footer: { title: "T", pageWord: "Page", ofWord: "of" },
      figure: () => undefined,
      image: () => undefined,
    });
    const zip = await JSZip.loadAsync(
      await (await Packer.toBlob(doc)).arrayBuffer(),
    );
    return await zip.file("word/document.xml")!.async("string");
  };
  // One paragraph's XML, by its text.
  const para = (xml: string, text: string) =>
    xml.split("<w:p>").find((p) => p.includes(`>${text}<`)) ?? "";
  const plain = await build();
  const look = await build({
    headingColor: "accent",
    headingAlign: "center",
    headingScale: "compact",
  });
  const accent = fastrThemeTokens("default").accent.slice(1);
  const ink = fastrThemeTokens("default").ink.slice(1);
  assertStringIncludes(para(plain, "Section"), `w:val="${ink}"`);
  assertEquals(
    para(plain, "Section").includes('<w:jc w:val="center"/>'),
    false,
  );
  assertStringIncludes(para(look, "Section"), `w:val="${accent}"`);
  assertStringIncludes(para(look, "Section"), '<w:jc w:val="center"/>');
  // A heading's own alignment wins, and it is still coloured.
  assertStringIncludes(para(look, "Left"), '<w:jc w:val="left"/>');
  assertStringIncludes(para(look, "Left"), `w:val="${accent}"`);
  // The cover's title is as it was.
  assertEquals(para(look, "Cover"), para(plain, "Cover"));
  // Compact: the section heading is set smaller (half-points).
  const size = (p: string) =>
    Number(/<w:sz w:val="(\d+)"\/>/.exec(p)?.[1] ?? "0");
  assert(size(para(look, "Section")) < size(para(plain, "Section")));
  assert(size(para(look, "Section")) > 0);
});
