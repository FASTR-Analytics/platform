import {
  AIToolFailure,
  createCanvasRenderContextBrowser,
  getFontsForPage,
  loadFontsWithTimeout,
  type MeasuredPage,
  type PageInputs,
  PageRenderer,
  RectCoordsDims,
} from "panther";
import type { Slide, SlideDeckConfig } from "lib";
import { describeSlideFitForAI, PAGE_HEIGHT_DU, PAGE_WIDTH_DU } from "lib";
import { convertSlideToPageInputs } from "~/generate_slide_deck/convert_slide_to_page_inputs";
import { slideTextField } from "~/components/products/slide_deck/slide_editor/mod.ts";
import { describeUndrawableTextBlock } from "./layout_structure.ts";

// A slide's measured page, or the error that kept it from being measured.
export type SlideOverflow = MeasuredPage | Error;

// The page the deck renders for a slide, with the fonts the deck's canvas
// loads for that page, so a measurement here matches the canvas. Every
// measurement of how a slide fits the page builds its page here, so
// no two tools can disagree. A text block panther cannot draw is refused in
// the model's terms before the page is built, since panther's own error names
// functions the model cannot call.
export async function buildSlidePage(
  slide: Slide,
  deckConfig: SlideDeckConfig,
): Promise<PageInputs> {
  const undrawable = slide.type === "content"
    ? describeUndrawableTextBlock(slide.layout)
    : undefined;
  if (undrawable !== undefined) throw new Error(undrawable);
  const res = await convertSlideToPageInputs(slide, undefined, deckConfig);
  if (!res.success) throw new Error(res.err);
  await loadFontsWithTimeout(getFontsForPage(res.data));
  return res.data;
}

export function toSlideOverflowError(err: unknown): Error {
  return err instanceof Error ? err : new Error(String(err));
}

// A slide's page, measured as the deck's canvas measures the page it badges.
// Every fit the model is told comes from here or, for a look, from the
// measurement it draws from. A slide that cannot be measured gives its error,
// so one slide never fails a read of several.
export async function measureSlideOverflow(
  slide: Slide,
  deckConfig: SlideDeckConfig,
): Promise<SlideOverflow> {
  try {
    return PageRenderer.measure(
      createCanvasRenderContextBrowser(),
      new RectCoordsDims([0, 0, PAGE_WIDTH_DU, PAGE_HEIGHT_DU]),
      await buildSlidePage(slide, deckConfig),
    );
  } catch (err) {
    return toSlideOverflowError(err);
  }
}

// A slide the model built that cannot be measured cannot be drawn on the
// canvas or in the PDF export either, so the call that built it is refused.
export function overflowOrRefuse(overflow: SlideOverflow): MeasuredPage {
  if (overflow instanceof Error) {
    throw new AIToolFailure(
      `This slide cannot be drawn: ${overflow.message}. Nothing was changed.`,
    );
  }
  return overflow;
}

// What every tool that reads or writes a slide in full tells the model of how
// it fits the page, with the slide editor's map from a text's primitive id to
// its slide field.
export function describeSlideOverflow(
  slideId: string | null,
  overflow: SlideOverflow,
): string {
  return describeSlideFitForAI(
    slideId,
    overflow,
    (id) => slideTextField(id)?.field,
  );
}
