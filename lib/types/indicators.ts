import { capitalizeFirstLetter, type CsvOptions } from "@timroberton/panther";
import type { Language, TranslatableString } from "../translate/types.ts";
import type {
  ThresholdDirection,
  ThresholdsRule,
} from "./conditional_formatting.ts";
import { EXPRESSION_FUNCTION_NAMES } from "../indicator_expression/parse.ts";
import { POPULATION_TYPE_IDS } from "./population.ts";
import {
  isSpecialIndicatorId,
  SPECIAL_INDICATOR_IDS,
} from "../special_indicators.ts";

// ============================================================================
// Indicator Types
// ============================================================================

export type InstanceIndicatorDetails = {
  indicators: HmisIndicator[];
};

// The dictionary download: one CSV for the whole list,
// `indicator_common_id` first, the name the run extract and the HMIS data
// download give an indicator's id, so a reader joins them on one column,
// `type` in the four code names, `dhis2_id` and `dhis2_label` for a DHIS2
// element and blank for every other type (an Uploaded indicator's key is
// opaque and means nothing to a reader), `members` semicolon-separated for a sum,
// `expression` for a calculated, `include_in_analysis` true/false,
// `thresholds` a calculated indicator's rule as JSON text and empty otherwise,
// `direction` the direction code or empty, `target` in stored units or
// empty, `expected_low_counts` true/false. A download format only: nothing
// reads it back.
export const INDICATOR_DOWNLOAD_FILE_COLUMNS = [
  "indicator_common_id",
  "label",
  "type",
  "dhis2_id",
  "dhis2_label",
  "members",
  "expression",
  "include_in_analysis",
  "format_as",
  "thresholds",
  "direction",
  "target",
  "expected_low_counts",
] as const;

export const INDICATOR_DOWNLOAD_MEMBERS_SEPARATOR = ";";

export function hmisIndicatorsCsvTable(
  indicators: HmisIndicator[],
): CsvOptions<string> {
  return {
    colHeaders: [...INDICATOR_DOWNLOAD_FILE_COLUMNS],
    aoa: indicators.map((indicator) => [
      indicator.indicator_common_id,
      indicator.indicator_common_label,
      indicator.definition.type,
      indicator.definition.type === "dhis2_element"
        ? indicator.definition.data_id
        : "",
      indicator.definition.type === "dhis2_element"
        ? indicator.definition.dhis2_label ?? ""
        : "",
      indicator.definition.type === "sum"
        ? indicator.definition.members.join(
          INDICATOR_DOWNLOAD_MEMBERS_SEPARATOR,
        )
        : "",
      indicator.definition.type === "calculated"
        ? indicator.definition.expression
        : "",
      String(indicator.include_in_analysis),
      indicator.format_as,
      indicator.thresholds ? JSON.stringify(indicator.thresholds) : "",
      indicator.direction ?? "",
      indicator.target === null ? "" : String(indicator.target),
      String(indicator.expected_low_counts),
    ]),
  };
}

// What a DHIS2 element's data id may be: a data element UID or an operand
// `UID.UID`.
export const DHIS2_UID_PATTERN = /^[a-zA-Z][a-zA-Z0-9]{10}$/;
export const DHIS2_OPERAND_PATTERN =
  /^([a-zA-Z][a-zA-Z0-9]{10})\.([a-zA-Z][a-zA-Z0-9]{10})$/;

export function isDhis2ShapedId(id: string): boolean {
  return DHIS2_UID_PATTERN.test(id) || DHIS2_OPERAND_PATTERN.test(id);
}

export const INDICATOR_ID_MAX_LENGTH = 128;

export type NewIndicatorIdIssue =
  | "empty"
  | "untrimmed"
  | "forbidden_chars"
  | "too_long"
  | "reserved"
  | "special_calculated";

// The identifiers no indicator id may be, however the id is produced (typed,
// generated, decomposed from DHIS2): the special ids (except
// as a count), the population type ids and the expression function names.
// Instance migration 084 guards stored ids against the last two.
export const RESERVED_WORDS: readonly string[] = [
  ...SPECIAL_INDICATOR_IDS,
  ...POPULATION_TYPE_IDS,
  ...EXPRESSION_FUNCTION_NAMES,
];

