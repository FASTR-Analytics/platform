// A look shows the model what its twin reads and what the user sees only
// while both read their subject through the same function and the look draws
// through the function the user's screen draws through. Nothing else fails
// when one of them stops, so this reads the sources.
//
//   deno test -A --no-check server/tests/copilot_look_sources_test.ts

import { assert } from "@std/assert";

const ROOT = new URL("../../", import.meta.url);
const TOOLS = "client/src/components/products/copilot/ai_tools/tools/";
const SLIDE_AI = "client/src/components/products/copilot/slide_ai/";

function source(path: string): string {
  return Deno.readTextFileSync(new URL(path, ROOT));
}

function calls(text: string, fn: string): boolean {
  return new RegExp(`\\b${fn.replaceAll(".", "\\.")}\\(`).test(text);
}

// The text of a top-level function, from its declaration to the first line
// that closes it.
function functionBody(text: string, name: string): string {
  const start = text.search(
    new RegExp(`\\nexport (async )?function ${name}\\(`),
  );
  assert(start >= 0, `no function ${name}`);
  const end = text.indexOf("\n}\n", start);
  return text.slice(start, end < 0 ? undefined : end);
}

// The text from a marker to the first `end` after it.
function segment(text: string, marker: string, end: string): string {
  const start = text.indexOf(marker);
  assert(start >= 0, `no ${marker}`);
  const stop = text.indexOf(end, start + marker.length);
  return text.slice(start, stop < 0 ? undefined : stop);
}

function assertCalls(path: string, text: string, fn: string): void {
  assert(calls(text, fn), `${path} no longer calls ${fn}`);
}

Deno.test("get_slides and get_slide_images read slides through the same functions", () => {
  for (const file of ["get_slides.ts", "get_slide_images.ts"]) {
    const path = TOOLS + file;
    const text = source(path);
    assertCalls(path, text, "readSlideTarget");
    assertCalls(path, text, "assertSlidesInDeck");
    assertCalls(path, text, "getDeckConfig");
  }
});

Deno.test("the slide look draws the page the editor canvas and the PDF draw", () => {
  const renderPath = SLIDE_AI + "render_slide_image.ts";
  assertCalls(renderPath, source(renderPath), "buildSlidePage");
  const pagePath = SLIDE_AI + "measure_slide.ts";
  assertCalls(
    `buildSlidePage in ${pagePath}`,
    functionBody(source(pagePath), "buildSlidePage"),
    "convertSlideToPageInputs",
  );
  assertCalls(
    `buildSlidePage in ${pagePath}`,
    functionBody(source(pagePath), "buildSlidePage"),
    "getFontsForPage",
  );
  const canvasPath =
    "client/src/components/products/slide_deck/slide_editor/slide_editor.tsx";
  assertCalls(canvasPath, source(canvasPath), "convertSlideToPageInputs");
});

// Panther's own error for text it cannot draw names functions the model
// cannot call, so every measure and look refuses that text first, in the
// model's terms, naming the block, and the editor canvas in the user's.
Deno.test("a slide whose text panther cannot draw is refused before its page is built", () => {
  // The text of a function before it builds the page.
  const beforePage = (where: string, body: string) => {
    const at = body.indexOf("convertSlideToPageInputs(");
    assert(at >= 0, `${where} no longer builds the page`);
    return body.slice(0, at);
  };
  const pagePath = SLIDE_AI + "measure_slide.ts";
  const pageWhere = `buildSlidePage in ${pagePath}`;
  const page = beforePage(
    pageWhere,
    functionBody(source(pagePath), "buildSlidePage"),
  );
  assertCalls(pageWhere, page, "describeUndrawableTextBlock");
  assert(
    page.includes("if (undrawable !== undefined) throw new Error(undrawable);"),
    `${pageWhere} no longer refuses the text it finds before building the page`,
  );
  const canvasPath =
    "client/src/components/products/slide_deck/slide_editor/slide_editor.tsx";
  const canvasWhere = `attemptGetPageInputs in ${canvasPath}`;
  const canvas = beforePage(
    canvasWhere,
    segment(
      source(canvasPath),
      "async function attemptGetPageInputs(",
      "\n  }\n",
    ),
  );
  assertCalls(canvasWhere, canvas, "findUndrawableSlideTextBlock");
  const refusal = segment(canvas, "if (undrawable !== undefined) {", "\n    }");
  for (const part of ["setPageInputs(", 'status: "error"', "return;"]) {
    assert(
      refusal.includes(part),
      `${canvasWhere} no longer shows its own error and stops before building the page`,
    );
  }
});

