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
import {
  FASTR_FONT_PAIR_IDS,
  FASTR_FONT_PAIRS,
  type FastrLook,
  fastrLookFitKey,
  fastrLookKey,
  fastrLookMatrix,
  fastrLookProblems,
  fastrResolveThemeTokens,
  normalizeFastrLook,
} from "../engine/report_fastr_looks.ts";
import {
  FASTR_REPORT_THEMES,
  FASTR_THEME_TOKENS,
  fastrChartPalette,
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
