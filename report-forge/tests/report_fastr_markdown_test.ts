// ⚠️  SYNCED FROM report-forge (github.com/NicholasWillmott/report-forge)
// ⚠️  DO NOT EDIT HERE - changes are overwritten on the next sync.
//     Edit the report-forge repo, then run its ./sync.

// Pins FASTR Markdown: the `:::` container syntax (report-forge/engine/fastr_markdown_blocks.ts),
// its markdown-it compiler (report-forge/engine/report_fastr_markdown.ts), the theme
// stylesheets (report-forge/engine/report_fastr_css.ts) and the format's place in the shared
// report helpers. The compiled HTML feeds the SAME sanitize → iframe → export
// funnel as html-format reports, so what survives DOMPurify is part of the
// contract, not an implementation detail.
//
// Run: deno test -A report-forge/tests/report_fastr_markdown_test.ts

import {
  assert,
  assertAlmostEquals,
  assertEquals,
  assertStringIncludes,
} from "@std/assert";
import {
  collapseFastrBlankRuns,
  containerHtmlFor,
  FASTR_BLOCK_NAMES,
  FASTR_COVER_LAYOUTS,
  FASTR_FIGURE_PAGE_CEILING,
  FASTR_FIGURE_RESERVE_VAR,
  FASTR_INK_ROLES,
  FASTR_TONES,
  fastrContainerStackUpTo,
  fastrFigureShare,
  fastrFigureWidthOfClass,
  fastrFigureWidthOfLine,
  fastrLogoImageIds,
  fastrOpenFenceOnLine,
  fastrToneOf,
  isDarkCssBackground,
  isDarkCssColor,
  isFastrLeafBlock,
  listFastrContainerDefects,
  listFastrLiteralBackgrounds,
  listFastrNestedStats,
  logosSnippet,
  parseContainerAttrs,
  parseContainerFence,
  parseFastrMarkAttrs,
  readFastrDocumentSettings,
  safeCssBackground,
  safeCssColor,
  safeCssGradient,
  scanContainerLines,
  serializeContainerFence,
  serializeFastrMarkAttrs,
  updateContainerFenceLine,
  updateEmbedLineAttrs,
} from "../engine/fastr_markdown_blocks.ts";
import {
  fastrBodyReferences,
  fastrDocumentOutline,
  renderFastrMarkdownToHtml,
} from "../engine/report_fastr_markdown.ts";
import {
  buildFastrCoverTileCss,
  buildFastrEditorSurfaceCss,
  buildFastrReportCss,
  buildFastrStructureCss,
  buildFastrThemeVarsCss,
  fastrAllFontImportsCss,
} from "../engine/report_fastr_css.ts";
import {
  coverSnippet,
  FASTR_COVER_PRESETS,
} from "../engine/fastr_markdown_edits.ts";
import {
  FASTR_GROUNDS,
  FASTR_REPORT_THEMES,
  FASTR_THEME_TOKENS,
  fastrChartPalette,
} from "../engine/report_fastr_themes.ts";

import {
  findReportEmbeds,
  referencedReportEmbedIds,
} from "../engine/embeds.ts";
import {
  findReportHeadings,
  spliceReportSection,
} from "../engine/report_sections.ts";

const render = (md: string) =>
  renderFastrMarkdownToHtml(md, { lineAnchors: false });

// ── Fence parsing ────────────────────────────────────────────────────────────

Deno.test("parseContainerFence: opens, closes, and non-fences", () => {
  assertEquals(parseContainerFence(":::callout"), {
    kind: "open",
    markerLength: 3,
    name: "callout",
    attrs: {},
  });
  assertEquals(parseContainerFence("::::tiles"), {
    kind: "open",
    markerLength: 4,
    name: "tiles",
    attrs: {},
  });
  assertEquals(parseContainerFence(":::"), {
    kind: "close",
    markerLength: 3,
  });
  // Two colons is not a fence; a bare fence with attributes is neither an open
  // (no name) nor a close, so it stays ordinary text.
  assertEquals(parseContainerFence("::"), undefined);
  assertEquals(parseContainerFence(":::{x=1}"), undefined);
  assertEquals(parseContainerFence("text :::callout"), undefined);
});

Deno.test("parseContainerAttrs: quoted values, bare values and flags", () => {
  assertEquals(
    parseContainerAttrs(
      `{kind=warning title="Two words" accent cols=3 dir='up'}`,
    ),
    { kind: "warning", title: "Two words", accent: true, cols: "3", dir: "up" },
  );
  assertEquals(parseContainerAttrs("{}"), {});
});

// ── Markup ───────────────────────────────────────────────────────────────────

Deno.test("containerHtmlFor: known blocks carry their taxonomy classes", () => {
  assertEquals(
    containerHtmlFor("callout", { kind: "warning" }).className,
    "fm-callout fm-callout--warning",
  );
  // An unknown kind falls back rather than emitting a bogus modifier class.
  assertEquals(
    containerHtmlFor("callout", { kind: "purple" }).className,
    "fm-callout fm-callout--note",
  );
  assertEquals(containerHtmlFor("tiles", {}).className, "fm-tiles fm-tiles--3");
  assertEquals(
    containerHtmlFor("tiles", { cols: "9" }).className,
    "fm-tiles fm-tiles--4",
  );
  assertEquals(containerHtmlFor("quote", {}).tag, "blockquote");
  assertEquals(
    containerHtmlFor("col", { span: "2" }).className,
    "fm-col fm-col--span2",
  );
  // Unknown names still group their content instead of swallowing it.
  assertEquals(containerHtmlFor("wat", {}).tag, "div");
  assertStringIncludes(containerHtmlFor("wat", {}).className, "fm-block");
});

Deno.test("containerHtmlFor: attribute text is entity-escaped", () => {
  const h = containerHtmlFor("callout", { title: `<script>x</script>` });
  assertStringIncludes(h.leadingHtml, "&lt;script&gt;");
  assert(!h.leadingHtml.includes("<script>"));
});

Deno.test("stat, contents, pagebreak, logos and report are leaf blocks: one line, no closing fence", () => {
  const leaves = ["stat", "contents", "pagebreak", "logos", "report"];
  for (const name of leaves) assert(isFastrLeafBlock(name));
  for (const name of FASTR_BLOCK_NAMES) {
    if (!leaves.includes(name)) assert(!isFastrLeafBlock(name));
  }
  const html = render(
    `:::stat{value="64%" label="ANC4" delta="+3pp" dir=up}\n`,
  );
  assertStringIncludes(html, `<div class="fm-stat"`);
  assertStringIncludes(html, `<div class="fm-stat__value">64%</div>`);
  assertStringIncludes(html, `fm-stat__delta--up">+3pp</div>`);
  assertStringIncludes(html, "</div>");
});

// ── Compiler ─────────────────────────────────────────────────────────────────

Deno.test("containers nest at the same marker length", () => {
  const html = render(
    `:::columns{cols=2}\n:::col\n:::callout{kind=note}\ndeep\n:::\n:::\n:::col\nb\n:::\n:::\n`,
  );
  assertStringIncludes(html, `<div class="fm-columns fm-columns--2">`);
  assertStringIncludes(html, `<div class="fm-callout fm-callout--note">`);
  // Two cols opened and closed, plus the callout and the wrapper.
  assertEquals(html.match(/<div class="fm-col">/g)?.length, 2);
});

Deno.test("a fence interrupts a paragraph", () => {
  const html = render("Text line\n:::callout{kind=info}\nInside\n:::\nAfter\n");
  assertStringIncludes(html, "<p>Text line</p>");
  assertStringIncludes(html, `<div class="fm-callout fm-callout--info">`);
  assertStringIncludes(html, "<p>After</p>");
});

Deno.test("an unclosed container runs to EOF and is reported as a defect", () => {
  const md = "# T\n\n:::tiles{cols=2}\n:::card\nx\n";
  const html = render(md);
  assertStringIncludes(html, `<div class="fm-tiles fm-tiles--2">`);
  assertStringIncludes(html, `<div class="fm-card">`);
  assertEquals(listFastrContainerDefects(md).map((d) => d.line), [3, 4]);
});

Deno.test("a stray close and an unknown block name are defects", () => {
  assertEquals(listFastrContainerDefects("# T\n\n:::\n").length, 1);
  const unknown = listFastrContainerDefects(":::wat\ny\n:::\n");
  assertEquals(unknown.length, 1);
  assertStringIncludes(unknown[0].message, "Unknown block");
});

Deno.test("listFastrLiteralBackgrounds finds literals, never tones", () => {
  const md = [
    ":::report{background=muted}",
    ":::band{tone=ink}",
    "x",
    ":::",
    ':::card{bg="#0b3d2e"}',
    "y",
    ":::",
    ':::cover{background="linear-gradient(180deg,#111,#222)"}',
    "# t",
    ":::",
    ":::callout{bg=image:abc overlay=dark}",
    "z",
    ":::",
    "```",
    ':::card{bg="#ffffff"}',
    "```",
  ].join("\n");
  assertEquals(listFastrLiteralBackgrounds(md), [
    { line: 5, attr: "bg", value: "#0b3d2e" },
    { line: 8, attr: "bg", value: "linear-gradient(180deg,#111,#222)" },
    { line: 11, attr: "bg", value: "image:abc" },
  ]);
  assertEquals(listFastrLiteralBackgrounds(":::band{tone=warm}\nx\n:::\n"), []);
});

Deno.test("fences inside a code block are literal text", () => {
  assertEquals(listFastrContainerDefects("```\n:::tiles\n```\n"), []);
  const html = render("```\n:::tiles\n```\n");
  assertStringIncludes(html, "<pre><code>:::tiles");
  assert(!html.includes("fm-tiles"));
});

Deno.test("an embed alone on a line becomes a captioned figure", () => {
  const html = render("![Trend in ANC4](figure:abc-123)\n");
  assertStringIncludes(html, `<figure class="fm-figure">`);
  assertStringIncludes(html, `<img src="figure:abc-123" alt="Trend in ANC4">`);
  assertStringIncludes(
    html,
    `<figcaption class="fm-figure__caption">Trend in ANC4</figcaption>`,
  );
  // No caption → no empty figcaption.
  assert(!render("![](figure:abc)\n").includes("figcaption"));
  // A plain web image is NOT an embed and stays an ordinary paragraph.
  assert(!render("![alt](https://e.org/a.png)\n").includes("fm-figure"));
});

Deno.test("line anchors are markdown source lines, 0-based", () => {
  const html = renderFastrMarkdownToHtml(
    "# H\n\nPara\n\n:::callout{kind=note}\nIn\n:::\n",
    { lineAnchors: true },
  );
  assertStringIncludes(html, `<h1 class="fm-top" data-line="0">`);
  assertStringIncludes(html, `<p data-line="2" data-line-end="2">`);
  assertStringIncludes(html, `data-line="4"`);
  // A paragraph's end is the parser's: a heading straight under it (no
  // blank line between) ends it, as under a cover's ministry lines.
  const cover = renderFastrMarkdownToHtml(
    ":::cover{layout=letterhead}\nRépublique\nMinistère\n# Title\n:::\n",
    { lineAnchors: true },
  );
  assertStringIncludes(cover, `data-line="1" data-line-end="2"`);
  // Off by default, so exports and diffs stay clean.
  assert(!render("# H\n").includes("data-line"));
});

// ── Sections ─────────────────────────────────────────────────────────────────

const SECTIONED = `# Report

Intro.

## Findings

Text.

:::tiles{cols=2}
:::card{title="A"}
### Inner heading
x
:::
:::

More text.

## Recommendations

Do things.
`;

Deno.test("headings inside a container are not addressable sections", () => {
  const texts = findReportHeadings(SECTIONED).map((h) => h.text);
  assertEquals(texts, ["Report", "Findings", "Recommendations"]);
});

Deno.test("a section splice never cuts a container in half", () => {
  const res = spliceReportSection(
    SECTIONED,
    "Findings",
    "## Findings\n\nReplaced.\n",
    undefined,
  );
  assert(!("error" in res));
  assert(!res.newBody.includes(":::"));
  assertStringIncludes(res.newBody, "## Recommendations");
  assertEquals(listFastrContainerDefects(res.newBody), []);
});

Deno.test("embed helpers find a token inside a block", () => {
  const body = ":::card\n![Cap](figure:abc)\n:::\n";
  const refs = findReportEmbeds(body);
  assertEquals(refs.length, 1);
  assertEquals(refs[0].id, "abc");
  assertEquals(refs[0].caption, "Cap");
});

// ── Themes ───────────────────────────────────────────────────────────────────

Deno.test("every theme builds a stylesheet, scoped and unscoped", () => {
  for (const theme of FASTR_REPORT_THEMES) {
    const css = buildFastrReportCss(theme);
    // @import must lead the sheet or the browser drops it.
    if (FASTR_THEME_TOKENS[theme].fontImport.length > 0) {
      assert(css.startsWith("@import"), `${theme} font import is not first`);
    }
    assertStringIncludes(css, "--fm-accent:");
    assertStringIncludes(css, ".fm-callout {");
    assertStringIncludes(css, ".fm-stat__value {");

    const scoped = buildFastrReportCss(theme, undefined, ".tile", {
      omitFontImport: true,
    });
    assert(!scoped.includes("@import"));
    assertStringIncludes(scoped, ".tile .fm-callout {");
    // Nothing may escape the scope onto the app's own document.
    assert(!/(^|\n)\.fm-/.test(scoped), `${theme} leaks an unscoped rule`);
    assert(
      !/(^|\n)(html|body|h1) /.test(scoped),
      `${theme} leaks an element rule`,
    );
  }
});

