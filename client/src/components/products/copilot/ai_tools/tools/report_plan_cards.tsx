import {
  type ReportOutlineDecision,
  type ReportPagesRange,
  type ReportPlanDecision,
  t3,
} from "lib";
import { Button, MarkdownPresentationJsx, TextArea } from "panther";
import { createSignal, For, type JSX, Show } from "solid-js";

// The two cards a new report is agreed on before it is drafted: the sections
// (propose_report_outline) and the full plan with its length
// (propose_report_plan). Each shows what the model proposes and takes the
// person's answer; the same content is drawn again, read only, in the
// transcript once answered. The cards exist because a list written in the
// model's own text was left out of nine guided runs in nine (2026-12-03): the
// question arrived with nothing above it. A card cannot be skipped.

export type ReportOutlineSection = { heading: string; covers: string };

const CARD = "bg-base-100 ui-pad ui-spy-sm my-1 max-w-full rounded border";

function SectionList(p: { sections: ReportOutlineSection[] }) {
  return (
    <ol class="ui-spy-sm list-decimal pl-5">
      <For each={p.sections}>
        {(s) => (
          <li>
            <div class="font-700">{s.heading}</div>
            <div class="ui-text-caption">{s.covers}</div>
          </li>
        )}
      </For>
    </ol>
  );
}

function pagesLine(pages: ReportPagesRange): string {
  return pages.min === pages.max
    ? t3({
      en: `Length: ${pages.min} page(s)`,
      fr: `Longueur : ${pages.min} page(s)`,
      pt: `Extensão: ${pages.min} página(s)`,
    })
    : t3({
      en: `Length: ${pages.min} to ${pages.max} pages`,
      fr: `Longueur : ${pages.min} à ${pages.max} pages`,
      pt: `Extensão: ${pages.min} a ${pages.max} páginas`,
    });
}

// The box the person types changes into, with Back and Send.
function ChangesForm(p: {
  label: string;
  onBack: () => void;
  onSend: (text: string) => void;
}) {
  const [text, setText] = createSignal("");
  return (
    <div class="ui-spy-sm">
      <TextArea
        label={p.label}
        value={text()}
        onChange={setText}
        rows={3}
        fullWidth
        autoFocus
      />
      <div class="ui-gap-sm flex justify-end">
        <Button intent="base-300" onClick={p.onBack}>
          {t3({ en: "Back", fr: "Retour", pt: "Voltar" })}
        </Button>
        <Button
          intent="primary"
          disabled={text().trim() === ""}
          onClick={() => p.onSend(text().trim())}
        >
          {t3({ en: "Send", fr: "Envoyer", pt: "Enviar" })}
        </Button>
      </div>
    </div>
  );
}

function AnswerLine(p: { children: JSX.Element }) {
  return <div class="ui-text-caption border-t pt-2">{p.children}</div>;
}

const TITLE_OF_OUTLINE = {
  en: "Proposed sections",
  fr: "Sections proposées",
  pt: "Secções propostas",
};

export function ReportOutlineCard(p: {
  sections: ReportOutlineSection[];
  onDecide: (d: ReportOutlineDecision) => void;
}) {
  const [changing, setChanging] = createSignal(false);
  return (
    <div class={CARD} data-report-card="outline">
      <div class="font-700">{t3(TITLE_OF_OUTLINE)}</div>
      <SectionList sections={p.sections} />
      <Show
        when={changing()}
        fallback={
          <div class="ui-gap-sm flex flex-wrap justify-end">
            <Button intent="base-300" onClick={() => setChanging(true)}>
              {t3({
                en: "Add or remove sections",
                fr: "Ajouter ou retirer des sections",
                pt: "Adicionar ou remover secções",
              })}
            </Button>
            <Button
              intent="primary"
              onClick={() => p.onDecide({ decision: "approved" })}
            >
              {t3({
                en: "These sections look good",
                fr: "Ces sections conviennent",
                pt: "Estas secções estão bem",
              })}
            </Button>
          </div>
        }
      >
        <ChangesForm
          label={t3({
            en: "Which sections should be added, removed or changed?",
            fr: "Quelles sections faut-il ajouter, retirer ou modifier ?",
            pt: "Que secções devem ser adicionadas, removidas ou alteradas?",
          })}
          onBack={() => setChanging(false)}
          onSend={(changes) => p.onDecide({ decision: "changes", changes })}
        />
      </Show>
    </div>
  );
}

