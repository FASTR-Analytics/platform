import {
  type APIResponseNoData,
  composeHfaIndicatorLabel,
  createHfaCodeParseCache,
  foldHfaIndicatorCode,
  getHfaIndicatorsGuidance,
  type HfaDictionaryForValidation,
  type HfaIndicator,
  hfaIndicatorBasis,
  type HfaIndicatorCategory,
  type HfaIndicatorCode,
  type HfaIndicatorEditorDraft,
  type HfaIndicatorEditorPatch,
  type HfaIndicatorReviewBefore,
  type HfaIndicatorServiceCategory,
  hfaIndicatorsStatus,
  type HfaIndicatorSubCategory,
  type HfaIndicatorVariantCode,
  type HfaIndicatorVariantGroup,
  type HfaIndicatorVariantItem,
  type HfaTaxonomyInput,
  t3,
  TC,
  validateHfaIndicatorCode,
} from "lib";
import {
  Button,
  createButtonAction,
  createQuery,
  EditorComponentProps,
  FrameThreeColumnResizable,
  FrameTop,
  HeadingBar,
  openComponent,
  openConfirm,
  StateHolderWrapper,
} from "panther";
import {
  batch,
  createMemo,
  createSignal,
  For,
  onCleanup,
  onMount,
  Show,
} from "solid-js";
import { createStore, unwrap } from "solid-js/store";
import { serverActions } from "~/server_actions";
import {
  hfaVariablesPaneClosed,
  pendingSubPageOpen,
  setHfaVariablesPaneClosed,
  setPendingSubPageOpen,
} from "~/state/t4_ui";
import {
  copilotViewController,
  holdCopilotView,
} from "~/components/instance/copilot/mod.ts";
import { HfaIndicatorChangesModal } from "./changes_modal.tsx";
import { PropertiesColumn } from "./properties_column.tsx";
import {
  type CodeField,
  type CodeFieldAccess,
  RoundCard,
} from "./round_card.tsx";
import { VariablesPane } from "./variables_pane.tsx";
import {
  type IndicatorVerification,
  VerificationBlock,
} from "./verification_block.tsx";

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

function codeFieldKey(field: CodeField): string {
  return field.field === "variantCode"
    ? `${field.timePoint} / variantCode / ${field.itemId}`
    : `${field.timePoint} / ${field.field}`;
}

// What the loaded editor hands its frame: the save, which needs the draft the
// frame does not hold, and the verify, which needs what the person has seen.
type EditorHandle = {
  save: (verify: boolean) => Promise<APIResponseNoData>;
  verify: () => Promise<APIResponseNoData>;
};

// The editor closes with the indicator its opener opens next: the sequence's
// Previous, Next and Mark as verified name one.
export type HfaIndicatorCodeEditorClose = { open: string };

// The indicators that needed human verification when the sequence opened, in
// long-label order, and this indicator's place among them.
type HfaIndicatorSequence = { ids: string[]; index: number };

