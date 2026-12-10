import {
  type APIResponseNoData,
  composeHfaIndicatorLabel,
  createHfaCodeParseCache,
  foldHfaIndicatorCode,
  getHfaIndicatorsGuidance,
  HFA_CODE_LIST_EXAMPLE,
  HFA_CODE_SYMBOLS,
  HFA_CODE_WORDS,
  type HfaDictionaryForValidation,
  type HfaFieldIssue,
  type HfaIndicator,
  type HfaIndicatorCategory,
  type HfaIndicatorCode,
  type HfaIndicatorEditorDraft,
  type HfaIndicatorEditorPatch,
  type HfaIndicatorServiceCategory,
  hfaIndicatorsStatus,
  type HfaIndicatorSubCategory,
  type HfaIndicatorVariantCode,
  type HfaIndicatorVariantGroup,
  type HfaIndicatorVariantItem,
  type HfaTaxonomyInput,
  type HfaVerificationField,
  type HfaVerificationFinding,
  type HfaVerificationRows,
  hfaVerificationRule,
  labelWithId,
  t3,
  TC,
  type TranslatableString,
  validateHfaIndicatorCode,
} from "lib";
import {
  Button,
  createButtonAction,
  createQuery,
  EditorComponentProps,
  foldString,
  FrameTop,
  getSearchTokens,
  HeadingBar,
  Input,
  matchesSearch,
  MultiSelect,
  openConfirm,
  plural,
  RadioGroup,
  Select,
  StateHolderWrapper,
  TextArea,
} from "panther";
import {
  batch,
  createMemo,
  createSignal,
  For,
  Match,
  onCleanup,
  onMount,
  Show,
  Switch,
} from "solid-js";
import { pendingSubPageOpen, setPendingSubPageOpen } from "~/state/t4_ui";
import { createStore, unwrap } from "solid-js/store";
import { serverActions } from "~/server_actions";
import { instanceState } from "~/state/instance/t1_store";
import {
  copilotViewController,
  holdCopilotView,
} from "~/components/instance/copilot/mod.ts";
import {
  createHfaDraftFix,
  type HfaDraftFix,
  HfaFieldFindings,
  type HfaIndicatorVerificationState,
  type HfaVerificationState,
  liveHfaVerificationRun,
  noAnswerReason,
} from "./verification/mod.ts";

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

const HFA_CODE_OPERATOR_MEANINGS: [string, TranslatableString][] = [
  ...[...HFA_CODE_SYMBOLS, ...HFA_CODE_WORDS].map((
    operator,
  ): [string, TranslatableString] => [operator, OPERATOR_MEANING[operator]]),
  [HFA_CODE_LIST_EXAMPLE, {
    en: "x is one of the listed values, here 1 or 2",
    fr: "x est l'une des valeurs listées, ici 1 ou 2",
    pt: "x é um dos valores listados, aqui 1 ou 2",
  }],
];

type TempCodeEntry = {
  timePoint: string;
  code: string;
  filterCode: string;
};

type TempState = {
  categoryId: string | null;
  subCategoryId: string | null;
  serviceCategoryIds: string[];
  shortLabel: string;
  definition: string;
  type: "binary" | "numeric";
  aggregation: "sum" | "avg";
  variantGroupId: string | null;
  code: TempCodeEntry[];
  // Per-item numerator code, keyed "timePoint / itemId". The server only
  // stores rows for the indicator's current group, and a confirmed group
  // switch clears the old group's entries here too: otherwise switching back
  // would display deleted code as if it were still persisted.
  variantCode: Record<string, string>;
};

function variantKey(timePoint: string, itemId: string): string {
  return `${timePoint} / ${itemId}`;
}

// The open indicator's verification: its state, undefined until the
// manager's hashes and rows land, its open findings, and its dismissed
// findings of rules not switched off.
type IndicatorFindings = {
  status: HfaIndicatorVerificationState["status"] | undefined;
  open: HfaVerificationFinding[];
  dismissed: HfaVerificationFinding[];
};

// What the loaded editor hands its frame: the save, and the fix, which needs
// the draft the frame does not hold.
type EditorHandle = {
  save: () => Promise<APIResponseNoData>;
  draftFix: () => void;
};

