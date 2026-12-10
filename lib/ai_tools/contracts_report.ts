import { IMAGE_LIMITS } from "@timroberton/panther";
import { z } from "zod";
import {
  FASTR_FONT_PAIR_IDS,
  FASTR_LOOK_CORNERS,
  FASTR_LOOK_HEADING_ALIGNS,
  FASTR_LOOK_HEADING_CASES,
  FASTR_LOOK_HEADING_COLORS,
  FASTR_LOOK_HEADING_SCALES,
  FASTR_LOOK_HEADING_WEIGHTS,
  FASTR_MD_SYNTAX_DOC,
  FASTR_PAGE_TEMPLATE_TOOL_DESCRIPTION,
  fastrThemeIds,
} from "../../report-forge/engine/mod.ts";
import {
  fontLines,
  reportBackboneDraftFieldsDoc,
  reportBackboneDraftToolSchema,
  reportThemeLinesForAI,
  reportThemesOfferedToAI,
} from "../report_backbone_draft.ts";
// Registers this app's `legacy` theme, which get_report_pages's theme enum
// reads from the registry as this module loads.
import "../report_legacy_theme.ts";
import {
  AiFigureConfigPatchSchema,
  AiFigureFromMetricSchema,
} from "../types/ai_input.ts";
import { MAX_LOOK_SUBJECTS } from "./read_bounds.ts";

// The report tools' contracts: see copilot_catalogue.ts.

// Figures a draft adds: each a metric plus a preset, named by a short key the
// body embeds as `![caption](figure:<key>)`. rewrite_report swaps each key for
// a fresh id, so a whole report and its figures are one diff, and the draft
// get_report_pages lays out has the figures it will print with.
const NEW_FIGURE_KEY_RE = /^[a-z][a-z0-9-]{0,39}$/;

const newFiguresSchema = z.array(z.strictObject({
  key: z.string().regex(NEW_FIGURE_KEY_RE).describe(
    "A short lowercase name for this figure, e.g. trend or by-region. The body embeds it as ![caption](figure:<key>).",
  ),
  figure: AiFigureFromMetricSchema,
})).optional();

const draftEditsSchema = z.array(z.strictObject({
  oldText: z.string(),
  newText: z.string(),
  occurrenceIndex: z.number().int().positive().optional(),
})).optional();

