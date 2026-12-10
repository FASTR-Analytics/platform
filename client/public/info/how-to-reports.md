# How to do things yourself in a report

This guide is for answering a user who asks how to do something **themselves** in the report editor: which menu, button or dropdown to use. Answer with numbered steps naming the controls exactly as the app labels them. Every label below is written in English, followed by its French and Portuguese in brackets: **Page** (fr: Page; pt: Página). Use the labels of the language the user writes in, in bold. Do not mention file names, code or the report's markdown syntax (no `:::` blocks or attributes): the user works with the menus and the page. Only the user's own clicks belong in the answer; if you could also do it for them with your tools, offer that in one line at the end.

Only people who can **edit** the report see the menus and toolbar. Someone who can only view it gets a **File** menu alone (Download, Email this file, Make a copy). If a user cannot find a control below, they may only have view access: say so.

Nothing needs saving: the report saves as you type (the status next to the title says "Live" or "Saved").

## The screen

- **Top row**: a back arrow, the report's name (click it to rename), the results package and scope chip, the save status, **Update all visualizations** (only when some charts are out of date) and **History**.
- **Menu row**: **File** (fr: Fichier; pt: Ficheiro), **Widgets** (fr: Widgets; pt: Widgets), **Figures** (fr: Figures; pt: Figuras) and **Page** (fr: Page; pt: Página). Sub-menus marked ▸ open when you hover them.
- **Toolbar row**: undo, redo and the text formatting controls. When a chart or image is selected, the toolbar shows that object's controls instead.
- **Left**: **Report tabs** (fr: Onglets du rapport; pt: Separadores do relatório), every heading of the report; click one to jump there. The arrow at its top hides it; the "Report tabs" button at the top-left of the page brings it back.
- **The page**: you type straight on the report's pages, which show exactly what the PDF will print.
- The AI chat opens from the **AI** (fr: IA; pt: IA) button on the right edge of the window.

## Text

**Headings and normal text**: put the cursor in the line, open the text style dropdown at the left of the toolbar (it shows the current style) and choose **Normal text** (fr: Texte normal; pt: Texto normal) or **Heading 1** to **Heading 4** (fr: Titre 1–4; pt: Título 1–4). Headings appear in Report tabs and in the table of contents.

**Bold, italic, underline**: select the text and click **B**, **I** or **U** in the toolbar (Bold / Italic / Underline; fr: Gras / Italique / Souligné; pt: Negrito / Itálico / Sublinhado).

**Text size**: select the text and use **−** and **+** either side of the size box, or click the number and choose **Default**, a size from 8 to 36, or type a **Custom** (fr: Autre; pt: Outro) size and press Enter.

**Text colour**: select the text, click the **A** with the coloured bar (Text colour; fr: Couleur du texte; pt: Cor do texto). **Theme colours** (Accent, Muted, Bad news, Caution, Good news, Note) follow the theme if it changes; **Fixed colours** and the **#hex** box do not. **None** removes the colour.

**Highlight**: select the text, click the **H** with the yellow line (Highlight; fr: Surlignage; pt: Realce) and pick a colour, or **None** to remove it.

**Link**: select the text and click the **↗** button (Link; fr: Lien; pt: Ligação), or press Ctrl+K, then type the web address over the "https://" it selects.

**Lists and quotes**: **Bulleted list** (fr: Liste à puces; pt: Lista com marcas), **Numbered list** (fr: Liste numérotée; pt: Lista numerada) and **Quote** (fr: Citation; pt: Citação) are the •, 1. and " buttons.

**Alignment**: put the cursor in a paragraph and click **Align left**, **Center**, **Align right** or **Justify** (fr: Aligner à gauche, Centrer, Aligner à droite, Justifier; pt: Alinhar à esquerda, Centrar, Alinhar à direita, Justificar).

**Find and replace**: Ctrl+F opens a search bar at the top of the editor.

