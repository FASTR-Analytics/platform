// HFA indicator code: the per-facility expression an analyst writes for each
// round, in the platform's expression language (lib/indicator_expression).
// Single source for what HFA code may say, used by BOTH the client editor and
// the server generator, so the editor's green/red status and the run-time
// checks can never disagree. Pure functions only: this compiles into Deno and
// Vite.

import {
  BARE_IDENTIFIER_PATTERN,
  collectIdentifiers,
  EXPRESSION_FUNCTION_NAMES,
  EXPRESSION_KEYWORDS,
  type ExpressionNode,
  ExpressionSyntaxError,
  type ExpressionSyntaxErrorKind,
  lowercaseIdentifiers,
  parseIndicatorExpression,
} from "./indicator_expression/mod.ts";
import type { TranslatableString } from "./translate/types.ts";
import { sha256Hex } from "./_sha256_hex.ts";
import {
  createSnippetAnalyser,
  findHfaDependencyCycles,
} from "./hfa_indicator_dependencies.ts";
import type {
  HfaDictionaryForValidation,
  HfaIndicatorCode,
  HfaIndicatorFields,
  HfaIndicatorVariantCode,
  HfaTaxonomyKind,
} from "./types/mod.ts";

// Shape rule for an *authored HFA indicator* id (`HfaIndicator.indicatorId`):
// a lowercase letter, then lowercase letters/digits/underscores, max 64 chars,
// so that HFA code, which lowercases every name, can name it. This is
// deliberately NOT the rule for survey/dataset variable ids: those are
// external (from the XLSForm) and legitimately broader (e.g. hyphenated
// sentinel expansions like `sup_05e_-99`). A valid indicator id must also not
// be reserved: see `isReservedHfaId`.
export const HFA_INDICATOR_ID_REGEX = /^[a-z][a-z0-9_]{0,63}$/;

// The app assigns indicator ids; nobody types one. `takenIds` is every id the
// new one must not equal: stored indicator ids, ids already assigned in the
// same batch, and survey variable ids (an indicator id is spliced into R as a
// bare symbol, so it must not shadow a dataset column).
export function nextHfaIndicatorId(takenIds: Iterable<string>): string {
  const taken = new Set(takenIds);
  let n = 0;
  for (const id of taken) {
    const m = /^ind(\d+)$/.exec(id);
    if (m) n = Math.max(n, Number(m[1]));
  }
  for (;;) {
    n++;
    const id = `ind${String(n).padStart(3, "0")}`;
    if (!taken.has(id) && !isReservedHfaId(id)) return id;
  }
}

// Shape rule for a variant item id: lowercase letter, then lowercase
// letters/digits/underscores, max 64 chars. Item ids are data values of the
// hfa_variant_item column and the suffix of composed per-item R columns, and
// must be globally unique across ALL HFA id namespaces (indicator ids,
// categories, sub-categories, service-categories, other items): labels
// resolve through one flat id→label map, so a collision silently mislabels.
export const HFA_VARIANT_ITEM_ID_REGEX = /^[a-z][a-z0-9_]{0,63}$/;

export function hfaIdFromLabel(label: string): string {
  return label
    .trim()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[\s-]+/g, "_")
    .replace(/[^a-z0-9_]/g, "");
}

// Each id fits the item id grammar, so one rule serves every kind.
export function nextHfaTaxonomyId(
  label: string,
  kind: HfaTaxonomyKind,
  isFree: (id: string) => boolean,
): string {
  const fromLabel = hfaIdFromLabel(label);
  const stem = /^[a-z]/.test(fromLabel)
    ? fromLabel
    : fromLabel === ""
    ? kind
    : `${kind}_${fromLabel}`;
  const base = stem.slice(0, 56);
  for (let n = 1;; n++) {
    const id = n === 1 ? base : `${base}_${n}`;
    if (isFree(id)) return id;
  }
}

// The generated per-item wide column for (parent indicator, variant item).
// Composition is NOT reversible (indicator ids legally contain `__`), so nothing may
// parse this name back apart: parent/item routing is metadata-driven only.
// Composed names must be unique against {indicator ids} ∪ {survey
// variables} ∪ {other composed names} and must clear `isReservedHfaId`
// (notably its `__status` suffix rule): enforced at authoring time and as a
// generation-time hard error.
export function composeHfaVariantColumnName(
  parentIndicatorId: string,
  itemId: string,
): string {
  return `${parentIndicatorId}__${itemId}`;
}

