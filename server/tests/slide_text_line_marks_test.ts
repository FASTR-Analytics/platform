// The slide toolbar's list, heading and quote commands, and Enter and Tab on a
// list item, read and write a quoted line's list and heading markers after its
// quote markers. Written before them, a bullet on `> a` gives `- > a`, which
// draws "a" twice, and Heading 1 gives `# > a`, which draws "> a". Each list
// edit is checked against what panther draws, quoted and unquoted.
//
//   deno test -A --no-check server/tests/slide_text_line_marks_test.ts

import { assertEquals } from "@std/assert";
import { type ParsedMarkdownItem, parseMarkdown } from "@timroberton/panther";
import {
  analyzeSlideMarkdown,
  SLIDE_EMPTY_ITEM_PLACEHOLDER,
  slideEnterListItem,
  slideIndentList,
  slideInsertText,
  type SlideLineEdit,
  slideLineMarks,
  slideRenderMarkdown,
  slideSetHeadingLevel,
  type SlideTextSelection,
  slideToggleList,
  slideToggleQuote,
} from "lib";

type Command = (text: string, sel: SlideTextSelection) => SlideLineEdit;

const P = SLIDE_EMPTY_ITEM_PLACEHOLDER;

const bullets: Command = (t, s) => slideToggleList(t, s, false);
const numbers: Command = (t, s) => slideToggleList(t, s, true);
const heading = (level: number): Command => (t, s) =>
  slideSetHeadingLevel(t, s, level);
const quote: Command = slideToggleQuote;
const indent: Command = (t, s) => slideIndentList(t, s, false);
const outdent: Command = (t, s) => slideIndentList(t, s, true);

const caret = (head: number): SlideTextSelection => ({
  from: head,
  to: head,
  head,
});
const whole = (text: string): SlideTextSelection => ({
  from: 0,
  to: text.length,
  head: text.length,
});

function applyEdit(text: string, e: Pick<SlideLineEdit, "changes">): string {
  return [...e.changes]
    .sort((a, b) => b.from - a.from)
    .reduce((t, c) => t.slice(0, c.from) + c.insert + t.slice(c.to), text);
}

function apply(
  text: string,
  command: Command,
  sel: SlideTextSelection = whole(text),
): string {
  return applyEdit(text, command(text, sel));
}

/** Enter with the caret at `at` (the end by default): the text and caret, or
 *  undefined where Enter is a plain line break. */
function enter(text: string, at = text.length) {
  const r = slideEnterListItem(text, caret(at));
  return r && { text: applyEdit(text, r), caret: r.caret };
}

/** `x` typed at the caret Enter leaves. */
function enterThenType(text: string, at = text.length): string {
  const r = enter(text, at)!;
  return applyEdit(
    r.text,
    slideInsertText(analyzeSlideMarkdown(r.text), r.caret!, "x"),
  );
}

function trail(text: string, commands: Command[]): string[] {
  return commands.reduce(
    (out, c) => [...out, apply(out[out.length - 1], c)],
    [text],
  );
}

// The blocks panther draws, an empty item included: `>(…)` a quote, `bullet0`
// a level-0 bullet, `h1` a level-1 heading, `p` a paragraph.
function drawn(src: string): string {
  const shape = (items: ParsedMarkdownItem[]): string =>
    items.map((i) =>
      i.type === "blockquote"
        ? `>(${shape(i.items)})`
        : i.type === "list-item"
        ? `${i.listType}${i.level}`
        : i.type === "heading"
        ? `h${i.level}`
        : i.type === "paragraph"
        ? "p"
        : i.type
    ).join(" ");
  return shape(parseMarkdown(slideRenderMarkdown(src)).items);
}

Deno.test("a list goes on and off after a line's quote markers", () => {
  for (
    const [line, bullet, numbered, shape] of [
      ["a", "- a", "1. a", "bullet0"],
      ["> a", "> - a", "> 1. a", ">(bullet0)"],
      ["> > a", "> > - a", "> > 1. a", ">(>(bullet0))"],
    ]
  ) {
    assertEquals(apply(line, bullets), bullet, line);
    assertEquals(drawn(bullet), shape, bullet);
    assertEquals(apply(bullet, bullets), line, bullet);
    assertEquals(apply(line, numbers), numbered, line);
    assertEquals(apply(numbered, numbers), line, numbered);
    assertEquals(apply(bullet, numbers), numbered, bullet);
    assertEquals(apply(numbered, bullets), bullet, numbered);
  }
});