export function HfaIndicatorCodeEditor(
  p: EditorComponentProps<
    {
      indicator: HfaIndicator;
      dictionary: HfaDictionaryForValidation;
      indicators: HfaIndicator[];
      allCode: HfaIndicatorCode[];
      allVariantCode: HfaIndicatorVariantCode[];
      categories: HfaIndicatorCategory[];
      subCategories: HfaIndicatorSubCategory[];
      serviceCategories: HfaIndicatorServiceCategory[];
      variantGroups: HfaIndicatorVariantGroup[];
      variantItems: HfaIndicatorVariantItem[];
      verificationState: () => HfaVerificationState | undefined;
      verificationRows: () => HfaVerificationRows | undefined;
      deleteIndicator: (onDeleted: () => void) => Promise<void>;
    },
    undefined
  >,
) {
  // The editor holds the manager's view; EditorInner sets
  // `hfa_indicator_editor` once the draft store exists (S13).
  holdCopilotView();
  const codeQuery = createQuery(
    () =>
      serverActions.getHfaIndicatorCode({
        indicatorId: p.indicator.indicatorId,
      }),
    t3({
      en: "Loading code...",
      fr: "Chargement du code...",
      pt: "A carregar o código...",
    }),
  );
  const variantCodeQuery = createQuery(
    () =>
      serverActions.getHfaIndicatorVariantCode({
        indicatorId: p.indicator.indicatorId,
      }),
    t3({
      en: "Loading code...",
      fr: "Chargement du code...",
      pt: "A carregar o código...",
    }),
  );

  const [needsSaving, setNeedsSaving] = createSignal(false);
  const [handle, setHandle] = createSignal<EditorHandle>();

  const runSave = () =>
    handle()?.save() ??
      Promise.resolve({ success: true } as APIResponseNoData);

  const fix = createHfaDraftFix();
  onCleanup(fix.abort);

  const save = createButtonAction(runSave, () => {
    setNeedsSaving(false);
    fix.clear();
  });

  const saveAndClose = createButtonAction(runSave, () => {
    p.close(undefined);
  });

  const verify = createButtonAction(() =>
    serverActions.startHfaVerificationRun({
      indicatorIds: [p.indicator.indicatorId],
    })
  );

  const findings = createMemo((): IndicatorFindings => {
    const id = p.indicator.indicatorId;
    const state = p.verificationState()?.byIndicator.get(id);
    const rows = p.verificationRows();
    const rulesOff = new Set<string>(rows?.rulesOff ?? []);
    return {
      status: state?.status,
      open: state?.open ?? [],
      dismissed: rows?.findings.filter((f) =>
        f.indicatorId === id && f.dismissedAt !== null && !rulesOff.has(f.rule)
      ) ?? [],
    };
  });

  const drafting = () => fix.state().status === "drafting";

  return (
    <FrameTop
      panelChildren={
        <HeadingBar
          tonal
          data-tour="hfa-editor-header"
          leftChildren={
            <div class="ui-gap flex items-center">
              <Show
                when={needsSaving()}
                fallback={
                  <Button
                    iconName="chevronLeft"
                    onClick={() => p.close(undefined)}
                  />
                }
              >
                <Button
                  onClick={saveAndClose.click}
                  state={saveAndClose.state()}
                  intent="success"
                  iconName="save"
                >
                  {t3({
                    en: "Save and close",
                    fr: "Sauvegarder et quitter",
                    pt: "Guardar e fechar",
                  })}
                </Button>
                <Button
                  intent="success"
                  iconName="save"
                  onClick={save.click}
                  state={save.state()}
                >
                  {t3({ en: "Save", fr: "Sauvegarder", pt: "Guardar" })}
                </Button>
                <Button intent="neutral" onClick={() => p.close(undefined)}>
                  {t3({ en: "Cancel", fr: "Annuler", pt: "Cancelar" })}
                </Button>
              </Show>
              <Button
                iconName="check"
                outline
                onBackground="base-300"
                onClick={() => verify.click()}
                state={verify.state()}
                disabled={instanceState.hfaVerificationRun?.status ===
                  "stopping"}
              >
                {t3({ en: "Verify", fr: "Vérifier", pt: "Verificar" })}
              </Button>
              <div
                title={needsSaving()
                  ? t3({
                    en:
                      "Save first: the fix is drafted against the saved version and would land over your unsaved edits.",
                    fr:
                      "Sauvegardez d'abord : la correction est préparée à partir de la version sauvegardée et remplacerait vos modifications non sauvegardées.",
                    pt:
                      "Guarde primeiro: a correção é preparada a partir da versão guardada e substituiria as suas edições não guardadas.",
                  })
                  : ""}
              >
                <Button
                  iconName="sparkles"
                  outline
                  onBackground="base-300"
                  onClick={() => handle()?.draftFix()}
                  disabled={handle() === undefined || needsSaving() ||
                    findings().open.length === 0 || drafting()}
                  loading={drafting()}
                >
                  {t3({
                    en: "Draft a fix",
                    fr: "Proposer une correction",
                    pt: "Propor uma correção",
                  })}
                </Button>
              </div>
            </div>
          }
          heading={composeHfaIndicatorLabel(p.indicator, "compact")}
          subheading={p.indicator.shortLabel.trim()
            ? p.indicator.definition
            : undefined}
        >
          <Button
            intent="danger"
            outline
            onBackground="base-300"
            iconName="trash"
            onClick={() => p.deleteIndicator(() => p.close(undefined))}
          >
            {t3(TC.delete)}
          </Button>
        </HeadingBar>
      }
    >
      <StateHolderWrapper state={codeQuery.state()} loadingAndErrorPad="md">
        {(codeSnippets) => (
          <StateHolderWrapper
            state={variantCodeQuery.state()}
            loadingAndErrorPad="md"
          >
            {(variantCodeSnippets) => (
              <EditorInner
                indicator={p.indicator}
                dictionary={p.dictionary}
                indicators={p.indicators}
                allCode={p.allCode}
                allVariantCode={p.allVariantCode}
                categories={p.categories}
                subCategories={p.subCategories}
                serviceCategories={p.serviceCategories}
                variantGroups={p.variantGroups}
                variantItems={p.variantItems}
                initialCodeSnippets={codeSnippets}
                initialVariantCodeSnippets={variantCodeSnippets}
                needsSaving={needsSaving}
                setNeedsSaving={setNeedsSaving}
                findings={findings}
                fix={fix}
                register={(h) => setHandle(h)}
              />
            )}
          </StateHolderWrapper>
        )}
      </StateHolderWrapper>
    </FrameTop>
  );
}

