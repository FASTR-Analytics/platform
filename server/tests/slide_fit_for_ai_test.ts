// Pins wb-fastr's own part of what the model is told of a slide: the names
// the slide gives panther's page descriptions (a block by its id, a rows or
// cols node by the blocks it holds, a text by the slide field it shows, a
// logo row by its deck setting), the line around those descriptions, which
// slide, then what its page shows, then how it fits, and the deck outline's
// line, which says only whether a slide fits. The descriptions' sentences
// are panther's, pinned there. The client's describeSlide hands lib the slide
// editor's map from a text's primitive id to its slide field
// (SLIDE_TEXT_FIELDS, through slideTextField), which FIELDS reads from its
// source: the module imports the client's panther, which the server's
// typecheck cannot resolve. Each page is measured by panther under a canvas
// whose text metrics are a formula (a character is 0.6 of its font size
// wide), so no font is loaded.
//
//   deno test -A --no-check server/tests/slide_fit_for_ai_test.ts

import { assertEquals, assertStringIncludes } from "@std/assert";
import {
  CanvasRenderContext,
  describePage,
  describePageFit,
  type FigureInputs,
  type MeasuredPage,
  type PageHeaderFooterPartId,
  type PageInputs,
  PageRenderer,
  type PageStackPartId,
  RectCoordsDims,
} from "@timroberton/panther";
import {
  describeSlideFitInOutline,
  describeSlideForAI,
  PAGE_HEIGHT_DU,
  PAGE_WIDTH_DU,
  resolveTS,
  slidePageNames,
} from "lib";

const FIELDS: Record<string, string> = Object.fromEntries(
  [
    ...Deno.readTextFileSync(
      new URL(
        "../../client/src/components/products/slide_deck/slide_editor/slide_fields.ts",
        import.meta.url,
      ),
    ).matchAll(/primitiveId: "(\w+)",\s*field: "(\w+)"/g),
  ].map((m) => [m[1], m[2]]),
);

const fieldOf = (id: string) => FIELDS[id];

const PARTS: readonly (PageStackPartId | PageHeaderFooterPartId)[] = [
  "coverLogos",
  "coverTitle",
  "coverSubtitle",
  "coverAuthor",
  "coverDate",
  "sectionTitle",
  "sectionSubtitle",
  "headerText",
  "subHeaderText",
  "dateText",
  "headerLogos",
  "footerText",
  "footerLogos",
];

function measure(inputs: PageInputs): MeasuredPage {
  let fontPx = 16;
  const ctx = {
    set font(value: string) {
      fontPx = Number(value.match(/(\d+(?:\.\d+)?)px/)?.[1] ?? fontPx);
    },
    get font(): string {
      return `${fontPx}px mock`;
    },
    measureText: (text: string) => ({
      width: text.length * 0.6 * fontPx,
      fontBoundingBoxAscent: 0.8 * fontPx,
      fontBoundingBoxDescent: 0.2 * fontPx,
    }),
  };
  return PageRenderer.measure(
    new CanvasRenderContext(
      ctx as unknown as CanvasRenderingContext2D,
      () => {
        throw new Error("The mock canvas has no layers");
      },
    ),
    new RectCoordsDims([0, 0, PAGE_WIDTH_DU, PAGE_HEIGHT_DU]),
    inputs,
  );
}

// Two districts' coverage, written under "auto-percent", the default.
const COVERAGE: FigureInputs = {
  figureType: "chart-ov",
  data: {
    jsonArray: [
      { district: "Zomba", v: 0.25 },
      { district: "Blantyre", v: 0.5 },
    ],
    jsonDataConfig: { valueProp: "v", indicatorProp: "district" },
  },
};

// The shape buildLayoutFromSpec gives two rows, the second of two cells:
// every block an item inside its own rows node, a row of several cells a
// cols node.
const slide = measure({
  type: "freeform",
  header: "Coverage by district",
  content: {
    type: "rows",
    id: "r0",
    children: [
      {
        type: "rows",
        id: "r1",
        children: [{
          type: "item",
          id: "a1b",
          data: { markdown: "Coverage rose in every district." },
        }],
      },
      {
        type: "cols",
        id: "c1",
        children: [
          {
            type: "rows",
            id: "r2",
            span: 6,
            children: [{ type: "item", id: "c3d", data: COVERAGE }],
          },
          {
            type: "rows",
            id: "r3",
            span: 6,
            children: [{
              type: "item",
              id: "e5f",
              data: {
                image: "data:image/png;base64,iVBORw0KGgo=",
                width: 100,
                height: 50,
              },
            }],
          },
        ],
      },
    ],
  },
});

const fits = measure({
  type: "freeform",
  content: { type: "item", id: "a1b", data: { spacer: true, minH: 100 } },
});

const tooTall = measure({
  type: "freeform",
  content: {
    type: "rows",
    id: "rows",
    children: [
      { type: "item", id: "a1b", data: { spacer: true, minH: 500 } },
      { type: "item", id: "c3d", data: { spacer: true, minH: 500 } },
    ],
  },
});

