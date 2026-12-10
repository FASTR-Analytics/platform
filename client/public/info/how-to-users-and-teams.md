# How to do things yourself with users, permissions, scopes and teams

This guide is for answering a user who asks how to do something **themselves** with the people of this instance: adding and removing users, giving permissions, limiting what data someone sees, and grouping people into teams. Answer with numbered steps naming the controls exactly as the app labels them. Every label below is written in English, followed by its French and Portuguese in brackets: **Users** (fr: Utilisateurs; pt: Utilizadores). Use the labels of the language the user writes in, in bold. Do not mention file names, code or internal names: the user works with the buttons and pages. You are told nothing about who is in this instance, what permissions anyone holds or which teams exist, and you have no tools to change users or teams: never guess a person's access, and do not offer to do any of this for the user. Only the user's own clicks belong in the answer.

Most of this is for **instance administrators** and people with the **Configure users** permission (user managers). Someone with only **View users** sees the list and each person's page but no buttons to change anything. Someone with neither does not see the **Users** page at all. If a user cannot find a control below, they probably lack the permission: say so, and suggest they ask an instance administrator.

## The screen

- **The Users page**: click **Users** (fr: Utilisateurs; pt: Utilizadores) in the menu down the left side of the window. It is there only for people with **View users** (or **Configure users**, or administrators).
- **Toolbar above the list**: a **Search** (fr: Rechercher; pt: Pesquisar) box on the left, the number of users, and on the right the buttons **Download** (fr: Télécharger; pt: Transferir), **Batch import** (fr: Importation groupée; pt: Importação em lote), **Teams** (fr: Équipes; pt: Equipas) and **Add users** (fr: Ajouter des utilisateurs; pt: Adicionar utilizadores). Only **Download** is there for everyone; the other three need **Configure users**.
- **The list's columns**: **Name** (fr: Nom; pt: Nome), **Email** (fr: E-mail; pt: E-mail), **Last active** (fr: Dernière activité; pt: Última atividade), **Status** (fr: Statut; pt: Estado), **Scopes** (fr: Portées; pt: Âmbitos) and **Teams** (fr: Équipes; pt: Equipas). The list starts with the most recently active people first; click a column heading to sort by it.
  - **Status** shows **Instance administrator** (fr: Administrateur d'instance; pt: Administrador da instância), **Contact person** (fr: Personne de contact; pt: Pessoa de contacto), the person's permissions by name, or **No special permissions** (fr: Aucune permission spéciale; pt: Sem permissões especiais).
  - **Scopes** shows **All data** (fr: Toutes les données; pt: Todos os dados), the names of the scopes the person is limited to, or **No scopes** (fr: Aucune portée; pt: Nenhum âmbito).
  - **Last active** says **Never** (fr: Jamais; pt: Nunca) for someone who has not used the app yet.
- **A person's page**: click their row. The page is headed **User profile for** (fr: Profil utilisateur de; pt: Perfil de utilizador de) and their email, with a back arrow at the top left.

## Finding people

**Search for someone**: type part of their name, email or a team name in the **Search** box above the list.

**Show only some people** (for example only administrators, or only one team's members): the **Status**, **Scopes** and **Teams** column headings each have a filter button. Click it, tick the values to keep (**Select all** (fr: Tout sélectionner; pt: Selecionar tudo) ticks them all), or click **Clear filter** (fr: Effacer le filtre; pt: Limpar filtro) to show everyone again. In the **Teams** filter, **No team** (fr: Aucune équipe; pt: Sem equipa) finds people in no team.

**Download the list**: **Download** (fr: Télécharger; pt: Transferir) saves a spreadsheet file (CSV) of every user, with their email, whether they are an administrator, and their teams. It saves everyone, not only the people a search or filter shows. To save only some people, select them (see below) and click **Download users** (fr: Télécharger les utilisateurs; pt: Transferir utilizadores).

## Acting on several people at once

1. Tick the box at the start of each person's row (the box in the heading row ticks every row shown).
2. Above the list, "Selected:" (fr: Sélection :; pt: Seleção:) shows how many, followed by the actions you are allowed to use:
   - **Make admin** (fr: Attribuer le rôle d'administrateur; pt: Tornar administrador) and **Make non-admin** (fr: Retirer le rôle d'administrateur; pt: Remover administrador): instance administrators only.
   - **Edit permissions** (fr: Modifier les droits d'accès; pt: Editar permissões): see "Change permissions for several people".
   - **Edit scopes** (fr: Modifier les portées; pt: Editar âmbitos): see "Limit what data people see".
   - **Add to team** (fr: Ajouter à une équipe; pt: Adicionar a uma equipa): see Teams.
   - **Download users** (fr: Télécharger les utilisateurs; pt: Transferir utilizadores): everyone can use this.
   - **Remove** (fr: Supprimer; pt: Remover): removes the selected users (it asks first; click **Confirm** (fr: Confirmer; pt: Confirmar)).
   - **Clear selection** (fr: Effacer la sélection; pt: Limpar seleção) unticks everyone.

All of these except **Download users** need **Configure users**. Nobody can change their own permissions, scopes or administrator role, or remove themselves, so your own row is skipped by those actions; someone who is not an administrator cannot change an administrator, so those rows are skipped too.

## Adding and removing users

**Add a user** (needs **Configure users**)
1. On the **Users** page, click **Add users** (fr: Ajouter des utilisateurs; pt: Adicionar utilizadores).
2. In the **Add new user** (fr: Ajouter un utilisateur; pt: Adicionar novo utilizador) window, type the person's email in the **Email** box. To add several people at once, separate the emails with a comma, a semicolon or a new line; the emails found are listed underneath.
3. Click **Save** (fr: Sauvegarder; pt: Guardar).

A new user starts with no special permissions and **All data**. They sign in with that email address. To give them more, open their page (see "Change one person's permissions").

**Add many users from a file** (needs **Configure users**)
1. Prepare a CSV file whose first row has the headings `email, is_global_admin`, then one row per person, for example `user@example.com,false`. Put `true` in the second column only for people who should be instance administrators; anything other than `true` or `false` is refused.
2. On the **Users** page, click **Batch import** (fr: Importation groupée; pt: Importação em lote).
3. In the **Batch import users** (fr: Importation groupée d'utilisateurs; pt: Importação em lote de utilizadores) window, click **Upload new CSV file** (fr: Téléverser un nouveau fichier CSV; pt: Carregar novo ficheiro CSV) to choose your file, or pick a CSV file already in the instance under **Or select existing CSV file** (fr: Ou sélectionner un fichier CSV existant; pt: Ou selecionar um ficheiro CSV existente).
4. Click **Process CSV** (fr: Traiter le CSV; pt: Processar CSV).

Things to know about the file:
- People already in the instance who are in the file keep their account, but their administrator setting becomes what the file says: `false` takes an existing administrator's role away.
- Only an instance administrator may import a file with `true` in it. Someone who is not an administrator cannot import a file that lists themselves or an existing administrator.
- **Replace all existing users (DANGEROUS)** (fr: Remplacer tous les utilisateurs existants (DANGEREUX); pt: Substituir todos os utilizadores existentes (PERIGOSO)): when ticked, everyone **not** in the file is removed from the instance. It only works if the person importing is in the file with `true`. Leave it unticked unless you mean to replace the whole list.

**Remove a user** (needs **Configure users**)
1. Click the person's row to open their page.
2. At the bottom, click **Remove this user** (fr: Supprimer cet utilisateur; pt: Remover este utilizador).
3. Click **Confirm** (fr: Confirmer; pt: Confirmar).
To remove several people, select their rows and click **Remove** above the list. Nobody can remove themselves, and only an administrator can remove an administrator.

**Change a user's name** (instance administrators only): open the person's page, click **Edit name** (fr: Modifier le nom; pt: Editar nome) at the right of **Login details** (fr: Identifiants; pt: Dados de início de sessão), change **First name** (fr: Prénom; pt: Nome próprio) and **Last name** (fr: Nom; pt: Apelido), then **Save** (fr: Sauvegarder; pt: Guardar). The new name applies to the person's account on every FASTR instance. The button is not shown on your own page.

There is no button here to change a user's email address.

## Permissions

There are four permissions. The app shows them only by name; this is what each one lets a person do:

- **Configure users** (fr: Configurer les utilisateurs; pt: Configurar os utilizadores): manage people. Add and remove users, change their permissions and scopes, and create and manage teams. It includes **View users**.
- **View users** (fr: Voir les utilisateurs; pt: Ver os utilizadores): see the **Users** page, the list of people and each person's page, without changing anything.
- **Configure data** (fr: Configurer les données; pt: Configurar os dados): change the instance's data on the **Data** page, and generate and delete results packages on the **Results** page. It includes **View data**.
- **View data** (fr: Voir les données; pt: Ver os dados): see the **Results** and **Data** pages.

Two more things decide what someone can do:
- An **instance administrator** has every permission and always sees all data, whatever the boxes say.
- A person **limited to some scopes** (see below) effectively has none of these four permissions, whatever the boxes say.

Access to individual slide decks, reports and visualizations is not a permission here: it is set on each product (see "Give a team access to a product").

**Change one person's permissions** (needs **Configure users**)
1. Click the person's row to open their page.
2. In **User Permissions** (fr: Droits d'accès de l'utilisateur; pt: Permissões do utilizador), tick or untick **Configure users**, **View users**, **Configure data** and **View data**.
3. Click **Save changes** (fr: Sauvegarder les modifications; pt: Guardar alterações), which appears at the top right of the box once something has changed.
The **User Permissions** box is not shown for administrators (they have everything), on your own page, or, for someone who is not an administrator, on an administrator's page.

**Change permissions for several people** (needs **Configure users**)
1. Tick the people's rows on the **Users** page and click **Edit permissions** (fr: Modifier les droits d'accès; pt: Editar permissões).
2. In the window **Edit permissions for N users**, click a permission to cycle it: "—" leaves it as each person has it, ✓ turns it on, ✗ turns it off.
3. Click **Save** (fr: Sauvegarder; pt: Guardar). Permissions left at "—" are not changed.

**Make someone an instance administrator, or take that away** (instance administrators only)
1. Open the person's page.
2. In **Instance permissions** (fr: Droits d'accès à l'instance; pt: Permissões da instância), which shows **Instance admin** (fr: Administrateur de l'instance; pt: Administrador da instância): **Yes** or **No**, click **Make admin** (fr: Attribuer le rôle d'administrateur; pt: Tornar administrador) or **Make non-admin** (fr: Retirer le rôle d'administrateur; pt: Remover administrador).
For several people, select their rows and use the same buttons above the list. You cannot take away your own administrator role; ask another administrator.

**Mark someone as the contact person** (instance administrators only): on their page, tick **Contact person** (fr: Personne de contact; pt: Pessoa de contacto) in the **Contact person** box. It saves at once, and their **Status** in the list shows **Contact person**.

## Limit what data people see (scopes)

A scope is a named part of the data (for example one region). By default everyone has **All data**. A person limited to some scopes sees only the products made from one of those scopes and reads data only through them, in **Explore** too. They cannot view or configure data, view logs or change scopes, whatever their permissions say. Administrators always have every scope.

**Limit one person** (needs **Configure users**)
1. Open the person's page.
2. In the **Scopes** (fr: Portées; pt: Âmbitos) box, untick **All data** (fr: Toutes les données; pt: Todos os dados).
3. Choose one or more scopes in the box that appears. Leaving it empty means the person sees no products at all.
4. Click **Save changes** (fr: Sauvegarder les modifications; pt: Guardar alterações) at the top right of the box.
To give back full access, tick **All data** again and **Save changes**. The **Scopes** box is not shown for administrators, on your own page, or, for someone who is not an administrator, on an administrator's page.

**Limit several people at once** (needs **Configure users**)
1. Tick their rows and click **Edit scopes** (fr: Modifier les portées; pt: Editar âmbitos).
2. In **Edit scopes for N users**, leave **All data** ticked for full access, or untick it and choose the scopes.
3. Click **Save** (fr: Sauvegarder; pt: Guardar).
This replaces each selected person's scopes with what you chose. Selected administrators are not changed (the window says how many).

The scopes themselves are created and named on the **Scopes** (fr: Portées; pt: Âmbitos) page in the left-hand menu.

## Teams

A team is a group of people. Give a team access to a product and everyone in it has that access, including people who join later. Teams are managed by people with **Configure users**; anyone who can see the **Users** page can see which teams a person is in.

**Open the Teams page**: on the **Users** page, click **Teams** (fr: Équipes; pt: Equipas). The teams are listed on the left with their number of members; the selected team's details are on the right. The back arrow at the top left returns to the users.

**Create a team**
1. On the **Teams** page, click **New team** (fr: Nouvelle équipe; pt: Nova equipa) at the top.
2. Type a **Name** (fr: Nom; pt: Nome) and, if you like, a **Description (optional)** (fr: Description (facultative); pt: Descrição (opcional)).
3. Under **Members** (fr: Membres; pt: Membros), choose people one by one in **Add a person…** (fr: Ajouter une personne…; pt: Adicionar uma pessoa…). Each shows "Added when you save" until saved.
4. Click **Save** (fr: Sauvegarder; pt: Guardar) at the top left of the page. **Cancel** (fr: Annuler; pt: Cancelar) next to it throws the changes away.

**Rename a team or change its description**: click the team in the list on the left, change **Name** or **Description (optional)**, then **Save** at the top left.

**Add people to a team**
- On the **Teams** page: select the team, add each person with **Add a person…**, then **Save**. If the team already has access to products, it first tells you what the new members gain; click **Save** again to confirm.
- From the **Users** page, for several people: tick their rows, click **Add to team** (fr: Ajouter à une équipe; pt: Adicionar a uma equipa), choose the **Team** (fr: Équipe; pt: Equipa) and click **Add to team** (fr: Ajouter; pt: Adicionar). This only adds people; nobody is removed from any team.
- From one person's page: in the **Teams** (fr: Équipes; pt: Equipas) box, choose a team in **Add to a team…** (fr: Ajouter à une équipe…; pt: Adicionar a uma equipa…). It is saved at once (if the team gives access to products, confirm with **Add to team** (fr: Ajouter à l'équipe; pt: Adicionar à equipa)).

Someone who is not an administrator cannot add themselves to a team; they need another user manager or an administrator to do it.

**Remove someone from a team**
- On the **Teams** page: select the team, click the **×** (Remove from team; fr: Retirer de l'équipe; pt: Remover da equipa) on the person's row, then **Save**. They lose the access the team gives, even in a document they have open.
- From the person's page: click the **×** next to the team in the **Teams** box, then **Remove** (fr: Retirer; pt: Remover) to confirm. This is saved at once.

**Delete a team**: on the **Teams** page, select it, click **Delete team** (fr: Supprimer l'équipe; pt: Eliminar equipa) at the bottom, then **Confirm** (fr: Confirmer; pt: Confirmar). The people stay in the instance, but they lose the access the team gave them.

While a team has unsaved changes, **Save** and **Cancel** replace the back arrow. Clicking another team in the list asks "Discard the unsaved changes to this team?": click **Discard** (fr: Abandonner; pt: Rejeitar) to lose them, or cancel and **Save** first.

**See what a team can open**: select the team on the **Teams** page and look at **Products this team can access** (fr: Produits accessibles à cette équipe; pt: Produtos a que esta equipa tem acesso), which lists each product with **Can view** (fr: Peut consulter; pt: Pode ver) or **Can edit** (fr: Peut modifier; pt: Pode editar). Products you cannot open yourself are only counted, not named. A team's access cannot be changed here: it is changed on each product.

**See which teams one person is in**: open their page and look at the **Teams** box; each team says how many products it gives access to. For an administrator it says "Administrator: already has full access".

## Give a team access to a product

Teams get their access from the products themselves (slide decks, reports, visualizations), not from the Teams page.
1. On the product, open **Manage access…** (fr: Gérer l'accès…; pt: Gerir o acesso…) (in the product's menu on the **Products** page, or in the editor's **File** menu).
2. In **Add a person or team…** (fr: Ajouter une personne ou une équipe…; pt: Adicionar uma pessoa ou uma equipa…), teams are listed first, as "Team: name · number of members". Choose the team.
3. It is added with **Can view** (fr: Peut consulter; pt: Pode ver); change it to **Can edit** (fr: Peut modifier; pt: Pode editar) if the team should edit. The **×** (Remove access) takes the team off.
4. Click **Save** (fr: Sauvegarder; pt: Guardar).

When a person has access both on their own and through one or more teams, the highest level wins: their row says "Can edit through" and the team's name. Team members limited to scopes that do not include the product's scope still cannot open it; the team's row says how many members that is.
