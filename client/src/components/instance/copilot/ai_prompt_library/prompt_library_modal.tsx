import { createMemo, createSignal, For, Show } from "solid-js";
import {
  AlertComponentProps,
  CollapsibleSection,
  createDeleteAction,
  createQuery,
  foldString,
  getSearchTokens,
  Icon,
  Input,
  matchesSearch,
  ModalContainer,
  openComponent,
  type StateHolder,
  StateHolderWrapper,
  TextArea,
} from "panther";
import { type APIResponseWithData, getLanguage, t3 } from "lib";
import type {
  FlattenedPrompt,
  ParseResult,
  PromptCategory,
  PromptItem,
} from "./types";
import type { CustomPrompt } from "lib";
import { parsePromptsMarkdown } from "./parse_prompts";
import { serverActions } from "~/server_actions";
import { instanceState } from "~/state/instance/t1_store";
import {
  SaveToPromptLibraryModal,
  type SaveToPromptLibraryResult,
} from "./save_to_prompt_library_modal";
import { isGlobalAdmin } from "~/state/instance/permissions";

type Props = {};

const PROMPT_HUB_BASE =
  "https://raw.githubusercontent.com/FASTR-Analytics/fastr-resource-hub/refs/heads/main";

// Never reports failure: a fetch or parse failure IS a parse result carrying
// the message the browse pane shows, so the custom prompts still render.
async function fetchPromptLibrary(): Promise<APIResponseWithData<ParseResult>> {
  const cacheBust = `?t=${Date.now()}`;
  try {
    let markdown: string | undefined;
    if (getLanguage() === "fr") {
      const frRes = await fetch(
        `${PROMPT_HUB_BASE}/prompts_fr.md${cacheBust}`,
        { cache: "no-store" },
      );
      if (frRes.ok) markdown = await frRes.text();
    }
    if (!markdown) {
      const enRes = await fetch(`${PROMPT_HUB_BASE}/prompts.md${cacheBust}`, {
        cache: "no-store",
      });
      if (!enRes.ok) throw new Error("Failed to load prompts");
      markdown = await enRes.text();
    }
    return { success: true, data: parsePromptsMarkdown(markdown) };
  } catch (err) {
    console.error("Failed to load prompt library:", err);
    return {
      success: true,
      data: {
        categories: [],
        status: "error",
        message: "Failed to load prompt library",
      },
    };
  }
}

export type PromptLibraryResult =
  | {
    action: "run_current" | "run_new";
    promptText: string;
  }
  | undefined;