const shown = (page: MeasuredPage) =>
  resolveTS(
    describePage(page.inputs, slidePageNames(page.inputs, fieldOf)),
    "en",
  );

const fit = (page: MeasuredPage) =>
  resolveTS(
    describePageFit(page, slidePageNames(page.inputs, fieldOf)),
    "en",
  );

const BROKEN = " The slide is broken until it fits.";

Deno.test("every text a page names maps to the slide field it shows", () => {
  assertEquals(FIELDS, {
    headerText: "header",
    subHeaderText: "subHeader",
    dateText: "date",
    footerText: "footer",
    coverTitle: "title",
    coverSubtitle: "subtitle",
    coverAuthor: "presenter",
    coverDate: "date",
    sectionTitle: "sectionTitle",
    sectionSubtitle: "sectionSubtitle",
  });
});

Deno.test("a slide names a block by its id, a rows or cols node by the blocks it holds, a text by its slide field and a logo row by its deck setting", () => {
  const names = slidePageNames(slide.inputs, fieldOf);
  assertEquals(names.node("a1b"), {
    en: "block a1b",
    fr: "le bloc a1b",
    pt: "o bloco a1b",
    th: "บล็อก a1b",
  });
  assertEquals(names.node("r0"), {
    en: "the stack of blocks a1b, c3d, and e5f",
    fr: "la pile des blocs a1b, c3d et e5f",
    pt: "a pilha dos blocos a1b, c3d e e5f",
    th: "กลุ่มแนวตั้งของบล็อก a1b c3d และ e5f",
  });
  assertEquals(names.node("c1"), {
    en: "the row of blocks c3d and e5f",
    fr: "la rangée des blocs c3d et e5f",
    pt: "a linha dos blocos c3d e e5f",
    th: "แถวของบล็อก c3d และ e5f",
  });
  assertEquals(names.node("r1"), {
    en: "the cell of block a1b",
    fr: "la cellule du bloc a1b",
    pt: "a célula do bloco a1b",
    th: "ช่องของบล็อก a1b",
  });
  assertEquals(
    Object.fromEntries(PARTS.map((id) => [id, names.part?.(id)?.en])),
    {
      coverLogos: "the cover's logos (logos.cover)",
      coverTitle: "the title field",
      coverSubtitle: "the subtitle field",
      coverAuthor: "the presenter field",
      coverDate: "the date field",
      sectionTitle: "the sectionTitle field",
      sectionSubtitle: "the sectionSubtitle field",
      headerText: "the header field",
      subHeaderText: "the subHeader field",
      dateText: "the date field",
      headerLogos: "the header's logos (logos.header)",
      footerText: "the footer field",
      footerLogos: "the footer's logos (logos.footer)",
    },
  );
});

Deno.test("a slide's line is the slide, then what its page shows, then how it fits, then whether it is broken", () => {
  assertEquals(
    describeSlideForAI("s1x", slide, fieldOf),
    `Slide s1x: ${shown(slide)} ${fit(slide)}`,
  );
  for (
    const sentence of [
      'The header field is "Coverage by district".',
      "The page's content is the stack of blocks a1b, c3d, and e5f.",
      "The stack of blocks a1b, c3d, and e5f holds the cell of block a1b and the row of blocks c3d and e5f, stacked from top to bottom.",
      'Block a1b is a text: "Coverage rose in every district."',
      "The row of blocks c3d and e5f holds the cell of block c3d and the cell of block e5f, side by side from left to right.",
      "Block c3d is a figure.",
      "The values are Zomba: 25%; Blantyre: 50%.",
      "Block e5f is an image.",
    ]
  ) {
    assertStringIncludes(shown(slide), sentence);
  }
  assertEquals(fit(slide), "The content fits the page.");
  const titleTooWide = measure({ type: "cover", title: "w".repeat(400) });
  for (const page of [tooTall, titleTooWide]) {
    assertEquals(
      describeSlideForAI("a1b", page, fieldOf),
      `Slide a1b: ${shown(page)} ${fit(page)}${BROKEN}`,
    );
    assertEquals(
      describeSlideForAI(null, page, fieldOf),
      `Draft slide: ${shown(page)} ${fit(page)}${BROKEN}`,
    );
  }
  assertStringIncludes(fit(tooTall), "Block a1b and block c3d");
  assertStringIncludes(fit(titleTooWide), "the title field");
  assertEquals(
    describeSlideForAI("a1b", new Error("no such image"), fieldOf),
    "Slide a1b: could not be measured: no such image",
  );
});

Deno.test("the deck outline says only whether a slide fits", () => {
  assertEquals(describeSlideFitInOutline(fits), "Fits the page.");
  assertEquals(describeSlideFitInOutline(tooTall), "Does not fit the page.");
  assertEquals(
    describeSlideFitInOutline(new Error("no such image")),
    "Could not be measured: no such image",
  );
});
