import {
  type HfaIndicatorReview,
  type HfaIndicatorReviewBefore,
  t3,
} from "lib";
import { Button, Callout, type Intent } from "panther";
import { Show } from "solid-js";

// An indicator's verification state, with its current review row when it has
// one: an indicator with none needs AI verification.
export type IndicatorVerification =
  | { state: "needs_ai_verification" }
  | HfaIndicatorReview;

export function verificationLabel(v: IndicatorVerification): string {
  switch (v.state) {
    case "needs_ai_verification":
      return t3({
        en: "Needs AI verification",
        fr: "Vérification par l'IA requise",
        pt: "Requer verificação pela IA",
      });
    case "needs_human_verification":
      return v.confidence === "check_closely"
        ? t3({
          en: "Needs human verification: Check closely",
          fr: "Vérification humaine requise : à examiner de près",
          pt: "Requer verificação humana: verificar com atenção",
        })
        : t3({
          en: "Needs human verification: Quick check",
          fr: "Vérification humaine requise : vérification rapide",
          pt: "Requer verificação humana: verificação rápida",
        });
    case "verified":
      return t3({ en: "Verified", fr: "Vérifié", pt: "Verificado" });
  }
}

// The table's order: what needs the most work first.
export function verificationRank(v: IndicatorVerification): number {
  switch (v.state) {
    case "needs_ai_verification":
      return 0;
    case "needs_human_verification":
      return v.confidence === "check_closely" ? 1 : 2;
    case "verified":
      return 3;
  }
}

function verificationIntent(v: IndicatorVerification): Intent {
  switch (v.state) {
    case "needs_ai_verification":
      return "neutral";
    case "needs_human_verification":
      return v.confidence === "check_closely" ? "warning" : "primary";
    case "verified":
      return "success";
  }
}

// The top of the editor's left column: the indicator's state, and for an
// indicator the AI has left for a person, the AI's note and, while the AI has
// changed it since it was last at needs AI verification or verified, Show
// changes.
export function VerificationBlock(p: {
  verification: IndicatorVerification;
  onShowChanges: (before: HfaIndicatorReviewBefore) => void;
}) {
  const human = () =>
    p.verification.state === "needs_human_verification"
      ? p.verification
      : undefined;
  return (
    <Callout intent={verificationIntent(p.verification)} pad="sm">
      <div class="font-700">{verificationLabel(p.verification)}</div>
      <Show when={human()}>
        {(review) => (
          <>
            <div class="whitespace-pre-wrap">{review().note}</div>
            <Show when={review().before}>
              {(before) => (
                <Button
                  size="sm"
                  intent={verificationIntent(review())}
                  iconName="eye"
                  onClick={() => p.onShowChanges(before())}
                >
                  {t3({
                    en: "Show changes",
                    fr: "Afficher les modifications",
                    pt: "Mostrar alterações",
                  })}
                </Button>
              )}
            </Show>
          </>
        )}
      </Show>
    </Callout>
  );
}