// A text block the model writes is refused when slide text cannot draw it,
// wherever a tool takes one.
Deno.test("every slide write that takes a text block refuses a table or an image in it", () => {
  for (
    const [where, body] of [
      [
        `validateAiSlideInput in ${TOOLS}slides.tsx`,
        segment(
          source(TOOLS + "slides.tsx"),
          "function validateAiSlideInput(",
          "\n}\n",
        ),
      ],
      [
        `applySlideUpdate in ${TOOLS}update_slide.ts`,
        segment(
          source(TOOLS + "update_slide.ts"),
          "async function applySlideUpdate(",
          "\n}\n",
        ),
      ],
      [
        `resolveLayoutSpec in ${TOOLS}update_slide.ts`,
        segment(
          source(TOOLS + "update_slide.ts"),
          "async function resolveLayoutSpec(",
          "\n}\n",
        ),
      ],
      [`${TOOLS}drafts.tsx`, source(TOOLS + "drafts.tsx")],
    ]
  ) {
    assertCalls(where, body, "validateTextOnlyMarkdown");
  }
});

// The model is told what a slide shows and how it fits the page in one
// function whichever tool reads or writes the slide in full, so no tool may
// word either itself.
Deno.test("every slide tool tells a slide through describeSlide", () => {
  for (
    const path of [
      TOOLS + "slide_write_result.ts",
      TOOLS + "drafts.tsx",
      TOOLS + "get_slide_images.ts",
      SLIDE_AI + "simplify_slide_for_ai.ts",
    ]
  ) {
    assertCalls(path, source(path), "describeSlide");
  }
  // It is panther's descriptions of the measured page, under the slide
  // fields the model writes with.
  const pagePath = SLIDE_AI + "measure_slide.ts";
  const describe = functionBody(source(pagePath), "describeSlide");
  for (const fn of ["describeSlideForAI", "slideTextField"]) {
    assertCalls(`describeSlide in ${pagePath}`, describe, fn);
  }
  const libPath = "lib/ai_tools/slide_for_ai.ts";
  const forAI = functionBody(source(libPath), "describeSlideForAI");
  for (const fn of ["describePage", "describePageFit", "slidePageNames"]) {
    assertCalls(`describeSlideForAI in ${libPath}`, forAI, fn);
  }
  // The deck outline says only whether each slide fits, in lib's words.
  const outlinePath = SLIDE_AI + "get_deck_summary.ts";
  assertCalls(outlinePath, source(outlinePath), "describeSlideFitInOutline");
});

// Describing a slide runs panther's descriptions, and a throw once a slide
// write has landed would report a landed write as failed, so the slide's line
// is resolved before the write and only written from the slide's id after it.
Deno.test("a slide write describes the slide before the write lands", () => {
  const path = TOOLS + "slide_write_result.ts";
  const where = `prepareSlideWriteResult in ${path}`;
  const prepare = functionBody(source(path), "prepareSlideWriteResult");
  const after = prepare.indexOf("return (slideId, done) =>");
  assert(
    after >= 0,
    `${where} no longer returns the function the write calls once it lands`,
  );
  assertCalls(
    `${where}, before the write`,
    prepare.slice(0, after),
    "describeSlide",
  );
});