// Applies to NEWLY created ids only (never to existing stored ids). Commas,
// semicolons, and colons corrupt the dictionary download's member list.
// Square brackets break the expression grammar's [quoted identifier] form,
// which has no escape. Instance migration 079 guards stored ids the same way.
// Dots stay legal.
function getIdCharsetIssue(id: string): NewIndicatorIdIssue | undefined {
  if (id.length === 0) {
    return "empty";
  }
  if (id.trim() !== id) {
    return "untrimmed";
  }
  if (/[,;:[\]]/.test(id)) {
    return "forbidden_chars";
  }
  if (id.length > INDICATOR_ID_MAX_LENGTH) {
    return "too_long";
  }
  return undefined;
}

// A special id is read by the module scripts as a count, so it may exist
// only as Uploaded, a DHIS2 element or a Sum. Checked at create (inside
// getNewIndicatorIdIssue) and at retype, where the id is not new but its
// type is.
export function getSpecialIndicatorTypeIssue(
  id: string,
  type: HmisIndicatorType,
): "special_calculated" | undefined {
  return isSpecialIndicatorId(id) && !isCount(type)
    ? "special_calculated"
    : undefined;
}

export function getNewIndicatorIdIssue(
  id: string,
  type: HmisIndicatorType,
): NewIndicatorIdIssue | undefined {
  const charsetIssue = getIdCharsetIssue(id);
  if (charsetIssue) {
    return charsetIssue;
  }
  if (isSpecialIndicatorId(id)) {
    return getSpecialIndicatorTypeIssue(id, type);
  }
  if (RESERVED_WORDS.includes(id)) {
    return "reserved";
  }
  return undefined;
}

export function describeNewIndicatorIdIssue(
  issue: NewIndicatorIdIssue,
): string {
  switch (issue) {
    case "empty":
      return "must not be empty";
    case "untrimmed":
      return "must not have leading or trailing whitespace";
    case "forbidden_chars":
      return "must not contain commas, semicolons, colons, or square brackets";
    case "too_long":
      return `must be at most ${INDICATOR_ID_MAX_LENGTH} characters`;
    case "reserved":
      return `is a reserved word (${RESERVED_WORDS.join(", ")})`;
    case "special_calculated":
      return `is a special indicator id, which the analysis modules read as a count, so it can only be a DHIS2 element, Uploaded or a Sum (special: ${
        SPECIAL_INDICATOR_IDS.join(", ")
      })`;
  }
}

// ============================================================================
// HMIS indicator definitions
// ============================================================================

// What an indicator IS. The data rows of dataset_hmis are facts keyed by
// `data_id`; the dictionary is a layer of names and types over them, and
// nothing in it moves a row. Generation
// decides what the numbers are made of; the query only aggregates and
// applies the formula.
//
//   uploaded     : an additive monthly series filled by file. Its rows carry
//                  its `data_id`, an opaque key generated when the indicator
//                  is created (`generateDataKey`, lib/indicator_id.ts), never
//                  typed, never shown and never matched against a file value:
//                  the CSV wizard maps each value the file's indicator column
//                  says onto an indicator, and staging writes the rows under
//                  that indicator's key. A count: format `number`.
//   dhis2_element: an additive monthly series the DHIS2 import fetches. Its
//                  rows carry its `data_id`, the data element UID or
//                  `UID.COC` operand. `dhis2_label` is what DHIS2 calls the
//                  element or operand, read from live metadata when the
//                  DHIS2 picker creates the indicator and never edited: the
//                  display label is `indicator_common_label`. NULL when the
//                  element was created by typing a UID, or on an instance
//                  that ran migration 086 before the column existed.
//                  A count; format `number`.
//   sum          : a list of Uploaded or DHIS2 element ids, `members`,
//                  summed from their rows at extract into one facility x
//                  month series, adjusted by m001 and m002 like any count.
//                  A count; format `number`.
//   calculated      : an arbitrary expression over indicators of any type
//                  (chained by substitution) and population terms, evaluated
//                  by m012 after adjustment and aggregation. A population
//                  term is written as the type's id (`population_total`, one
//                  of POPULATION_TYPES in lib/types/population.ts, a reserved
//                  word); it is a leaf ingredient exactly like a count,
//                  carrying that population's person-years.
//
// The indicator's id is its name: the key of member lists, expressions, the
// extract, every package and every figure, and it is renamable. The data id
// is the key of the rows and is fixed once rows exist under it.
export type HmisIndicatorDefinition =
  | { type: "uploaded"; data_id: string }
  | { type: "dhis2_element"; data_id: string; dhis2_label: string | null }
  | { type: "sum"; members: string[] }
  | { type: "calculated"; expression: string };