Deno.test("a custom style's palette overrides the theme's", () => {
  const css = buildFastrReportCss("swiss", {
    page: "#101010",
    ink: "#fafafa",
    accent: "#00ffcc",
  });
  assertStringIncludes(css, "--fm-page: #101010;");
  assertStringIncludes(css, "--fm-ink: #fafafa;");
  assertStringIncludes(css, "--fm-accent: #00ffcc;");
});

Deno.test("font imports are deduped for a concatenated multi-theme sheet", () => {
  const all = fastrAllFontImportsCss();
  const lines = all.split("\n").filter((l) => l.length > 0);
  assertEquals(lines.length, new Set(lines).size);
  assert(lines.every((l) => l.startsWith("@import")));
});

// ── Blank lines as space ────────────────────────────────────────────────────

Deno.test("an AI body's blank-line runs collapse to the separator, outside code", () => {
  assertEquals(collapseFastrBlankRuns("a\n\n\n\nb\n"), "a\n\nb\n");
  assertEquals(collapseFastrBlankRuns("a\n\nb\n"), "a\n\nb\n");
  assertEquals(
    collapseFastrBlankRuns(":::band\n\n\ntext\n:::\n\n\n\nb"),
    ":::band\n\ntext\n:::\n\nb",
  );
  // A code fence keeps its blank lines: they are content there.
  assertEquals(
    collapseFastrBlankRuns("```\na\n\n\nb\n```\n\n\nc"),
    "```\na\n\n\nb\n```\n\nc",
  );
  // Whitespace-only lines are blank lines.
  assertEquals(collapseFastrBlankRuns("a\n  \n\t\nb"), "a\n  \nb");
  assertEquals(collapseFastrBlankRuns(""), "");
});

Deno.test("a blank line beyond the separator is a line of space, anchored to its source line", () => {
  const html = (body: string) =>
    renderFastrMarkdownToHtml(body, { lineAnchors: true });
  const spaces = (out: string) =>
    [...out.matchAll(/<div class="fm-space" data-line="(\d+)"><\/div>/g)].map((
      m,
    ) => Number(m[1]));
  // One blank line is the paragraph separator: nothing.
  assertEquals(spaces(html("a\n\nb\n")), []);
  // Each further one is a line of space, on its own source line.
  assertEquals(spaces(html("a\n\n\n\nb\n")), [2, 3]);
  // Leading blank lines render nothing (the editor collapses them), and
  // the silent header does not start the count.
  assertEquals(spaces(html("\n\n\na\n")), []);
  assertEquals(spaces(html(":::report{width=wide}\n\n\n\na\n")), []);
  // Trailing blank lines are nothing: no content follows them, and a line
  // of space at the end of a full page would open an empty last page.
  assertEquals(spaces(html("a\n\n\n")), []);
  // Inside a container the fence line is the block's own; after it, the same
  // rule. After the closing fence, the same rule.
  assertEquals(spaces(html(":::band\n\n\ntext\n:::\n\n\nb\n")), [2, 6]);
  // A list and a heading consume their lines like a paragraph.
  assertEquals(spaces(html("## H\n\n\n- a\n- b\n\n\n\nc\n")), [2, 6, 7]);
  // The space survives the sanitizer with its anchor (report_html_sanitize_test
  // pins that) and carries no text, so a page can start on it.
  assertStringIncludes(
    html("a\n\n\nb\n"),
    '<div class="fm-space" data-line="2"></div>',
  );
});

// ── Backgrounds: tones, literals and images ─────────────────────────────────

Deno.test("tone is understood by every block and names a role, not a colour", () => {
  for (const tone of FASTR_TONES) {
    const cls = containerHtmlFor("band", { tone }).className;
    if (tone === "default") {
      assert(!cls.includes("fm-tone"), "default must add no tone class");
    } else {
      assertStringIncludes(cls, `fm-tone fm-tone--${tone}`);
    }
    // No literal colour ever reaches the markup for a tone.
    assertEquals(containerHtmlFor("band", { tone }).style, "");
  }
  assertStringIncludes(
    containerHtmlFor("card", { tone: "ink" }).className,
    "fm-card fm-tone fm-tone--ink",
  );
  // An unknown tone degrades to the mildest one rather than emitting a class
  // no stylesheet defines.
  assertStringIncludes(
    containerHtmlFor("band", { tone: "chartreuse" }).className,
    "fm-tone--paper",
  );
});

Deno.test("the retired tone spellings still render, each as one of the four", () => {
  for (
    const [old, now] of [
      ["muted", "paper"],
      ["solid", "accent"],
      ["dark", "ink"],
      ["inverse", "ink"],
      ["gradient", "ink"],
      ["danger", "warm"],
      ["warning", "warm"],
      // `cool` and `success` named the cool pole, retired 2026-09-18: the
      // good news is the accent now, and an old body still renders.
      ["cool", "accent"],
      ["success", "accent"],
      ["info", "accent"],
    ] as const
  ) {
    assertEquals(fastrToneOf(old), now);
    assertEquals(fastrToneOf(old.toUpperCase()), now);
    assertStringIncludes(
      containerHtmlFor("band", { tone: old }).className,
      `fm-tone fm-tone--${now}`,
    );
    assertEquals(
      listFastrContainerDefects(`:::band{tone=${old}}\nx\n:::\n`),
      [],
    );
  }
  assertEquals(fastrToneOf("chartreuse"), undefined);
  assertEquals(fastrToneOf(true), undefined);
  // The card's historical flag is the accent tone.
  assertStringIncludes(
    containerHtmlFor("card", { accent: true }).className,
    "fm-card fm-tone fm-tone--accent",
  );
  // The page background takes an old spelling too.
  assertStringIncludes(
    readFastrDocumentSettings(":::report{background=muted}\n").className,
    "fm-tone--paper",
  );
});

Deno.test("a literal bg is validated and its ink follows the luminance", () => {
  const dark = containerHtmlFor("band", { bg: "#0b3d2e" });
  assertEquals(dark.style, "background-color: #0b3d2e");
  assertStringIncludes(dark.className, "fm-ink--light");

  const light = containerHtmlFor("band", { bg: "#fef3c7" });
  assertStringIncludes(light.className, "fm-ink--dark");

  // An explicit ink wins over the luminance guess.
  assertStringIncludes(
    containerHtmlFor("band", { bg: "#fef3c7", ink: "light" }).className,
    "fm-ink--light",
  );

  // Anything that is not a colour literal is dropped — the style attribute
  // must never become a second declaration.
  assertEquals(safeCssColor("url(x)"), undefined);
  assertEquals(safeCssColor("red; background-image: url(x)"), undefined);
  assertEquals(safeCssColor("#0b3d2e"), "#0b3d2e");
  assertEquals(safeCssColor("rgb(11 61 46)"), "rgb(11 61 46)");
  assertEquals(containerHtmlFor("band", { bg: "url(evil.png)" }).style, "");

  assertEquals(isDarkCssColor("#000"), true);
  assertEquals(isDarkCssColor("#fff"), false);
  assertEquals(isDarkCssColor("not-a-colour"), undefined);
});

Deno.test("bg=image resolves through the image registry, not the stylesheet", () => {
  const h = containerHtmlFor("band", { bg: "image:abc-123" });
  assertStringIncludes(h.extraAttrs, 'data-bg-image="image:abc-123"');
  assertStringIncludes(h.className, "fm-has-bgimage");
  // A photo gets a scrim and light ink unless told otherwise.
  assertStringIncludes(h.className, "fm-overlay--dark");
  assertStringIncludes(h.className, "fm-ink--light");
  assertEquals(h.style, "");
  assertStringIncludes(
    containerHtmlFor("band", { bg: "image:abc", overlay: "none" }).className,
    "fm-has-bgimage",
  );
  assert(
    !containerHtmlFor("band", { bg: "image:abc", overlay: "none" }).className
      .includes("fm-overlay"),
  );
  // The source token stays in the body, so the orphan prune keeps the asset.
  const body = ":::band{bg=image:abc-123}\nx\n:::\n";
  assert(referencedReportEmbedIds(body, "any").images.has("abc-123"));
});

Deno.test("literal colours are listed from blocks AND phrase marks, with their attribute", () => {
  const body = [
    ':::band{bg="#101010"}',
    "Text [hot]{color=#c62828} and [lit]{highlight=yellow} and [role]{.danger}.",
    ":::",
    ":::callout{tone=paper}",
    "A tone is not a literal.",
    ":::",
    "```",
    ':::band{bg="#000"}',
    "```",
  ].join("\n");
  const found = listFastrLiteralBackgrounds(body);
  assertEquals(found, [
    { line: 1, attr: "bg", value: "#101010" },
    { line: 2, attr: "color", value: "#c62828" },
    { line: 2, attr: "highlight", value: "yellow" },
  ]);
});

Deno.test("the document header carries print setup and section numbering", () => {
  // Defaults, with no header at all.
  const bare = readFastrDocumentSettings("# Hi\n");
  assertEquals(bare.page, {
    size: "a4",
    orientation: "portrait",
    margin: "normal",
  });
  assertStringIncludes(
    bare.pageCss,
    "@page { size: 210mm 297mm; margin: 18mm; }",
  );
  assertEquals(bare.className, "");
  // Landscape letter with wide margins, and numbering on.
  const set = readFastrDocumentSettings(
    ":::report{pagesize=letter orientation=landscape margin=wide numbering=sections}\n",
  );
  assertEquals(set.page, {
    size: "letter",
    orientation: "landscape",
    margin: "wide",
  });
  assertStringIncludes(
    set.pageCss,
    "@page { size: 279mm 216mm; margin: 28mm; }",
  );
  assertStringIncludes(set.className, "fm-doc--numbered");
  // Junk values fall back rather than reaching the stylesheet.
  const junk = readFastrDocumentSettings(
    ":::report{pagesize=poster orientation=sideways margin=huge numbering=all}\n",
  );
  assertEquals(junk.page, {
    size: "a4",
    orientation: "portrait",
    margin: "normal",
  });
  assert(!junk.className.includes("fm-doc--numbered"));
  // The numbering rules exist, and count only top-level headings, by the
  // rank the renderer stamps.
  const css = buildFastrReportCss("default");
  assertStringIncludes(
    css,
    ".fm-doc--numbered body > .fm-numbered--sec::before",
  );
  assertStringIncludes(
    css,
    ".fm-doc--numbered body > .fm-numbered--sub::before",
  );
  assert(!css.includes(".fm-doc--numbered h2::before"));
});

Deno.test("numbering follows the level the document writes its sections at", () => {
  const html = (body: string) =>
    renderFastrMarkdownToHtml(body, { lineAnchors: false });
  // `#` sections: # is a section, ## a subsection, ### nothing.
  const hash = html(
    ":::report{numbering=sections}\n\n# One\n\n## Sub\n\n### Deep\n\n# Two\n",
  );
  assertStringIncludes(
    hash,
    '<h1 class="fm-top fm-numbered fm-numbered--sec">One</h1>',
  );
  assertStringIncludes(
    hash,
    '<h2 class="fm-top fm-numbered fm-numbered--sub">Sub</h2>',
  );
  assertStringIncludes(hash, '<h3 class="fm-top">Deep</h3>');
  // `##` sections, as older reports write them.
  const old = html(":::report{numbering=sections}\n\n## One\n\n### Sub\n");
  assertStringIncludes(
    old,
    '<h2 class="fm-top fm-numbered fm-numbered--sec">One</h2>',
  );
  assertStringIncludes(
    old,
    '<h3 class="fm-top fm-numbered fm-numbered--sub">Sub</h3>',
  );
  // Unnumbered documents carry no rank.
  assert(!html("# One\n").includes("fm-numbered"));
});

Deno.test("a cover's title carries its longest word, which sizes it", () => {
  const html = renderFastrMarkdownToHtml(
    ":::cover{layout=split}\n# Data Quality Review: ANC1 Reporting Completeness\n:::\n",
    { lineAnchors: false },
  );
  assertStringIncludes(html, '<h1 style="--fm-title-chars: 12">');
  const css = buildFastrReportCss("default");
  assertStringIncludes(css, "var(--fm-title-chars, 1)");
  assertStringIncludes(css, "container-type: inline-size");
});

