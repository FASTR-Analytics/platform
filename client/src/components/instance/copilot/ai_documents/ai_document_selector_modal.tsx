import { t3 } from "lib";
import {
  AlertComponentProps,
  Button,
  createFormAction,
  ModalContainer,
  MultiSelect,
} from "panther";
import {
  createEffect,
  createMemo,
  createSignal,
  For,
  onCleanup,
  onMount,
  Show,
} from "solid-js";
import type Uppy from "@uppy/core";
import { cleanupUppy, createUppyInstance } from "~/components/_shared/mod.ts";
import { _SERVER_HOST } from "~/server_actions";
import { instanceState } from "~/state/instance/t1_store";
import { countPdfPages } from "./pdf_page_count";
import {
  addUpload,
  getUploads,
  setPendingAttachments,
} from "~/state/products/t4_ai_documents";

// A document rides every request of its conversation, so a long one makes
// each reply slower and dearer: a 138-page report put 420,000 to 586,000
// tokens on every request, against 100,000 to 220,000 without it
// (2026-12-03). The selector says so from this many pages.
const LONG_DOCUMENT_PAGES = 40;

type Props = {
  conversationId: string;
  sentFilenames: string[];
  pendingFilenames: string[];
};

type ReturnType = string[] | undefined;

export function AIDocumentSelectorModal(
  p: AlertComponentProps<Props, ReturnType>,
) {
  const [selectedFiles, setSelectedFiles] = createSignal<string[]>([
    ...new Set([...p.sentFilenames, ...p.pendingFilenames]),
  ]);

  let uppy: Uppy | undefined;

  // Page counts of the selected documents not yet sent, read once each from
  // the asset's own bytes. A count that cannot be read warns of nothing.
  const [pageCounts, setPageCounts] = createSignal<Record<string, number>>({});
  const counted = new Set<string>();
  createEffect(() => {
    for (const fileName of selectedFiles()) {
      if (p.sentFilenames.includes(fileName) || counted.has(fileName)) {
        continue;
      }
      counted.add(fileName);
      void (async () => {
        try {
          const res = await fetch(
            `${_SERVER_HOST}/${encodeURIComponent(fileName)}`,
            { credentials: "include" },
          );
          if (!res.ok) return;
          const pages = await countPdfPages(
            new Uint8Array(await res.arrayBuffer()),
          );
          if (pages !== undefined) {
            setPageCounts((prev) => ({ ...prev, [fileName]: pages }));
          }
        } catch {
          // The warning is advice: a file that cannot be read gets none.
        }
      })();
    }
  });
  const longDocuments = createMemo(() =>
    selectedFiles()
      .filter((f) => !p.sentFilenames.includes(f))
      .map((f) => ({ fileName: f, pages: pageCounts()[f] }))
      .filter((d): d is { fileName: string; pages: number } =>
        d.pages !== undefined && d.pages >= LONG_DOCUMENT_PAGES
      )
  );

  const pdfAssets = () =>
    instanceState.assets.filter((a) =>
      a.fileName.toLowerCase().endsWith(".pdf")
    );

  // Include sent/pending filenames whose asset no longer exists: a selected
  // value absent from the options is silently dropped by MultiSelect's next
  // onChange round-trip.
  const pdfOptions = createMemo(() => {
    const assetNames = pdfAssets().map((a) => a.fileName);
    const extras = [...new Set([...p.sentFilenames, ...p.pendingFilenames])]
      .filter((f) => !assetNames.includes(f));
    return [...assetNames, ...extras].map((fileName) => ({
      value: fileName,
      label: fileName,
    }));
  });

  onMount(() => {
    uppy = createUppyInstance({
      triggerId: "#upload-pdf-button",
      maxNumberOfFiles: 5,
      allowedFileTypes: [".pdf"],
      onUploadSuccess: (file) => {
        const fileName = file?.name;
        if (!fileName) return;
        setSelectedFiles((prev) => [...new Set([...prev, fileName])]);
      },
    });
  });

  onCleanup(() => {
    cleanupUppy(uppy);
  });

  const save = createFormAction(
    async (e: MouseEvent) => {
      e.preventDefault();

      // Sent docs cannot be un-sent: membership is save-invariant, so a
      // deselected sent doc is simply ignored.
      const newPending = selectedFiles().filter(
        (f) => !p.sentFilenames.includes(f),
      );

      const registry = await getUploads();
      for (const filename of newPending) {
        if (registry.some((u) => u.assetFilename === filename)) continue;
        const result = await uploadAssetToAnthropic(filename);
        if (!result.success) {
          return { success: false as const, err: result.error };
        }
        await addUpload({
          assetFilename: filename,
          anthropicFileId: result.file_id,
        });
      }

      await setPendingAttachments(p.conversationId, newPending);
      return { success: true as const, data: newPending };
    },
    (data) => {
      p.close(data);
    },
  );

  return (
    <ModalContainer
      title={t3({
        en: "Include PDF documents for the AI to consider",
        fr: "Inclure des documents PDF pour l'IA",
        pt: "Incluir documentos PDF para a IA considerar",
      })}
      form
      onCancel={() => p.close(undefined)}
      actions={[{
        label: t3({
          en: "Include selected",
          fr: "Inclure la sélection",
          pt: "Incluir selecionados",
        }),
        onClick: save.click,
        state: save.state(),
      }]}
    >
      <div class="mb-3 flex items-center gap-3">
        <Button id="upload-pdf-button" size="sm" outline type="button">
          {t3({
            en: "Upload PDF from device",
            fr: "Importer un PDF depuis l'appareil",
            pt: "Carregar PDF do dispositivo",
          })}
        </Button>
        <span class="text-base-content-muted">
          {t3({
            en: "OR",
            fr: "OU",
            pt: "OU",
          })}
        </span>
      </div>

      <Show
        when={pdfOptions().length > 0}
        fallback={
          <div class="text-base-content-muted py-4 text-center">
            {t3({
              en: "No PDF files found in assets.",
              fr: "Aucun fichier PDF trouvé dans les ressources.",
              pt: "Nenhum ficheiro PDF encontrado nos recursos.",
            })}
            <br />
            {t3({
              en: "Use the button above to upload a PDF.",
              fr: "Utilisez le bouton ci-dessus pour importer un PDF.",
              pt: "Utilize o botão acima para carregar um PDF.",
            })}
          </div>
        }
      >
        <div class="mb-2 ui-text-heading">
          {t3({
            en: "Select from uploaded assets",
            fr: "Sélectionner parmi les ressources importées",
            pt: "Selecionar a partir dos recursos carregados",
          })}
        </div>
        <div class="max-h-[400px] overflow-y-auto">
          <MultiSelect
            values={selectedFiles()}
            options={pdfOptions()}
            onChange={setSelectedFiles}
            showSelectAll
            onlyShowSelectAllWhenAtLeast={5}
          />
        </div>
      </Show>
      <Show when={longDocuments().length > 0}>
        <div
          class="border-warning bg-warning/10 ui-text-caption mt-3 rounded border p-2"
          data-long-document-warning
        >
          <For each={longDocuments()}>
            {(d) => (
              <div class="font-700">
                {t3({
                  en: `${d.fileName} has ${d.pages} pages.`,
                  fr: `${d.fileName} compte ${d.pages} pages.`,
                  pt: `${d.fileName} tem ${d.pages} páginas.`,
                })}
              </div>
            )}
          </For>
          <div>
            {t3({
              en:
                "A long document is sent again with every message of the conversation, so each reply is slower and uses much more of your AI allowance. To copy a report's style, its first 20 to 30 pages are usually enough: consider including a shorter extract instead.",
              fr:
                "Un long document est renvoyé avec chaque message de la conversation : chaque réponse est plus lente et consomme bien plus de votre quota d'IA. Pour reprendre le style d'un rapport, ses 20 à 30 premières pages suffisent généralement : envisagez d'inclure plutôt un extrait plus court.",
              pt:
                "Um documento longo é reenviado com cada mensagem da conversa, pelo que cada resposta é mais lenta e consome muito mais da sua quota de IA. Para copiar o estilo de um relatório, as suas primeiras 20 a 30 páginas costumam bastar: considere incluir antes um excerto mais curto.",
            })}
          </div>
        </div>
      </Show>
    </ModalContainer>
  );
}

async function uploadAssetToAnthropic(
  assetFilename: string,
): Promise<
  { success: true; file_id: string } | { success: false; error: string }
> {
  try {
    const response = await fetch(`${_SERVER_HOST}/ai/files`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ assetFilename }),
    });
    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      return {
        success: false,
        error: errorData?.error?.message ?? `Upload failed: ${response.status}`,
      };
    }
    const data = await response.json();
    return { success: true, file_id: data.id };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Unknown error",
    };
  }
}