export function HfaIndicatorCodeEditor(
  p: EditorComponentProps<
    {
      indicator: HfaIndicator;
      review: () => IndicatorVerification | undefined;
      sequence: HfaIndicatorSequence | undefined;
      dictionary: HfaDictionaryForValidation;
      indicators: HfaIndicator[];
      allCode: HfaIndicatorCode[];
      allVariantCode: HfaIndicatorVariantCode[];
      categories: HfaIndicatorCategory[];
      subCategories: HfaIndicatorSubCategory[];
      serviceCategories: HfaIndicatorServiceCategory[];
      variantGroups: HfaIndicatorVariantGroup[];
      variantItems: HfaIndicatorVariantItem[];
      deleteIndicator: (onDeleted: () => void) => Promise<void>;
    },
    HfaIndicatorCodeEditorClose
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

  // The manager's editor slot is shared by every indicator of a sequence, so
  // a second close from this editor, such as Mark as verified answering after
  // Next, would close the next one.
  let closed = false;
  const close = (next: HfaIndicatorCodeEditorClose | undefined) => {
    if (closed) return;
    closed = true;
    p.close(next);
  };

  const runSave = (verify: boolean) =>
    handle()?.save(verify) ??
      Promise.resolve({ success: true } as APIResponseNoData);

  const save = createButtonAction(() => runSave(false), () => {
    setNeedsSaving(false);
  });

  const saveAndClose = createButtonAction(() => runSave(false), () => {
    close(undefined);
  });

  const neighbour = (
    offset: -1 | 1,
  ): HfaIndicatorCodeEditorClose | undefined => {
    if (p.sequence === undefined) return undefined;
    const { ids, index } = p.sequence;
    const id: string | undefined = ids[index + offset];
    return id === undefined ? undefined : { open: id };
  };

  // With unsaved changes it saves the draft and verifies the indicator in one
  // write, under Save's refusals; without, it verifies the indicator as the
  // person has seen it. In the sequence it then opens the next indicator.
  const markVerified = createButtonAction(
    (h: EditorHandle) => needsSaving() ? h.save(true) : h.verify(),
    () => {
      close(neighbour(1));
    },
  );
  const clickMarkVerified = () => {
    const h = handle();
    if (h !== undefined) void markVerified.click(h);
  };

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
                    onClick={() => close(undefined)}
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
                <Button intent="neutral" onClick={() => close(undefined)}>
                  {t3({ en: "Cancel", fr: "Annuler", pt: "Cancelar" })}
                </Button>
              </Show>
            </div>
          }
          heading={composeHfaIndicatorLabel(p.indicator, "compact")}
          subheading={p.indicator.shortLabel.trim()
            ? p.indicator.definition
            : undefined}
          centerChildren={p.sequence === undefined
            ? undefined
            : (
              <div class="ui-gap-sm flex items-center">
                <Button
                  outline
                  onBackground="base-300"
                  iconName="chevronLeft"
                  disabled={needsSaving() || neighbour(-1) === undefined}
                  onClick={() => close(neighbour(-1))}
                >
                  {t3({ en: "Previous", fr: "Précédent", pt: "Anterior" })}
                </Button>
                <span class="whitespace-nowrap">
                  {t3({
                    en: `${p.sequence.index + 1} of ${p.sequence.ids.length}`,
                    fr: `${p.sequence.index + 1} sur ${p.sequence.ids.length}`,
                    pt: `${p.sequence.index + 1} de ${p.sequence.ids.length}`,
                  })}
                </span>
                <Button
                  outline
                  onBackground="base-300"
                  iconName="chevronRight"
                  iconPosition="right"
                  disabled={needsSaving() || neighbour(1) === undefined}
                  onClick={() => close(neighbour(1))}
                >
                  {t3({ en: "Next", fr: "Suivant", pt: "Seguinte" })}
                </Button>
              </div>
            )}
        >
          <div class="ui-gap-sm flex items-center">
            <Button
              iconName="check"
              disabled={handle() === undefined}
              onClick={clickMarkVerified}
              state={markVerified.state()}
            >
              {t3({
                en: "Mark as verified",
                fr: "Marquer comme vérifié",
                pt: "Marcar como verificado",
              })}
            </Button>
            <Button
              intent="danger"
              outline
              onBackground="base-300"
              iconName="trash"
              onClick={() => p.deleteIndicator(() => close(neighbour(1)))}
            >
              {t3(TC.delete)}
            </Button>
          </div>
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
                review={p.review}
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
                setNeedsSaving={setNeedsSaving}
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
  review: () => IndicatorVerification | undefined;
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
  setNeedsSaving: (v: boolean) => void;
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

  const currentGroupItems = createMemo(() =>
    p.variantItems
      .filter((it) => it.groupId === state.variantGroupId)
      .toSorted((a, b) => a.sortOrder - b.sortOrder)
  );

  const roundIndex = (timePoint: string) =>
    state.code.findIndex((c) => c.timePoint === timePoint);

  // Variant entries to save: current group's items only, non-empty code.
  const variantCodeToSave = (): {
    timePoint: string;
    itemId: string;
    code: string;
  }[] =>
    p.dictionary.timePoints.flatMap((tp) =>
      currentGroupItems().flatMap((item) => {
        const code =
          (state.variantCode[variantKey(tp.timePoint, item.id)] ?? "").trim();
        return code ? [{ timePoint: tp.timePoint, itemId: item.id, code }] : [];
      })
    );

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

  function markDirty() {
    p.setNeedsSaving(true);
  }

  function readCode(field: CodeField): string {
    if (field.field === "variantCode") {
      return state.variantCode[variantKey(field.timePoint, field.itemId)] ??
        "";
    }
    return state.code.find((c) => c.timePoint === field.timePoint)?.[
      field.field
    ] ?? "";
  }

  function writeCode(field: CodeField, code: string) {
    batch(() => {
      if (field.field === "variantCode") {
        setState(
          "variantCode",
          variantKey(field.timePoint, field.itemId),
          code,
        );
      } else {
        setState("code", roundIndex(field.timePoint), field.field, code);
      }
      markDirty();
    });
  }

  const fieldIssues = (field: CodeField) =>
    draftStatus().rounds.find((r) => r.timePoint === field.timePoint)?.issues
      .filter((i) =>
        i.field === field.field &&
        i.itemId === (field.field === "variantCode" ? field.itemId : undefined)
      ) ?? [];

  // The code field that last had focus, which the variables pane serves and
  // inserts into; before any has, the first round's indicator code.
  const firstRound = p.dictionary.timePoints.at(0)?.timePoint;
  const [target, setTarget] = createSignal<CodeField | undefined>(
    firstRound === undefined
      ? undefined
      : { timePoint: firstRound, field: "code" },
    {
      equals: (a, b) => (a && codeFieldKey(a)) === (b && codeFieldKey(b)),
    },
  );

  const fieldElements = new Map<string, HTMLTextAreaElement>();
  // Called from a field's ref, inside the field's owner, so the entry leaves
  // with the field: a variant item's fields leave with their group.
  function registerElement(field: CodeField, element: HTMLTextAreaElement) {
    const key = codeFieldKey(field);
    fieldElements.set(key, element);
    onCleanup(() => {
      if (fieldElements.get(key) === element) fieldElements.delete(key);
    });
  }

  const fieldAccess: CodeFieldAccess = {
    read: readCode,
    write: writeCode,
    issues: fieldIssues,
    onFocus: setTarget,
    registerElement,
  };

  // Replaces the target field's selection with the text, or inserts it at the
  // caret. A field never focused has its caret at the end, where setting a
  // textarea's value puts it. The caret lands after the inserted text, or at
  // `caretAt` within it.
  function insertAtTarget(text: string, caretAt?: number) {
    const field = target();
    if (field === undefined) return;
    const element = fieldElements.get(codeFieldKey(field));
    const current = element?.value ?? readCode(field);
    const start = element?.selectionStart ?? current.length;
    const end = element?.selectionEnd ?? current.length;
    const before = current.slice(0, start);
    const after = current.slice(end);
    const lead = before === "" || /\s$/.test(before) ? "" : " ";
    const trail = /^\s/.test(after) ? "" : " ";
    const inserted = lead + text + trail;
    writeCode(field, before + inserted + after);
    const caret = start +
      (caretAt === undefined ? inserted.length : lead.length + caretAt);
    element?.focus();
    element?.setSelectionRange(caret, caret);
  }

  // A group change clears the previous group's entries, so switching back
  // never shows deleted code as if it were still stored, and a target in the
  // old group's items moves to its round's indicator code.
  function setVariantGroup(groupId: string | null) {
    for (const item of currentGroupItems()) {
      for (const tp of p.dictionary.timePoints) {
        setState("variantCode", variantKey(tp.timePoint, item.id), "");
      }
    }
    setState("variantGroupId", groupId);
    const field = target();
    if (field?.field === "variantCode") {
      setTarget({ timePoint: field.timePoint, field: "code" });
    }
  }

  // The one write the properties column, Copy to other time points and the
  // chat share: a category change clears the sub-category, a group change
  // drops the previous group's variant code before the patch's own variant rows
  // land, a round keeps the field the patch omits, and the draft is marked
  // unsaved.
  const applyDraft = (patch: HfaIndicatorEditorPatch) =>
    batch(() => {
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
        const idx = roundIndex(round.timePoint);
        if (idx < 0) continue;
        if (round.code !== undefined) {
          setState("code", idx, "code", round.code);
        }
        if (round.filterCode !== undefined) {
          setState("code", idx, "filterCode", round.filterCode);
        }
      }
      for (const row of patch.variantCode ?? []) {
        setState(
          "variantCode",
          variantKey(row.timePoint, row.itemId),
          row.code,
        );
      }
      markDirty();
    });

  // The control's change: one with code for the old group asks first.
  async function changeVariantGroup(groupId: string | null) {
    if (groupId === state.variantGroupId) return;
    const hasOldCode = currentGroupItems().some((item) =>
      p.dictionary.timePoints.some((tp) =>
        (state.variantCode[variantKey(tp.timePoint, item.id)] ?? "").trim() !==
          ""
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
        // The native select already displays the picked option and state
        // never changed, so the value binding won't re-fire on its own: the
        // control would show the wrong group and re-picking the displayed
        // option would be a dead change event. A synchronous set-away-and-back
        // re-runs the binding and snaps the DOM back (no dirty flag: net state
        // is unchanged).
        const current = state.variantGroupId;
        setState("variantGroupId", groupId);
        setState("variantGroupId", current);
        return;
      }
    }
    applyDraft({ variantGroupId: groupId });
  }

  function copyToOtherRounds(timePoint: string) {
    const source = {
      code: readCode({ timePoint, field: "code" }),
      filterCode: readCode({ timePoint, field: "filterCode" }),
    };
    const variantSource = currentGroupItems().map((item) => ({
      itemId: item.id,
      code: state.variantCode[variantKey(timePoint, item.id)] ?? "",
    }));
    const others = p.dictionary.timePoints.filter((tp) =>
      tp.timePoint !== timePoint
    );
    applyDraft({
      code: others.map((tp) => ({ timePoint: tp.timePoint, ...source })),
      variantCode: others.flatMap((tp) =>
        variantSource.map((v) => ({ timePoint: tp.timePoint, ...v }))
      ),
    });
  }

  // What the person sees while nothing is unsaved: the indicator as the editor
  // loaded it, then as each save stored it. Mark as verified names it, so the
  // server refuses a verify of an indicator that changed after that.
  let seen = hfaIndicatorBasis(
    p.indicator,
    p.initialCodeSnippets,
    p.initialVariantCodeSnippets,
  );

  // Save refuses only what a run could never use: a filter or variant code in
  // a round without indicator code. Every other issue is shown and saved. It
  // folds the draft's code in place before it sends it, so the editor shows
  // the code as stored. Nothing folds as the user types, since rewriting the
  // field would move the caret, and the status already reads the folded parse.
  async function saveDraft(verify: boolean): Promise<APIResponseNoData> {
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

    const indicator: HfaIndicator = {
      indicatorId: p.indicator.indicatorId,
      categoryId: state.categoryId,
      subCategoryId: state.subCategoryId,
      serviceCategoryIds: [...state.serviceCategoryIds],
      shortLabel: state.shortLabel.trim(),
      definition: state.definition.trim(),
      type: state.type,
      aggregation: state.aggregation,
      sortOrder: p.indicator.sortOrder,
      variantGroupId: state.variantGroupId,
    };
    const code = unwrap(state.code).map((c) => ({
      timePoint: c.timePoint,
      code: c.code.trim(),
      filterCode: c.filterCode.trim() || undefined,
    }));
    const variantCode = variantCodeToSave();

    const res = await serverActions.saveHfaIndicatorFull({
      indicator,
      code,
      variantCode,
      verify,
    });
    if (res.success) {
      seen = hfaIndicatorBasis(indicator, code, variantCode);
    }
    return res;
  }

  const verify = () =>
    serverActions.verifyHfaIndicator({
      indicatorId: p.indicator.indicatorId,
      basis: seen,
    });

  // The right side is the indicator as this editor loaded it, before any edit
  // in it.
  function showChanges(before: HfaIndicatorReviewBefore) {
    void openComponent({
      element: HfaIndicatorChangesModal,
      props: {
        indicatorId: p.indicator.indicatorId,
        before,
        current: {
          fields: p.indicator,
          code: p.initialCodeSnippets,
          variantCode: p.initialVariantCodeSnippets,
        },
        timePoints: p.dictionary.timePoints.map((tp) => tp.timePoint),
        taxonomy: taxonomy(),
      },
    });
  }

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

  const taxonomy = (): HfaTaxonomyInput => ({
    categories: p.categories,
    subCategories: p.subCategories,
    serviceCategories: p.serviceCategories,
    variantGroups: p.variantGroups,
    variantItems: p.variantItems,
  });

  p.register({ save: saveDraft, verify });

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

  const otherIndicatorIds = new Set(
    p.indicators
      .map((i) => i.indicatorId)
      .filter((id) => id !== p.indicator.indicatorId),
  );
  const allIndicatorIds = new Set(p.indicators.map((i) => i.indicatorId));
  const roundsByTimePoint = new Map(
    p.dictionary.timePoints.map((tp) => [tp.timePoint, tp]),
  );
  const variableIdsByTimePoint = new Map(
    p.dictionary.timePoints.map((tp) => [
      tp.timePoint,
      new Set(tp.variables.map((v) => v.variableId)),
    ]),
  );
  // A variant item's code may name its own indicator, as the status core
  // reads it; the indicator and filter code may not.
  const inThisCode = createMemo(() => {
    const field = target();
    if (field === undefined) return [];
    return validateHfaIndicatorCode(
      readCode(field),
      variableIdsByTimePoint.get(field.timePoint) ?? new Set(),
      field.field === "variantCode" ? allIndicatorIds : otherIndicatorIds,
    ).referencedIds;
  });

  const hasOtherRounds = p.dictionary.timePoints.length > 1;

  return (
    <FrameThreeColumnResizable
      leftChild={
        <PropertiesColumn
          verification={
            <Show when={p.review()}>
              {(verification) => (
                <VerificationBlock
                  verification={verification()}
                  onShowChanges={showChanges}
                />
              )}
            </Show>
          }
          draft={state}
          categories={p.categories}
          subCategories={p.subCategories}
          serviceCategories={p.serviceCategories}
          variantGroups={p.variantGroups}
          onChange={applyDraft}
          onVariantGroupChange={changeVariantGroup}
        />
      }
      centerChild={
        <div
          class="ui-pad-x-beside-side-controls ui-pad-y ui-spy"
          data-tour="hfa-editor-code"
        >
          <For
            each={p.dictionary.timePoints}
            fallback={
              <div class="text-base-content-muted">
                {t3({
                  en:
                    "No time points yet: add a time point to write this indicator's code.",
                  fr:
                    "Aucun point temporel pour l'instant : ajoutez un point temporel pour écrire le code de cet indicateur.",
                  pt:
                    "Ainda não há pontos temporais: adicione um ponto temporal para escrever o código deste indicador.",
                })}
              </div>
            }
          >
            {(tp) => (
              <RoundCard
                timePoint={tp.timePoint}
                type={state.type}
                items={currentGroupItems()}
                access={fieldAccess}
                onCopyToOtherRounds={hasOtherRounds
                  ? () => copyToOtherRounds(tp.timePoint)
                  : undefined}
              />
            )}
          </For>
        </div>
      }
      rightChild={hfaVariablesPaneClosed() ? undefined : (
        <VariablesPane
          round={roundsByTimePoint.get(target()?.timePoint ?? "")}
          inThisCode={inThisCode()}
          indicatorId={p.indicator.indicatorId}
          indicators={p.indicators}
          onInsert={insertAtTarget}
        />
      )}
      rightTabs={[{
        label: t3({ en: "Variables", fr: "Variables", pt: "Variáveis" }),
        iconName: "database",
        onOpen: () => setHfaVariablesPaneClosed(false),
      }]}
      onRightClose={() => setHfaVariablesPaneClosed(true)}
      startingWidths={[300, 360]}
    />
  );
}
