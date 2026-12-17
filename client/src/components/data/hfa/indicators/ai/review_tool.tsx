import {
  AIChatToolLoading,
  AIToolFailure,
  callAIStructured,
  createAITool,
} from "panther";
import {
  AI_INLINE_LIST_MAX,
  buildHfaReviewMessage,
  buildHfaReviewSystem,
  copilotToolContract,
  createHfaIndicatorDetailsFormatter,
  filterHfaIndicatorsByVerification,
  type HfaIndicator,
  type HfaIndicatorConfidence,
  type HfaIndicatorReview,
  hfaIndicatorsInLongLabelOrder,
  type HfaIndicatorUpdateInput,
  hfaReviewEditToPatch,
  type HfaReviewOutput,
  hfaReviewOutputSchema,
  modelCallErrorMessage,
  readAppDoc,
  t3,
} from "lib";
import { createSignal } from "solid-js";
import { createAiProxyClient } from "~/components/_shared/mod.ts";
import {
  copilotViews,
  SPA_REFERENCE_DOCS,
} from "~/components/instance/copilot/mod.ts";
import { serverActions } from "~/server_actions";
import { instanceState } from "~/state/instance/t1_store";
import { loadReadInput } from "./read_input.ts";
import {
  checkHfaIndicatorUpdates,
  type HfaUpdateMerge,
  namesAnHfaField,
  type WriteState,
} from "./write_checks.ts";

// review_hfa_indicators: one model call per indicator, made in the browser
// through the proxy, so each counts against the user's limits and is logged
// as any copilot call is. Each answer saves at once through the AI's batch
// save, which puts the indicator at needs human verification.

// The calls in flight after the first, which goes alone so it writes the
// system text to the prompt cache once and every later call reads it.
const IN_FLIGHT = 4;

type ReviewProgress = { answered: number; total: number };

// Each running review's progress, by the tool call it answers: one tool
// instance can have calls in several chats at once.
const [progress, setProgress] = createSignal<
  ReadonlyMap<string, ReviewProgress>
>(new Map());

function setProgressOf(
  toolUseId: string,
  value: ReviewProgress | undefined,
): void {
  setProgress((all) => {
    const next = new Map(all);
    if (value === undefined) next.delete(toolUseId);
    else next.set(toolUseId, value);
    return next;
  });
}

function ReviewInProgress(p: { input: unknown; toolUseId: string }) {
  const label = () => {
    const n = progress().get(p.toolUseId);
    return n === undefined
      ? t3({
        en: "Reviewing HFA indicators...",
        fr: "Examen des indicateurs HFA...",
        pt: "A rever indicadores HFA...",
      })
      : t3({
        en: `Reviewing HFA indicators: ${n.answered} of ${n.total} answered...`,
        fr:
          `Examen des indicateurs HFA : ${n.answered} sur ${n.total} traités...`,
        pt: `A rever indicadores HFA: ${n.answered} de ${n.total} tratados...`,
      });
  };
  return (
    <AIChatToolLoading
      item={{
        type: "tool_in_progress",
        toolUseId: p.toolUseId,
        toolName: "review_hfa_indicators",
        toolInput: p.input,
        label: label(),
      }}
    />
  );
}

type Outcome =
  | { saved: true; confidence: HfaIndicatorConfidence; edited: boolean }
  | { saved: false; reason: string };

// The indicators a call reviews, in long-label order: those it names,
// whatever their state, or else every indicator that needs AI verification.
function indicatorsToReview(
  indicatorIds: string[] | undefined,
  indicators: HfaIndicator[],
  reviews: HfaIndicatorReview[],
): HfaIndicator[] {
  if (indicatorIds === undefined) {
    return hfaIndicatorsInLongLabelOrder(
      filterHfaIndicatorsByVerification(
        indicators,
        reviews,
        "needs_ai_verification",
      ),
    );
  }
  const wanted = new Set(indicatorIds);
  const known = new Set(indicators.map((i) => i.indicatorId));
  const unknown = [...wanted].filter((id) => !known.has(id));
  if (unknown.length > 0) {
    throw new AIToolFailure(
      `Unknown indicator id(s): ${
        unknown.join(", ")
      }. get_hfa_indicators lists the ids. Nothing was reviewed.`,
    );
  }
  return hfaIndicatorsInLongLabelOrder(
    indicators.filter((i) => wanted.has(i.indicatorId)),
  );
}