Deno.test("a table of contents is built from the document's own headings", () => {
  const body = [
    ":::cover{tone=ink}",
    "# Report title",
    ":::",
    "",
    ':::contents{title="Contents" depth=2}',
    "",
    "## Overview",
    "",
    "### Detail",
    "",
    "## Findings",
    "",
    ":::band{tone=ink}",
    "## Findings",
    ":::",
    "",
    "```",
    "## Not a heading",
    "```",
  ].join("\n");
  const html = renderFastrMarkdownToHtml(body, { lineAnchors: false });
  assertStringIncludes(html, '<nav class="fm-toc">');
  assertStringIncludes(html, '<div class="fm-toc__title">Contents</div>');
  // The cover's title is the title page, not a section; a code fence is text;
  // the depth leaves h3 out; a repeated heading still links to its OWN one.
  assert(!html.includes(">Report title</a>"));
  assert(!html.includes("Not a heading</a>"));
  assert(!html.includes(">Detail</a>"));
  assertStringIncludes(
    html,
    '<a href="#fm-overview" data-toc-line="7">Overview</a>',
  );
  assertStringIncludes(
    html,
    '<a href="#fm-findings" data-toc-line="11">Findings</a>',
  );
  assertStringIncludes(
    html,
    '<a href="#fm-findings-2" data-toc-line="14">Findings</a>',
  );
  // Every link has its heading: the ids come from the same slug function.
  assertStringIncludes(
    html,
    '<h2 id="fm-overview" class="fm-top">Overview</h2>',
  );
  // Inside a band: a heading, not a section, so no fm-top.
  assertStringIncludes(html, '<h2 id="fm-findings-2">Findings</h2>');
  // An h3 that the list skipped still carries its anchor, so raising the
  // depth later cannot renumber the slugs.
  assertStringIncludes(html, '<h3 id="fm-detail" class="fm-top">Detail</h3>');
  // A document with no contents block keeps its plain headings.
  assertStringIncludes(
    renderFastrMarkdownToHtml("## Overview\n", { lineAnchors: false }),
    '<h2 class="fm-top">Overview</h2>',
  );
  // Inline syntax is stripped from an entry, and an empty document says so.
  assertEquals(
    fastrDocumentOutline("## The [big]{.danger} **drop**\n")[0].text,
    "The big drop",
  );
  assertStringIncludes(
    renderFastrMarkdownToHtml(":::contents\n", { lineAnchors: false }),
    '<div class="fm-toc__empty">',
  );
  // The block is a LEAF: one line, no closing fence, and no defect.
  assert(isFastrLeafBlock("contents"));
  assertEquals(listFastrContainerDefects(":::contents\n\n## A\n").length, 0);
});

Deno.test("bands and covers are full-bleed sections", () => {
  const html = render(":::band{tone=ink}\n## Failing\ntext\n:::\n");
  assertStringIncludes(html, '<section class="fm-band fm-tone fm-tone--ink"');
  assertStringIncludes(html, "<h2>Failing</h2>");
  assertStringIncludes(
    render(":::cover{tone=accent}\n# T\n:::\n"),
    "fm-band fm-cover",
  );
});