export function PromptLibraryModal(
  p: AlertComponentProps<Props, PromptLibraryResult>,
) {
  const library = createQuery(() => fetchPromptLibrary());
  // Custom prompts have no SSE event, so the four mutations below refetch.
  const custom = createQuery(() => serverActions.getCustomPrompts({}));

  // One holder over both feeds: it gates the body and the footer, while the
  // search memos read each query so they stay reactive.
  const content = createMemo<StateHolder<true>>(() => {
    const lib = library.state();
    const cus = custom.state();
    if (lib.status === "loading" || cus.status === "loading") {
      return {
        status: "loading",
        msg: t3({
          en: "Loading prompts...",
          fr: "Chargement des prompts...",
          pt: "A carregar prompts...",
        }),
      };
    }
    if (lib.status === "error") {
      return { status: "error", err: lib.err };
    }
    if (cus.status === "error") {
      return { status: "error", err: cus.err };
    }
    return { status: "ready", data: true };
  });

  const [searchText, setSearchText] = createSignal("");
  const [selectedPrompt, setSelectedPrompt] = createSignal<
    FlattenedPrompt | null
  >(null);
  const [editedContent, setEditedContent] = createSignal("");

  const currentUserEmail = () => instanceState.currentUserEmail;

  // A prompt is searched by its title, content and category together. The
  // folded text is built once per prompt list, not per keystroke.
  const tokens = createMemo(() => getSearchTokens(searchText()));
  const libraryCategories = createMemo(() => {
    const st = library.state();
    if (st.status !== "ready") {
      return [];
    }
    return st.data.categories.map((cat) => ({
      cat,
      prompts: cat.prompts.map((prompt) => ({
        prompt,
        folded: foldString([prompt.title, prompt.content, cat.title].join(" ")),
      })),
    }));
  });
  // The parse status line, shown when nothing at all matched.
  const parseMessage = () => {
    const st = library.state();
    return st.status === "ready" ? st.data.message : "";
  };
  const searchableCustomPrompts = createMemo(() => {
    const st = custom.state();
    if (st.status !== "ready") {
      return [];
    }
    return st.data.map((prompt) => ({
      prompt,
      folded: foldString(
        [prompt.name, prompt.content, prompt.category].join(" "),
      ),
    }));
  });
  const matchingCustomPrompts = createMemo(() =>
    searchableCustomPrompts()
      .filter((entry) => matchesSearch(entry.folded, tokens()))
      .map((entry) => entry.prompt)
  );

  const filteredCategories = createMemo(() =>
    libraryCategories()
      .map(({ cat, prompts }) => ({
        ...cat,
        prompts: prompts
          .filter((entry) => matchesSearch(entry.folded, tokens()))
          .map((entry) => entry.prompt),
      }))
      .filter((cat) => tokens().length === 0 || cat.prompts.length > 0)
  );

  const myCustomPrompts = createMemo(() =>
    matchingCustomPrompts().filter(
      (pr) => pr.scope === "user" && pr.createdBy === currentUserEmail(),
    )
  );

  const countryCustomPrompts = createMemo(() =>
    matchingCustomPrompts().filter((pr) => pr.scope === "country")
  );

  const handleSelectPrompt = (prompt: PromptItem, category: string) => {
    setSelectedPrompt({ ...prompt, category });
    setEditedContent(prompt.content);
  };

  const handleSelectCustomPrompt = (prompt: CustomPrompt) => {
    setSelectedPrompt({
      id: prompt.id,
      title: prompt.name,
      content: prompt.content,
      category: prompt.category,
    });
    setEditedContent(prompt.content);
  };

  const handleBack = () => {
    setSelectedPrompt(null);
    setEditedContent("");
  };

  const handleRunCurrent = () => {
    p.close({ action: "run_current", promptText: editedContent() });
  };

  const handleRunNew = () => {
    p.close({ action: "run_new", promptText: editedContent() });
  };

  const handleSaveToLibrary = async () => {
    const result = await openComponent<
      { initialContent: string },
      SaveToPromptLibraryResult
    >({
      element: SaveToPromptLibraryModal,
      props: { initialContent: editedContent() },
    });
    if (result?.saved) {
      await custom.silentFetch();
    }
  };

  const handleNewCustomPrompt = async () => {
    const result = await openComponent<
      { initialContent: string },
      SaveToPromptLibraryResult
    >({
      element: SaveToPromptLibraryModal,
      props: { initialContent: "" },
    });
    if (result?.saved) {
      await custom.silentFetch();
    }
  };

  const handleEditCustomPrompt = async (prompt: CustomPrompt) => {
    const result = await openComponent<
      { initialContent: string; existingPrompt: CustomPrompt },
      SaveToPromptLibraryResult
    >({
      element: SaveToPromptLibraryModal,
      props: { initialContent: prompt.content, existingPrompt: prompt },
    });
    if (result?.saved) {
      await custom.silentFetch();
    }
  };

  const footer = () => {
    const status = content().status;
    if (status === "loading") {
      return {};
    }
    const onCancel = () => p.close(undefined);
    // Nothing to run or create against a failed load: Cancel is the way out.
    if (status === "error") {
      return { onCancel };
    }
    if (!selectedPrompt()) {
      return {
        onCancel,
        actions: [{
          label: t3({
            en: "Create custom prompt",
            fr: "Créer un prompt personnalisé",
            pt: "Criar prompt personalizado",
          }),
          onClick: handleNewCustomPrompt,
          iconName: "plus" as const,
        }],
      };
    }
    return {
      onCancel,
      actions: [
        {
          label: t3({ en: "Back", fr: "Retour", pt: "Voltar" }),
          onClick: handleBack,
          outline: true,
          iconName: "chevronLeft" as const,
        },
        {
          label: t3({
            en: "Save to library",
            fr: "Sauvegarder dans la bibliothèque",
            pt: "Guardar na biblioteca",
          }),
          onClick: () => void handleSaveToLibrary(),
          outline: true,
          iconName: "save" as const,
        },
        {
          label: t3({
            en: "Run as new chat",
            fr: "Exécuter dans un nouveau chat",
            pt: "Executar como nova conversa",
          }),
          onClick: handleRunNew,
          outline: true,
        },
        {
          label: t3({
            en: "Run in current chat",
            fr: "Exécuter dans le chat actuel",
            pt: "Executar na conversa atual",
          }),
          onClick: handleRunCurrent,
        },
      ],
    };
  };

  return (
    <ModalContainer
      title={selectedPrompt()
        ? t3({
          en: "Edit prompt",
          fr: "Modifier le prompt",
          pt: "Editar prompt",
        })
        : t3({
          en: "Prompt library",
          fr: "Bibliothèque de prompts",
          pt: "Biblioteca de prompts",
        })}
      width="xl"
      scroll="content"
      {...footer()}
    >
      <StateHolderWrapper state={content()}>
        {() => (
          <Show
            when={selectedPrompt()}
            fallback={
              <BrowsePhase
                searchText={searchText()}
                onSearchChange={setSearchText}
                filteredCategories={filteredCategories()}
                parseMessage={parseMessage()}
                onSelectPrompt={handleSelectPrompt}
                myCustomPrompts={myCustomPrompts()}
                countryCustomPrompts={countryCustomPrompts()}
                onSelectCustomPrompt={handleSelectCustomPrompt}
                onEditCustomPrompt={handleEditCustomPrompt}
                onPromptDeleted={() => void custom.silentFetch()}
                currentUserEmail={currentUserEmail()}
              />
            }
          >
            {(prompt) => (
              <EditPhase
                prompt={prompt()}
                editedContent={editedContent()}
                onContentChange={setEditedContent}
              />
            )}
          </Show>
        )}
      </StateHolderWrapper>
    </ModalContainer>
  );
}