Deno.test("a list started on a line with nothing on it goes inside its quote, the caret after the marker", () => {
  for (
    const [text, out] of [["", "- "], ["> ", "> - "], ["> > ", "> > - "]]
  ) {
    const sel = caret(text.length);
    assertEquals(apply(text, bullets, sel), out, text);
    assertEquals(bullets(text, sel).caret, out.length, text);
  }
});

Deno.test("a heading is set and cleared after a line's quote markers", () => {
  for (
    const [line, h1, h3, shape] of [
      ["a", "# a", "### a", "h1"],
      ["> a", "> # a", "> ### a", ">(h1)"],
      ["> > a", "> > # a", "> > ### a", ">(>(h1))"],
    ]
  ) {
    assertEquals(apply(line, heading(1)), h1, line);
    assertEquals(drawn(h1), shape, h1);
    assertEquals(apply(h1, heading(3)), h3, h1);
    assertEquals(apply(h3, heading(0)), line, h3);
    assertEquals(heading(1)(h1, whole(h1)).changes, [], h1);
  }
});

Deno.test("a selection over quoted and unquoted lines marks each after its own quote markers", () => {
  const text = "> a\nb\n> > c";
  assertEquals(apply(text, bullets), "> - a\n- b\n> > - c");
  assertEquals(apply("> - a\n- b\n> > - c", bullets), text);
  assertEquals(apply("> - a\nb", bullets), "> - a\n- b");
  assertEquals(apply(text, heading(2)), "> ## a\n## b\n> > ## c");
  assertEquals(apply("> ## a\n## b\n> > ## c", heading(0)), text);
  assertEquals(apply("> a\n>\n> b", bullets), "> - a\n>\n> - b");
  assertEquals(apply("> a\n>\n> b", heading(1)), "> # a\n>\n> # b");
  assertEquals(
    apply("> a\nb\n> c", bullets, { from: 2, to: 5, head: 5 }),
    "> - a\n- b\n> c",
  );
  // Each quote depth holds its own list, so each numbers from 1.
  assertEquals(apply(text, numbers), "> 1. a\n1. b\n> > 1. c");
  const nums = apply("> a\n> b\n\nc\nd", numbers);
  assertEquals(nums, "> 1. a\n> 2. b\n\n1. c\n2. d");
  assertEquals(drawn(nums), ">(numbered0 numbered0) numbered0 numbered0");
});

Deno.test("marks read a quoted line's list and heading after its quote markers, as Enter and Tab find its item", () => {
  assertEquals(slideLineMarks("> - a"), {
    list: "bullet",
    headingLevel: 0,
    quote: true,
  });
  assertEquals(slideLineMarks("> > 2. a"), {
    list: "numbered",
    headingLevel: 0,
    quote: true,
  });
  assertEquals(slideLineMarks("> # a"), {
    list: undefined,
    headingLevel: 1,
    quote: true,
  });
  assertEquals(slideLineMarks("> > ### a"), {
    list: undefined,
    headingLevel: 3,
    quote: true,
  });
  assertEquals(slideLineMarks("> a"), {
    list: undefined,
    headingLevel: 0,
    quote: true,
  });
  assertEquals(slideLineMarks("## a"), {
    list: undefined,
    headingLevel: 2,
    quote: false,
  });
  assertEquals(slideLineMarks("- > a"), {
    list: "bullet",
    headingLevel: 0,
    quote: false,
  });
});

Deno.test("marks read a number of at most nine digits as a list marker, as CommonMark does", () => {
  assertEquals(slideLineMarks("123456789. a").list, "numbered");
  assertEquals(drawn("123456789. a"), "numbered0");
  assertEquals(slideLineMarks("1234567890. a").list, undefined);
  assertEquals(drawn("1234567890. a"), "p");
});

