import { getTruncatedString } from "@timroberton/panther";
import { getReplicateByProp } from "./get_disaggregator_display_prop.ts";
import { formatReplicantLabelForDisplay } from "./format_nigeria_admin_label.ts";
import {
  type AdminAreaLevel,
  type Dhis2Level1Units,
  type Dhis2OrgUnitName,
  type DisaggregationOption,
  isIndicatorDisaggregationOption,
  type PresentationObjectConfig,
} from "./types/mod.ts";

export function withReplicant(
  str: string,
  config: PresentationObjectConfig,
  indicatorLabelReplacements: Record<string, string>,
  countryIso3?: string,
): string {
  const replicateBy = getReplicateByProp(config);
  if (config && !replicateBy) {
    return str;
  }
  if (config.d.selectedReplicantValue === undefined) {
    return str
      .replaceAll("REPLICANT", "Unselected")
      .replaceAll("RÉPLICANT", "Unselected");
  }
  const replicantLabel = formatReplicantLabelForDisplay(
    indicatorLabelReplacements[config.d.selectedReplicantValue] ??
      config.d.selectedReplicantValue,
    replicateBy,
    countryIso3,
  );
  return str
    .replaceAll("REPLICANT", replicantLabel)
    .replaceAll("RÉPLICANT", replicantLabel);
}

export function labelWithId(label: string, id: string): string {
  return label === id ? id : `${label} (${id})`;
}

export function dhis2OrgUnitsLabel(units: Dhis2OrgUnitName[]): string {
  return units.map((u) => labelWithId(u.name || u.id, u.id)).join(", ");
}

export function pulledAndLeftOut(
  level1Units: Dhis2Level1Units | undefined,
): level1Units is Dhis2Level1Units {
  return level1Units !== undefined && level1Units.pullRoots.length > 0 &&
    level1Units.leftOut.length > 0;
}

// An indicator's option label carries its id, because panther's option
// search matches the label only and an indicator is searched by its id too.
export function dimensionValueSelectLabel(
  disOpt: DisaggregationOption,
  id: string,
  label: string,
): string {
  return isIndicatorDisaggregationOption(disOpt)
    ? labelWithId(label, id)
    : label;
}

export function csvCell(text: string): string {
  return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export function encodeRawCsvHeader(
  i_colHeader: number,
  colHeader: string,
): string {
  return `Col ${i_colHeader + 1}: ${colHeader}`;
}

export function decodeRawCsvHeader(encodedColHeader: string): string {
  return encodedColHeader.replace(/^Col \d+: /, "");
}

export const HFA_CORE_WEIGHT_COLUMN = "wgt";
export const HFA_CORE_STRATUM_COLUMN = "stratum";

// The facility id column defaults to the first of these that holds a value:
// the generic form has no id_fac_txt, and some rounds leave it blank.
export const HFA_CORE_FACILITY_ID_COLUMNS = ["id_fac_txt", "id_fac"];

// Questionnaire variables that identify the facility or the interview rather
// than answer a question, so no indicator is expected to use them.
export const HFA_STRUCTURAL_VARIABLE_IDS: ReadonlySet<string> = new Set([
  "id_admin1",
  "id_admin1_corrected",
  "id_fac_type",
  "id_resp_consent",
  "result",
]);

// The questionnaire's names for the facility columns, matched ignoring case.
// Level 1 is the country and never a column, so level 2 is the form's admin 1.
// Ownership has no core name.
export const HFA_CORE_ADMIN_AREA_COLUMNS: Record<AdminAreaLevel, string> = {
  2: "id_admin1_name",
  3: "id_admin2_name",
  4: "id_admin3_name",
};
// The questionnaire's name for a column's correction: id_admin1_name has
// id_admin1_corrected, id_fac_type has id_fac_type_corrected.
export function hfaCorrectionColumnName(rawColHeader: string): string {
  return `${rawColHeader.replace(/_(name|txt)$/i, "")}_corrected`;
}

export function findEncodedCsvHeader(
  rawColHeaders: string[],
  colHeader: string,
): string {
  const i_colHeader = rawColHeaders.indexOf(colHeader);
  return i_colHeader === -1 ? "" : encodeRawCsvHeader(i_colHeader, colHeader);
}

export function findEncodedCsvHeaderIgnoringCase(
  rawColHeaders: string[],
  colHeader: string,
): string {
  const lower = colHeader.toLowerCase();
  const i_colHeader = rawColHeaders.findIndex((h) => h.toLowerCase() === lower);
  return i_colHeader === -1
    ? ""
    : encodeRawCsvHeader(i_colHeader, rawColHeaders[i_colHeader]);
}

// The first candidate that is a header of the file holding a non-blank value
// in some row, as its encoded header, or "" when none does.
export function findFirstEncodedCsvHeaderWithValues(
  rawColHeaders: string[],
  candidates: string[],
  encodedHeadersWithValues: string[],
): string {
  const withValues = new Set(encodedHeadersWithValues);
  for (const candidate of candidates) {
    for (let i = 0; i < rawColHeaders.length; i++) {
      const encoded = encodeRawCsvHeader(i, rawColHeaders[i]);
      if (rawColHeaders[i] === candidate && withValues.has(encoded)) {
        return encoded;
      }
    }
  }
  return "";
}

// users.email is the primary key and the login claim, so every write and
// every lookup by a claim goes through this, or one person becomes two rows.
export function normaliseEmail(email: string): string {
  return email.trim().toLowerCase();
}

export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// GitHub's contents API (in 60-character lines) and tus Upload-Metadata both
// send base64 of UTF-8 bytes; atob alone yields one char per byte, so every
// non-ASCII character arrives garbled unless the bytes are decoded as UTF-8.
export function decodeBase64Utf8(content: string): string {
  return new TextDecoder().decode(
    Uint8Array.from(atob(content), (c) => c.charCodeAt(0)),
  );
}

export function parseJsonOrUndefined<T>(
  str: string | null | undefined,
): T | undefined {
  if (!str) {
    return undefined;
  }
  try {
    return JSON.parse(str) as T;
  } catch {
    return undefined;
  }
}

export function parseJsonOrThrow<T>(str: string): T {
  try {
    return JSON.parse(str) as T;
  } catch {
    throw new Error("Could not parse JSON: " + getTruncatedString(str, 200));
  }
}