type BrowsePhaseProps = {
  searchText: string;
  onSearchChange: (v: string) => void;
  filteredCategories: PromptCategory[];
  parseMessage: string;
  onSelectPrompt: (prompt: PromptItem, category: string) => void;
  myCustomPrompts: CustomPrompt[];
  countryCustomPrompts: CustomPrompt[];
  onSelectCustomPrompt: (prompt: CustomPrompt) => void;
  onEditCustomPrompt: (prompt: CustomPrompt) => void;
  onPromptDeleted: () => void;
  currentUserEmail: string;
};

function BrowsePhase(p: BrowsePhaseProps) {
  const isSearching = () => p.searchText.trim().length > 0;

  return (
    <>
      <Input
        value={p.searchText}
        onChange={p.onSearchChange}
        placeholder={t3({
          en: "Search prompts...",
          fr: "Rechercher des prompts...",
          pt: "Pesquisar prompts...",
        })}
        clearable
        autoFocus
        fullWidth
      />

      <div class="mt-3 flex-1 overflow-y-auto">
        <div class="flex flex-col gap-2">
          <Show when={p.myCustomPrompts.length > 0}>
            <CollapsibleSection
              title={
                <div class="flex items-center gap-2">
                  <span>
                    {t3({
                      en: "My prompts",
                      fr: "Mes prompts",
                      pt: "Os meus prompts",
                    })}
                  </span>
                  <span class="text-base-content-muted text-xs">
                    ({p.myCustomPrompts.length})
                  </span>
                </div>
              }
              defaultOpen={false}
              borderStyle="full"
              headerPad="sm"
            >
              <div>
                <For each={p.myCustomPrompts}>
                  {(prompt) => (
                    <CustomPromptItem
                      prompt={prompt}
                      onSelect={() => p.onSelectCustomPrompt(prompt)}
                      onEdit={() => p.onEditCustomPrompt(prompt)}
                      onDeleted={p.onPromptDeleted}
                      canEdit={true}
                    />
                  )}
                </For>
              </div>
            </CollapsibleSection>
          </Show>

          <Show when={p.countryCustomPrompts.length > 0}>
            <CollapsibleSection
              title={
                <div class="flex items-center gap-2">
                  <span>
                    {t3({
                      en: "Country prompts",
                      fr: "Prompts pays",
                      pt: "Prompts do país",
                    })}
                  </span>
                  <span class="text-base-content-muted text-xs">
                    ({p.countryCustomPrompts.length})
                  </span>
                </div>
              }
              defaultOpen={false}
              borderStyle="full"
              headerPad="sm"
            >
              <div>
                <For each={p.countryCustomPrompts}>
                  {(prompt) => (
                    <CustomPromptItem
                      prompt={prompt}
                      onSelect={() => p.onSelectCustomPrompt(prompt)}
                      onEdit={() => p.onEditCustomPrompt(prompt)}
                      onDeleted={p.onPromptDeleted}
                      canEdit={prompt.createdBy === p.currentUserEmail ||
                        isGlobalAdmin()}
                    />
                  )}
                </For>
              </div>
            </CollapsibleSection>
          </Show>

          <Show
            when={p.filteredCategories.length > 0}
            fallback={p.myCustomPrompts.length === 0 &&
                p.countryCustomPrompts.length === 0
              ? (
                <div class="text-base-content-muted py-8 text-center">
                  {t3({
                    en: "No prompts found matching your search.",
                    fr: "Aucun prompt correspondant à votre recherche.",
                    pt: "Nenhum prompt encontrado para a sua pesquisa.",
                  })}
                </div>
              )
              : null}
          >
            <For each={p.filteredCategories}>
              {(cat) => (
                <CollapsibleSection
                  title={
                    <div class="flex items-center gap-2">
                      <span>{cat.title}</span>
                      <span class="text-base-content-muted text-xs">
                        ({cat.prompts.length})
                      </span>
                    </div>
                  }
                  defaultOpen={isSearching()}
                  borderStyle="full"
                  headerPad="sm"
                >
                  <div>
                    <For each={cat.prompts}>
                      {(prompt) => (
                        <button
                          type="button"
                          class="ui-hoverable-base-100 block w-full px-3 py-2 text-left"
                          onClick={() => p.onSelectPrompt(prompt, cat.title)}
                        >
                          <div class="font-700">{prompt.title}</div>
                          <div class="text-base-content-muted truncate text-sm">
                            {prompt.content.slice(0, 120)}...
                          </div>
                        </button>
                      )}
                    </For>
                  </div>
                </CollapsibleSection>
              )}
            </For>
          </Show>
        </div>

        <Show
          when={p.filteredCategories.length === 0 &&
            p.myCustomPrompts.length === 0 &&
            p.countryCustomPrompts.length === 0}
        >
          <div class="text-base-content-muted mt-4">
            <div class="text-xs">{p.parseMessage}</div>
          </div>
        </Show>
      </div>
    </>
  );
}

