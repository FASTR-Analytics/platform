import {
  composeHfaIndicatorLabel,
  HFA_CODE_LIST_EXAMPLE,
  HFA_CODE_SYMBOLS,
  HFA_CODE_WORDS,
  type HfaDictionaryForValidation,
  type HfaIndicator,
  t3,
  type TranslatableString,
} from "lib";
import {
  Button,
  foldString,
  getSearchTokens,
  Input,
  matchesSearch,
  Tooltip,
} from "panther";
import { createMemo, createSignal, For, Show } from "solid-js";

type RoundDictionary = HfaDictionaryForValidation["timePoints"][number];

const OPERATOR_MEANING: Record<
  (typeof HFA_CODE_SYMBOLS)[number] | (typeof HFA_CODE_WORDS)[number],
  TranslatableString
> = {
  "==": { en: "equal to", fr: "égal à", pt: "igual a" },
  "!=": { en: "not equal to", fr: "différent de", pt: "diferente de" },
  "<": {
    en: "strictly less than",
    fr: "strictement inférieur à",
    pt: "estritamente menor que",
  },
  ">": {
    en: "strictly greater than",
    fr: "strictement supérieur à",
    pt: "estritamente maior que",
  },
  "<=": {
    en: "less than or equal to",
    fr: "inférieur ou égal à",
    pt: "menor ou igual a",
  },
  ">=": {
    en: "greater than or equal to",
    fr: "supérieur ou égal à",
    pt: "maior ou igual a",
  },
  "+": { en: "addition", fr: "addition", pt: "adição" },
  "-": { en: "subtraction", fr: "soustraction", pt: "subtração" },
  "*": { en: "multiplication", fr: "multiplication", pt: "multiplicação" },
  "/": { en: "division", fr: "division", pt: "divisão" },
  AND: {
    en: "both conditions",
    fr: "les deux conditions",
    pt: "ambas as condições",
  },
  OR: { en: "at least one", fr: "au moins une", pt: "pelo menos uma" },
  NOT: { en: "opposite", fr: "contraire", pt: "contrário" },
};

type Operator = {
  label: string;
  text: string;
  caretAt?: number;
  meaning: TranslatableString;
};

const OPERATORS: Operator[] = [
  ...[...HFA_CODE_SYMBOLS, ...HFA_CODE_WORDS].map((operator): Operator => ({
    label: operator,
    text: operator,
    meaning: OPERATOR_MEANING[operator],
  })),
  {
    label: "IN (…)",
    text: "IN ()",
    caretAt: "IN (".length,
    meaning: {
      en:
        `is one of the values in parentheses: ${HFA_CODE_LIST_EXAMPLE} means x is 1 or 2`,
      fr:
        `est l'une des valeurs entre parenthèses : ${HFA_CODE_LIST_EXAMPLE} signifie que x vaut 1 ou 2`,
      pt:
        `é um dos valores entre parênteses: ${HFA_CODE_LIST_EXAMPLE} significa que x é 1 ou 2`,
    },
  },
];

