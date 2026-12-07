// =============================================================================
// A report's own LOOK over its theme: colours, a typeface pairing, the
// headings' case, weight, colour, alignment and scale, corners. The engine's (report-forge/engine/
// report_fastr_looks.ts, FastrLook); this is its stored and wire schema.
// Stored on the report as config.fastrLook beside config.fastrTheme, and on
// a report backbone as look.style, so a backbone carries a look to every
// report written to it.
// =============================================================================

import { z } from "zod";
import {
  FASTR_FONT_PAIR_IDS,
  FASTR_LOOK_CORNERS,
  FASTR_LOOK_HEADING_ALIGNS,
  FASTR_LOOK_HEADING_CASES,
  FASTR_LOOK_HEADING_COLORS,
  FASTR_LOOK_HEADING_SCALES,
  FASTR_LOOK_HEADING_WEIGHTS,
  type FastrFontPairId,
  type FastrLook,
} from "../../report-forge/engine/report_fastr_looks.ts";

const hex6 = z.string().regex(/^#[0-9a-fA-F]{6}$/, "A #rrggbb colour")
  .transform((v) => v.toLowerCase());

export const fastrLookPaletteSchema = z.strictObject({
  paper: hex6.optional(),
  ink: hex6.optional(),
  accent: hex6.optional(),
  warm: hex6.optional(),
});

export const fastrLookSchema = z.strictObject({
  palette: fastrLookPaletteSchema.optional(),
  fonts: z.enum(FASTR_FONT_PAIR_IDS as [FastrFontPairId, ...FastrFontPairId[]])
    .optional(),
  headingCase: z.enum(FASTR_LOOK_HEADING_CASES).optional(),
  headingWeight: z.enum(FASTR_LOOK_HEADING_WEIGHTS).optional(),
  headingColor: z.enum(FASTR_LOOK_HEADING_COLORS).optional(),
  headingAlign: z.enum(FASTR_LOOK_HEADING_ALIGNS).optional(),
  headingScale: z.enum(FASTR_LOOK_HEADING_SCALES).optional(),
  corners: z.enum(FASTR_LOOK_CORNERS).optional(),
});

// The schema's output is a FastrLook (the compile-time check that the two
// stay one shape).
export type ReportLook = z.infer<typeof fastrLookSchema>;
const _sameShape: (v: ReportLook) => FastrLook = (v) => v;
void _sameShape;
