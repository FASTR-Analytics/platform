// Slide text used to draw every line that is a list marker and nothing else as
// an empty item, and text under it in that item. CommonMark reads some of those
// lines as a heading's underline, as more of a paragraph, or as code, so the
// stored texts and the version snapshots are rewritten to the source that draws
// what was drawn, with that text after its item, since no source draws it in
// one. A text the rewrite got wrong would change on its slide with no error
// anywhere.
//
//   deno test -A --no-check server/tests/slide_text_transform_test.ts

import { assertEquals } from "@std/assert";
import { transformSlideText } from "../db/migrations/data_transforms/_slide_text.ts";

const REWRITTEN: [stored: string, written: string][] = [
  // Under a line of text: a blank line, with the line's quote markers.
  ["a\n- ", "a\n\n- "],
  ["a\n1. ", "a\n\n1. "],
  ["- a\n  - ", "- a\n\n  - "],
  ["> a\n> - ", "> a\n>\n> - "],
  // Nested in an empty item: no blank line.
  ["- \n\n    - ", "- \n    - "],
  ["- \n\n    - b", "- \n    - b"],
  // Beside a code block, which holds a marker of its own.
  ["a\n- \n\n```\nb\n- \n```", "a\n\n- \n\n```\nb\n- \n```"],
  // Two in one text.
  ["a\n- \n\nb\n- c\n  - ", "a\n\n- \n\nb\n- c\n\n  - "],
  // Text under one, in its item: after it, and the items that follow stay items.
  ["a\n- \nb", "a\n\n- \nb"],
  ["a\n1. \nb\n2. c", "a\n\n1. \nb\n\n2. c"],
  // The same, in what holds the item, wherever its line starts.
  ["a\n- \n  b", "a\n\n- \nb"],
  ["- a\n  - \nb\n  - c", "- a\n\n  - \n  b\n  - c"],
  ["> a\n> - \nb", "> a\n>\n> - \n> b"],
];

const KEPT = [
  "",
  "a\n\n- b\n- ",
  "- a\n- \n- b",
  "1. a\n2. ",
  "# a\n- ",
  "a\n---",
  "a\n-",
  "- \n  - b",
  // Every item is read.
  "- \n  b",
  // An item under the text would leave the item it is nested in.
  "a\n- \nb\n  - c",
  // CommonMark would part the two items into two lists.
  "a\n- \n\n\n- ",
  "```\na\n- \n```",
];

Deno.test("an empty item CommonMark reads as something else is written as one", () => {
  for (const [stored, written] of REWRITTEN) {
    assertEquals(transformSlideText(stored), written, stored);
  }
});

Deno.test("a text that draws what it drew is kept, a rewritten one too", () => {
  for (const text of [...KEPT, ...REWRITTEN.map(([, written]) => written)]) {
    assertEquals(transformSlideText(text), text, text);
  }
});