function EditorInner(p: {
  indicator: HfaIndicator;
  dictionary: HfaDictionaryForValidation;
  indicators: HfaIndicator[];
  allCode: HfaIndicatorCode[];
  allVariantCode: HfaIndicatorVariantCode[];
  categories: HfaIndicatorCategory[];
  subCategories: HfaIndicatorSubCategory[];
  serviceCategories: HfaIndicatorServiceCategory[];
  variantGroups: HfaIndicatorVariantGroup[];
  variantItems: HfaIndicatorVariantItem[];
  initialCodeSnippets: HfaIndicatorCode[];
  initialVariantCodeSnippets: HfaIndicatorVariantCode[];
  needsSaving: () => boolean;
  setNeedsSaving: (v: boolean) => void;
  findings: () => IndicatorFindings;
  fix: HfaDraftFix;
  register: (handle: EditorHandle) => void;
}) {
  const initialCode: TempCodeEntry[] = p.dictionary.timePoints.map((tp) => {
    const existing = p.initialCodeSnippets.find(
      (s) => s.timePoint === tp.timePoint,
    );
    return {
      timePoint: tp.timePoint,
      code: existing?.code ?? "",
      filterCode: existing?.filterCode ?? "",
    };
  });

  const initialVariantCode: Record<string, string> = {};
  for (const c of p.initialVariantCodeSnippets) {
    initialVariantCode[variantKey(c.timePoint, c.itemId)] = c.code;
  }

  const [state, setState] = createStore<TempState>({
    categoryId: p.indicator.categoryId,
    subCategoryId: p.indicator.subCategoryId,
    serviceCategoryIds: p.indicator.serviceCategoryIds,
    shortLabel: p.indicator.shortLabel,
    definition: p.indicator.definition,
    type: p.indicator.type,
    aggregation: p.indicator.aggregation,
    variantGroupId: p.indicator.variantGroupId,
    code: initialCode,
    variantCode: initialVariantCode,
  });

  const filteredSubCategories = () => {
    if (!state.categoryId) return [];
    return p.subCategories.filter((sc) => sc.categoryId === state.categoryId);
  };

  const currentGroupItems = () => {
    if (!state.variantGroupId) return [];
    return p.variantItems
      .filter((it) => it.groupId === state.variantGroupId)
      .toSorted((a, b) => a.sortOrder - b.sortOrder);
  };

  const [selectedTimePoint, setSelectedTimePoint] = createSignal(
    p.dictionary.timePoints[0]?.timePoint ?? "",
  );

  const [variableSearch, setVariableSearch] = createSignal("");

  const otherIndicators = p.indicators.filter(
    (i) => i.indicatorId !== p.indicator.indicatorId,
  );
  const otherIndicatorIds = new Set(otherIndicators.map((i) => i.indicatorId));

  const currentTpIndex = () =>
    state.code.findIndex((c) => c.timePoint === selectedTimePoint());

  const currentTpDict = () =>
    p.dictionary.timePoints.find((tp) => tp.timePoint === selectedTimePoint());

  const valuesForVariable = (variableId: string) => {
    const dict = currentTpDict();
    if (!dict) return [];
    return dict.values.filter((v) => v.variableId === variableId);
  };

  const referencedLabel = (id: string): string | undefined => {
    const variable = currentTpDict()?.variables.find(
      (v) => v.variableId === id,
    );
    if (variable) return variable.variableLabel;
    const indicator = otherIndicators.find((i) => i.indicatorId === id);
    return indicator
      ? composeHfaIndicatorLabel(indicator, "compact")
      : undefined;
  };

  // Variant entries to save: current group's items only, non-empty code.
  const variantCodeToSave = (): {
    timePoint: string;
    itemId: string;
    code: string;
  }[] => {
    const entries: { timePoint: string; itemId: string; code: string }[] = [];
    for (const tp of p.dictionary.timePoints) {
      for (const item of currentGroupItems()) {
        const code =
          (state.variantCode[variantKey(tp.timePoint, item.id)] ?? "").trim();
        if (code) {
          entries.push({ timePoint: tp.timePoint, itemId: item.id, code });
        }
      }
    }
    return entries;
  };

  // The draft's status: the core over the manager's code with this
  // indicator's saved code replaced by the draft, so a cycle through another
  // indicator shows here before the save. The parse cache lives as long as the
  // editor, so a keystroke parses only the code it changed.
  const parse = createHfaCodeParseCache();
  const draftStatus = createMemo(() => {
    const id = p.indicator.indicatorId;
    const draft: HfaIndicator = {
      ...p.indicator,
      type: state.type,
      variantGroupId: state.variantGroupId,
    };
    return hfaIndicatorsStatus({
      indicators: p.indicators.map((i) => i.indicatorId === id ? draft : i),
      code: [
        ...p.allCode.filter((c) => c.indicatorId !== id),
        ...state.code.map((c) => ({ ...c, indicatorId: id })),
      ],
      variantCode: [
        ...p.allVariantCode.filter((c) => c.indicatorId !== id),
        ...variantCodeToSave().map((c) => ({ ...c, indicatorId: id })),
      ],
      variantItems: p.variantItems,
      dictionary: p.dictionary,
      only: new Set([id]),
      parse,
    }).get(id)!;
  });

  const describeReferenced = (id: string) => ({
    label: referencedLabel(id),
    values: valuesForVariable(id)
      .map((vv) => `${vv.value}=${vv.valueLabel}`)
      .join(", "),
  });

  const roundsConsistency = () => {
    if (!draftStatus().consistent) return "different" as const;
    const nonEmpty = state.code.filter(
      (c) => c.code.trim() || c.filterCode.trim(),
    );
    return nonEmpty.length <= 1 ? ("single" as const) : ("same" as const);
  };

  const fieldIssues = (
    timePoint: string,
    field: HfaFieldIssue["field"],
    itemId?: string,
  ): HfaFieldIssue[] =>
    draftStatus().rounds.find((r) => r.timePoint === timePoint)?.issues
      .filter((i) => i.field === field && i.itemId === itemId) ?? [];

  function applyToOtherRounds() {
    const idx = currentTpIndex();
    if (idx < 0) return;
    const src = state.code[idx];
    for (let i = 0; i < state.code.length; i++) {
      if (i === idx) continue;
      setState("code", i, "code", src.code);
      setState("code", i, "filterCode", src.filterCode);
    }
    const srcTp = selectedTimePoint();
    for (const item of currentGroupItems()) {
      const srcCode = state.variantCode[variantKey(srcTp, item.id)] ?? "";
      for (const tp of p.dictionary.timePoints) {
        if (tp.timePoint === srcTp) continue;
        setState("variantCode", variantKey(tp.timePoint, item.id), srcCode);
      }
    }
    markDirty();
  }

  const availableVariableIds = () => {
    const dict = currentTpDict();
    if (!dict) return new Set<string>();
    return new Set(dict.variables.map((v) => v.variableId));
  };

  const referencedIds = (code: string): string[] =>
    validateHfaIndicatorCode(code, availableVariableIds(), otherIndicatorIds)
      .referencedIds;

  // Save refuses only what a run could never use: a filter or variant code in
  // a round without indicator code. Every other issue is shown and saved. It
  // folds the draft's code in place before it sends it, so the editor shows
  // the code as stored. Nothing folds as the user types, since rewriting the
  // field would move the caret, and the status already reads the folded parse.
  async function saveDraft(): Promise<APIResponseNoData> {
    const refused = draftStatus().rounds.flatMap((r) =>
      r.issues
        .filter((i) =>
          i.kind === "filter_without_code" || i.kind === "variant_without_code"
        )
        .map((i) => `${r.timePoint}: ${t3(i.text)}`)
    );
    if (refused.length > 0) {
      return { success: false, err: refused.join("\n") };
    }

    batch(() => {
      state.code.forEach((c, i) => {
        setState("code", i, {
          code: foldHfaIndicatorCode(c.code),
          filterCode: foldHfaIndicatorCode(c.filterCode),
        });
      });
      for (const [key, code] of Object.entries(state.variantCode)) {
        setState("variantCode", key, foldHfaIndicatorCode(code));
      }
    });

    const variantCode = variantCodeToSave();

    return await serverActions.saveHfaIndicatorFull({
      indicator: {
        indicatorId: p.indicator.indicatorId,
        categoryId: state.categoryId,
        subCategoryId: state.subCategoryId,
        serviceCategoryIds: state.serviceCategoryIds,
        shortLabel: state.shortLabel.trim(),
        definition: state.definition.trim(),
        type: state.type,
        aggregation: state.aggregation,
        sortOrder: p.indicator.sortOrder,
        variantGroupId: state.variantGroupId,
      },
      code: unwrap(state.code).map((c) => ({
        timePoint: c.timePoint,
        code: c.code.trim(),
        filterCode: c.filterCode.trim() || undefined,
      })),
      variantCode,
    });
  }

  function markDirty() {
    p.setNeedsSaving(true);
    p.fix.clear();
  }

  function insertSymbol(symbol: string) {
    setState(
      "code",
      currentTpIndex(),
      "code",
      (prev) =>
        prev + (prev.length === 0 || /\s$/.test(prev) ? "" : " ") + symbol +
        " ",
    );
    markDirty();
  }

  const variableSearchTokens = createMemo(() =>
    getSearchTokens(variableSearch())
  );
  // The searched texts come from several lists (variables per round,
  // indicators), so each is folded once on first use, not per keystroke.
  const foldedTexts = new Map<string, string>();
  const folded = (text: string) => {
    const known = foldedTexts.get(text);
    if (known !== undefined) {
      return known;
    }
    const fresh = foldString(text);
    foldedTexts.set(text, fresh);
    return fresh;
  };
  const searchMatches = (text: string) =>
    matchesSearch(folded(text), variableSearchTokens());

  const getDraft = (): HfaIndicatorEditorDraft => ({
    shortLabel: state.shortLabel,
    definition: state.definition,
    type: state.type,
    aggregation: state.aggregation,
    categoryId: state.categoryId,
    subCategoryId: state.subCategoryId,
    serviceCategoryIds: [...state.serviceCategoryIds],
    code: state.code.map((c) => ({
      timePoint: c.timePoint,
      code: c.code,
      filterCode: c.filterCode,
    })),
    variantGroupId: state.variantGroupId,
    variantCode: variantCodeToSave(),
  });

  // A group change clears the previous group's entries, so switching back
  // never shows deleted code as if it were still stored.
  function setVariantGroup(groupId: string | null) {
    for (const item of currentGroupItems()) {
      for (const tp of p.dictionary.timePoints) {
        setState("variantCode", variantKey(tp.timePoint, item.id), "");
      }
    }
    setState("variantGroupId", groupId);
  }

  // The chat's write and a drafted fix's, with the controls' own semantics: a
  // category change clears the sub-category (the category select does the
  // same), a group change drops the previous group's variant code before the
  // patch's own variant rows land, a round keeps the field the patch omits,
  // and the draft is marked unsaved.
  const applyDraft = (patch: HfaIndicatorEditorPatch) => {
    if (
      patch.categoryId !== undefined && patch.categoryId !== state.categoryId
    ) {
      setState("categoryId", patch.categoryId);
      setState("subCategoryId", null);
    }
    if (patch.subCategoryId !== undefined) {
      setState("subCategoryId", patch.subCategoryId);
    }
    if (patch.serviceCategoryIds !== undefined) {
      setState("serviceCategoryIds", patch.serviceCategoryIds);
    }
    if (patch.shortLabel !== undefined) {
      setState("shortLabel", patch.shortLabel);
    }
    if (patch.definition !== undefined) {
      setState("definition", patch.definition);
    }
    if (patch.type !== undefined) setState("type", patch.type);
    if (patch.aggregation !== undefined) {
      setState("aggregation", patch.aggregation);
    }
    if (
      patch.variantGroupId !== undefined &&
      patch.variantGroupId !== state.variantGroupId
    ) {
      setVariantGroup(patch.variantGroupId);
    }
    for (const round of patch.code ?? []) {
      const idx = state.code.findIndex((c) => c.timePoint === round.timePoint);
      if (idx < 0) continue;
      if (round.code !== undefined) {
        setState("code", idx, "code", round.code);
      }
      if (round.filterCode !== undefined) {
        setState("code", idx, "filterCode", round.filterCode);
      }
    }
    for (const row of patch.variantCode ?? []) {
      setState("variantCode", variantKey(row.timePoint, row.itemId), row.code);
    }
    markDirty();
  };

  const taxonomy = (): HfaTaxonomyInput => ({
    categories: p.categories,
    subCategories: p.subCategories,
    serviceCategories: p.serviceCategories,
    variantGroups: p.variantGroups,
    variantItems: p.variantItems,
  });

  // The draft as it was before a fix landed, which Discard restores. A fix
  // lands only on a draft that is the saved version, so the restored draft is
  // saved too.
  let beforeFix: TempState | undefined;

  function discardFix() {
    if (beforeFix !== undefined) setState(beforeFix);
    beforeFix = undefined;
    p.setNeedsSaving(false);
    p.fix.clear();
  }

  p.register({
    save: saveDraft,
    draftFix: () =>
      void p.fix.draft({
        indicatorId: p.indicator.indicatorId,
        findings: p.findings().open,
        taxonomy: taxonomy(),
        draft: getDraft,
        apply: (patch) => {
          beforeFix = structuredClone(unwrap(state));
          applyDraft(patch);
        },
      }),
  });

  const verifying = () =>
    liveHfaVerificationRun()?.pending.includes(p.indicator.indicatorId) ??
      false;
  const notChecked = () =>
    instanceState.hfaVerificationRun?.notChecked.find((n) =>
      n.indicatorId === p.indicator.indicatorId
    );
  const fixApplied = () => {
    const st = p.fix.state();
    return st.status === "applied" ? st : undefined;
  };
  const fixNotApplied = () => {
    const st = p.fix.state();
    return st.status === "not_applied" ? st : undefined;
  };
  const roundOpenFindings = (timePoint: string) =>
    p.findings().open.filter((f) => f.timePoint === timePoint);
  const findingsAt = (field: HfaVerificationField) => (
    <HfaFieldFindings
      findings={p.findings()}
      field={field}
      timePoint={selectedTimePoint()}
    />
  );

  // A tour replay's open request for this view is met once it is set.
  onMount(() => {
    if (pendingSubPageOpen() === "hfa_indicator_editor") {
      setPendingSubPageOpen(null);
    }
  });
  copilotViewController.setView(
    "hfa_indicator_editor",
    { indicatorId: p.indicator.indicatorId },
    {
      getLabel: () => composeHfaIndicatorLabel(p.indicator, "compact"),
      getSelectedTimePoint: selectedTimePoint,
      getDraft,
      getTaxonomy: taxonomy,
      getIndicators: () => p.indicators,
      getAllCode: () => p.allCode,
      getAllVariantCode: () => p.allVariantCode,
      getDictionary: () => p.dictionary,
      getGuidance: getHfaIndicatorsGuidance,
      applyDraft,
    },
  );

  return (
    <div class="flex h-full flex-col">
      <div class="flex-none border-b">
        <div class="ui-pad ui-spy-sm">
          <Switch>
            <Match when={verifying()}>
              <div class="text-base-content-muted text-sm">
                {t3({
                  en: "Verifying…",
                  fr: "Vérification en cours…",
                  pt: "A verificar…",
                })}
              </div>
            </Match>
            <Match when={p.findings().status === "changed"}>
              <div class="text-base-content-muted text-sm">
                {t3({
                  en:
                    "Changed since it was verified: the findings describe the version that was verified.",
                  fr:
                    "Modifié depuis sa vérification : les constats décrivent la version vérifiée.",
                  pt:
                    "Alterado desde a verificação: as constatações descrevem a versão verificada.",
                })}
              </div>
            </Match>
            <Match when={p.findings().status === "not_verified"}>
              <div class="text-base-content-muted text-sm">
                {t3({
                  en: "Not verified.",
                  fr: "Non vérifié.",
                  pt: "Não verificado.",
                })}
              </div>
            </Match>
          </Switch>
          <Show when={p.needsSaving() && p.findings().open.length > 0}>
            <div class="text-base-content-muted text-sm">
              {t3({
                en:
                  "The findings describe the saved version, not your unsaved edits.",
                fr:
                  "Les constats décrivent la version sauvegardée, pas vos modifications non sauvegardées.",
                pt:
                  "As constatações descrevem a versão guardada, não as suas edições não guardadas.",
              })}
            </div>
          </Show>
          <Show when={notChecked()}>
            {(n) => (
              <div class="text-warning text-sm">
                {t3({
                  en: `Not checked: ${noAnswerReason(n().stopReason)}.`,
                  fr: `Non vérifié : ${noAnswerReason(n().stopReason)}.`,
                  pt: `Não verificado: ${noAnswerReason(n().stopReason)}.`,
                })}
              </div>
            )}
          </Show>
          <Show when={instanceState.hfaVerificationRun?.error}>
            {(error) => (
              <div class="text-danger text-sm">
                {t3({
                  en: `The verification stopped: ${error()}`,
                  fr: `La vérification s'est arrêtée : ${error()}`,
                  pt: `A verificação parou: ${error()}`,
                })}
              </div>
            )}
          </Show>
          <Switch>
            <Match when={p.fix.state().status === "drafting"}>
              <div class="bg-primary-subtle text-primary-subtle-content rounded px-3 py-2 text-sm">
                {t3({
                  en: "Drafting a fix for the open findings…",
                  fr: "Préparation d'une correction des constats ouverts…",
                  pt: "A preparar uma correção das constatações abertas…",
                })}
              </div>
            </Match>
            <Match when={fixApplied()}>
              {(applied) => (
                <div class="bg-success-subtle text-success-subtle-content ui-spy-sm rounded px-3 py-2 text-sm">
                  <div class="ui-gap-sm flex items-start">
                    <div class="min-w-0 flex-1">
                      <div class="font-700">{applied().note}</div>
                      <div>
                        {t3({
                          en:
                            "Applied to the draft, unsaved: review it, then save or discard it.",
                          fr:
                            "Appliquée au brouillon, non sauvegardée : vérifiez-la, puis sauvegardez-la ou rejetez-la.",
                          pt:
                            "Aplicada ao rascunho, não guardada: reveja-a e depois guarde-a ou rejeite-a.",
                        })}
                      </div>
                    </div>
                    <Button
                      size="sm"
                      intent="neutral"
                      outline
                      onClick={discardFix}
                    >
                      {t3({ en: "Discard", fr: "Rejeter", pt: "Rejeitar" })}
                    </Button>
                  </div>
                  <Show
                    when={applied().changes.length > 0}
                    fallback={
                      <div>
                        {t3({
                          en: "No field changed.",
                          fr: "Aucun champ n'a changé.",
                          pt: "Nenhum campo mudou.",
                        })}
                      </div>
                    }
                  >
                    <div class="text-xs">
                      <div>
                        {t3({
                          en: "Changed, with the value before the fix:",
                          fr: "Modifié, avec la valeur avant la correction :",
                          pt: "Alterado, com o valor antes da correção:",
                        })}
                      </div>
                      <For each={applied().changes}>
                        {(change) => (
                          <div>
                            <span class="font-700">{change.field}</span>
                            {": "}
                            <span
                              class="whitespace-pre-wrap"
                              classList={{ "font-mono": change.mono }}
                            >
                              {change.previous}
                            </span>
                          </div>
                        )}
                      </For>
                    </div>
                  </Show>
                </div>
              )}
            </Match>
            <Match when={fixNotApplied()}>
              {(notApplied) => (
                <div class="bg-warning-subtle text-warning-subtle-content rounded px-3 py-2 text-sm">
                  {notApplied().reason}
                </div>
              )}
            </Match>
          </Switch>
          <div class="flex items-end gap-4">
            <Select
              label={t3({ en: "Category", fr: "Catégorie", pt: "Categoria" })}
              value={state.categoryId ?? ""}
              onChange={(v) => {
                setState("categoryId", v || null);
                setState("subCategoryId", null);
                markDirty();
              }}
              options={[
                {
                  value: "",
                  label: t3({
                    en: "— None —",
                    fr: "— Aucune —",
                    pt: "— Nenhuma —",
                  }),
                },
                ...p.categories.map((c) => ({ value: c.id, label: c.label })),
              ]}
            />
            <Select
              label={t3({
                en: "Sub-category",
                fr: "Sous-catégorie",
                pt: "Subcategoria",
              })}
              value={state.subCategoryId ?? ""}
              onChange={(v) => {
                setState("subCategoryId", v || null);
                markDirty();
              }}
              options={state.categoryId
                ? [
                  {
                    value: "",
                    label: t3({
                      en: "— None —",
                      fr: "— Aucune —",
                      pt: "— Nenhuma —",
                    }),
                  },
                  ...filteredSubCategories().map((sc) => ({
                    value: sc.id,
                    label: sc.label,
                  })),
                ]
                : [{
                  value: "",
                  label: t3({
                    en: "— Select category first —",
                    fr: "— Sélectionnez d'abord une catégorie —",
                    pt: "— Selecione primeiro uma categoria —",
                  }),
                }]}
            />
            <div class="min-w-[200px]">
              <MultiSelect
                label={t3({
                  en: "Service categories",
                  fr: "Catégories de service",
                  pt: "Categorias de serviço",
                })}
                values={state.serviceCategoryIds}
                onChange={(v) => {
                  setState("serviceCategoryIds", v);
                  markDirty();
                }}
                options={p.serviceCategories.map((sc) => ({
                  value: sc.id,
                  label: sc.label,
                }))}
              />
            </div>
            <Select
              label={t3({
                en: "Variant group",
                fr: "Groupe de variantes",
                pt: "Grupo de variantes",
              })}
              value={state.variantGroupId ?? ""}
              onChange={async (v) => {
                const newGroupId = v || null;
                if (newGroupId === state.variantGroupId) return;
                const oldItems = currentGroupItems();
                const hasOldCode = oldItems.some((item) =>
                  p.dictionary.timePoints.some(
                    (tp) =>
                      (state.variantCode[variantKey(tp.timePoint, item.id)] ??
                        "")
                        .trim() !== "",
                  )
                );
                if (hasOldCode) {
                  const confirmed = await openConfirm({
                    title: t3({
                      en: "Switch variant group?",
                      fr: "Changer de groupe de variantes ?",
                      pt: "Mudar de grupo de variantes?",
                    }),
                    text: t3({
                      en:
                        "This indicator has per-item code for the current group. Switching deletes that code when you save.",
                      fr:
                        "Cet indicateur a du code par élément pour le groupe actuel. Changer de groupe supprime ce code lors de la sauvegarde.",
                      pt:
                        "Este indicador tem código por item para o grupo atual. Mudar de grupo elimina esse código ao guardar.",
                    }),
                    intent: "danger",
                    confirmButtonLabel: t3({
                      en: "Switch group",
                      fr: "Changer de groupe",
                      pt: "Mudar de grupo",
                    }),
                  });
                  if (!confirmed) {
                    // The native select already displays the picked option and
                    // state never changed, so the value binding won't re-fire
                    // on its own: the control would show the wrong group and
                    // re-picking the displayed option would be a dead change
                    // event. A synchronous set-away-and-back re-runs the
                    // binding and snaps the DOM back (no dirty flag: net state
                    // is unchanged).
                    const current = state.variantGroupId;
                    setState("variantGroupId", newGroupId);
                    setState("variantGroupId", current);
                    return;
                  }
                }
                setVariantGroup(newGroupId);
                markDirty();
              }}
              options={[
                {
                  value: "",
                  label: t3({
                    en: "— None —",
                    fr: "— Aucun —",
                    pt: "— Nenhum —",
                  }),
                },
                ...p.variantGroups.map((g) => ({
                  value: g.id,
                  label: g.label,
                })),
              ]}
            />
            <RadioGroup
              label={t3({ en: "Type", fr: "Type", pt: "Tipo" })}
              value={state.type}
              onChange={(v) => {
                setState("type", v as "binary" | "numeric");
                markDirty();
              }}
              options={[
                {
                  value: "binary",
                  label: t3({ en: "Boolean", fr: "Booléen", pt: "Booleano" }),
                },
                {
                  value: "numeric",
                  label: t3({ en: "Numeric", fr: "Numérique", pt: "Numérico" }),
                },
              ]}
            />
            <RadioGroup
              label={t3({
                en: "Aggregation",
                fr: "Agrégation",
                pt: "Agregação",
              })}
              value={state.aggregation}
              onChange={(v) => {
                setState("aggregation", v as "sum" | "avg");
                markDirty();
              }}
              options={[
                {
                  value: "sum",
                  label: t3({ en: "Sum", fr: "Somme", pt: "Soma" }),
                },
                {
                  value: "avg",
                  label: t3({ en: "Average", fr: "Moyenne", pt: "Média" }),
                },
              ]}
            />
          </div>
          {findingsAt("category")}
          {findingsAt("type")}
          <Input
            label={t3({
              en: "Short label",
              fr: "Libellé court",
              pt: "Etiqueta curta",
            })}
            value={state.shortLabel}
            onChange={(v) => {
              setState("shortLabel", v);
              markDirty();
            }}
            fullWidth
          />
          {findingsAt("shortLabel")}
          <Input
            label={t3({
              en: "Long label",
              fr: "Libellé long",
              pt: "Etiqueta longa",
            })}
            value={state.definition}
            onChange={(v) => {
              setState("definition", v);
              markDirty();
            }}
            fullWidth
          />
          {findingsAt("definition")}
        </div>
      </div>

      <div class="flex min-h-0 flex-1">
        <div class="flex h-full w-48 flex-none flex-col overflow-auto border-r">
          <div class="ui-pad-sm ui-text-heading">
            {t3({
              en: "Time points",
              fr: "Points temporels",
              pt: "Pontos temporais",
            })}
          </div>
          <For each={p.dictionary.timePoints}>
            {(tp) => {
              const codeEntry = () =>
                state.code.find((c) => c.timePoint === tp.timePoint);
              const hasCode = () => !!codeEntry()?.code.trim();
              const open = () => roundOpenFindings(tp.timePoint);
              return (
                <button
                  class={`ui-pad-sm w-full cursor-pointer border-b text-left text-sm ${
                    selectedTimePoint() === tp.timePoint
                      ? "bg-primary-subtle font-700"
                      : "ui-hoverable-base-100"
                  }`}
                  onClick={() => setSelectedTimePoint(tp.timePoint)}
                >
                  <div>{tp.timePoint}</div>
                  <div class="text-base-content-muted text-xs">
                    {hasCode() ? "" : t3({
                      en: "no code",
                      fr: "aucun code",
                      pt: "sem código",
                    })}
                  </div>
                  <Show when={open().length > 0}>
                    <div
                      class={open().some((f) =>
                          hfaVerificationRule(f.rule).severity === "problem"
                        )
                        ? "text-danger text-xs"
                        : "text-warning text-xs"}
                    >
                      {plural(open().length, {
                        one: t3({
                          en: "1 finding",
                          fr: "1 constat",
                          pt: "1 constatação",
                        }),
                        other: t3({
                          en: `${open().length} findings`,
                          fr: `${open().length} constats`,
                          pt: `${open().length} constatações`,
                        }),
                      })}
                    </div>
                  </Show>
                </button>
              );
            }}
          </For>
          <div class="ui-pad-sm">{findingsAt("rounds")}</div>
        </div>

        <div class="flex min-w-0 flex-1 flex-col overflow-auto">
          <Show
            when={currentTpIndex() >= 0}
            fallback={
              <div class="ui-pad">
                {t3({
                  en: "Select a time point",
                  fr: "Sélectionner un point temporel",
                  pt: "Selecionar um ponto temporal",
                })}
              </div>
            }
          >
            <div class="ui-pad ui-gap flex h-full">
              <div class="ui-spy w-1/2 flex-none" data-tour="hfa-editor-code">
                <div>
                  <TextArea
                    label={t3({
                      en: `Indicator code (${
                        state.type === "binary"
                          ? "should evaluate to yes/no"
                          : "should evaluate to a number"
                      })`,
                      fr: `Code de l'indicateur (${
                        state.type === "binary"
                          ? "doit donner oui/non"
                          : "doit donner un nombre"
                      })`,
                      pt: `Código do indicador (${
                        state.type === "binary"
                          ? "deve dar sim/não"
                          : "deve dar um número"
                      })`,
                    })}
                    value={state.code[currentTpIndex()].code}
                    onChange={(v) => {
                      setState("code", currentTpIndex(), "code", v);
                      markDirty();
                    }}
                    fullWidth
                    height="120px"
                    mono
                  />
                  <div class="text-base-content-muted mt-1 text-xs">
                    {t3({
                      en: "Operators: ",
                      fr: "Opérateurs : ",
                      pt: "Operadores: ",
                    })}
                    <For each={HFA_CODE_OPERATOR_MEANINGS}>
                      {([operator, meaning], i) => (
                        <>
                          {i() > 0 ? ", " : ""}
                          <span class="font-mono">{operator}</span>
                          {` (${t3(meaning)})`}
                        </>
                      )}
                    </For>
                    {". "}
                    {t3({
                      en:
                        'Text values must be in quotation marks (e.g. sh_03 == "c"); numeric values are written without quotation marks (e.g. sh_03a == 1). Use only these operators.',
                      fr:
                        'Les valeurs texte doivent être entre guillemets (p. ex. sh_03 == "c") ; les valeurs numériques s\'écrivent sans guillemets (p. ex. sh_03a == 1). Utilisez uniquement ces opérateurs.',
                      pt:
                        'Os valores de texto devem estar entre aspas (p. ex. sh_03 == "c"); os valores numéricos escrevem-se sem aspas (p. ex. sh_03a == 1). Use apenas estes operadores.',
                    })}
                  </div>
                  <CodeFieldMessages
                    issues={fieldIssues(selectedTimePoint(), "code")}
                    referenced={referencedIds(
                      state.code[currentTpIndex()].code,
                    )}
                    describe={describeReferenced}
                  />
                  {findingsAt("code")}
                </div>

                <div>
                  <TextArea
                    label={t3({
                      en: "Filter code (optional, should evaluate to yes/no)",
                      fr: "Code filtre (optionnel, doit donner oui/non)",
                      pt: "Código de filtro (opcional, deve dar sim/não)",
                    })}
                    value={state.code[currentTpIndex()].filterCode}
                    onChange={(v) => {
                      setState("code", currentTpIndex(), "filterCode", v);
                      markDirty();
                    }}
                    fullWidth
                    height="80px"
                    mono
                  />
                  <CodeFieldMessages
                    issues={fieldIssues(selectedTimePoint(), "filterCode")}
                    referenced={referencedIds(
                      state.code[currentTpIndex()].filterCode,
                    )}
                    describe={describeReferenced}
                  />
                  {findingsAt("filterCode")}
                </div>

                <Show when={currentGroupItems().length > 0}>
                  <div class="ui-spy-sm border-t pt-3">
                    <div class="ui-text-heading">
                      {t3({
                        en:
                          "Variant items (per-item numerator, shares this time point's filter code)",
                        fr:
                          "Éléments de variante (numérateur par élément, partage le code filtre de ce point temporel)",
                        pt:
                          "Itens de variante (numerador por item, partilha o código de filtro deste ponto temporal)",
                      })}
                    </div>
                    <For each={currentGroupItems()}>
                      {(item) => {
                        const key = () =>
                          variantKey(selectedTimePoint(), item.id);
                        return (
                          <div>
                            <TextArea
                              label={labelWithId(item.label, item.id)}
                              value={state.variantCode[key()] ?? ""}
                              onChange={(v) => {
                                setState("variantCode", key(), v);
                                markDirty();
                              }}
                              fullWidth
                              height="80px"
                              mono
                            />
                            <CodeFieldMessages
                              issues={fieldIssues(
                                selectedTimePoint(),
                                "variantCode",
                                item.id,
                              )}
                              referenced={[]}
                              describe={describeReferenced}
                            />
                          </div>
                        );
                      }}
                    </For>
                  </div>
                </Show>
                {findingsAt("variantCode")}

                <div class="ui-gap-sm flex items-center">
                  <Button
                    onClick={applyToOtherRounds}
                    intent="neutral"
                    iconName="copy"
                  >
                    {t3({
                      en: "Apply to other rounds",
                      fr: "Appliquer aux autres rounds",
                      pt: "Aplicar às outras rondas",
                    })}
                  </Button>
                  <div class="text-xs">
                    <Show when={roundsConsistency() === "same"}>
                      <span class="text-success font-700">
                        {t3({
                          en: "All rounds identical",
                          fr: "Tous les rounds identiques",
                          pt: "Todas as rondas idênticas",
                        })}
                      </span>
                    </Show>
                    <Show when={roundsConsistency() === "different"}>
                      <span class="text-warning font-700">
                        {t3({
                          en: "Rounds differ",
                          fr: "Les rounds diffèrent",
                          pt: "As rondas diferem",
                        })}
                      </span>
                    </Show>
                  </div>
                </div>
              </div>
              <div
                class="flex h-full w-0 flex-1 flex-col"
                data-tour="hfa-editor-variables"
              >
                <div class="ui-gap-sm mb-2 flex items-center">
                  <div class="font-700 flex-none text-sm">
                    {t3({
                      en: "Available variables",
                      fr: "Variables disponibles",
                      pt: "Variáveis disponíveis",
                    })}
                  </div>
                  <Input
                    value={variableSearch()}
                    onChange={setVariableSearch}
                    placeholder={t3({
                      en: "Search variables...",
                      fr: "Rechercher des variables...",
                      pt: "Pesquisar variáveis...",
                    })}
                    searchIcon
                    clearable
                    fullWidth
                  />
                </div>
                <div class="bg-base-200 overflow-auto rounded p-2">
                  <Show when={currentTpDict()}>
                    {(dict) => (
                      <For
                        each={dict().variables.filter(
                          (v) =>
                            searchMatches(
                              `${v.variableId} ${v.variableLabel}`,
                            ),
                        )}
                      >
                        {(v) => {
                          const vals = dict().values.filter(
                            (vv) => vv.variableId === v.variableId,
                          );
                          return (
                            <div class="border-b py-1 last:border-b-0">
                              <div class="flex items-baseline gap-2 text-xs">
                                <span
                                  class="ui-hoverable-base-200 font-700 font-mono"
                                  onClick={() => insertSymbol(v.variableId)}
                                >
                                  {v.variableId}
                                </span>
                                <span class="text-base-content-muted truncate">
                                  {v.variableLabel}
                                </span>
                                <span class="text-base-content-muted flex-none">
                                  {v.variableType}
                                </span>
                              </div>
                              <Show when={vals.length > 0}>
                                <div class="text-base-content-muted ml-3 text-xs">
                                  {vals
                                    .map((vv) => `${vv.value}=${vv.valueLabel}`)
                                    .join(", ")}
                                </div>
                              </Show>
                            </div>
                          );
                        }}
                      </For>
                    )}
                  </Show>
                  <Show when={otherIndicators.length > 0}>
                    <div class="ui-text-heading mt-3 mb-1">
                      {t3({
                        en: "Other indicators",
                        fr: "Autres indicateurs",
                        pt: "Outros indicadores",
                      })}
                    </div>
                    <For
                      each={otherIndicators.filter((i) =>
                        searchMatches(composeHfaIndicatorLabel(i, "full"))
                      )}
                    >
                      {(i) => (
                        <div class="border-b py-1 text-xs last:border-b-0">
                          <span
                            class="ui-hoverable-base-200"
                            onClick={() => insertSymbol(i.indicatorId)}
                          >
                            {composeHfaIndicatorLabel(i, "full")}
                          </span>
                        </div>
                      )}
                    </For>
                  </Show>
                </div>
              </div>
            </div>
          </Show>
        </div>
      </div>
    </div>
  );
}

