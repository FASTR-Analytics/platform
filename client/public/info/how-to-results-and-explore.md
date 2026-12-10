# How to do things yourself with results packages, Explore and scopes

This guide is for answering a user who asks how to do something **themselves** on the analysis side of the app: results packages and their modules, the Explore page, and scopes. Answer with numbered steps naming the controls exactly as the app labels them. Every label below is written in English, followed by its French and Portuguese in brackets: **Explore** (fr: Explorer; pt: Explorar). Use the labels of the language the user writes in, in bold. Do not mention file names or code. Only the user's own clicks belong in the answer; if you could also do it for them with your tools, offer that in one line at the end.

The three pages are tabs in the left-hand rail of the app: **Explore** (fr: Explorer; pt: Explorar), **Results** (fr: Résultats; pt: Resultados) and **Scopes** (fr: Portées; pt: Âmbitos).

Who sees what:
- **Explore** and **Scopes** are there for every approved user.
- **Results** is only there for people with the **View data** (fr: Voir les données; pt: Ver os dados) permission. Generating, pinning and deleting packages, and **Module defaults**, need the **Configure data** (fr: Configurer les données; pt: Configurar os dados) permission. Admins have both.
- A user whose access is limited to certain scopes (set on the Users page) has no data permissions: they see no **Results** tab, Explore offers only their own scopes, and on **Scopes** they can only read the scopes they hold.

If a user cannot find a control below, they probably lack the permission: say so.

## What these things are, in plain words

- A **results package** is one complete run of the analyses over the data uploaded at the time it was made. It never changes afterwards; new data means generating a new package. Decks, reports and saved visualizations each take their figures from one package.
- A **module** is one analysis inside a package (for example data quality, or service coverage). Modules are grouped by data family: **HMIS**, **HFA** (fr: FOSA; pt: HFA) and **ICEH**. Some modules are main results; others are listed as **Supporting analyses** (fr: Analyses complémentaires; pt: Análises complementares).
- The **pinned** package is the instance's main one: new decks and reports start on it, and Explore opens on it.
- A **scope** is a named set of limits on what data is shown: for example one region only, certain years, or certain indicators. Each deck, report or visualization reads its package through one scope. The built-in scope **All data** (fr: Toutes les données; pt: Todos os dados) limits nothing and cannot be edited or deleted.

## The Results page (list of results packages)

- **Top row**: a **Search** (fr: Rechercher; pt: Pesquisar) box. On the right, for people with Configure data only: **Module defaults** (fr: Paramètres par défaut des modules; pt: Predefinições dos módulos) and **Generate new results package** (fr: Générer un nouveau paquet de résultats; pt: Gerar novo pacote de resultados).
- **The table**, newest first, with the columns **Package** (fr: Paquet; pt: Pacote), **Data** (fr: Données; pt: Dados), **Modules** (fr: Modules; pt: Módulos), **Created** (fr: Créé; pt: Criado), **Created by** (fr: Créé par; pt: Criado por), **Status** (fr: Statut; pt: Estado) and **Usage** (fr: Utilisation; pt: Utilização). Click a column heading to sort. The Data, Created by, Status and Usage columns have a filter button in their heading.
- **Status** is **Generating** (fr: En cours de génération; pt: A gerar), **Ready** (fr: Prêt; pt: Pronto), **Failed** (fr: Échoué; pt: Falhou) or **Retired** (fr: Retiré; pt: Retirado).
- **Usage** shows a **Pinned** (fr: Épinglé; pt: Fixado) badge on the pinned package and how many products use each package ("2 products"). Its filter offers **In use** (fr: Utilisé; pt: Em uso) and **Unused** (fr: Non utilisé; pt: Não utilizado).
- Click any row to open that package's page.

## A results package's page

- **Top row**: a back arrow, the package's name with its **Pinned** and status badges, and under it when it was made, by whom and how much disk it uses. On the right, for people with Configure data: **Pin** (fr: Épingler; pt: Fixar) or **Unpin** (fr: Désépingler; pt: Desafixar), and **Delete** (fr: Supprimer; pt: Eliminar).
- **Facts bar** under it:
  - while it generates, a progress bar with what it is doing now, and **Running** (fr: En cours; pt: A correr) with the latest line of the analysis;
  - **Run time** (fr: Durée; pt: Duração);
  - **Modules** (fr: Modules; pt: Módulos): one chip per module, coloured by how it went. A chip marked **(reused)** (fr: réutilisé; pt: reutilizado) took its results from an earlier package instead of recalculating. Click a chip to read that module's log; **Refresh** (fr: Actualiser; pt: Atualizar) reloads it while the package is still generating;
  - **In use by** (fr: Utilisé par; pt: Em uso por): the decks, reports and visualizations that use it, or **No product** (fr: Aucun produit; pt: Nenhum produto);
  - **Population** (fr: Population; pt: População), only when the package used population figures: the area level and how many areas and months they cover.