**Undo / redo**: the arrows at the left of the toolbar, or Ctrl+Z / Ctrl+Shift+Z. They undo only your own changes, not your collaborators'.

## Charts (visualizations) and images

**Add a chart**
1. Put the cursor where the chart should go.
2. Click **Figures** (fr: Figures; pt: Figuras) and choose **New visualization…** (fr: Nouvelle visualisation…; pt: Nova visualização…) to build one in steps (**Metric**, **Presets**, then **Configure**; finish with **Insert**), or **Existing visualization…** (fr: Visualisation existante…; pt: Visualização existente…) to copy one already saved (search for it, then **Insert a copy**). The copy and the saved one do not change each other.

**Change a chart** (its data, filters, type, colours, titles): click the chart on the page, then **Edit visualization** (fr: Modifier la visualisation; pt: Editar visualização) in the toolbar. The editor has the tabs **Data** (fr: Données; pt: Dados), **Presentation** (fr: Présentation; pt: Apresentação) and **Text** (fr: Texte; pt: Texto), with a preview.

**Other things you can do with a selected chart** (click it; the toolbar changes):
- **Replace visualization** (fr: Remplacer la visualisation; pt: Substituir visualização) › New or Existing visualization.
- **Size** (fr: Taille; pt: Tamanho): **Small**, **Medium**, **Full width** (the usual) or **Edge to edge** (fr: Petite, Moyenne, Pleine largeur, Bord à bord; pt: Pequena, Média, Largura total, De ponta a ponta).
- **Source** (fr: Source; pt: Fonte): type the source line printed under it, or tick **No source line** (fr: Pas de ligne de source; pt: Sem linha de fonte).
- **Delete** (fr: Supprimer; pt: Eliminar) removes it from the report.
- The caption above or below the chart is typed straight on the page (click "Caption…").

**Update charts that are out of date** (made from another results package or scope): click **Update to <package>** on the chart's badge, or **Update all visualizations (N)** (fr: Mettre à jour toutes les visualisations; pt: Atualizar todas as visualizações) in the top row.

**Add an image**
1. Put the cursor where it should go and click **Figures** › **Image…** (fr: Image…; pt: Imagem…).
2. Either **Upload image** (fr: Téléverser une image; pt: Carregar imagem) or choose one under **Image file**, add optional alt text, then **Insert** (fr: Insérer; pt: Inserir).
Click the image afterwards to swap the file (**Image file** or **Upload**), add **Alt text**, change its **Size** or **Source**, or **Delete** it.

## Tables

**Add a table**: **Widgets** › **Table** (fr: Tableau; pt: Tabela) ▸, move over the grid to choose columns × rows, and click.

**Edit a table**: click a cell and type; Enter or Tab finishes the cell. With the cursor in the table, the **Table** dropdown in the toolbar has a **Caption** box (a title over the table), **Insert row above / below**, **Insert column left / right**, **Delete row** and **Delete column** (fr: Insérer une ligne au-dessus / en dessous, Insérer une colonne à gauche / à droite, Supprimer la ligne / la colonne; pt: Inserir linha acima / abaixo, Inserir coluna à esquerda / à direita, Eliminar linha / coluna). Right-clicking a cell offers the same, plus **Delete table** (fr: Supprimer le tableau; pt: Eliminar tabela).

## Widgets (boxes, numbers, covers and other blocks)