// A code field's issues, translated here at render, and the ids it names with
// their labels and options.
function CodeFieldMessages(p: {
  issues: HfaFieldIssue[];
  referenced: string[];
  describe: (id: string) => { label: string | undefined; values: string };
}) {
  return (
    <Show when={p.issues.length > 0 || p.referenced.length > 0}>
      <div class="mt-1">
        <For each={p.issues}>
          {(issue) => (
            <div
              class={issue.kind === "result_type"
                ? "text-warning text-xs"
                : issue.kind === "syntax"
                ? "text-danger font-700 text-xs"
                : "text-danger text-xs"}
            >
              <Show when={issue.kind === "syntax"}>
                {t3({ en: "Syntax: ", fr: "Syntaxe : ", pt: "Sintaxe: " })}
              </Show>
              {t3(issue.text)}
            </div>
          )}
        </For>
        <For each={p.referenced}>
          {(id) => {
            const described = p.describe(id);
            return (
              <div class="text-success text-xs">
                <div>
                  {id}
                  {described.label ? ` — ${described.label}` : ""}
                </div>
                <Show when={described.values !== ""}>
                  <div class="text-base-content-muted ml-3">
                    {described.values}
                  </div>
                </Show>
              </div>
            );
          }}
        </For>
      </div>
    </Show>
  );
}