// What a client posts as a definition: the stored shape, except that an
// Uploaded indicator carries no data id (its key is generated at creation
// and kept on update; no path accepts one from a client)
// and a DHIS2 element carries no DHIS2 label (the server reads it from
// DHIS2 when the picker creates the indicator, keeps it while the data id
// stands, and clears it otherwise).
export type HmisIndicatorDefinitionInput =
  | { type: "uploaded" }
  | { type: "dhis2_element"; data_id: string }
  | Extract<HmisIndicatorDefinition, { type: "sum" | "calculated" }>;

export type HmisIndicatorType = HmisIndicatorDefinition["type"];

export const HMIS_INDICATOR_TYPES: readonly HmisIndicatorType[] = [
  "dhis2_element",
  "uploaded",
  "sum",
  "calculated",
] as const;

export function isHmisIndicatorType(
  value: string,
): value is HmisIndicatorType {
  return (HMIS_INDICATOR_TYPES as readonly string[]).includes(value);
}

// The two predicates the database holds as generated columns, `has_rows`
// and `is_count`, stated once more for lib and the client.
export function hasRows(type: HmisIndicatorType): boolean {
  return type === "uploaded" || type === "dhis2_element";
}

export function isCount(type: HmisIndicatorType): boolean {
  return type !== "calculated";
}

export function definitionDataId(
  definition: HmisIndicatorDefinition,
): string | null {
  return definition.type === "uploaded" || definition.type === "dhis2_element"
    ? definition.data_id
    : null;
}

// The `type` a package's frozen catalog row may carry: the four code names,
// plus `base` for counts in packages generated before Uploaded and DHIS2
// element were separate types, which no transform resolves because the real
// type lives only in the live dictionary. No read path consumes it.
export type PackageIndicatorType = HmisIndicatorType | "base";

export const PACKAGE_INDICATOR_TYPES: readonly PackageIndicatorType[] = [
  ...HMIS_INDICATOR_TYPES,
  "base",
] as const;

// An HMIS indicator's presentation: its display format and, optionally, a
// conditional-formatting rule (cutoffs in STORED units, buckets with colour and
// label). A figure whose CF source is `indicator` colours each value
// by its own indicator's rule; null means the indicator is never coloured.
// `direction` is THE direction of the indicator: whether a higher value is
// better or worse, or null when the indicator declares none, which is where
// a new one starts. An indicator with a rule declares one, since a rule's
// bands have a good side, and the rule's own `direction` key is written from
// it on every save (the server overwrites whatever a client posts), so the
// two cannot disagree. `target` is a
// number in STORED units, on a calculated indicator only, like the rule; null
// means none. `expected_low_counts` marks a count whose facility-month
// values are expected to be small, for the adjustment modules; always false
// on a calculated indicator, which is never adjusted.
// `include_in_analysis` on means the extract carries the indicator and m001 and
// m002 adjust it (the analysed set, stated once in
// lib/hmis_indicator_catalog.ts); off means dictionary only: its data is still
// imported and stored, and it is still usable as a member or in an expression.
export type HmisIndicator = {
  indicator_common_id: string;
  indicator_common_label: string;
  definition: HmisIndicatorDefinition;
  include_in_analysis: boolean;
  format_as: IndicatorFormat;
  thresholds: ThresholdsRule | null;
  direction: ThresholdDirection | null;
  target: number | null;
  expected_low_counts: boolean;
  sort_order: number;
};

// The refusal of a rule on an indicator that declares no direction, from the
// save route and, before it posts, the indicator editor.
export const INDICATOR_RULE_NEEDS_DIRECTION: TranslatableString = {
  en:
    'A conditional-formatting rule needs a direction. Set Direction to "Higher is better" or "Lower is better".',
  fr:
    "Une règle de mise en forme conditionnelle a besoin d'une direction. Choisissez « Plus élevé = meilleur » ou « Plus bas = meilleur » pour Direction.",
  pt:
    'Uma regra de formatação condicional precisa de uma direção. Defina Direção como "Mais alto é melhor" ou "Mais baixo é melhor".',
};

// ============================================================================
// Type Definitions
// ============================================================================

export interface DHIS2CategoryOptionCombo {
  id: string;
  name: string;
  displayName?: string;
}

// One data set a data element is collected in; `periodType` is undefined
// when the server omits it.
export type DHIS2DataSetLink = { id: string; periodType: string | undefined };

