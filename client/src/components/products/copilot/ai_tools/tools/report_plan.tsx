import {
  copilotToolContract,
  type ReportOutlineDecision,
  reportOutlineDecisionSchema,
  type ReportPagesRange,
  type ReportPlanDecision,
  reportPlanDecisionSchema,
  t3,
} from "lib";
import { AIToolFailure, type AnyAITool, createAITool } from "panther";
import { copilotViews } from "~/components/instance/copilot/mod.ts";
import {
  ReportOutlineAnswered,
  ReportOutlineCard,
  type ReportOutlineSection,
  ReportPlanAnswered,
  ReportPlanCard,
} from "./report_plan_cards.tsx";

// The sections card and the plan card of a new report (report_plan_cards.tsx).
// Each tool shows its card and waits for the person's answer, as the deck
// blueprint's outline card does; neither writes to the report. Outer tools
// (copilot_tools.ts), never part of the package-bound set: that set is
// rebuilt per package pair, and the card drawn from one instance would
// answer a map the handler of another never reads.

// The length the person approved on the plan card, per report: a whole
// draft is held to it (report_editor.ts). In memory only: a reload forgets
// it, and the draft is then held to no length, as before the card existed.
const agreedPages = new Map<string, ReportPagesRange>();

export function agreedReportPages(
  reportId: string,
): ReportPagesRange | undefined {
  return agreedPages.get(reportId);
}

// The planned draft was accepted: the range has done its work. A later
// whole-report rewrite (a translation, a restructure) is another piece of
// work with its own length, and a translation was held to the first draft's
// range before this (Portuguese runs longer than English).
export function forgetAgreedReportPages(reportId: string): void {
  agreedPages.delete(reportId);
}

type Pending<D> = Map<string, (d: D) => void>;

// The person's answer on the card of one call, or a refusal when the turn is
// stopped first.
async function decisionFrom<D>(
  pending: Pending<D>,
  ctx: { toolUseId: string; signal: AbortSignal },
  what: string,
): Promise<D> {
  let onAbort = () => {};
  try {
    return await new Promise<D>((resolve, reject) => {
      const stopped = () =>
        reject(
          new AIToolFailure(`${what} not answered: generation was stopped.`),
        );
      if (ctx.signal.aborted) {
        stopped();
        return;
      }
      pending.set(ctx.toolUseId, resolve);
      onAbort = stopped;
      ctx.signal.addEventListener("abort", onAbort, { once: true });
    });
  } finally {
    pending.delete(ctx.toolUseId);
    ctx.signal.removeEventListener("abort", onAbort);
  }
}

export function getClientToolsForReportPlan(): AnyAITool[] {
  const outlines: Pending<ReportOutlineDecision> = new Map();
  const plans: Pending<ReportPlanDecision> = new Map();

  const outline = createAITool({
    viewRegistry: copilotViews,
    ...copilotToolContract("propose_report_outline"),
    outputSchema: reportOutlineDecisionSchema,
    handler: (_input, _view, ctx) => decisionFrom(outlines, ctx, "Sections"),
    describeForModel: (d) =>
      d.decision === "approved"
        ? "The user APPROVED these sections. Go on to the full plan: call propose_report_plan."
        : `The user wants the sections changed: ${
          JSON.stringify(d.changes ?? "")
        }. Revise the list and call propose_report_outline again with the whole revised list.`,
    inProgressComponent: (p) => (
      <ReportOutlineCard
        sections={p.input.sections}
        onDecide={(d) => outlines.get(p.toolUseId)?.(d)}
      />
    ),
    displayComponent: (
      p: {
        input: { sections: ReportOutlineSection[] };
        structured?: ReportOutlineDecision;
      },
    ) => (
      <ReportOutlineAnswered
        sections={p.input.sections}
        decision={p.structured}
      />
    ),
    inProgressLabel: t3({
      en: "Waiting for you to review the sections...",
      fr: "En attente de votre avis sur les sections...",
      pt: "A aguardar a sua revisão das secções...",
    }),
  });
  // Engine-managed card, as ask_user_questions: created when its block
  // starts, answered on the card, cancelled by Stop.
  outline.metadata.awaitsUserAction = true;

  const plan = createAITool({
    viewRegistry: copilotViews,
    ...copilotToolContract("propose_report_plan"),
    outputSchema: reportPlanDecisionSchema,
    handler: async (input, view, ctx) => {
      if (input.pages.min > input.pages.max) {
        throw new AIToolFailure(
          `pages.min (${input.pages.min}) is more than pages.max (${input.pages.max}).`,
        );
      }
      const decision = await decisionFrom(plans, ctx, "Plan");
      if (decision.decision === "write") {
        agreedPages.set(view.params.reportId, input.pages);
      }
      return decision;
    },
    describeForModel: (d) =>
      d.decision === "write"
        ? "The user said: Yes, write it. Write the report now, to this plan, in ONE rewrite_report. The plan's page range is remembered: a draft longer than it is held until cut, and a shorter one is held once."
        : d.decision === "revise"
        ? `The user wants the plan changed: ${
          JSON.stringify(d.changes ?? "")
        }. Revise it and call propose_report_plan again with the whole revised plan.`
        : "The user said No: write nothing. Ask briefly what they would like to do instead.",
    inProgressComponent: (p) => (
      <ReportPlanCard
        plan={p.input.plan}
        pages={p.input.pages}
        onDecide={(d) => plans.get(p.toolUseId)?.(d)}
      />
    ),
    displayComponent: (
      p: {
        input: { plan: string; pages: ReportPagesRange };
        structured?: ReportPlanDecision;
      },
    ) => (
      <ReportPlanAnswered
        plan={p.input.plan}
        pages={p.input.pages}
        decision={p.structured}
      />
    ),
    inProgressLabel: t3({
      en: "Waiting for you to review the plan...",
      fr: "En attente de votre avis sur le plan...",
      pt: "A aguardar a sua revisão do plano...",
    }),
  });
  plan.metadata.awaitsUserAction = true;

  return [outline, plan];
}
