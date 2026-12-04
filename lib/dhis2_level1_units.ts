import type { Dhis2Level1Units } from "./types/dataset_hmis_import.ts";
import type { Dhis2OrgUnitName } from "./types/dhis2.ts";
import { labelWithId } from "./utils.ts";

export function dhis2OrgUnitsLabel(units: Dhis2OrgUnitName[]): string {
  return units.map((u) => labelWithId(u.name || u.id, u.id)).join(", ");
}

export function pulledAndLeftOut(
  level1Units: Dhis2Level1Units | undefined,
): level1Units is Dhis2Level1Units {
  return level1Units !== undefined && level1Units.pullRoots.length > 0 &&
    level1Units.leftOut.length > 0;
}