export interface DHIS2DataElement {
  id: string;
  name: string;
  displayName: string;
  code?: string;
  shortName?: string;
  aggregationType?: string;
  domainType?: string;
  valueType?: string;
  categoryCombo?: {
    id: string;
    name: string;
    isDefault?: boolean;
    categoryOptionCombos?: DHIS2CategoryOptionCombo[];
  };
  dataElementGroups?: Array<{
    id: string;
    name: string;
  }>;
  // The data sets the element is collected in, in data set id order, read
  // from the data-set side and attached by the fetcher. An element in no
  // data set has no period, so the eligibility check refuses it.
  dataSets: DHIS2DataSetLink[];
  created?: string;
  lastUpdated?: string;
}

// What DHIS2 calls a data element or a `UID.COC` operand of it: the
// element's name, joined to the category option combo's name for an
// operand. An operand whose combo the element does not list keeps the
// combo's UID in place of a name. One rule for the picker's rows and for
// the DHIS2 label the server stores.
export function dhis2ElementName(
  element: Pick<DHIS2DataElement, "name" | "categoryCombo">,
  dataId: string,
): string {
  const cocId = dataId.split(".")[1];
  if (cocId === undefined) return element.name;
  const coc = element.categoryCombo?.categoryOptionCombos?.find((c) =>
    c.id === cocId
  );
  return `${element.name} - ${
    coc === undefined ? cocId : coc.displayName || coc.name
  }`;
}

export interface DHIS2Indicator {
  id: string;
  name: string;
  displayName: string;
  code?: string;
  shortName?: string;
  numerator?: string;
  denominator?: string;
  annualized?: boolean;
  indicatorType?: {
    id: string;
    name: string;
    factor: number;
  };
  indicatorGroups?: Array<{
    id: string;
    name: string;
  }>;
  created?: string;
  lastUpdated?: string;
}

// ============================================================================
// Element eligibility and indicator decomposition
// ============================================================================

// Why an element id (a data element UID or a `UID.COC` operand) cannot fill
// a DHIS2 element indicator: the element must be an additive monthly count
// by DHIS2's own metadata, and an operand's combo must be one the element
// lists and not its default one, which names the bare element's series.
// `value` is what the metadata said for the three metadata refusals,
// undefined when the field was absent (a period type is absent when the
// element is in no data set); the combo for `combo_not_found`; the bare
// element id for `default_combo`. `element_not_found` is an id the server
// has no data element for, whether it never did or no longer does;
// `formula` is a bare UID the server has as a DHIS2 formula (what DHIS2
// calls an indicator), which is never imported as values.
export type Dhis2ElementRefusal =
  | { kind: "aggregation_type"; value: string | undefined }
  | { kind: "value_type"; value: string | undefined }
  | { kind: "period_type"; value: string | undefined }
  | { kind: "element_not_found" }
  | { kind: "formula" }
  | { kind: "combo_not_found"; value: string }
  | { kind: "default_combo"; value: string };

export type Dhis2ElementVerdict =
  | { accepted: true }
  | { accepted: false; refusal: Dhis2ElementRefusal };

export type Dhis2DataElementSearchItem = DHIS2DataElement & {
  verdict: Dhis2ElementVerdict;
};

// Which side of a DHIS2 indicator's formula an operand is on. An operand the
// numerator and the denominator share is `both`.
export type Dhis2OperandSide = "numerator" | "denominator" | "both";

export function mergeDhis2OperandSides(
  a: Dhis2OperandSide,
  b: Dhis2OperandSide,
): Dhis2OperandSide {
  return a === b ? a : "both";
}

// One `#{uid}` or `#{uid.coc}` term of a DHIS2 indicator formula. `data_id`
// is the term's id as a DHIS2 element's data id (`uid` or `uid.coc`), which
// is also the identifier the decomposed expression names it by. `side` is
// where the formula uses it, so a refusal can name the part at fault by its
// role.
export type Dhis2ParsedOperand = {
  data_id: string;
  data_element_id: string;
  category_option_combo_id?: string;
  side: Dhis2OperandSide;
};

// Why an indicator formula is outside the whitelist. `term` is the offending
// text where there is one (a syntax refusal carries the token it stopped at).
export type Dhis2IndicatorParseRefusal =
  | { kind: "factor"; value: number | undefined }
  | { kind: "empty"; side: "numerator" | "denominator" }
  | { kind: "term"; side: "numerator" | "denominator"; term: string }
  | { kind: "syntax"; side: "numerator" | "denominator"; term: string }
  | { kind: "no_operands" }
  | { kind: "too_many_operands"; count: number; max: number };