// The language as the editor's help line and the AI guidance state it.
// `& | !` are accepted as AND OR NOT, and text is written in quotes.
export const HFA_CODE_SYMBOLS = [
  "==",
  "!=",
  "<",
  ">",
  "<=",
  ">=",
  "+",
  "-",
  "*",
  "/",
] as const;
export const HFA_CODE_WORDS = ["AND", "OR", "NOT"] as const;
export const HFA_CODE_LIST_EXAMPLE = "x IN (1, 2)";

// The generator splices every variable and indicator id into R as a bare
// symbol, in the code and in the sentinel bindings around it. So every name
// in the code, lowercased by its parse, must be the language's bare form,
// which R reads as a name (`[Q_1]` is accepted and emitted as `q_1`; a name
// that needs the brackets, such as `[q_-99]`, is not), and must not be one of
// R's reserved words, which R reads as a keyword instead of the column.
export const HFA_CODE_NAME_PATTERN = BARE_IDENTIFIER_PATTERN;
const R_RESERVED_WORDS = new Set([
  "if",
  "else",
  "for",
  "while",
  "repeat",
  "function",
  "break",
  "next",
  "in",
]);

// Column names the M10 script owns. `time_point` / `facility_*` / `admin_area_*`
// are its facility columns, `variable_id` / `value` are what it pivots on, and
// `weight` / `weight_final` carry the sampling weight. A survey variable or
// indicator with one of these names collides at `pivot_wider`, overwrites the
// column via `mutate`, or, at worst, silently shadows it inside the scoped
// bindings the indicator expression is evaluated in, turning every row NA with
// no error. `__status` is the suffix of the generated response-status columns,
// which the script collects by pattern.
//
// Matched case-sensitively: `isReservedHfaId` takes a lowercase id, and these
// columns are lowercase.
const M10_STRUCTURAL_NAMES = new Set([
  "variable_id",
  "value",
  "weight",
  "weight_final",
]);
const M10_STRUCTURAL_PREFIX_REGEX = /^(facility_|admin_area_|time_point)/;

// An id that cannot be used in HFA, neither as an authored indicator id nor as
// a referenceable survey variable, because the code could not name it or the
// module script would misread it:
//   - the language's words (`and`, `or`, `not`, `in`), which parse as
//     operators, and its function names, which parse as calls;
//   - R's reserved words, since the id is spliced into R bare;
//   - the M10 structural column names above.
// It takes a lowercase id, the only form HFA code names, and compares
// case-sensitively, so R's reserved words are its lowercase ones: no
// lowercase id spells `TRUE`, `NA` or `Inf`.
// Applied at BOTH ends: indicator-id validation and survey-data import.
export function isReservedHfaId(id: string): boolean {
  return (EXPRESSION_KEYWORDS as readonly string[]).includes(id) ||
    (EXPRESSION_FUNCTION_NAMES as readonly string[]).includes(id) ||
    R_RESERVED_WORDS.has(id) ||
    M10_STRUCTURAL_NAMES.has(id) ||
    M10_STRUCTURAL_PREFIX_REGEX.test(id) ||
    id.endsWith("__status");
}

export type HfaCodeError =
  | { kind: ExpressionSyntaxErrorKind; at: number; token: string }
  | { kind: "call"; name: string }
  | { kind: "unsupported_name"; name: string }
  | { kind: "text_operand"; text: string };

export type HfaCodeParse =
  | { ok: true; node: ExpressionNode; identifiers: string[] }
  | { ok: false; error: HfaCodeError };

// HFA code as its parse reads it and as every write from a request stores it,
// every name lowercased. A source the tokenizer cannot read is returned as it
// is, so its parse reports the error at its own positions.
export function foldHfaIndicatorCode(source: string): string {
  try {
    return lowercaseIdentifiers(source);
  } catch (e) {
    if (e instanceof ExpressionSyntaxError) return source;
    throw e;
  }
}