Put the cursor on an empty line and open **Widgets** (fr: Widgets; pt: Widgets). Each item inserts a block at the cursor:
- **Callout** (fr: Encadré; pt: Destaque): a coloured box for a caveat or a key finding.
- **Tiles** (fr: Tuiles; pt: Mosaicos) ▸, **Statistic** (fr: Statistique; pt: Estatística) ▸ and **Columns** (fr: Colonnes; pt: Colunas) ▸: choose how many across (1 to 4) for a row of cards, of big-number stats, or of side-by-side columns.
- **Pull quote** (fr: Citation en exergue; pt: Citação em destaque), **Full-width band** (fr: Bandeau pleine largeur; pt: Faixa de largura total).
- **Cover page** (fr: Page de couverture; pt: Página de capa) ▸: pick a cover design. The official ones (Ministry bulletin, Letterhead, Seal, Ministry band) carry logos and ministry lines.
- **Logos…** (fr: Logos…; pt: Logótipos…): a row of logos (see below).
- **Signatures** (fr: Signatures; pt: Assinaturas): a sign-off block.
- **Numbered steps** (fr: Étapes numérotées; pt: Passos numerados) ▸: choose how many steps.
- **Table of contents** (fr: Table des matières; pt: Índice): lists the report's headings by itself.
- **Page break** (fr: Saut de page; pt: Quebra de página): starts a new page.
- **Page template** (fr: Modèle de page; pt: Modelo de página) ▸: a full designed page (Executive summary, Key findings, Scorecard, Timeline and others). It then asks whether it goes **Above** or **Below** the page you are on.
- **Table** ▸: see Tables.

**Change a widget**: put the cursor inside it. The toolbar then shows its name and its own dropdowns, for example **Kind** for a callout (Note, Info, Good news, Caution, Bad news), **Columns** for tiles, **Change** for a stat (Up, Down, Flat), **Layout** and **Size** for a cover, **Depth** for a table of contents, and **Background** (fr: Fond; pt: Fundo) for its colour. Type its title and text straight on the page (click the grey "Title…", "Value…" and similar prompts).

**Add or remove a tile, card, column or step**: right-click it and choose **Add … before**, **Add … after** or **Delete …** (for example **Add tile after**, fr: Ajouter une tuile après; pt: Adicionar mosaico depois). In a row of tiles or columns the same menu has **Columns** ▸ to change how many across.

**Delete any widget, table, chart or image**: right-click it and choose **Delete** (fr: Supprimer; pt: Eliminar).

**Page templates**: with the cursor in one, the toolbar's **Layout** dropdown changes its design (the content is kept) and lists anything missing, with **Add area** buttons. In an area that holds a list (findings, events, cards, stats) an **+ Add a …** button adds an item. Empty areas show **Add a visualization** or **Add a table**, or open the image dialog when clicked.

**Logos on a cover**: put the cursor in the cover and open **Logos** (fr: Logos; pt: Logótipos) in the toolbar. For **At the top** and **At the bottom** you can **Add logos…**, **Change logos…**, align them, size them (XS to XL), move them to the other edge, or **Remove these logos**. The logo picker shows the built-in FASTR logos and **Your images**, with **Upload logo** to add one; drag the chosen logos to reorder them.

**Colours of an official cover's title box, issue number and date**: cursor in the cover, then **Colours** (fr: Couleurs; pt: Cores) in the toolbar.

## The whole report's look and pages (the Page menu)

**Change the theme**: **Page** › **Theme** (fr: Thème; pt: Tema) ▸ and click a theme (Default, Minimal, Corporate, Ministry, Executive, Clinical, Editorial, Swiss, Bauhaus, Broadsheet, Assessment, Legacy). **All themes and saved styles…** (fr: Tous les thèmes et styles enregistrés…; pt: Todos os temas e estilos guardados…) opens large previews and the saved report styles ("Report backbones"); click one, then **Apply theme** (fr: Appliquer le thème; pt: Aplicar tema). Picking a theme removes any custom look the AI gave the report.

**Page background colour or photo**: **Page** › **Background** (fr: Fond; pt: Fundo) ▸. Pick a theme tone or a fixed colour, or under **Image** click **Choose…** for a photo; with a photo, **Overlay** (Darken, Lighten, None) keeps the text readable. The bin button removes the photo.

**A border round every page**: **Page** › **Page frame** (fr: Cadre de page; pt: Moldura da página) ▸. Pick **Line**, **Double**, **Bold**, **Heavy** or **Coloured edge** (**None** removes it), then its colour below.