// A parsed DHIS2 indicator: its operands, the calculated's expression in the
// app's own grammar with each operand written as `[data_id]` (the naming
// step renames those identifiers to the indicator ids it creates), and the
// display format its factor maps to. `note` is set when the factor is 1000,
// which has no format of its own: the expression carries `* 1000` and the
// calculated is formatted as a number.
export type Dhis2IndicatorParse =
  | {
    accepted: true;
    operands: Dhis2ParsedOperand[];
    expression: string;
    format_as: IndicatorFormat;
    note?: TranslatableString;
  }
  | { accepted: false; refusal: Dhis2IndicatorParseRefusal };

// `label` is what DHIS2 calls the operand (`dhis2ElementName`), the operand's
// own data id when the element is not on the server.
export type Dhis2DecompositionOperand = Dhis2ParsedOperand & {
  verdict: Dhis2ElementVerdict;
  label: string;
};

// The parse plus each operand's eligibility verdict, checked through its
// element on the live server, and whether DHIS2 annualizes the indicator,
// which the formula does not say. A caller reads the whole-indicator answer
// off the parse, the operands and `annualized` together.
export type Dhis2IndicatorDecomposition = {
  parse: Dhis2IndicatorParse;
  operands: Dhis2DecompositionOperand[];
  annualized: boolean;
};

export type Dhis2IndicatorSearchItem = DHIS2Indicator & {
  decomposition: Dhis2IndicatorDecomposition;
};

export function describeDhis2ElementRefusal(
  refusal: Dhis2ElementRefusal,
): TranslatableString {
  switch (refusal.kind) {
    case "aggregation_type":
      return {
        en: `its aggregation type is ${refusal.value ?? "not set"}, not SUM`,
        fr: `son type d'agrégation est ${
          refusal.value ?? "non défini"
        }, pas SUM`,
        pt: `o seu tipo de agregação é ${
          refusal.value ?? "não definido"
        }, não SUM`,
      };
    case "value_type":
      return {
        en: `its value type is ${refusal.value ?? "not set"}, not a count`,
        fr: `son type de valeur est ${
          refusal.value ?? "non défini"
        }, pas un dénombrement`,
        pt: `o seu tipo de valor é ${
          refusal.value ?? "não definido"
        }, não uma contagem`,
      };
    case "period_type":
      return refusal.value === undefined
        ? {
          en: "it is in no data set, so it has no period type",
          fr:
            "il n'appartient à aucun ensemble de données et n'a donc pas de type de période",
          pt:
            "não pertence a nenhum conjunto de dados, pelo que não tem tipo de período",
        }
        : {
          en: `its data sets are ${refusal.value}; none is monthly`,
          fr:
            `ses ensembles de données sont ${refusal.value} ; aucun n'est mensuel`,
          pt:
            `os seus conjuntos de dados são ${refusal.value}; nenhum é mensal`,
        };
    case "element_not_found":
      return {
        en: "its data element is not on the DHIS2 server",
        fr: "son élément de données n'est pas sur le serveur DHIS2",
        pt: "o seu elemento de dados não está no servidor DHIS2",
      };
    case "formula":
      return {
        en:
          "DHIS2 has it as a DHIS2 formula (what DHIS2 calls an indicator), not as a data element",
        fr:
          "DHIS2 l'a comme formule DHIS2 (ce que DHIS2 appelle un indicateur), pas comme élément de données",
        pt:
          "o DHIS2 tem-no como fórmula DHIS2 (o que o DHIS2 chama indicador), não como elemento de dados",
      };
    case "combo_not_found":
      return {
        en: `its data element has no category option combo ${refusal.value}`,
        fr:
          `son élément de données n'a pas de combinaison d'options de catégorie ${refusal.value}`,
        pt:
          `o seu elemento de dados não tem a combinação de opções de categoria ${refusal.value}`,
      };
    case "default_combo":
      return {
        en:
          `its combo is the data element's default one, which names the same series as the bare id ${refusal.value}; use that id`,
        fr:
          `sa combinaison est celle par défaut de l'élément de données, qui nomme la même série que l'identifiant seul ${refusal.value} ; utilisez cet identifiant`,
        pt:
          `a sua combinação é a predefinida do elemento de dados, que nomeia a mesma série que o ID simples ${refusal.value}; use esse ID`,
      };
  }
}