// A row of main or variant code with each snippet it gives folded. A snippet
// the row omits stays omitted, since an omitted snippet in a patch is kept.
export function foldHfaCodeSnippets<
  T extends { code?: string | undefined; filterCode?: string | undefined },
>(row: T): T {
  return {
    ...row,
    ...(row.code === undefined ? {} : { code: foldHfaIndicatorCode(row.code) }),
    ...(row.filterCode === undefined
      ? {}
      : { filterCode: foldHfaIndicatorCode(row.filterCode) }),
  };
}

// The indicator as a writer saw it, as a hash: the first 12 hex digits of the
// SHA-256 of every field a write replaces and its main and variant code, with
// a row of blank code counted as no row and a missing filter as an empty one,
// as a write stores them. A write that names it is refused when the stored
// indicator gives another, so it never replaces or verifies a version its
// writer did not see. It hashes the content, not `updated_at`, because a time
// point's carry-forward and its rename change an indicator without moving
// that. It is a short hash so the copilot's reads can print it on every line
// and its update entries can name it.
export function hfaIndicatorBasis(
  indicator: HfaIndicatorFields,
  code: { timePoint: string; code: string; filterCode?: string | undefined }[],
  variantCode: { timePoint: string; itemId: string; code: string }[],
): string {
  const fields: Omit<HfaIndicatorFields, "indicatorId"> = {
    categoryId: indicator.categoryId,
    subCategoryId: indicator.subCategoryId,
    serviceCategoryIds: [...indicator.serviceCategoryIds],
    shortLabel: indicator.shortLabel,
    definition: indicator.definition,
    type: indicator.type,
    aggregation: indicator.aggregation,
    variantGroupId: indicator.variantGroupId,
  };
  const inOrder = (a: string[], b: string[]) => {
    const i = a.findIndex((v, k) => v !== b[k]);
    return i < 0 ? 0 : a[i] < b[i] ? -1 : 1;
  };
  return sha256Hex(JSON.stringify({
    fields,
    code: code
      .filter((c) => c.code.trim() !== "")
      .map((c) => [c.timePoint, c.code, c.filterCode ?? ""])
      .toSorted(inOrder),
    variantCode: variantCode
      .filter((c) => c.code.trim() !== "")
      .map((c) => [c.timePoint, c.itemId, c.code])
      .toSorted(inOrder),
  })).slice(0, 12);
}

// The language, its names lowercased, minus what HFA code cannot use: calls
// (the grammar keeps `abs`, `coalesce`, `nullif` for calculated indicators),
// a name the generator cannot bind, and text anywhere but beside `==`, `!=`,
// `<`, `>`, `<=`, `>=` or in an IN test (R cannot add or negate text).
export function parseHfaIndicatorCode(source: string): HfaCodeParse {
  let node: ExpressionNode;
  try {
    node = parseIndicatorExpression(foldHfaIndicatorCode(source));
  } catch (e) {
    if (!(e instanceof ExpressionSyntaxError)) throw e;
    return { ok: false, error: { kind: e.kind, at: e.at, token: e.token } };
  }
  const refused = findRefusedNode(node, undefined);
  if (refused !== undefined) return { ok: false, error: refused };
  const identifiers = collectIdentifiers(node);
  const unbindable = identifiers.find((id) => !HFA_CODE_NAME_PATTERN.test(id));
  if (unbindable !== undefined) {
    return { ok: false, error: { kind: "unsupported_name", name: unbindable } };
  }
  return { ok: true, node, identifiers };
}

function findRefusedNode(
  node: ExpressionNode,
  parent: ExpressionNode["kind"] | undefined,
): HfaCodeError | undefined {
  const first = (children: ExpressionNode[]) => {
    for (const child of children) {
      const refused = findRefusedNode(child, node.kind);
      if (refused !== undefined) return refused;
    }
    return undefined;
  };
  switch (node.kind) {
    case "number":
    case "identifier":
      return undefined;
    case "string":
      return parent === "compare" || parent === "in"
        ? undefined
        : { kind: "text_operand", text: node.value };
    case "call":
      return { kind: "call", name: node.name };
    case "negate":
    case "not":
      return first([node.operand]);
    case "binary":
    case "compare":
    case "and":
    case "or":
      return first([node.left, node.right]);
    case "in":
      return first([node.operand, ...node.values]);
  }
}