// Hue on the 0–360 wheel and WCAG-ish relative luminance, enough to pin
// that "good" is a green, "bad" a red, and a ramp runs light to dark.
function hueOf(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  const r = ((n >> 16) & 255) / 255,
    g = ((n >> 8) & 255) / 255,
    b = (n & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  if (d === 0) return 0;
  const h = max === r
    ? ((g - b) / d) % 6
    : max === g
    ? (b - r) / d + 2
    : (r - g) / d + 4;
  return ((h * 60) + 360) % 360;
}
// The shorter way round the wheel between two hues, in degrees.
function hueGapOf(a: number, b: number): number {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}
// Perceptual lightness (CIE L*), which separates two tones of one hue the way
// an eye does; relative luminance compresses the dark end and calls a
// near-black red and a bright one the same tone.
function lStarOf(hex: string): number {
  const y = lumOf(hex);
  return 116 * (y > 0.008856 ? Math.cbrt(y) : 7.787 * y + 16 / 116) - 16;
}
function lumOf(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  const ch = (v: number) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * ch((n >> 16) & 255) + 0.7152 * ch((n >> 8) & 255) +
    0.0722 * ch(n & 255);
}

function satOf(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  const r = ((n >> 16) & 255) / 255,
    g = ((n >> 8) & 255) / 255,
    b = (n & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2;
  return max === min ? 0 : (max - min) / (1 - Math.abs(2 * l - 1));
}

Deno.test("every theme is four muted colours, and everything else is mixed from them", () => {
  const HEX = /^#[0-9a-f]{6}$/i;
  for (const theme of FASTR_REPORT_THEMES) {
    const t = FASTR_THEME_TOKENS[theme];
    const four = [
      t.palette.paper,
      t.palette.ink,
      t.palette.accent,
      t.palette.warm,
    ];
    for (const c of four) assert(HEX.test(c), `${theme}: ${c}`);
    assertEquals(
      new Set(four.map((c) => c.toLowerCase())).size,
      4,
      `${theme} repeats a palette colour`,
    );
    assertEquals(
      Object.keys(t.palette).length,
      4,
      `${theme} has ${Object.keys(t.palette).length} palette colours`,
    );
    // Muted: no colour is saturated (HSL saturation), and the two hues
    // are neither near-white nor near-black. A rule for the built-ins: a
    // theme a host registers is the host's to colour.
    for (const c of [t.palette.accent, t.palette.warm]) {
      assert(
        satOf(c) <= 0.55,
        `${theme} ${c} is too saturated (${satOf(c).toFixed(2)})`,
      );
    }
    // The roles are the four: the page is white on a light theme (the
    // paper on a dark one), danger the warm pole, success AND info the
    // accent, and the charts agree.
    assertEquals(t.page, t.scheme === "light" ? "#ffffff" : t.palette.paper);
    assertEquals(t.ink, t.palette.ink);
    assertEquals(t.accent, t.palette.accent);
    assertEquals(t.semantic.danger, t.palette.warm);
    assertEquals(t.semantic.success, t.palette.accent);
    assertEquals(t.semantic.info, t.palette.accent);
    assertEquals(t.chart.bad, t.palette.warm);
    assertEquals(t.chart.good, t.palette.accent);
    // The cycle leads with the accent, unless the theme names its own
    // (chartSeries: a source document's charts), which it then is exactly.
    assertEquals(
      t.chart.series,
      t.chartSeries ?? [t.palette.accent, ...t.chart.series.slice(1)],
    );
    // The four tones are the four as grounds, and the type on each stands
    // clear of it. The paper ground carries a hint of ink, so a paper panel
    // shows on the page; the ink ground is the ink itself.
    assertEquals(FASTR_GROUNDS.length, 4);
    assertEquals(t.grounds.ink.color, t.palette.ink);
    assertEquals(t.grounds.ink.ink, t.palette.paper);
    assertEquals(t.grounds.accent.color, t.palette.accent);
    assertEquals(t.grounds.warm.color, t.palette.warm);
    assertEquals(t.grounds.paper.ink, t.palette.ink);
    assert(
      t.grounds.paper.color !== t.palette.paper,
      `${theme}: a paper panel would vanish`,
    );
    assert(
      Math.abs(lumOf(t.grounds.paper.color) - lumOf(t.palette.paper)) <
        Math.abs(lumOf(t.grounds.paper.color) - lumOf(t.palette.ink)) / 4,
      `${theme}: the paper ground is not paper`,
    );
    for (const tone of FASTR_GROUNDS) {
      const { color, ink } = t.grounds[tone];
      assert(
        ink === t.palette.paper || ink === t.palette.ink,
        `${theme} ${tone} ground ink ${ink}`,
      );
      assert(
        Math.abs(lumOf(color) - lumOf(ink)) > 0.2,
        `${theme} ${tone}: ${ink} on ${color} does not read`,
      );
    }
    // A theme's extra rules name the four, never a colour of their own.
    assert(
      !/#[0-9a-f]{3,8}\b|rgba?\(|\b(white|black)\b/i.test(t.extraCss),
      `${theme} extraCss carries a literal colour`,
    );
    // …and they never re-cut a heading, because a heading's font metrics are
    // READ by three sheets and measured by none: the editor's own cm-fm-h*
    // lines would keep the default size and Edit would break its pages where
    // print does not. A re-cut goes in `headings`, which all three read.
    // (Margins, paddings and indents are measured off the live sheet, so
    // extraCss may set those freely.)
    for (const line of t.extraCss.split("\n")) {
      const sel = line.split("{")[0];
      if (!/^h[1-6]\b|,\s*h[1-6]\b/.test(sel)) continue;
      assert(
        !/\b(font-size|line-height)\s*:/.test(line),
        `${theme} re-cuts a heading in extraCss; use \`headings\`: ${line.trim()}`,
      );
    }
  }
});

Deno.test("every theme's chart colours: a distinct series cycle, semantic colours that still read as such, a sequential ramp", () => {
  const HEX = /^#[0-9a-f]{6}$/i;
  for (const theme of FASTR_REPORT_THEMES) {
    const { chart, page, ink } = FASTR_THEME_TOKENS[theme];
    assert(
      chart.series.length >= 6,
      `${theme} has ${chart.series.length} series colours`,
    );
    assertEquals(
      new Set(chart.series.map((c) => c.toLowerCase())).size,
      chart.series.length,
      `${theme} repeats a series colour`,
    );
    for (
      const c of [
        ...chart.series,
        chart.neutral,
        chart.good,
        chart.bad,
        ...chart.ramp,
      ]
    ) {
      assert(HEX.test(c), `${theme}: ${c}`);
    }
    // Meaning survives the theme, but as TEMPERATURE, not as a stock traffic
    // light: bad is the theme's warm pole and good its accent, wherever that
    // theme's hue happens to sit. A rust and a slate blue carry what a red
    // and a green did, and carry it through red-green colour blindness.
    assertEquals(
      chart.good,
      FASTR_THEME_TOKENS[theme].palette.accent,
      `${theme} good is not the accent`,
    );
    const badHue = hueOf(chart.bad);
    assert(
      badHue >= 300 || badHue <= 70,
      `${theme} bad ${chart.bad} hue ${badHue.toFixed(0)} is not a warm colour`,
    );
    // Good and bad must be tellable apart. On the themes whose accent is
    // itself cool that is a wide hue gap; on the ones whose accent is warm
    // (Editorial's ochre, Swiss's and Bauhaus's red, Broadsheet's maroon,
    // Classic's gold) the two are both warm and the gap is in DEPTH instead,
    // which is the cost of a four-colour theme and is held to a number here
    // so it cannot quietly close.
    const goodHue = hueOf(chart.good);
    const gap = hueGapOf(badHue, goodHue);
    const dL = Math.abs(lStarOf(chart.good) - lStarOf(chart.bad));
    assert(
      gap >= 60 || dL >= 12,
      `${theme} good ${chart.good} and bad ${chart.bad} are ${
        gap.toFixed(0)
      } degrees and ` +
        `${dL.toFixed(0)} L* apart: too close to tell apart`,
    );
    // The caution tier is the theme's own gold, and a tier of its own: a
    // warning that reads as the danger beside it is no warning.
    assert(HEX.test(chart.warn), `${theme}: ${chart.warn}`);
    const warnHue = hueOf(chart.warn);
    assert(
      warnHue >= 30 && warnHue <= 60,
      `${theme} warn ${chart.warn} hue ${warnHue.toFixed(0)} is not a gold`,
    );
    for (
      const [role, c] of [["bad", chart.bad], ["good", chart.good]] as const
    ) {
      assert(
        hueGapOf(warnHue, hueOf(c)) >= 20 ||
          Math.abs(lStarOf(chart.warn) - lStarOf(c)) >= 10,
        `${theme} warn ${chart.warn} collides with ${role} ${c}`,
      );
    }
    // The neutral is a mid tone that reads on the page, not a series colour
    // in disguise: no strong hue, and away from both page and ink.
    assert(
      Math.abs(lumOf(chart.neutral) - lumOf(page)) > 0.12,
      `${theme} neutral vanishes on the page`,
    );
    assert(
      Math.abs(lumOf(chart.neutral) - lumOf(ink)) > 0.05,
      `${theme} neutral is the ink`,
    );
    // The ramp is sequential: its ends differ clearly in lightness, the
    // emphatic end (`to`) being the one that contrasts most with the page.
    const [from, to] = chart.ramp;
    assert(
      Math.abs(lumOf(from) - lumOf(to)) > 0.15,
      `${theme} ramp ${from}→${to} is flat`,
    );
    assert(
      Math.abs(lumOf(to) - lumOf(page)) > Math.abs(lumOf(from) - lumOf(page)),
      `${theme} ramp's emphatic end is the faint one`,
    );
    // The palette a figure receives: the theme's colours, its ink as the
    // strong line, and a faint tone between the neutral and the page.
    const p = fastrChartPalette(theme);
    assertEquals(p.series, chart.series);
    assertEquals(p.neutral, chart.neutral);
    assertEquals(p.good, chart.good);
    assertEquals(p.bad, chart.bad);
    assertEquals(p.ramp, chart.ramp);
    assertEquals(p.strong, ink);
    assert(HEX.test(p.faint), `${theme} faint ${p.faint}`);
    const fl = lumOf(p.faint), nl = lumOf(chart.neutral), pl = lumOf(page);
    assert(
      fl >= Math.min(nl, pl) - 1e-9 && fl <= Math.max(nl, pl) + 1e-9,
      `${theme} faint ${p.faint} is not between neutral and page`,
    );
  }
  // A custom style: its accent leads the series, its ink is the strong line,
  // its page tunes the faint tone. The good news IS the accent, so a custom
  // accent carries it (the page's success colour is re-derived from the same
  // override); the bad news is the warm pole, which a custom style does not
  // name, so it stays the theme's.
  const custom = fastrChartPalette("ministry", {
    accent: "#ABCDEF",
    ink: "#123456",
    page: "#000000",
  });
  assertEquals(custom.series[0], "#abcdef");
  assertEquals(
    custom.series.length,
    FASTR_THEME_TOKENS.ministry.chart.series.length + 1,
  );
  assertEquals(custom.strong, "#123456");
  assert(
    lumOf(custom.faint) < lumOf(fastrChartPalette("ministry").faint),
    "faint follows the page",
  );
  assertEquals(custom.good, "#abcdef");
  assertEquals(custom.bad, FASTR_THEME_TOKENS.ministry.chart.bad);
  // An accent the theme already has is not doubled.
  const same = fastrChartPalette("bauhaus", { accent: "#B6433A" });
  assertEquals(
    same.series,
    FASTR_THEME_TOKENS.bauhaus.chart.series.map((c) =>
      c.toLowerCase() === "#b6433a" ? "#b6433a" : c
    ),
  );
  // A page that is not a 6-digit hex cannot be mixed: the faint tone falls
  // back to the neutral rather than a broken colour.
  assertEquals(
    fastrChartPalette("default", { page: "white" }).faint,
    FASTR_THEME_TOKENS.default.chart.neutral,
  );
});

Deno.test("a cover fills its page only with fill=page", () => {
  assertStringIncludes(
    render(":::cover{tone=ink fill=page}\n# T\n:::\n"),
    '<section class="fm-band fm-cover fm-cover--fill',
  );
  assertStringIncludes(
    render(":::cover{tone=ink layout=poster fill=page}\n# T\n:::\n"),
    '<section class="fm-band fm-cover fm-cover--poster fm-cover--fill',
  );
  assert(!render(":::cover{tone=ink}\n# T\n:::\n").includes("fm-cover--fill"));
  const defects = listFastrContainerDefects(":::cover{fill=tall}\n# T\n:::\n");
  assert(
    defects.some((d) => d.message.includes("Unknown fill `tall`")),
    JSON.stringify(defects),
  );
  // The paged sheet gives only the filling cover its own page.
  const css = buildFastrPagedCss(
    { size: "a4", orientation: "portrait", margin: "normal" },
    { title: "Q3", pageWord: "Page", ofWord: "of" },
  );
  assertStringIncludes(css, ".fm-band.fm-cover--fill {\n  page: fmcover;");
  assertStringIncludes(css, ":has(+ .fm-cover--fill) { page: fmcover; }");
  assertStringIncludes(css, ".fm-band.fm-cover {\n  min-height: 544px;");
  // The browser-print block is the .html download's: a paged document
  // leaves it out (Paged.js would apply it during layout and Chrome again
  // when printing the fixed pages).
  assertStringIncludes(buildFastrReportCss("default"), "@media print {");
  assert(
    !buildFastrReportCss("default", undefined, "", { omitPrintRules: true })
      .includes("@media print"),
  );
  // A natural cover hugs the top of its page, rising through the top
  // margin (the page keeps its margins and footer, and the report continues
  // below the cover on the same page).
  assertStringIncludes(
    css,
    ".fm-band.fm-cover:not(.fm-cover--fill) {\n  margin-top: calc(-1 * var(--pagedjs-margin-top));",
  );
});

Deno.test("a cover's layout is a class the sheet styles; classic is the bare cover", () => {
  assertStringIncludes(
    render(":::cover{tone=ink layout=poster}\n# T\n:::\n"),
    '<section class="fm-band fm-cover fm-cover--poster fm-tone fm-tone--ink"',
  );
  // Classic and an unknown layout both leave the class alone, so existing
  // covers render byte for byte.
  assertStringIncludes(
    render(":::cover{layout=classic}\n# T\n:::\n"),
    '<section class="fm-band fm-cover"',
  );
  assertStringIncludes(
    render(":::cover{layout=swirly}\n# T\n:::\n"),
    '<section class="fm-band fm-cover"',
  );
  // The masthead lines stay direct children whatever the layout (the editor's
  // kicker/dek islands depend on it).
  const html = render(':::cover{layout=split kicker="K" sub="S"}\n# T\n:::\n');
  assertStringIncludes(
    html,
    '<div class="fm-kicker">K</div><h1 style="--fm-title-chars: 1">T</h1>',
  );
  assertStringIncludes(html, '<div class="fm-dek">S</div></section>');
  // Every layout the renderer accepts has rules in the sheet, plain and scoped.
  for (const layout of FASTR_COVER_LAYOUTS) {
    if (layout === "classic") continue;
    assertStringIncludes(
      buildFastrReportCss("default"),
      `.fm-cover.fm-cover--${layout}`,
    );
    assertStringIncludes(
      buildFastrReportCss("swiss", undefined, ".t"),
      `.t .fm-cover.fm-cover--${layout}`,
    );
  }
  // The thumbnail sheet fills the tile and knows every preset's layout.
  const tile = buildFastrCoverTileCss(".s");
  assertStringIncludes(tile, ".s.fm-cover-tile .fm-cover {");
  for (const preset of FASTR_COVER_PRESETS) {
    assert((FASTR_COVER_LAYOUTS as readonly string[]).includes(preset.layout));
  }
  // The preset snippet: fallbacks stay off the fence, quotes are kept safe.
  assertEquals(
    coverSnippet({ layout: "poster", tone: "accent" }, {
      kicker: 'Say "hi"',
      title: "T",
      sub: "S",
    }),
    `:::cover{tone=accent layout=poster kicker="Say 'hi'" sub="S"}\n# T\n:::`,
  );
  assertEquals(
    coverSnippet({ layout: "classic", tone: "default" }, {
      kicker: "K",
      title: "T",
      sub: "S",
    }),
    ':::cover{kicker="K" sub="S"}\n# T\n:::',
  );
});

// ── Document header ─────────────────────────────────────────────────────────

Deno.test(":::report configures the document and renders nothing", () => {
  const body = ":::report{background=paper width=wide}\n\n# T\n";
  const html = render(body);
  assert(!html.includes("fm-report"));
  assert(!html.includes(":::report"));
  // A top-level heading is a section: it carries fm-top for the paged sheet.
  assertStringIncludes(html, '<h1 class="fm-top">T</h1>');

  const doc = readFastrDocumentSettings(body);
  assertStringIncludes(doc.className, "fm-doc");
  assertStringIncludes(doc.className, "fm-doc--wide");
  assertStringIncludes(doc.className, "fm-tone--paper");
  assertEquals(doc.style, "");
});

Deno.test("a literal document background carries its own ink", () => {
  const doc = readFastrDocumentSettings(':::report{background="#101010"}\n');
  assertEquals(doc.style, "background-color: #101010");
  assertStringIncludes(doc.className, "fm-ink--light");
});

Deno.test("no :::report means no document settings, and code fences are literal", () => {
  const bare = readFastrDocumentSettings("# T\n");
  assertEquals(
    {
      className: bare.className,
      style: bare.style,
      extraAttrs: bare.extraAttrs,
    },
    { className: "", style: "", extraAttrs: "" },
  );
  assertEquals(
    readFastrDocumentSettings("```\n:::report{width=full}\n```\n").className,
    "",
  );
});

// ── Figure widths ───────────────────────────────────────────────────────────

Deno.test("a figure takes a width, and the attribute block is consumed", () => {
  const wide = render("![Trend](figure:abc){width=wide}\n");
  assertStringIncludes(wide, 'class="fm-figure fm-figure--wide"');
  assert(!wide.includes("{width=wide}"));
  assertStringIncludes(
    wide,
    '<figcaption class="fm-figure__caption">Trend</figcaption>',
  );
  assertStringIncludes(
    render("![T](figure:abc){width=full}\n"),
    "fm-figure--full",
  );
  // No attribute block, and an unknown width, both stay the normal column.
  assertEquals(
    render("![T](figure:abc)\n").includes("fm-figure--"),
    false,
  );
  assertEquals(
    render("![T](figure:abc){width=enormous}\n").includes("fm-figure--"),
    false,
  );
});

Deno.test("small and medium are figure widths, classed and read back from the line", () => {
  assertStringIncludes(
    render("![T](figure:abc){width=small}\n"),
    'class="fm-figure fm-figure--small"',
  );
  assertStringIncludes(
    render("![T](image:abc){width=medium}\n"),
    'class="fm-figure fm-figure--medium"',
  );
  // Read back from the SOURCE line (the editor's layout, the toolbar) and
  // from the compiled class (the Word export): the same answer both ways.
  assertEquals(
    fastrFigureWidthOfLine("![T](figure:abc){width=small}"),
    "small",
  );
  assertEquals(
    fastrFigureWidthOfLine("![T](figure:abc) {width=medium}"),
    "medium",
  );
  assertEquals(fastrFigureWidthOfLine("![T](figure:abc)"), "normal");
  assertEquals(
    fastrFigureWidthOfLine("![T](figure:abc){width=enormous}"),
    "normal",
  );
  assertEquals(fastrFigureWidthOfClass("fm-figure fm-figure--small"), "small");
  assertEquals(fastrFigureWidthOfClass("fm-figure"), "normal");
  // One table of shares for the sheet, the editor and Word.
  assertEquals(fastrFigureShare("small"), 0.5);
  assertEquals(fastrFigureShare("medium"), 0.75);
  assertEquals(fastrFigureShare("normal"), 1);
  assertEquals(fastrFigureShare("wide"), 1);
  // width=full bleeds rather than taking a share; the sheet does that.
  assertEquals(fastrFigureShare("full"), 1);
});

// The regression this pins (2026-10-01): a figure was a different size
// depending on where it fell. It was capped at 42% of the page's height
// (so a tall chart narrowed and a wide one did not) and it shrank to the
// room left at the foot of its page (--fm-fig-fit). Now it is its width at
// its own aspect, with only a page-sized ceiling a portrait figure can meet.
Deno.test("the sheet sizes a figure by its width alone, under a page ceiling", () => {
  const css = buildFastrReportCss("default");
  assert(!css.includes("0.42"), "the old 42% height cap is back");
  assert(!css.includes("--fm-fig-fit"), "a figure is fitted to its page again");
  // The ceiling is the page area less the measured figure reserve, with
  // the ceiling's share as the fallback where nothing measured one.
  assertStringIncludes(
    css,
    `max-height: calc(var(--fm-page-area, 100vh) - var(${FASTR_FIGURE_RESERVE_VAR}, calc(var(--fm-page-area, 100vh) * 0.15)));`,
  );
  assertStringIncludes(css, "max-width: calc(100% * var(--fm-fig-share, 1))");
  assertStringIncludes(css, ".fm-figure--small { --fm-fig-share: 0.5; }");
  assertStringIncludes(css, ".fm-figure--medium { --fm-fig-share: 0.75; }");
  // The editor's live chart mount takes the same share.
  assertStringIncludes(css, "width: min(calc(100% * var(--fm-fig-share, 1))");
  // The ceiling only bites on a figure shaped taller than the page, so it
  // must leave room for a caption, and must not be the old sizing cap.
  assert(FASTR_FIGURE_PAGE_CEILING > 0.42 && FASTR_FIGURE_PAGE_CEILING < 1);
});

Deno.test("updateEmbedLineAttrs sets, replaces and clears a figure's width, byte-preserving", () => {
  const bare = "![Trend](figure:abc)";
  assertEquals(
    updateEmbedLineAttrs(bare, { width: "small" }),
    `${bare}{width=small}`,
  );
  assertEquals(
    updateEmbedLineAttrs(`${bare}{width=small}`, { width: "medium" }),
    `${bare}{width=medium}`,
  );
  // The column is the default and is never written: clearing it removes the
  // whole block rather than leaving `{}` behind.
  assertEquals(
    updateEmbedLineAttrs(`${bare}{width=small}`, { width: undefined }),
    bare,
  );
  // Other attributes keep their exact spelling and place.
  assertEquals(
    updateEmbedLineAttrs(`${bare}{width=full x="a b"}`, { width: "small" }),
    `${bare}{width=small x="a b"}`,
  );
  // A patch that changes nothing hands back the author's exact line.
  const odd = `${bare}  {width=small}`;
  assertEquals(updateEmbedLineAttrs(odd, { width: "small" }), odd);
  assertEquals(updateEmbedLineAttrs(odd, {}), odd);
  // Not a lone embed: an embed inside a paragraph is not a figure.
  assertEquals(
    updateEmbedLineAttrs(`See ${bare} here`, { width: "small" }),
    undefined,
  );
  assertEquals(
    updateEmbedLineAttrs("plain text", { width: "small" }),
    undefined,
  );
});

// ── Themes carry the tone palette ───────────────────────────────────────────

Deno.test("every theme emits the four grounds and a rule for each tone", () => {
  for (const theme of FASTR_REPORT_THEMES) {
    const tokens = FASTR_THEME_TOKENS[theme];
    const css = buildFastrReportCss(theme);
    for (const tone of FASTR_GROUNDS) {
      assertStringIncludes(
        css,
        `--fm-${tone}-ground: ${tokens.grounds[tone].color};`,
      );
      assertStringIncludes(
        css,
        `--fm-${tone}-ground-ink: ${tokens.grounds[tone].ink};`,
      );
      const block = new RegExp(`\\.fm-tone\\.fm-tone--${tone} \\{([^}]*)\\}`)
        .exec(css)?.[1];
      assert(block !== undefined, `${theme} has no ${tone} tone rule`);
      assertStringIncludes(block, `background: var(--fm-${tone}-ground);`);
      assertStringIncludes(block, `--fm-ink: var(--fm-${tone}-ground-ink);`);
      assertStringIncludes(block, `color: var(--fm-${tone}-ground-ink);`);
      // The status set inside follows the ground's darkness, which is the
      // theme's to know: the ink ground is dark on a light theme and light
      // on a dark one.
      const dark = tokens.grounds[tone].ink === tokens.lightInk;
      assertStringIncludes(
        block,
        `--fm-danger: var(--fm-danger-${dark ? "dark" : "light"});`,
      );
      // A coloured ground's accent is its own ink; the paper ground is the
      // page again, so the accent returns (a stat value inside a paper card
      // inside an ink band would otherwise be paper on paper).
      assertStringIncludes(
        block,
        tone === "paper"
          ? "--fm-accent: var(--fm-accent-ground);"
          : `--fm-accent: var(--fm-${tone}-ground-ink);`,
      );
    }
    // The tone rules come after the structure, so they outrank a block's own
    // ground, and before the theme's extra rules.
    assert(css.indexOf(".fm-tone.fm-tone--ink {") > css.indexOf(".fm-band {"));
    assertStringIncludes(css, ".fm-ink--light {");
    // On a light theme the ink ground is dark; the paper ground is light.
    if (tokens.scheme === "light") {
      assert(
        isDarkCssColor(tokens.grounds.ink.color),
        `${theme} ink ground is not dark`,
      );
      assertEquals(isDarkCssColor(tokens.grounds.paper.color), false);
    }
  }
});

// A tone rule paints its ground AND re-scopes the ink tokens. If it reads the
// same custom property it redefines, var() resolves against the override —
// which rendered `tone=accent` as white text on a white card until it was
// caught. Structural, because CSS cannot be evaluated here.
Deno.test("no tone rule reads a custom property it also redefines", () => {
  const css = buildFastrReportCss("default");
  for (
    const [, selector, block] of css.matchAll(/(\.fm-[\w-]+)\s*\{([^}]*)\}/g)
  ) {
    const declared = new Set(
      [...block.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]),
    );
    for (
      const [, prop, read] of block.matchAll(
        /^\s*([a-z-]+)\s*:[^;]*var\((--[\w-]+)/gm,
      )
    ) {
      // A custom property that references ITSELF is a cycle and resolves to
      // nothing, which is the same failure wearing a different hat.
      assert(
        prop !== read,
        `${selector} defines ${prop} in terms of itself`,
      );
      if (prop.startsWith("--")) continue;
      assert(
        !declared.has(read),
        `${selector} sets ${prop}: var(${read}) while also redefining ${read}`,
      );
    }
  }
});

// ── Gradients ───────────────────────────────────────────────────────────────

Deno.test("gradients are accepted, and only the gradient functions are", () => {
  for (
    const ok of [
      "linear-gradient(180deg,#0b3d2e,#0a2a20)",
      "repeating-linear-gradient(45deg,#eee 0 10px,#fff 10px 20px)",
      "radial-gradient(circle at 30% 20%, rgb(11 61 46), #000)",
      "conic-gradient(from 90deg, #fff, #000)",
    ]
  ) {
    assertEquals(safeCssGradient(ok), ok, ok);
    assertEquals(safeCssBackground(ok)?.property, "background");
  }
  // A gradient needs the `background` shorthand; a flat colour must NOT use it
  // (background: red would also reset background-image on the same element).
  assertEquals(safeCssBackground("#0b3d2e")?.property, "background-color");

  for (
    const bad of [
      "linear-gradient(180deg,#000, url(evil.png))",
      "linear-gradient(180deg,#000,#fff); background-image: url(x)",
      "linear-gradient(180deg, var(--fm-page), #000)",
      "linear-gradient(180deg,#000,#fff",
      "url(https://example.org/paper.png)",
      "rotate(3deg)",
      `linear-gradient(${"#000,".repeat(120)}#fff)`,
    ]
  ) {
    assertEquals(safeCssGradient(bad), undefined, bad);
    assertEquals(safeCssBackground(bad), undefined, bad);
  }
});

Deno.test("a gradient's ink comes from the MEAN of its stops", () => {
  assertEquals(isDarkCssBackground("linear-gradient(180deg,#000,#111)"), true);
  assertEquals(isDarkCssBackground("linear-gradient(180deg,#fff,#eee)"), false);
  assertEquals(
    isDarkCssBackground("linear-gradient(180deg,#0b3d2e,#0a2a20)"),
    true,
  );
  // Judged across the sweep, NOT from the first stop: black→near-white reads
  // light overall even though it starts black.
  assertEquals(
    isDarkCssBackground("linear-gradient(180deg,#000,#f8f8f8)"),
    false,
  );
  // A full-range sweep has no ink that works at both ends — it lands wherever
  // the mean falls, and the author overrides with ink= if that is wrong.
  assertEquals(
    isDarkCssBackground("linear-gradient(180deg,#fff,#050505)"),
    false,
  );
  // No parseable stop → no guess; the author uses ink=.
  assertEquals(
    isDarkCssBackground("linear-gradient(180deg, teal, olive)"),
    undefined,
  );

  const h = containerHtmlFor("band", {
    bg: "linear-gradient(180deg,#0b3d2e,#0a2a20)",
  });
  assertEquals(h.style, "background: linear-gradient(180deg,#0b3d2e,#0a2a20)");
  assertStringIncludes(h.className, "fm-ink--light");
});

Deno.test("an unusable background is reported instead of vanishing", () => {
  const defects = listFastrContainerDefects(
    ':::band{bg="rotate(3deg)"}\nx\n:::\n',
  );
  assertEquals(defects.length, 1);
  assertStringIncludes(defects[0].message, "is not a background");
  // Everything legitimate stays silent.
  assertEquals(
    listFastrContainerDefects(
      ':::band{bg="linear-gradient(180deg,#000,#fff)"}\nx\n:::\n' +
        ":::band{bg=image:abc}\nx\n:::\n" +
        ':::band{bg="#0b3d2e"}\nx\n:::\n' +
        ":::band{tone=ink}\nx\n:::\n",
    ),
    [],
  );
});

// ── Dark-page themes ────────────────────────────────────────────────────────

Deno.test("a theme's scheme decides the semantic colours, and dark pages get the dark set", () => {
  for (const theme of FASTR_REPORT_THEMES) {
    const tokens = FASTR_THEME_TOKENS[theme];
    // The flag must match the page it describes, or callouts land unreadable.
    assertEquals(
      tokens.scheme === "dark",
      isDarkCssColor(tokens.page),
      `${theme} scheme "${tokens.scheme}" disagrees with page ${tokens.page}`,
    );
    // Body ink must contrast with the page it sits on.
    assertEquals(
      isDarkCssColor(tokens.ink),
      !isDarkCssColor(tokens.page),
      `${theme} ink ${tokens.ink} does not contrast with page ${tokens.page}`,
    );
    const css = buildFastrReportCss(theme);
    // The page reads its own status set (the light-ground set on a light
    // page, the dark-ground set on a dark one), and that set is the theme's
    // own warm.
    assertStringIncludes(
      css,
      `--fm-danger: var(--fm-danger-${tokens.scheme});`,
    );
    assertStringIncludes(
      css,
      `--fm-danger-${tokens.scheme}: ${tokens.semantic.danger};`,
    );
    assertEquals(tokens.semantic.danger, tokens.palette.warm);
    // The semantic colours are referenced, never inlined.
    assertStringIncludes(
      css,
      ".fm-callout--danger { --fm-callout-color: var(--fm-danger); }",
    );
  }
});

Deno.test("every rule that darkens the ground re-points the semantic colours", () => {
  const css = buildFastrReportCss("default");
  // On the default theme every ground but paper is dark.
  for (
    const rule of [
      "fm-tone--ink",
      "fm-tone--accent",
      "fm-tone--warm",
      "fm-ink--light",
    ]
  ) {
    const block = new RegExp(`\\.${rule} \\{([^}]*)\\}`).exec(css)?.[1] ?? "";
    assertStringIncludes(block, "--fm-danger: var(--fm-danger-dark);");
    assertStringIncludes(block, "--fm-success: var(--fm-success-dark);");
  }
  // And the one that LIGHTENS it goes back the other way.
  const lightBlock = /\.fm-ink--dark \{([^}]*)\}/.exec(css)?.[1] ?? "";
  assertStringIncludes(lightBlock, "--fm-danger: var(--fm-danger-light);");
});

