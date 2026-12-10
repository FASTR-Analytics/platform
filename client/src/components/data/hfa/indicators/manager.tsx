import {
  getHfaIndicatorsGuidance,
  HFA_STRUCTURAL_VARIABLE_IDS,
  HFA_VERIFICATION_SEVERITIES,
  type HfaDictionaryForValidation,
  type HfaIndicator,
  type HfaIndicatorCategory,
  type HfaIndicatorCode,
  hfaIndicatorCodeIdentifiers,
  type HfaIndicatorServiceCategory,
  type HfaIndicatorsForAIInput,
  hfaIndicatorsStatus,
  type HfaIndicatorSubCategory,
  type HfaIndicatorVariantCode,
  type HfaIndicatorVariantGroup,
  type HfaIndicatorVariantItem,
  type HfaVerificationRows,
  hfaVerificationRule,
  type HfaVerificationRunState,
  t3,
  TC,
} from "lib";
import {
  ActionMenuButton,
  type BulkAction,
  Button,
  createButtonAction,
  createDeleteAction,
  createTableConfig,
  FrameLeft,
  FrameTop,
  getEditorWrapper,
  getQueryStateFromApiResponse,
  HeadingBar,
  type ListItem,
  type MenuItem,
  openAlert,
  openComponent,
  plural,
  saveAs,
  type StateHolder,
  StateHolderWrapper,
  Table,
  TableColumn,
  TabsNavigation,
} from "panther";
import {
  createEffect,
  createMemo,
  createSignal,
  For,
  onMount,
  Show,
  untrack,
} from "solid-js";
import { serverActions } from "~/server_actions";
import { instanceState } from "~/state/instance/t1_store";
import { getHfaDictionaryFromCacheOrFetch } from "~/state/instance/t2_datasets";
import {
  getHfaIndicatorsFromCacheOrFetch,
  getHfaVerificationFromCacheOrFetch,
} from "~/state/instance/t2_indicators";
import { EditHfaIndicator } from "./edit_indicator";
import { HfaIndicatorCodeEditor } from "./indicator_code_editor";
import {
  HfaIndicatorsXlsxUploadForm,
  type HfaWorkbookSource,
} from "./xlsx_upload_form";
import { HfaCategoriesManager } from "./categories_manager";
import { HfaServiceCategoriesManager } from "./service_categories_manager";
import { HfaVariantGroupsManager } from "./variant_groups_manager";
import { buildHfaWorkbookBlob } from "./xlsx_workbook";
import {
  HfaUnusedVariablesModal,
  type UnusedVariablesByTimePoint,
} from "./unused_variables_modal";
import {
  createHfaVerificationHashes,
  HfaVerificationRulesModal,
  hfaVerificationState,
  liveHfaVerificationRun,
  noAnswerReason,
} from "./verification/mod.ts";
import {
  copilotViewController,
  holdCopilotView,
} from "~/components/instance/copilot/mod.ts";
import { can } from "~/state/instance/permissions";
import { pendingSubPageOpen, setPendingSubPageOpen } from "~/state/t4_ui";

type Props = {
  close: (v: undefined) => void;
};