// The one message for an element id refused at a save: the DB layer's typed
// ids and the DHIS2 select form's elements and operands share it.
export function describeDhis2IdRefusal(
  dataId: string,
  refusal: Dhis2ElementRefusal,
): TranslatableString {
  const text = describeDhis2ElementRefusal(refusal);
  return {
    en: `DHIS2 id "${dataId}" cannot be imported: ${text.en}`,
    fr: `L'identifiant DHIS2 "${dataId}" ne peut pas être importé : ${text.fr}`,
    pt: `O ID DHIS2 "${dataId}" não pode ser importado: ${text.pt}`,
  };
}

export function describeDhis2ParseRefusal(
  refusal: Dhis2IndicatorParseRefusal,
): TranslatableString {
  const side = (s: "numerator" | "denominator") =>
    s === "numerator"
      ? { en: "numerator", fr: "numérateur", pt: "numerador" }
      : { en: "denominator", fr: "dénominateur", pt: "denominador" };
  switch (refusal.kind) {
    case "factor":
      return {
        en: `its factor is ${
          refusal.value ?? "not set"
        }; only 1, 100, 1000 and 10000 are supported`,
        fr: `son facteur est ${
          refusal.value ?? "non défini"
        } ; seuls 1, 100, 1000 et 10000 sont pris en charge`,
        pt: `o seu fator é ${
          refusal.value ?? "não definido"
        }; apenas 1, 100, 1000 e 10000 são suportados`,
      };
    case "empty":
      return {
        en: `its ${side(refusal.side).en} is empty`,
        fr: `son ${side(refusal.side).fr} est vide`,
        pt: `o seu ${side(refusal.side).pt} está vazio`,
      };
    case "term":
      return {
        en: `its ${
          side(refusal.side).en
        } contains ${refusal.term}, which is outside the supported formula forms`,
        fr: `son ${
          side(refusal.side).fr
        } contient ${refusal.term}, qui n'est pas une forme de formule prise en charge`,
        pt: `o seu ${
          side(refusal.side).pt
        } contém ${refusal.term}, que está fora das formas de fórmula suportadas`,
      };
    case "syntax":
      return {
        en: `its ${side(refusal.side).en} could not be read at ${refusal.term}`,
        fr: `son ${side(refusal.side).fr} n'a pas pu être lu à ${refusal.term}`,
        pt: `o seu ${
          side(refusal.side).pt
        } não pôde ser lido em ${refusal.term}`,
      };
    case "no_operands":
      return {
        en: "it names no data element, so it is a constant",
        fr: "il ne nomme aucun élément de données, c'est donc une constante",
        pt: "não nomeia nenhum elemento de dados, pelo que é uma constante",
      };
    case "too_many_operands":
      return {
        en:
          `it has ${refusal.count} distinct operands; at most ${refusal.max} are supported`,
        fr:
          `il a ${refusal.count} opérandes distincts ; au plus ${refusal.max} sont pris en charge`,
        pt:
          `tem ${refusal.count} operandos distintos; no máximo ${refusal.max} são suportados`,
      };
  }
}

// ----------------------------------------------------------------------------
// The import sentences: why a DHIS2 row cannot be imported, in the user's
// words. No UID, no DHIS2 metadata field name, no DHIS2 period word. The
// order of the causes lives here, so the picker asks rather than decides,
// and `undefined` means there is nothing to refuse.
// ----------------------------------------------------------------------------

// A sentence is composed from its parts in every language, so each part
// spells every language out where `TranslatableString` leaves Portuguese
// optional.
type EveryLanguage = Record<Language, string>;

// An operand on both sides of the formula is named as the numerator's: it is
// the count the user would import on its own.
function operandRoleWord(side: Dhis2OperandSide): EveryLanguage {
  return side === "denominator"
    ? { en: "denominator", fr: "dénominateur", pt: "denominador" }
    : { en: "numerator", fr: "numérateur", pt: "numerador" };
}

function isNotAMonthlyCount(refusal: Dhis2ElementRefusal): boolean {
  return refusal.kind === "aggregation_type" ||
    refusal.kind === "value_type" ||
    refusal.kind === "period_type";
}

function notAMonthlyCountCause(
  side: Dhis2OperandSide,
  label: string,
): EveryLanguage {
  const role = operandRoleWord(side);
  return {
    en:
      `its ${role.en}, "${label}", is not a monthly count, and the platform only imports monthly counts from DHIS2.`,
    fr:
      `son ${role.fr}, "${label}", n'est pas un dénombrement mensuel, et la plateforme n'importe que des dénombrements mensuels depuis DHIS2.`,
    pt:
      `o seu ${role.pt}, "${label}", não é uma contagem mensal, e a plataforma só importa contagens mensais do DHIS2.`,
  };
}