Deno.test("all 11 built-in themes build", () => {
  assertEquals(FASTR_REPORT_THEMES.length, 11);
  for (const theme of FASTR_REPORT_THEMES) {
    assert(buildFastrReportCss(theme).length > 0);
  }
});

// The scope rewriter runs line-by-line over each theme's extraCss. A comment
// line preceding a rule once swallowed that rule's selector (the negated class
// matched newlines), leaving it unscoped so a picker tile repainted the whole
// app. Comments are ordinary in the themes now, so this is pinned per theme.
Deno.test("a comment in a theme's extraCss does not unscope the next rule", () => {
  for (const theme of FASTR_REPORT_THEMES) {
    const css = buildFastrReportCss(theme, undefined, ".tile", {
      omitFontImport: true,
    });
    for (const line of css.split("\n")) {
      assert(
        !/^\.fm-[\w-]+[^{]*\{/.test(line),
        `${theme} leaks an unscoped rule: ${line}`,
      );
    }
  }
});

// The stylesheet and theme files are one giant template literal each, so a
// backtick inside a CSS comment ends the string and the parse error lands
// somewhere unrelated. Bitten three times; pinned here.
Deno.test("no stray backtick inside the CSS template literals", async () => {
  for (
    const rel of [
      "../engine/report_fastr_css.ts",
      "../engine/report_fastr_themes.ts",
    ]
  ) {
    const src = await Deno.readTextFile(new URL(rel, import.meta.url));
    for (const [i, line] of src.split("\n").entries()) {
      if (!line.includes("`")) continue;
      // A line-comment sits outside the literal and may quote code freely.
      if (line.trim().startsWith("//")) continue;
      assert(
        !/\/\*[^*]*`/.test(line) && !/^\s+\*.*`/.test(line),
        `${rel}:${i + 1} has a backtick inside a block comment: ${line.trim()}`,
      );
    }
  }
});

// --fm-accent-text is the accent made safe as TYPE (it falls back to the ink
// when the accent cannot carry text on the theme's surface). A ground that
// re-scopes --fm-accent must re-scope it too, or the stat value, the step
// numbers and several themes' h2 keep the ground-less fallback and disappear —
// a black number on a black tile.
Deno.test("any ground that re-scopes the accent re-scopes the accent TEXT too", () => {
  const css = buildFastrReportCss("default");
  for (
    const [, selector, block] of css.matchAll(/(\.fm-[\w-]+)\s*\{([^}]*)\}/g)
  ) {
    if (!/--fm-accent\s*:/.test(block)) continue;
    assert(
      /--fm-accent-text\s*:/.test(block),
      `${selector} re-scopes --fm-accent but not --fm-accent-text`,
    );
  }
});

// The warm and accent tones ARE the meaning colours: a warm tile is the same
// colour the danger callout and the falling delta carry, in every theme, so
// "this is the bad news" is one colour wherever it is said. Since the cool
// pole went, the accent carries the good news as well as the note.
Deno.test("the warm and accent tones are the semantic colours, in every theme", () => {
  for (const theme of FASTR_REPORT_THEMES) {
    const t = FASTR_THEME_TOKENS[theme];
    assertEquals(t.grounds.warm.color, t.semantic.danger);
    assertEquals(t.grounds.accent.color, t.semantic.success);
    assertEquals(t.grounds.accent.color, t.semantic.info);
    assertEquals(t.grounds.warm.color, t.chart.bad);
    assertEquals(t.grounds.accent.color, t.chart.good);
  }
  assertStringIncludes(
    containerHtmlFor("stat", { tone: "warm" }).className,
    "fm-tone fm-tone--warm",
  );
});

// A tone paints a ground, so it must outrank any background a THEME sets on the
// same element. A theme that paints `.fm-callout` (the brutalist theme painted
// it white) beat the tone at equal specificity, its rule being loaded later,
// and the callout went white on white. Every tone rule that sets a background
// doubles its class to win.
Deno.test("a tone outranks a theme's own background", () => {
  const css = buildFastrReportCss("bauhaus");
  for (
    const [, selector, block] of css.matchAll(
      /^(\.fm-tone[\w.-]*) \{([^}]*)\}/gm,
    )
  ) {
    if (!/(^|;|\s)background\s*:/.test(block)) continue;
    // Two class tokens = specificity 0,2,0, which beats a theme's single-class
    // element rule regardless of source order.
    assert(
      (selector.match(/\./g) ?? []).length >= 2,
      `${selector} paints a ground but does not outrank theme CSS`,
    );
  }
});

// ── Fence rewriting: the toolbar's contract with the author's source ─────────

import {
  FASTR_BLOCK_SNIPPETS,
  FASTR_MD_SYNTAX_DOC,
} from "../engine/fastr_markdown_spec.ts";

