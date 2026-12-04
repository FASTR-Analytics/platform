// Pins wb-fastr's own part of what the model is told of how a slide fits its
// page: the names the slide gives panther's page description (a block by its
// id, a text by the slide field it shows, a logo row by its deck setting),
// the line around that description, and the deck outline's line, which says
// only whether a slide fits. The description's sentences are panther's,
// pinned there. The client's describeSlideFit hands lib the
// slide editor's map from a text's primitive id to its slide field
// (SLIDE_TEXT_FIELDS, through slideTextField), which FIELDS reads from its
// source: the module imports the client's panther, which the server's
// typecheck cannot resolve. Each page is measured by panther under a canvas
// whose text metrics are a formula (a character is 0.6 of its font size
// wide), so no font is loaded.
//
//   deno test -A --no-check server/tests/slide_overflow_sentence_test.ts

import { assertEquals, assertStringIncludes } from "@std/assert";
import {
  CanvasRenderContext,
  describePageFit,
  type MeasuredPage,
  type PageHeaderFooterPartId,
  type PageInputs,
  PageRenderer,
  type PageStackPartId,
  RectCoordsDims,
} from "@timroberton/panther";
import {
  describeSlideFitForAI,
  describeSlideFitInOutline,
  PAGE_HEIGHT_DU,
  PAGE_WIDTH_DU,
  resolveTS,
  slidePageFitNames,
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

const described = (page: MeasuredPage) =>
  resolveTS(describePageFit(page, slidePageFitNames(fieldOf)), "en");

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

Deno.test("a slide names a block by its id, a text by its slide field and a logo row by its deck setting", () => {
  const names = slidePageFitNames(fieldOf);
  assertEquals(names.node("a1b"), {
    en: "block a1b",
    fr: "le bloc a1b",
    pt: "o bloco a1b",
    th: "บล็อก a1b",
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

Deno.test("a slide's line is the slide, then its page's description, then whether it is broken", () => {
  const titleTooWide = measure({ type: "cover", title: "w".repeat(400) });
  assertEquals(
    describeSlideFitForAI("a1b", fits, fieldOf),
    `Slide a1b: ${described(fits)}`,
  );
  for (const page of [tooTall, titleTooWide]) {
    assertEquals(
      describeSlideFitForAI("a1b", page, fieldOf),
      `Slide a1b: ${described(page)}${BROKEN}`,
    );
    assertEquals(
      describeSlideFitForAI(null, page, fieldOf),
      `Draft slide: ${described(page)}${BROKEN}`,
    );
  }
  assertStringIncludes(described(tooTall), "Block a1b and block c3d");
  assertStringIncludes(described(titleTooWide), "the title field");
  assertEquals(
    describeSlideFitForAI("a1b", new Error("no such image"), fieldOf),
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
