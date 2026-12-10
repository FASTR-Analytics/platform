import { read, utils, write } from "xlsx";
import {
  HFA_INDICATOR_ID_REGEX,
  HFA_VARIANT_ITEM_ID_REGEX,
  type HfaIndicator,
  type HfaIndicatorCategory,
  type HfaIndicatorCode,
  type HfaIndicatorServiceCategory,
  type HfaIndicatorSubCategory,
  type HfaIndicatorVariantCode,
  type HfaIndicatorVariantGroup,
  type HfaIndicatorVariantItem,
  type HfaWorkbookImport,
  isReservedHfaId,
  type Language,
  LANGUAGES,
  nextHfaIndicatorId,
  parseMultiMembershipValues,
  pickLang,
  serialiseMultiMembershipValues,
  type TranslatableString,
} from "lib";

const SHEET_CATEGORIES = "Categories";
const SHEET_SUB_CATEGORIES = "Sub-categories";
const SHEET_SERVICE_CATEGORIES = "Service categories";
const SHEET_VARIANT_GROUPS = "Variant groups";
const SHEET_VARIANT_ITEMS = "Variant items";
const SHEET_INDICATORS = "Indicators";

// Code columns: code__<timePointLabel>, filter_code__<timePointLabel> and
// variant_code__<itemId>__<timePointLabel>. itemId legally contains "__", so a
// variant header is resolved against the Variant items sheet by
// longest-matching item id: never by blind splitting.
const INDICATOR_COLUMNS = [
  "indicatorId",
  "categoryId",
  "subCategoryId",
  "serviceCategoryId",
  "shortLabel",
  "label",
  "type",
  "aggregation",
  "variantGroupId",
];
const INDICATOR_TEXT_COLUMNS = ["shortLabel", "label"];
const CODE_HEADER = /^code__(.+)$/;
const FILTER_CODE_HEADER = /^filter_code__(.+)$/;
const VARIANT_CODE_HEADER = /^variant_code__(.+)$/;

// A column the import does not read is refused rather than ignored: a
// misnamed code column would otherwise import its indicators with no code.
function isKnownIndicatorHeader(header: string): boolean {
  return INDICATOR_COLUMNS.includes(header) ||
    INDICATOR_TEXT_COLUMNS.some((field) =>
      textColumnForms(field).includes(header)
    ) ||
    CODE_HEADER.test(header) ||
    FILTER_CODE_HEADER.test(header) ||
    VARIANT_CODE_HEADER.test(header);
}

// ============================================================================
// Build (export): all in the browser
// ============================================================================