function noLongerExistsCause(
  side: Dhis2OperandSide,
  label: string,
): EveryLanguage {
  const role = operandRoleWord(side);
  return {
    en: `its ${role.en}, "${label}", no longer exists in DHIS2.`,
    fr: `son ${role.fr}, "${label}", n'existe plus dans DHIS2.`,
    pt: `o seu ${role.pt}, "${label}", já não existe no DHIS2.`,
  };
}

function parseImportCause(
  refusal: Dhis2IndicatorParseRefusal,
): EveryLanguage {
  switch (refusal.kind) {
    case "term":
    case "syntax":
      return {
        en:
          "its formula uses DHIS2 functions or constants the platform does not read.",
        fr:
          "sa formule utilise des fonctions ou des constantes DHIS2 que la plateforme ne lit pas.",
        pt:
          "a sua fórmula utiliza funções ou constantes do DHIS2 que a plataforma não lê.",
      };
    case "factor":
      return {
        en: "its factor is not 1, 100, 1000 or 10000.",
        fr: "son facteur n'est pas 1, 100, 1000 ou 10000.",
        pt: "o seu fator não é 1, 100, 1000 ou 10000.",
      };
    case "empty": {
      const role = operandRoleWord(refusal.side);
      return {
        en: `its ${role.en} is empty.`,
        fr: `son ${role.fr} est vide.`,
        pt: `o seu ${role.pt} está vazio.`,
      };
    }
    case "no_operands":
      return {
        en: "its formula names no data element.",
        fr: "sa formule ne nomme aucun élément de données.",
        pt: "a sua fórmula não nomeia nenhum elemento de dados.",
      };
    case "too_many_operands":
      return {
        en: `its formula names more than ${refusal.max} data elements.`,
        fr: `sa formule nomme plus de ${refusal.max} éléments de données.`,
        pt: `a sua fórmula nomeia mais de ${refusal.max} elementos de dados.`,
      };
  }
}

function indicatorImportSentence(
  cause: EveryLanguage,
  hint?: EveryLanguage,
): TranslatableString {
  const tail = (text: string | undefined): string =>
    text === undefined ? "" : ` ${text}`;
  return {
    en: `This indicator cannot be imported: ${cause.en}${tail(hint?.en)}`,
    fr: `Cet indicateur ne peut pas être importé : ${cause.fr}${
      tail(hint?.fr)
    }`,
    pt: `Este indicador não pode ser importado: ${cause.pt}${tail(hint?.pt)}`,
  };
}

// A coverage indicator whose only fault is a denominator that is not a count
// still has a numerator the user can import, so the sentence names it. Only
// a single-operand numerator can be named that way.
function addTheNumeratorInstead(
  operands: Dhis2DecompositionOperand[],
): EveryLanguage | undefined {
  const refusedOutsideTheDenominator = operands.some((o) =>
    !o.verdict.accepted && o.side !== "denominator"
  );
  if (refusedOutsideTheDenominator) return undefined;
  const numerator = operands.filter((o) => o.side !== "denominator");
  if (numerator.length !== 1) return undefined;
  const label = numerator[0].label;
  return {
    en: `Add its numerator, "${label}", as a data element instead.`,
    fr: `Ajoutez plutôt son numérateur, "${label}", comme élément de données.`,
    pt:
      `Adicione em vez disso o seu numerador, "${label}", como elemento de dados.`,
  };
}

export function describeDhis2IndicatorImportRefusal(
  decomposition: Dhis2IndicatorDecomposition,
): TranslatableString | undefined {
  const { parse, operands, annualized } = decomposition;
  const refused = operands.flatMap((o) =>
    o.verdict.accepted ? [] : [{ operand: o, refusal: o.verdict.refusal }]
  );
  const notACount = refused.find((o) => isNotAMonthlyCount(o.refusal));
  if (notACount !== undefined) {
    return indicatorImportSentence(
      notAMonthlyCountCause(notACount.operand.side, notACount.operand.label),
      addTheNumeratorInstead(operands),
    );
  }
  if (annualized) {
    return indicatorImportSentence({
      en:
        "it is annualized: DHIS2 scales each month up to a yearly rate, which the platform does not do.",
      fr:
        "il est annualisé : DHIS2 ramène chaque mois à un taux annuel, ce que la plateforme ne fait pas.",
      pt:
        "é anualizado: o DHIS2 converte cada mês numa taxa anual, o que a plataforma não faz.",
    });
  }
  // `formula` and `default_combo` cannot reach an indicator row:
  // `getDhis2OperandVerdict` never answers `formula`, and the default combos
  // are folded onto the bare element before the operands are judged. They are
  // grouped with the missing operand so the sentence is total.
  const missing = refused[0];
  if (missing !== undefined) {
    return indicatorImportSentence(
      noLongerExistsCause(missing.operand.side, missing.operand.label),
    );
  }
  if (!parse.accepted) {
    return indicatorImportSentence(parseImportCause(parse.refusal));
  }
  return undefined;
}

