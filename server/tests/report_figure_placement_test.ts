// Pins where insert_figure places a figure (after a quoted paragraph, with
// its reading) and the check for a figure standing straight under a heading.
//
//   deno test -A --no-check server/tests/report_figure_placement_test.ts

import { assert, assertEquals } from "@std/assert";
import {
  insertReportFigure,
  reportFiguresUnderHeadings,
} from "../../lib/report_figure_placement.ts";

const BODY = [
  "# Antenatal care",
  "",
  "First visits rose in 2024. More women came",
  "back for a fourth visit.",
  "",
  "A second paragraph.",
  "",
  "# Deliveries",
  "",
  "Deliveries rose too.",
  "",
].join("\n");
const TOKEN = "![Visits by year](figure:abc)";

Deno.test("a figure goes after the paragraph that holds afterText, with its reading", () => {
  const res = insertReportFigure(
    BODY,
    { afterText: "First visits rose in 2024." },
    TOKEN,
    "The table shows the rise.\n",
  );
  assert("newBody" in res, JSON.stringify(res));
  assertEquals(
    res.newBody,
    [
      "# Antenatal care",
      "",
      "First visits rose in 2024. More women came",
      "back for a fourth visit.",
      "",
      TOKEN,
      "",
      "The table shows the rise.",
      "",
      "A second paragraph.",
      "",
      "# Deliveries",
      "",
      "Deliveries rose too.",
      "",
    ].join("\n"),
  );
  // The last paragraph of the body.
  const last = insertReportFigure(BODY, { afterText: "rose too." }, TOKEN);
  assert("newBody" in last);
  assert(last.newBody.endsWith(`Deliveries rose too.\n\n${TOKEN}\n`));
});

Deno.test("afterText must be found once, and stands alone", () => {
  const error = (place: Parameters<typeof insertReportFigure>[1]) => {
    const res = insertReportFigure(BODY, place, TOKEN);
    return "error" in res ? res.error : "";
  };
  assert(error({ afterText: "no such text" }).includes("not found"));
  assert(error({ afterText: "rose" }).includes("more than once"));
  assert(
    error({ afterText: "rose too.", afterHeading: "Deliveries" }).includes(
      "not both",
    ),
  );
});

Deno.test("afterHeading and no place keep their old positions", () => {
  const under = insertReportFigure(BODY, { afterHeading: "Deliveries" }, TOKEN);
  assert("newBody" in under);
  assert(under.newBody.includes(`# Deliveries\n\n${TOKEN}\n\n`));
  const appended = insertReportFigure(BODY, {}, TOKEN, "Its reading.");
  assert("newBody" in appended);
  assert(appended.newBody.endsWith(`\n\n${TOKEN}\n\nIts reading.\n`));
});

Deno.test("a figure straight under a heading is found, a figure after a paragraph is not", () => {
  assertEquals(reportFiguresUnderHeadings(BODY), []);
  const under = insertReportFigure(BODY, { afterHeading: "Deliveries" }, TOKEN);
  assert("newBody" in under);
  assertEquals(reportFiguresUnderHeadings(under.newBody), ["Deliveries"]);
  assertEquals(
    reportFiguresUnderHeadings(`# T\n\n${TOKEN}{as=table}\n`),
    ["T"],
  );
  // A line that only starts with an embed, or an image, is not one.
  assertEquals(
    reportFiguresUnderHeadings(
      `# A\n\n${TOKEN} and words\n\n# B\n\n![x](image:i)\n`,
    ),
    [],
  );
});