const lookHex = z.string().regex(/^#[0-9a-fA-F]{6}$/).describe("#rrggbb");

// A report's agreed length, in printed pages. The plan card states it, and
// a whole draft is held to it (report_editor.ts).
export const reportPagesSchema = z.strictObject({
  min: z.number().int().min(1).max(200),
  max: z.number().int().min(1).max(200),
});
export type ReportPagesRange = z.infer<typeof reportPagesSchema>;

// What the person answered on the outline card and on the plan card: the
// tools' structured output, which their cards in the transcript are drawn
// from.
export const reportOutlineDecisionSchema = z.strictObject({
  decision: z.enum(["approved", "changes"]),
  changes: z.string().optional(),
});
export type ReportOutlineDecision = z.infer<typeof reportOutlineDecisionSchema>;

export const reportPlanDecisionSchema = z.strictObject({
  decision: z.enum(["write", "revise", "stop"]),
  changes: z.string().optional(),
});
export type ReportPlanDecision = z.infer<typeof reportPlanDecisionSchema>;

export const REPORT_TOOL_CONTRACTS = {
  set_report_look: {
    description:
      `Propose a new LOOK for the report: its base theme, its four colours, its typefaces, how its headings are set (capitals, weight, colour, alignment, scale) and the corners of its boxes. The look is not in the body: it never changes the text, and the report keeps its page breaks whatever look it takes, except under headingScale compact, whose smaller headings let more onto a page. A look cannot set an exact heading size, a typeface for the headings alone, underlined headings or the text's own size and spacing: when the user asks for one of those, or an example has it, say so plainly instead of claiming a match you cannot see. The user is asked in the chat to accept or decline the proposed look; nothing changes before they accept. Only the fields you give change; the rest stay as the report has them (reset: true first drops the report's own look back to its theme's). Use it when the user asks to change the style, colours, fonts or feel of the report, names colours (a brand, a flag), or asks for a report to look like another document; never restyle unprompted. Page furniture (frame, header, footer, numbered figures) and cover colours are written in the body (the :::report line and the cover's attributes) with the text tools, not here.

Themes (the base design: how headings are ruled, how boxes and figures are framed):
${reportThemeLinesForAI()}

Typeface pairings (fonts): ${fontLines()}; "theme" goes back to the theme's own faces. The "assessment" theme keeps its own typeface, heading case and weight: on it only colours and corners change.

Colours: paper is the page, ink the text, accent the theme's colour (headings' rules, the good news in charts), warm the second colour (warnings, the bad news, a second series). Choose readable pairs: dark ink on a light paper, or the reverse.`,
    kind: "write",
    inputSchema: z.strictObject({
      summary: z.string().describe(
        "One line for the user saying what changes, e.g. 'Navy and gold, Calibri-style type, square corners'.",
      ),
      theme: z.enum(
        reportThemesOfferedToAI() as [string, ...string[]],
      ).optional(),
      colors: z.strictObject({
        paper: lookHex.optional(),
        ink: lookHex.optional(),
        accent: lookHex.optional(),
        warm: lookHex.optional(),
      }).optional(),
      fonts: z.enum([...FASTR_FONT_PAIR_IDS, "theme"]).optional(),
      headingCase: z.enum(FASTR_LOOK_HEADING_CASES).optional().describe(
        "uppercase sets headings in capitals.",
      ),
      headingWeight: z.enum(FASTR_LOOK_HEADING_WEIGHTS).optional(),
      headingColor: z.enum(FASTR_LOOK_HEADING_COLORS).optional().describe(
        "accent sets the headings in the accent colour (the section number with them); ink in the text colour.",
      ),
      headingAlign: z.enum(FASTR_LOOK_HEADING_ALIGNS).optional().describe(
        "center centres the headings; left sets them at the left margin.",
      ),
      headingScale: z.enum(FASTR_LOOK_HEADING_SCALES).optional().describe(
        "compact sets the section headings only a little larger than the text, as a word-processed bulletin does; normal is the theme's own sizes. Unlike the rest of a look, compact moves page breaks: check the pages after it.",
      ),
      corners: z.enum(FASTR_LOOK_CORNERS).optional().describe(
        "sharp: square boxes (most office documents); soft: slightly rounded; round: rounded.",
      ),
      reset: z.boolean().optional().describe(
        "Drop the report's own look (colours, faces, headings, corners) back to the theme's before applying the rest.",
      ),
    }),
  },

  adopt_example_report: {
    description:
      `Adopt the house style of an EXAMPLE report the user attached to this conversation (a PDF document you can see) for this report: read it and fill every field below, exactly as a person describing its style would. The user is then asked in the chat to accept or decline the example's look (theme, colours, typefaces, headings, corners). On accept, the style is this report's: its page furniture and figure conventions go into the body's :::report line, and the result gives you its HOUSE STYLE brief (cover, length, structure, blocks, voice), which you then write the report to. Call it once per example, before drafting; it changes no text but that header line. Describe how the example is BUILT, never what it says: no finding, number, person or place-specific fact goes into the fields, except the word-for-word lines a field asks for. Measure, do not guess. "" or 0 or [] means the example has none of it, or it cannot be told.

Fields:
${reportBackboneDraftFieldsDoc()}`,
    kind: "write",
    inputSchema: reportBackboneDraftToolSchema,
  },

  save_report_backbone: {
    description:
      "Save this report's style to the report backbone library, so other reports can pick it in the theme picker and the AI writes them to it: the backbone adopted from an example, or (when it has none) the report's own look and structure measured from it. Ask the user first, with ask_user_questions, for its name and whether every report on the instance or only this one may use it. The report is then bound to the saved backbone.",
    kind: "write",
    inputSchema: z.strictObject({
      name: z.string().min(1).max(80).describe(
        "A short name, in the report's language.",
      ),
      description: z.string().max(200).describe(
        "One line on what kind of report it is.",
      ),
      onlyThisReport: z.boolean().describe(
        "true: only this report may use it; false: every report on the instance.",
      ),
    }),
  },

  propose_report_outline: {
    description:
      'Show the user the sections you intend to write for this report, on a card, before any detailed plan: each section\'s heading and one line on what it covers, in plain words and in the language the user writes in (no metric ids, template names or other internal names). The card is the ONLY way the user sees the list, so never ask about sections with ask_user_questions and never rely on your own text to show them. The user presses "These sections look good" or says what to add, remove or change; the result is their answer. On changes, revise the list and call this again with the whole revised list. Call it alone in its response.',
    kind: "read",
    inputSchema: z.strictObject({
      sections: z.array(z.strictObject({
        heading: z.string().min(1).max(160).describe(
          "The section's heading as the report will print it.",
        ),
        covers: z.string().min(1).max(400).describe(
          "One line on what the section covers.",
        ),
      })).min(1).max(40),
    }),
  },

  propose_report_plan: {
    description:
      'Show the user the full plan for this report, on a card, once the sections are agreed: the plan as markdown and the report\'s length in pages. The card is the ONLY way the user sees the plan, so never ask whether to write it with ask_user_questions. Write the plan for the person reading it, who knows their data but not this report format or your tools: for each section its heading, what it will say, the charts or tables it will show (described by what they show), and the headline numbers you found; then the designed pages, each by what the reader will see. No metric ids, presets, block, template or layout names, page-fill percentages or tool names. `pages` is the length you commit to: size it to what the data you read can fill (about one page for each chart with its reading, plus the designed pages), and if that is shorter than the length the user asked for, say so in the plan. The user presses "Yes, write it", "Keep planning" (with what to change) or "No"; the result is their answer. On "Yes, write it" the page range is remembered and the draft is held to it. Call it alone in its response.',
    kind: "read",
    inputSchema: z.strictObject({
      plan: z.string().min(1).max(12000).describe(
        "The plan in plain markdown: a heading or bold line per section, short lines under it.",
      ),
      pages: reportPagesSchema.describe(
        "The report's length in printed pages, cover and designed pages included: the fewest and the most you will deliver.",
      ),
    }),
  },

  get_report_editor: {
    description:
      "Get the report's current body (FASTR Markdown), a headings index (each heading's line and the exact section range rewrite_section would replace), a one-line index of each embedded figure (id, metric, type, caption, active replicant), and the embedded image ids (live editor state, including unsaved changes). ALWAYS call this first before proposing edits. For a figure's full config (the active replicant and the count of its values, slots, filters) call get_report_figure.",
    kind: "read",
    inputSchema: z.strictObject({}),
  },

  get_report_figure: {
    description:
      "Get the FULL configuration of one report figure: its metric, type, " +
      "disaggregations, filters, the active replicant and the count of its " +
      "values, display slots, captions, and the metric's available " +
      "dimensions; then what the figure shows as the report draws it: its " +
      "values in the order drawn, or why it cannot be drawn. Call this before " +
      "update_report_figure; get_dimension_values lists the values a " +
      "replicant or filter takes. figureId is the id after 'figure:' in " +
      "get_report_editor.",
    kind: "read",
    inputSchema: z.strictObject({
      figureId: z
        .string()
        .describe(
          "Figure id from get_report_editor (the part after 'figure:').",
        ),
    }),
  },

  update_report_figure: {
    description:
      "Edit an existing report FIGURE's CONFIGURATION in place — the tool for " +
      "changing the replicant, filters, disaggregation, period, or captions of a " +
      "figure already embedded in the report, regardless of how it was created. " +
      "Provide the figureId (from get_report_editor) and only the fields to " +
      "change; everything else is preserved and the data is re-queried " +
      "automatically. To CHANGE A REPLICANT, use this — it validates the value " +
      "against the available options and errors clearly. It CANNOT change the " +
      "figure's metric/indicator or chart TYPE — to show a different indicator " +
      "or a different chart, use replace_figure instead. The change is applied " +
      "to the live preview and saved immediately; the figure's body token is " +
      "unchanged (no accept/reject diff).",
    kind: "write",
    inputSchema: z.strictObject({
      figureId: z
        .string()
        .describe(
          "Figure id from get_report_editor (the part after 'figure:').",
        ),
      patch: AiFigureConfigPatchSchema,
    }),
  },

  get_report_pages: {
    description:
      `Lay this FASTR Markdown report out as its printed pages (A4 unless the report says otherwise; the pages the PDF and the editor show) and return the page map: every page's fill, the blocks that landed on it with each one's share of the page, and the problems: a page left short (because its next block moved whole to the following page, or because a page break or a page template ends it early), a page holding only the spill of the section before it, a page template whose content stops part way down its page or holds more than it shows, two figures back to back, and a last page that is a stub. Call it with no arguments for the report as it stands (live editor state). Before a rewrite_section that changes what a page holds, pass \`sectionHeading\` and \`newBody\` exactly as rewrite_section will take them, and the report is laid out with that section swapped in: never paste the whole body to check one section. A whole-report draft needs no check here: rewrite_report lays it out itself and holds it while it has problems. (\`markdown\`, with \`newFigures\`, lays out an arbitrary whole body; the reply then ends with what each new figure shows.) Fix what it flags with the page budget in the format guide, then check again; a report whose pages are set is the deliverable.`,
    kind: "read",
    inputSchema: z.strictObject({
      markdown: z.string().optional().describe(
        "A draft body in FASTR Markdown to lay out instead of the current one. It may embed the report's existing figures and the keys of newFigures.",
      ),
      newFigures: newFiguresSchema.describe(
        "With markdown: the figures the draft adds, exactly as you will pass them to rewrite_report.",
      ),
      sectionHeading: z.string().optional().describe(
        "With newBody: the section a rewrite_section would replace, addressed as rewrite_section addresses it.",
      ),
      newBody: z.string().optional().describe(
        "With sectionHeading: the section's new text, heading included, as rewrite_section takes it.",
      ),
      occurrenceIndex: z.number().int().positive().optional().describe(
        "With sectionHeading, for a heading that occurs more than once (1-based).",
      ),
      theme: z.enum(fastrThemeIds() as [string, ...string[]]).optional()
        .describe(
          "Lay the draft out under this theme instead of the report's own.",
        ),
    }),
  },

  get_page_template: {
    description: FASTR_PAGE_TEMPLATE_TOOL_DESCRIPTION,
    kind: "read",
    // Every layout in one call: a call per layout spends a round per layout,
    // and a turn's rounds are capped.
    inputSchema: z.strictObject({
      layouts: z.array(z.string()).optional().describe(
        'Every layout the report will use, e.g. ["exec", "summary", "findings"].',
      ),
      layout: z.string().optional().describe(
        "One layout; prefer layouts.",
      ),
    }),
  },

  rewrite_report: {
    // The FASTR guide rides the description: with the chat's create_report
    // tool gone (v2), this IS how a report gets written from a prompt, and
    // the per-turn view instructions alone left the model writing plain
    // markdown (the same lesson create_report learned on 2026-09-02). A
    // tool description is in the cached system prompt, so the cost is paid
    // once per conversation.
    description:
      `Propose a full rewrite of the report body, written in FASTR Markdown. The user reviews a diff and accepts or rejects — nothing is applied silently. Keep all existing figure/image tokens you want to retain; you may only reference figure/image ids that already exist.

The body MUST be built from the format's \`:::\` blocks — a plain run of headings and paragraphs is rejected unless you pass plain: true, which you do only when the user asked for a plain document. A draft that adds figures carries them in \`newFigures\` (a metric plus a preset each, as insert_figure takes) and embeds each as \`![caption](figure:<key>)\` where it belongs, so the report and its figures are one change. Write the body ONCE: this tool lays the draft out itself, and a draft whose pages have problems, or that adds figures, is held rather than proposed, with the page map's problems and what each new figure shows. Fix a held draft with edit_report_draft (small exact replacements, then it proposes); never resend the whole body, and never pre-check a whole draft with get_report_pages. The format:

${FASTR_MD_SYNTAX_DOC}`,
    kind: "write",
    inputSchema: z.strictObject({
      body: z.string(),
      allowLiteralColors: z.boolean().optional().describe(
        "Set true ONLY when the user explicitly asked for specific literal colours, gradients or image backgrounds (bg=...). Without it, newly-added literal bg= values are rejected — use tones, which follow the theme.",
      ),
      plain: z.boolean().optional().describe(
        "Set true ONLY when the user explicitly asked for a plain document with none of the format's blocks. Without it, a body that uses no blocks is rejected.",
      ),
      newFigures: newFiguresSchema.describe(
        "The figures this draft adds, each embedded in the body as ![caption](figure:<key>). Each becomes a figure of the report when the user accepts.",
      ),
      acceptPageProblems: z.boolean().optional().describe(
        "Leave unset: a draft whose pages have problems is held, and the waiver goes on edit_report_draft after a refusal. Set true ONLY for a problem you cannot fix, and tell the user which remain. It never waives a problem marked MUST FIX (a page more than half empty).",
      ),
      pages: reportPagesSchema.optional().describe(
        'The report\'s agreed length in printed pages. Omit it after an approved propose_report_plan, whose range is remembered. Give it when the user stated a length and there was no plan card ("just write a three-page brief"). A draft longer than max is held until it is cut; a draft shorter than min is held once, to be extended with what the data supports or proposed with the shortfall stated to the user.',
      ),
    }),
  },

  edit_report_draft: {
    description:
      "Fix the draft rewrite_report is holding, then propose it. rewrite_report holds a draft it laid out and could not propose yet: its pages had problems, it broke a rule, or it adds figures whose values the prose must match. Each edit replaces one exact run of the draft's text (oldText, verbatim as you wrote it, whitespace and markup included, unique unless occurrenceIndex is given) with newText; edits apply in order, all or none, and new figures stay embedded by their keys (removing a figure's embed drops it). Move a paragraph by deleting it in one edit and inserting it in another. The edited draft is checked and laid out again: proposed to the user when its pages are set, or refused with what remains and still held. With no edits it proposes the held draft as it stands. This is far cheaper than resending the body: never call rewrite_report again to fix a held draft.",
    kind: "write",
    inputSchema: z.strictObject({
      edits: draftEditsSchema,
      acceptPageProblems: z.boolean().optional().describe(
        "Set true ONLY after a refusal, for a page problem you cannot fix, and tell the user which remain. It never waives a problem marked MUST FIX (a page more than half empty).",
      ),
    }),
  },

  rewrite_section: {
    description:
      "Propose rewriting one heading-bounded section. Address by exact heading text; if the heading is not unique, pass occurrenceIndex (1-based). The section is exactly the range get_report_editor's headings index reports for that heading: from the heading line to the next heading of the same or higher level. newBody replaces that WHOLE range, is written in FASTR Markdown and must include the heading. A section reaches for the format's blocks too — a stat row for its numbers, a callout for its caveat, a band for its turning point (the format is in rewrite_report's description). The user reviews a diff.",
    kind: "write",
    inputSchema: z.strictObject({
      sectionHeading: z.string(),
      newBody: z.string(),
      occurrenceIndex: z.number().int().positive().optional(),
      allowLiteralColors: z.boolean().optional().describe(
        "Set true ONLY when the user explicitly asked for specific literal colours, gradients or image backgrounds (bg=...). Without it, newly-added literal bg= values are rejected — use tones, which follow the theme.",
      ),
    }),
  },

  replace_text: {
    description:
      "Propose a targeted edit: replace an exact run of text (oldText) with newText. oldText must match the current body VERBATIM (whitespace and markup included) and occur exactly once — if it appears multiple times, pass occurrenceIndex (1-based) or include more surrounding text to make it unique. Use this for small/sentence-level edits, or to act on the user's current selection. Several corrections found together (numbers checked against figures, a term changed throughout) go in ONE call: the first as oldText/newText and the rest in moreEdits, so the user reviews one diff and decides once instead of once per correction. Keep any figure/image tokens you intend to retain. The user reviews a diff and accepts or rejects — nothing is applied silently.",
    kind: "write",
    inputSchema: z.strictObject({
      oldText: z.string(),
      newText: z.string(),
      occurrenceIndex: z.number().int().positive().optional(),
      moreEdits: draftEditsSchema.describe(
        "Further replacements for the SAME proposal, applied in order after the first, each against the body as the edits before it left it. All or none: one that does not match refuses the whole call.",
      ),
      allowLiteralColors: z.boolean().optional().describe(
        "Set true ONLY when the user explicitly asked for specific literal colours, gradients or image backgrounds (bg=...). Without it, newly-added literal bg= values are rejected — use tones, which follow the theme.",
      ),
    }),
  },

  insert_figure: {
    description:
      "Propose inserting a live data figure, with the text that reads it, as ONE proposal. The `figure` is a `from_metric` block: a metric plus one of its presets (get metricIds and presets from get_available_metrics), exactly like slide figures, resolved under the report's own results package and scope. Place it with `afterText`: an exact run of text from the body, and the figure goes after the paragraph that holds it. That is how a figure lands where it belongs, after its section's opening paragraph and never straight under the heading. `afterHeading` puts it on the line under a heading (its text must match an existing heading, or the call errors): use it only for a section that has no paragraph yet. With neither, it is appended at the end. Give `reading` whenever the body has no text that reads this figure: one or two paragraphs set right after it, written from data you have already read for the same period and areas, so the user decides once on the figure and its text together. The user reviews a diff; on accept the figure is added to the report and its token inserted, and the result says what the figure shows, to check the reading against.",
    kind: "write",
    inputSchema: z.strictObject({
      figure: AiFigureFromMetricSchema,
      caption: z.string().optional(),
      afterText: z.string().optional().describe(
        "An exact run of text from the body (verbatim, unique): the figure goes after the paragraph that holds it.",
      ),
      afterHeading: z.string().optional().describe(
        "A heading's text: the figure goes straight under it. Only for a section with no paragraph yet; otherwise use afterText.",
      ),
      reading: z.string().max(4000).optional().describe(
        "One or two paragraphs that read the figure, placed right after it. FASTR Markdown prose, no heading.",
      ),
    }),
  },

  replace_figure: {
    description:
      "Propose replacing the chart behind an existing report figure. figureId is one of the figure:<id> tokens (from get_report_editor). The replacement `figure` is the same `from_metric` block as insert_figure (a metric plus one of its presets), except that its `chartTitle` may be omitted. The chart title and the embed caption are each kept unless given: omit `figure.chartTitle` to keep the replaced chart's title, and omit `caption` to keep the embed's caption. Note that if this figure is embedded more than once, a new `caption` is applied to EVERY embed of it, so omit `caption` when you only mean to change the chart. The token is swapped in place, so the user reviews a diff and accepts or rejects. To merely TWEAK an existing figure (its replicant, filters, disaggregation, period, or captions) WITHOUT changing the underlying chart, use update_report_figure instead — replacing here rebuilds the figure and resets settings like the replicant.",
    kind: "write",
    inputSchema: z.strictObject({
      figureId: z.string(),
      figure: AiFigureFromMetricSchema.extend({
        chartTitle: AiFigureFromMetricSchema.shape.chartTitle.optional()
          .describe(
            "Title displayed above the figure. Omit to keep the replaced chart's title.",
          ),
      }),
      caption: z.string().optional(),
    }),
  },

  get_report_figure_images: {
    description:
      `Look at one to ${MAX_LOOK_SUBJECTS} figures of the open report as images, each drawn as the report shows it: in the report's chart palette, in the ink of the ground it sits on, with any change not yet saved. Use it to judge what a figure's configuration cannot tell you: whether its labels, legend and table cells can be read, whether its series can be told apart. The images come back in the order asked, and the result gives each one's size in pixels (a figure too tall for one image is drawn narrower), then, for each figure, what it shows and how it fits the space it is drawn in: either that it fits or what does not fit and what is drawn as a result. You see an image for the rest of this turn and not after, so say in your reply what it showed. Looking again is one call and shows the figure as it is then. A turn takes at most ${IMAGE_LIMITS.MAX_PER_TURN} images.`,
    kind: "read",
    inputSchema: z.strictObject({
      figureIds: z
        .array(z.string())
        .min(1)
        .max(MAX_LOOK_SUBJECTS)
        .describe(
          `Array of one to ${MAX_LOOK_SUBJECTS} figure ids from get_report_editor (the part after 'figure:').`,
        ),
    }),
  },
} as const;