// One sentence whichever eligibility rule refused the element: its
// aggregation type, its value type and its data sets' period are the same
// fact to the person importing it.
export function describeDhis2ElementImportRefusal(
  verdict: Dhis2ElementVerdict,
): TranslatableString | undefined {
  if (verdict.accepted) return undefined;
  return {
    en:
      "This data element cannot be imported: it is not a monthly count, and the platform only imports monthly counts from DHIS2.",
    fr:
      "Cet élément de données ne peut pas être importé : il n'est pas un dénombrement mensuel, et la plateforme n'importe que des dénombrements mensuels depuis DHIS2.",
    pt:
      "Este elemento de dados não pode ser importado: não é uma contagem mensal, e a plataforma só importa contagens mensais do DHIS2.",
  };
}

// ============================================================================
// The naming step
// ============================================================================

// A DHIS2 element or operand the naming step imports: it becomes a new DHIS2
// element under `indicator_id` carrying `data_id`. An existing id is refused. A
// data id some indicator already holds creates nothing.
export type IndicatorNamingElement = {
  data_id: string;
  indicator_id: string;
  label: string;
};

// A calculated indicator authored over candidate elements: its expression names
// each element by `[data_id]`, and the transaction rewrites every identifier
// to the indicator that element lands in.
export type IndicatorNamingCalculated = {
  indicator_id: string;
  label: string;
  expression: string;
  format_as: IndicatorFormat;
};

export type IndicatorNamingInput = {
  elements: IndicatorNamingElement[];
  calculated: IndicatorNamingCalculated[];
};

// ============================================================================
// Indicator Metadata (for presentation objects)
// ============================================================================

// How an indicator's values are written. Wider than a metric's own `formatAs`,
// whose value branch is percent/number (the third value, "indicator", DEFERS to
// this type rather than naming a format): a rate is only ever an
// indicator-level fact.
export type IndicatorFormat = "percent" | "number" | "rate_per_10k";

export type IndicatorMetadata = {
  id: string;
  label: string;
  format_as?: IndicatorFormat;
  // The indicator's own CF rule (HMIS indicators only). The `indicator` CF
  // source resolves it per value through EffectiveIndicatorFacts.ruleForValue.
  thresholds?: ThresholdsRule;
  // Whether a higher value is better or worse; absent when the indicator
  // declares none. Only HMIS indicators declare one today; any family may.
  direction?: ThresholdDirection;
  // A target value in STORED units (a fraction for a percent); absent when
  // none is set. Declared by HMIS calculated indicators today.
  target?: number;
  // The HFA/ICEH category carrier; an HMIS indicator never sets it.
  group_label?: string;
  sort_order?: number;
  // Expression evaluation, stamped for HMIS dictionaries only. `expression` is
  // the FLATTENED formula: every identifier in it is a count indicator id or a
  // population type id, and `slot_map` says which ingredient column of an
  // indicator_values row carries that ingredient's sum. A count's expression is
  // its own single slot. Absent on every other family's catalog entries, and on
  // a count the extract has no rows for.
  type?: PackageIndicatorType;
  expression?: string;
  slot_map?: Record<string, string>;
};

// What a figure needs in order to DISPLAY an indicator. The evaluation fields
// are generation facts the server computes values with; they never travel to a
// client and are never frozen into a stored figure snapshot, so the wire type
// omits them and the compiler enforces the projection.
export type IndicatorMetadataDisplay = Omit<
  IndicatorMetadata,
  "type" | "expression" | "slot_map"
>;

export function toIndicatorMetadataDisplay(
  metadata: IndicatorMetadata[],
): IndicatorMetadataDisplay[] {
  return metadata.map(({ type: _t, expression: _e, slot_map: _s, ...rest }) =>
    rest
  );
}

export function indicatorMetadataToLabelMap(
  metadata: IndicatorMetadataDisplay[],
): Record<string, string> {
  const map: Record<string, string> = {};
  for (const m of metadata) {
    map[m.id] = capitalizeFirstLetter(m.label);
  }
  return map;
}