// One stored snippet, as a write route would store it: a round's main code
// or filter, or a round's code for one variant item.
export type HfaCodeRow = {
  indicatorId: string;
  timePoint: string;
  field: "code" | "filterCode" | `variant:${string}`;
  code: string;
};

export function hfaCodeRowLabel(field: HfaCodeRow["field"]): string {
  return field === "code"
    ? "code"
    : field === "filterCode"
    ? "filter code"
    : `variant ${field.slice("variant:".length)}`;
}

// Every row whose code is not blank and does not parse, with the parse error:
// what a write boundary refuses, since such a snippet can never run.
export function unparseableHfaCode(
  rows: HfaCodeRow[],
): (HfaCodeRow & { error: HfaCodeError })[] {
  return rows.flatMap((row) => {
    if (!row.code.trim()) return [];
    const parsed = parseHfaIndicatorCode(row.code);
    return parsed.ok ? [] : [{ ...row, error: parsed.error }];
  });
}

// The identifiers the code names, for guards that only need its references
// (unused variables, deletion warnings). Code that does not parse names
// nothing here; the editor reports it as an error.
export function hfaIndicatorCodeIdentifiers(source: string): string[] {
  const parsed = parseHfaIndicatorCode(source);
  return parsed.ok ? parsed.identifiers : [];
}

// A yes/no condition or a number, read off the root node.
export function hfaCodeResultType(node: ExpressionNode): "boolean" | "numeric" {
  switch (node.kind) {
    case "compare":
    case "and":
    case "or":
    case "not":
    case "in":
      return "boolean";
    default:
      return "numeric";
  }
}

export function describeHfaCodeError(error: HfaCodeError): TranslatableString {
  switch (error.kind) {
    case "call":
    case "unknown_function":
    case "uncalled_function":
    case "arity": {
      const name = "name" in error ? error.name : error.token;
      return {
        en:
          `'${name}' is a function, and functions are not part of indicator code`,
        fr:
          `« ${name} » est une fonction, et les fonctions ne font pas partie du code des indicateurs`,
        pt:
          `'${name}' é uma função, e as funções não fazem parte do código dos indicadores`,
      };
    }
    case "unsupported_name":
      return {
        en:
          `'${error.name}' cannot be used in indicator code: a name must start with a letter and hold only letters, digits and underscores`,
        fr:
          `« ${error.name} » ne peut pas être utilisé dans le code des indicateurs : un nom commence par une lettre et ne contient que des lettres, des chiffres et des tirets bas`,
        pt:
          `'${error.name}' não pode ser usado no código dos indicadores: um nome começa por uma letra e contém apenas letras, dígitos e sublinhados`,
      };
    case "text_operand":
      return {
        en:
          `The text "${error.text}" can only be compared, with == != < > <= >= or IN`,
        fr:
          `Le texte « ${error.text} » ne peut qu'être comparé, avec == != < > <= >= ou IN`,
        pt:
          `O texto "${error.text}" só pode ser comparado, com == != < > <= >= ou IN`,
      };
  }
  const position = error.at + 1;
  const token = error.token;
  switch (error.kind) {
    case "empty":
      return {
        en: "The code is empty",
        fr: "Le code est vide",
        pt: "O código está vazio",
      };
    case "unexpected_char":
      return {
        en: `'${token}' at character ${position} is not part of indicator code`,
        fr:
          `« ${token} » au caractère ${position} ne fait pas partie du code des indicateurs`,
        pt:
          `'${token}' no carácter ${position} não faz parte do código dos indicadores`,
      };
    case "unclosed_bracket":
      return {
        en: `The '[' at character ${position} is never closed`,
        fr: `Le « [ » au caractère ${position} n'est jamais fermé`,
        pt: `O '[' no carácter ${position} nunca é fechado`,
      };
    case "empty_bracket":
      return {
        en: `Empty '[]' at character ${position}`,
        fr: `« [] » vide au caractère ${position}`,
        pt: `'[]' vazio no carácter ${position}`,
      };
    case "unclosed_quote":
      return {
        en: `The quote at character ${position} is never closed`,
        fr: `Le guillemet au caractère ${position} n'est jamais fermé`,
        pt: `As aspas no carácter ${position} nunca são fechadas`,
      };
    case "single_equals":
      return {
        en: `Single '=' at character ${position}: write '==' to compare`,
        fr:
          `« = » seul au caractère ${position} : écrivez « == » pour comparer`,
        pt: `'=' isolado no carácter ${position}: escreva '==' para comparar`,
      };
    case "doubled_operator":
      return {
        en: `'${token}' at character ${position}: write '${token[0]}' or ${
          token === "&&" ? "AND" : "OR"
        }`,
        fr: `« ${token} » au caractère ${position} : écrivez « ${
          token[0]
        } » ou ${token === "&&" ? "AND" : "OR"}`,
        pt: `'${token}' no carácter ${position}: escreva '${token[0]}' ou ${
          token === "&&" ? "AND" : "OR"
        }`,
      };
    case "missing_operand":
      return token === ""
        ? {
          en: "The code ends where a value is expected",
          fr: "Le code s'arrête là où une valeur est attendue",
          pt: "O código termina onde se espera um valor",
        }
        : {
          en: `A value is expected at character ${position}, not '${token}'`,
          fr:
            `Une valeur est attendue au caractère ${position}, pas « ${token} »`,
          pt: `Espera-se um valor no carácter ${position}, não '${token}'`,
        };
    case "expected":
      return {
        en: `'${token}' is expected at character ${position}`,
        fr: `« ${token} » est attendu au caractère ${position}`,
        pt: `'${token}' é esperado no carácter ${position}`,
      };
    case "trailing":
      return {
        en: `Unexpected '${token}' at character ${position}`,
        fr: `« ${token} » inattendu au caractère ${position}`,
        pt: `'${token}' inesperado no carácter ${position}`,
      };
  }
}

