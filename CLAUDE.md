# WB FASTR

FASTR Analytics Platform: a Deno/Hono server and SolidJS client that ingests health facility data and runs versioned R analysis modules into immutable results packages. Products (slide decks, reports and saved visualizations, kept in nested folders) render figures from one package each at one scope. One instance per country.

## Formatting: `deno fmt`, the whole repo

`deno fmt` is the one formatter for every file in the repo: `server/`, `lib/`, `client/`, the root scripts, and every `.md`. Its config is the `fmt` block in `deno.json`, which excludes `vendor/`, `client/public/`, `client/package-lock.json` and `report-forge/`, a synced copy whose formatting its own repo owns. `panther/`, a workspace member, takes the `fmt` block of its own `deno.json`, which excludes its `**/*.css` and `_001_font/generated/`. There is no prettier, no editor formatter, and no per-directory style.

- `deno task typecheck` runs `deno fmt --check` first. An unformatted file fails the gate, so run `deno fmt` before you commit.
- Never format with anything else. Prettier or an editor's own formatter produces a shape that `deno fmt --check` rejects.
- A generator emits fmt-clean output: `build_help_buttons.ts` runs `deno fmt` on the file it writes. A new generator does the same.
- The whole tree was reformatted in one commit on 2026-09-30. That commit is listed in `.git-blame-ignore-revs`, so `git blame` skips it once you run `git config blame.ignoreRevsFile .git-blame-ignore-revs` in your clone.

## Read first

- [SYSTEMS.md](SYSTEMS.md) is the map: 18 systems plus a kernel of shared files no system owns. Each system has its own `SYSTEM_NN_*.md` holding verified prose and a lint-enforced file manifest. Read the SYSTEM file for the area you touch before changing it.
- `PROTOCOL_APP_*.md` are recipes, one per task: routes, workers, migrations, AI tool schemas, query-rig cases, client state, UI conventions, help buttons, plans ([PROTOCOL_APP_PLANS.md](PROTOCOL_APP_PLANS.md)), and the verification loop ([PROTOCOL_APP_DEVELOPMENT.md](PROTOCOL_APP_DEVELOPMENT.md)).
- `panther/protocols/` holds the cross-project conventions those build on, including how a plan is written and run ([PROTOCOL_ALL_PLANS.md](panther/protocols/PROTOCOL_ALL_PLANS.md)).
- `PLAN_*.md` files are open work.
- Setup is in [README.md](README.md), tasks in `deno.json`, and every environment variable in `.env.example`.

## Gates

- `deno task typecheck` runs `deno fmt --check`, the server check, the client check, `lint:systems`, `lint:structure`, `lint:text-sizes`, `lint:sql-json`, `lint:plan-citations`, `lint:report-forge` and `lint:copilot-tools`. The systems lint fails if any tracked `.ts` or `.tsx` file under `server/`, `lib/`, or `client/src/` is not claimed by exactly one SYSTEM file's file-pattern (`globs`) manifest. Adding or moving a file means editing a manifest. The structure lint fails if the client tree breaks a rule of `panther/protocols/PROTOCOL_UI_STRUCTURE.md` (names, `mod.ts` entries, scoped `_shared/`, layer direction, reachability, folder cycles). The text-size lint fails on any UI text size outside the rem token scale: an arbitrary `text-[Npx]`, `text-md`, or an inline font-size in px. The plan-citation lint fails on a plan name or a ruling id in code or a standing doc: plans are deleted, so a comment that needs a reason states the reason. The copilot-tools lint builds every chat tool through panther's `createAITool` and fails on one panther refuses, on a client `createAITool` call that takes no contract from `lib/`, and on one that states a contract field itself.
- Migrations use idempotent schema SQL and must pass `./validate_migrations`. A hook in `.claude/settings.json` reminds you when you touch one.
- **Write a new migration file. Do not edit an existing one.** A new numbered file costs nothing, so a fix, an extension or a reshaping of what an earlier migration did goes in a new file, whether or not the earlier one has been deployed. Editing, renaming, splitting or deleting an existing migration file is very rare and needs Tim to say so for that file.
- Query-engine changes must pass `./validate_queries`.
- `./validate_protocols` checks the client against the SolidJS and state protocols. Entries in its baseline file are reviewed and accepted exceptions. Do not rewrite them to clear the list without a ruling.
- Read the code, then prove the change by running it. A ten-line harness settles SQL, gate, and normalisation questions: `deno run --allow-all -c deno.json /tmp/check.ts` with absolute-path imports.
- Tim's own use of the app in dev and production is the browser verification. It is his responsibility and never appears in a plan, a todo, or a "remaining" line. When the automated gates are green, the work is done: delete the plan file in the same commit.