function openFenceLines(): string[] {
  const out: string[] = [];
  for (const { snippet } of FASTR_BLOCK_SNIPPETS) {
    for (const line of snippet.split("\n")) {
      const f = parseContainerFence(line);
      if (f?.kind === "open") out.push(line);
    }
  }
  return out;
}

// The guarantee the whole toolbar rests on. A click that changes nothing must
// rewrite nothing — otherwise every interaction churns the version-history
// diff and emits Y.Text ops into everyone else's collab session.
Deno.test("a no-op patch returns the author's line byte for byte", () => {
  const lines = openFenceLines();
  assert(lines.length >= 8, "expected the snippets to cover the blocks");
  for (const line of lines) {
    assertEquals(updateContainerFenceLine(line, {}), line);
  }
});

Deno.test("a fence survives a serialize round-trip semantically", () => {
  for (const line of openFenceLines()) {
    const f = parseContainerFence(line);
    assert(f?.kind === "open");
    const back = parseContainerFence(
      serializeContainerFence(f.name, f.attrs, f.markerLength),
    );
    assertEquals(back, f, `round-trip lost something: ${line}`);
  }
});

Deno.test("a patch edits in place and leaves everything else alone", () => {
  const line = `:::callout{kind=warning title="Data caveat"}`;
  assertEquals(
    updateContainerFenceLine(line, { tone: "warm" }),
    `:::callout{kind=warning title="Data caveat" tone=warm}`,
  );
  assertEquals(
    updateContainerFenceLine(line, { kind: "danger" }),
    `:::callout{kind=danger title="Data caveat"}`,
  );
  // A removal takes its separator with it, or the line grows double spaces.
  assertEquals(
    updateContainerFenceLine(line, { title: undefined }),
    ":::callout{kind=warning}",
  );
  // Removing the last attribute removes the braces too.
  assertEquals(
    updateContainerFenceLine(line, { kind: undefined, title: undefined }),
    ":::callout",
  );
  // And adding to a bare fence creates them.
  assertEquals(
    updateContainerFenceLine(":::steps", { tone: "paper" }),
    ":::steps{tone=paper}",
  );
  // Indent and marker length are the author's, not ours.
  assertEquals(
    updateContainerFenceLine("  ::::tiles{cols=3}", { cols: "4" }),
    "  ::::tiles{cols=4}",
  );
  // A close fence is not an open fence.
  assertEquals(updateContainerFenceLine(":::", { tone: "dark" }), undefined);
});

Deno.test("a value is quoted only as much as it needs, and can always be re-parsed", () => {
  const quoted = (v: string) => {
    const line = updateContainerFenceLine(":::card", { title: v })!;
    const f = parseContainerFence(line);
    assert(f?.kind === "open", `unparseable: ${line}`);
    return { line, value: f.attrs.title };
  };
  assertEquals(quoted("wide").line, ":::card{title=wide}");
  assertEquals(quoted("two words").line, `:::card{title="two words"}`);
  // No escape mechanism in the parser, so a double quote flips to single.
  assertEquals(quoted(`He said "no"`).line, `:::card{title='He said "no"'}`);
  // Both quote characters cannot round-trip; a substituted glyph beats a fence
  // that no longer parses, which would swallow the author's whole block.
  assertEquals(quoted(`it's "fine"`).value, "it's ”fine”");
  // A quoted value keeps its `}`: FENCE_RE reads past it.
  assertEquals(quoted("a}b").value, "a}b");
  assertEquals(quoted("{Place} · {Period}").value, "{Place} · {Period}");
});

Deno.test("a :::report line whose footer holds braces still parses", () => {
  const f = parseContainerFence(
    ':::report{figures=numbered footer="Page {n} sur {N}" lang=fr}',
  );
  assert(f?.kind === "open");
  assertEquals(f.attrs, {
    figures: "numbered",
    footer: "Page {n} sur {N}",
    lang: "fr",
  });
});

// ── The container stack ──────────────────────────────────────────────────────

Deno.test("the stack reports the blocks enclosing a line", () => {
  const lines = [
    ":::tiles{cols=3}", // 1
    ':::card{title="A"}', // 2
    "text", // 3
  ];
  assertEquals(
    fastrContainerStackUpTo(lines).map((f) => `${f.name}@${f.line}`),
    ["tiles@1", "card@2"],
  );
});

Deno.test("a leaf block never enters the stack", () => {
  // `:::stat` carries no closing fence, so pushing it would mis-nest every
  // line after it — the stat's own line is reached through fenceHere instead.
  const lines = [":::tiles{cols=3}", ':::stat{value="64%"}', "after"];
  assertEquals(fastrContainerStackUpTo(lines).map((f) => f.name), ["tiles"]);
  assertEquals(fastrOpenFenceOnLine(lines[1], 2)?.name, "stat");
});

Deno.test("fences inside a code block are literal text", () => {
  const lines = ["```", ":::band{tone=ink}", "```", "after"];
  assertEquals(fastrContainerStackUpTo(lines), []);
});

Deno.test("an unclosed block stays open and a stray close does not underflow", () => {
  assertEquals(fastrContainerStackUpTo([":::band"]).map((f) => f.name), [
    "band",
  ]);
  assertEquals(
    fastrContainerStackUpTo([":::", ":::", ":::quote"]).map((f) => f.name),
    [
      "quote",
    ],
  );
});

Deno.test("all three walkers agree about one document", () => {
  // The scanner is shared; this is the guard that keeps them sharing it.
  const body = [
    ":::tiles{cols=2}",
    ':::stat{value="1"}',
    ":::card",
    "```",
    ":::band",
    "```",
    ":::",
    ":::",
    "tail",
  ].join("\n");
  assertEquals(listFastrContainerDefects(body), []);
  assertEquals(fastrContainerStackUpTo(body.split("\n")), []);
});

// ── Inline role marks ────────────────────────────────────────────────────────

Deno.test("a role mark becomes a span, and nested markup survives", () => {
  const html = renderFastrMarkdownToHtml("A [fell **12**]{.danger} B", {
    lineAnchors: false,
  });
  assertStringIncludes(
    html,
    `<span class="fm-mark fm-mark--danger">fell <strong>12</strong></span>`,
  );
});

Deno.test("a mark never swallows a link, an image or an unknown role", () => {
  const r = (s: string) => renderFastrMarkdownToHtml(s, { lineAnchors: false });
  // Falls through to the real link rule.
  assertStringIncludes(
    r("[x](https://e.example)"),
    `<a href="https://e.example">x</a>`,
  );
  // The figure width syntax fires on `!`, so the mark rule never sees it.
  assertStringIncludes(r("![Cap](figure:abc){width=wide}"), "fm-figure--wide");
  // An unknown role is the author's literal text, not a swallowed phrase.
  assertStringIncludes(r("[x]{.wat}"), "[x]{.wat}");
  // Escapes and code spans win, as they do for every other inline construct.
  assertStringIncludes(r("\\[x]{.danger}"), "[x]{.danger}");
  assertStringIncludes(r("`[x]{.danger}`"), "<code>[x]{.danger}</code>");
});

Deno.test("a mark inside another label: a link, a caption, another mark", () => {
  const r = (s: string) => renderFastrMarkdownToHtml(s, { lineAnchors: false });
  // markdown-it skips over the inner mark while it looks for the outer `]`;
  // that silent pass used to throw and fail the whole document.
  assertStringIncludes(
    r("[outer [inner]{.danger} tail]{size=18}"),
    `<span class="fm-mark" style="font-size:18pt">outer <span class="fm-mark fm-mark--danger">inner</span> tail</span>`,
  );
  assertStringIncludes(
    r("[see [here]{size=18}](https://e.example)"),
    `<a href="https://e.example">see <span class="fm-mark" style="font-size:18pt">here</span></a>`,
  );
  assertStringIncludes(
    r("![The [key]{.danger} chart](figure:abc)"),
    "The key chart</figcaption>",
  );
  // A stray `[` before a real mark is the author's bracket; the mark stands.
  assertStringIncludes(
    r("See [1 and [big]{size=18}"),
    `See [1 and <span class="fm-mark" style="font-size:18pt">big</span>`,
  );
});

Deno.test("a mark broken across blocks prints neither marker", () => {
  const text = (s: string) =>
    renderFastrMarkdownToHtml(s, { lineAnchors: false })
      .replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
  // Enter inside a sized phrase: `[` ends one paragraph, `]{…}` the next.
  assertEquals(
    text("A [sized phrase\n\ngoes on]{size=13} here."),
    "A sized phrase goes on here.",
  );
  // Across list items, a heading and its paragraph, and several blocks.
  assertEquals(text("- [one\n- two]{size=13}"), "one two");
  assertEquals(
    text("## [Title\n\nBody\n\nMore]{size=13 .danger}"),
    "Title Body More",
  );
  // Formatting inside the halves survives; so does a whole mark beside them.
  const html = renderFastrMarkdownToHtml(
    "[**bold** start\n\nend]{size=13} and [whole]{size=9}",
    { lineAnchors: false },
  );
  assertStringIncludes(html, "<strong>bold</strong> start</p>");
  assertStringIncludes(
    html,
    `end and <span class="fm-mark" style="font-size:9pt">whole</span>`,
  );
  // In ONE block the mark is whole, line break and all.
  assertStringIncludes(
    renderFastrMarkdownToHtml("[one\ntwo]{size=13}", { lineAnchors: false }),
    `<span class="fm-mark" style="font-size:13pt">one<br>\ntwo</span>`,
  );
  // Not markers: the author's own brackets, an unknown role, a tail with no
  // `[` before it, an escaped bracket, and anything in code.
  assertEquals(text("See [1\n\nand 2] here."), "See [1 and 2] here.");
  assertEquals(text("A [b\n\nc]{.wat}"), "A [b c]{.wat}");
  assertEquals(text("One\n\ntwo]{size=13}"), "One two]{size=13}");
  assertEquals(text("A \\[b\n\nc]{size=13}"), "A [b c]{size=13}");
  assertEquals(text("A `x[`\n\nc]{size=13}"), "A x[ c]{size=13}");
  assertEquals(
    text("```\na[i\n```\n\nc]{size=13}"),
    "a[i c]{size=13}",
  );
});

Deno.test("size marks: points, decimals, role combos, and malformed = literal", () => {
  const r = (s: string) => renderFastrMarkdownToHtml(s, { lineAnchors: false });
  assertStringIncludes(
    r("[x]{size=18}"),
    `<span class="fm-mark" style="font-size:18pt">x</span>`,
  );
  assertStringIncludes(
    r("[x]{size=10.5}"),
    `<span class="fm-mark" style="font-size:10.5pt">x</span>`,
  );
  // Role + size combine, in either order, into one span (role class + style).
  assertStringIncludes(
    r("[x]{.danger size=14}"),
    `<span class="fm-mark fm-mark--danger" style="font-size:14pt">x</span>`,
  );
  assertStringIncludes(
    r("[x]{size=14 .danger}"),
    `<span class="fm-mark fm-mark--danger" style="font-size:14pt">x</span>`,
  );
  // Out of range, non-numeric, duplicated, or junk-laden = the author's
  // literal text, exactly like an unknown role.
  assertStringIncludes(r("[x]{size=0}"), "[x]{size=0}");
  assertStringIncludes(r("[x]{size=401}"), "[x]{size=401}");
  assertStringIncludes(r("[x]{size=big}"), "[x]{size=big}");
  assertStringIncludes(r("[x]{size=12 size=14}"), "[x]{size=12 size=14}");
  assertStringIncludes(r("[x]{size=12 wat}"), "[x]{size=12 wat}");
  assertStringIncludes(r("`[x]{size=12}`"), "<code>[x]{size=12}</code>");
});

Deno.test("underline marks, alone and combined", () => {
  const r = (s: string) => renderFastrMarkdownToHtml(s, { lineAnchors: false });
  assertStringIncludes(
    r("[x]{underline}"),
    `<span class="fm-mark fm-mark--u" style="text-decoration:underline">x</span>`,
  );
  assertStringIncludes(
    r("[x]{.success size=14 underline}"),
    `<span class="fm-mark fm-mark--success fm-mark--u" style="font-size:14pt;text-decoration:underline">x</span>`,
  );
  assertStringIncludes(
    r("[x]{underline underline}"),
    "[x]{underline underline}",
  );
  assertStringIncludes(r("[x]{underlined}"), "[x]{underlined}");
});

Deno.test("literal colour marks: any safe colour, alone or with size/underline", () => {
  const r = (s: string) => renderFastrMarkdownToHtml(s, { lineAnchors: false });
  assertStringIncludes(
    r("[x]{color=#c62828}"),
    `<span class="fm-mark" style="color:#c62828">x</span>`,
  );
  assertStringIncludes(
    r("[x]{color=crimson size=14 underline}"),
    `<span class="fm-mark fm-mark--u" style="color:crimson;font-size:14pt;text-decoration:underline">x</span>`,
  );
  // A hand-written role + colour still renders (the toolbar never writes both).
  assertStringIncludes(
    r("[x]{.danger color=#000}"),
    `<span class="fm-mark fm-mark--danger" style="color:#000">x</span>`,
  );
  // Anything safeCssColor refuses, or a duplicate, is literal text.
  assertStringIncludes(r("[x]{color=url(x)}"), "[x]{color=url(x)}");
  assertStringIncludes(r("[x]{color=muted}"), "[x]{color=muted}");
  assertStringIncludes(r("[x]{color=#123;x}"), "[x]{color=#123;x}");
  assertStringIncludes(
    r("[x]{color=#111 color=#222}"),
    "[x]{color=#111 color=#222}",
  );
  assertEquals(parseFastrMarkAttrs(".info color=#abc size=10"), {
    role: "info",
    color: "#abc",
    size: 10,
  });
  assertEquals(
    serializeFastrMarkAttrs({ role: "info", color: "#abc", size: 10 }),
    "{.info color=#abc size=10}",
  );
});