// The status core: what is wrong with an indicator's code, round by round.
// Every surface that shows status (the manager, the editor, the chat's tools)
// computes it here; the client translates the texts at render.

export type HfaCodeIssueKind =
  | "syntax"
  | "unknown_variable"
  | "filter_without_code"
  | "variant_without_code"
  | "cycle"
  | "result_type";

export type HfaCodeIssue = { kind: HfaCodeIssueKind; text: TranslatableString };

// A result-type mismatch is the one warning; every other kind is an error.
export function isHfaCodeError(kind: HfaCodeIssueKind): boolean {
  return kind !== "result_type";
}

export function validateHfaIndicatorCode(
  code: string,
  availableVariableIds: ReadonlySet<string>,
  otherIndicatorIds: ReadonlySet<string>,
): { issues: HfaCodeIssue[]; referencedIds: string[] } {
  return validateAgainst(
    code,
    hfaRoundVariables(availableVariableIds),
    otherIndicatorIds,
    undefined,
    parseHfaIndicatorCode,
  );
}

// One parse per distinct source: rounds usually share their code, the issues,
// the result type and the cycle graph read the same parse, and the editor
// keeps one cache across keystrokes.
export function createHfaCodeParseCache(): (source: string) => HfaCodeParse {
  const cache = new Map<string, HfaCodeParse>();
  return (source) => {
    const known = cache.get(source);
    if (known !== undefined) return known;
    const parsed = parseHfaIndicatorCode(source);
    cache.set(source, parsed);
    return parsed;
  };
}

// `excludedId` is an indicator id that `indicatorIds` holds but the code may
// not name: an indicator's own id in its main code. Excluding it here saves
// building a copy of the id set per indicator.
function validateAgainst(
  code: string,
  variables: HfaRoundVariables,
  indicatorIds: ReadonlySet<string>,
  excludedId: string | undefined,
  parse: (source: string) => HfaCodeParse,
): { issues: HfaCodeIssue[]; referencedIds: string[] } {
  if (!code.trim()) return { issues: [], referencedIds: [] };
  const parsed = parse(code.trim());
  if (!parsed.ok) {
    return {
      issues: [{ kind: "syntax", text: describeHfaCodeError(parsed.error) }],
      referencedIds: [],
    };
  }
  const isKnown = (id: string) =>
    variables.ids.has(id) || (id !== excludedId && indicatorIds.has(id));
  const issues: HfaCodeIssue[] = [];
  const referencedIds: string[] = [];
  for (const id of parsed.identifiers) {
    if (isKnown(id)) {
      referencedIds.push(id);
      continue;
    }
    issues.push({
      kind: "unknown_variable",
      text: unknownIdText(id, variables.nearest(id)),
    });
  }
  return { issues, referencedIds };
}