// The answer's edit as update_hfa_indicators' checks merge it (undefined
// when it changes nothing), or why those checks refuse it.
function checkAnswerEdit(
  indicatorId: string,
  answer: HfaReviewOutput,
  state: WriteState,
):
  | { merge: HfaUpdateMerge<HfaIndicatorUpdateInput> | undefined }
  | { refused: string } {
  const update: HfaIndicatorUpdateInput = {
    indicatorId,
    ...(answer.edit === null ? {} : hfaReviewEditToPatch(answer.edit)),
  };
  if (!namesAnHfaField(update)) return { merge: undefined };
  try {
    return { merge: checkHfaIndicatorUpdates([update], state).changed.at(0) };
  } catch (e) {
    if (e instanceof AIToolFailure) return { refused: e.message };
    throw e;
  }
}

// The state with a saved edit in place, so later checks of the run see it.
function withSavedEdit(
  state: WriteState,
  merge: HfaUpdateMerge<HfaIndicatorUpdateInput>,
): WriteState {
  const id = merge.after.indicatorId;
  return {
    ...state,
    indicators: state.indicators.map((i) =>
      i.indicatorId === id ? merge.after : i
    ),
    code: [
      ...state.code.filter((c) => c.indicatorId !== id),
      ...merge.code.map((c) => ({ ...c, indicatorId: id })),
    ],
    variantCode: [
      ...state.variantCode.filter((c) => c.indicatorId !== id),
      ...merge.variantCode.map((c) => ({ ...c, indicatorId: id })),
    ],
  };
}

// Reviews `ids` in order: the first alone, then IN_FLIGHT at a time, until
// every id is launched, a review throws or the signal aborts. A throw stops
// the launches, and the reviews in flight finish. Returns the first throw.
async function runInOrder(
  ids: string[],
  review: (id: string) => Promise<void>,
  signal: AbortSignal,
): Promise<{ error: unknown } | undefined> {
  let launched = 0;
  let failure: { error: unknown } | undefined;
  const work = async (once: boolean): Promise<void> => {
    while (failure === undefined && !signal.aborted && launched < ids.length) {
      const id = ids[launched];
      launched += 1;
      try {
        await review(id);
      } catch (error) {
        failure ??= { error };
      }
      if (once) return;
    }
  };
  await work(true);
  await Promise.all(Array.from({ length: IN_FLIGHT }, () => work(false)));
  return failure;
}

function indented(text: string): string {
  return text.split("\n").join("\n  ");
}

// What the run left: the reviews saved, the indicators whose answer was not
// saved with the reason, and, after a throw, the error and how many
// indicators no answer reached.
function describeRun(
  indicators: HfaIndicator[],
  outcomes: Map<string, Outcome>,
  failure: { error: unknown } | undefined,
): string {
  const saved = [...outcomes.values()].flatMap((o) => o.saved ? [o] : []);
  const left = indicators.flatMap((i) => {
    const outcome = outcomes.get(i.indicatorId);
    return outcome !== undefined && !outcome.saved
      ? [{ id: i.indicatorId, reason: outcome.reason }]
      : [];
  });
  const count = (c: HfaIndicatorConfidence) =>
    saved.filter((o) => o.confidence === c).length;
  return [
    saved.length === 0
      ? "No review was saved."
      : `Reviewed and saved ${saved.length} of ${indicators.length} indicators, ${
        saved.filter((o) => o.edited).length
      } of them edited. Each now needs human verification: ${
        count("check_closely")
      } to check closely, ${count("quick_check")} for a quick check.`,
    ...(left.length === 0 ? [] : left.length > AI_INLINE_LIST_MAX
      ? [
        `${left.length} indicators were answered but not saved, so they still need AI verification; get_hfa_indicators with verification "needs_ai_verification" lists them.`,
      ]
      : [
        `${left.length} indicators were answered but not saved, so they still need AI verification:`,
        ...left.map(({ id, reason }) => `- ${id}: ${indented(reason)}`),
      ]),
    ...(failure === undefined ? [] : [
      `The review stopped on an error, so ${
        indicators.length - outcomes.size
      } indicators were not reviewed and still need AI verification. The error: ${
        modelCallErrorMessage(failure.error)
      }`,
    ]),
  ].join("\n");
}