Deno.test("every role has a rule reading the right token, in every theme", () => {
  // Exhaustive over the constant, so a new role cannot ship without CSS.
  const expected: Record<string, string> = {
    accent: "var(--fm-accent-text)",
    muted: "var(--fm-ink-muted)",
    danger: "var(--fm-danger)",
    warning: "var(--fm-warning)",
    success: "var(--fm-success)",
    info: "var(--fm-info)",
  };
  for (const theme of FASTR_REPORT_THEMES) {
    const css = buildFastrReportCss(theme);
    for (const role of FASTR_INK_ROLES) {
      const m = new RegExp(
        `\\.fm-mark\\.fm-mark--${role} \\{[^}]*color: ([^;]+);`,
      ).exec(css);
      assert(m, `${theme}: no rule for .fm-mark--${role}`);
      assertEquals(m[1], expected[role], `${theme}: .fm-mark--${role}`);
    }
  }
});

Deno.test("a hue mark on a ground that IS that hue returns to the ground's ink", () => {
  // Otherwise `[x]{.danger}` inside `tone=warm` is pale red on red, the
  // same class of bug the accent-on-accent fixes closed.
  const css = buildFastrReportCss("bauhaus");
  const grounds = ["fm-tone--accent", "fm-tone--warm"];
  for (const ground of grounds) {
    for (const role of ["danger", "warning", "success", "info"]) {
      const sel = `.${ground} .fm-mark--${role}`;
      const at = css.indexOf(sel);
      assert(at !== -1, `no neutraliser for ${sel}`);
      // It must come AFTER the base rule, or equal specificity resolves wrong.
      assert(
        at > css.indexOf(`.fm-mark.fm-mark--${role} {`),
        `${sel} is emitted before the base rule it must beat`,
      );
    }
  }
});

Deno.test("an accent mark is never a no-op, even where the accent cannot be text", () => {
  // An accent too close to the surface to carry text (a custom style's pale
  // accent on a white page) degrades to ink by design, so such a style marks
  // with weight instead — a control that silently does nothing is worse than
  // one that does something modest.
  for (const theme of FASTR_REPORT_THEMES) {
    const css = buildFastrReportCss(theme);
    assertStringIncludes(css, "--fm-mark-accent-weight:");
  }
  assertStringIncludes(
    buildFastrReportCss("default", {
      page: "#ffffff",
      ink: "#111111",
      accent: "#f2f2f2",
    }),
    "--fm-mark-accent-weight: 700",
  );
  assertStringIncludes(
    buildFastrReportCss("corporate"),
    "--fm-mark-accent-weight: inherit",
  );
});

Deno.test("the model-facing brief documents the marks it is allowed to write", () => {
  assertStringIncludes(FASTR_MD_SYNTAX_DOC, "{.danger}");
  // Everything the editor can insert is something the model is told about.
  for (
    const needle of [
      ":::contents",
      "layout=",
      "highlight=",
      "numbering=sections",
      "color=",
      "size=",
      "underline",
    ]
  ) {
    assertStringIncludes(FASTR_MD_SYNTAX_DOC, needle);
  }
  // The one-line rule names every leaf, or the model closes a contents block.
  assertStringIncludes(
    FASTR_MD_SYNTAX_DOC,
    "`stat`, `contents`, `pagebreak`, `logos` and `report` are ONE-LINE",
  );
  for (
    const needle of [
      ":::pagebreak",
      "orientation",
      ":::logos",
      "never invent",
      "ONE TEMPLATE PAGE IN THREE",
    ]
  ) {
    assertStringIncludes(FASTR_MD_SYNTAX_DOC, needle);
  }
  // The page size is no longer the model's to choose (2026-09-30): A4.
  assert(!FASTR_MD_SYNTAX_DOC.includes("pagesize"));
  // `break=before|after` left the brief with the toolbar's page-break control
  // (2026-09-23): a page break is the leaf, and the model is not told the
  // legacy attribute exists.
  assert(!FASTR_MD_SYNTAX_DOC.includes("break=before"));
  for (const role of FASTR_INK_ROLES) {
    assertStringIncludes(FASTR_MD_SYNTAX_DOC, `.${role}`);
  }
});

