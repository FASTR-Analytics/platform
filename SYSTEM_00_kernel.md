---
system: "00"
name: Kernel (read but don't own)
globs:
  - lib/consts.ts
  - lib/mod.ts
  - lib/types/instance.ts
  - lib/types/mod.ts
  - lib/utils.ts
  - server/exposed_env_vars.ts
docs_absorbed:
---

# S00: Kernel (read but don't own)

Files every system depends on and none owns: the lib mega-barrel, the multi-domain grab-bags, and the env nexus. S00 exists so these six have a custodian in the lint without pretending they form a subsystem: there is no kernel behavior to document, only shared surface. **Review them only alongside the consuming system; any change needs a cross-system check** (SYSTEMS.md §4.2). Written fresh from code (first review cycle, review-only, no DOC_* absorbed).

## The six files

**`lib/mod.ts`** is the barrel behind the bare `"lib"` specifier, which both tiers resolve to this file (`deno.json` `imports` for the server; `client/tsconfig.json` `paths` via the `vite-tsconfig-paths` plugin for the client. Note that `"lib"` is NOT in `vite.config.ts`'s manual alias list). ~479 files import it (120 server, 359 client). 24 `export *` lines re-exporting the whole `lib/` surface, including `types/mod.ts` and `api-routes/mod.ts`. Because everything the barrel reaches is compiled into **both** tiers, anything imported here from panther must exist in both panther barrels (`mod.deno.ts` and `mod.ui.ts`): the `_000_utils` level only (CLAUDE.md "Importing panther").

**`lib/types/mod.ts`** is the types barrel: ~48 re-exported modules. Almost every module it re-exports has a single owning system (the manifests claim them individually); the barrel itself is just wiring. One deliberate exception: `_module_definition_github.ts` re-exports named symbols only, not `export *`.

**`lib/types/instance.ts`** is the one genuinely multi-domain types file. It holds, side by side: the `APIResponse` envelope types + `throwIfErrWithData`/`throwIfErrNoData` asserts (S1's contract, defined here); `InstanceMeta`/`InstanceDetail` and the instance-config zod schemas: admin-area labels and the per-family `structureSchemaSchema` / `structureColumnsSchema` with `getEnabledOptionalFacilityColumns`, `structureColumnsFromSchema` + `hashStructureSchema` (S5's config surface); the user-log, rename and token types (S18/S17); generic table-column and CSV-import wizard types for S5/S6 (`CsvDetails`, `Mappings`, `Conflicts`); and the `ItemsHolder*` payload types, including `ItemsHolderPresentationObject` whose `runId` + `scopeToken` are the cache identity (S9) and the figure's provenance (S10).

**`lib/consts.ts`** is the constants grab-bag: `COUNTRY_ISO3_TO_LABEL` + `getCountryLabel` (all tiers); `DEFAULT_ANTHROPIC_MODEL` (S13); `MAX_CONTENT_BLOCKS` + slide word-count targets (S13 AI layout); `FIGURE_EXPORT_WIDTH_PX`, `PAGE_ASPECT`/`PAGE_WIDTH_DU`/`PAGE_HEIGHT_DU`, the single source of slide/page geometry every render and export surface reads (S10/S12); the `TEXT_SIZE_KEYS`/`TEXT_SIZE_REL` semantic text-size scale (S12: stored keys are stable, retune by editing the numbers, no migration); `_DATASET_LIMIT` (server-only, two route files).

**`lib/utils.ts`** holds: `withReplicant` (REPLICANT/RÉPLICANT title substitution, S9/S10 display); `csvCell`, the one CSV cell quoter (S13's metric data, S5's population template, S8's run inputs); the raw CSV header encoding and lookups (`encodeRawCsvHeader`, `decodeRawCsvHeader`, the `findEncodedCsvHeader` family, S6); the HFA core column names and `hfaCorrectionColumnName` (S6/S5); `normaliseEmail` and `EMAIL_REGEX` (S18); `parseJsonOrUndefined`/`parseJsonOrThrow` (everywhere).

**`server/exposed_env_vars.ts`** is the env nexus: every environment variable is read once here into a `_`-prefixed export, and nothing else may call `Deno.env.get` (zero raw call sites remain outside this file; keep it that way). ~55 server files import it. Required vars fail fast at import time with a named error; optional ones default. The domains it carries: instance identity/language/ calendar, runs + assets paths (S8/S4), Postgres coords (S2), Valkey URL + client origins + port (S3/S1), Anthropic + token limits (S13), SendGrid/status/central-server secrets (S15), DHIS2 tuning + credentials-encryption key (S6/S7), auth flags (S1/S18), deploy metadata, module file-name constants and the four staging-table names (S6/S8). Two import-time **side effects**: `setLanguage(_INSTANCE_LANGUAGE)` (panther's module-level language state) and `setCalendar(_INSTANCE_CALENDAR)` (lib's calendar state in `lib/translate/t-func.ts`). Importing any constant from this file silently configures translation and calendar for the process.

## Contract

Nothing may be added here that has a single owning system. New constants/ types belong in that system's files; the kernel only accumulates what is genuinely cross-system. `Deno.env.get` outside `exposed_env_vars.ts` is banned (enforcement item 11). Panther reaches the app only through the two barrels via the `@timroberton/panther` / `"panther"` specifiers, never deep paths. Anything `lib/mod.ts` re-exports must stay both-tier-safe.

## Open items

- **Decoupling: split `server/exposed_env_vars.ts`.** A 42-importer nexus carrying five systems' constants plus import-time `setLanguage`/`setCalendar` side effects. Per-domain constant modules + an explicit init call, so importing a staging-table name doesn't silently configure the calendar.
- **Presence-based boolean env vars.** `_IS_PRODUCTION`, `_OPEN_ACCESS`, and `_BYPASS_AUTH` use `!!Deno.env.get(...)`. Any non-empty value is true, so `OPEN_ACCESS=false` in an env file ENABLES open access. Parse the value (`=== "true"`) or fail on unexpected values.
- **Decoupling: a deep panther import bypasses the `mod.ui.ts` barrel.** `slide_deck/slide_list.tsx` reaches into `panther/_303_components/form_inputs/solid_sortablejs_vendored.tsx`. Route it through the barrel.
- **Dead code (zero importers):** `_IMAGE_DIMENSIONS` in `lib/consts.ts`.
- **Cruft in `lib/types/instance.ts`:** the commented-out `ItemsHolderDatasetAA2sAndIndicators` block.
- **Line 20 says `lib/` takes panther's `_000_utils` level only, and cites a CLAUDE.md section that does not exist.** `lib/` imports from `_006_page_presets`, `_007_figure_core`, `_008_layouter`, `_011_figure_renderer`, `_100_csv`, `_105_markdown`, `_110_ai_types`, `_112_ai_tool_core` and `_150_figure_schema`, each exported by both barrels, as the Contract's "both-tier-safe" asks. The rule is CLAUDE.md "Boundaries", whose wording ("the shared `_000_utils`-level exports that exist in both entry files") line 20 follows. Edit: line 20's clause after the colon becomes "a module both barrels export: never `_115_clerk_identity` or a `_2xx` module, which only `mod.deno.ts` exports, nor a `_3xx` module, which only `mod.ui.ts` exports (CLAUDE.md "Boundaries")".