**Landscape pages**: **Page** › **Orientation** ▸ › **Landscape** (fr: Paysage; pt: Horizontal). Pages are A4; there is no paper size or margin setting.

**Header, footer and page numbers**: **Page** › **Header and footer** (fr: En-tête et pied de page; pt: Cabeçalho e rodapé) ▸.
- **Header on every page**: text printed at the top of each page.
- **Footer text (instead of the title)**: replaces the report title at the foot of each page.
- Untick **Page number** (fr: Numéro de page; pt: Número da página) to remove page numbers, or **Report title** to remove the footer text.
- **Rule under the footer (colours)**: one or more colour codes for a striped line at the foot of each page (a flag's colours, for example).

**Numbered sections**: **Page** › tick **Numbered sections** (fr: Sections numérotées; pt: Secções numeradas) under Headings.

**Section headings as coloured bars**: **Page** › tick **Section headings as bars** (fr: Titres de section en bandeaux; pt: Títulos de secção em faixas). Then **Bar colour** (fr: Couleur des bandeaux; pt: Cor das faixas) ▸ appears just below: pick a theme tone, a fixed colour or type a #hex code. **None** gives the default dark bars.

**Numbered figures, captions above, a source line under every chart**: in **Page** under "Figures and tables", tick **Numbered figures and tables** (fr: Figures et tableaux numérotés; pt: Figuras e tabelas numeradas) and **Captions above figures** (fr: Légendes au-dessus des figures; pt: Legendas acima das figuras); **Figure source** ▸ sets the **Source line under every figure** (each chart's own Source overrides it).

**Vertical lines in tables**: in **Page** under "Figures and tables", tick **Vertical lines in tables** (fr: Lignes verticales dans les tableaux; pt: Linhas verticais nas tabelas). Every table in the report then has lines between its columns and at its sides, in the PDF and the Word file too. Untick it for tables with only lines under the rows.

**Word count and other counts**: **Page** › **Document details** (fr: Détails du document; pt: Detalhes do documento) ▸.

**Fonts, heading style and the report's own colours**: there is no menu for these. They come with the theme, or with a look the AI sets ("make the headings not bold", "use our brand colours"); a saved report style can also be edited from **All themes and saved styles…** (pencil on the style).

## File: download, email, access, copies

**Download**: **File** › **Download…** (fr: Télécharger…; pt: Transferir…), choose **PDF**, **Word (.docx)** or **HTML file (.html)**, then **Download**. The PDF has exactly the editor's pages; the Word file is plain and editable (covers, bands, tiles and stats become plain text).

**Email the report as a PDF**: **File** › **Email this file…** (fr: Envoyer par email…; pt: Enviar por email…). Tick people in the list and/or type addresses under **Additional emails**, add an optional **Message**, then **Send**. Up to 50 recipients.

**Rename it or move it to a folder**: **File** › **Rename…** (fr: Renommer…; pt: Mudar o nome…) for **Name** and **Folder**, or click the name in the top row.

**Give people access**: **File** › **Manage access…** (fr: Gérer l'accès…; pt: Gerir o acesso…). Add a person or team with **Can view** or **Can edit**, or change the general access, then **Save**.

**Make a copy**: **File** › **Make a copy…** (fr: Créer une copie…; pt: Criar uma cópia…).

**Change the results package or scope the charts come from**: click the package chip in the top row, choose the **Results package** and **Scope**, and **Save**. Then update the charts with **Update all visualizations**.

## History

**See or restore an earlier version**: click **History** (fr: Historique; pt: Histórico) in the top row. Pick a version on the left to preview it (**Compare with current** shows what changed), then **Restore** (fr: Restaurer; pt: Restaurar) to bring it back (the current report is saved as a version first) or **Restore as copy** (fr: Restaurer comme copie; pt: Restaurar como cópia) to make a new report from it.