Deno.test("Tab nests an item at the text column of the item above, and Shift-Tab moves it back out", () => {
  for (
    const [items, nested, shape] of [
      ["> - a\n> - b", "> - a\n>   - b", ">(bullet0 bullet1)"],
      ["- a\n- b", "- a\n  - b", "bullet0 bullet1"],
      ["> 1. a\n> 2. b", "> 1. a\n>    1. b", ">(numbered0 numbered1)"],
      [
        "1. a\n2. b\n3. c",
        "1. a\n   1. b\n2. c",
        "numbered0 numbered1 numbered0",
      ],
      ["> 10. a\n> 11. b", "> 10. a\n>     1. b", ">(numbered0 numbered1)"],
    ]
  ) {
    const at = items.indexOf("b") + 1;
    assertEquals(apply(items, indent, caret(at)), nested, items);
    assertEquals(drawn(nested), shape, nested);
    assertEquals(apply(nested, outdent, caret(nested.indexOf("b"))), items);
  }
  // An item above that already holds a list: the item joins it.
  assertEquals(
    apply("1. a\n   1. x\n2. b", indent, caret(16)),
    "1. a\n   1. x\n   2. b",
  );
  // The item's own nested lines move with it.
  const deeper = apply("- a\n- b\n  - c", indent, caret(7));
  assertEquals(deeper, "- a\n  - b\n    - c");
  assertEquals(drawn(deeper), "bullet0 bullet1 bullet2");
  assertEquals(indent("> > 1. a", caret(8)).changes, []);
  assertEquals(outdent("> - a", caret(5)).changes, []);
  assertEquals(indent("> a", caret(3)).changes, []);
});

Deno.test("numbers on a nested list keep it nested, each list counting from 1", () => {
  for (
    const [bulleted, numbered, shape] of [
      [
        "> - a\n>   - b\n> - c",
        "> 1. a\n>    1. b\n> 2. c",
        ">(numbered0 numbered1 numbered0)",
      ],
      [
        "- a\n  - b\n  - c\n- d",
        "1. a\n   1. b\n   2. c\n2. d",
        "numbered0 numbered1 numbered1 numbered0",
      ],
    ]
  ) {
    assertEquals(apply(bulleted, numbers), numbered, bulleted);
    assertEquals(drawn(numbered), shape, numbered);
    assertEquals(apply(numbered, bullets), bulleted, numbered);
  }
  // A line that becomes an item keeps its own indentation, so it does not
  // nest under the item it continued.
  const both = apply("- a\n  b", numbers);
  assertEquals(both, "1. a\n  2. b");
  assertEquals(drawn(both), "numbered0 numbered0");
  // An item's marker taken off: its nested lines move to where its text now
  // starts, so a list it held stays one list.
  const unwrapped = apply("- 1. a\n  2. b\n- c", bullets, caret(0));
  assertEquals(unwrapped, "1. a\n2. b\n- c");
  assertEquals(drawn(unwrapped), "numbered0 numbered0 bullet0");
  // A list the command does not change keeps its numbers.
  assertEquals(
    apply("1. x\n1. y\n\nz\n\nw", bullets, caret(15)),
    "1. x\n1. y\n\nz\n\n- w",
  );
});

Deno.test("the first item a numbered list keeps after one that leaves or moves is written as 1, so it still starts a list", () => {
  const off = apply("1. a\n2. b\n3. c", numbers, caret(0));
  assertEquals(off, "a\n1. b\n2. c");
  assertEquals(drawn(off), "p numbered0 numbered0");
  const bulleted = apply("1. a\n2. b\n3. c", bullets, caret(6));
  assertEquals(bulleted, "1. a\n- b\n1. c");
  assertEquals(drawn(bulleted), "numbered0 bullet0 numbered0");
  const lifted = apply("1. a\n   1. b\n   2. c\n2. d", outdent, caret(12));
  assertEquals(lifted, "1. a\n2. b\n   1. c\n3. d");
  assertEquals(drawn(lifted), "numbered0 numbered0 numbered1 numbered0");
});

