// ⚠️  SYNCED FROM report-forge (github.com/NicholasWillmott/report-forge)
// ⚠️  DO NOT EDIT HERE - changes are overwritten on the next sync.
//     Edit the report-forge repo, then run its ./sync.

// What a look will not show as asked, in sentences a host or a model can
// pass on. Not problems (fastrLookProblems: a part that is refused): every
// part here is applied, and reads differently on the page than its name
// says. Empty when the look shows as written.

import { fastrAccentTextFor } from "./report_fastr_css.ts";
import {
  type FastrLook,
  fastrResolveThemeTokens,
  normalizeFastrLook,
} from "./report_fastr_looks.ts";
import type { FastrReportTheme } from "./report_fastr_themes.ts";

export function fastrLookNotes(
  theme: FastrReportTheme,
  look: FastrLook | null | undefined,
): string[] {
  const n = normalizeFastrLook(look);
  if (n === undefined) return [];
  const out: string[] = [];
  if (n.headingColor === "accent") {
    // The colour a heading takes is --fm-accent-text: the accent where it
    // separates from the page's surfaces, the ink where it does not.
    const tokens = fastrResolveThemeTokens(theme, n);
    const shown = fastrAccentTextFor(
      tokens.accent,
      tokens.surfaceAlt,
      tokens.ink,
    );
    if (shown !== tokens.accent) {
      out.push(
        `The accent colour (${tokens.accent}) is too close to the page to read as text, so the headings stay in the ink colour. Choose a darker accent to colour them.`,
      );
    }
  }
  return out;
}