## Boundaries

- `panther/` is a synced copy of an external library. Never edit it here. Fix the source in the panther repo, then re-sync with its `./sync`, which copies the working tree wholesale. Confirm panther typechecks first, and commit app changes before syncing, so the sync diff stays isolated.
- `report-forge/` is a synced copy of Nick's report-forge repo (github.com/NicholasWillmott/report-forge), the same way: never edit it here. Its files are marked `DO NOT EDIT` and `.report-forge-manifest.json` names the source commit. Changes go in the report-forge repo, then its `./sync platform` copies and commits them here. Report a report-forge bug to Nick rather than patching the copy.
- A ticket that needs an upstream change gets a ticket of its own. When the work in hand turns out to need an edit under `panther/` or `report-forge/`, do not make it here: file a linked ticket for the owner through the Tickets MCP connector (panther goes to Tim, report-forge to Nick), mark the ticket you are working on as blocked by it, and say so in your reply. Without the connector in the session, name the upstream change and its owner so a person can file it.
- `lib/` compiles into both the Deno server and the Vite client. It may import from panther only through `@timroberton/panther`, and only from a module both entry files (`mod.deno.ts` and `mod.ui.ts`) export: never `_115_clerk_identity` or a `_2xx` module, which only `mod.deno.ts` exports, nor a `_3xx` module, which only `mod.ui.ts` exports. UI-only symbols belong in `client/`, which imports the bare `"panther"` specifier.
- Three repos move together: this app, `wb-fastr-modules` (edit the metric sources, `deno task build` regenerates each `definition.json`, push in lockstep with schema changes), and panther.
- Generated files are regenerated, never hand-edited: `lib/help/help_targets.generated.ts` comes from `deno task build:help-buttons`.

## Local development differs from production

- Module definitions load from the local `wb-fastr-modules` checkout via `FASTR_MODULES_LOCAL_DIR`. Production fetches them from GitHub.
- R runs on the host with `Rscript`. Production runs it in the Docker image recorded in each run's manifest.
- The Valkey cache must be running. The server retries a missing Valkey forever instead of booting. `./run` starts it for you.
- `./deploy_testing` is the non-interactive deploy to the testing instance, safe for AI use. `./deploy` is the release path.
- Production databases are reachable read-only per `PROTOCOL_ACCESS_DBS.md` (git-ignored, local only).

## Lockstep rules