Deno.test("list commands read a marker with nothing after it, two markers on one line and an item's text column as CommonMark does", () => {
  assertEquals(enter("1. a\n2.", 4), { text: "1. a\n2. \n3.", caret: 8 });
  // Moved under an item's text, a bare marker gets its space: `  -` would
  // underline `a` as a heading.
  const moved = apply("- a\n-", indent, caret(5));
  assertEquals(moved, "- a\n  - ");
  assertEquals(drawn(moved), "bullet0 bullet1");
  // A line's first marker is its item's: Shift-Tab moves the bullet out.
  assertEquals(apply("- a\n  - 1. b", outdent, caret(12)), "- a\n- 1. b");
  // A list whose item shares its line with another item's marker keeps its
  // numbers, since only the line's first marker is read.
  assertEquals(apply("- 1. a\n  - b", numbers, caret(12)), "- 1. a\n  1. b");
  // The text column: after up to four spaces, else one; one after an empty
  // marker.
  for (
    const [above, nested] of [
      ["-   a", "    - b"],
      ["-   ", "  - b"],
      ["-     a", "  - b"],
    ]
  ) {
    assertEquals(
      apply(`${above}\n- b`, indent, caret(above.length + 4)),
      `${above}\n${nested}`,
      above,
    );
  }
  assertEquals(drawn("-   a\n    - b"), "bullet0 bullet1");
});

Deno.test("Enter in a list item starts the next item, numbered after it", () => {
  assertEquals(enter("> - a"), { text: "> - a\n> - ", caret: 10 });
  assertEquals(enter("- a"), { text: "- a\n- ", caret: 6 });
  assertEquals(enter("> 1. a\n> 2. b", 6), {
    text: "> 1. a\n> 2. \n> 3. b",
    caret: 12,
  });
  assertEquals(enter("- ab", 3), { text: "- a\n- b", caret: 6 });
  // The space at the split goes: no line ends in one or starts with one.
  assertEquals(enter("- a b", 4), { text: "- a\n- b", caret: 6 });
  assertEquals(enter("- a b", 3), { text: "- a\n- b", caret: 6 });
  assertEquals(enter("> a"), undefined);
  assertEquals(enter("> - a", 2), undefined);
});

Deno.test("Enter at the start of an item's text adds an empty item above it, drawn", () => {
  assertEquals(enter("> - a", 4), { text: "> - \n> - a", caret: 9 });
  assertEquals(drawn("> - \n> - a"), ">(bullet0 bullet0)");
  assertEquals(enter("1. a\n2. b", 3), {
    text: "1. \n2. a\n3. b",
    caret: 7,
  });
  assertEquals(drawn("1. \n2. a\n3. b"), "numbered0 numbered0 numbered0");
});

Deno.test("Enter in an empty item ends the list, and what is typed next is a paragraph after it", () => {
  assertEquals(enter("> - a\n> - "), { text: "> - a\n>\n> ", caret: 10 });
  assertEquals(drawn(enterThenType("> - a\n> - ")), ">(bullet0 p)");
  assertEquals(enter("- a\n- "), { text: "- a\n\n", caret: 5 });
  assertEquals(drawn(enterThenType("- a\n- ")), "bullet0 p");
  assertEquals(enter("1. a\n2. \n3. b", 8), {
    text: "1. a\n\n\n\n2. b",
    caret: 6,
  });
  assertEquals(
    drawn(enterThenType("1. a\n2. \n3. b", 8)),
    "numbered0 p numbered0",
  );
  assertEquals(enter("- "), { text: "", caret: 0 });
  // A pasted zero-width space draws nothing, so its item is empty too.
  assertEquals(drawn(`- a\n- ${P}`), "bullet0 bullet0");
  assertEquals(enter(`- a\n- ${P}`), { text: "- a\n\n", caret: 5 });
  // A nested empty item moves out a level instead.
  assertEquals(enter("> - a\n>   - "), { text: "> - a\n> - ", caret: 10 });
  assertEquals(enter("1. a\n   1. "), { text: "1. a\n2. ", caret: 8 });
});

Deno.test("quote, list and heading compose in either order and come off again", () => {
  assertEquals(trail("a", [bullets, quote, bullets, quote]), [
    "a",
    "- a",
    "> - a",
    "> a",
    "a",
  ]);
  assertEquals(trail("a", [quote, bullets, quote, bullets]), [
    "a",
    "> a",
    "> - a",
    "- a",
    "a",
  ]);
  assertEquals(trail("a", [heading(1), quote, heading(0), quote]), [
    "a",
    "# a",
    "> # a",
    "> a",
    "a",
  ]);
  assertEquals(trail("a", [quote, heading(1), quote, heading(0)]), [
    "a",
    "> a",
    "> # a",
    "# a",
    "a",
  ]);
  assertEquals(trail("> > a", [numbers, quote, quote, numbers]), [
    "> > a",
    "> > 1. a",
    "> 1. a",
    "1. a",
    "a",
  ]);
});
