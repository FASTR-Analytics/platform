// ⚠️  SYNCED FROM report-forge (github.com/NicholasWillmott/report-forge)
// ⚠️  DO NOT EDIT HERE - changes are overwritten on the next sync.
//     Edit the report-forge repo, then run its ./sync.

// The background layout: lays the current document out in a hidden frame,
// with the SAME paged document the PDF is printed from
// (buildStandaloneReportHtml + Paged.js), and hands back where each page
// starts, in source lines. With measureOnly it stops before Paged.js: the
// block heights at the print column only, which is all the editor's own page
// layout takes from it. Runs after a typing pause, one layout at a time; a
// request arriving mid-layout queues one more run rather than a pile-up.
//
// A full layout (a page check: a host's assistant asking what a body's pages
// look like) says whose breaks it carries (ReportPaginationSource). Paged.js
// left to itself breaks by print's rules, which are not the editor's: give
// `rules: "editor"` for the pages an editor shows for the body.
//
// Layout-only on purpose: figures and images are transparent boxes at the
// size the PDF will give them (the host's size caches: a figure's raster box,
// an image's natural size), so a run is a layout pass in an iframe (hundreds
// of milliseconds for a long report), never a rasterization. Sizes come from
// caches, never from the editor's DOM, so a result does not depend on what
// happened to be scrolled into view when it ran.

import {
  fastrPageStartLines,
  fastrParagraphSplits,
} from "../engine/fastr_markdown_pages.ts";
import {
  fastrEditorLayoutOfPrint,
  fastrTocCutsOfPrint,
} from "../engine/fastr_print_layout.ts";
import {
  FASTR_PAGED_GLOBAL,
  type FastrPagedFooter,
  type FastrPagedResult,
} from "../engine/report_fastr_paged.ts";
import type { ReportPageLayout } from "./exports/paged_pdf.ts";
import {
  buildStandaloneReportHtml,
  type ReportDocument,
  type StandaloneReportOptions,
} from "./exports/standalone_html.ts";

// Whose page breaks a layout carries.
// - "layout": the editor's own, handed in by the host and forced (the pages
//   the author is looking at, and the PDF's).
// - "editor-rules": no editor holds this body, so the pages were laid out by
//   the editor's rules from print's measures and forced.
// - "print": Paged.js's own breaks. They differ from the editor's wherever a
//   paragraph meets a page's foot (print moves it whole, the editor runs it
//   on) and on a page full to within a few px.
export type ReportPaginationSource = "layout" | "editor-rules" | "print";

export type ReportPaginatorDeps = {
  // The document as it stands; undefined while there is nothing to lay out.
  document: () => ReportDocument | undefined;
  footer: () => FastrPagedFooter;
  figureSize: (id: string) => { width: number; height: number } | undefined;
  imageSize: (id: string) => { width: number; height: number } | undefined;
  // Block heights only: no Paged.js, so the result's pages are empty.
  measureOnly?: boolean;
  // The editor's own page layout of the document, when the host has an
  // editor open on it (ReportForgeApi.getPageLayout). Its breaks are forced,
  // as an export forces them, when it was laid out from the very body being
  // laid out here; for any other body it is ignored. These are the pages a
  // PDF exported at this moment prints. An editor that has not yet rendered
  // every block lays the rest out from estimates, and moves those breaks as
  // the author scrolls: for the pages it settles on, leave this out and
  // give `rules: "editor"`.
  layout?: () => ReportPageLayout | undefined;
  // Who breaks the pages when no such layout stands: "print" (the default)
  // leaves it to Paged.js; "editor" lays the document out by the editor's
  // rules first (engine/fastr_print_layout.ts) and forces those breaks, so
  // the pages are the ones an editor opened on this body would show.
  rules?: "print" | "editor";
  // The result, with the body it was laid out from (the editor may have
  // moved on during the layout) and whose breaks it carries.
  onResult: (
    result: FastrPagedResult | undefined,
    body: string,
    source?: ReportPaginationSource,
  ) => void;
};

export type ReportPaginator = {
  // Schedule a run after the debounce window (coalescing repeated calls).
  request: () => void;
  // Run now (a theme or page-size change, where the user is waiting on it).
  requestNow: () => void;
  dispose: () => void;
};

// Short: the editor flows blocks between pages itself as they overflow
// (live_preview_extension's pageBoxPlugin); this run refreshes the heights it
// takes for blocks it has not rendered.
const DEBOUNCE_MS = 400;
const LAYOUT_TIMEOUT_MS = 20_000;
const POLL_MS = 80;