- **No SQL `json` or `jsonb`.** Stored JSON is a `text` column. Code reads the text, parses and rewrites it in TypeScript (`parseJsonOrThrow`, `parseJsonOrUndefined`, `lib/utils.ts`), and writes text back: no `json` or `jsonb` column type, cast or function, in runtime code, a root script or a new migration. A migration that has to reshape stored JSON is a `.ts` migration. `lint:sql-json` fails the typecheck on one. The only files allowed to contain them are the existing migrations that already do, listed by name in `lint_sql_json.ts`, because an existing migration is not edited.
- **Renaming or deleting a stored JSON field changes more than the key name.** Zod, the schema library, strips unknown keys by default, so it treats the old key as valid and silently drops it on every read. The setting vanishes with no error. Required together: a transform block, a forced skip-gate (the "Skip-Gate Gotcha" in [PROTOCOL_APP_MIGRATIONS.md](PROTOCOL_APP_MIGRATIONS.md)), and the authored `definition.json` files when the GitHub schema changes.
- **Changing a cached payload's shape needs a cache-prefix bump.** Valkey version hashes track row `last_updated`, not code, so a deploy that adds a field keeps serving old-shape payloads for unmodified rows. Enumerate all three persistence layers: DB JSON (migration), Valkey (prefix), and stored FigureInputs (force block in the slide_config sweep).
- **Keep display-only preferences out of fetch configs and cache hashes.** A display-only setting in the data layer causes unnecessary refetches and gets frozen into stored figure snapshots.
- **What can refuse to boot is written in `lib/`, not `client/`, so a gate builds it.** Client code first runs in a user's browser, after the deploy. A refusal there (a panther construction check, a registry that fails to assemble) stops the shell from mounting for every user, which is what 2.17.0 did on 2026-11-24. `lib/` loads under Deno, so the typecheck builds it and the refusal stops the deploy. For the copilot: a tool's contract (name, description, kind, input schema) is an entry in a `lib/ai_tools/contracts_*.ts` file, the client's `createAITool` call takes it with `...copilotToolContract("<name>")` and adds only the handler, labels and cards, and `lint:copilot-tools` builds every contract. The recipe is in [PROTOCOL_APP_AI_TOOLS.md](PROTOCOL_APP_AI_TOOLS.md).
- **Never mutate an unwrapped Solid store object.** No subscribers fire, and the setter's equality guard turns the next identical write into a silent no-op. When fixing one by switching to a copy, grep every consumer first, because callers may depend on the aliasing.
- **One authoritative doc comment per contract**, single-line pointers everywhere else. Restated contracts drift.
- **A UI change updates the AI's how-to guide in the same commit.** The copilot answers "how do I…" questions from the guides in `client/public/info/how-to-*.md`, which name every menu, button, dropdown and dialog by its label in English, French and Portuguese. They are hand-written from the UI code, so nothing regenerates them: a guide that still names a renamed, moved or removed control sends users looking for something that is not there. When you add, rename, move or remove a user-facing control, change its labels, or add a feature with its own controls, update the matching guide:
  - `how-to-getting-around.md`: the instance shell and navigation, the profile, language and theme, instance settings, the AI panel (`client/src/components/instance/`)
  - `how-to-products.md`: the Products page, folders, creating, copying, moving, deleting and sharing products, Manage access, package and scope, version history, the saved visualization page (`client/src/components/products/` outside `report/` and `slide_deck/`)
  - `how-to-slide-decks.md`: the slide deck editor (`client/src/components/products/slide_deck/`)
  - `how-to-reports.md`: the report editor, both the host (`client/src/components/products/report/`) and Report Forge's UI (`report-forge/ui/`). A report-forge sync that changes its toolbar, menus or dialogs updates this guide in the platform.
  - `how-to-visualization-editor.md`: the figure editor and the insert-visualization wizard (`client/src/components/_shared/figure_editor/`, `client/src/components/products/_shared/insert_figure/`)
  - `how-to-results-and-explore.md`: results packages, modules, Explore, scopes (`client/src/components/results_packages/`, `explore/`, `scopes/`)
  - `how-to-data.md`: the Data pages and Assets (`client/src/components/data/`, `assets/`)
  - `how-to-users-and-teams.md`: users, permissions, scope access, teams (`client/src/components/users/`)

  Write each label exactly as its `t3()` call does, with its `fr` and `pt`, and keep the guide's task-recipe style. A new area of the app gets a new guide and an entry in `client/src/components/instance/copilot/client_reference_docs.ts`. `client/public/` is outside `deno fmt`, so the guides are not formatted.

## Working in this repo

- Expect parallel workstreams in the working tree. Check `git status` before staging or committing. Typecheck errors in files outside your scope are not yours to fix without asking.
- Build and utility scripts live at the repo root. No `scripts/` directory anywhere except `.github/scripts/` for continuous integration.
- Em-dashes are gone from docs, comments, and scripts. String literals shown to users or written to logs keep theirs. Do not remove those.