export function buildHfaReviewTool() {
  return createAITool({
    viewRegistry: copilotViews,
    ...copilotToolContract("review_hfa_indicators"),
    handler: async (input, _view, ctx) => {
      const entry = SPA_REFERENCE_DOCS.find((d) => d.id === "hfa-indicators");
      if (entry === undefined) {
        throw new Error("The hfa-indicators reference document is missing.");
      }
      const [read, standard] = await Promise.all([
        loadReadInput(true),
        readAppDoc(entry, undefined),
      ]);
      if (read.dictionary.timePoints.every((tp) => tp.variables.length === 0)) {
        throw new AIToolFailure(
          "No time point holds survey variables yet, so there is nothing to check the code against. Nothing was reviewed.",
        );
      }
      const indicators = indicatorsToReview(
        input.indicatorIds,
        read.indicators,
        read.reviews,
      );
      if (indicators.length === 0) {
        return "No indicator needs AI verification, so nothing was reviewed.";
      }
      const system = buildHfaReviewSystem(
        read,
        standard,
        instanceState.instanceLanguage,
      );
      const formatDetails = createHfaIndicatorDetailsFormatter(read);
      const sdkClient = createAiProxyClient();
      const outcomes = new Map<string, Outcome>();
      let state: WriteState = read;
      let answered = 0;

      const saveAnswer = async (
        indicatorId: string,
        answer: HfaReviewOutput,
      ): Promise<Outcome> => {
        const checked = checkAnswerEdit(indicatorId, answer, state);
        if ("refused" in checked) {
          return {
            saved: false,
            reason: `its edit failed the checks: ${checked.refused}`,
          };
        }
        const res = await serverActions.saveHfaIndicatorsBatch({
          indicators: [{
            indicatorId,
            confidence: answer.confidence,
            note: answer.note,
            edit: checked.merge?.edit,
          }],
        });
        if (!res.success) {
          return { saved: false, reason: `its save was refused: ${res.err}` };
        }
        if (checked.merge !== undefined) {
          state = withSavedEdit(state, checked.merge);
        }
        return {
          saved: true,
          confidence: answer.confidence,
          edited: checked.merge !== undefined,
        };
      };

      const review = async (indicatorId: string): Promise<void> => {
        const res = await callAIStructured(
          { sdkClient, system: () => system },
          [{
            role: "user",
            content: buildHfaReviewMessage(formatDetails, indicatorId),
          }],
          hfaReviewOutputSchema,
          { signal: ctx.signal },
        );
        answered += 1;
        setProgressOf(ctx.toolUseId, { answered, total: indicators.length });
        if (ctx.signal.aborted) return;
        outcomes.set(
          indicatorId,
          res.data === null
            ? {
              saved: false,
              reason: `the answer was unusable (stop reason: ${
                res.stopReason ?? "none"
              })`,
            }
            : await saveAnswer(indicatorId, res.data),
        );
      };

      setProgressOf(ctx.toolUseId, { answered, total: indicators.length });
      try {
        const failure = await runInOrder(
          indicators.map((i) => i.indicatorId),
          review,
          ctx.signal,
        );
        if (ctx.signal.aborted) {
          throw new AIToolFailure(
            "Stopped. The answers saved before the stop stay saved.",
          );
        }
        const result = describeRun(indicators, outcomes, failure);
        // Nothing saved: a throw tells the model nothing changed.
        if (
          failure !== undefined && ![...outcomes.values()].some((o) => o.saved)
        ) {
          throw new AIToolFailure(result);
        }
        return result;
      } finally {
        setProgressOf(ctx.toolUseId, undefined);
      }
    },
    inProgressComponent: ReviewInProgress,
    inProgressLabel: t3({
      en: "Reviewing HFA indicators...",
      fr: "Examen des indicateurs HFA...",
      pt: "A rever indicadores HFA...",
    }),
    successMessage: t3({
      en: "Reviewed HFA indicators",
      fr: "Indicateurs HFA examinés",
      pt: "Indicadores HFA revistos",
    }),
  });
}