export function buildHfaWorkbookBlob(args: {
  categories: HfaIndicatorCategory[];
  subCategories: HfaIndicatorSubCategory[];
  serviceCategories: HfaIndicatorServiceCategory[];
  variantGroups: HfaIndicatorVariantGroup[];
  variantItems: HfaIndicatorVariantItem[];
  indicators: HfaIndicator[];
  code: HfaIndicatorCode[];
  variantCode: HfaIndicatorVariantCode[];
  timePoints: string[]; // already sorted
}): Blob {
  const {
    categories,
    subCategories,
    serviceCategories,
    variantGroups,
    variantItems,
    indicators,
    code,
    variantCode,
    timePoints,
  } = args;

  const categoriesAoa: string[][] = [["id", "label"]];
  for (const cat of categories) categoriesAoa.push([cat.id, cat.label]);

  const subCategoriesAoa: string[][] = [["id", "categoryId", "label"]];
  for (const sc of subCategories) {
    subCategoriesAoa.push([sc.id, sc.categoryId, sc.label]);
  }

  const serviceCategoriesAoa: string[][] = [["id", "label"]];
  for (const svc of serviceCategories) {
    serviceCategoriesAoa.push([svc.id, svc.label]);
  }

  const variantGroupsAoa: string[][] = [["id", "label"]];
  for (const vg of variantGroups) variantGroupsAoa.push([vg.id, vg.label]);

  const variantItemsAoa: string[][] = [["id", "groupId", "label"]];
  const sortedVariantItems = [...variantItems].sort(
    (a, b) => a.groupId.localeCompare(b.groupId) || a.sortOrder - b.sortOrder,
  );
  for (const vi of sortedVariantItems) {
    variantItemsAoa.push([vi.id, vi.groupId, vi.label]);
  }

  const codeByKey = new Map<string, { code: string; filterCode: string }>();
  for (const c of code) {
    codeByKey.set(`${c.indicatorId}__${c.timePoint}`, {
      code: c.code,
      filterCode: c.filterCode ?? "",
    });
  }
  const variantCodeByKey = new Map<string, string>();
  for (const c of variantCode) {
    variantCodeByKey.set(
      `${c.indicatorId} / ${c.timePoint} / ${c.itemId}`,
      c.code,
    );
  }

  const indicatorHeaders = [...INDICATOR_COLUMNS];
  for (const tp of timePoints) {
    indicatorHeaders.push(`code__${tp}`, `filter_code__${tp}`);
  }
  for (const vi of sortedVariantItems) {
    for (const tp of timePoints) {
      indicatorHeaders.push(`variant_code__${vi.id}__${tp}`);
    }
  }

  const indicatorsAoa: string[][] = [indicatorHeaders];
  for (const ind of indicators) {
    const row: string[] = [
      ind.indicatorId,
      ind.categoryId ?? "",
      ind.subCategoryId ?? "",
      serialiseMultiMembershipValues(ind.serviceCategoryIds),
      ind.shortLabel,
      ind.definition,
      ind.type,
      ind.aggregation,
      ind.variantGroupId ?? "",
    ];
    for (const tp of timePoints) {
      const entry = codeByKey.get(`${ind.indicatorId}__${tp}`);
      row.push(entry?.code ?? "", entry?.filterCode ?? "");
    }
    for (const vi of sortedVariantItems) {
      for (const tp of timePoints) {
        row.push(
          variantCodeByKey.get(`${ind.indicatorId} / ${tp} / ${vi.id}`) ?? "",
        );
      }
    }
    indicatorsAoa.push(row);
  }

  const wb = utils.book_new();
  utils.book_append_sheet(
    wb,
    utils.aoa_to_sheet(categoriesAoa),
    SHEET_CATEGORIES,
  );
  utils.book_append_sheet(
    wb,
    utils.aoa_to_sheet(subCategoriesAoa),
    SHEET_SUB_CATEGORIES,
  );
  utils.book_append_sheet(
    wb,
    utils.aoa_to_sheet(serviceCategoriesAoa),
    SHEET_SERVICE_CATEGORIES,
  );
  utils.book_append_sheet(
    wb,
    utils.aoa_to_sheet(variantGroupsAoa),
    SHEET_VARIANT_GROUPS,
  );
  utils.book_append_sheet(
    wb,
    utils.aoa_to_sheet(variantItemsAoa),
    SHEET_VARIANT_ITEMS,
  );
  utils.book_append_sheet(
    wb,
    utils.aoa_to_sheet(indicatorsAoa),
    SHEET_INDICATORS,
  );

  const out = write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
  return new Blob([out], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}

// ============================================================================
// Parse + validate, phase 1: detect shape (no time point mapping yet)
// ============================================================================

export type WorkbookShape = {
  categories: HfaWorkbookImport["categories"];
  subCategories: HfaWorkbookImport["subCategories"];
  serviceCategories: HfaWorkbookImport["serviceCategories"];
  variantGroups: HfaWorkbookImport["variantGroups"];
  variantItems: HfaWorkbookImport["variantItems"];
  indicators: HfaWorkbookImport["indicators"];
  // [indicatorIdx][codeColumnIdx] raw code values
  rawCode: Array<Array<{ code: string; filterCode: string }>>;
  // Variant code columns and their per-indicator values:
  // [indicatorIdx][variantColumnIdx]
  variantColumns: Array<{ itemId: string; label: string }>;
  rawVariantCode: Array<Array<string>>;
  // Each code column's time point label, in column order
  codeLabels: string[];
};

export type DetectResult =
  | { ok: true; shape: WorkbookShape }
  | DetectError;

function normalizeSheetName(name: string): string {
  return name.toLowerCase().replace(/[\s_-]/g, "");
}

// `index` is the row's position in the sheet's array of arrays, kept because
// all-empty rows are dropped: it names the workbook row in an error and
// addresses the row's raw cells.
type SheetRow = { index: number; values: Record<string, string> };

function sheetToObjects(aoa: string[][]): SheetRow[] {
  if (!aoa || aoa.length === 0) return [];
  const headers = (aoa[0] ?? []).map((h) => String(h ?? "").trim());
  const rows: SheetRow[] = [];
  for (let r = 1; r < aoa.length; r++) {
    const row = aoa[r] ?? [];
    const allEmpty = headers.every((_, c) =>
      String(row[c] ?? "").trim() === ""
    );
    if (allEmpty) continue;
    const values: Record<string, string> = {};
    for (let c = 0; c < headers.length; c++) {
      if (!headers[c]) continue;
      values[headers[c]] = String(row[c] ?? "").trim();
    }
    rows.push({ index: r, values });
  }
  return rows;
}

// A text column is written once (`label`) or once per language (`label_en`,
// `label_fr`, `label_pt`). The import reads the instance language's column,
// then English, then the single column, so one default workbook serves every
// instance and a cell left untranslated shows English rather than failing.
function pickText(
  row: Record<string, string>,
  field: string,
  language: Language,
): string {
  return row[`${field}_${language}`] || row[`${field}_en`] || row[field] || "";
}

type DetectError = { ok: false; err: string };

// Error texts keep the sheet names and column headers as the workbook spells
// them, since the user has to find them there.
function sheetError(
  language: Language,
  sheet: string,
  problem: TranslatableString,
): DetectError {
  return {
    ok: false,
    err: pickLang(language, {
      en: `${sheet} sheet: ${problem.en}`,
      fr: `Feuille ${sheet} : ${problem.fr}`,
      pt: `Folha ${sheet}: ${problem.pt}`,
    }),
  };
}

// `index` is the row's SheetRow index; the header is workbook row 1.
function rowError(
  language: Language,
  sheet: string,
  index: number,
  problem: TranslatableString,
): DetectError {
  const row = index + 1;
  return {
    ok: false,
    err: pickLang(language, {
      en: `${sheet} sheet, row ${row}: ${problem.en}`,
      fr: `Feuille ${sheet}, ligne ${row} : ${problem.fr}`,
      pt: `Folha ${sheet}, linha ${row}: ${problem.pt}`,
    }),
  };
}

const missingValue = (field: string): TranslatableString => ({
  en: `missing ${field}.`,
  fr: `${field} manquant.`,
  pt: `${field} em falta.`,
});
const duplicateId = (id: string): TranslatableString => ({
  en: `duplicate id "${id}".`,
  fr: `id « ${id} » en double.`,
  pt: `id "${id}" duplicado.`,
});
const notInSheet = (
  field: string,
  value: string,
  sheet: string,
): TranslatableString => ({
  en: `${field} "${value}" is not in the ${sheet} sheet.`,
  fr: `${field} « ${value} » n'est pas dans la feuille ${sheet}.`,
  pt: `${field} "${value}" não está na folha ${sheet}.`,
});
const notFound = (field: string, value: string): TranslatableString => ({
  en: `${field} "${value}" not found.`,
  fr: `${field} « ${value} » introuvable.`,
  pt: `${field} "${value}" não encontrado.`,
});

function textColumnForms(field: string): string[] {
  return [field, ...LANGUAGES.map((l) => `${field}_${l}`)];
}

function missingTextColumn(
  language: Language,
  aoa: string[][] | undefined,
  sheet: string,
  field: string,
): DetectError | null {
  if (!aoa || aoa.length === 0) return null;
  const headers = (aoa[0] ?? []).map((h) => String(h ?? "").trim());
  const accepted = textColumnForms(field);
  if (accepted.some((name) => headers.includes(name))) return null;
  const list = (quote: (n: string) => string) => accepted.map(quote).join(", ");
  return sheetError(language, sheet, {
    en: `missing "${field}" column (one of ${list((n) => `"${n}"`)}).`,
    fr: `colonne « ${field} » manquante (l'une de ${list((n) => `« ${n} »`)}).`,
    pt: `coluna "${field}" em falta (uma de ${list((n) => `"${n}"`)}).`,
  });
}

// `existingIndicatorIds` are the instance's stored ids: a row with a blank
// indicatorId is assigned the next free id after those and the sheet's own.
// `language` is the instance language, which selects the per-language text
// columns.
export function detectHfaWorkbookShape(
  arrayBuffer: ArrayBuffer,
  existingIndicatorIds: Iterable<string>,
  language: Language,
): DetectResult {
  let wb;
  try {
    wb = read(arrayBuffer, { type: "array" });
  } catch (e) {
    const reason = e instanceof Error ? e.message : String(e);
    return {
      ok: false,
      err: pickLang(language, {
        en: `Could not read the XLSX file: ${reason}`,
        fr: `Impossible de lire le fichier XLSX : ${reason}`,
        pt: `Não foi possível ler o ficheiro XLSX: ${reason}`,
      }),
    };
  }

  let categoriesAoa: string[][] | undefined;
  let subCategoriesAoa: string[][] | undefined;
  let serviceCategoriesAoa: string[][] | undefined;
  let variantGroupsAoa: string[][] | undefined;
  let variantItemsAoa: string[][] | undefined;
  let indicatorsAoa: string[][] | undefined;
  for (const name of wb.SheetNames) {
    const aoa = utils.sheet_to_json<string[]>(wb.Sheets[name], { header: 1 });
    const n = normalizeSheetName(name);
    if (n === "subcategories") subCategoriesAoa = aoa;
    else if (n === "servicecategories") serviceCategoriesAoa = aoa;
    else if (n === "variantgroups") variantGroupsAoa = aoa;
    else if (n === "variantitems") variantItemsAoa = aoa;
    else if (n === "categories") categoriesAoa = aoa;
    else if (n === "indicators") indicatorsAoa = aoa;
  }

  if (!indicatorsAoa) {
    return {
      ok: false,
      err: pickLang(language, {
        en: `Workbook is missing an "${SHEET_INDICATORS}" sheet.`,
        fr: `Le classeur n'a pas de feuille « ${SHEET_INDICATORS} ».`,
        pt: `O livro não tem uma folha "${SHEET_INDICATORS}".`,
      }),
    };
  }

  // Categories
  const catMissing = missingTextColumn(
    language,
    categoriesAoa,
    SHEET_CATEGORIES,
    "label",
  );
  if (catMissing) return catMissing;
  const catRows = sheetToObjects(categoriesAoa ?? []);
  const categories: WorkbookShape["categories"] = [];
  const categoryIds = new Set<string>();
  for (let i = 0; i < catRows.length; i++) {
    const id = catRows[i].values.id ?? "";
    const label = pickText(catRows[i].values, "label", language);
    if (!id) {
      return rowError(
        language,
        SHEET_CATEGORIES,
        catRows[i].index,
        missingValue("id"),
      );
    }
    if (!label) {
      return rowError(
        language,
        SHEET_CATEGORIES,
        catRows[i].index,
        missingValue("label"),
      );
    }
    if (categoryIds.has(id)) {
      return rowError(
        language,
        SHEET_CATEGORIES,
        catRows[i].index,
        duplicateId(id),
      );
    }
    categoryIds.add(id);
    categories.push({ id, label });
  }

  // Sub-categories
  const subMissing = missingTextColumn(
    language,
    subCategoriesAoa,
    SHEET_SUB_CATEGORIES,
    "label",
  );
  if (subMissing) return subMissing;
  const subRows = sheetToObjects(subCategoriesAoa ?? []);
  const subCategories: WorkbookShape["subCategories"] = [];
  const subCategoryParent = new Map<string, string>();
  for (let i = 0; i < subRows.length; i++) {
    const id = subRows[i].values.id ?? "";
    const categoryId = subRows[i].values.categoryId ?? "";
    const label = pickText(subRows[i].values, "label", language);
    if (!id) {
      return rowError(
        language,
        SHEET_SUB_CATEGORIES,
        subRows[i].index,
        missingValue("id"),
      );
    }
    if (!categoryId) {
      return rowError(
        language,
        SHEET_SUB_CATEGORIES,
        subRows[i].index,
        missingValue("categoryId"),
      );
    }
    if (!label) {
      return rowError(
        language,
        SHEET_SUB_CATEGORIES,
        subRows[i].index,
        missingValue("label"),
      );
    }
    if (subCategoryParent.has(id)) {
      return rowError(
        language,
        SHEET_SUB_CATEGORIES,
        subRows[i].index,
        duplicateId(id),
      );
    }
    if (!categoryIds.has(categoryId)) {
      return rowError(
        language,
        SHEET_SUB_CATEGORIES,
        subRows[i].index,
        notInSheet("categoryId", categoryId, SHEET_CATEGORIES),
      );
    }
    subCategoryParent.set(id, categoryId);
    subCategories.push({ id, categoryId, label });
  }

  // Service categories (optional sheet)
  const svcMissing = missingTextColumn(
    language,
    serviceCategoriesAoa,
    SHEET_SERVICE_CATEGORIES,
    "label",
  );
  if (svcMissing) return svcMissing;
  const svcRows = sheetToObjects(serviceCategoriesAoa ?? []);
  const serviceCategories: WorkbookShape["serviceCategories"] = [];
  const validServiceCategoryIds = new Set<string>();
  for (let i = 0; i < svcRows.length; i++) {
    const id = svcRows[i].values.id ?? "";
    const label = pickText(svcRows[i].values, "label", language);
    if (!id) {
      return rowError(
        language,
        SHEET_SERVICE_CATEGORIES,
        svcRows[i].index,
        missingValue("id"),
      );
    }
    if (id.includes("|")) {
      return rowError(language, SHEET_SERVICE_CATEGORIES, svcRows[i].index, {
        en: `id "${id}" cannot contain "|".`,
        fr: `l'id « ${id} » ne peut pas contenir « | ».`,
        pt: `o id "${id}" não pode conter "|".`,
      });
    }
    if (!label) {
      return rowError(
        language,
        SHEET_SERVICE_CATEGORIES,
        svcRows[i].index,
        missingValue("label"),
      );
    }
    if (validServiceCategoryIds.has(id)) {
      return rowError(
        language,
        SHEET_SERVICE_CATEGORIES,
        svcRows[i].index,
        duplicateId(id),
      );
    }
    validServiceCategoryIds.add(id);
    serviceCategories.push({ id, label });
  }

  // Variant groups (optional sheet)
  const vgMissing = missingTextColumn(
    language,
    variantGroupsAoa,
    SHEET_VARIANT_GROUPS,
    "label",
  );
  if (vgMissing) return vgMissing;
  const vgRows = sheetToObjects(variantGroupsAoa ?? []);
  const variantGroups: WorkbookShape["variantGroups"] = [];
  const variantGroupIds = new Set<string>();
  for (let i = 0; i < vgRows.length; i++) {
    const id = vgRows[i].values.id ?? "";
    const label = pickText(vgRows[i].values, "label", language);
    if (!id) {
      return rowError(
        language,
        SHEET_VARIANT_GROUPS,
        vgRows[i].index,
        missingValue("id"),
      );
    }
    if (!label) {
      return rowError(
        language,
        SHEET_VARIANT_GROUPS,
        vgRows[i].index,
        missingValue("label"),
      );
    }
    if (variantGroupIds.has(id)) {
      return rowError(
        language,
        SHEET_VARIANT_GROUPS,
        vgRows[i].index,
        duplicateId(id),
      );
    }
    variantGroupIds.add(id);
    variantGroups.push({ id, label });
  }

  // Variant items (optional sheet)
  const viMissing = missingTextColumn(
    language,
    variantItemsAoa,
    SHEET_VARIANT_ITEMS,
    "label",
  );
  if (viMissing) return viMissing;
  const viRows = sheetToObjects(variantItemsAoa ?? []);
  const variantItems: WorkbookShape["variantItems"] = [];
  const variantItemGroup = new Map<string, string>();
  for (let i = 0; i < viRows.length; i++) {
    const id = viRows[i].values.id ?? "";
    const groupId = viRows[i].values.groupId ?? "";
    const label = pickText(viRows[i].values, "label", language);
    if (!id) {
      return rowError(
        language,
        SHEET_VARIANT_ITEMS,
        viRows[i].index,
        missingValue("id"),
      );
    }
    if (!HFA_VARIANT_ITEM_ID_REGEX.test(id)) {
      return rowError(language, SHEET_VARIANT_ITEMS, viRows[i].index, {
        en:
          `id "${id}" must start with a lowercase letter and contain only lowercase letters, digits, and underscores (max 64 characters).`,
        fr:
          `l'id « ${id} » doit commencer par une lettre minuscule et ne contenir que des lettres minuscules, des chiffres et des tirets bas (64 caractères max).`,
        pt:
          `o id "${id}" deve começar por uma letra minúscula e conter apenas letras minúsculas, dígitos e sublinhados (máx. 64 caracteres).`,
      });
    }
    if (!groupId) {
      return rowError(
        language,
        SHEET_VARIANT_ITEMS,
        viRows[i].index,
        missingValue("groupId"),
      );
    }
    if (!label) {
      return rowError(
        language,
        SHEET_VARIANT_ITEMS,
        viRows[i].index,
        missingValue("label"),
      );
    }
    if (variantItemGroup.has(id)) {
      return rowError(
        language,
        SHEET_VARIANT_ITEMS,
        viRows[i].index,
        duplicateId(id),
      );
    }
    if (!variantGroupIds.has(groupId)) {
      return rowError(
        language,
        SHEET_VARIANT_ITEMS,
        viRows[i].index,
        notInSheet("groupId", groupId, SHEET_VARIANT_GROUPS),
      );
    }
    variantItemGroup.set(id, groupId);
    variantItems.push({ id, groupId, label });
  }

  const indHeaders = (indicatorsAoa[0] ?? []).map((h) =>
    String(h ?? "").trim()
  );
  if (!indHeaders.includes("indicatorId")) {
    return sheetError(language, SHEET_INDICATORS, {
      en: `missing "indicatorId" column.`,
      fr: `colonne « indicatorId » manquante.`,
      pt: `coluna "indicatorId" em falta.`,
    });
  }
  const labelMissing = missingTextColumn(
    language,
    indicatorsAoa,
    SHEET_INDICATORS,
    "label",
  );
  if (labelMissing) return labelMissing;
  const unknownHeader = indHeaders.find((h) =>
    h !== "" && !isKnownIndicatorHeader(h)
  );
  if (unknownHeader !== undefined) {
    return sheetError(language, SHEET_INDICATORS, {
      en:
        `unknown column "${unknownHeader}". Code columns are code__<time point>, filter_code__<time point> and variant_code__<item id>__<time point>.`,
      fr:
        `colonne inconnue « ${unknownHeader} ». Les colonnes de code sont code__<point temporel>, filter_code__<point temporel> et variant_code__<id de l'élément>__<point temporel>.`,
      pt:
        `coluna desconhecida "${unknownHeader}". As colunas de código são code__<ponto temporal>, filter_code__<ponto temporal> e variant_code__<id do item>__<ponto temporal>.`,
    });
  }

  const filterHeaderIndexByLabel = new Map<string, number>();
  for (let c = 0; c < indHeaders.length; c++) {
    const m = indHeaders[c].match(FILTER_CODE_HEADER);
    if (m) filterHeaderIndexByLabel.set(m[1], c);
  }
  const codeColumns: Array<
    { headerIndex: number; filterHeaderIndex: number; label: string }
  > = [];
  for (let c = 0; c < indHeaders.length; c++) {
    const m = indHeaders[c].match(CODE_HEADER);
    if (!m) continue;
    codeColumns.push({
      headerIndex: c,
      filterHeaderIndex: filterHeaderIndexByLabel.get(m[1]) ?? -1,
      label: m[1],
    });
  }
  const codeLabels = codeColumns.map((c) => c.label);
  const orphanFilterHeader = [...filterHeaderIndexByLabel.keys()].find(
    (label) => !codeLabels.includes(label),
  );
  if (orphanFilterHeader !== undefined) {
    return sheetError(language, SHEET_INDICATORS, {
      en:
        `filter code column "filter_code__${orphanFilterHeader}" has no matching code__${orphanFilterHeader} column.`,
      fr:
        `la colonne de code filtre « filter_code__${orphanFilterHeader} » n'a pas de colonne code__${orphanFilterHeader} correspondante.`,
      pt:
        `a coluna de código de filtro "filter_code__${orphanFilterHeader}" não tem coluna code__${orphanFilterHeader} correspondente.`,
    });
  }

  // Variant code columns, resolved against the Variant items sheet by
  // longest-matching item id (item ids can legally contain "__", so blind
  // splitting is ambiguous).
  const variantColumns: Array<
    { itemId: string; label: string; headerIndex: number }
  > = [];
  const knownItemIds = [...variantItemGroup.keys()].sort((a, b) =>
    b.length - a.length
  );
  for (let c = 0; c < indHeaders.length; c++) {
    const m = indHeaders[c].match(VARIANT_CODE_HEADER);
    if (!m) continue;
    const rest = m[1];
    const itemId = knownItemIds.find((id) => rest.startsWith(`${id}__`));
    if (itemId === undefined) {
      return sheetError(language, SHEET_INDICATORS, {
        en: `variant code column "${
          indHeaders[c]
        }" does not start with an id from the ${SHEET_VARIANT_ITEMS} sheet.`,
        fr: `la colonne de code de variante « ${
          indHeaders[c]
        } » ne commence pas par un id de la feuille ${SHEET_VARIANT_ITEMS}.`,
        pt: `a coluna de código de variante "${
          indHeaders[c]
        }" não começa por um id da folha ${SHEET_VARIANT_ITEMS}.`,
      });
    }
    const label = rest.slice(itemId.length + 2);
    if (!label) {
      return sheetError(language, SHEET_INDICATORS, {
        en: `variant code column "${
          indHeaders[c]
        }" is missing a time point label after the item id.`,
        fr: `la colonne de code de variante « ${
          indHeaders[c]
        } » n'a pas de libellé de point temporel après l'id de l'élément.`,
        pt: `a coluna de código de variante "${
          indHeaders[c]
        }" não tem etiqueta de ponto temporal após o id do item.`,
      });
    }
    variantColumns.push({ itemId, label, headerIndex: c });
  }
  if (variantColumns.length > 0) {
    const mainLabels = new Set(codeLabels);
    for (const vc of variantColumns) {
      if (!mainLabels.has(vc.label)) {
        return sheetError(language, SHEET_INDICATORS, {
          en:
            `variant code column for item "${vc.itemId}" uses time point label "${vc.label}", which has no matching code__${vc.label} column.`,
          fr:
            `la colonne de code de variante de l'élément « ${vc.itemId} » utilise le libellé de point temporel « ${vc.label} », sans colonne code__${vc.label} correspondante.`,
          pt:
            `a coluna de código de variante do item "${vc.itemId}" usa a etiqueta de ponto temporal "${vc.label}", sem coluna code__${vc.label} correspondente.`,
        });
      }
    }
  }

  // Parse indicator rows
  const indRows = sheetToObjects(indicatorsAoa);
  const indicators: WorkbookShape["indicators"] = [];
  const rawCode: WorkbookShape["rawCode"] = [];
  const rawVariantCode: WorkbookShape["rawVariantCode"] = [];
  const usedIndicatorIds = new Set<string>();
  const takenIds = new Set([
    ...existingIndicatorIds,
    ...indRows.map((r) => (r.values.indicatorId ?? "").trim()).filter((id) =>
      id !== ""
    ),
  ]);

  for (let i = 0; i < indRows.length; i++) {
    const row = indRows[i].values;

    const typeLower = (row.type ?? "").toLowerCase();
    let type: "binary" | "numeric";
    if (typeLower === "boolean" || typeLower === "binary") type = "binary";
    else if (typeLower === "numeric") type = "numeric";
    else {
      const got = row.type ?? "";
      return rowError(language, SHEET_INDICATORS, indRows[i].index, {
        en:
          `type must be "binary"/"Boolean" or "numeric"/"Numeric", got "${got}".`,
        fr:
          `type doit être « binary »/« Boolean » ou « numeric »/« Numeric », reçu « ${got} ».`,
        pt:
          `type deve ser "binary"/"Boolean" ou "numeric"/"Numeric", recebido "${got}".`,
      });
    }

    const aggLower = (row.aggregation ?? "").toLowerCase();
    let aggregation: "sum" | "avg";
    if (aggLower === "sum") aggregation = "sum";
    else if (
      aggLower === "avg" || aggLower === "average" || aggLower === "mean"
    ) aggregation = "avg";
    else {
      const got = row.aggregation ?? "";
      return rowError(language, SHEET_INDICATORS, indRows[i].index, {
        en: `aggregation must be "sum" or "avg", got "${got}".`,
        fr: `aggregation doit être « sum » ou « avg », reçu « ${got} ».`,
        pt: `aggregation deve ser "sum" ou "avg", recebido "${got}".`,
      });
    }

    let indicatorId = (row.indicatorId ?? "").trim();
    if (!indicatorId) {
      indicatorId = nextHfaIndicatorId(takenIds);
      takenIds.add(indicatorId);
    }
    if (!HFA_INDICATOR_ID_REGEX.test(indicatorId)) {
      return rowError(language, SHEET_INDICATORS, indRows[i].index, {
        en:
          `indicatorId "${indicatorId}" must start with a lowercase letter and contain only lowercase letters, digits, and underscores (max 64 characters).`,
        fr:
          `indicatorId « ${indicatorId} » doit commencer par une lettre minuscule et ne contenir que des lettres minuscules, des chiffres et des tirets bas (64 caractères max).`,
        pt:
          `indicatorId "${indicatorId}" deve começar por uma letra minúscula e conter apenas letras minúsculas, dígitos e sublinhados (máx. 64 caracteres).`,
      });
    }
    if (isReservedHfaId(indicatorId)) {
      return rowError(language, SHEET_INDICATORS, indRows[i].index, {
        en:
          `indicatorId "${indicatorId}" is reserved: indicator code or the analysis script already gives it a meaning. Choose a different id.`,
        fr:
          `indicatorId « ${indicatorId} » est réservé : le code des indicateurs ou le script d'analyse lui donne déjà un sens. Choisissez un autre id.`,
        pt:
          `indicatorId "${indicatorId}" é reservado: o código dos indicadores ou o script de análise já lhe dá um significado. Escolha outro id.`,
      });
    }
    if (usedIndicatorIds.has(indicatorId)) {
      return rowError(language, SHEET_INDICATORS, indRows[i].index, {
        en: `duplicate indicatorId "${indicatorId}".`,
        fr: `indicatorId « ${indicatorId} » en double.`,
        pt: `indicatorId "${indicatorId}" duplicado.`,
      });
    }
    usedIndicatorIds.add(indicatorId);

    const categoryId = (row.categoryId ?? "").trim() || null;
    const subCategoryId = (row.subCategoryId ?? "").trim() || null;
    // Pipe-delimited: one indicator can belong to multiple service categories.
    const serviceCategoryIds = parseMultiMembershipValues(
      row.serviceCategoryId ?? "",
    );

    for (const scId of serviceCategoryIds) {
      if (!validServiceCategoryIds.has(scId)) {
        return rowError(
          language,
          SHEET_INDICATORS,
          indRows[i].index,
          notFound("serviceCategoryId", scId),
        );
      }
    }
    if (categoryId && !categoryIds.has(categoryId)) {
      return rowError(
        language,
        SHEET_INDICATORS,
        indRows[i].index,
        notFound("categoryId", categoryId),
      );
    }
    if (subCategoryId) {
      const parent = subCategoryParent.get(subCategoryId);
      if (parent === undefined) {
        return rowError(
          language,
          SHEET_INDICATORS,
          indRows[i].index,
          notFound("subCategoryId", subCategoryId),
        );
      }
      if (!categoryId) {
        return rowError(language, SHEET_INDICATORS, indRows[i].index, {
          en: "subCategoryId requires a categoryId.",
          fr: "subCategoryId exige un categoryId.",
          pt: "subCategoryId exige um categoryId.",
        });
      }
      if (parent !== categoryId) {
        return rowError(language, SHEET_INDICATORS, indRows[i].index, {
          en:
            `subCategoryId "${subCategoryId}" belongs to category "${parent}".`,
          fr:
            `subCategoryId « ${subCategoryId} » appartient à la catégorie « ${parent} ».`,
          pt:
            `subCategoryId "${subCategoryId}" pertence à categoria "${parent}".`,
        });
      }
    }

    const variantGroupId = (row.variantGroupId ?? "").trim() || null;
    if (variantGroupId && !variantGroupIds.has(variantGroupId)) {
      return rowError(
        language,
        SHEET_INDICATORS,
        indRows[i].index,
        notInSheet("variantGroupId", variantGroupId, SHEET_VARIANT_GROUPS),
      );
    }

    indicators.push({
      indicatorId,
      categoryId,
      subCategoryId,
      serviceCategoryIds,
      shortLabel: pickText(row, "shortLabel", language),
      definition: pickText(row, "label", language),
      type,
      aggregation,
      variantGroupId,
    });

    const rowAoa = (indicatorsAoa[indRows[i].index] ?? []).map((v) =>
      String(v ?? "").trim()
    );
    const columnCode: Array<{ code: string; filterCode: string }> = codeColumns
      .map((col) => ({
        code: rowAoa[col.headerIndex] ?? "",
        filterCode: col.filterHeaderIndex >= 0
          ? (rowAoa[col.filterHeaderIndex] ?? "")
          : "",
      }));
    rawCode.push(columnCode);

    const variantColumnCode: string[] = variantColumns.map((col) =>
      rowAoa[col.headerIndex] ?? ""
    );
    for (let k = 0; k < variantColumns.length; k++) {
      if (!variantColumnCode[k]) continue;
      const itemGroup = variantItemGroup.get(variantColumns[k].itemId);
      if (!variantGroupId || itemGroup !== variantGroupId) {
        const itemId = variantColumns[k].itemId;
        const groupOfIndicator = variantGroupId ?? "";
        const groupOfItem = itemGroup ?? "";
        return rowError(language, SHEET_INDICATORS, indRows[i].index, {
          en:
            `variant code for item "${itemId}", but the indicator's variantGroupId is "${groupOfIndicator}" and the item belongs to group "${groupOfItem}".`,
          fr:
            `code de variante pour l'élément « ${itemId} », mais le variantGroupId de l'indicateur est « ${groupOfIndicator} » et l'élément appartient au groupe « ${groupOfItem} ».`,
          pt:
            `código de variante para o item "${itemId}", mas o variantGroupId do indicador é "${groupOfIndicator}" e o item pertence ao grupo "${groupOfItem}".`,
        });
      }
    }
    rawVariantCode.push(variantColumnCode);
  }

  return {
    ok: true,
    shape: {
      categories,
      subCategories,
      serviceCategories,
      variantGroups,
      variantItems,
      indicators,
      rawCode,
      variantColumns: variantColumns.map((c) => ({
        itemId: c.itemId,
        label: c.label,
      })),
      rawVariantCode,
      codeLabels,
    },
  };
}

// ============================================================================
// Phase 2: apply time point mapping to produce final code
// ============================================================================

// mapping[codeColumnIdx] = the platform time points that column's code goes
// to; empty skips the column. A single code column applied to every time point
// is a column with several targets.
export type TimePointMapping = string[][];

export function applyTimePointMapping(
  shape: WorkbookShape,
  mapping: TimePointMapping,
): HfaIndicatorCode[] {
  const code: HfaIndicatorCode[] = [];
  for (let i = 0; i < shape.indicators.length; i++) {
    const ind = shape.indicators[i];
    const columnCode = shape.rawCode[i] ?? [];
    for (let k = 0; k < shape.codeLabels.length; k++) {
      const cell = columnCode[k] ?? { code: "", filterCode: "" };
      if (!cell.code && !cell.filterCode) continue;
      for (const tp of mapping[k] ?? []) {
        code.push({
          indicatorId: ind.indicatorId,
          timePoint: tp,
          code: cell.code,
          filterCode: cell.filterCode || undefined,
        });
      }
    }
  }
  return code;
}

// Variant columns carry embedded labels (detect rejects any without a matching
// code__ column), so they resolve through the same mapping via label →
// platform time points. A label mapped to nothing (skipped) skips its
// variant cells too.
export function applyVariantTimePointMapping(
  shape: WorkbookShape,
  mapping: TimePointMapping,
): HfaIndicatorVariantCode[] {
  const labelToTps = new Map(
    shape.codeLabels.map((label, k) => [label, mapping[k] ?? []]),
  );
  const variantCode: HfaIndicatorVariantCode[] = [];
  for (let i = 0; i < shape.indicators.length; i++) {
    const ind = shape.indicators[i];
    const columnCode = shape.rawVariantCode[i] ?? [];
    for (let k = 0; k < shape.variantColumns.length; k++) {
      const code = columnCode[k] ?? "";
      if (!code) continue;
      for (const tp of labelToTps.get(shape.variantColumns[k].label) ?? []) {
        variantCode.push({
          indicatorId: ind.indicatorId,
          timePoint: tp,
          itemId: shape.variantColumns[k].itemId,
          code,
        });
      }
    }
  }
  return variantCode;
}
