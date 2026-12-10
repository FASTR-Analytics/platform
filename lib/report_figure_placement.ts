import {
  findReportEmbeds,
  findReportHeadings,
  insertAfterReportHeading,
} from "../report-forge/engine/mod.ts";

// Where a figure the copilot adds lands in a report body, and the check that
// a figure does not stand straight under its section's heading.
//
// insert_figure used to place its figure on the line after a heading, which
// is exactly where the brief says a figure must not stand, so every insert
// was followed by a second proposal that moved it under an opening paragraph
// or wrote one (2026-12-03). The figure now goes after a paragraph the caller
// quotes, and carries the text that reads it, so one proposal is a figure in
// its place with its reading.

export type ReportFigurePlace = {
  // An exact run of the body's text: the figure goes after the paragraph
  // that holds it.
  afterText?: string;
  // A heading's text: the figure goes on the line after it. Neither: the end
  // of the body.
  afterHeading?: string;
};

export function insertReportFigure(
  body: string,
  place: ReportFigurePlace,
  token: string,
  // One or more paragraphs set right after the figure.
  reading?: string,
): { newBody: string } | { error: string } {
  const text = reading?.trim();
  const block = text ? `${token}\n\n${text}` : token;
  if (place.afterText !== undefined && place.afterHeading !== undefined) {
    return {
      error:
        "Give afterText or afterHeading, not both: afterText places the figure after a paragraph, afterHeading straight under a heading.",
    };
  }
  if (place.afterText === undefined) {
    return insertAfterReportHeading(body, place.afterHeading, block);
  }
  const needle = place.afterText;
  if (needle.trim() === "") {
    return { error: "afterText is empty: quote text from the body." };
  }
  const first = body.indexOf(needle);
  if (first < 0) {
    return {
      error:
        "afterText was not found verbatim in the body (whitespace and markup included). Call get_report_editor and quote the end of the paragraph the figure should follow.",
    };
  }
  if (body.indexOf(needle, first + 1) >= 0) {
    return {
      error:
        "afterText occurs more than once in the body: quote more of the paragraph so it is unique.",
    };
  }
  // The paragraph ends at the next blank line, or at the end of the body.
  const from = first + needle.length;
  const blank = /\n[ \t]*\n/.exec(body.slice(from));
  const end = blank === null ? body.replace(/\n+$/, "").length : from +
    blank.index;
  const rest = body.slice(end).replace(/^\n+/, "");
  return {
    newBody: `${body.slice(0, end)}\n\n${block}\n${
      rest === "" ? "" : `\n${rest}`
    }`,
  };
}

// The headings whose section opens with a figure: the line under the heading
// (blank lines aside) is a figure embed and nothing else. A reader meets a
// chart before a word about it. A house style whose figures follow their
// headings directly (the caption introduces the figure) is not held to this:
// the caller skips the check for it.
export function reportFiguresUnderHeadings(body: string): string[] {
  const lines = body.split("\n");
  const out: string[] = [];
  for (const heading of findReportHeadings(body)) {
    // heading.line is 1-based, so this index is the line after it; a setext
    // underline is skipped with the blank lines.
    let i = body.slice(0, heading.to).split("\n").length;
    while (i < lines.length && lines[i].trim() === "") i++;
    const line = lines[i]?.trim() ?? "";
    const embeds = findReportEmbeds(line);
    // The embed alone on its line, its own `{…}` attributes aside.
    if (
      embeds.length === 1 && embeds[0].kind === "figure" &&
      embeds[0].start === 0 &&
      /^(\{[^}]*\})?$/.test(line.slice(embeds[0].end))
    ) {
      out.push(heading.text);
    }
  }
  return out;
}