function unknownIdText(
  id: string,
  nearest: string | undefined,
): TranslatableString {
  const notFound = {
    en: `Variable '${id}' not found in this time point`,
    fr: `Variable « ${id} » introuvable dans ce point temporel`,
    pt: `Variável '${id}' não encontrada neste ponto temporal`,
  };
  if (nearest === undefined) return notFound;
  return {
    en: `${notFound.en}. Did you mean '${nearest}'?`,
    fr: `${notFound.fr}. Vouliez-vous dire « ${nearest} » ?`,
    pt: `${notFound.pt}. Quis dizer '${nearest}'?`,
  };
}

// A round's variable ids, each unknown id's nearest variable looked up once:
// a family the round lacks is named by many indicators of the set.
type HfaRoundVariables = {
  ids: ReadonlySet<string>;
  nearest: (id: string) => string | undefined;
};

function hfaRoundVariables(ids: ReadonlySet<string>): HfaRoundVariables {
  const nearestById = new Map<string, string | undefined>();
  return {
    ids,
    nearest: (id) => {
      if (!nearestById.has(id)) {
        nearestById.set(id, nearestHfaVariableId(id, ids));
      }
      return nearestById.get(id);
    },
  };
}

const NEAREST_VARIABLE_MAX_DISTANCE = 2;

// The variable a typo most likely meant: the id with the smallest edit
// distance to `id`, if that is at most 2. A tie goes to the first id in
// code-unit order rather than a locale's, so the server and every browser
// name the same one.
export function nearestHfaVariableId(
  id: string,
  variableIds: Iterable<string>,
): string | undefined {
  let nearest: { id: string; distance: number } | undefined;
  for (const candidate of variableIds) {
    const distance = editDistanceWithin(
      id,
      candidate,
      nearest?.distance ?? NEAREST_VARIABLE_MAX_DISTANCE,
    );
    if (distance === undefined) continue;
    if (
      nearest === undefined || distance < nearest.distance ||
      (distance === nearest.distance && candidate < nearest.id)
    ) {
      nearest = { id: candidate, distance };
    }
  }
  return nearest?.id;
}

// Optimal string alignment distance: Levenshtein with a swap of two adjacent
// characters as one edit, since a typo makes it in one slip. Undefined once it
// exceeds `max`. A row's minimum never falls in the rows after it, so the
// first row past `max` ends the search.
function editDistanceWithin(
  a: string,
  b: string,
  max: number,
): number | undefined {
  if (Math.abs(a.length - b.length) > max) return undefined;
  let beforePrevious: number[] = [];
  let previous = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    for (let j = 1; j <= b.length; j++) {
      const swapped = i > 1 && j > 1 && a[i - 1] === b[j - 2] &&
        a[i - 2] === b[j - 1];
      current.push(Math.min(
        previous[j] + 1,
        current[j - 1] + 1,
        previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
        swapped ? beforePrevious[j - 2] + 1 : Infinity,
      ));
    }
    if (Math.min(...current) > max) return undefined;
    beforePrevious = previous;
    previous = current;
  }
  const distance = previous[b.length];
  return distance <= max ? distance : undefined;
}

// Whether the code's result fits the indicator's `type`. Code that does not
// parse has no type; its syntax issue is reported instead.
export function checkHfaCodeResultType(
  code: string,
  type: "binary" | "numeric",
): TranslatableString | undefined {
  return resultTypeText(code, type, parseHfaIndicatorCode);
}