// What a block shows, a text block's markdown and a figure's values, is
// stated once, by the slide's line, so get_slides' block summary restates
// neither.
Deno.test("get_slides' block summary leaves what a block shows to the slide's line", () => {
  const path = SLIDE_AI + "simplify_slide_for_ai.ts";
  const where = `summarizeBlock in ${path}`;
  const summary = segment(
    source(path),
    "async function summarizeBlock(",
    "\n}\n",
  );
  assert(
    !summary.includes("markdown"),
    `${where} restates a text block's markdown`,
  );
  assert(
    !/\bdescribeFigure/.test(summary),
    `${where} restates what a figure shows`,
  );
});

// An image cannot say what was shrunk or what does not fit, so each figure
// look's answer tells the model what the figure it drew shows and how it
// fits, in panther's descriptions of its inputs and of the measure it drew.
Deno.test("every figure look's answer states what its figure shows and how it fits through describeFigureForAI", () => {
  for (
    const path of [
      TOOLS + "get_report_figure_images.ts",
      TOOLS + "get_figure_editor_image.ts",
    ]
  ) {
    assert(
      /\bdescribeFigureForAI\([^()]*\.measured,?\s*\)/.test(
        segment(source(path), "new AIToolOutput({", "images:"),
      ),
      `the answer in ${path} no longer states what the figure shows and how it fits through describeFigureForAI of its inputs and its measure`,
    );
  }
});

// A figure write states what the figure then shows, described before the
// write lands, so a throw still means nothing changed.
Deno.test("update_report_figure and update_figure_editor answer what the figure then shows, described before the write", () => {
  for (
    const [path, contract, write] of [
      [
        TOOLS + "report_editor.ts",
        "update_report_figure",
        "ctx.applyFigureUpdate(",
      ],
      [
        TOOLS + "figure_editor.ts",
        "update_figure_editor",
        "view.context.applyDraftConfig(",
      ],
    ]
  ) {
    const where = `${contract} in ${path}`;
    const handler = segment(
      source(path),
      `...copilotToolContract("${contract}"),`,
      "inProgressLabel:",
    );
    const at = handler.indexOf(write);
    assert(at >= 0, `${where} no longer writes through ${write}`);
    assert(
      handler.slice(0, at).includes(
        "const shows = describeFigureForAI(inputs);",
      ),
      `${where} no longer describes the inputs it built before the write`,
    );
    assert(
      handler.slice(at).includes("${shows}`"),
      `${where} no longer answers what the figure shows`,
    );
  }
});

// The model cannot see the canvas badge, so the fit it is told must be the
// badge's measurement, never the layout optimizer's score.
Deno.test("every fit the model is told comes from the page measurement", () => {
  const writePath = TOOLS + "slide_write_result.ts";
  assertCalls(
    `prepareSlideWriteResult in ${writePath}`,
    functionBody(source(writePath), "prepareSlideWriteResult"),
    "measureSlide",
  );
  for (
    const path of [
      TOOLS + "drafts.tsx",
      SLIDE_AI + "get_deck_summary.ts",
      SLIDE_AI + "simplify_slide_for_ai.ts",
    ]
  ) {
    assertCalls(path, source(path), "measureSlide");
  }
  const pagePath = SLIDE_AI + "measure_slide.ts";
  assertCalls(
    `measureSlide in ${pagePath}`,
    functionBody(source(pagePath), "measureSlide"),
    "PageRenderer.measure",
  );
  const renderPath = SLIDE_AI + "render_slide_image.ts";
  assertCalls(renderPath, source(renderPath), "PageRenderer.measure");
});

