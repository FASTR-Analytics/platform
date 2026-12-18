import { t3 } from "lib";
import { Callout } from "panther";
import { Show } from "solid-js";

export function RunErrorCallout(p: { error: string | undefined }) {
  return (
    <Show when={p.error}>
      <Callout
        intent="danger"
        title={t3({
          en: "Run error",
          fr: "Erreur de l'importation",
          pt: "Erro da importação",
        })}
      >
        <div class="wrap-break-word">{p.error}</div>
      </Callout>
    </Show>
  );
}