- **Body of a ready package**: one tab per data family (**HMIS**, **HFA**, **ICEH**). On the left, the family's modules (the main one first, then **Supporting analyses**). On the right, the chosen module:
  - **Scope** (fr: Portée; pt: Âmbito) dropdown: which scope the charts below are shown through. It starts on **All data** and is not saved;
  - the module's ready-made charts, as cards;
  - **Settings** (fr: Paramètres; pt: Definições): the settings this module ran with (read only);
  - **Script and logs** (fr: Script et journaux; pt: Script e registos): **Script** (fr: Script; pt: Script) and **Logs** (fr: Journaux; pt: Registos) buttons;
  - **Output files** (fr: Fichiers de sortie; pt: Ficheiros de saída): each result file with its size and a download button.
- **While generating**: "Results appear here once generation completes."
- **A failed package**: the error (long errors have **Show more** / **Show less**; fr: Afficher plus / Afficher moins; pt: Mostrar mais / Mostrar menos), then each module that started, with **Script**, **Logs** and **Files** (fr: Fichiers; pt: Ficheiros) buttons.

## Results packages: tasks

**Create (generate) a results package** (Configure data only)
1. Open **Results** and click **Generate new results package**. A window titled **Generate results package** (fr: Générer le paquet de résultats; pt: Gerar pacote de resultados) opens with three steps: **Data**, **Modules** and **Confirm and launch** (fr: Données, Modules, Confirmer et lancer; pt: Dados, Módulos, Confirmar e iniciar).
2. **Data**: tick the data to include: **HMIS data** (fr: Données HMIS; pt: Dados HMIS), **HFA data** (fr: Données FOSA; pt: Dados HFA), **ICEH equity data** (fr: Données d'équité ICEH; pt: Dados de equidade ICEH). All the data of each ticked type is used. A greyed-out type says why: nothing of that type has been uploaded, or a DHIS2 import is still running (wait for it to finish or cancel it). Click **Next** (fr: Suivant; pt: Seguinte).
3. **Modules**: every module the chosen data can run starts ticked; untick the ones you do not want. Ticking a module also ticks the modules it depends on; a module that another ticked module needs shows **Required by:** (fr: Requis par :; pt: Requerido por:) and cannot be unticked. A greyed-out module shows **Requires data not chosen in step 1:** (go **Back** (fr: Retour; pt: Voltar) and tick that data) or **Not available for this instance**. If a red message lists modules with invalid default values, fix them in **Module defaults** first. Click **Next**.
4. **Confirm and launch**: check the lists, change the **Label** (fr: Libellé; pt: Rótulo) if you like (it starts as today's date and must be unique and not too long), then click **Launch generation** (fr: Lancer la génération; pt: Iniciar a geração).
5. The package's page opens and shows progress. Generation runs in the background, so you can leave the page.

Module settings cannot be changed in this window: they come from **Module defaults**.

**See a package's results**: **Results** › click the package › pick the family tab › pick a module on the left. To see the charts for one area or subset, change the **Scope** dropdown above them.

**Look at one of a package's charts more closely**: click its card. It opens in the visualization editor, where you can try other breakdowns and filters and use **Download** (fr: Télécharger; pt: Transferir). Nothing you change there is kept: the back arrow returns to the package. To keep a chart, add it to a deck or report, or make a saved visualization, from the Products page.

**Read a module's log or its script**: on the package's page, click the module's chip in the facts bar (log only), or choose the module and click **Logs** or **Script**. The page that opens is titled "Logs for …" or "Script for …"; its back arrow returns.

**Download a module's result files**: choose the module and click the download button next to a file under **Output files**. For a failed package, click **Files** next to the module.

**Find out why a package failed**: open it; the error is at the top (click **Show more** for the whole text). **Logs** next to each module that started shows what happened. There is no button to re-run a package: fix the cause (for example in **Module defaults**) and generate a new one.

**Pin a package** (Configure data only): open a **Ready** package and click **Pin**, then **Pin** again in the confirmation. It becomes the instance's pinned package: new decks and reports start on it; existing products keep their own package. Only one package is pinned at a time. **Unpin** on the pinned package removes the pin.

**Delete a package** (Configure data only)
- From its page: click **Delete**, then **Confirm** (fr: Confirmer; pt: Confirmar) in the **Warning** window. The files and cached results are removed for good. Instead of the Delete button, the page says why it is not possible: **Cannot delete while generating**, **Cannot delete while pinned** (unpin it first) or **Cannot delete while in use** (move the products listed under **In use by** to another package first).
- Several at once: on the **Results** list, tick the boxes at the left of the rows, click **Delete** in the bar that appears ("Selected: 2 packages"), then **Confirm**. **Clear selection** (fr: Effacer la sélection; pt: Limpar seleção) unticks them. Packages that are pinned, in use or still generating are refused.

**Find which products use a package**: the **Usage** column of the list, or **In use by** on its page.

## Module defaults (module settings)

Only people with Configure data see this. **Results** › **Module defaults** opens a page titled **Module defaults**.

- **Left**: the modules that have settings, grouped by family. A module shows **Invalid** (fr: Non valide; pt: Inválido) when a value is wrong, or how many values are **changed** from the module's own default.
- **Right**: the chosen module's settings (text, number or Yes/No boxes). A setting that differs from the module's own default shows **Differs from default** (fr: Diffère de la valeur par défaut; pt: Difere da predefinição) and that default, with a small reset button beside it (**Reset to default**).

**Change a module's settings**
1. **Results** › **Module defaults**, choose the module on the left.
2. Change the values on the right.
3. Click **Apply** (fr: Appliquer; pt: Aplicar) at the top left (it replaces the back arrow once something has changed), or **Cancel** (fr: Annuler; pt: Cancelar) to leave without saving.
The values are used by the results packages generated from then on. A package that already exists keeps the settings it ran with (see **Settings** on its module).

**Put settings back to the module's own defaults**: the small reset button beside one setting; **Reset to definition defaults** (fr: Réinitialiser aux valeurs par défaut de la définition; pt: Repor as predefinições da definição) next to the module's name for all of that module; or **Reset all to definition defaults** (fr: Tout réinitialiser aux valeurs par défaut de la définition; pt: Repor tudo nas predefinições da definição) at the top right for every module (shown only when something differs). Then click **Apply**.

## The Explore page

Explore is for looking through a package's results quickly, as tables, charts and maps. It saves nothing; it remembers the tab, module and view you last opened.

- **Top row**: the family tabs (**HMIS**, **HFA**, **ICEH**, only those the package has) and, on the right, two dropdowns: the **results package** (each listed with its date, and "(pinned)" (fr: épinglé; pt: fixado) on the pinned one; only ready packages are listed) and the **scope**. Explore opens on the pinned package (or the newest ready one) and on **All data** (a user limited to certain scopes starts on their first scope).
- **Selectors row**: the **module** dropdown (headed **Primary results** (fr: Résultats principaux; pt: Resultados principais) and **Supporting analyses**), the **view** dropdown (the module's views, for example Outliers or Completeness for data quality), and, when the view has more than one, the buttons **Table** (fr: Tableau; pt: Tabela), **Over time** (fr: Dans le temps; pt: Ao longo do tempo), **Chart** (fr: Graphique; pt: Gráfico) and **Map** (fr: Carte; pt: Mapa).
- **Filters row** (only the ones the view uses appear):
  - a level dropdown: **National** (fr: National; pt: Nacional) or one of the country's area levels;
  - for some HFA views, **Values** (fr: Valeurs; pt: Valores): **Observed** (fr: Observées; pt: Observados) or **With carry-forward** (fr: Avec valeurs reportées; pt: Com valores transportados);
  - a dropdown for each breakdown that is fixed to one value (type to search);
  - the indicators (or other categories) to show, a multi-choice box that reads **All indicators (N)** (fr: Tous les indicateurs (N); pt: Todos os indicadores (N)) when nothing is chosen;
  - the period: **Last 12 months** (fr: 12 derniers mois; pt: Últimos 12 meses), **Last quarter** (fr: Dernier trimestre; pt: Último trimestre), **Last year** (fr: Dernière année; pt: Último ano) or **All** (fr: Tout; pt: Tudo); for yearly or survey-round data, the years or rounds themselves;
  - the time step: **Month** (fr: Mois; pt: Mês), **Quarter** (fr: Trimestre; pt: Trimestre) or **Year** (fr: Année; pt: Ano).
- **With Table chosen**, two more controls at the right of the selectors row: **Find column** (fr: Chercher une colonne; pt: Procurar coluna) and **Download** (fr: Télécharger; pt: Transferir).
- **Body**: the table, chart or map. In a table, pointing at a cell shows its row, column and value on the line under the table.

## Explore: tasks

**Look at a module's results**
1. Click **Explore** in the left rail.
2. Choose the results package and scope in the two dropdowns at the top right, if not the ones you want.
3. Click the family tab, then choose the module and the view in the dropdowns below.
4. Click **Table**, **Over time**, **Chart** or **Map**.

**Show one area, or areas at another level**: use the level dropdown (**National** or an area level). To limit everything to one area, choose a scope for that area in the scope dropdown at the top right (or make one on **Scopes**).

**Choose which indicators appear**: open the indicators box (it reads **All indicators (N)** when showing all), tick the ones you want; remove them all to show all again. If you switch to a package that lacks some chosen indicators, a line says how many are not in it; **Clear** (fr: Effacer; pt: Limpar) forgets them.

**Change the time period or time step**: the period dropdown (**Last 12 months**, **Last quarter**, **Last year**, **All**, or a year or round) and the **Month** / **Quarter** / **Year** dropdown.

**Find a column in a big table**: type in **Find column**; the table jumps to the first matching column.

**Download the table**: with **Table** chosen, click **Download**. It saves the table as it is shown, as a CSV file (opens in Excel).

**Compare packages or scopes**: change the package or scope dropdown at the top right; the same module, view and filters are shown for the new choice.

**Save an Explore chart or put it in a deck or report**: Explore has no button for this. Build the chart in a deck, report or saved visualization from the Products page (the AI can help).

**Messages you may see**: "No results package is ready yet. Generate one from the Results packages page." (someone with Configure data must generate one on **Results**); "This module produced no metric in this package"; "No view is available for this module in this package"; "No data for this selection" (widen the filters or the scope); "This selection has too many values to show. Choose fewer indicators, or a coarser time grain."

## The Scopes page

- **Top**: the **All data** line with a **Built in** (fr: Intégrée; pt: Incorporado) badge: "Includes HMIS, HFA and ICEH data and limits nothing. It cannot be edited or deleted."
- **Top row of the table**: a **Search** box and, for users not limited to certain scopes, **New scope** (fr: Nouvelle portée; pt: Novo âmbito).
- **The table**: **Label** (fr: Libellé; pt: Etiqueta), then one column per family (**HMIS**, **HFA**, **ICEH**) summing up its limits in a few words (for example a region, "2020–2024", "3 indicators", **Excluded** (fr: Exclue; pt: Excluída) or **No limits** (fr: Aucune limite; pt: Sem limites)), and **Usage**, how many products use the scope. A **Migrated** (fr: Migrée; pt: Migrado) badge marks a scope made automatically when the instance moved from projects to folders; point at it to see which projects.
- Click a row to edit that scope. A user limited to certain scopes sees only their own scopes and cannot open, create or delete any.

## Scopes: tasks

**Create a scope** (users not limited to certain scopes)
1. Click **Scopes** in the left rail, then **New scope**.
2. Type a **Label** (fr: Libellé; pt: Etiqueta), the name people will pick it by.
3. A tab per family: **HMIS**, **HFA**, **ICEH**. On each tab:
   - **Include HMIS** (or HFA, ICEH; fr: Inclure …; pt: Incluir …): untick to show none of that family's data.
   - **Geography** (fr: Géographie; pt: Geografia), HMIS and HFA only: **Every area** (fr: Toutes les zones; pt: Todas as zonas), or **One** followed by the country's name for its regions (fr: Une seule :; pt: Uma só:), then pick it under **Select an area** (fr: Sélectionner une zone; pt: Selecionar uma zona).
   - **Limit years** (fr: Limiter les années; pt: Limitar os anos), HMIS and ICEH only: tick it and drag the two ends of the slider.
   - HFA only: **Limit time points** (fr: Limiter les points temporels; pt: Limitar os pontos temporais), **Limit categories** (fr: Limiter les catégories; pt: Limitar as categorias) and **Limit service categories** (fr: Limiter les catégories de service; pt: Limitar as categorias de serviço).
   - **Limit modules** (fr: Limiter les modules; pt: Limitar os módulos) and **Limit indicators** (fr: Limiter les indicateurs; pt: Limitar os indicadores).
   Each "Limit …" box, once ticked, shows a list where you must choose at least one value; untick it to remove the limit. The modules and indicators offered come from the pinned package.
4. Click **Save** (fr: Enregistrer; pt: Guardar).

A limit only affects results that have that kind of information: a table with no area column, for example, is shown whole.

**Edit a scope**: **Scopes** › click its row › change it › **Save**. If products use it, the window says how many, and every visualization in them is marked out of date after a change (they are updated from the deck or report). A scope that limits some user's access can only be changed or deleted by someone with the **Configure users** (fr: Configurer les utilisateurs; pt: Configurar os utilizadores) permission.

**Delete a scope**
- One: click its row, then **Delete** (fr: Supprimer; pt: Eliminar) and confirm. The button is greyed out while any product uses the scope: move those products to another scope first.
- Several: tick the boxes at the left of the rows, click **Delete** in the bar that appears, then **Confirm**. Scopes in use are refused.

**Use a scope**: pick it in the **Scope** dropdown on Explore or on a package's page. Which scope a deck, report or visualization uses is set in that product (see the products guide). Which scopes a limited user may see is set on the Users page.