// The manager sets the chat's `hfa_indicators` view (S13) over the
// switchboard's `data_page`: its state is the open tab and its instructions
// the HFA guidance, supplied through the context. The code editor and the
// Excel import it opens set their own views on top.
export function HfaIndicatorsManager(p: Props) {
  const { openEditor, EditorWrapper } = getEditorWrapper();
  holdCopilotView();

  // Above the keyed StateHolderWrapper and the tab's Show, which create the
  // Table again on every SSE refetch and tab switch (PROTOCOL_UI_COMPONENTS.md
  // rule 14).
  const indicatorsTable = createTableConfig({
    sort: { key: "definition", direction: "asc" },
  });

  const [indicators, setIndicators] = createSignal<StateHolder<HfaIndicator[]>>(
    {
      status: "loading",
      msg: t3({
        en: "Loading HFA indicators...",
        fr: "Chargement des indicateurs HFA...",
        pt: "A carregar indicadores HFA...",
      }),
    },
  );
  const [dictionary, setDictionary] = createSignal<
    StateHolder<HfaDictionaryForValidation>
  >({ status: "loading" });
  const [categories, setCategories] = createSignal<
    StateHolder<HfaIndicatorCategory[]>
  >({
    status: "loading",
  });
  const [subCategories, setSubCategories] = createSignal<
    StateHolder<HfaIndicatorSubCategory[]>
  >({
    status: "loading",
  });
  const [serviceCategories, setServiceCategories] = createSignal<
    StateHolder<HfaIndicatorServiceCategory[]>
  >({
    status: "loading",
  });
  const [allCode, setAllCode] = createSignal<StateHolder<HfaIndicatorCode[]>>({
    status: "loading",
  });
  const [variantGroups, setVariantGroups] = createSignal<
    StateHolder<HfaIndicatorVariantGroup[]>
  >({
    status: "loading",
  });
  const [variantItems, setVariantItems] = createSignal<
    StateHolder<HfaIndicatorVariantItem[]>
  >({
    status: "loading",
  });
  const [allVariantCode, setAllVariantCode] = createSignal<
    StateHolder<HfaIndicatorVariantCode[]>
  >({
    status: "loading",
  });
  const [verificationRows, setVerificationRows] = createSignal<
    StateHolder<HfaVerificationRows>
  >({
    status: "loading",
  });

  // Hoisted here (not inside HfaCategoriesManager) so the selection survives the
  // StateHolderWrapper remount that happens on every SSE refetch/mutation.
  const [selectedCategoryId, setSelectedCategoryId] = createSignal<
    string | null
  >(null);
  const [selectedVariantGroupId, setSelectedVariantGroupId] = createSignal<
    string | null
  >(null);

  type Tab =
    | "indicators"
    | "categories"
    | "service_categories"
    | "variant_groups";
  const [tab, setTab] = createSignal<Tab>("indicators");
  copilotViewController.setView("hfa_indicators", undefined, {
    getGuidance: getHfaIndicatorsGuidance,
    getTab: () => tab(),
  });
  // A tour replay's open request for this page is met once the view is set.
  onMount(() => {
    if (pendingSubPageOpen() === "hfa_indicators") setPendingSubPageOpen(null);
  });
  const tabItems: ListItem<Tab>[] = [
    {
      id: "indicators",
      label: t3({ en: "Indicators", fr: "Indicateurs", pt: "Indicadores" }),
    },
    {
      id: "categories",
      label: t3({ en: "Categories", fr: "Catégories", pt: "Categorias" }),
    },
    {
      id: "service_categories",
      label: t3({
        en: "Service categories",
        fr: "Catégories de service",
        pt: "Categorias de serviço",
      }),
    },
    {
      id: "variant_groups",
      label: t3({
        en: "Variant groups",
        fr: "Groupes de variantes",
        pt: "Grupos de variantes",
      }),
    },
  ];

  let indicatorsRunId = 0;
  createEffect(async () => {
    const version = instanceState.hfaIndicatorsVersion;
    if (!version) return;
    const runId = ++indicatorsRunId;
    const res = await getHfaIndicatorsFromCacheOrFetch(version);
    if (runId !== indicatorsRunId) return;
    setIndicators(getQueryStateFromApiResponse(res));
  });

  let dictionaryRunId = 0;
  createEffect(async () => {
    const hfaCacheHash = instanceState.hfaCacheHash;
    if (!hfaCacheHash) return;
    const runId = ++dictionaryRunId;
    const res = await getHfaDictionaryFromCacheOrFetch(hfaCacheHash);
    if (runId !== dictionaryRunId) return;
    setDictionary(getQueryStateFromApiResponse(res));
  });

  let categoriesRunId = 0;
  createEffect(async () => {
    const version = instanceState.hfaIndicatorsVersion;
    if (!version) return;
    const runId = ++categoriesRunId;
    const res = await serverActions.getHfaIndicatorCategories({});
    if (runId !== categoriesRunId) return;
    setCategories(getQueryStateFromApiResponse(res));
  });

  let subCategoriesRunId = 0;
  createEffect(async () => {
    const version = instanceState.hfaIndicatorsVersion;
    if (!version) return;
    const runId = ++subCategoriesRunId;
    const res = await serverActions.getHfaIndicatorSubCategories({});
    if (runId !== subCategoriesRunId) return;
    setSubCategories(getQueryStateFromApiResponse(res));
  });

  let serviceCategoriesRunId = 0;
  createEffect(async () => {
    const version = instanceState.hfaIndicatorsVersion;
    if (!version) return;
    const runId = ++serviceCategoriesRunId;
    const res = await serverActions.getHfaIndicatorServiceCategories({});
    if (runId !== serviceCategoriesRunId) return;
    setServiceCategories(getQueryStateFromApiResponse(res));
  });

  let allCodeRunId = 0;
  createEffect(async () => {
    const version = instanceState.hfaIndicatorsVersion;
    if (!version) return;
    const runId = ++allCodeRunId;
    const res = await serverActions.getAllHfaIndicatorCode({});
    if (runId !== allCodeRunId) return;
    setAllCode(getQueryStateFromApiResponse(res));
  });

  let variantGroupsRunId = 0;
  createEffect(async () => {
    const version = instanceState.hfaIndicatorsVersion;
    if (!version) return;
    const runId = ++variantGroupsRunId;
    const res = await serverActions.getHfaIndicatorVariantGroups({});
    if (runId !== variantGroupsRunId) return;
    setVariantGroups(getQueryStateFromApiResponse(res));
  });

  let variantItemsRunId = 0;
  createEffect(async () => {
    const version = instanceState.hfaIndicatorsVersion;
    if (!version) return;
    const runId = ++variantItemsRunId;
    const res = await serverActions.getHfaIndicatorVariantItems({});
    if (runId !== variantItemsRunId) return;
    setVariantItems(getQueryStateFromApiResponse(res));
  });

  let allVariantCodeRunId = 0;
  createEffect(async () => {
    const version = instanceState.hfaIndicatorsVersion;
    if (!version) return;
    const runId = ++allVariantCodeRunId;
    const res = await serverActions.getAllHfaIndicatorVariantCode({});
    if (runId !== allVariantCodeRunId) return;
    setAllVariantCode(getQueryStateFromApiResponse(res));
  });

  let verificationRowsRunId = 0;
  createEffect(async () => {
    const version = instanceState.hfaVerificationVersion;
    if (!version) return;
    const runId = ++verificationRowsRunId;
    const res = await getHfaVerificationFromCacheOrFetch(version);
    if (runId !== verificationRowsRunId) return;
    setVerificationRows(getQueryStateFromApiResponse(res));
  });

  const hfaDataAvailable = () => !!instanceState.hfaCacheHash;

  const noHfaDataMsg = () =>
    t3({
      en:
        "No HFA time points have been defined yet. Add a time point (HFA → Time points) to enable code editing, validation, and import.",
      fr:
        "Aucun point temporel HFA n'a encore été défini. Ajoutez un point temporel (Enquêtes FOSA → Points temporels) pour activer l'édition du code, la validation et l'importation.",
      pt:
        "Ainda não foram definidos pontos temporais HFA. Adicione um ponto temporal (HFA → Pontos temporais) para ativar a edição do código, a validação e a importação.",
    });

  const variableIds = createMemo(() => {
    const dictSt = dictionary();
    if (dictSt.status !== "ready") return [];
    const ids = new Set<string>();
    for (const tp of dictSt.data.timePoints) {
      for (const v of tp.variables) ids.add(v.variableId);
    }
    return [...ids];
  });

  type IndicatorCodeStats = {
    withCode: number;
    total: number;
    ready: number;
    warning: number;
    error: number;
    consistent: boolean;
  };

  const indicatorsStatus = createMemo(() => {
    const dictSt = dictionary();
    const codeSt = allCode();
    const variantCodeSt = allVariantCode();
    const itemsSt = variantItems();
    const indSt = indicators();
    if (
      dictSt.status !== "ready" ||
      codeSt.status !== "ready" ||
      variantCodeSt.status !== "ready" ||
      itemsSt.status !== "ready" ||
      indSt.status !== "ready"
    ) {
      return undefined;
    }
    return hfaIndicatorsStatus({
      indicators: indSt.data,
      code: codeSt.data,
      variantCode: variantCodeSt.data,
      variantItems: itemsSt.data,
      dictionary: dictSt.data,
    });
  });

  const statsByIndicatorId = createMemo(() => {
    const map = new Map<string, IndicatorCodeStats>();
    const status = indicatorsStatus();
    const codeSt = allCode();
    if (status === undefined || codeSt.status !== "ready") return map;
    const roundsWithCode = new Map<string, number>();
    for (const c of codeSt.data) {
      if (c.code.trim() === "") continue;
      roundsWithCode.set(
        c.indicatorId,
        (roundsWithCode.get(c.indicatorId) ?? 0) + 1,
      );
    }
    for (const [indicatorId, s] of status) {
      const count = (kind: "ready" | "warning" | "error") =>
        s.rounds.filter((r) => r.status === kind).length;
      map.set(indicatorId, {
        withCode: roundsWithCode.get(indicatorId) ?? 0,
        total: s.rounds.length,
        ready: count("ready"),
        warning: count("warning"),
        error: count("error"),
        consistent: s.consistent,
      });
    }
    return map;
  });

  // The verification's read input, built from what the manager loads: no
  // display rows, which the hash leaves out, so the hashes need no data read.
  const verificationReadInput = createMemo(
    (): HfaIndicatorsForAIInput | undefined => {
      const status = indicatorsStatus();
      const indSt = indicators();
      const catSt = categories();
      const subCatSt = subCategories();
      const svcCatSt = serviceCategories();
      const vgSt = variantGroups();
      const viSt = variantItems();
      const codeSt = allCode();
      const variantCodeSt = allVariantCode();
      const dictSt = dictionary();
      if (
        status === undefined ||
        indSt.status !== "ready" ||
        catSt.status !== "ready" ||
        subCatSt.status !== "ready" ||
        svcCatSt.status !== "ready" ||
        vgSt.status !== "ready" ||
        viSt.status !== "ready" ||
        codeSt.status !== "ready" ||
        variantCodeSt.status !== "ready" ||
        dictSt.status !== "ready"
      ) {
        return undefined;
      }
      return {
        indicators: indSt.data,
        taxonomy: {
          categories: catSt.data,
          subCategories: subCatSt.data,
          serviceCategories: svcCatSt.data,
          variantGroups: vgSt.data,
          variantItems: viSt.data,
        },
        code: codeSt.data,
        variantCode: variantCodeSt.data,
        dictionary: dictSt.data,
        displayRows: undefined,
        status,
      };
    },
  );

  const verificationHashes = createHfaVerificationHashes(verificationReadInput);

  // Undefined until both the hashes and the rows have landed.
  const verificationState = createMemo(() => {
    const hashes = verificationHashes();
    const rowsSt = verificationRows();
    if (hashes === undefined || rowsSt.status !== "ready") return undefined;
    return hfaVerificationState(hashes, rowsSt.data);
  });

  const verifyLabel = () => {
    const queued = verificationState()?.queue.length ?? "…";
    return t3({
      en: `Verify ${queued}`,
      fr: `Vérifier ${queued}`,
      pt: `Verificar ${queued}`,
    });
  };

  const lastRun = () => instanceState.hfaVerificationRun;
  const verificationStopping = () => lastRun()?.status === "stopping";

  const notCheckedMessage = () => {
    const notChecked = lastRun()?.notChecked ?? [];
    if (notChecked.length === 0) return undefined;
    const list = notChecked.map((n) =>
      `${n.indicatorId} (${noAnswerReason(n.stopReason)})`
    ).join(", ");
    return t3({
      en: `Not checked: ${list}`,
      fr: `Non vérifiés : ${list}`,
      pt: `Não verificados: ${list}`,
    });
  };

  const progressLabel = (run: HfaVerificationRunState) => {
    const done = run.done;
    const total = run.done + run.pending.length;
    const by = run.startedBy;
    if (run.status === "stopping") {
      return t3({
        en: `Stopping: ${done} of ${total} verified`,
        fr: `Arrêt en cours : ${done} sur ${total} vérifiés`,
        pt: `A parar: ${done} de ${total} verificados`,
      });
    }
    return by === instanceState.currentUserEmail
      ? t3({
        en: `Verifying ${done} of ${total}`,
        fr: `Vérification ${done} sur ${total}`,
        pt: `A verificar ${done} de ${total}`,
      })
      : t3({
        en: `Verifying ${done} of ${total}, started by ${by}`,
        fr: `Vérification ${done} sur ${total}, lancée par ${by}`,
        pt: `A verificar ${done} de ${total}, iniciada por ${by}`,
      });
  };

  const startVerification = (indicatorIds: string[]) =>
    serverActions.startHfaVerificationRun({ indicatorIds });
  const verify = createButtonAction(startVerification);
  const stopVerification = createButtonAction(() =>
    serverActions.stopHfaVerificationRun({})
  );

  async function openCreateIndicator(initialDefinition?: string) {
    const st = indicators();
    const catSt = categories();
    const subCatSt = subCategories();
    const svcCatSt = serviceCategories();
    if (
      catSt.status !== "ready" ||
      subCatSt.status !== "ready" ||
      svcCatSt.status !== "ready"
    ) {
      return;
    }
    const sortOrder = st.status === "ready" ? st.data.length : 0;
    await openComponent({
      element: EditHfaIndicator,
      props: {
        initialDefinition,
        sortOrder,
        categories: catSt.data,
        subCategories: subCatSt.data,
        serviceCategories: svcCatSt.data,
      },
    });
  }

  async function handleOpenMetadataEditor(indicator: HfaIndicator) {
    const catSt = categories();
    const subCatSt = subCategories();
    const svcCatSt = serviceCategories();
    if (
      catSt.status !== "ready" ||
      subCatSt.status !== "ready" ||
      svcCatSt.status !== "ready"
    ) {
      return;
    }
    await openComponent({
      element: EditHfaIndicator,
      props: {
        existingIndicator: indicator,
        sortOrder: indicator.sortOrder,
        categories: catSt.data,
        subCategories: subCatSt.data,
        serviceCategories: svcCatSt.data,
        deleteIndicator: (onDeleted: () => void) =>
          deleteIndicators([indicator.indicatorId], onDeleted),
      },
    });
  }

  // A tour replay of the code editor: open the first indicator once
  // everything the editor needs has loaded. The editor clears the request once
  // its view is set; with nothing to open, it is cleared here, which drops the
  // replay.
  let replayOpened = false;
  createEffect(() => {
    const request = pendingSubPageOpen();
    if (replayOpened || request !== "hfa_indicator_editor") return;
    if (
      !can("can_configure_data") || !hfaDataAvailable() ||
      !instanceState.hfaIndicatorsVersion
    ) {
      replayOpened = true;
      setPendingSubPageOpen(null);
      return;
    }
    const states = [
      indicators(),
      dictionary(),
      categories(),
      subCategories(),
      serviceCategories(),
      variantGroups(),
      variantItems(),
      allCode(),
      allVariantCode(),
    ];
    if (states.some((st) => st.status === "loading")) return;
    replayOpened = true;
    const indSt = indicators();
    const first = indSt.status === "ready" ? indSt.data[0] : undefined;
    if (
      indSt.status !== "ready" || first === undefined ||
      states.some((st) => st.status !== "ready")
    ) {
      setPendingSubPageOpen(null);
      return;
    }
    untrack(() => void handleOpenCodeEditor(first, indSt.data));
  });

  async function handleOpenCodeEditor(
    indicator: HfaIndicator,
    allIndicators: HfaIndicator[],
  ) {
    // The code editor needs the survey dictionary; with no HFA data imported,
    // fall back to the metadata-only modal so labels/categories stay editable.
    if (!hfaDataAvailable()) {
      await handleOpenMetadataEditor(indicator);
      return;
    }
    const dictState = dictionary();
    const catSt = categories();
    const subCatSt = subCategories();
    const svcCatSt = serviceCategories();
    const vgSt = variantGroups();
    const viSt = variantItems();
    const codeSt = allCode();
    const variantCodeSt = allVariantCode();
    if (
      dictState.status !== "ready" ||
      catSt.status !== "ready" ||
      subCatSt.status !== "ready" ||
      svcCatSt.status !== "ready" ||
      vgSt.status !== "ready" ||
      viSt.status !== "ready" ||
      codeSt.status !== "ready" ||
      variantCodeSt.status !== "ready"
    ) {
      return;
    }
    const dict = dictState.data;
    await openEditor({
      element: HfaIndicatorCodeEditor,
      props: {
        indicator,
        dictionary: dict,
        indicators: allIndicators,
        allCode: codeSt.data,
        allVariantCode: variantCodeSt.data,
        categories: catSt.data,
        subCategories: subCatSt.data,
        serviceCategories: svcCatSt.data,
        variantGroups: vgSt.data,
        variantItems: viSt.data,
        verificationState,
        verificationRows: () => {
          const st = verificationRows();
          return st.status === "ready" ? st.data : undefined;
        },
        deleteIndicator: (onDeleted: () => void) =>
          deleteIndicators([indicator.indicatorId], onDeleted),
      },
    });
  }

  // Both code sources must be loaded before the check means anything: a
  // half-loaded scan would silently miss references living only in variant
  // snippets and understate what a deletion breaks.
  function findReferencingIndicators(deletedIndicatorIds: string[]): string[] {
    const codeSt = allCode();
    const variantCodeSt = allVariantCode();
    if (codeSt.status !== "ready" || variantCodeSt.status !== "ready") {
      return [];
    }
    const deleted = new Set(deletedIndicatorIds);
    const referencing = new Set<string>();
    for (const c of codeSt.data) {
      if (deleted.has(c.indicatorId)) continue;
      const identifiers = [
        ...hfaIndicatorCodeIdentifiers(c.code),
        ...(c.filterCode ? hfaIndicatorCodeIdentifiers(c.filterCode) : []),
      ];
      if (identifiers.some((id) => deleted.has(id))) {
        referencing.add(c.indicatorId);
      }
    }
    for (const c of variantCodeSt.data) {
      if (deleted.has(c.indicatorId)) continue;
      if (hfaIndicatorCodeIdentifiers(c.code).some((id) => deleted.has(id))) {
        referencing.add(c.indicatorId);
      }
    }
    return [...referencing].sort();
  }

  function deleteConfirmText(indicatorIds: string[]): string {
    const base = plural(indicatorIds.length, {
      one: t3({
        en: "Are you sure you want to delete this indicator?",
        fr: "Êtes-vous sûr de vouloir supprimer cet indicateur ?",
        pt: "Tem a certeza de que pretende eliminar este indicador?",
      }),
      other: t3({
        en: "Are you sure you want to delete these indicators?",
        fr: "Êtes-vous sûr de vouloir supprimer ces indicateurs ?",
        pt: "Tem a certeza de que pretende eliminar estes indicadores?",
      }),
    });
    const referencing = findReferencingIndicators(indicatorIds);
    if (referencing.length === 0) {
      return base;
    }
    return `${base} ${
      t3({
        en: `Referenced by: ${
          referencing.join(", ")
        } — their code will fail validation.`,
        fr: `Référencé par : ${
          referencing.join(", ")
        } — leur code échouera à la validation.`,
      })
    }`;
  }

  async function deleteIndicators(
    indicatorIds: string[],
    ...onDeleted: (() => void)[]
  ) {
    const deleteAction = createDeleteAction(
      {
        text: deleteConfirmText(indicatorIds),
        itemList: indicatorIds,
      },
      () => serverActions.deleteHfaIndicators({ indicatorIds }),
      ...onDeleted,
    );
    await deleteAction.click();
  }

  function sortedTimePointLabels(): string[] | undefined {
    const dictSt = dictionary();
    if (dictSt.status !== "ready") return undefined;
    const sortOrderMap = new Map(
      instanceState.hfaTimePoints.map((tp) => [tp.label, tp.sortOrder]),
    );
    return [...dictSt.data.timePoints]
      .sort((a, b) => {
        const sa = sortOrderMap.get(a.timePoint) ?? 9999;
        const sb = sortOrderMap.get(b.timePoint) ?? 9999;
        return sa !== sb ? sa - sb : a.timePoint.localeCompare(b.timePoint);
      })
      .map((tp) => tp.timePoint);
  }

  function handleDownloadXlsx() {
    const indSt = indicators();
    const catSt = categories();
    const subCatSt = subCategories();
    const svcCatSt = serviceCategories();
    const codeSt = allCode();
    const vgSt = variantGroups();
    const viSt = variantItems();
    const variantCodeSt = allVariantCode();
    const timePoints = sortedTimePointLabels();
    if (
      indSt.status !== "ready" ||
      catSt.status !== "ready" ||
      subCatSt.status !== "ready" ||
      svcCatSt.status !== "ready" ||
      codeSt.status !== "ready" ||
      vgSt.status !== "ready" ||
      viSt.status !== "ready" ||
      variantCodeSt.status !== "ready" ||
      timePoints === undefined
    ) {
      return;
    }
    const blob = buildHfaWorkbookBlob({
      categories: catSt.data,
      subCategories: subCatSt.data,
      serviceCategories: svcCatSt.data,
      variantGroups: vgSt.data,
      variantItems: viSt.data,
      indicators: indSt.data,
      code: codeSt.data,
      variantCode: variantCodeSt.data,
      timePoints,
    });
    saveAs(blob, "hfa_indicators.xlsx");
  }

  async function handleWorkbookImport(source: HfaWorkbookSource) {
    const timePoints = sortedTimePointLabels();
    if (timePoints === undefined) return;
    const st = indicators();
    await openEditor({
      element: HfaIndicatorsXlsxUploadForm,
      props: {
        source,
        instanceLanguage: instanceState.instanceLanguage,
        timePoints,
        variableIds: variableIds(),
        existingIndicatorIds: st.status === "ready"
          ? st.data.map((i) => i.indicatorId)
          : [],
      },
    });
  }

  async function handleCheckUnusedVariables() {
    const dictSt = dictionary();
    const codeSt = allCode();
    const variantCodeSt = allVariantCode();
    // Variant code gates the check like main code does: scanning without it
    // would report variables used only in variant snippets as unused.
    if (
      dictSt.status !== "ready" ||
      codeSt.status !== "ready" ||
      variantCodeSt.status !== "ready"
    ) {
      return;
    }
    const dict = dictSt.data;

    const availableByTimePoint = new Map<string, Set<string>>();
    const usedByTimePoint = new Map<string, Set<string>>();
    for (const tp of dict.timePoints) {
      availableByTimePoint.set(
        tp.timePoint,
        new Set(tp.variables.map((v) => v.variableId)),
      );
      usedByTimePoint.set(tp.timePoint, new Set<string>());
    }

    for (const c of codeSt.data) {
      const available = availableByTimePoint.get(c.timePoint);
      const used = usedByTimePoint.get(c.timePoint);
      if (!available || !used) continue;
      const identifiers = [
        ...hfaIndicatorCodeIdentifiers(c.code),
        ...(c.filterCode ? hfaIndicatorCodeIdentifiers(c.filterCode) : []),
      ];
      for (const id of identifiers) {
        if (available.has(id)) used.add(id);
      }
    }

    // Variables referenced only by variant snippets must not report as unused.
    for (const c of variantCodeSt.data) {
      const available = availableByTimePoint.get(c.timePoint);
      const used = usedByTimePoint.get(c.timePoint);
      if (!available || !used) continue;
      for (const id of hfaIndicatorCodeIdentifiers(c.code)) {
        if (available.has(id)) used.add(id);
      }
    }

    const timePoints: UnusedVariablesByTimePoint[] = [...dict.timePoints]
      .sort((a, b) => a.timePoint.localeCompare(b.timePoint))
      .map((tp) => {
        const used = usedByTimePoint.get(tp.timePoint) ?? new Set<string>();
        return {
          timePoint: tp.timePoint,
          unused: tp.variables
            .filter((v) =>
              !used.has(v.variableId) &&
              !HFA_STRUCTURAL_VARIABLE_IDS.has(v.variableId)
            )
            .map((v) => ({
              variableId: v.variableId,
              variableLabel: v.variableLabel,
            })),
        };
      });

    const chosen = await openComponent({
      element: HfaUnusedVariablesModal,
      props: { timePoints },
    });
    if (chosen) {
      await openCreateIndicator(chosen.variableLabel || chosen.variableId);
    }
  }

  const categoryLabelById = createMemo(() => {
    const map = new Map<string, string>();
    const st = categories();
    if (st.status !== "ready") return map;
    for (const c of st.data) map.set(c.id, c.label);
    return map;
  });

  const subCategoryLabelById = createMemo(() => {
    const map = new Map<string, string>();
    const st = subCategories();
    if (st.status !== "ready") return map;
    for (const sc of st.data) map.set(sc.id, sc.label);
    return map;
  });

  const serviceCategoryLabelById = createMemo(() => {
    const map = new Map<string, string>();
    const st = serviceCategories();
    if (st.status !== "ready") return map;
    for (const sc of st.data) map.set(sc.id, sc.label);
    return map;
  });

  const categoryText = (ind: HfaIndicator): string =>
    ind.categoryId
      ? (categoryLabelById().get(ind.categoryId) ?? ind.categoryId)
      : "";

  const subCategoryText = (ind: HfaIndicator): string =>
    ind.subCategoryId
      ? (subCategoryLabelById().get(ind.subCategoryId) ?? ind.subCategoryId)
      : "";

  const serviceCategoryTexts = (ind: HfaIndicator): string[] => {
    const svcLabels = serviceCategoryLabelById();
    return ind.serviceCategoryIds.map((id) => svcLabels.get(id) ?? id);
  };

  const typeText = (ind: HfaIndicator): string =>
    `${
      ind.type === "binary"
        ? t3({ en: "Boolean", fr: "Booléen", pt: "Booleano" })
        : t3({ en: "Numeric", fr: "Numérique", pt: "Numérico" })
    } (${
      ind.aggregation === "sum"
        ? t3({ en: "Sum", fr: "Somme", pt: "Soma" })
        : t3({ en: "Avg", fr: "Moy.", pt: "Méd." })
    })`;

  // One value per state any of the indicator's time points is in, so the
  // filter keeps an indicator while it has a time point in a checked state.
  const statusFilterValues = (ind: HfaIndicator): string[] => {
    const stats = statsByIndicatorId().get(ind.indicatorId);
    if (!stats) return [];
    return [
      ...(stats.ready > 0
        ? [t3({ en: "Ready", fr: "Prêt", pt: "Pronto" })]
        : []),
      ...(stats.warning > 0
        ? [t3({ en: "Warning", fr: "Avertissement", pt: "Aviso" })]
        : []),
      ...(stats.error > 0
        ? [t3({ en: "Error", fr: "Erreur", pt: "Erro" })]
        : []),
    ];
  };

  const consistentText = (ind: HfaIndicator): string => {
    const stats = statsByIndicatorId().get(ind.indicatorId);
    if (!stats || stats.withCode === 0) return "";
    return stats.consistent
      ? t3({ en: "Yes", fr: "Oui", pt: "Sim" })
      : t3({ en: "No", fr: "Non", pt: "Não" });
  };

  const noFindingsText = () =>
    t3({ en: "No findings", fr: "Aucun constat", pt: "Sem constatações" });

  // Undefined until the verification state lands.
  const verificationOf = (ind: HfaIndicator) => {
    const state = verificationState()?.byIndicator.get(ind.indicatorId);
    if (state === undefined) return undefined;
    const problems =
      state.open.filter((f) =>
        hfaVerificationRule(f.rule).severity === "problem"
      ).length;
    return {
      status: state.status,
      open: state.open,
      problems,
      warnings: state.open.length - problems,
    };
  };

  const findingsFilterValues = (ind: HfaIndicator): string[] => {
    const v = verificationOf(ind);
    if (v === undefined) return [];
    return [
      ...(v.problems > 0 ? [t3(HFA_VERIFICATION_SEVERITIES.problem)] : []),
      ...(v.warnings > 0 ? [t3(HFA_VERIFICATION_SEVERITIES.warning)] : []),
      ...(v.status === "verified" && v.open.length === 0
        ? [noFindingsText()]
        : []),
      ...(v.status === "not_verified"
        ? [t3({ en: "Not verified", fr: "Non vérifié", pt: "Não verificado" })]
        : []),
      ...(v.status === "changed"
        ? [t3({ en: "Changed", fr: "Modifié", pt: "Alterado" })]
        : []),
      ...new Set(v.open.map((f) => t3(hfaVerificationRule(f.rule).text))),
    ];
  };

  // The table's search text. The indicator id has no column, and the category
  // columns hold ids whose labels are resolved here.
  const indicatorSearchText = (ind: HfaIndicator): string =>
    [
      ind.indicatorId,
      ind.shortLabel,
      ind.definition,
      categoryText(ind),
      subCategoryText(ind),
      ...serviceCategoryTexts(ind),
    ].join(" ");

  const columns: TableColumn<HfaIndicator>[] = [
    {
      key: "categoryId",
      header: t3({ en: "Category", fr: "Catégorie", pt: "Categoria" }),
      sortable: true,
      filterable: true,
      filterValue: categoryText,
      render: categoryText,
    },
    {
      key: "subCategoryId",
      header: t3({
        en: "Sub-category",
        fr: "Sous-catégorie",
        pt: "Subcategoria",
      }),
      sortable: true,
      filterable: true,
      filterValue: subCategoryText,
      render: subCategoryText,
    },
    {
      key: "serviceCategoryIds",
      header: t3({
        en: "Service categories",
        fr: "Catégories de service",
        pt: "Categorias de serviço",
      }),
      sortable: true,
      filterable: true,
      filterValue: serviceCategoryTexts,
      render: (ind) => serviceCategoryTexts(ind).join(", "),
    },
    {
      key: "shortLabel",
      header: t3({
        en: "Short label",
        fr: "Libellé court",
        pt: "Etiqueta curta",
      }),
      sortable: true,
      render: (ind) =>
        ind.shortLabel
          ? ind.shortLabel
          : <span class="text-base-content-muted">—</span>,
    },
    {
      key: "definition",
      header: t3({
        en: "Long label",
        fr: "Libellé long",
        pt: "Etiqueta longa",
      }),
      sortable: true,
    },
    {
      key: "type",
      header: t3({ en: "Type", fr: "Type", pt: "Tipo" }),
      sortable: true,
      filterable: true,
      filterValue: typeText,
      render: typeText,
    },
    {
      key: "timePoints",
      header: t3({
        en: "Time points",
        fr: "Points temporels",
        pt: "Pontos temporais",
      }),
      sortable: true,
      sortValue: (ind) =>
        statsByIndicatorId().get(ind.indicatorId)?.withCode ?? -1,
      render: (ind) => {
        const stats = statsByIndicatorId().get(ind.indicatorId);
        if (!stats) return "…";
        return (
          <span class={stats.withCode === 0 ? "text-base-content-muted" : ""}>
            {t3({
              en: `${stats.withCode} of ${stats.total}`,
              fr: `${stats.withCode} sur ${stats.total}`,
              pt: `${stats.withCode} de ${stats.total}`,
            })}
          </span>
        );
      },
    },
    {
      key: "status",
      header: t3({ en: "Status", fr: "Statut", pt: "Estado" }),
      sortable: true,
      sortValue: (ind) =>
        statsByIndicatorId().get(ind.indicatorId)?.error ?? -1,
      filterable: true,
      filterValue: statusFilterValues,
      render: (ind) => {
        const stats = statsByIndicatorId().get(ind.indicatorId);
        if (!stats) return "…";
        const parts = [
          {
            count: stats.ready,
            class: "text-success",
            text: t3({
              en: `${stats.ready} ready`,
              fr: `${stats.ready} prêt`,
              pt: `${stats.ready} pronto`,
            }),
          },
          {
            count: stats.warning,
            class: "text-warning font-700",
            text: t3({
              en: `${stats.warning} type mismatch`,
              fr: `${stats.warning} type incohérent`,
              pt: `${stats.warning} tipo incoerente`,
            }),
          },
          {
            count: stats.error,
            class: "text-danger font-700",
            text: t3({
              en: `${stats.error} error`,
              fr: `${stats.error} erreur`,
              pt: `${stats.error} erro`,
            }),
          },
        ].filter((part) => part.count > 0);
        if (parts.length === 0) {
          return <span class="text-base-content-muted">—</span>;
        }
        return (
          <span>
            <For each={parts}>
              {(part, i) => (
                <>
                  <Show when={i() > 0}>{", "}</Show>
                  <span class={part.class}>{part.text}</span>
                </>
              )}
            </For>
          </span>
        );
      },
    },
    {
      key: "consistent",
      header: t3({ en: "Consistent", fr: "Cohérent", pt: "Consistente" }),
      sortable: true,
      sortValue: (ind) => {
        const stats = statsByIndicatorId().get(ind.indicatorId);
        if (!stats || stats.withCode === 0) return -1;
        return stats.consistent ? 1 : 0;
      },
      filterable: true,
      filterValue: consistentText,
      render: (ind) => {
        const text = consistentText(ind);
        return text === ""
          ? <span class="text-base-content-muted">—</span>
          : <span>{text}</span>;
      },
    },
    {
      key: "findings",
      header: t3({ en: "Findings", fr: "Constats", pt: "Constatações" }),
      sortable: true,
      sortValue: (ind) => verificationOf(ind)?.open.length ?? -1,
      filterable: true,
      filterValue: findingsFilterValues,
      render: (ind) => {
        const v = verificationOf(ind);
        if (v === undefined) return "…";
        const muted = "text-base-content-muted";
        const parts = [
          ...(v.problems > 0
            ? [{
              class: "text-danger font-700",
              text: plural(v.problems, {
                one: t3({
                  en: `${v.problems} problem`,
                  fr: `${v.problems} problème`,
                  pt: `${v.problems} problema`,
                }),
                other: t3({
                  en: `${v.problems} problems`,
                  fr: `${v.problems} problèmes`,
                  pt: `${v.problems} problemas`,
                }),
              }),
            }]
            : []),
          ...(v.warnings > 0
            ? [{
              class: "text-warning font-700",
              text: plural(v.warnings, {
                one: t3({
                  en: `${v.warnings} warning`,
                  fr: `${v.warnings} avertissement`,
                  pt: `${v.warnings} aviso`,
                }),
                other: t3({
                  en: `${v.warnings} warnings`,
                  fr: `${v.warnings} avertissements`,
                  pt: `${v.warnings} avisos`,
                }),
              }),
            }]
            : []),
          ...(v.status === "not_verified"
            ? [{
              class: muted,
              text: t3({
                en: "not verified",
                fr: "non vérifié",
                pt: "não verificado",
              }),
            }]
            : v.status === "changed"
            ? [{
              class: muted,
              text: t3({ en: "changed", fr: "modifié", pt: "alterado" }),
            }]
            : v.open.length === 0
            ? [{ class: muted, text: noFindingsText() }]
            : []),
        ];
        return (
          <span>
            <For each={parts}>
              {(part, i) => (
                <>
                  <Show when={i() > 0}>{", "}</Show>
                  <span class={part.class}>{part.text}</span>
                </>
              )}
            </For>
          </span>
        );
      },
    },
  ];

  const otherActions = (): MenuItem[] => [
    {
      label: t3({
        en: "Verification rules",
        fr: "Règles de vérification",
        pt: "Regras de verificação",
      }),
      icon: "settings",
      disabled: verificationRows().status !== "ready",
      onClick: () =>
        openComponent({
          element: HfaVerificationRulesModal,
          props: {
            rows: () => {
              const st = verificationRows();
              return st.status === "ready" ? st.data : undefined;
            },
          },
        }),
    },
    { type: "divider" },
    {
      label: t3({
        en: "Check unused variables",
        fr: "Vérifier les variables inutilisées",
        pt: "Verificar variáveis não utilizadas",
      }),
      icon: "search",
      disabled: !hfaDataAvailable(),
      onClick: handleCheckUnusedVariables,
    },
    { type: "divider" },
    {
      label: t3({
        en: "Import Excel",
        fr: "Importer Excel",
        pt: "Importar Excel",
      }),
      icon: "upload",
      disabled: !hfaDataAvailable(),
      onClick: () => handleWorkbookImport({ kind: "pick" }),
    },
  ];

  // Select-all selects the filtered rows, so Verify over the selection is
  // also how every indicator, or every one a filter shows, is verified.
  const bulkActions = createMemo<BulkAction<HfaIndicator>[]>(() =>
    can("can_configure_data")
      ? [
        ...(hfaDataAvailable() && !verificationStopping()
          ? [{
            label: t3({ en: "Verify", fr: "Vérifier", pt: "Verificar" }),
            outline: true,
            onClick: async (selected: HfaIndicator[]) => {
              const res = await startVerification(
                selected.map((i) => i.indicatorId),
              );
              if (!res.success) {
                await openAlert({ text: res.err, intent: "danger" });
                return;
              }
              return "CLEAR_SELECTION" as const;
            },
          }]
          : []),
        {
          label: t3(TC.delete),
          intent: "danger",
          outline: true,
          onClick: (selected) =>
            deleteIndicators(selected.map((i) => i.indicatorId)),
        },
      ]
      : []
  );

  return (
    <EditorWrapper hideMode="visibility-hidden">
      <FrameTop
        panelChildren={
          <HeadingBar
            tonal
            onBack={() => p.close(undefined)}
            heading={t3({
              en: "HFA INDICATORS",
              fr: "INDICATEURS HFA",
              pt: "INDICADORES HFA",
            })}
          />
        }
      >
        <FrameTop
          pad="md"
          panelChildren={
            <TabsNavigation
              data-tour="hfa-indicators-tabs"
              items={tabItems}
              value={tab()}
              onChange={setTab}
            />
          }
        >
          <Show when={tab() === "indicators"}>
            <StateHolderWrapper state={indicators()}>
              {(keyedIndicators) => (
                <div class="flex h-full flex-col">
                  <Show when={!hfaDataAvailable()}>
                    <div class="bg-warning-subtle text-warning-subtle-content mb-4 flex-none rounded px-3 py-2 text-sm">
                      {noHfaDataMsg()}
                    </div>
                  </Show>
                  <Show when={lastRun()?.error}>
                    {(error) => (
                      <div class="bg-danger-subtle text-danger-subtle-content mb-4 flex-none rounded px-3 py-2 text-sm">
                        {t3({
                          en: `The verification stopped: ${error()}`,
                          fr: `La vérification s'est arrêtée : ${error()}`,
                          pt: `A verificação parou: ${error()}`,
                        })}
                      </div>
                    )}
                  </Show>
                  <Show when={notCheckedMessage()}>
                    {(message) => (
                      <div class="bg-warning-subtle text-warning-subtle-content mb-4 flex-none rounded px-3 py-2 text-sm">
                        {message()}
                      </div>
                    )}
                  </Show>
                  <div
                    class="h-0 w-full flex-1"
                    data-tour="hfa-indicators-table"
                  >
                    <Table
                      data={keyedIndicators}
                      columns={columns}
                      keyField="indicatorId"
                      config={indicatorsTable}
                      onRowClick={can("can_configure_data")
                        ? (ind) => handleOpenCodeEditor(ind, keyedIndicators)
                        : undefined}
                      noRowsMessage={t3({
                        en: "No HFA indicators configured",
                        fr: "Aucun indicateur HFA configuré",
                        pt: "Nenhum indicador HFA configurado",
                      })}
                      bulkActions={bulkActions()}
                      itemLabel={{
                        one: t3({
                          en: "indicator",
                          fr: "indicateur",
                          pt: "indicador",
                        }),
                        other: t3({
                          en: "indicators",
                          fr: "indicateurs",
                          pt: "indicadores",
                        }),
                      }}
                      searchValue={indicatorSearchText}
                      toolbar={{
                        search: {
                          placeholder: t3({
                            en: "Search indicators...",
                            fr: "Rechercher des indicateurs...",
                            pt: "Pesquisar indicadores...",
                          }),
                        },
                        children: (
                          <>
                            <div
                              title={hfaDataAvailable() ? "" : noHfaDataMsg()}
                            >
                              <Button
                                iconName="download"
                                onClick={handleDownloadXlsx}
                                disabled={!hfaDataAvailable()}
                              >
                                {t3(TC.download)}
                              </Button>
                            </div>
                            <Show when={can("can_configure_data")}>
                              <Show
                                when={liveHfaVerificationRun()}
                                fallback={
                                  <div
                                    title={hfaDataAvailable()
                                      ? ""
                                      : noHfaDataMsg()}
                                  >
                                    <Button
                                      iconName="check"
                                      onClick={() =>
                                        verify.click(
                                          verificationState()?.queue ?? [],
                                        )}
                                      state={verify.state()}
                                      disabled={!hfaDataAvailable() ||
                                        !verificationState()?.queue.length}
                                      outline
                                    >
                                      {verifyLabel()}
                                    </Button>
                                  </div>
                                }
                              >
                                {(run) => (
                                  <>
                                    <span class="text-sm">
                                      {progressLabel(run())}
                                    </span>
                                    <Button
                                      iconName="x"
                                      onClick={() => stopVerification.click()}
                                      state={stopVerification.state()}
                                      disabled={run().status === "stopping"}
                                      outline
                                    >
                                      {t3({
                                        en: "Stop",
                                        fr: "Arrêter",
                                        pt: "Parar",
                                      })}
                                    </Button>
                                  </>
                                )}
                              </Show>
                              <div
                                title={hfaDataAvailable() ? "" : noHfaDataMsg()}
                              >
                                <Button
                                  iconName="import"
                                  onClick={() =>
                                    handleWorkbookImport({ kind: "default" })}
                                  disabled={!hfaDataAvailable()}
                                  outline
                                >
                                  {t3({
                                    en: "Import default indicators",
                                    fr: "Importer les indicateurs par défaut",
                                    pt: "Importar indicadores predefinidos",
                                  })}
                                </Button>
                              </div>
                              <Button
                                iconName="plus"
                                intent="primary"
                                onClick={() => openCreateIndicator()}
                                data-tour="hfa-indicators-add"
                              >
                                {t3({
                                  en: "Add",
                                  fr: "Ajouter",
                                  pt: "Adicionar",
                                })}
                              </Button>
                              <ActionMenuButton items={otherActions} outline />
                            </Show>
                          </>
                        ),
                      }}
                    />
                  </div>
                </div>
              )}
            </StateHolderWrapper>
          </Show>
          <Show when={tab() === "categories"}>
            <StateHolderWrapper state={categories()}>
              {(keyedCategories) => (
                <StateHolderWrapper state={subCategories()}>
                  {(keyedSubCategories) => (
                    <HfaCategoriesManager
                      categories={keyedCategories}
                      subCategories={keyedSubCategories}
                      selectedCategoryId={selectedCategoryId()}
                      onSelectCategory={setSelectedCategoryId}
                    />
                  )}
                </StateHolderWrapper>
              )}
            </StateHolderWrapper>
          </Show>
          <Show when={tab() === "service_categories"}>
            <StateHolderWrapper state={serviceCategories()}>
              {(keyedServiceCategories) => (
                <HfaServiceCategoriesManager
                  serviceCategories={keyedServiceCategories}
                />
              )}
            </StateHolderWrapper>
          </Show>
          <Show when={tab() === "variant_groups"}>
            <StateHolderWrapper state={variantGroups()}>
              {(keyedVariantGroups) => (
                <StateHolderWrapper state={variantItems()}>
                  {(keyedVariantItems) => (
                    <HfaVariantGroupsManager
                      variantGroups={keyedVariantGroups}
                      variantItems={keyedVariantItems}
                      indicators={(() => {
                        const st = indicators();
                        return st.status === "ready" ? st.data : [];
                      })()}
                      selectedGroupId={selectedVariantGroupId()}
                      onSelectGroup={setSelectedVariantGroupId}
                    />
                  )}
                </StateHolderWrapper>
              )}
            </StateHolderWrapper>
          </Show>
        </FrameTop>
      </FrameTop>
    </EditorWrapper>
  );
}
