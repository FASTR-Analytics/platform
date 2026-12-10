# How to do things yourself in the visualization editor

This guide is for answering a user who asks how to do something **themselves** in the visualization editor (the screen where a chart, table or map is built and changed) or in the wizard that inserts a new visualization: which tab, button, checkbox or dropdown to use. Answer with numbered steps naming the controls exactly as the app labels them. Every label below is written in English, followed by its French and Portuguese in brackets: **Data** (fr: Données; pt: Dados). Use the labels of the language the user writes in, in bold. Do not mention file names, code or setting names: the user works with the tabs, checkboxes and dropdowns. Only the user's own clicks belong in the answer; if you could also do it for them with your tools (while the editor is open you can change its draft yourself), offer that in one line at the end.

The same editor opens from three places:
- **A slide deck or a report**: click the chart, then **Edit visualization** (fr: Modifier la visualisation; pt: Editar visualização) in the toolbar.
- **A saved visualization** on the Products page: opening it goes straight into this editor.
- **A results package's page**: its ready-made visualizations open in this editor **view only** (see below).

Dimension names (regions, districts, facility types, indicators and so on) depend on how each country is set up, so the checkboxes in **Filter (subset)** and **Display (disaggregate)** are named after the country's own levels. Say "the checkbox named after the level you want" when you cannot know the exact name.

## The screen

- **Top row (header)**: on the left, the buttons that close the editor (see "Saving and closing" below); in the middle, the indicator's name; on the right, **Download** (fr: Télécharger; pt: Transferir) and an unlabelled expand/shrink button. While co-editing live, the right side also shows a **Live** (fr: En direct; pt: Em direto) label and undo / redo arrows. In a saved visualization the header also carries its own name, package chip, **History** (fr: Historique; pt: Histórico) and a ⋮ menu.
- **Left panel**: three tabs, **Data** (fr: Données; pt: Dados), **Presentation** (fr: Présentation; pt: Apresentação) and **Text** (fr: Texte; pt: Texto). Drag the panel's edge to make it wider or narrower. When colleagues have the same chart open, their small avatars appear on the tab they are on, and their pointers show on the screen.
- **Right**: the live preview. It redraws after every change.
- **Above the preview** (only when a dimension is set to **Different charts (replicants)**): a picker to choose which chart of the set to show, with ‹ and › arrows to step through them.
- **Under a map**: a line saying how many of the data's areas have a boundary on the map and how many boundaries have no data. It turns orange and bold when many areas are unmatched.

## Saving and closing

There are three ways the editor behaves, depending on where it was opened:

**Apply / Cancel (the usual case when live co-editing is not connected)**
- Before you change anything, the top-left shows only a back arrow: it closes the editor.
- As soon as you change something, it shows **Apply** (fr: Appliquer; pt: Aplicar) and **Cancel** (fr: Annuler; pt: Cancelar). **Apply** puts the changes into the chart in the deck or report and closes the editor; **Cancel** throws all of them away and closes it.
- Changes the AI makes to the open editor work the same way: they still need **Apply**.

**Live co-editing (a deck, report or saved visualization connected live)**
- Every change saves at once and colleagues see it. The top-left shows only a back arrow: click it when you are done. There is no Cancel.
- To take back a change, use the undo and redo arrows in the header (or Ctrl+Z / Ctrl+Shift+Z when the cursor is not in a text box). They undo only your own changes.
- The header says **Live**. If saving is failing it says **Not saving — retrying…** (fr: Non enregistré — nouvel essai…; pt: Não está a guardar — a tentar novamente…).

