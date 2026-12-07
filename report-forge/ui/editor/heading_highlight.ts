// ⚠️  SYNCED FROM report-forge (github.com/NicholasWillmott/report-forge)
// ⚠️  DO NOT EDIT HERE - changes are overwritten on the next sync.
//     Edit the report-forge repo, then run its ./sync.

// CodeMirror's default highlight style (basicSetup's fallback) sets a markdown
// heading's TEXT bold and underlined, on a span inside the heading's line. The
// line itself already carries the theme's heading cut (cm-fm-h1…6 read
// --fm-hN-weight), so the span's bold only ever disagreed with it: a look or
// theme with regular-weight headings showed them bold in the editor and
// regular in every export, and a heading could wrap in the editor where the
// page layout (which lays out the exported document) said it did not.
//
// The classes are generated (ͼ7, ͼ9 …) and differ between CodeMirror builds,
// so they are read off the style itself: the heading's spec is the one that
// is bold AND underlined, strong's the one that is bold only. With neither
// found (a CodeMirror that restyles them) this returns "" and nothing changes.

import { defaultHighlightStyle } from "@codemirror/language";

function classOfSpec(
  pick: (style: Record<string, unknown>) => boolean,
): string | undefined {
  for (const spec of defaultHighlightStyle.specs) {
    if (!pick(spec as unknown as Record<string, unknown>)) continue;
    const tags = Array.isArray(spec.tag) ? spec.tag : [spec.tag];
    const cls = defaultHighlightStyle.style(tags);
    // One generated class, never a list: it goes into a selector.
    if (cls && /^[^\s.{}]+$/.test(cls)) return cls;
  }
  return undefined;
}

// A rule, for the live surface's sheet, that makes a heading line's text take
// the LINE's weight, at every level. Bold written inside a heading (`**…**`)
// stays bold, as the structure sheet's `strong` rule sets it in print. (The
// underline is taken off beside this rule's caller.)
export function headingHighlightResetCss(scope: string): string {
  const heading = classOfSpec((s) =>
    s.fontWeight === "bold" && s.textDecoration === "underline"
  );
  if (heading === undefined) return "";
  const strong = classOfSpec((s) =>
    s.fontWeight === "bold" && s.textDecoration === undefined
  );
  const notStrong = strong !== undefined ? `:not(.${strong})` : "";
  const lines = [1, 2, 3, 4, 5, 6].map((n) => `${scope} .cm-fm-h${n}`);
  return `${
    lines.map((l) => `${l} .${heading}${notStrong}`).join(", ")
  } { font-weight: inherit; }`;
}