function resultTypeText(
  code: string,
  type: "binary" | "numeric",
  parse: (source: string) => HfaCodeParse,
): TranslatableString | undefined {
  if (!code.trim()) return undefined;
  const parsed = parse(code.trim());
  if (!parsed.ok) return undefined;
  const resultType = hfaCodeResultType(parsed.node);
  if (type === "binary" && resultType === "numeric") {
    return {
      en:
        "The indicator is yes/no (binary) but this code gives a number. Write a condition, such as var == 1",
      fr:
        "L'indicateur est oui/non (binaire) mais ce code donne un nombre. Écrivez une condition, comme var == 1",
      pt:
        "O indicador é sim/não (binário) mas este código dá um número. Escreva uma condição, como var == 1",
    };
  }
  if (type === "numeric" && resultType === "boolean") {
    return {
      en:
        "The indicator is a number (numeric) but this code gives yes/no. For a share of facilities, make the indicator binary",
      fr:
        "L'indicateur est un nombre (numérique) mais ce code donne oui/non. Pour une part des établissements, rendez l'indicateur binaire",
      pt:
        "O indicador é um número (numérico) mas este código dá sim/não. Para uma proporção de estabelecimentos, torne o indicador binário",
    };
  }
  return undefined;
}

export type HfaRoundStatusKind = "none" | "error" | "warning" | "ready";

export type HfaFieldIssue = HfaCodeIssue & {
  field: "code" | "filterCode" | "variantCode";
  itemId?: string;
};

const HFA_FIELD_LABELS: Record<HfaFieldIssue["field"], string> = {
  code: "code",
  filterCode: "filter code",
  variantCode: "variant code",
};

export function describeHfaFieldIssue(i: HfaFieldIssue): string {
  return `${
    i.itemId === undefined ? HFA_FIELD_LABELS[i.field] : `variant ${i.itemId}`
  } (${i.kind}): ${i.text.en}`;
}

export type HfaRoundStatus = {
  timePoint: string;
  status: HfaRoundStatusKind;
  issues: HfaFieldIssue[];
};

export type HfaIndicatorStatus = {
  rounds: HfaRoundStatus[];
  consistent: boolean;
};

// Per indicator, per round of the dictionary. Main and filter code are read
// against the round's variables and the other indicators; variant code may
// also name its own indicator. Variant rows of items outside the indicator's
// group are not its code and are ignored. `only` limits the result to some
// indicators, as the editor needs on every keystroke; cycles are still read
// off the whole graph.
export function hfaIndicatorsStatus(input: {
  indicators: HfaIndicatorFields[];
  code: HfaIndicatorCode[];
  variantCode: HfaIndicatorVariantCode[];
  variantItems: { id: string; groupId: string }[];
  dictionary: HfaDictionaryForValidation;
  only?: ReadonlySet<string>;
  parse?: (source: string) => HfaCodeParse;
}): Map<string, HfaIndicatorStatus> {
  const parse = input.parse ?? createHfaCodeParseCache();
  const allIds = new Set(input.indicators.map((i) => i.indicatorId));
  const codeByIndicator = groupBy(input.code, (c) => c.indicatorId);
  const variantByIndicator = groupBy(input.variantCode, (c) => c.indicatorId);
  const groupByItem = new Map(input.variantItems.map((i) => [i.id, i.groupId]));
  const dictionaryRounds = input.dictionary.timePoints.map((tp) => ({
    timePoint: tp.timePoint,
    variables: hfaRoundVariables(
      new Set(tp.variables.map((v) => v.variableId)),
    ),
  }));
  const cycleByIndicator = new Map<string, TranslatableString>();
  for (
    const cycle of findHfaDependencyCycles(
      input.indicators,
      codeByIndicator,
      createSnippetAnalyser(allIds, new Set(), parse),
    )
  ) {
    const text = cycleText(cycle);
    for (const id of cycle) cycleByIndicator.set(id, text);
  }

  const result = new Map<string, HfaIndicatorStatus>();
  for (const ind of input.indicators) {
    const id = ind.indicatorId;
    if (input.only !== undefined && !input.only.has(id)) continue;
    const code = codeByIndicator.get(id) ?? [];
    const variantCode = (variantByIndicator.get(id) ?? []).filter((c) =>
      ind.variantGroupId !== null &&
      groupByItem.get(c.itemId) === ind.variantGroupId
    );
    const cycle = cycleByIndicator.get(id);
    const rounds = dictionaryRounds.map((
      { timePoint, variables },
    ): HfaRoundStatus => {
      const main = code.find((c) => c.timePoint === timePoint);
      const mainCode = main?.code ?? "";
      const filterCode = main?.filterCode ?? "";
      const hasCode = mainCode.trim() !== "";
      const issues: HfaFieldIssue[] = [];
      const add = (
        field: HfaFieldIssue["field"],
        found: HfaCodeIssue[],
        itemId?: string,
      ) => {
        for (const issue of found) {
          issues.push(
            itemId === undefined
              ? { ...issue, field }
              : { ...issue, field, itemId },
          );
        }
      };
      add(
        "code",
        validateAgainst(mainCode, variables, allIds, id, parse).issues,
      );
      add(
        "filterCode",
        validateAgainst(filterCode, variables, allIds, id, parse).issues,
      );
      if (!hasCode && filterCode.trim() !== "") {
        add("filterCode", [{
          kind: "filter_without_code",
          text: FILTER_WITHOUT_CODE,
        }]);
      }
      if (hasCode && cycle !== undefined) {
        add("code", [{ kind: "cycle", text: cycle }]);
      }
      const resultType = resultTypeText(mainCode, ind.type, parse);
      if (resultType !== undefined) {
        add("code", [{ kind: "result_type", text: resultType }]);
      }
      for (const v of variantCode) {
        if (v.timePoint !== timePoint || !v.code.trim()) continue;
        add(
          "variantCode",
          validateAgainst(v.code, variables, allIds, undefined, parse).issues,
          v.itemId,
        );
        if (!hasCode) {
          add("variantCode", [{
            kind: "variant_without_code",
            text: VARIANT_WITHOUT_CODE,
          }], v.itemId);
        }
      }
      return {
        timePoint,
        status: issues.some((i) => isHfaCodeError(i.kind))
          ? "error"
          : issues.length > 0
          ? "warning"
          : hasCode
          ? "ready"
          : "none",
        issues,
      };
    });
    result.set(id, { rounds, consistent: isHfaCodeConsistent(code) });
  }
  return result;
}