// The outline in the transcript, once answered. `decision` is absent on a
// call that was stopped or failed before an answer.
export function ReportOutlineAnswered(p: {
  sections: ReportOutlineSection[];
  decision?: ReportOutlineDecision;
}) {
  return (
    <div class={CARD} data-report-card="outline-answered">
      <div class="font-700">{t3(TITLE_OF_OUTLINE)}</div>
      <SectionList sections={p.sections} />
      <Show when={p.decision}>
        {(d) => (
          <AnswerLine>
            {d().decision === "approved"
              ? t3({
                en: "You approved these sections.",
                fr: "Vous avez approuvé ces sections.",
                pt: "Aprovou estas secções.",
              })
              : t3({
                en: `You asked for changes: ${d().changes ?? ""}`,
                fr: `Vous avez demandé des modifications : ${
                  d().changes ?? ""
                }`,
                pt: `Pediu alterações: ${d().changes ?? ""}`,
              })}
          </AnswerLine>
        )}
      </Show>
    </div>
  );
}

const TITLE_OF_PLAN = {
  en: "Report plan",
  fr: "Plan du rapport",
  pt: "Plano do relatório",
};

function PlanBody(p: { plan: string; pages: ReportPagesRange }) {
  return (
    <>
      <div class="font-700">{t3(TITLE_OF_PLAN)}</div>
      <div class="ui-text-caption">{pagesLine(p.pages)}</div>
      <div class="text-sm">
        <MarkdownPresentationJsx markdown={p.plan} />
      </div>
    </>
  );
}

export function ReportPlanCard(p: {
  plan: string;
  pages: ReportPagesRange;
  onDecide: (d: ReportPlanDecision) => void;
}) {
  const [changing, setChanging] = createSignal(false);
  return (
    <div class={CARD} data-report-card="plan">
      <PlanBody plan={p.plan} pages={p.pages} />
      <Show
        when={changing()}
        fallback={
          <div class="ui-gap-sm flex flex-wrap justify-end">
            <Button
              intent="base-300"
              onClick={() => p.onDecide({ decision: "stop" })}
            >
              {t3({ en: "No", fr: "Non", pt: "Não" })}
            </Button>
            <Button intent="base-300" onClick={() => setChanging(true)}>
              {t3({
                en: "Keep planning",
                fr: "Continuer à planifier",
                pt: "Continuar a planear",
              })}
            </Button>
            <Button
              intent="primary"
              onClick={() => p.onDecide({ decision: "write" })}
            >
              {t3({
                en: "Yes, write it",
                fr: "Oui, rédigez-le",
                pt: "Sim, escreva-o",
              })}
            </Button>
          </div>
        }
      >
        <ChangesForm
          label={t3({
            en: "What should change in the plan?",
            fr: "Que faut-il changer dans le plan ?",
            pt: "O que deve mudar no plano?",
          })}
          onBack={() => setChanging(false)}
          onSend={(changes) => p.onDecide({ decision: "revise", changes })}
        />
      </Show>
    </div>
  );
}

export function ReportPlanAnswered(p: {
  plan: string;
  pages: ReportPagesRange;
  decision?: ReportPlanDecision;
}) {
  return (
    <div class={CARD} data-report-card="plan-answered">
      <PlanBody plan={p.plan} pages={p.pages} />
      <Show when={p.decision}>
        {(d) => (
          <AnswerLine>
            {d().decision === "write"
              ? t3({
                en: "You asked for the report to be written to this plan.",
                fr: "Vous avez demandé la rédaction du rapport selon ce plan.",
                pt: "Pediu que o relatório fosse escrito segundo este plano.",
              })
              : d().decision === "revise"
              ? t3({
                en: `You asked for changes: ${d().changes ?? ""}`,
                fr: `Vous avez demandé des modifications : ${
                  d().changes ?? ""
                }`,
                pt: `Pediu alterações: ${d().changes ?? ""}`,
              })
              : t3({
                en: "You chose not to write it.",
                fr: "Vous avez choisi de ne pas le rédiger.",
                pt: "Escolheu não o escrever.",
              })}
          </AnswerLine>
        )}
      </Show>
    </div>
  );
}