Deno.test("the editor surface sheet is scope-prefixed and token-driven", () => {
  const css = buildFastrEditorSurfaceCss(".fm-live-scope");
  for (const line of css.split("\n")) {
    if (!/\{$/.test(line.trim()) || !line.includes(".cm-")) continue;
    assert(
      line.trimStart().startsWith(".fm-live-scope "),
      `unscoped editor-surface rule: ${line.trim()}`,
    );
  }
  // The heading scale mirrors the structure sheet, so Edit shows print sizes.
  // Both read the SAME per-level tokens rather than each naming a size, which
  // is what lets a theme fit a heading (bauhaus does) without Edit and print
  // disagreeing about how tall it is.
  assertStringIncludes(css, ".cm-fm-h1");
  assertStringIncludes(css, "font-size: var(--fm-h1-size)");
  assertStringIncludes(css, "font-weight: var(--fm-h1-weight)");
  assertStringIncludes(css, "line-height: var(--fm-h1-line-height)");
  assertStringIncludes(css, "var(--fm-font-heading)");
  assertStringIncludes(css, ".cm-fm-link");
  // …and the structure sheet reads them too, so the two cannot drift.
  const structure = buildFastrStructureCss("");
  for (
    const decl of [
      "font-size: var(--fm-h1-size)",
      "font-weight: var(--fm-h1-weight)",
      "line-height: var(--fm-h1-line-height)",
      "font-size: var(--fm-h6-size)",
    ]
  ) {
    assertStringIncludes(structure, decl);
  }
  // Every level's tokens are declared, at the default cut for a theme that
  // fits nothing, and for a fitted theme at the default cut divided by its
  // fit on leading multiplied by it: the same line box, whatever the face.
  const def = buildFastrThemeVarsCss(FASTR_THEME_TOKENS.default);
  assertStringIncludes(def, "--fm-h1-size: 2.15em;");
  assertStringIncludes(def, "--fm-h1-weight: var(--fm-heading-weight);");
  assertStringIncludes(def, "--fm-h6-line-height: 1.2;");
  assertStringIncludes(def, "--fm-h1-fit: 1;");
  const bauhaus = buildFastrThemeVarsCss(FASTR_THEME_TOKENS.bauhaus);
  const token = (name: string) =>
    Number.parseFloat(new RegExp(`${name}: ([\\d.]+)`).exec(bauhaus)![1]);
  for (const tag of ["h1", "h2", "h6"]) {
    const fit = token(`--fm-${tag}-fit`);
    assert(fit > 1.1, `bauhaus ${tag} is fitted`);
    const cut = tag === "h1" ? 2.15 : tag === "h2" ? 1.55 : 1;
    assertAlmostEquals(token(`--fm-${tag}-size`) * fit, cut, 1e-3);
    assertAlmostEquals(token(`--fm-${tag}-line-height`) / fit, 1.2, 1e-3);
  }
});

// ── Pagination: page breaks, break attributes and the paged sheet ────────────

import {
  buildFastrPagedCss,
  FASTR_PAGED_ATOMIC_SELECTORS,
  FASTR_PAGED_GLOBAL,
  fastrPagedRunnerJs,
  fastrPrintTitleHtml,
} from "../engine/report_fastr_paged.ts";
import {
  fastrBreakMode,
  fastrSheetMm,
} from "../engine/fastr_markdown_blocks.ts";

Deno.test(":::pagebreak is a one-line leaf that renders an empty marker", () => {
  assert(isFastrLeafBlock("pagebreak"));
  assert((FASTR_BLOCK_NAMES as readonly string[]).includes("pagebreak"));
  const html = renderFastrMarkdownToHtml(
    "Before\n\n:::pagebreak\n\nAfter",
    { lineAnchors: true },
  );
  assertStringIncludes(html, '<div class="fm-pagebreak" data-line="2">');
  assertStringIncludes(html, '<p data-line="4" data-line-end="4">After</p>');
  assertEquals(
    listFastrContainerDefects("Before\n\n:::pagebreak\n\nAfter"),
    [],
  );
  // The editor's snippet is the bare fence.
  assert(
    FASTR_BLOCK_SNIPPETS.some((s) =>
      s.name === "pagebreak" && s.snippet === ":::pagebreak"
    ),
  );
});

Deno.test("break=before|after rides on any block as a data attribute; anything else is a defect", () => {
  assertEquals(fastrBreakMode({ break: "before" }), "before");
  assertEquals(fastrBreakMode({ break: "AFTER" }), "after");
  assertEquals(fastrBreakMode({ break: "page" }), undefined);
  assertEquals(fastrBreakMode({}), undefined);
  assertStringIncludes(
    containerHtmlFor("callout", { break: "before" }).extraAttrs,
    ' data-break="before"',
  );
  assertStringIncludes(
    containerHtmlFor("band", { tone: "dark", break: "after" }).extraAttrs,
    ' data-break="after"',
  );
  assertEquals(containerHtmlFor("callout", {}).extraAttrs, "");
  // The document header is silent and carries nothing.
  assertEquals(containerHtmlFor("report", { break: "before" }).silent, true);
  const html = renderFastrMarkdownToHtml(
    ":::callout{break=before}\nFresh page.\n:::",
    { lineAnchors: false },
  );
  assertStringIncludes(
    html,
    'class="fm-callout fm-callout--note" data-break="before"',
  );
  const defects = listFastrContainerDefects(
    ":::callout{break=sideways}\nx\n:::",
  );
  assertEquals(defects.length, 1);
  assertStringIncludes(defects[0].message, "break=before or break=after");
});

Deno.test("the paged sheet: sheet size, margins, footer, cover page, atomic blocks, explicit breaks", () => {
  const css = buildFastrPagedCss(
    { size: "a4", orientation: "portrait", margin: "normal" },
    { title: "Q3", pageWord: "Page", ofWord: "of" },
  );
  // Whole pixels, the editor's own page box (fastrSheetPx).
  assertStringIncludes(css, "size: 794px 1123px;");
  assertStringIncludes(css, "margin: 68px 0;");
  assertStringIncludes(css, "--fm-print-column: 658px;");
  assertStringIncludes(css, "--fm-print-area: 987px;");
  assertStringIncludes(css, "content: string(fm-title);");
  assertStringIncludes(
    css,
    'content: "Page " counter(page) " of " counter(pages);',
  );
  // The cover's page: zero margins, no footer, and the cover fills it.
  assertStringIncludes(css, "@page fmcover {\n  margin: 0;");
  assertStringIncludes(css, "@bottom-left { content: none; }");
  assertStringIncludes(css, "page: fmcover;");
  assertStringIncludes(css, "var(--pagedjs-pagebox-height)");
  // Bleed geometry IS the page margin.
  assertStringIncludes(css, "--fm-bleed-margin: -68px;");
  assertStringIncludes(css, "--fm-bleed-pad: 68px;");
  // Every atomic block is protected, headings keep with next, orphans at 3.
  for (const sel of FASTR_PAGED_ATOMIC_SELECTORS) {
    assertStringIncludes(css, sel);
  }
  assertStringIncludes(
    css,
    "h1, h2, h3, h4, h5, h6 { break-after: avoid; break-inside: avoid; }",
  );
  assertStringIncludes(css, "orphans: 3; widows: 3;");
  // Out of the flow and pinned to the page's corner: a marker pushed to the
  // next page by a margin would force a break after itself, a blank page.
  assertStringIncludes(
    css,
    ".fm-pagebreak {\n  break-after: page;\n  position: absolute;\n  top: 0;",
  );
  assertStringIncludes(css, '[data-break="before"] { break-before: page; }');
  assertStringIncludes(css, '[data-break="after"] { break-after: page; }');
  // Contents entries get page numbers.
  assertStringIncludes(css, "target-counter(attr(href url), page)");
  // Landscape letter swaps the pair; footer words are CSS-string escaped.
  const land = buildFastrPagedCss(
    { size: "letter", orientation: "landscape", margin: "normal" },
    { title: "x", pageWord: 'Pa"ge', ofWord: "de" },
  );
  assertStringIncludes(land, "size: 1054px 816px;");
  assertStringIncludes(
    land,
    'content: "Pa\\"ge " counter(page) " de " counter(pages);',
  );
  assertEquals(
    fastrSheetMm({ size: "a4", orientation: "landscape", margin: "narrow" }),
    [297, 210],
  );
});

Deno.test("the paged runner publishes on the agreed global and the title span is hidden text", () => {
  const js = fastrPagedRunnerJs();
  assertStringIncludes(js, JSON.stringify(FASTR_PAGED_GLOBAL));
  assertStringIncludes(js, "window.PagedPolyfill.preview()");
  assertStringIncludes(js, "registerHandlers");
  // The atomic list the runner reports splits for is the sheet's own.
  assertStringIncludes(
    js,
    JSON.stringify(FASTR_PAGED_ATOMIC_SELECTORS.join(", ")),
  );
  assertEquals(
    fastrPrintTitleHtml("Q3 <review> & co"),
    '<span class="fm-print-title">Q3 &lt;review&gt; &amp; co</span>',
  );
  // The paged sheet is a template literal too; no backtick inside a comment.
  assert(
    !/\/\*[^*]*`/.test(buildFastrPagedCss(
      { size: "a4", orientation: "portrait", margin: "normal" },
      { title: "", pageWord: "Page", ofWord: "of" },
    )),
  );
});

Deno.test("listFastrNestedStats: a stat inside a card or column is flagged, a bare tile is not", () => {
  const good =
    ':::tiles{cols=2}\n:::stat{value="1" label="a"}\n:::stat{value="2" label="b"}\n:::';
  assertEquals(listFastrNestedStats(good), []);
  const bad =
    ':::tiles{cols=2}\n:::card{title="A"}\n:::stat{value="1" label="a"}\n:::\n:::\n\n:::columns\n:::col\n:::stat{value="2"}\n:::\n:::\n\n```\n:::card\n:::stat{value="3"}\n```';
  assertEquals(listFastrNestedStats(bad), [{ line: 3, parent: "card" }, {
    line: 9,
    parent: "col",
  }]);
  // The brief says so, in words the model can act on.
  assertStringIncludes(FASTR_MD_SYNTAX_DOC, "never inside a `card` or a `col`");
});

Deno.test("a columns row with any coloured column is a row of panels", () => {
  const cls = (body: string) =>
    /class="([^"]*fm-columns[^"]*)"/.exec(
      renderFastrMarkdownToHtml(body, { lineAnchors: false }),
    )?.[1] ?? "";
  const row = (a: string, b: string) =>
    `:::columns{cols=2}\n:::col${a}\n### H\nx\n:::\n:::col${b}\n### H\ny\n:::\n:::`;
  assert(!cls(row("", "")).includes("fm-columns--panels"));
  assert(cls(row("{tone=accent}", "")).includes("fm-columns--panels"));
  assert(cls(row("", '{bg="#0b3d2e"}')).includes("fm-columns--panels"));
  // tone=default is no colour; a coloured col nested deeper is not the row's.
  assert(!cls(row("{tone=default}", "")).includes("fm-columns--panels"));
  assert(
    !cls(":::columns{cols=1}\n:::col\n:::callout{tone=ink}\nz\n:::\n:::\n:::")
      .includes("fm-columns--panels"),
  );
});

// ── Logos ────────────────────────────────────────────────────────────────────

Deno.test("logos: a row of registry images, aligned and sized, one line", () => {
  const html = render(
    `:::logos{src="image:a1 image:b-2" align=center size=l}\n\nAfter.\n`,
  );
  assertStringIncludes(
    html,
    `<div class="fm-logos fm-logos--center fm-logos--l"`,
  );
  assertStringIncludes(
    html,
    `<img class="fm-logo" src="image:a1" alt=""><img class="fm-logo" src="image:b-2" alt="">`,
  );
  // One line: the paragraph after it is not inside the row.
  assert(html.indexOf("After.") > html.indexOf("</div>"));
  // Defaults: left, medium; nothing chosen yet is the empty slot.
  assertStringIncludes(
    render(`:::logos\n`),
    `class="fm-logos fm-logos--left fm-logos--m fm-logos--empty"`,
  );
  // The prune scan keeps every logo's image alive.
  const refs = referencedReportEmbedIds(
    `:::logos{src="image:a1 image:b-2"}`,
    "any",
  );
  assertEquals([...refs.images].sort(), ["a1", "b-2"]);
  // A logo that is not an image is reported, and never reaches the markup.
  const bad = `:::logos{src="image:a1 https://x.org/l.png"}\n`;
  assertEquals(listFastrContainerDefects(bad).length, 1);
  assert(!render(bad).includes("x.org"));
  assertEquals(
    listFastrContainerDefects(`:::logos{src="image:a1"}\nText.\n`),
    [],
  );
  assertEquals(
    logosSnippet(["a1", "b-2"]),
    `:::logos{src="image:a1 image:b-2"}`,
  );
  assertEquals(fastrLogoImageIds({ src: "image:a1  image:b-2 junk" }), [
    "a1",
    "b-2",
  ]);
});

// ── Regressions from the 2026-10-14 audit ────────────────────────────────────

// Three adjacent optional whitespace runs backtracked cubically: a stray `{`
// after a long run of spaces took seconds per line. Every shape the fence
// took before still parses the same.
Deno.test("a fence line with a long run of spaces parses in linear time", () => {
  const t = performance.now();
  for (const n of [4000, 8000]) {
    assertEquals(parseContainerFence(":::" + " ".repeat(n) + "{"), undefined);
    assertEquals(
      parseContainerFence(":::" + "\t ".repeat(n / 2) + "x{"),
      undefined,
    );
  }
  assert(performance.now() - t < 500, `${performance.now() - t} ms`);
  assertEquals(parseContainerFence(":::"), { kind: "close", markerLength: 3 });
  assertEquals(parseContainerFence("::::  "), {
    kind: "close",
    markerLength: 4,
  });
  assertEquals(parseContainerFence(":::{a=1}"), undefined);
  for (
    const [line, name, attrs] of [
      [":::callout", "callout", {}],
      ["::: callout", "callout", {}],
      [":::callout{kind=warning}", "callout", { kind: "warning" }],
      [":::callout {kind=warning}", "callout", { kind: "warning" }],
      [':::\tcard\t{title="A"}\t', "card", { title: "A" }],
      ["  :::stat{value=1}", "stat", { value: "1" }],
    ] as const
  ) {
    const f = parseContainerFence(line);
    assertEquals(f?.kind === "open" ? [f.name, f.attrs] : f, [name, attrs]);
  }
});

// Raw HTML is for structure. An author's <style> or style="" reaches the
// page that hosts the editor's widgets, so the compiler drops both; the
// inline styles the compiler writes itself (a mark's colour, a block's bg)
// are untouched.
Deno.test("author-written <style> and style attributes go; the compiler's own styles stay", () => {
  const html = render(
    ":::callout\n<style>body{visibility:hidden}</style>\nText\n:::\n\n" +
      '<div style="position:fixed;inset:0" class="a">\n\nIn div\n\n</div>\n\n' +
      "Inline <span STYLE=\"color:red\" title='x'>s</span> and " +
      "[red]{color=#f00} [hl]{highlight=#ff0}\n\n" +
      ':::band{bg="#0b3d2e"}\nB\n:::\n',
  );
  assert(!/<style/i.test(html), html);
  assert(!html.includes("visibility"), html);
  assert(!html.includes("position:fixed"), html);
  assert(!html.includes("color:red"), html);
  assertStringIncludes(html, '<div class="a">');
  assertStringIncludes(html, "<span title='x'>s</span>");
  assertStringIncludes(html, 'style="color:#f00"');
  assertStringIncludes(html, 'style="background-color:#ff0"');
  assertStringIncludes(html, 'style="background-color: #0b3d2e"');
  assertEquals(
    fastrBodyReferences('<p style="x">a</p>\n\n<style>b{}</style>\n')
      .authorStyle,
    2,
  );
});

// Nothing in a printed tag can be read two ways: a tag that does not parse
// as markdown-it's grammar is text, a comment is dropped whatever its end
// spelling, and a raw-text element goes whole.
Deno.test("raw HTML the browser would read differently cannot smuggle a style in", () => {
  for (
    const body of [
      "<!-- a --!> <div style=x> -->\n",
      "<div>\n<div/style=x> <? a > <p style='x'> ?>\n</div>\n",
      "<div>\n<textarea> </textarea><b style=x>\n</div>\n",
      '<div>\n<a title="t"style="x">l</a>\n</div>\n',
      "<div>\n<b\u000bstyle=x>t</b>\n</div>\n",
    ]
  ) {
    const html = render(body);
    assert(!/<[^>]*\sstyle\s*=/i.test(html), `${body} -> ${html}`);
  }
  // A lone `<` shows as the same character.
  assertStringIncludes(render("<div>\n1 < 2\n</div>\n"), "1 &lt; 2");
});

// A theme override goes into a <style> verbatim, so a value that is not a
// colour falls back to the theme's own instead of breaking out of the sheet.
Deno.test("palette overrides that are not colours fall back to the theme's", () => {
  const css = buildFastrReportCss("default", {
    page: "#fff</style><script>alert(1)</script><style>",
    ink: "red; background: url(https://x)",
    accent: "#00f",
  });
  assert(!css.includes("</style>"), "breakout survived");
  assert(!css.includes("url(https://x)"), "second declaration survived");
  assertStringIncludes(css, "--fm-accent: #00f;");
  assertStringIncludes(
    buildFastrReportCss("default", {
      page: "rgb(250, 250, 250)",
      ink: "#111",
      accent: "teal",
    }),
    "--fm-page: rgb(250, 250, 250);",
  );
});

// The renderer's close scan reads fenced code the way scanContainerLines
// does: a `:::` in code is the code's text, not the container's end.
Deno.test("a ::: line inside fenced code does not close the container around it", () => {
  const body = ":::callout\n```\n:::\n```\nafter code\n:::\n\nOutside para\n";
  assertEquals(listFastrContainerDefects(body), []);
  const html = render(body);
  assertEquals(
    html,
    '<div class="fm-callout fm-callout--note">\n' +
      "<pre><code>:::\n</code></pre>\n<p>after code</p>\n</div>\n" +
      "<p>Outside para</p>\n",
  );
  // The columns panel scan skips code the same way.
  assertStringIncludes(
    render(
      ":::columns\n:::col\n```\n:::col{tone=ink}\n```\n:::\n:::col\nB\n:::\n:::\n",
    ),
    'class="fm-columns fm-columns--2"',
  );
  // An info string makes a line an opening fence only: inside code it is text.
  const lines = ["```", "```js", ":::", "```", ":::callout", "x", ":::"];
  assertEquals(
    [...scanContainerLines(lines)].map((l) => l.inCode),
    [true, true, true, true, false, false, false],
  );
  assertEquals(
    render(":::callout\n```\n```js\n:::\n```\n:::\n"),
    '<div class="fm-callout fm-callout--note">\n' +
      "<pre><code>```js\n:::\n</code></pre>\n</div>\n",
  );
});

// A leaf block is its own line: its token used to claim the rest of the
// document, and the blank lines after it stopped counting as space.
Deno.test("blank lines after a leaf block are space like after any block", () => {
  const spaces = (b: string) => (render(b).match(/fm-space/g) ?? []).length;
  assertEquals(spaces("A\n\n:::pagebreak\n\n\nB"), 1);
  assertEquals(spaces("A\n\n:::stat{value=1}\n\n\nB"), 1);
  assertEquals(spaces(":::contents\n\n\n## One\n"), 1);
  assertEquals(spaces("A\n\n\nB"), 1);
});

// rgb() percentages are shares of 255.
Deno.test("rgb() percentages read on the 0-255 scale", () => {
  assertEquals(isDarkCssColor("rgb(100%,100%,100%)"), false);
  assertEquals(isDarkCssColor("rgb(100% 100% 100%)"), false);
  assertEquals(isDarkCssColor("rgb(10%,10%,10%)"), true);
  assertStringIncludes(
    render(':::callout{bg="rgb(100%,100%,100%)"}\nx\n:::'),
    "fm-ink--dark",
  );
});

// The contents list and the heading ids are read off the same tokens: a
// setext heading, an indented one and `## Foo ##` count as they render, and
// a `## ` line in raw html (text there) does not.
Deno.test("contents entries link to the headings the document draws", () => {
  const check = (body: string, expected: [string, string][]) => {
    const html = render(body);
    const links = [...html.matchAll(/href="#([^"]+)"[^>]*>([^<]*)</g)].map((
      m,
    ) => [m[1], m[2]]);
    assertEquals(links, expected, html);
    for (const [slug] of links) assertStringIncludes(html, `id="${slug}"`);
    assertEquals(
      fastrDocumentOutline(body, 6).map((i) => [i.slug, i.text]),
      expected,
    );
  };
  check(":::contents\n\n## Foo ##\ntext\n", [["fm-foo", "Foo"]]);
  check(":::contents\n\nA\n---\n\n## A\ntext\n", [
    ["fm-a", "A"],
    ["fm-a-2", "A"],
  ]);
  check(":::contents\n\n  ## A\n\n## A\n", [["fm-a", "A"], ["fm-a-2", "A"]]);
  check(":::contents\n\n<div>\n## A\n</div>\n\n## A\n", [["fm-a", "A"]]);
  // A quoted heading is not listed, but keeps its anchor and its slug.
  check(":::contents\n\n> ## A\n\n## A\n", [["fm-a-2", "A"]]);
  assertEquals(fastrDocumentOutline("Title\n=====\n\ntext\n")[0].line, 1);
});