// The non-empty rounds have identical main and filter code once folded and
// trimmed, so rounds whose names differ only in case agree. Variant code is
// not compared.
export function isHfaCodeConsistent(
  code: { code: string; filterCode?: string | undefined }[],
): boolean {
  const keys = code
    .map((c) =>
      `${foldHfaIndicatorCode(c.code).trim()}\u0000${
        foldHfaIndicatorCode(c.filterCode ?? "").trim()
      }`
    )
    .filter((key) => key !== "\u0000");
  return keys.every((key) => key === keys[0]);
}

const FILTER_WITHOUT_CODE: TranslatableString = {
  en: "Filter code requires indicator code for this time point",
  fr: "Le code filtre nécessite un code d'indicateur pour ce point temporel",
  pt: "O código de filtro requer código do indicador para este ponto temporal",
};

const VARIANT_WITHOUT_CODE: TranslatableString = {
  en: "Variant code requires indicator code for this time point",
  fr:
    "Le code de variante nécessite un code d'indicateur pour ce point temporel",
  pt:
    "O código de variante requer código do indicador para este ponto temporal",
};

function cycleText(cycle: string[]): TranslatableString {
  const members = cycle.join(", ");
  return cycle.length === 1
    ? {
      en: "The indicator names itself: a run refuses a cycle",
      fr: "L'indicateur se nomme lui-même : une exécution refuse un cycle",
      pt: "O indicador nomeia-se a si próprio: uma execução recusa um ciclo",
    }
    : {
      en:
        `The indicators ${members} name each other in a cycle: a run refuses a cycle`,
      fr:
        `Les indicateurs ${members} se nomment en cycle : une exécution refuse un cycle`,
      pt:
        `Os indicadores ${members} nomeiam-se em ciclo: uma execução recusa um ciclo`,
    };
}

function groupBy<T>(items: T[], key: (item: T) => string): Map<string, T[]> {
  const out = new Map<string, T[]>();
  for (const item of items) {
    const k = key(item);
    const list = out.get(k);
    if (list === undefined) out.set(k, [item]);
    else list.push(item);
  }
  return out;
}
