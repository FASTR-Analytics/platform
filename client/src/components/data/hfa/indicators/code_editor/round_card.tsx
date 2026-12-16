import {
  type HfaFieldIssue,
  type HfaIndicatorVariantItem,
  labelWithId,
  t3,
} from "lib";
import { Button, Card, TextArea } from "panther";
import { createMemo, For, Index, Show } from "solid-js";

// One code field of the draft: a round's indicator code or filter code, or a
// variant item's code in that round.
export type CodeField =
  | { timePoint: string; field: "code" | "filterCode" }
  | { timePoint: string; field: "variantCode"; itemId: string };

export type CodeFieldAccess = {
  read: (field: CodeField) => string;
  write: (field: CodeField, code: string) => void;
  issues: (field: CodeField) => HfaFieldIssue[];
  onFocus: (field: CodeField) => void;
  registerElement: (field: CodeField, element: HTMLTextAreaElement) => void;
};

const ITEM_GRID_COLUMNS = ["grid-cols-1", "grid-cols-2", "grid-cols-3"];

export function RoundCard(p: {
  timePoint: string;
  type: "binary" | "numeric";
  items: HfaIndicatorVariantItem[];
  access: CodeFieldAccess;
  onCopyToOtherRounds: (() => void) | undefined;
}) {
  return (
    <Card
      header={p.timePoint}
      headerRight={p.onCopyToOtherRounds === undefined ? undefined : (
        <Button
          size="sm"
          outline
          iconName="copy"
          onClick={() => p.onCopyToOtherRounds?.()}
        >
          {t3({
            en: "Copy to other time points",
            fr: "Copier vers les autres points temporels",
            pt: "Copiar para os outros pontos temporais",
          })}
        </Button>
      )}
      spy="md"
    >
      <div class="ui-gap grid grid-cols-2">
        <CodeFieldInput
          label={t3({
            en: `Indicator code (${
              p.type === "binary"
                ? "should evaluate to yes/no"
                : "should evaluate to a number"
            })`,
            fr: `Code de l'indicateur (${
              p.type === "binary"
                ? "doit donner oui/non"
                : "doit donner un nombre"
            })`,
            pt: `Código do indicador (${
              p.type === "binary" ? "deve dar sim/não" : "deve dar um número"
            })`,
          })}
          field={{ timePoint: p.timePoint, field: "code" }}
          access={p.access}
        />
        <CodeFieldInput
          label={t3({
            en: "Filter code (optional, should evaluate to yes/no)",
            fr: "Code filtre (optionnel, doit donner oui/non)",
            pt: "Código de filtro (opcional, deve dar sim/não)",
          })}
          field={{ timePoint: p.timePoint, field: "filterCode" }}
          access={p.access}
        />
      </div>
      <Show when={p.items.length > 0}>
        <div class="ui-spy-sm ui-pad-t border-t">
          <div class="font-700">
            {t3({
              en:
                "Variant items (one numerator code per item; each uses this time point's filter code)",
              fr:
                "Éléments de variante (un code de numérateur par élément ; chacun utilise le code filtre de ce point temporel)",
              pt:
                "Itens de variante (um código de numerador por item; cada um usa o código de filtro deste ponto temporal)",
            })}
          </div>
          <div
            class={`ui-gap grid ${
              ITEM_GRID_COLUMNS[Math.min(p.items.length, 3) - 1]
            }`}
          >
            <For each={p.items}>
              {(item) => (
                <CodeFieldInput
                  label={labelWithId(item.label, item.id)}
                  field={{
                    timePoint: p.timePoint,
                    field: "variantCode",
                    itemId: item.id,
                  }}
                  access={p.access}
                />
              )}
            </For>
          </div>
        </div>
      </Show>
    </Card>
  );
}

function CodeFieldInput(p: {
  label: string;
  field: CodeField;
  access: CodeFieldAccess;
}) {
  const issues = createMemo(() => p.access.issues(p.field));
  return (
    <div class="ui-spy-sm" onFocusIn={() => p.access.onFocus(p.field)}>
      <TextArea
        label={p.label}
        value={p.access.read(p.field)}
        onChange={(v) => p.access.write(p.field, v)}
        ref={(el) => p.access.registerElement(p.field, el)}
        rows={2}
        resizable
        fullWidth
        mono
      />
      <Show when={issues().length > 0}>
        <div>
          <Index each={issues()}>
            {(issue) => (
              <div
                class="text-xs"
                classList={{
                  "text-warning": issue().kind === "result_type",
                  "text-danger": issue().kind !== "result_type",
                  "font-700": issue().kind === "syntax",
                }}
              >
                <Show when={issue().kind === "syntax"}>
                  {t3({ en: "Syntax: ", fr: "Syntaxe : ", pt: "Sintaxe: " })}
                </Show>
                {t3(issue().text)}
              </div>
            )}
          </Index>
        </div>
      </Show>
    </div>
  );
}