**View only** (a results package's visualizations, or a saved visualization the user can only view)
- Only a back arrow. The user can change any setting to look at the data differently and can **Download**, but nothing is kept when the editor closes.

## Header buttons

**Make the preview bigger or smaller**: click the unlabelled expand/shrink button at the far right of the header. It switches between fitting the preview to the window and showing it at its natural height (tables open at their natural height).

**Download the chart as a picture or its data**
1. Click **Download** (fr: Télécharger; pt: Transferir) in the header.
2. Under **Format** (fr: Format; pt: Formato) choose:
   - **Image** (fr: Image; pt: Imagem): a PNG picture. Then choose **Background** (fr: Arrière-plan; pt: Fundo): **White** (fr: Blanc; pt: Branco) or **Transparent** (fr: Transparent; pt: Transparente), and **Margin** (fr: Marge; pt: Margem): **With margins** (fr: Avec marges; pt: Com margens) or **No margins** (fr: Sans marges; pt: Sem margens).
   - **Table data (as shown)** (fr: Données du tableau (telles qu'affichées); pt: Dados da tabela (tal como apresentados)): only for tables; a spreadsheet file laid out like the table.
   - **Aggregated data for the visualization** (fr: Données agrégées pour la visualisation; pt: Dados agregados para a visualização): a spreadsheet file of the numbers behind the chart, with its filters applied.
   - **Results file data** (fr: Données du fichier de résultats; pt: Dados do ficheiro de resultados): opens the results file (see below).
   - **JSON definition** (fr: Définition JSON; pt: Definição JSON): the chart's settings as a file, for technical users.
3. Click **Download**.
With **Different charts (replicants)**, only the chart currently chosen above the preview is downloaded.

**See the full results file the chart is made from**: **Download** › **Results file data** › **Download**. A **RESULTS FILE** (fr: FICHIER DE RÉSULTATS; pt: FICHEIRO DE RESULTADOS) screen opens with the raw rows in a table. Its **Download** button saves the whole file, the round-arrow button reloads it, and the back arrow returns to the editor.

## The Data tab: what the chart shows

From top to bottom the **Data** tab has: **Metric** (fr: Indicateur; pt: Métrica), **Presentation type** (fr: Type de présentation; pt: Tipo de apresentação), **Filter (subset)** (fr: Filtre (sous-ensemble); pt: Filtro (subconjunto)) and **Display (disaggregate)** (fr: Affichage (désagréger); pt: Apresentação (desagregar)).

**See which indicator the chart uses**: the name under **Metric** at the top of **Data**. In a deck or report the metric cannot be swapped in the editor: insert a new visualization instead (or use the deck's or report's **Replace visualization**).

**Change the indicator of a saved visualization**: in **Data**, click **Change metric** (fr: Changer d'indicateur; pt: Mudar de métrica) beside **Metric**. It warns that nothing carries over (filters, disaggregations, style and captions all start fresh) and that the current version is kept in **History**; click **Choose a metric** (fr: Choisir un indicateur; pt: Escolher uma métrica) and pick it in the wizard (see "Insert a new visualization"). This button exists only in saved visualizations, for people who can edit them.

**Change the chart type**: in **Data** › **Presentation type**, choose **Table** (fr: Tableau; pt: Tabela), **Timeseries** (fr: Série chronologique; pt: Série temporal), **Bar chart** (fr: Graphique à barres; pt: Gráfico de barras), **Pie chart** (fr: Graphique circulaire; pt: Gráfico circular) or **Map** (fr: Carte; pt: Mapa). **Timeseries** is offered only when the indicator has time periods, and **Map** only when it has geographic areas. Switching type keeps the disaggregations the new type can use and moves each to a place it supports.

### Filters: show only part of the data

**Show only some regions, facilities, indicators…**
1. In **Data** › **Filter (subset)**, tick the checkbox named after the dimension (for example a region level or an indicator list).
2. In the list that opens under it, choose the values to keep (you can type to search).
3. Untick the checkbox to remove the filter.
Ticking a filter and choosing nothing keeps everything. A dimension with only one value in the data is not listed, unless a filter on it was already set.

**Show only some of the values (measures)**: only when the indicator has several values. In **Filter (subset)**, tick **Data values** (fr: Valeurs des données; pt: Valores dos dados) and choose the ones to keep.

**Show only a time period**
1. In **Data** › **Filter (subset)**, tick **Time period** (fr: Période; pt: Período). It starts on the last 12 months (or the last 4 quarters for quarterly data).
2. Choose how to set the period. The choices depend on the data:
   - Monthly data: **Last N months** (fr: Derniers N mois; pt: Últimos N meses), **From specific month to present** (fr: À partir d'un mois spécifique jusqu'à aujourd'hui; pt: De um mês específico até ao presente), **Last N full calendar years** (fr: Dernières N années civiles complètes; pt: Últimos N anos civis completos), **Last N full calendar quarters** (fr: Derniers N trimestres civils complets; pt: Últimos N trimestres civis completos) or **Custom** (fr: Personnalisé; pt: Personalizado).
   - Quarterly data: **Last N calendar quarters** (fr: Derniers N trimestres civils; pt: Últimos N trimestres civis), **From specific quarter** (fr: À partir d'un trimestre spécifique; pt: A partir de um trimestre específico) or **Custom**.
   - Yearly data: **Last year** (fr: Dernière année; pt: Último ano) or **Custom**.
3. Move the slider that appears: **Number of months** (fr: Nombre de mois; pt: Número de meses; 1 to 24), **Number of years** (fr: Nombre d'années; pt: Número de anos; 1 to 10), **Number of quarters** (fr: Nombre de trimestres; pt: Número de trimestres; 1 to 20), a single **From:** slider, or for **Custom** a two-handled slider showing "… to …".
4. Click **Update** (fr: Mettre à jour; pt: Atualizar) under the slider. Nothing changes until you do.

### Disaggregation: break the data down and choose where each part goes

**Show the data by region (or by any other dimension)**
1. In **Data** › **Display (disaggregate)**, tick the checkbox named after the dimension.
2. In the dropdown that appears under it, choose where it goes in the chart. The choices depend on the chart type:
   - **Table**: **Rows** (fr: Rangées; pt: Linhas), **Columns** (fr: Colonnes; pt: Colunas), **Row groups** (fr: Catégories de rangées; pt: Grupos de linhas), **Column groups** (fr: Groupes de colonnes; pt: Grupos de colunas), **Different charts (replicants)** (fr: Graphiques multiples (réplicants); pt: Gráficos diferentes (replicantes)).
   - **Timeseries**: **Lines** (fr: Lignes; pt: Linhas), **Grid** (fr: Grille; pt: Grelha), **Rows**, **Columns**, **Different charts (replicants)**.
   - **Bar chart**: **Bars** (fr: Barres; pt: Barras), **Series (sub-bars)** (fr: Series (sub-bars); pt: Séries (sub-barras)), **Grid**, **Rows**, **Columns**, **Different charts (replicants)**.
   - **Map**: **Map regions** (fr: Régions de la carte; pt: Regiões do mapa), **Grid**, **Rows**, **Columns**, **Different charts (replicants)**.
   - **Pie chart**: **Slices** (fr: Tranches; pt: Fatias), **Pies** (fr: Camemberts; pt: Circulares), **Grid**, **Rows**, **Columns**, **Different charts (replicants)**.
3. Untick the checkbox to stop breaking the data down by it.
In charts and maps, **Grid** draws one small chart per value. Two dimensions cannot go to the same place: the preview then says "You have two disaggregators with the same display option" until one is moved.

**Required dimensions**: some checkboxes are ticked and greyed with "(Required for this visualization)" (fr: Nécessaire pour cette visualisation; pt: Necessário para esta visualização). They cannot be removed, only placed with their dropdown.

**Where the values go** (only when the indicator has several values): **Data values** (fr: Valeurs des données; pt: Valores dos dados) is always ticked in **Display (disaggregate)**; its dropdown places them like any dimension (all places except **Different charts (replicants)** and **Map regions**).

**Why a checkbox is greyed out**: an orange note under it says why: **Disabled (filtered to single value)** (fr: Désactivé (filtré à une seule valeur); pt: Desativado (filtrado para um único valor)), **Disabled (single value in data)** (fr: Désactivé (valeur unique dans les données); pt: Desativado (valor único nos dados)), **Disabled (single period)** (fr: Désactivé (période unique); pt: Desativado (período único)) or **Disabled (single year)** (fr: Désactivé (année unique); pt: Desativado (ano único)). Widen the filter to use it.

**Add a national (or overall) total row**: only for geographic and facility dimensions. Under the dimension's dropdown, tick **Include National results** (fr: Inclure les résultats nationaux; pt: Incluir resultados nacionais). Depending on the dimension and filters it may instead read **Include results for all facilities** (fr: Inclure les résultats de tous les établissements; pt: Incluir resultados de todos os estabelecimentos) or "Include … results" naming an area level. Then choose whether it sits at the **Start** (fr: Début; pt: Início) or **End** (fr: Fin; pt: Fim). Only one dimension can have it at a time. For indicators whose values cannot be added up it is greyed with "Not available for this metric (values cannot be aggregated across groups)".

**Make one chart per region, indicator, etc. (replicants)**
1. In **Display (disaggregate)**, tick the dimension and choose **Different charts (replicants)** in its dropdown.
2. A picker named after the dimension appears above the preview. Choose the value to show, or step through them with the ‹ and › arrows beside it.
In a deck or report the chart shows the value chosen here. Type **REPLICANT** in a caption to print that value's name (see the Text tab).

## The Presentation tab: how the chart looks

The **Presentation** tab changes with the chart type. Its sections are headed **Display** (fr: Affichage; pt: Exibição), **Sorting** (fr: Tri; pt: Ordenação), **Colors** (fr: Couleurs; pt: Cores), **Conditional formatting** (fr: Mise en forme conditionnelle; pt: Formatação condicional), **Labels** (fr: Étiquettes; pt: Rótulos), **Axis** (fr: Axe; pt: Eixo) and **Custom value order** (fr: Ordre personnalisé des valeurs; pt: Ordem personalizada dos valores), but each type shows only some of them.

**How many small charts per row** (only when something is placed on **Grid**): at the top, **Number of grid columns** (fr: Nombre de colonnes de grille; pt: Número de colunas da grelha). Untick **Auto** (fr: Auto; pt: Auto) and move the **Columns** (fr: Colonnes; pt: Colunas) slider (1 to 10).

### Timeseries

**Special chart types** (only for some indicators, such as coverage and service disruption results): a **Chart mode** (fr: Mode de graphique; pt: Modo de gráfico) box at the top offers **Standard** (fr: Standard; pt: Padrão), **Special coverage chart** (fr: Graphique de couverture spéciale; pt: Gráfico de cobertura especial), **Special percent change chart** (fr: Graphique de variation spéciale en pourcentage; pt: Gráfico de variação percentual especial), **Special disruptions chart** (fr: Graphique de perturbations spécial; pt: Gráfico de perturbações especial) and **Special disruptions chart (Bayesian)** (fr: Graphique de perturbations spécial (bayésien); pt: Gráfico de perturbações especial (bayesiano)). Each special mode shows a shorter list of options:
- **Special coverage chart**: only the **Axis** options.
- **Special percent change chart**: **Period**; **Threshold value** (fr: Valeur du seuil; pt: Valor do limiar; 0 to 25%) and **Invert red/green for higher/lower** (fr: Inverser rouge/vert pour plus élevé/plus bas; pt: Inverter vermelho/verde para superior/inferior); **Show data labels** with **Only show data labels on bars exceeding threshold** (fr: Afficher seulement les étiquettes de données sur les barres dépassant le seuil; pt: Mostrar apenas rótulos de dados nas barras que excedem o limiar); and the **Axis** options.
- **Special disruptions chart**: **Period**, **Invert red/green for surplus/disruptions** (fr: Inverser rouge/vert pour excédents/perturbations; pt: Inverter vermelho/verde para excedentes/perturbações), **Show data labels** and the **Axis** options. The Bayesian one has **Invert red/green for surplus/deficit** (fr: Inverser rouge/vert pour excédent/déficit; pt: Inverter vermelho/verde para excedente/défice) instead.

**Monthly, quarterly or yearly points**: **Presentation** › **Display** › **Period** (fr: Période; pt: Período): **Monthly** (fr: Mensuel; pt: Mensal), **Quarterly** (fr: Trimestriel; pt: Trimestral) or **Yearly** (fr: Annuellement; pt: Anual). Only the periods the indicator has are offered.

**Lines or bars**: **Display format** (fr: Format d'affichage; pt: Formato de exibição): **Lines** (fr: Lignes; pt: Linhas) or **Bars** (fr: Barres; pt: Barras). With **Bars**, tick **Stacked bars** (fr: Histogramme empilé; pt: Barras empilhadas) to stack them. With **Lines**, tick **Add points** (fr: Ajouter des points; pt: Adicionar pontos) or **Fill area** (fr: Remplir la zone; pt: Preencher a área).

**Decimal places**: **Decimal places** (fr: Décimales; pt: Casas decimais): 0, 1, 2 or 3 (not offered for rates per 10,000).

**Hide the legend**: tick **Hide legend** (fr: Masquer la légende; pt: Ocultar legenda).

The standard timeseries then has the same **Colors**, **Conditional formatting**, **Labels** and **Axis** sections as the bar chart (below).

### Bar chart

**Bars, points or lines**: **Presentation** › **Display** › **Display format** (fr: Format d'affichage; pt: Formato de exibição): **Bars** (fr: Barres; pt: Barras), **Points** (fr: Points; pt: Pontos) or **Lines** (fr: Lignes; pt: Linhas). Then, for bars, **Stacked bars** (fr: Histogramme empilé; pt: Barras empilhadas); for points, **Add connectors** (fr: Ajouter des connecteurs; pt: Adicionar conectores); for lines, **Add points** and **Fill area** (fr: Remplir la zone; pt: Preencher área).

**Horizontal bars**: tick **Horizontal** (fr: Horizontal; pt: Horizontal).

**Turn the labels under the bars sideways** (only when not horizontal): tick **Vertical tick labels** (fr: Étiquettes de graduation verticales; pt: Rótulos de graduação verticais).

**Hide the legend**: tick **Hide legend** (fr: Masquer la légende; pt: Ocultar legenda).

**Sort the bars from highest to lowest**: **Sorting** › **Sort indicator values** (fr: Trier les valeurs des indicateurs; pt: Ordenar valores dos indicadores), tick **Descending** (fr: Décroissant; pt: Descendente) or **Ascending** (fr: Croissant; pt: Ascendente). Untick to go back to the normal order.

### Colours, labels and axis (bar charts and timeseries)

**Change the colours**: **Colors** › **Color scale** (fr: Échelle de couleurs; pt: Escala de cores): **Discrete 1** (fr: Discret 1; pt: Discreto 1), **Discrete 2** (fr: Discret 2; pt: Discreto 2), **Red-green** (fr: Rouge-vert; pt: Vermelho-verde), **Blue-green** (fr: Bleu-vert; pt: Azul-verde), **Single grey** (fr: Gris simple; pt: Cinzento único) or **Custom colours** (fr: Couleurs personnalisées; pt: Cores personalizadas).

**Pick your own colours**
1. **Colors** › **Color scale** › **Custom colours**.
2. Click **Set custom colours** (fr: Définir des couleurs personnalisées; pt: Definir cores personalizadas).
3. In **Custom series colors** (fr: Couleurs de séries personnalisées; pt: Cores de séries personalizadas), set colour 1, 2, 3… in order with each colour box; **Add** (fr: Ajouter; pt: Adicionar) adds one, the bin removes one (at least one stays).
4. Click **Save** (fr: Sauvegarder; pt: Guardar).

**Choose what the colours follow**: **Colors** › **Color scale mapping** (fr: Correspondance de l'échelle de couleurs; pt: Correspondência da escala de cores): **Series (lines/bars)** (fr: Séries (lignes/barres); pt: Séries (linhas/barras)) for timeseries or **Series (sub-bars)** (fr: Series (sub-bars); pt: Séries (sub-barras)) for bar charts, **Grid cells** (fr: Cellules de la grille; pt: Células da grelha), **Column groups** (fr: Groupes de colonnes; pt: Grupos de colunas) or **Row groups** (fr: Groupes de lignes; pt: Grupos de linhas).

**Show the numbers on the chart**: **Labels** › tick **Show data labels** (fr: Afficher les étiquettes de données; pt: Mostrar rótulos de dados), then choose **Decimal places** (fr: Décimales; pt: Casas decimais).

**Axis options**: in **Axis**,
- **Force y-axis max of 100%** (fr: Forcer le maximum de l'axe Y à 100 %; pt: Forçar máximo do eixo Y de 100%): only for percentages.
- **Allow auto y-axis min** (fr: Autoriser le minimum automatique de l'axe Y; pt: Permitir mínimo automático do eixo Y): lets the axis start above zero.
- **Allow individual row limits** (fr: Autoriser des limites par ligne; pt: Permitir limites individuais por linha): each row of small charts gets its own axis range.

### Table

**Presentation** › **Display** (fr: Affichage; pt: Apresentação) has:
- **Allow vertical column headers** (fr: Autoriser les en-têtes de colonnes verticales; pt: Permitir cabeçalhos de coluna verticais).
- **Show sample sizes in column headers** (fr: Afficher les tailles d'échantillon dans les en-têtes de colonnes; pt: Mostrar tamanhos de amostra nos cabeçalhos das colunas): only for facility survey (HFA) indicators.
- **Decimal places** (fr: Décimales; pt: Casas decimais): 0 to 3.
- **Hide legend** (fr: Masquer la légende; pt: Ocultar legenda): only once conditional formatting is on.
Then **Conditional formatting** to colour the cells (below). Rows, columns and groups are set in **Data** › **Display (disaggregate)**.

### Map

**Presentation** › **Display**:
- **Map projection** (fr: Projection cartographique; pt: Projeção cartográfica): **Equirectangular** (fr: Équirectangulaire; pt: Equirretangular), **Mercator** (fr: Mercator; pt: Mercator) or **Natural Earth** (fr: Natural Earth; pt: Natural Earth).
- **Hide legend** (fr: Masquer la légende; pt: Ocultar legenda).

**Colour the map**: maps are coloured only through **Conditional formatting** (below); there is no Colors section for maps.

**Names and numbers on the map**: in **Labels**, tick **Show region labels** (fr: Afficher les noms de région; pt: Mostrar rótulos de região) and/or **Show data labels** (fr: Afficher les étiquettes de données; pt: Mostrar rótulos de dados). Then **Label placement** (fr: Placement des étiquettes; pt: Posicionamento dos rótulos): **Center** (fr: Centre; pt: Centro), **Callout** (fr: Légende; pt: Chamada) or **Auto** (fr: Auto; pt: Automático); and, for data labels, **Decimal places**.

**Which areas the map shows**: put the area level on **Map regions** in **Data** › **Display (disaggregate)**, and use **Filter (subset)** to limit them.

### Pie chart

**Presentation** › **Display**:
- **Shape** (fr: Forme; pt: Forma): **Pie** (fr: Camembert; pt: Circular) or **Doughnut** (fr: Anneau; pt: Anel). With **Doughnut**, tick **Show value in centre** (fr: Afficher la valeur au centre; pt: Mostrar o valor no centro).
- **Show each value against 100%** (fr: Afficher chaque valeur sur 100 %; pt: Mostrar cada valor sobre 100%): only for percentages; each pie shows its value as a share of a full circle.
- **Hide legend** (fr: Masquer la légende; pt: Ocultar legenda).

**Sorting**: **Sort slices by value** (fr: Trier les tranches par valeur; pt: Ordenar fatias por valor): **Descending** or **Ascending**. Tick **Group small slices** (fr: Regrouper les petites tranches; pt: Agrupar fatias pequenas) and move **Group slices below** (fr: Regrouper les tranches sous; pt: Agrupar fatias abaixo de; 1% to 20%) to merge small slices into one.

**Labels**: **Show data labels**, then **Decimal places**.

**Colors**: **Color scale** with the same choices as bar charts, including **Custom colours** › **Set custom colours**. Pies have no conditional formatting.

### Conditional formatting (colour by value)

For bar charts, standard timeseries, tables and maps. In **Presentation** › **Conditional formatting**, click one of the buttons:
- **Off** (fr: Désactivé; pt: Desativado): no colouring by value.
- **Indicator** (fr: Indicateur; pt: Indicador): only for some indicators. Each value is coloured by its own indicator's rule, set in the instance's indicator dictionary; the legend shows the bands.
- **Scale** (fr: Échelle; pt: Escala): a colour gradient.
- **Thresholds** (fr: Seuils; pt: Limiares): fixed colour bands between cut-off values.

**Colour by a gradient (Scale)**
1. Click **Scale**.
2. Choose a **Palette** (fr: Palette; pt: Paleta), for example "Red → Yellow → Green", "Blues" or "Viridis" (the palette names are shown in English), or **Custom** (fr: Personnalisé; pt: Personalizado) to pick **From** (fr: Départ; pt: De) and **To** (fr: Arrivée; pt: Para) colours; tick **Diverging (mid)** (fr: Divergent (milieu); pt: Divergente (meio)) to add a **Mid** (fr: Milieu; pt: Meio) colour.
3. Optional: **Reverse** (fr: Inverser; pt: Inverter) flips the colours; **Scale type** (fr: Type d'échelle; pt: Tipo de escala) **Continuous** (fr: Continue; pt: Contínua) or **Discrete** (fr: Discrète; pt: Discreta), with **Number of steps** (fr: Nombre de paliers; pt: Número de passos; 2 to 10) for discrete; **Fix value range** (fr: Fixer la plage de valeurs; pt: Fixar intervalo de valores) to type a **Min** and **Max** instead of using the data's own range.

**Colour by cut-offs, e.g. red below 80%, green above 90% (Thresholds)**
1. Click **Thresholds**. It starts on 90% / 80% cut-offs.
2. Pick a **Preset** (fr: Préréglage; pt: Predefinição): **90% / 80% cutoffs**, **80% / 70% cutoffs**, **10% / 20% cutoffs (reverse)**, **5% / 10% cutoffs (reverse)**, **1% / 3% cutoffs (reverse)**, **±10% deviation**, **Diverging ±1% / ±2% / ±5%**, **Diverging ±2% / ±5% / ±10%** or **Diverging ±5% / ±10% / ±20%** (fr: Seuils 90 % / 80 %…, Écart de ±10 %, Divergent ±1 % / ±2 % / ±5 %…; pt: Limiares 90% / 80%…, Desvio de ±10%, Divergente ±1% / ±2% / ±5%…). Once you edit the bands it shows **Custom**.
3. Choose **Direction** (fr: Direction; pt: Direção): **Higher is better** (fr: Plus élevé = meilleur; pt: Mais alto é melhor) or **Lower is better** (fr: Plus bas = meilleur; pt: Mais baixo é melhor).
4. Edit the bands: type each cut-off value in the box between two bands and click a band's colour box to change its colour. **+ Add cutoff** (fr: + Ajouter un seuil; pt: + Adicionar limiar) adds a band; the × on a band removes it (at least two stay).

### Put the values in your own order

**Custom value order** (fr: Ordre personnalisé des valeurs; pt: Ordem personalizada dos valores), at the bottom of **Presentation** for every type except maps; it appears once a shown dimension has two or more values.
1. Click **Set order** (fr: Définir l'ordre; pt: Definir ordem) beside the dimension (it reads **Edit order** (fr: Modifier l'ordre; pt: Editar ordem) when an order exists).
2. Drag the values into the order you want. With more than 20 values a **Search values** (fr: Rechercher des valeurs; pt: Pesquisar valores) box appears; while searching, use the up and down arrows (**Move to top** / **Move to bottom**; fr: Déplacer en haut / en bas; pt: Mover para o topo / o fim).
3. Click **Save** (fr: Sauvegarder; pt: Guardar).
The × beside the button clears the order (it asks first: **Clear custom order?**). An orange note explains when the order is not used, for example **Not applied while sorted by value** (fr: Non appliqué lorsque trié par valeur; pt: Não aplicado quando ordenado por valor): turn off **Sorting** to use it.

## The Text tab: captions and footnote

**Add a title, sub-title or footnote**: in **Text**, type in **Caption** (fr: Titre; pt: Legenda), **Sub-caption** (fr: Sous-titre; pt: Sublegenda) or **Footnote** (fr: Note de bas de page; pt: Nota de rodapé). Leave a box empty to show nothing there. While co-editing live, colleagues' cursors show in these boxes.

**Words that fill themselves in**: type them exactly as written, in capitals with underscores:
- **DATE_RANGE** (or PLAGE_DE_DATES, or INTERVALO_DE_DATAS) puts in the date range of the data shown. It currently works only for timeseries.
- **REPLICANT** puts in the name of the value being shown (an indicator or an area, for example). It works only when a dimension is set to **Different charts (replicants)**.

## Insert a new visualization (the wizard)

In a deck or report, the insert or replace buttons offer **New visualization…** (fr: Nouvelle visualisation…; pt: Nova visualização…) or **Existing visualization…** (fr: Visualisation existante…; pt: Visualização existente…). **New visualization…** opens **Insert visualization** (fr: Insérer une visualisation; pt: Inserir visualização) with three steps shown at the top: **Metric** (fr: Métrique; pt: Métrica), **Presets** (fr: Préréglages; pt: Predefinições) and **Configure** (fr: Configurer; pt: Configurar). Move with **Next** (fr: Suivant; pt: Seguinte) and **Back** (fr: Retour; pt: Voltar); Enter also goes to the next step.

**Step 1, Metric**
1. On the left, pick a group: **Primary results** (fr: Résultats principaux; pt: Resultados principais), **All modules** (fr: Tous les modules; pt: Todos os módulos), or one module (listed under its family). The number beside each is how many indicators it holds.
2. Click an indicator's card. A card can say how many presets it has. Greyed cards are not available in this results package (hover to see why).
3. Some cards list levels under **Select geographic level:** (fr: Sélectionnez le niveau géographique :; pt: Selecione o nível geográfico:): click the level you want (**Default** (fr: Par défaut; pt: Predefinição) is the indicator's normal level).
4. Click **Next**.

**Step 2, Presets**: previews of ready-made charts for that indicator, drawn with your data. Click one, then **Insert** (fr: Insérer; pt: Inserir); the Configure step is skipped. Or click **Custom** (fr: Personnalisé; pt: Personalizado), "Configure manually", then **Next**.

**Step 3, Configure** (only after **Custom**)
1. Under **Visualization type** (fr: Type de visualisation; pt: Tipo de visualização), click **Table** (fr: Tableau; pt: Tabela), **Time series** (fr: Série temporelle; pt: Série temporal), **Bar chart** (fr: Graphique en barres; pt: Gráfico de barras), **Pie chart** (fr: Graphique circulaire; pt: Gráfico circular) or **Map** (fr: Carte; pt: Mapa). Greyed types say why when hovered: **Requires period disaggregation** (fr: Nécessite une désagrégation par période; pt: Requer desagregação por período) or **Requires area disaggregation** (fr: Nécessite une désagrégation par zone; pt: Requer desagregação por zona).
2. Under **Disaggregate by** (fr: Désagréger par; pt: Desagregar por), tick the dimensions to break the data down by. Those marked "(required)" (fr: requis; pt: obrigatório) are always included.
3. Click **Insert** (fr: Insérer; pt: Inserir).
Everything chosen here can be changed afterwards in the editor (**Edit visualization**).

**Copy a saved visualization into a deck or report**
1. Choose **Existing visualization…**. The **Insert existing visualization** (fr: Insérer une visualisation existante; pt: Inserir visualização existente) window lists saved visualizations, newest first, with previews; each shows the package and scope it was made from.
2. Type in **Search visualizations** (fr: Rechercher des visualisations; pt: Pesquisar visualizações) to find one by name, and click it.
3. Click **Insert a copy** (fr: Insérer une copie; pt: Inserir uma cópia).
The copy and the saved visualization do not change each other afterwards. A card saying "Its metric is not in this results package" cannot be used here. With no saved visualizations yet, the window says to make one on the Products page with **New** › **New visualization**.

## Out-of-date charts

A chart made from a different results package or scope than its deck or report is marked "From <package> · <scope>". People who can edit see **Update to <package>** (fr: Mettre à jour vers…; pt: Atualizar para…) there: it rebuilds the chart from the current package with the same settings. If that is impossible (for example the indicator is not in the new package), the reason is shown in place and the old chart is kept. In the Products list, a saved visualization in this state shows an **Out of date** (fr: Pas à jour; pt: Desatualizada) badge; clicking it updates the visualization for people who can edit it.

## When the preview shows a message instead of a chart

- **"You have two disaggregators with the same display option"**: two dimensions in **Display (disaggregate)** are set to the same place. Change one dropdown.
- **"You must select a replicant"**: choose a value in the picker above the preview.
- **"Too many data points selected…"**: the chart would have more than 20,000 points. Add filters in **Filter (subset)** (a shorter **Time period**, fewer areas) or untick some disaggregations.
- **"No data available with current filter selection."**: the filters leave nothing. Remove or widen a filter.