Deno.test("get_report_figure and get_report_figure_images find a figure and read it as the report draws it through the same functions", () => {
  const editorPath = TOOLS + "report_editor.ts";
  const editor = source(editorPath);
  const read = segment(
    editor,
    '...copilotToolContract("get_report_figure"),',
    "createAITool(",
  );
  const lookPath = TOOLS + "get_report_figure_images.ts";
  const look = source(lookPath);
  for (const fn of ["liveBundleOrRefuse", "reportFigureLookOrRefuse"]) {
    assertCalls(`get_report_figure in ${editorPath}`, read, fn);
    assertCalls(lookPath, look, fn);
  }
  assertCalls(
    `get_report_figure in ${editorPath}`,
    read,
    "describeFigureForAI",
  );
  assertCalls(
    `reportFigureLookOrRefuse in ${editorPath}`,
    functionBody(editor, "reportFigureLookOrRefuse"),
    "getFigureLook",
  );
});

// A report write that adds figures tells the model what each one shows, so
// the prose around it is checked against it, never against rows read before.
Deno.test("every report tool that adds figures tells what each new figure shows", () => {
  const path = TOOLS + "report_editor.ts";
  const editor = source(path);
  assertCalls(
    `describeNewFigures in ${path}`,
    segment(editor, "function describeNewFigures(", "\n}\n"),
    "describeNewFiguresForAI",
  );
  assertCalls(
    `proposeHeldDraft in ${path}`,
    segment(editor, "async function proposeHeldDraft(", "\n  }\n"),
    "describeNewFigures",
  );
  assertCalls(
    `get_report_pages in ${path}`,
    segment(
      editor,
      '...copilotToolContract("get_report_pages"),',
      "createAITool(",
    ),
    "describeNewFigures",
  );
  for (const contract of ["insert_figure", "replace_figure"]) {
    const where = `${contract} in ${path}`;
    const tool = segment(
      editor,
      `...copilotToolContract("${contract}"),`,
      "createAITool(",
    );
    assertCalls(where, tool, "describeNewFigures");
    assert(
      tool.includes("${shows}`"),
      `${where} no longer answers what the new figure shows`,
    );
  }
});

Deno.test("the report's embed and its view context draw a figure through one builder", () => {
  const embedPath =
    "client/src/components/products/_shared/report_figure_embed.tsx";
  assertCalls(
    `ReportFigureEmbed in ${embedPath}`,
    functionBody(source(embedPath), "ReportFigureEmbed"),
    "buildReportFigureInputs",
  );
  const reportPath = "client/src/components/products/report/report.tsx";
  assertCalls(
    `getFigureLook in ${reportPath}`,
    segment(source(reportPath), "getFigureLook:", "\n        },"),
    "buildReportFigureInputs",
  );
});

Deno.test("get_figure_editor and get_figure_editor_image read the editor's preview through the context's getter and tell it through one function", () => {
  const lookPath = TOOLS + "get_figure_editor_image.ts";
  const look = source(lookPath);
  assertCalls(lookPath, look, "getPreview");
  assertCalls(lookPath, look, "describePreviewForAI");
  assertCalls(
    `describePreviewForAI in ${lookPath}`,
    functionBody(look, "describePreviewForAI"),
    "describeFigureForAI",
  );
  const toolsPath = TOOLS + "figure_editor.ts";
  const read = segment(
    source(toolsPath),
    '...copilotToolContract("get_figure_editor"),',
    "createGetFigureEditorImageTool(",
  );
  assertCalls(`get_figure_editor in ${toolsPath}`, read, "getPreview");
  assertCalls(
    `get_figure_editor in ${toolsPath}`,
    read,
    "describePreviewForAI",
  );
  const editorPath =
    "client/src/components/_shared/figure_editor/figure_editor.tsx";
  const editor = source(editorPath);
  assert(
    /getPreview: \(\) => preview\(\)/.test(editor),
    `${editorPath} no longer gives the context the preview memo`,
  );
  assert(
    /<Show\s+when=\{previewState\(\)\}/.test(editor),
    `${editorPath} no longer draws the preview from the preview memo`,
  );
  assertCalls(
    `previewState in ${editorPath}`,
    segment(editor, "const previewState = ", "\n  };"),
    "preview",
  );
});