function CustomPromptItem(p: {
  prompt: CustomPrompt;
  onSelect: () => void;
  onEdit: () => void;
  onDeleted: () => void;
  canEdit: boolean;
}) {
  const deletePrompt = createDeleteAction(
    {
      text: t3({
        en: "Delete this prompt?",
        fr: "Supprimer ce prompt ?",
        pt: "Eliminar este prompt?",
      }),
      itemList: [p.prompt.name],
    },
    () => serverActions.deleteCustomPrompt({ id: p.prompt.id }),
    p.onDeleted,
  );

  return (
    <div class="hover:bg-base-100-hover group flex w-full items-start px-3 py-2">
      <button
        type="button"
        class="min-w-0 flex-1 cursor-pointer text-left"
        onClick={p.onSelect}
      >
        <div class="font-700">{p.prompt.name}</div>
        <Show when={p.prompt.category}>
          <div class="text-base-content-muted text-xs">{p.prompt.category}</div>
        </Show>
        <div class="text-base-content-muted truncate text-sm">
          {p.prompt.content.slice(0, 120)}...
        </div>
      </button>
      <Show when={p.canEdit}>
        <div class="ml-2 flex shrink-0 gap-1 opacity-0 group-hover:opacity-100">
          <button
            type="button"
            title={t3({ en: "Edit", fr: "Modifier", pt: "Editar" })}
            onClick={(e) => {
              e.stopPropagation();
              p.onEdit();
            }}
            class="text-base-content-muted hover:text-base-content rounded p-1"
          >
            <Icon iconName="pencil" class="h-[13px] w-[13px]" />
          </button>
          <button
            type="button"
            title={t3({ en: "Delete", fr: "Supprimer", pt: "Eliminar" })}
            onClick={(e) => {
              e.stopPropagation();
              void deletePrompt.click();
            }}
            class="text-base-content-muted hover:text-danger rounded p-1"
          >
            <Icon iconName="trash" class="h-[13px] w-[13px]" />
          </button>
        </div>
      </Show>
    </div>
  );
}

type EditPhaseProps = {
  prompt: FlattenedPrompt;
  editedContent: string;
  onContentChange: (v: string) => void;
};

function EditPhase(p: EditPhaseProps) {
  return (
    <div class="flex flex-1 flex-col">
      <div class="ui-text-heading mb-2">{p.prompt.title}</div>
      <TextArea
        value={p.editedContent}
        onChange={p.onContentChange}
        fullWidth
        height="300px"
      />
    </div>
  );
}
