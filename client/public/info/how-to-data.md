# How to do things yourself on the Data and Assets pages

This guide is for answering a user who asks how to do something **themselves** on the Data pages (facilities, maps, indicators, imports, population, HFA and ICEH data) or the Assets page: which menu, button or dropdown to use. Answer with numbered steps naming the controls exactly as the app labels them. Every label below is written in English, followed by its French and Portuguese in brackets: **Data** (fr: Données; pt: Dados). Use the labels of the language the user writes in, in bold. Do not mention file names, code or internal names: the user works with the pages, buttons and forms. Only the user's own clicks belong in the answer; if you could also do it for them with your tools, offer that in one line at the end.

Who sees what:
- The **Data** (fr: Données; pt: Dados) tab appears only for users with the **View data** (fr: Voir les données; pt: Ver os dados) permission. Users with **Configure data** (fr: Configurer les données; pt: Configurar os dados) also get every button that changes something: imports, deletions, configuration, the DHIS2 connection. Administrators have both. A user with View data only can open the pages and look, but sees no import, edit or delete buttons. If a user cannot find a control below, they probably lack Configure data: say so, and suggest asking an administrator.
- The **Assets** (fr: Ressources; pt: Recursos) tab is there for every approved user.

## The screen

- **Left rail**: the tabs, including **Data** (fr: Données; pt: Dados) and **Assets** (fr: Ressources; pt: Recursos).
- **The Data page** is a list in sections: **HMIS** (fr: SNIS; pt: HMIS), **HFA** (fr: Enquêtes FOSA; pt: HFA), **ICEH** (fr: ICEH; pt: ICEH) and, for users with Configure data only, **Instance settings** (fr: Paramètres de l'instance; pt: Definições da instância). Each row shows a short summary and a status: **Ready** (fr: Prêt; pt: Pronto), **Partial** (fr: Partiel; pt: Parcial), **Missing** (fr: Manquant; pt: Em falta) or **Not set** (fr: Non défini; pt: Não definido). Click a row to open its page; the back arrow at the top-left of that page returns to the list.
- **HMIS rows**: **Configuration** and **DHIS2 connection** (Configure data only), **Facilities**, **Indicators**, **Data**, **GeoJSON maps**, **Population**.
- **HFA rows**: **Configuration** (Configure data only), **Facilities**, **Time points**, **Sampling weights**, **Indicators**, **Data**, **GeoJSON maps**.
- **ICEH row**: **Equity data** (fr: Données d'équité; pt: Dados de equidade).
- **Instance settings rows**: **Admin area labels** and **AI context**.
- Most data pages have their action buttons in a panel on the right (Configure data only) or in the bar at the top.
- The AI chat opens from the **AI** (fr: IA; pt: IA) button on the right edge of the window.

Every import needs its file chosen from, or uploaded into, the Assets list. Each file step offers an upload button and, under it, a dropdown of files already uploaded; a file uploaded there also appears on the Assets page.

## Instance settings and configuration

**Name the admin area levels** (e.g. Region, District): **Data** › **Admin area labels** (fr: Libellés des unités administratives; pt: Rótulos das zonas administrativas). Type the singular name beside **Admin area 2**, **Admin area 3** and so on (leave blank for the default), then click **Update admin area labels** (fr: Mettre à jour les libellés; pt: Atualizar os rótulos das zonas administrativas), which appears once you change something. The names are shared by HMIS and HFA.

**Give the AI assistant background on the country**: **Data** › **AI context** (fr: Contexte IA; pt: Contexto de IA). Type in the box and click **Save** (fr: Sauvegarder; pt: Guardar).

**Set how many admin area levels a registry has, and its facility columns**: **Data** › **Configuration** (fr: Configuration; pt: Configuração) under HMIS or HFA.
- **Max admin area level** (fr: Niveau maximal d'unité administrative; pt: Nível máximo de zona administrativa): pick **2**, **3** or **4**, then **Update admin area level** (fr: Mettre à jour le niveau d'unité administrative; pt: Atualizar o nível de zona administrativa). This can only be changed once that registry's facilities have been deleted.
- **Facility columns** (fr: Colonnes des établissements; pt: Colunas dos estabelecimentos de saúde): tick the optional columns the facility files carry (**Facility Names**, **Facility Types**, **Facility Ownership**, **Custom Field 1** to **5**), optionally type a custom label beside each, then **Update facility columns** (fr: Mettre à jour les colonnes des établissements; pt: Atualizar as colunas dos estabelecimentos de saúde).

**Connect to DHIS2** (needed for every DHIS2 import): **Data** › **DHIS2 connection** (fr: Connexion DHIS2; pt: Ligação DHIS2) opens **Manage DHIS2 connection** (fr: Gérer la connexion DHIS2; pt: Gerir a ligação DHIS2).
1. Fill in **DHIS2 URL**, **DHIS2 Username** (fr: Nom d'utilisateur DHIS2; pt: Nome de utilizador DHIS2) and **DHIS2 Password** (fr: Mot de passe DHIS2; pt: Palavra-passe DHIS2).
2. Click **Validate and save connection** (fr: Valider et enregistrer la connexion; pt: Validar e guardar a ligação). The details are checked against DHIS2 before saving.
Once saved, the window shows the stored address and who saved it, with **Replace** (fr: Remplacer; pt: Substituir) to enter new details, and **Delete** (fr: Supprimer; pt: Eliminar) then **Confirm delete** (fr: Confirmer la suppression; pt: Confirmar eliminação) to remove it. If the window says the server has no credentials encryption key, nothing can be saved: the server administrator must fix that.

## Facilities

**See the facility list**: **Data** › **Facilities** (fr: Établissements; pt: Estabelecimentos de saúde) under HMIS or HFA. **Download** (fr: Télécharger; pt: Transferir) at the top saves the list as a CSV. With Configure data, the right panel also shows how many admin areas each level has; admin areas come from the facilities themselves, so they are added and removed only by facility imports.

**Import HMIS facilities** (Configure data): open the HMIS **Facilities** page and click **Import facilities** (fr: Importer des établissements; pt: Importar estabelecimentos), or **Resume importing** (fr: Reprendre l'importation; pt: Retomar a importação) if an earlier import was left unfinished. The page **Import HMIS facilities** opens; numbered chips at the top show the steps.
1. **Select Import Method** (fr: Sélectionner la méthode d'importation; pt: Selecionar o método de importação): choose **Upload CSV file** (fr: Téléverser un fichier CSV; pt: Carregar um ficheiro CSV) or **Import directly from DHIS2** (fr: Importer directement depuis DHIS2; pt: Importar diretamente do DHIS2), then **Continue** (fr: Continuer; pt: Continuar).
2. From a file: **Upload new csv file to use** (fr: Téléverser un nouveau fichier CSV à utiliser; pt: Carregar um novo ficheiro CSV a utilizar) or pick one under **Existing csv file to use** (fr: Fichier CSV existant à utiliser; pt: Ficheiro CSV existente a utilizar), then **Save and continue** (fr: Sauvegarder et continuer; pt: Guardar e continuar).
   From DHIS2: the page shows the stored connection; click **Confirm and continue** (fr: Confirmer et continuer; pt: Confirmar e continuar). If no connection is stored, set one first under **DHIS2 connection**.
3. From a file: tick the columns to import and choose the matching column of the file for each (**Choose a column…**). **Facility ID** is required; **Administrative areas** (fr: Unités administratives; pt: Zonas administrativas) is all or nothing, one column per level. Then **Save and continue**.
   From DHIS2: under **Select Organization Unit Levels to Import** (fr: Sélectionner les niveaux d'unités organisationnelles à importer; pt: Selecionar os níveis de unidades organizacionais a importar) tick the levels, then **Save selection** (fr: Sauvegarder la sélection; pt: Guardar seleção).
4. **Ready to import from csv** / **Ready to import from DHIS2**: click **Start import** (fr: Démarrer l'importation; pt: Iniciar importação). A progress bar shows while the file is read and checked.
5. **Review and reassign values** (fr: Vérifier et réassigner les valeurs; pt: Rever e reatribuir valores), only when the file has columns such as type or ownership: optional. Choose a **Column**, pick values such as "Other" under **Which values need reassigning?**, and set **Assign to** for each facility (or type a **New category** and click **Add**). Click **Save and continue**, or **Continue to import** (fr: Continuer vers l'importation; pt: Continuar para a importação) if nothing needs changing.
6. The **Staging Complete** (fr: Préparation terminée; pt: Preparação concluída) summary shows how many facilities are in the file, already exist and are new. Under **What should this import do?** (fr: Que doit faire cette importation ?; pt: O que deve fazer esta importação?) choose:
   - **Add new facilities and update existing ones** (fr: Ajouter les nouveaux établissements et mettre à jour les existants; pt: Adicionar novos estabelecimentos e atualizar os existentes);
   - **Update existing facilities only (reject unknown IDs)** (fr: Mettre à jour uniquement les établissements existants (rejeter les identifiants inconnus); pt: Atualizar apenas os estabelecimentos existentes (rejeitar identificadores desconhecidos)): if the file has any unknown ID, nothing changes;
   - **Replace all existing facilities (DANGEROUS)** (fr: Remplacer tous les établissements existants (DANGEREUX); pt: Substituir todos os estabelecimentos existentes (PERIGOSO)): every facility not in the file is deleted.
   Then click **Finalize and integrate** (fr: Finaliser et intégrer; pt: Finalizar e integrar).
7. **Import complete** (fr: Importation terminée; pt: Importação concluída) shows the facilities added, updated and deleted. Click **Done** (fr: Terminé; pt: Concluído).

While an import runs you may see **A structure import is running...** with a percentage; it is safe to leave and come back. If a step fails, a red box **The last import step failed** explains why: fix the step and save again. **Discard upload** (fr: Annuler le téléversement; pt: Descartar o carregamento) at the top abandons the import (confirm with **Confirm**).

**HFA facilities** are not imported here: each HFA data import adds and updates them. On the HFA **Facilities** page (Configure data) you can click a facility to change its admin areas and columns (**Edit facility**, then **Save**), and **Remove** (fr: Supprimer; pt: Remover) under **Unused facilities** deletes facilities that have no data and no weights.

**Delete all facilities of a registry** (Configure data): on its **Facilities** page click **Delete facilities** (fr: Supprimer les établissements; pt: Eliminar estabelecimentos), then **Confirm** (fr: Confirmer; pt: Confirmar).

## Maps (GeoJSON)

**See the maps**: **Data** › **GeoJSON maps** (fr: Cartes GeoJSON; pt: Mapas GeoJSON) under HMIS or HFA lists one map per admin area level.

**Upload a map** (Configure data): click **Upload GeoJSON** (fr: Télécharger GeoJSON; pt: Carregar GeoJSON). The page **Import GeoJSON** opens.
1. **Select import source**: **Upload GeoJSON file** (fr: Téléverser un fichier GeoJSON; pt: Carregar um ficheiro GeoJSON) or **Import from DHIS2** (fr: Importer depuis DHIS2; pt: Importar do DHIS2), then **Continue**.
2. From a file: **Step 1: Select GeoJSON file**: **Upload new GeoJSON file** or choose under **Or select existing file**, then **Analyze** (fr: Analyser; pt: Analisar).
   From DHIS2: **Step 1: Connect to DHIS2**: click **Connect** (fr: Se connecter; pt: Ligar); the available DHIS2 levels are listed; click **Continue**.
3. **Step 2: Configure**: choose the **Admin area level** (fr: Niveau administratif; pt: Nível de zona administrativa). From a file, choose the **GeoJSON property to match on** (fr: Propriété GeoJSON pour le mappage; pt: Propriedade GeoJSON para a associação), whose values are shown below, then **Next**. From DHIS2, choose the **DHIS2 level**, then **Fetch & analyze** (fr: Récupérer et analyser; pt: Obter e analisar).
4. **Step 3: Map GeoJSON features to admin areas**: for each map area, check or pick the matching **Admin area** in its dropdown (**— Not mapped —** leaves it out). The counts of mapped and unmapped areas show at the top. Click **Review & save** (fr: Vérifier et enregistrer; pt: Rever e guardar).
5. **Step 4: Confirm and save**: check the summary and click **Save** (fr: Enregistrer; pt: Guardar). **Map saved** (fr: Carte enregistrée; pt: Mapa guardado) shows how many boundaries were saved and matched; click **Done**.

**Fix a map's matching later**: click the pencil on its row. In **Edit GeoJSON Mapping** pick an admin area under **Map to Admin Area** for each area, then **Save changes** (fr: Enregistrer; pt: Guardar as alterações). **Download GeoJSON** saves the map file.

**Delete a map**: click the bin on its row and **Confirm**.

## HMIS indicators

**Open the list**: **Data** › **Indicators** (fr: Indicateurs; pt: Indicadores) under HMIS. **Indicator types** (fr: Types d'indicateurs; pt: Tipos de indicadores) and **Special indicators and reserved words** (fr: Indicateurs spéciaux et mots réservés; pt: Indicadores especiais e palavras reservadas) at the top explain the four types (Uploaded, DHIS2 element, Sum, Calculated) and the reserved names. The **Status** column flags calculated indicators that cannot be computed. Everything below needs Configure data.

**Add indicators from DHIS2**
1. Click **Add from DHIS2** (fr: Ajouter depuis DHIS2; pt: Adicionar do DHIS2).
2. Type names, codes or IDs under **Search by name, code, or ID** (several at once, separated by commas or new lines) and click **Search** (fr: Recherche; pt: Pesquisar).
3. Click **Add** (fr: Ajouter; pt: Adicionar) beside each result you want (expand a data element's **COCs** to add one category combination). They gather under **Selected items**; **Remove** takes one out.
4. Click **Next: name indicators** (fr: Suivant : nommer les indicateurs; pt: Seguinte: nomear indicadores), check or change each **Indicator ID** and label, then **Save** (fr: Enregistrer; pt: Guardar). DHIS2 data elements become DHIS2 element indicators; DHIS2 indicators become calculated indicators.

**Create an indicator by hand**: **Create new** (fr: Créer; pt: Criar) opens **Add indicator**. Fill **Indicator ID**, **Label** and **Type**, then the **Definition** (a DHIS2 id, the **Members** of a sum, or a **Formula** built with **Insert indicator** and **Insert population**), and under **Analysis and display**: **Include in analysis**, **Expected low counts**, **Direction** (Higher is better / Lower is better), and for calculated indicators **Format**, **Target** and **Conditional formatting rule**. Click **Save**.

**Edit or delete one indicator**: click its row (**Update indicator**), change what you need and **Save**, or click **Delete** (fr: Supprimer; pt: Eliminar) at the bottom of the window.

**Act on several at once**: tick their boxes, then **Include in analysis** (fr: Inclure dans l'analyse; pt: Incluir na análise), **Exclude from analysis** (fr: Exclure de l'analyse; pt: Excluir da análise), **Delete**, or **Import HMIS data from DHIS2** to fetch their data (see below).

**Change the order indicators appear in charts**: **Sort** (fr: Trier; pt: Ordenar), drag them into order, **Save**.

**Download the list, or refresh DHIS2 names**: the ⋮ button at the end of the toolbar has **Download** and **Refresh DHIS2 names** (fr: Actualiser les noms DHIS2; pt: Atualizar nomes DHIS2; then **Refresh**).

## HMIS data and imports

**Look at the data**: **Data** › **Data** (fr: Données; pt: Dados) under HMIS opens the page **DATASET – HMIS Data**.
- **Visualization** (fr: Visualisation; pt: Visualização) tab: choose **Indicators**, **Heat map** or **Line graph**, and **Periods** (By month / By year) or **Value** (Records / Service counts).
- **Ledger** (fr: Registre; pt: Registo) tab: one row per indicator with **Months with data**, **Last imported**, **Failed months** and **Skipped values**. Click a row for its month-by-month **Import status**; with Configure data, **Re-import this indicator** (fr: Réimporter cet indicateur; pt: Reimportar este indicador) fetches it again from DHIS2 straight away, and **Retry failed pairs** (fr: Réessayer les paires en échec; pt: Repetir os pares falhados) above the ledger retries every failed month.

**Open the imports** (Configure data): click **Imports** (fr: Importations; pt: Importações) at the top of the HMIS data page. **Import running** shows beside it while one runs. The Imports page has three tabs: **Current** (fr: En cours; pt: Atual) for running, queued and to-be-reviewed imports, **Future** (fr: À venir; pt: Futuro) for scheduled ones, and **History** (fr: Historique; pt: Histórico).

**Import HMIS data from DHIS2**
1. On the Imports page click **New DHIS2 import** (fr: Nouvelle importation DHIS2; pt: Nova importação DHIS2). The window **Import HMIS data from DHIS2** (fr: Importer les données HMIS depuis DHIS2; pt: Importar dados HMIS do DHIS2) opens.
2. **Indicators** (fr: Indicateurs; pt: Indicadores): tick the indicators to import, then **Next** (fr: Suivant; pt: Seguinte). Uploaded indicators are left out, since DHIS2 cannot supply them.
3. **Time** (fr: Heure; pt: Hora): **Now** (fr: Maintenant; pt: Agora), **Once, at a set time** (fr: Une fois, à une heure donnée; pt: Uma vez, a uma hora definida; then **Run at** and **Timezone**) or **Recurring** (fr: Récurrente; pt: Recorrente; then **Repeats**: Daily, Weekly or Monthly, with **Start time**, **Timezone** and the day settings). **Next**.
4. **Config** (fr: Configuration; pt: Configuração): for Now or Once, set the start and end months under **Select period range**; for Recurring, slide **Last N months** (1 to 24). **Next**.
5. **Review & launch** (fr: Vérifier et lancer; pt: Rever e iniciar): check the connection, indicators, when and months, and any warnings (for example indicators that point to nothing in DHIS2). Click **Start import** (fr: Démarrer l'importation; pt: Iniciar a importação), or **Queue import** (fr: Mettre en file d'attente; pt: Colocar em fila) if another import is running, or **Schedule import** (fr: Planifier l'importation; pt: Agendar importação). **Back** (fr: Retour; pt: Voltar) returns to a step; **Cancel** closes.
You can also start it from the HMIS Indicators list: tick indicators, then **Import HMIS data from DHIS2**.

While it runs, **Current** shows **Import in progress** with "pairs done" (a pair is one DHIS2 element for one month), how many succeeded and failed, and **Cancel run** (fr: Annuler l'importation; pt: Cancelar a importação). Months already fetched are kept; closing the page does not stop it. When it ends it moves to **History** with status **Complete** (fr: Terminée; pt: Concluída), **Cancelled** or **Error** (fr: Erreur; pt: Erro). Click a row there for its **Run summary**, the failed pairs (**View error** shows why) and **Retry failed pairs**.

**Schedules**: the **Future** tab lists **Recurring imports** and **One-time imports** with their last result. **Edit** (fr: Modifier; pt: Editar) reopens the wizard (finish with **Save schedule**); the bin deletes the schedule. A red box **Scheduled import needs attention** appears at the top when a scheduled import was missed, refused or failed.

**Queued imports**: listed on **Current**; they start in order once the running import finishes. **Remove** (fr: Retirer; pt: Remover) takes one out of the queue; **Queue another import** adds one.

**Import HMIS data from a CSV file**
1. On the Imports page click **Upload CSV file** (fr: Téléverser un fichier CSV; pt: Carregar um ficheiro CSV).
2. **Upload** (fr: Téléversement; pt: Carregamento): **Upload csv file** or choose under **Or select an existing file**. **Next**.
3. **Columns** (fr: Colonnes; pt: Colunas): choose which column of the file holds the **Facility id**, the **Indicator**, the **Period (yyyymm)** and the **Count**. **Next**.
4. **Mapping** (fr: Correspondance; pt: Correspondência): every distinct value of the indicator column is listed with its number of rows. Choose the indicator each belongs to, or **Skip this value** (fr: Ignorer cette valeur; pt: Ignorar este valor). Values matching an indicator ID are pre-selected; an indicator that does not exist yet must first be created in HMIS **Indicators**. **Next**.
5. **Review & launch**: click **Start import** (or **Queue import** if one is running).
It appears on **Current** as **CSV import in progress** (**Staging...** then **Integrating...**, with **Cancel import**). A clean file is merged automatically. If rows were dropped, a **CSV import needs review** box shows the **Staging results**: click **Integrate anyway** (fr: Intégrer malgré tout; pt: Integrar mesmo assim) to merge the remaining rows, or **Discard** (fr: Abandonner; pt: Descartar).

**Delete HMIS data** (Configure data): on the HMIS data page click **Delete data** (fr: Supprimer les données; pt: Eliminar os dados).
1. Set the months under **Time period**.
2. Under **Indicators**, keep **Delete all indicators** ticked, or untick it and choose the indicators.
3. Type the phrase shown (**yes please delete**; fr: oui supprimer; pt: sim eliminar) in the box, click **Delete** (fr: Supprimer; pt: Eliminar), then **Confirm**.

## Population

**Data** › **Population** (fr: Population; pt: População) under HMIS. One tab per population type shows the values by area and year; **Download** saves them all. The buttons below are in the right panel (Configure data).

**Set the population level** (before the first import): choose the admin area level under **Population level** (fr: Niveau de population; pt: Nível de população) and click **Set population level** (fr: Définir le niveau de population; pt: Definir o nível de população). It is locked once population data is stored; to change it, delete all population data first.

**Import population data** (the HMIS facilities must be imported and the level set first)
1. Click **Import population data** (fr: Importer des données; pt: Importar dados de população).
2. Read the expected columns; **Download template** (fr: Télécharger le modèle; pt: Descarregar o modelo) gives a ready file listing every area, to fill in.
3. **Upload CSV** (fr: Téléverser un CSV; pt: Carregar um CSV) or choose under **Existing CSV file**, then **Check file** (fr: Vérifier le fichier; pt: Verificar o ficheiro).
4. The preview shows the rows, how many values are new or replace stored ones, and missing areas per year. Click **Import** (fr: Importer; pt: Importar), or **Back** to choose another file.
5. A green line confirms how many values were imported. Click **Done**, or **Import another file**.

**Delete population data**: **Delete all population data** (fr: Supprimer toutes les données; pt: Eliminar todos os dados) in the right panel, or the bin at the top of one type's tab to delete that type only; then **Confirm**.

## HFA (health facility assessments)

**Time points** (survey rounds): **Data** › **Time points** (fr: Points temporels; pt: Pontos temporais) under HFA, or **Manage time points** (fr: Gérer les points temporels; pt: Gerir os pontos temporais) on the HFA data page. With Configure data: **Add time point** (fr: Ajouter un point temporel; pt: Adicionar ponto temporal), fill **Label**, **Year** and **Month**, **Save**. Use each row's pencil to edit, its bin to delete (this deletes the time point's data and sampling weights too), and drag rows to reorder. A time point can also be added during the data import.

**Import HFA data** (Configure data): **Data** › **Data** under HFA › **Imports** (fr: Importations; pt: Importações) › **New import** (fr: Nouvelle importation; pt: Nova importação). The window **New HFA import** opens.
1. **Upload** (fr: Téléversement; pt: Carregamento): choose the **CSV Data File** (**Upload csv file** or **Or select an existing file**) and the **XLSForm Questionnaire File** (**Upload XLSForm file** or an existing one). **Next**.
2. **Mappings** (fr: Correspondances; pt: Correspondências): choose the **Facility ID Column**, the **Time Point** the data belongs to (or **Add time point**), and optionally a **Row Filter (optional)**: **Add condition**, then a column, **equals** or **does not equal**, and a value. **Next**.
3. **Facilities** (fr: Établissements; pt: Estabelecimentos): choose the file's column for each admin area level and facility column; optionally a **Correction column** whose filled cells replace the value. **Next**.
4. **Duplicates** (fr: Doublons; pt: Duplicados): for facilities with several rows, pick the row to keep, or use **First row** / **Last row** for all. **Next**.
5. **Changes** (fr: Modifications; pt: Alterações): for each facility column the file would change, choose **Keep all** (fr: Tout conserver; pt: Manter tudo) or **Take all** (fr: Tout prendre; pt: Aceitar tudo), or click a row to decide facility by facility. If no facility ID is already known, tick **These facilities are new: add them**. **Reassign values** lets you change values such as "Other". **Next**.
6. **Review & launch**: check the summary and click **Start import** (fr: Démarrer l'importation; pt: Iniciar a importação). This replaces all existing data for that time point.
While it runs, the Imports page shows **Import in progress** (**Staging...**, **Integrating...**, **Cancel import**). A clean file is merged automatically; otherwise an **Import needs review** box offers **Integrate anyway** or **Discard**. Finished imports are listed under **History**; click one for its details.

**Sampling weights**: **Data** › **Sampling weights** (fr: Pondérations d'échantillonnage; pt: Pesos de amostragem) under HFA. Import the time point's data first: weights for facilities not yet in the HFA facility list are skipped.
1. Click **Import weights** (fr: Importer des pondérations; pt: Importar ponderações).
2. **Upload CSV** or choose under **Existing CSV file**, then **Next**.
3. **Map columns**: choose the **Facility ID column**, the **Weight column**, optionally tick **Stratum column** and choose it, and pick the **Time point**. Click **Import**.
4. **Import complete** shows how many weights were imported or skipped. Click **Done**, or **Import another round**.
**Delete all weights** (fr: Supprimer toutes les pondérations; pt: Eliminar todas as ponderações) removes them all; **Download** saves them.

**HFA indicators**: **Data** › **Indicators** under HFA opens **HFA INDICATORS**, with the tabs **Indicators**, **Categories** (fr: Catégories; pt: Categorias), **Service categories** (fr: Catégories de service; pt: Categorias de serviço) and **Variant groups** (fr: Groupes de variantes; pt: Grupos de variantes). **Download** (fr: Télécharger; pt: Transferir) saves the indicators as an Excel file. With Configure data: **Add** (fr: Ajouter; pt: Adicionar) creates an indicator, clicking a row opens its editor, **Import default indicators** (fr: Importer les indicateurs par défaut; pt: Importar indicadores predefinidos) loads the standard set, and the ⋮ menu has **Check unused variables** (fr: Vérifier les variables inutilisées; pt: Verificar variáveis não utilizadas) and **Import Excel** (fr: Importer Excel; pt: Importar Excel). **Download**, **Import default indicators** and the ⋮ menu's items stay greyed out until at least one time point exists. Until you sort by a column, the table lists the indicators in the set order, the order the analysis reads them in. A new indicator goes at the end. To change the set order, ask the AI assistant in the chat. The AI assistant can also add, rename, reorder and delete categories, sub-categories, service categories, variant groups and variant items when you ask it in the chat. Before it deletes any, the window **Delete HFA categories and variant groups** (fr: Supprimer des catégories et groupes de variantes HFA; pt: Eliminar categorias e grupos de variantes HFA) lists what it will delete and each indicator that changes, with the changed fields before and after; click **Delete** (fr: Supprimer; pt: Eliminar) to go ahead. Each indicator that changes goes back to **Needs AI verification**, as it does when you delete a category, sub-category, service category or variant item on the **Categories**, **Service categories** or **Variant groups** tab. **How verification works** (fr: Fonctionnement de la vérification; pt: Como funciona a verificação), in the top bar, opens a short explanation of the verification states and how to check indicators. The **Verification** (fr: Vérification; pt: Verificação) column shows each indicator's state: **Needs AI verification** (fr: Vérification par l'IA requise; pt: Requer verificação pela IA) until the AI assistant has checked it, then **Needs human verification: Check closely** (fr: Vérification humaine requise : à examiner de près; pt: Requer verificação humana: verificar com atenção) or **Needs human verification: Quick check** (fr: Vérification humaine requise : vérification rapide; pt: Requer verificação humana: verificação rápida), as the AI judged, and **Verified** (fr: Vérifié; pt: Verificado) once a person has checked it. When a change to an indicator is saved in any way other than by the AI or with **Mark as verified**, the indicator goes back to **Needs AI verification**. A new data import for a time point the indicator has code for does the same. With Configure data, while any indicator is not verified, a box above the table says how many need AI verification and how many need human verification. Its **Ask the AI to verify** (fr: Demander à l'IA de vérifier; pt: Pedir à IA para verificar) button, shown while any indicator needs AI verification and a time point exists, opens the AI assistant in a new conversation and asks it to clean up the indicator set so that it meets the standard. The AI works through the whole set on its own, without waiting for you between pieces of work: it checks each indicator that needs AI verification and fixes it or records it as right, adds indicators for the survey variables that no indicator uses, and puts the set in order, saying in a line or two what it changed after each piece of work. It asks you only what the survey cannot answer, and it asks before it deletes anything. If the AI stops before it has finished, ask it in the chat to continue, or click the button again while it is shown. The AI then carries on with what is left to do. Its **Verify AI edits** (fr: Vérifier les modifications de l'IA; pt: Verificar as alterações da IA) button, shown while any indicator needs human verification, opens the first of those indicators in the editor, in the set order; it stays greyed out until at least one time point exists.

**HFA indicator editor** (Configure data): click a row on the **Indicators** tab. The left column holds **Short label** (fr: Libellé court; pt: Etiqueta curta), **Long label** (fr: Libellé long; pt: Etiqueta longa), **Category** (fr: Catégorie; pt: Categoria), **Sub-category** (fr: Sous-catégorie; pt: Subcategoria), **Service categories** (fr: Catégories de service; pt: Categorias de serviço), **Variant group** (fr: Groupe de variantes; pt: Grupo de variantes), **Type** (fr: Type; pt: Tipo) and **Aggregation** (fr: Agrégation; pt: Agregação). The middle column shows one box for each time point. Each box has two code fields side by side. The first is **Indicator code (should evaluate to yes/no)** (fr: Code de l'indicateur (doit donner oui/non); pt: Código do indicador (deve dar sim/não)) when the indicator's **Type** is **Boolean** (fr: Booléen; pt: Booleano), and **Indicator code (should evaluate to a number)** (fr: Code de l'indicateur (doit donner un nombre); pt: Código do indicador (deve dar um número)) when it is **Numeric** (fr: Numérique; pt: Numérico). The second is **Filter code (optional, should evaluate to yes/no)** (fr: Code filtre (optionnel, doit donner oui/non); pt: Código de filtro (opcional, deve dar sim/não)). When the indicator has a variant group, the box also has one code field for each variant item. A problem with a field's code shows under that field. When there is more than one time point, each box has **Copy to other time points** (fr: Copier vers les autres points temporels; pt: Copiar para os outros pontos temporais), which copies that box's code to every other time point. The **Variables** pane (fr: Variables; pt: Variáveis) on the right shows information for the code field you last clicked in. Next to its heading it shows that field's time point. Under **In this code** (fr: Dans ce code; pt: Neste código) it lists the variables and indicators that the field's code uses. Below that it lists all the variables of that time point, then the **Other indicators** (fr: Autres indicateurs; pt: Outros indicadores). One search box filters both lists. Clicking a variable, an indicator or an operator inserts it at the cursor; hover over an operator to see what it means. Close the pane with the arrow on its edge, and open it again from the **Variables** tab on the right edge. Once something has changed, **Save** (fr: Sauvegarder; pt: Guardar), **Save and close** (fr: Sauvegarder et quitter; pt: Guardar e fechar) and **Cancel** (fr: Annuler; pt: Cancelar) appear in the top bar in place of the back arrow. Saving with **Save** or **Save and close** sends the indicator back to **Needs AI verification**. **Mark as verified** (fr: Marquer comme vérifié; pt: Marcar como verificado) is always in the top bar, and is greyed out until the indicator's code has loaded. It saves any change and marks the indicator **Verified**, then closes the editor or, when you are working through the AI's edits (below), opens the next indicator. If there are no unsaved changes but the indicator has changed since you opened or last saved it, for example because the AI saved an edit to it, **Mark as verified** shows a message and does not mark it **Verified**. Open the indicator again to see the change. **Delete** (fr: Supprimer; pt: Eliminar) removes the indicator. The box at the top of the left column shows the indicator's verification state and, while it needs human verification, the AI's note: what it changed and what to look at, or why the indicator is right as it is. While the indicator needs human verification and the AI has changed it, the box also has **Show changes** (fr: Afficher les modifications; pt: Mostrar alterações), which opens a read-only view with the indicator before the AI's edits on the left and the indicator as it was saved when you opened it on the right, the changes highlighted; for an indicator the AI created, the left side is empty. **Close** (fr: Fermer; pt: Fechar) closes it. **Working through the AI's edits**: clicking a row that needs human verification opens that indicator, and **Verify AI edits** opens the first one. Either way, the editor then steps through the indicators that needed human verification at that moment, in the set order. The top bar then shows the position, such as "3 of 48" (fr: 3 sur 48; pt: 3 de 48), between **Previous** (fr: Précédent; pt: Anterior) and **Next** (fr: Suivant; pt: Seguinte), which move to the indicator before or after. Both are greyed out while there are unsaved changes: save, cancel or use **Mark as verified** first. **Delete** opens the next indicator and takes the deleted one out of the count. After the last indicator, **Mark as verified** and **Delete** close the editor.

**Delete HFA data** (Configure data): on the HFA data page click **Delete data**. Under **Data to delete** choose **All time points** or one time point, type the phrase shown in the box, click **Delete**, then **Confirm**. Time points, sampling weights and indicators are kept.

## ICEH equity data

**Data** › **Equity data** (fr: Données d'équité; pt: Dados de equidade) shows the tabs **Data**, **Indicators** and **Stratifiers** (fr: Stratificateurs; pt: Estratificadores).

**Import ICEH data** (Configure data): **Imports** › **New import**. The window **New ICEH import** opens.
1. **Upload**: **Upload zip file** (fr: Téléverser un fichier zip; pt: Carregar um ficheiro zip), the zip downloaded from the ICEH Retriever, or choose an existing one. Its contents (country, indicators, rows, years) are shown. **Next**.
2. **Review & launch**: under **Confirm import**, click **Start import**. The indicators in the file replace any existing data for those same indicators; others are kept.
Progress, **Import needs review** (**Integrate anyway** / **Discard**) and **History** work as for HFA.

**Delete ICEH data**: **Delete data**, then either choose **Indicators** and click **Delete**, or tick **Delete ALL ICEH data** (fr: Supprimer TOUTES les données ICEH; pt: Eliminar TODOS os dados ICEH), type the phrase shown and click **Delete**; then **Confirm**.

## Assets (files and images)

The **Assets** (fr: Ressources; pt: Recursos) page lists every uploaded file with its **Type**, **Size**, **Modified** date, **Owner** and **Who can see it**. Use the search box or the column filters to find one. Images uploaded here are the ones you can put in reports and slide decks; CSV, Excel and zip files are the ones the data imports read.

**Upload files**
1. Click **Upload** (fr: Téléverser; pt: Carregar).
2. Under **Who can see these files** (fr: Qui peut voir ces fichiers; pt: Quem pode ver estes ficheiros) choose **Everyone who can see assets** (fr: Tous ceux qui peuvent voir les ressources; pt: Todos os que podem ver os recursos) or **Only me and the people I choose** (fr: Seulement moi et les personnes que je choisis; pt: Apenas eu e as pessoas que escolher), and then pick people under **People who can see it**. A private file is hidden from everyone else, administrators included, and reports, decks or imports using it will not work for them.
3. Drag the files onto the box, or click it to choose them. A progress window shows the upload.

**Change who can see a file**: click the people button on its row (**Who can see it**), choose as above, then **Save** (fr: Sauvegarder; pt: Guardar). Only the file's owner sees this button (for files uploaded without an owner, administrators).

**Download a file**: the download button on its row. CSV, Excel and zip files can be downloaded only by users with View data.

**Delete a file**: the bin on its row, then **Confirm**. You can delete public files you uploaded (administrators: any public file), and private files you own. Administrators can also tick several files and click **Delete** (fr: Supprimer; pt: Eliminar).