export function createReportPaginator(
  deps: ReportPaginatorDeps,
): ReportPaginator {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let running = false;
  let queued = false;
  let disposed = false;
  let frame: HTMLIFrameElement | undefined;

  function schedule(delay: number) {
    if (disposed) return;
    if (timer !== undefined) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = undefined;
      void run();
    }, delay);
  }

  async function run(): Promise<void> {
    if (disposed) return;
    if (running) {
      queued = true;
      return;
    }
    running = true;
    try {
      const doc = deps.document();
      if (doc === undefined) {
        deps.onResult(undefined, "");
        return;
      }
      // Layout only: no figure is drawn and no image fetched, so the host
      // half of an export is never asked for.
      const lay = (
        paged: NonNullable<StandaloneReportOptions["paged"]>,
        measure?: { layoutDetail: boolean },
      ) =>
        buildStandaloneReportHtml(
          doc,
          {
            assetUrl: (f) => f,
          },
          () => {},
          {
            paged,
            layoutOnly: {
              figureSize: deps.figureSize,
              imageSize: deps.imageSize,
              measureOnly: measure !== undefined,
              layoutDetail: measure?.layoutDetail,
            },
          },
        ).then((html) => disposed ? undefined : layoutInFrame(html));
      const footer = deps.footer();
      if (deps.measureOnly) {
        const result = await lay({ footer }, { layoutDetail: false });
        if (disposed || result === undefined) return;
        deps.onResult(result, doc.body);
        return;
      }
      // Whose breaks: the editor's own for this body, else the editor's
      // rules on print's measures, else Paged.js's.
      let source: ReportPaginationSource = "print";
      let forced: Pick<
        NonNullable<StandaloneReportOptions["paged"]>,
        "pageStarts" | "paraSplits" | "figureFits" | "gapStretches" | "tocParts"
      > = {};
      const standing = deps.layout?.();
      if (standing !== undefined && standing.body === doc.body) {
        source = "layout";
        forced = {
          pageStarts: standing.pageStarts,
          paraSplits: standing.paraSplits,
          figureFits: standing.figureFits,
          gapStretches: standing.gapStretches,
          tocParts: standing.tocParts,
        };
      } else if (deps.rules === "editor") {
        const measured = await lay({ footer }, { layoutDetail: true });
        if (disposed || measured === undefined) return;
        const laid = fastrEditorLayoutOfPrint(measured, doc.body);
        if (laid !== undefined) {
          source = "editor-rules";
          forced = {
            pageStarts: fastrPageStartLines(laid),
            paraSplits: fastrParagraphSplits(laid),
            tocParts: fastrTocCutsOfPrint(measured, doc.body),
          };
        }
      }
      const result = await lay({ footer, ...forced });
      if (disposed || result === undefined) return;
      deps.onResult(result, doc.body, source);
    } catch (e) {
      console.warn("Report pagination failed", e);
      if (!disposed) deps.onResult(undefined, "");
    } finally {
      running = false;
      if (queued && !disposed) {
        queued = false;
        schedule(0);
      }
    }
  }

  function layoutInFrame(html: string): Promise<FastrPagedResult> {
    frame?.remove();
    const f = document.createElement("iframe");
    frame = f;
    // Scripts must run (the polyfill and the runner); same-origin so the
    // result can be read back. The frame is wide enough that no responsive
    // rule collapses a grid: the sheet is Paged.js's box, not the viewport.
    f.setAttribute("sandbox", "allow-same-origin allow-scripts");
    f.setAttribute("aria-hidden", "true");
    f.tabIndex = -1;
    f.style.cssText =
      "position:fixed;left:-30000px;top:0;width:1400px;height:1000px;border:0;visibility:hidden;pointer-events:none;";
    document.body.append(f);
    return new Promise<FastrPagedResult>((resolve, reject) => {
      const started = Date.now();
      const poll = () => {
        if (frame !== f) {
          reject(new Error("superseded"));
          return;
        }
        const win = f.contentWindow as
          | (Window & Record<string, FastrPagedResult | undefined>)
          | null;
        const result = win?.[FASTR_PAGED_GLOBAL];
        if (result !== undefined) {
          f.remove();
          if (frame === f) frame = undefined;
          if (result.error !== undefined) reject(new Error(result.error));
          else resolve(result);
          return;
        }
        if (Date.now() - started > LAYOUT_TIMEOUT_MS) {
          f.remove();
          if (frame === f) frame = undefined;
          reject(new Error("timed out"));
          return;
        }
        setTimeout(poll, POLL_MS);
      };
      f.addEventListener("load", () => setTimeout(poll, POLL_MS), {
        once: true,
      });
      f.srcdoc = html;
    });
  }

  return {
    request: () => schedule(DEBOUNCE_MS),
    requestNow: () => schedule(0),
    dispose: () => {
      disposed = true;
      if (timer !== undefined) clearTimeout(timer);
      frame?.remove();
      frame = undefined;
    },
  };
}
