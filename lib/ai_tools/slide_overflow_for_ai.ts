import type {
  PageHeaderFooterPartId,
  PageOverflowCause,
  PageStackPartId,
} from "@timroberton/panther";

type PagePartId = PageStackPartId | PageHeaderFooterPartId;

// Each logo row a page can name, by the deck setting that picks its logos.
const LOGO_ROWS: Partial<Record<PagePartId, string>> = {
  coverLogos: "the cover's logos (logos.cover)",
  headerLogos: "the header's logos (logos.header)",
  footerLogos: "the footer's logos (logos.footer)",
};

function listed(names: readonly string[]): string {
  return names.length < 2
    ? names.join("")
    : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

// A text wraps, so only its longest word can be too wide.
function partName(
  id: PagePartId,
  axis: PageOverflowCause["axis"],
  slideFieldOf: (primitiveId: string) => string | undefined,
): string {
  const logos = LOGO_ROWS[id];
  if (logos !== undefined) return logos;
  const field = slideFieldOf(id) ?? id;
  return axis === "width" ? `the longest word of ${field}` : field;
}

type FigureCause = Extract<PageOverflowCause, { where: "figure" }>;

const AXIS_PARTS: Partial<Record<FigureCause["part"], string>> = {
  "tick-labels": "an axis's tick labels",
  "axis-label": "an axis's title",
  line: "an axis's line",
};

const FIGURE_PRIMITIVES: Partial<
  Record<FigureCause["primitive"]["type"], string>
> = {
  "annotation-rect": "an annotation",
  "figure-legend": "the legend",
  "figure-scale-legend-gradient": "the legend",
  "figure-scale-legend-stepped": "the legend",
  "figure-text": "a title, caption or footnote",
  "figure-label": "a label",
  "chart-header": "a panel's header",
  "chart-sub-chart-text": "a text inside the chart",
  "pie-slice": "a pie",
  "table-cell": "a table cell",
  "table-col-header": "a table's column header",
  "table-row-header": "a table's row header",
};

// A mark past an axis bound the author fixed is cut at its plot area and is
// no cause, so what a figure draws past its own rect is one of these parts.
function figurePartName(cause: FigureCause): string {
  return AXIS_PARTS[cause.part] ?? FIGURE_PRIMITIVES[cause.primitive.type] ??
    (cause.part === "label" ? "a label" : "part of it");
}

function figureClause(cause: FigureCause): string {
  const drawn = `the figure in block ${cause.item} draws ${
    figurePartName(cause)
  }`;
  if (cause.available <= 0) {
    return `${drawn} past its ${cause.axis}, and the figure has none`;
  }
  const more = Math.ceil(
    ((cause.need - cause.available) / cause.available) * 100,
  );
  return `${drawn} ${more}% past its ${cause.axis}`;
}

function clause(
  cause: PageOverflowCause,
  slideFieldOf: (primitiveId: string) => string | undefined,
): string {
  if (cause.where === "figure") return figureClause(cause);
  // Only a content area of negative width names the layout's root, which is
  // no block: its one cause stands in for every block it leaves short.
  if (
    cause.where === "layout" && cause.axis === "width" && cause.available < 0
  ) {
    return "the slide's margins leave its content area no width";
  }
  const names = cause.where === "layout"
    ? `${cause.neededBy.length === 1 ? "block" : "blocks"} ${
      listed(cause.neededBy.map((n) => n.id))
    }`
    : listed(
      cause.neededBy.map((n) => partName(n.id, cause.axis, slideFieldOf)),
    );
  const [holder, within] = cause.where === "layout"
    ? [cause.axis === "height" ? "the slide's content area" : "its column", ""]
    : cause.where === "stack"
    ? ["the slide", " inside its margins"]
    : [`the ${cause.where}`, ""];
  const subject = `${names} ${cause.neededBy.length === 1 ? "needs" : "need"}`;
  if (cause.available <= 0) {
    return `${subject} ${cause.axis}, and ${holder} has none${within}`;
  }
  const more = Math.ceil(
    ((cause.need - cause.available) / cause.available) * 100,
  );
  return `${subject} ${more}% more ${cause.axis} than ${holder} has${within}`;
}

// What the model is told of a slide that overflows its page, after
// "OVERFLOWS THE PAGE.": one clause per overflow cause, naming what makes up
// its need in the words the model writes with (blocks by id, a cover's, a
// section's, a header's or a footer's texts by the slide field
// `slideFieldOf` maps their primitive id to, logo rows by their deck
// setting, a figure's part drawn past its rect by the figure's block), the
// axis, and how much more it needs than it has as a share of what it has,
// since the model is never told the page's units.
export function describeSlideOverflowForAI(
  causes: readonly PageOverflowCause[],
  slideFieldOf: (primitiveId: string) => string | undefined,
): string {
  return `Its content does not fit: ${
    causes.map((c) => clause(c, slideFieldOf)).join("; ")
  }. Part of it is squeezed below the size it needs, or runs into the slide's margins, past the edge of the page or over other content. The slide is broken until it fits.`;
}