export function VariablesPane(p: {
  round: RoundDictionary | undefined;
  inThisCode: string[];
  indicatorId: string;
  indicators: HfaIndicator[];
  onInsert: (text: string, caretAt?: number) => void;
}) {
  const [search, setSearch] = createSignal("");
  const searchTokens = createMemo(() => getSearchTokens(search()));
  // Each searched text is folded once on first use, not per keystroke.
  const foldedTexts = new Map<string, string>();
  const matches = (text: string) => {
    const known = foldedTexts.get(text);
    const folded = known ?? foldString(text);
    if (known === undefined) foldedTexts.set(text, folded);
    return matchesSearch(folded, searchTokens());
  };

  const variablesById = createMemo(() =>
    new Map((p.round?.variables ?? []).map((v) => [v.variableId, v]))
  );
  const optionsByVariable = createMemo(() =>
    new Map(
      Array.from(
        Map.groupBy(p.round?.values ?? [], (v) => v.variableId),
        ([variableId, values]): [string, string] => [
          variableId,
          values.map((v) => `${v.value}=${v.valueLabel}`).join(", "),
        ],
      ),
    )
  );
  const indicatorsById = new Map(p.indicators.map((i) => [i.indicatorId, i]));
  const otherIndicators = p.indicators.filter((i) =>
    i.indicatorId !== p.indicatorId
  );

  const labelOf = (id: string) => {
    const indicator = indicatorsById.get(id);
    return variablesById().get(id)?.variableLabel ??
      (indicator ? composeHfaIndicatorLabel(indicator, "compact") : "");
  };
  const variables = () =>
    (p.round?.variables ?? []).filter((v) =>
      matches(`${v.variableId} ${v.variableLabel}`)
    );
  const others = () =>
    otherIndicators.filter((i) =>
      matches(`${i.indicatorId} ${i.shortLabel} ${i.definition}`)
    );

  return (
    <div class="ui-pad ui-spy" data-tour="hfa-editor-variables">
      <div class="ui-gap-sm flex items-baseline">
        <div class="ui-text-heading">
          {t3({ en: "Variables", fr: "Variables", pt: "Variáveis" })}
        </div>
        <Show when={p.round}>
          {(round) => <div class="ui-text-caption">{round().timePoint}</div>}
        </Show>
      </div>
      <Input
        value={search()}
        onChange={setSearch}
        placeholder={t3({
          en: "Search variables...",
          fr: "Rechercher des variables...",
          pt: "Pesquisar variáveis...",
        })}
        searchIcon
        clearable
        fullWidth
      />
      <div class="ui-spy-sm">
        <div class="ui-gap-sm flex flex-wrap">
          <For each={OPERATORS}>
            {(operator) => (
              <Tooltip content={t3(operator.meaning)}>
                <Button
                  size="sm"
                  outline
                  onClick={() => p.onInsert(operator.text, operator.caretAt)}
                >
                  <span class="font-mono">{operator.label}</span>
                </Button>
              </Tooltip>
            )}
          </For>
        </div>
        <div class="ui-text-caption">
          {t3({
            en: "Compare a variable with an answer code, as in ",
            fr: "Comparez une variable avec un code de réponse, comme dans ",
            pt: "Compare uma variável com um código de resposta, como em ",
          })}
          <span class="font-mono">q5 == 1</span>
          {t3({
            en: ". Do not use the answer's label in quotation marks: ",
            fr: ". N'utilisez pas le libellé de la réponse entre guillemets : ",
            pt: ". Não use o rótulo da resposta entre aspas: ",
          })}
          <span class="font-mono">
            {t3({ en: 'q5 == "Yes"', fr: 'q5 == "Oui"', pt: 'q5 == "Sim"' })}
          </span>
          {t3({
            en: " is never true.",
            fr: " n'est jamais vrai.",
            pt: " nunca é verdadeiro.",
          })}
        </div>
      </div>
      <Show when={p.inThisCode.length > 0}>
        <div class="bg-base-200 ui-pad-sm ui-spy-sm rounded">
          <div class="ui-text-overline">
            {t3({ en: "In this code", fr: "Dans ce code", pt: "Neste código" })}
          </div>
          <For each={p.inThisCode}>
            {(id) => (
              <div>
                <div class="ui-gap-sm flex items-baseline">
                  <span class="font-700 font-mono">{id}</span>
                  <span class="min-w-0">{labelOf(id)}</span>
                </div>
                <Show when={optionsByVariable().get(id)}>
                  {(options) => <div class="ui-text-caption">{options()}</div>}
                </Show>
              </div>
            )}
          </For>
        </div>
      </Show>
      <Show when={p.round}>
        <div>
          <For each={variables()}>
            {(v) => (
              <div class="ui-pad-y-sm border-b last:border-b-0">
                <div class="ui-gap-sm flex items-baseline">
                  <Button
                    ghost
                    intent="primary"
                    size="sm"
                    onClick={() => p.onInsert(v.variableId)}
                  >
                    <span class="font-mono">{v.variableId}</span>
                  </Button>
                  <span class="min-w-0 flex-1">{v.variableLabel}</span>
                  <span class="text-base-content-muted flex-none">
                    {v.variableType}
                  </span>
                </div>
                <Show when={optionsByVariable().get(v.variableId)}>
                  {(options) => <div class="ui-text-caption">{options()}</div>}
                </Show>
              </div>
            )}
          </For>
        </div>
      </Show>
      <Show when={otherIndicators.length > 0}>
        <div class="ui-spy-sm">
          <div class="ui-text-overline">
            {t3({
              en: "Other indicators",
              fr: "Autres indicateurs",
              pt: "Outros indicadores",
            })}
          </div>
          <div>
            <For each={others()}>
              {(indicator) => (
                <div class="ui-pad-y-sm ui-gap-sm flex items-baseline border-b last:border-b-0">
                  <Button
                    ghost
                    intent="primary"
                    size="sm"
                    onClick={() => p.onInsert(indicator.indicatorId)}
                  >
                    <span class="font-mono">{indicator.indicatorId}</span>
                  </Button>
                  <span class="min-w-0 flex-1">
                    {composeHfaIndicatorLabel(indicator, "compact")}
                  </span>
                </div>
              )}
            </For>
          </div>
        </div>
      </Show>
    </div>
  );
}
