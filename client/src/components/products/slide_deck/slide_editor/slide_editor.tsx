import {
  getSnapshotInstanceLocalization,
  resolveScope,
} from "~/state/instance/t1_store";
import { trackStore } from "@solid-primitives/deep";
import type {
  ContentBlock,
  ContentSlide,
  CoverSlide,
  PackageScope,
  RunAuthoringContext,
  SectionSlide,
  Slide,
  SlideDeckConfig,
} from "lib";
import {
  canonicalJson,
  COLLAB_NO_EDIT_PERMISSION,
  findSlideFigureConfigMap,
  findUndrawableSlideTextBlock,
  materializeSlide,
  PAGE_HEIGHT_DU,
  PAGE_WIDTH_DU,
  t3,
} from "lib";
import type { FigureBundle } from "lib";
import type {
  DividerDragUpdate,
  HolderTextBinding,
  HolderTextEditor,
  ItemTarget,
  LayoutItemSwapUpdate,
  LayoutNode,
  LayoutNodeId,
  MarkdownTableOrImage,
  PageEdit,
  PageTextId,
} from "panther";
import {
  APIResponseWithData,
  applyDividerDragUpdate,
  assertNever,
  contentItemTarget,
  createItemNode,
  EditablePageHolder,
  findById,
  findNodeInDraft,
  getContentItemId,
  getEditorWrapper,
  getPageTextId,
  getQueryStateFromApiResponse,
  openAlert,
  openComponent,
  PageInputs,
  pageTextTarget,
  showMenu,
  StateHolder,
} from "panther";
import {
  batch,
  createEffect,
  createMemo,
  createSignal,
  on,
  onCleanup,
  onMount,
  Show,
  untrack,
} from "solid-js";
import { Portal } from "solid-js/web";
import type * as Y from "yjs";
import {
  createStore,
  produce,
  reconcile,
  type SetStoreFunction,
  unwrap,
} from "solid-js/store";
import { ConflictResolutionModal } from "./conflict_resolution_modal";
import {
  buildLayoutContextMenu,
  type LayoutMenuCallbacks,
} from "./build_context_menu";
import {
  type FigureSource,
  openFigurePicker,
} from "~/components/products/_shared/mod.ts";
import {
  copilotViewController,
  type OpenSlide,
} from "~/components/instance/copilot/mod.ts";
import {
  resolveFigureMetricOrAlert,
  VisualizationEditor,
} from "~/components/_shared/figure_editor/mod.ts";
import type { VizFigureCollabBinding } from "~/components/_shared/figure_editor/mod.ts";
import {
  findStaleFiguresInLayout,
  resolveFigureBundleInteractively,
} from "~/generate_visualization/mod";
import { serverActions } from "~/server_actions";
import { _SLIDE_CACHE } from "~/state/products/t2_slides";
import {
  collabSocketOpen,
  docSaveFailing,
  openSlideSession,
  reconnectForStaleEditAuth,
  setCollabView,
  type SlideSession,
} from "~/state/instance/collab";
import { SlideEditorCursors } from "./slide_cursors";
import { addLastUpdatedListener } from "~/state/instance/t1_sse";
import { canEditProduct } from "~/state/instance/product_access";
import { createIdGeneratorForLayout } from "~/components/products/_shared/mod.ts";
import { convertSlideToPageInputs } from "~/generate_slide_deck/convert_slide_to_page_inputs";
import { convertBlockType } from "../slide_transforms/mod.ts";
import { convertSlideType } from "../slide_transforms/mod.ts";
import { updateBlockInLayout } from "../slide_transforms/mod.ts";
import { SlideToolbar } from "./slide_toolbar";
import { getSlideText, slideTextField } from "./slide_fields";
import {
  bindSharedText,
  bindUnsharedText,
  carryOffset,
  findSharedText,
  trackTransactions,
} from "./shared_text";
import { createSlidePeers } from "./slide_peers";

// Shown in place of the canvas when a text block holds what panther cannot
// draw, since panther's own error names its functions, not the block.
function describeUndrawableText(found: MarkdownTableOrImage): string {
  const line = found.line + 1;
  return found.kind === "table"
    ? t3({
      en:
        `A text block on this slide holds a markdown table at line ${line}, which slide text cannot draw. Show tabular data with a figure instead.`,
      fr:
        `Un bloc de texte de cette diapositive contient un tableau markdown à la ligne ${line}, que le texte d'une diapositive ne peut pas afficher. Affichez plutôt les données tabulaires avec une figure.`,
      pt:
        `Um bloco de texto deste diapositivo contém uma tabela markdown na linha ${line}, que o texto de um diapositivo não consegue mostrar. Mostre antes os dados em tabela com uma figura.`,
    })
    : t3({
      en:
        `A text block on this slide holds a markdown image at line ${line}, which slide text cannot draw. Show the image with an image block instead.`,
      fr:
        `Un bloc de texte de cette diapositive contient une image markdown à la ligne ${line}, que le texte d'une diapositive ne peut pas afficher. Affichez plutôt l'image avec un bloc image.`,
      pt:
        `Um bloco de texto deste diapositivo contém uma imagem markdown na linha ${line}, que o texto de um diapositivo não consegue mostrar. Mostre antes a imagem com um bloco de imagem.`,
    });
}

type SlideEditorInnerProps = {
  productId: string;
  slideId: string;
  slide: Slide;
  lastUpdated: string;
  deckConfigSnapshot: SlideDeckConfig;
  // The product's live (package, scope) pair and that package's authoring
  // context, passed down by the deck editor: what every figure on this slide
  // resolves under and what staleness is measured against.
  scope: PackageScope;
  authoringContext: RunAuthoringContext;
  // Where the deck wants the slide's toolbar: the toolbar row under the
  // deck's heading bar, spanning the rail and the slide (Google Slides). The
  // toolbar is rendered there through a portal; it stays this editor's.
  toolbarHost?: HTMLElement;
  menuRowHost?: HTMLElement;
  // Where the deck wants the slide's live/save dot: its header, beside the
  // deck's own actions (the report header's save status, for slides).
  statusHost?: HTMLElement;
  // The deck's own full-size editor host. A sub-editor this slide opens (the
  // visualization editor) belongs over the WHOLE deck, header and rail
  // included, as Settings and History are; this editor's own wrapper only
  // covers the slide pane beside the rail. Absent, it opens here.
  openHostEditor?: ReturnType<typeof getEditorWrapper>["openEditor"];
  // What the deck may ask of the mounted editor, one object per mount: the
  // open slide's draft, which the copilot reads and writes through the deck,
  // and `flush`, which settles an unsaved draft before the deck swaps the
  // slide out (false = the user chose to keep editing, so the swap is off).
  onApi?: (api: SlideEditorApi | undefined) => void;
  // The deck's add-slide, for the Insert menu; absent until the list mounts.
  onAddSlide?: (slide: Slide) => Promise<void>;
};

export type SlideEditorApi = OpenSlide & { flush: () => Promise<boolean> };

// Mounted beside the deck's slide rail (slide_list.tsx), one instance per
// open slide: the rail swaps it out by key, so a mount is "open" and a
// cleanup is "close" — there is no back button and no Save.
type Props = SlideEditorInnerProps;

export function SlideEditor(p: Props) {
  const { openEditor, EditorWrapper } = getEditorWrapper();

  // No normalization needed - panther operations produce valid output
  const normalizedSlide = p.slide;

  const [needsSave, setNeedsSave] = createSignal(false);
  const [lastKnownServerTimestamp, setLastKnownServerTimestamp] = createSignal(
    p.lastUpdated,
  );
  const [tempSlide, setTempSlide] = createStore<Slide>(
    structuredClone(normalizedSlide),
  );

  const manuallyUpdateTempSlide: SetStoreFunction<Slide> = (...args: any[]) => {
    (setTempSlide as any)(...args);
    copilotViewController.notify("edited_slide_locally", {
      slideId: p.slideId,
    });
  };

  // Cache each type's state for restoration when switching back
  const typeCache: {
    cover?: CoverSlide;
    section?: SectionSlide;
    content?: ContentSlide;
  } = {};
  const [pageInputs, setPageInputs] = createSignal<StateHolder<PageInputs>>({
    status: "loading",
    msg: "Rendering...",
  });
  const readyPageInputs = () => {
    const state = pageInputs();
    return state.status === "ready" ? state.data : undefined;
  };
  // What is selected on the canvas: a body block or a title of the slide.
  const [selected, setSelected] = createSignal<ItemTarget>();
  const selectedTargets = () => {
    const target = selected();
    return target ? [target] : [];
  };
  const selectedBlockId = (): LayoutNodeId | undefined => {
    const target = selected();
    return target && getContentItemId(target);
  };
  const selectedTextTarget = (): PageTextId | undefined => {
    const target = selected();
    return target && getPageTextId(target);
  };
  function selectBlock(id: LayoutNodeId | undefined) {
    setSelected(id === undefined ? undefined : contentItemTarget(id));
  }

  // ── Typing on the canvas ────────────────────────────────────────────────────
  // The target whose text is being typed, and the holder's editor of it, which
  // the toolbar's formatting buttons drive.
  const [editing, setEditing] = createSignal<ItemTarget>();
  const [textEditor, setTextEditor] = createSignal<HolderTextEditor>();
  // The shared text the edit is bound to: none where no room had synced as it
  // began, and the edit is of the working slide's text alone.
  let boundText: Y.Text | undefined;
  // The text the editor holds.
  let editedText = "";

  function getSharedText(target: ItemTarget): Y.Text | undefined {
    const s = session();
    return s?.isReady() ? findSharedText(s.doc, target) : undefined;
  }

  function bindText(target: ItemTarget): HolderTextBinding {
    const s = session();
    boundText = getSharedText(target);
    const binding = s && boundText
      ? bindSharedText(boundText, s)
      : bindUnsharedText(getSlideText(tempSlide, target) ?? "");
    editedText = binding.text;
    return binding;
  }

  // Whether the editor holds the slide's text for the target. A shared text
  // keeps its editor the same as itself; with none, nothing does.
  function isTextBound(target: ItemTarget): boolean {
    const shared = getSharedText(target);
    return shared === boundText &&
      (shared !== undefined || getSlideText(tempSlide, target) === editedText);
  }

  // Where the slide's text is another than the edit began on (the room has
  // synced or re-seeded, a peer or the copilot moved the block), or was written
  // past an editor bound to none, nothing more of it would reach the editor,
  // whose next keystroke would write over it: the edit starts again on the text
  // there is.
  function rebindText() {
    const target = editing();
    if (target === undefined || isTextBound(target)) {
      return;
    }
    const before = editedText;
    const selection = textEditor()?.selection();
    setEditing(undefined);
    setEditing(target);
    if (selection) {
      const carry = (offset: number) => carryOffset(offset, before, editedText);
      textEditor()?.select(carry(selection.anchor), carry(selection.head));
    }
  }

  function editText(target: ItemTarget) {
    batch(() => {
      setSelected(target);
      setEditing(target);
    });
  }

  // Insert menu → an absent title field: seed it with its name (an empty field
  // draws nothing to click) and start typing over it. A field emptied as it is
  // typed is absent too, and its edit ends first, for the next to begin on the
  // seed.
  function addTitleField(id: PageTextId) {
    const target = pageTextTarget(id);
    const label = slideTextField(id)?.label() ?? "";
    setEditing(undefined);
    applyText(target, label);
    editText(target);
    textEditor()?.select(0, label.length);
  }

  function applyText(target: ItemTarget, text: string) {
    const held = getSlideText(tempSlide, target);
    if (held === undefined || held === text) {
      return;
    }
    const textId = getPageTextId(target);
    const f = textId && slideTextField(textId);
    const blockId = getContentItemId(target);
    manuallyUpdateTempSlide(
      produce((draft) => {
        if (f) {
          // An emptied optional field is removed.
          const fields: Record<string, unknown> = draft;
          fields[f.field] = text === "" && f.optional ? undefined : text;
          return;
        }
        if (!blockId || draft.type !== "content") {
          return;
        }
        const node = findNodeInDraft(draft.layout, blockId);
        if (node?.type === "item" && node.data?.type === "text") {
          node.data.markdown = text;
        }
      }),
    );
  }

  let isDocInTransaction = () => false;
  function handleEdit(edit: PageEdit) {
    switch (edit.kind) {
      case "text":
        editedText = edit.text;
        // A text the doc changed under its editor (a peer's update, an undo)
        // is adopted with the whole of that change once its transaction is
        // over. Applied here, before that, it would be pushed to the doc with
        // the rest of the slide as it was, over the rest of the change.
        if (!isDocInTransaction()) {
          applyText(edit.target, edit.text);
        }
        return;
      case "divider":
        return handleDividerDrag(edit.update);
      case "swap":
        return handleLayoutItemSwap(edit.update);
      default:
        return assertNever(edit);
    }
  }

  // A deck-wide footer is drawn in place of the slide's own, and is no text of
  // this slide.
  const isEditableTarget = (target: ItemTarget) =>
    getPageTextId(target) !== "footerText" ||
    p.deckConfigSnapshot.globalFooterText === undefined;

  // ── Block edits from the toolbar ──────────────────────────────────────────

  function updateBlock(
    blockId: string,
    updater: (block: ContentBlock) => ContentBlock,
  ) {
    if (tempSlide.type !== "content") return;
    // Path set, as setFigureBlockBundle below: a fresh reference on the path.
    const layout = updateBlockInLayout(tempSlide.layout, blockId, updater);
    (manuallyUpdateTempSlide as SetStoreFunction<ContentSlide>)(
      "layout",
      layout,
    );
  }

  // Switching a block's type keeps what it held under the old type, so
  // switching back restores it. The cache holds COPIES both ways: an
  // unwrapped store object is the live one, and the reconcile below rewrites
  // it in place into the new block, so a cached alias came back as the block
  // it had become (switching back to a chart restored an empty text box).
  const blockTypeCache = new Map<string, ContentBlock>();
  function handleBlockTypeChange(
    blockId: string,
    newType: "text" | "figure" | "image",
  ) {
    if (tempSlide.type !== "content") return;
    const hit = findById(tempSlide.layout, blockId);
    const current = hit?.node.type === "item" ? hit.node.data : undefined;
    if (!current || current.type === newType) return;
    blockTypeCache.set(
      `${blockId}_${current.type}`,
      structuredClone(unwrap(current)),
    );
    const cached = blockTypeCache.get(`${blockId}_${newType}`);
    if (cached) {
      updateBlock(blockId, () => structuredClone(cached));
    } else {
      manuallyUpdateTempSlide(
        reconcile({
          ...unwrap(tempSlide),
          layout: convertBlockType(
            unwrap(tempSlide as ContentSlide).layout,
            blockId,
            newType,
          ),
        }),
      );
    }
  }

  // The block or field went away under the editor (deleted, retyped, a slide
  // type switch, a peer's structural edit): stop editing it now, since the
  // page's inputs say so only once they are converted.
  createEffect(() => {
    const target = editing();
    if (target && getSlideText(tempSlide, target) === undefined) {
      setEditing(undefined);
    }
  });

  // Live co-editing (Milestone 3). The editor keeps mutating `tempSlide`; a
  // bridge syncs it to a shared CRDT doc. Degrades gracefully: if the collab
  // socket/room is unavailable, the session never becomes ready, pushLocal is a
  // no-op, and `tempSlide` is saved by the deck's `flush` before a slide swap
  // and by the unmount save in onCleanup.
  const [collabReady, setCollabReady] = createSignal(false);
  // Set again with the same handle at a lineage reset, which swaps the doc and
  // the awareness the handle holds: what listens to them listens to the new
  // ones.
  const [session, setSession] = createSignal<SlideSession | null>(null, {
    equals: false,
  });
  const peers = createSlidePeers(() => p.slideId, session);
  let removeLastUpdatedListener: (() => void) | null = null;
  // Count of sub-editors/modals (e.g. the visualization editor) currently open
  // over the slide canvas. While > 0 undo is the sub-editor's, and this slide's
  // live cursors are neither sent nor drawn.
  const [subEditorOpen, setSubEditorOpen] = createSignal(0);
  // The layout-block id whose figure editor modal is currently open (co-editing
  // its config live in the shared doc). While set, the host's full-slide push
  // must NOT sync that figure's config (the modal owns it: its tempSlide copy
  // lags the modal's live edits); presence advertises it to peers.
  const [editingFigureBlockId, setEditingFigureBlockId] = createSignal<
    string | undefined
  >(undefined);
  async function withCanvasCovered<T>(opening: Promise<T>): Promise<T> {
    setSubEditorOpen((n) => n + 1);
    try {
      return await opening;
    } finally {
      setSubEditorOpen((n) => n - 1);
    }
  }

  // ── Per-user undo/redo ──────────────────────────────────────────────────────
  // One unified per-user stack for the whole slide, owned by the session
  // (see SlideSession.undoManager): structural pushes AND text typed on the
  // canvas land in the same history, so the toolbar buttons and Ctrl+Z, while
  // typing or not, pop the same stack. Undoing never reverts a collaborator's
  // edit.
  let undoMgr: Y.UndoManager | undefined;
  let detachUndoPop: (() => void) | undefined;
  let onLineageReset: (() => void) | undefined;
  const canEdit = () => canEditProduct(p.productId);
  const canUndoRedo = () => !!session() && collabReady() && canEdit();
  // needsSave also flips when a remote change is adopted, so a viewer's editor
  // can carry it: only a user who can edit ever saves over REST, and only
  // while collab is not persisting.
  const draftToSave = () =>
    canEdit() && needsSave() && !(session()?.isLive() ?? false);

  function undo() {
    undoMgr?.undo();
  }
  function redo() {
    undoMgr?.redo();
  }

  // Document-level so Ctrl+Z works regardless of what's focused (a wrapper's
  // onKeyDown misses the common case of focus sitting on the page body). Bails
  // while a sub-editor covers the canvas: the figure modal installs its OWN
  // document handler, and both firing would undo twice, in two different docs.
  // A text typed on the canvas handles Ctrl+Z itself (popping this same shared
  // stack); native inputs keep native undo.
  function handleEditorKeyDown(e: KeyboardEvent) {
    if (!undoMgr || !canUndoRedo() || subEditorOpen() > 0) return;
    const mod = e.ctrlKey || e.metaKey;
    if (!mod || e.key.toLowerCase() !== "z") return;
    const target = e.target as HTMLElement | null;
    if (
      target &&
      target.closest(".cm-editor, input, textarea, [contenteditable='true']")
    ) {
      return;
    }
    e.preventDefault();
    if (e.shiftKey) redo();
    else undo();
  }

  // Live cursors: surface glue lives in slide_cursors.tsx
  // (mounted in the JSX below). Disabled while a sub-editor modal covers the
  // canvas (the figure modal's own broadcaster takes over the awareness field),
  // and for a viewer, whose pointer and cursor chat the room never relays.
  const slideCursorsEnabled = () =>
    !!session() && collabReady() && subEditorOpen() === 0 && canEdit();

  // Render slide preview (run-id guard: an older in-flight render must not
  // overwrite a newer one that resolved first)
  let renderRunId = 0;
  async function attemptGetPageInputs(slide: Slide) {
    const runId = ++renderRunId;
    const undrawable = slide.type === "content"
      ? findUndrawableSlideTextBlock(slide.layout)
      : undefined;
    if (undrawable !== undefined) {
      setPageInputs({
        status: "error",
        err: describeUndrawableText(undrawable),
      });
      return;
    }
    try {
      const res = await convertSlideToPageInputs(
        slide,
        undefined,
        p.deckConfigSnapshot,
      );
      if (runId !== renderRunId) return;
      setPageInputs(getQueryStateFromApiResponse(res));
    } catch (err) {
      if (runId !== renderRunId) return;
      // A conversion crash must never FREEZE the canvas at its last good
      // render: the stale canvas keeps offering blocks whose ids no longer
      // exist in tempSlide, so clicking them dead-ends in the "Click a block
      // on the canvas to edit it" panel state. Show the error instead.
      setPageInputs({
        status: "error",
        err: err instanceof Error ? err.message : "Failed to render slide",
      });
    }
  }

  // Debounced re-render on changes (100ms)
  let renderTimeout: ReturnType<typeof setTimeout> | undefined;
  let firstRun = true;

  // The canvas draws a text as it is typed, and once its edit has ended draws
  // it so until the page's inputs next change. So those are converted at once
  // then, from the slide that holds the text: a conversion begun before the
  // last keystroke would bring the older text back.
  createEffect(on(editing, (_, before) => {
    if (before === undefined) {
      return;
    }
    clearTimeout(renderTimeout);
    void attemptGetPageInputs(unwrap(tempSlide));
  }, { defer: true }));

  createEffect(() => {
    trackStore(tempSlide);
    if (firstRun) {
      firstRun = false;
      return;
    }

    // Push every change onto the shared doc. A remote change reconciled into
    // tempSlide pushes back a NO-OP here (syncSlideToDoc is idempotent: the doc
    // already matches, so no update is emitted and nothing echoes); a genuine
    // local edit emits an update. We deliberately do NOT gate this on a
    // "was this remote?" flag: that flag (skipNextPush) could get stuck true
    // when a remote reconcile made no tracked change, silently swallowing the
    // NEXT local edit: the cause of visualization edits not saving/syncing.
    setNeedsSave(true);
    // A viewer makes no local edit, so its push could only be the dedupe heal
    // after a concurrent restructure (materializeSlide), which the room
    // refuses below edit: only a user who can edit pushes.
    if (untrack(canEdit)) {
      const skipId = editingFigureBlockId();
      session()?.pushLocal(
        unwrap(tempSlide),
        skipId ? { skipFigureConfigForBlockIds: new Set([skipId]) } : undefined,
      );
    }
    // Every write of the slide comes by here, whoever makes it. Not in the effect
    // itself, where two sets of a signal are told as one: the holder would see
    // no edit end, and start none again.
    queueMicrotask(rebindText);

    // Re-render the preview for both local and remote changes.
    clearTimeout(renderTimeout);
    renderTimeout = setTimeout(() => {
      attemptGetPageInputs(unwrap(tempSlide));
    }, 100);
  });

  // Collab errors alert at most once per editor instance (reconnect churn
  // could otherwise repeat the same alert).
  let collabErrorShown = false;

  onMount(() => {
    attemptGetPageInputs(unwrap(tempSlide));
    p.onApi?.({
      slideId: p.slideId,
      flush,
      getDraft: () => tempSlide,
      setDraft: setTempSlide,
    });

    // Bind this slide to a shared CRDT document for live co-editing.
    const s = openSlideSession(
      p.productId,
      p.slideId,
      () => {
        const docSlide = materializeSlide(s.doc) as Slide;
        if (!collabReady()) {
          setCollabReady(true);
          // Local edits raced the first sync. Push them onto the shared doc
          // only while the doc still matches the slide this editor loaded:
          // pushing over a diverged doc would force it to equal our draft and
          // DELETE other users' edits (syncSlideToDoc/syncText are 2-way
          // diffs, not merges). If peers got there first, fall through and
          // adopt their state: the few pre-sync local keystrokes lose to the
          // shared content, never the other way around.
          if (
            needsSave() &&
            canonicalJson(docSlide) === canonicalJson(normalizedSlide)
          ) {
            s.pushLocal(unwrap(tempSlide));
            rebindText();
            return;
          }
        }
        // Adopt the doc state. reconcile diffs in place (a no-op when nothing
        // changed), and the push it triggers via the tracking effect is
        // idempotent, so no pre-comparison is needed (a full JSON compare
        // here serialized multi-MB figure bundles twice per remote keystroke).
        setTempSlide(reconcile(docSlide));
        rebindText();
      },
      (errMsg, fatal) => {
        console.warn("Slide collab error:", errMsg);
        // The server discards rooms when the slide row is deleted or replaced
        // (delete, version restore): further edits here would silently go
        // nowhere, so tell the user instead of letting them type into a void.
        // Only FATAL errors (room gone) warrant the alert; per-operation
        // rejections (a malformed update) don't.
        if (fatal && !collabErrorShown) {
          collabErrorShown = true;
          void openAlert({ text: errMsg, intent: "danger" });
          return;
        }
        // Edit rejected on the socket's snapshot auth. If the live store says
        // this user CAN edit, the socket is stale (permission granted after
        // connect): reconnect to re-derive auth; the resync then pushes the
        // rejected local ops. Otherwise the user really is read-only: say so
        // once instead of letting them type into a void.
        if (!fatal && errMsg === COLLAB_NO_EDIT_PERMISSION) {
          if (canEdit()) {
            reconnectForStaleEditAuth();
          } else if (!collabErrorShown) {
            collabErrorShown = true;
            void openAlert({
              text: t3({
                en:
                  "You don't have permission to edit slides — your changes are not being saved.",
                fr:
                  "Vous n'avez pas la permission de modifier les diapositives — vos modifications ne sont pas enregistrées.",
                pt:
                  "Não tem permissão para editar diapositivos — as suas alterações não estão a ser guardadas.",
              }),
              intent: "danger",
            });
          }
        }
      },
      () => onLineageReset?.(),
    );
    setSession(s);

    // Undo/redo mutate the shared doc DIRECTLY (not tempSlide), so pull the
    // result back into the store: the same adopt path a remote change takes.
    // The push the tracking effect then fires is idempotent (the doc already
    // matches), so nothing echoes back.
    const onUndoPop = () => {
      manuallyUpdateTempSlide(reconcile(materializeSlide(s.doc) as Slide));
      rebindText();
    };
    const bindDoc = () => {
      isDocInTransaction = trackTransactions(s.doc);
      undoMgr = s.undoManager;
      s.undoManager.on("stack-item-popped", onUndoPop);
      detachUndoPop = () => s.undoManager.off("stack-item-popped", onUndoPop);
    };
    bindDoc();
    // The room re-seeded and the session swapped its doc for the server's
    // lineage (collab.ts resetSlideLineage): the undo manager is new, the store
    // adopts the doc as it now stands, and only then does what follows the
    // session hear of it, since the push that brings on must change nothing.
    onLineageReset = () => {
      detachUndoPop?.();
      bindDoc();
      manuallyUpdateTempSlide(reconcile(materializeSlide(s.doc) as Slide));
      setSession(s);
      rebindText();
    };
    document.addEventListener("keydown", handleEditorKeyDown);

    // Keep the optimistic-save timestamp fresh as server-side checkpoints (or
    // other users' saves) bump last_updated, so the REST fallback (the deck's
    // `flush` before a slide swap, the unmount save) won't raise a spurious
    // conflict while co-editing.
    removeLastUpdatedListener = addLastUpdatedListener((tableName, ids, ts) => {
      if (tableName === "slides" && ids.includes(p.slideId)) {
        setLastKnownServerTimestamp(ts);
      }
    });
  });

  // Advertise which slide/block/title-field this user is editing so
  // collaborators see it.
  createEffect(() => {
    const editingFig = editingFigureBlockId();
    setCollabView({
      deckId: p.productId,
      slideId: p.slideId,
      selectedBlockId: editingFig ?? selectedBlockId(),
      selectedTextTarget: selectedTextTarget(),
      editingFigureId: editingFig,
    });
  });

  onCleanup(() => {
    p.onApi?.(undefined);
    clearTimeout(renderTimeout);
    // Detach the undo hooks BEFORE the session closes (the session destroys
    // its manager and doc on close): a late Ctrl+Z must not drive a
    // destroyed doc.
    document.removeEventListener("keydown", handleEditorKeyDown);
    detachUndoPop?.();
    detachUndoPop = undefined;
    undoMgr = undefined;
    // The unmount save, for a close the deck did not `flush` first (the deck
    // closing, a route change): if collab isn't persisting and edits are
    // pending, save best-effort. Fire-and-forget with no conflict modal: at
    // teardown there is no UI to ask; a conflicting concurrent save simply wins.
    if (draftToSave()) {
      void serverActions.updateSlide({
        product_id: p.productId,
        slide_id: p.slideId,
        slide: unwrap(tempSlide),
        expectedLastUpdated: lastKnownServerTimestamp(),
      });
    }
    // Revert presence to deck-level (no slide) when the editor closes.
    setCollabView({ deckId: p.productId });
    // Tear down the collab session for this slide.
    session()?.close();
    setSession(null);
    removeLastUpdatedListener?.();
    removeLastUpdatedListener = null;
  });

  type SaveFuncData = {
    lastUpdated: string;
    conflictResolutionDecision?:
      | "user_chose_view_theirs"
      | "user_chose_cancel"
      | "user_chose_save_as_new";
  };

  async function saveFunc(
    overwriteIfConflict?: boolean,
  ): Promise<APIResponseWithData<SaveFuncData>> {
    if (!needsSave()) {
      return {
        success: true,
        data: { lastUpdated: lastKnownServerTimestamp() },
      };
    }

    const updateRes = await serverActions.updateSlide({
      product_id: p.productId,
      slide_id: p.slideId,
      slide: unwrap(tempSlide),
      expectedLastUpdated: lastKnownServerTimestamp(),
      overwrite: overwriteIfConflict,
    });

    if (updateRes.success === false && updateRes.err === "CONFLICT") {
      const userChoice = await openComponent({
        element: ConflictResolutionModal,
        props: {
          itemName: "slide",
        },
      });

      if (userChoice === "view_theirs") {
        return {
          success: true,
          data: {
            lastUpdated: lastKnownServerTimestamp(),
            conflictResolutionDecision: "user_chose_view_theirs",
          },
        };
      }

      if (userChoice === "overwrite") {
        return saveFunc(true);
      }

      if (userChoice === "save_as_new") {
        const createRes = await serverActions.createSlide({
          product_id: p.productId,
          position: { after: p.slideId },
          slide: unwrap(tempSlide),
        });

        if (createRes.success === false) {
          return createRes;
        }

        return {
          success: true,
          data: {
            lastUpdated: createRes.data.lastUpdated,
            conflictResolutionDecision: "user_chose_save_as_new",
          },
        };
      }

      return {
        success: true,
        data: {
          lastUpdated: lastKnownServerTimestamp(),
          conflictResolutionDecision: "user_chose_cancel",
        },
      };
    }

    if (updateRes.success === false) {
      return updateRes;
    }

    const promise = serverActions.getSlide({
      product_id: p.productId,
      slide_id: p.slideId,
    });
    await _SLIDE_CACHE.setPromise(
      promise,
      { productId: p.productId, slideId: p.slideId },
      updateRes.data.lastUpdated,
    );
    await promise;

    setNeedsSave(false);
    setLastKnownServerTimestamp(updateRes.data.lastUpdated);

    return { success: true, data: { lastUpdated: updateRes.data.lastUpdated } };
  }

  // Before the deck swaps this slide out. Edits autosave via the collab
  // checkpoint; flush explicitly when collab isn't actually persisting RIGHT
  // NOW: never synced, or synced but the socket has since dropped (isLive,
  // not the latched collabReady: edits made while disconnected sit only in
  // the local doc and die with it on close).
  async function flush(): Promise<boolean> {
    if (draftToSave()) {
      const res = await saveFunc();
      if (
        res.success &&
        res.data.conflictResolutionDecision === "user_chose_cancel"
      ) {
        // The user chose to keep editing rather than resolve the conflict:
        // the swap is off (it would discard the draft they chose to keep).
        return false;
      }
      // Every other outcome resolved the draft (saved, saved-as-new, or
      // explicitly discarded in favor of theirs): clear the dirty flag so the
      // onCleanup last-chance flush doesn't re-save a resolved/discarded draft.
      setNeedsSave(false);
    }
    return true;
  }

  function handleDividerDrag(update: DividerDragUpdate) {
    if (tempSlide.type !== "content") return;

    const currentSlide = unwrap(tempSlide) as ContentSlide;
    const updatedLayout = applyDividerDragUpdate(currentSlide.layout, update);

    manuallyUpdateTempSlide(
      reconcile({ ...currentSlide, layout: updatedLayout }),
    );
  }

  // Uses produce (not reconcile) because swapping exchanges data references
  // between two nodes. reconcile mutates the first node's data in-place,
  // which corrupts the second node's "new" value since it was the same
  // reference. produce just swaps the pointers without walking into objects.
  function handleLayoutItemSwap(update: LayoutItemSwapUpdate) {
    manuallyUpdateTempSlide(
      produce((draft) => {
        if (draft.type !== "content") return;
        const nodeA = findNodeInDraft(draft.layout, update.sourceNodeId);
        const nodeB = findNodeInDraft(draft.layout, update.targetNodeId);
        if (!nodeA || !nodeB) return;
        if (nodeA.type !== "item" || nodeB.type !== "item") return;
        const tmpData = nodeA.data;
        const tmpStyle = nodeA.style;
        nodeA.data = nodeB.data;
        nodeA.style = nodeB.style;
        nodeB.data = tmpData;
        nodeB.style = tmpStyle;
      }),
    );
  }

  function handleTypeChange(newType: "cover" | "section" | "content") {
    const currentSlide = unwrap(tempSlide);

    // Save current state before switching
    if (currentSlide.type === "cover") {
      typeCache.cover = structuredClone(currentSlide);
    } else if (currentSlide.type === "section") {
      typeCache.section = structuredClone(currentSlide);
    } else if (currentSlide.type === "content") {
      typeCache.content = structuredClone(currentSlide);
    }

    // Check if we have a cached version of the target type
    let converted: Slide;
    if (newType === "cover" && typeCache.cover) {
      converted = typeCache.cover;
    } else if (newType === "section" && typeCache.section) {
      converted = typeCache.section;
    } else if (newType === "content" && typeCache.content) {
      converted = typeCache.content;
    } else {
      // No cache - convert from current slide
      converted = convertSlideType(currentSlide, newType);
    }

    manuallyUpdateTempSlide(reconcile(converted));
    setNeedsSave(true);
  }

  function getLayoutCallbacks() {
    if (tempSlide.type !== "content") return undefined;
    const contentSlide = unwrap(tempSlide) as ContentSlide;
    const idGenerator = createIdGeneratorForLayout(contentSlide.layout);
    return {
      onLayoutChange: (newLayout: LayoutNode<ContentBlock>) => {
        manuallyUpdateTempSlide(
          reconcile({ ...unwrap(tempSlide), layout: newLayout }),
        );
      },
      onSelectionChange: selectBlock,
      createNewBlock: () =>
        createItemNode<ContentBlock>(
          { type: "text", markdown: "" },
          undefined,
          idGenerator,
        ),
      idGenerator,
      getBlockType: (block: ContentBlock) => block.type,
      isFigureWithSource: (block: ContentBlock) =>
        block.type === "figure" && block.bundle !== undefined,
      isEmptyFigure: (block: ContentBlock) =>
        block.type === "figure" && block.bundle === undefined,
      onEditVisualization: async (blockId: string) => {
        selectBlock(blockId);
        await handleEditVisualization();
      },
      onCreateVisualization: async (blockId: string) => {
        selectBlock(blockId);
        await handleCreateVisualization("new");
      },
      onSelectVisualization: async (blockId: string) => {
        selectBlock(blockId);
        await handleCreateVisualization("existing");
      },
      onRemoveVisualization: (blockId: string) => {
        if (tempSlide.type !== "content") return;
        const updatedLayout = updateBlockInLayout(
          tempSlide.layout,
          blockId,
          () => ({ type: "figure" as const }),
        );
        manuallyUpdateTempSlide(
          reconcile({ ...unwrap(tempSlide), layout: updatedLayout }),
        );
      },
    };
  }

  function showLayoutMenu(
    blockId: string,
    { x, y }: { x: number; y: number },
    convertCallbacks: Partial<LayoutMenuCallbacks<ContentBlock>> = {},
  ) {
    const callbacks = getLayoutCallbacks();
    if (tempSlide.type !== "content" || !callbacks) {
      return;
    }
    const items = buildLayoutContextMenu(tempSlide.layout, blockId, {
      ...callbacks,
      ...convertCallbacks,
    });
    showMenu({ anchor: { x, y, width: 0, height: 0 }, items });
  }

  function handleShowLayoutMenu(x: number, y: number) {
    const blockId = selectedBlockId();
    if (blockId) {
      showLayoutMenu(blockId, { x, y });
    }
  }

  // The holder hears its canvas alone, and the grey around the slide, its
  // letterbox's margins included, is this editor's: a press there clears the
  // selection, as one on the slide's empty ground does.
  function handleGreyPress(e: PointerEvent) {
    if (!(e.target instanceof HTMLCanvasElement)) {
      setSelected(undefined);
    }
  }

  function handleCanvasContextMenu(
    target: ItemTarget | undefined,
    e: MouseEvent,
  ) {
    e.preventDefault();
    const blockId = target && getContentItemId(target);
    if (!blockId || !canEdit()) {
      return;
    }
    const convertTo = (type: ContentBlock["type"]) => (id: string) => {
      handleBlockTypeChange(id, type);
      selectBlock(id);
    };
    showLayoutMenu(blockId, { x: e.clientX, y: e.clientY }, {
      onConvertToText: convertTo("text"),
      onConvertToFigure: convertTo("figure"),
      onConvertToImage: convertTo("image"),
    });
  }

  async function handleEditVisualization() {
    const blockId = selectedBlockId();
    if (!blockId || tempSlide.type !== "content") return;

    const found = findById(tempSlide.layout, blockId);
    if (!found || found.node.type !== "item") return;

    const block = found.node.data;
    if (block.type !== "figure" || !block.bundle) return;

    const bundle = unwrap(block.bundle);

    try {
      // The metric comes from the product package's authoring context; a
      // figure carried over from another package edits under this one, and a
      // figure of a retired metric edits as its successor, with its config
      // carried across.
      const resolution = await resolveFigureMetricOrAlert(
        p.authoringContext.metrics,
        bundle,
        p.scope.runId,
      );
      if (!resolution) return;
      const { metric, config: editConfig } = resolution;

      const applyFigureBundle = (bundle: FigureBundle) =>
        setFigureBlockBundle(blockId, bundle);

      // Live co-editing: bind the modal to this figure's config IN the shared
      // slide doc. Only when the session is live and the figure edits as its
      // own metric: the editor adopts the doc's config over its snapshot, and
      // the doc holds the stored config, so a figure carried to a successor
      // edits the carried config with Apply/Cancel, and the apply writes the
      // new bundle into the doc. Otherwise the modal keeps its classic
      // Apply/Cancel flow (graceful degradation: WS down / not ready).
      const s = session();
      const figureOrigin = {}; // per-open origin for the modal's undo tracking
      const collabBinding: VizFigureCollabBinding | undefined =
        s && s.isLive() && resolution.kind === "current"
          ? {
            figureId: blockId,
            hostDoc: { docType: "slide", docId: p.slideId },
            getConfigMap: () => {
              const ss = session();
              return ss ? findSlideFigureConfigMap(ss.doc, blockId) : undefined;
            },
            awareness: s.awareness,
            isLive: () => session()?.isLive() ?? false,
            canEdit,
            localOrigin: figureOrigin,
            onCoherentBundle: applyFigureBundle,
          }
          : undefined;

      setEditingFigureBlockId(blockId);
      try {
        const result = await withCanvasCovered(
          (p.openHostEditor ?? openEditor)({
            element: VisualizationEditor,
            props: {
              label: metric.label,
              scope: p.scope,
              metric,
              configSnapshot: structuredClone(editConfig),
              localization: bundle.localization,
              aiView: {
                id: "editing_slide_figure" as const,
                params: {
                  deckId: p.productId,
                  slideId: p.slideId,
                  figureId: blockId,
                },
              },
              authoringContext: p.authoringContext,
              collabBinding,
            },
          }),
        );

        // On close, rebuild once from the final config (fresh items) under
        // the product's CURRENT pair and its package's context, read now, so
        // applying an edit to a stale figure also brings it up to date and a
        // reattach while the editor was open resolves under the new package.
        if (result?.updated) {
          const after = await resolveFigureMetricOrAlert(
            p.authoringContext.metrics,
            {
              metricId: metric.id,
              config: result.updated.config,
              localization: bundle.localization,
            },
            p.scope.runId,
          );
          if (!after) return;
          const rebuilt = await resolveFigureBundleInteractively(
            p.scope,
            after.metric,
            after.config,
            bundle.localization,
          );
          if (!rebuilt.ok) {
            await openAlert({ text: rebuilt.reason, intent: "danger" });
            return;
          }
          // One push: the editing id's clear and the new bundle reach the
          // tracking effect together. A push with the id still set skips the
          // figure's config and caches the bundle reference, so the carried
          // config would never reach the doc.
          batch(() => {
            setEditingFigureBlockId(undefined);
            applyFigureBundle(rebuilt.bundle);
          });
        }
      } finally {
        setEditingFigureBlockId(undefined);
      }
    } catch (err) {
      await openAlert({
        text: err instanceof Error
          ? err.message
          : "Failed to edit visualization",
        intent: "danger",
      });
    }
  }

  // The ONE figure-authoring path: a new figure from the metric wizard or a
  // copy of a saved visualization, resolved under the product's pair.
  // Inserting into an empty block and replacing an existing figure are the
  // same action.
  async function handleCreateVisualization(source: FigureSource) {
    const blockId = selectedBlockId();
    if (!blockId || tempSlide.type !== "content") return;

    const result = await withCanvasCovered(
      openFigurePicker(source, {
        scope: p.scope,
        context: p.authoringContext,
      }),
    );
    if (!result) return;

    const resolved = await resolveFigureBundleInteractively(
      p.scope,
      result.metric,
      result.config,
      getSnapshotInstanceLocalization(),
    );
    if (!resolved.ok) {
      await openAlert({ text: resolved.reason, intent: "danger" });
      return;
    }
    setFigureBlockBundle(blockId, resolved.bundle);
  }

  // Path set, not reconcile: updateBlockInLayout returns a fresh reference on
  // the path so the CRDT sync always writes it (see its comment).
  function setFigureBlockBundle(blockId: string, bundle: FigureBundle) {
    if (tempSlide.type !== "content") return;
    const updatedLayout = updateBlockInLayout(
      tempSlide.layout,
      blockId,
      (b: ContentBlock) =>
        b.type !== "figure" ? b : { type: "figure" as const, bundle },
    );
    (manuallyUpdateTempSlide as SetStoreFunction<ContentSlide>)(
      "layout",
      updatedLayout,
    );
  }

  // ── Stale figures on this slide ─────────────────────────────────────────────
  // Compared against the product's live pair, so a reattach while the slide
  // editor is open lights the selected figure's stale badge without a remount.
  const staleContext = () => ({
    scope: p.scope,
    authoringContext: p.authoringContext,
  });
  const staleFigures = () =>
    tempSlide.type === "content"
      ? findStaleFiguresInLayout(tempSlide.layout, resolveScope(p.scope))
      : [];

  // The selected block's bundle, but only when it is stale: the toolbar's
  // figure controls render the badge off this.
  const selectedStaleBundle = (): FigureBundle | undefined => {
    const blockId = selectedBlockId();
    if (!blockId) return undefined;
    return staleFigures().find((s) => s.blockId === blockId)?.bundle;
  };

  const toolbarJsx = () => (
    <div class="h-full w-full">
      <Show when={canEdit()}>
        <SlideToolbar
          tempSlide={tempSlide}
          setTempSlide={manuallyUpdateTempSlide}
          showCoverLogosByDefault={p.deckConfigSnapshot.logos.cover
            .showByDefault}
          showHeaderLogosByDefault={p.deckConfigSnapshot.logos.header
            .showByDefault}
          showFooterLogosByDefault={p.deckConfigSnapshot.logos.footer
            .showByDefault}
          hasGlobalFooterText={p.deckConfigSnapshot.globalFooterText !==
            undefined}
          canEdit={canEdit()}
          canUndoRedo={canUndoRedo()}
          onUndo={undo}
          onRedo={redo}
          onTypeChange={handleTypeChange}
          selectedBlockId={selectedBlockId()}
          selectedTextTarget={selectedTextTarget()}
          textEditor={textEditor()}
          onEditText={editText}
          onAddField={addTitleField}
          onAddSlide={p.onAddSlide}
          onShowLayoutMenu={handleShowLayoutMenu}
          menuRowHost={p.menuRowHost}
          onBlockTypeChange={handleBlockTypeChange}
          updateBlock={updateBlock}
          staleFigureBundle={selectedStaleBundle()}
          staleContext={staleContext()}
          onFigureUpdated={(bundle) => {
            const blockId = selectedBlockId();
            if (blockId) setFigureBlockBundle(blockId, bundle);
          }}
          onEditVisualization={handleEditVisualization}
          onCreateVisualization={handleCreateVisualization}
        />
      </Show>
    </div>
  );

  // The open slide's connection and save state, in the deck's header: the
  // report's save indicator, for slides. Collab supersedes the REST save
  // path, so "Live" means edits are streaming to the room AND the room is
  // checkpointing them.
  const saveIndicator = createMemo(() => {
    if (collabReady() && collabSocketOpen()) {
      if (docSaveFailing("slide", p.slideId)) {
        return {
          text: t3({
            en: "Not saving — retrying…",
            fr: "Non enregistré — nouvel essai…",
            pt: "Não está a guardar — a tentar novamente…",
          }),
          dot: "bg-danger",
        };
      }
      return {
        text: t3({ en: "Live", fr: "En direct", pt: "Em direto" }),
        dot: "bg-success",
      };
    }
    if (collabReady()) {
      return {
        text: t3({
          en: "Offline — reconnecting…",
          fr: "Hors ligne — reconnexion…",
          pt: "Offline — a reconectar…",
        }),
        dot: "bg-warning",
      };
    }
    return needsSave()
      ? {
        text: t3({
          en: "Unsaved changes",
          fr: "Modifications non enregistrées",
          pt: "Alterações não guardadas",
        }),
        dot: "bg-base-300",
      }
      : {
        text: t3({ en: "Connecting…", fr: "Connexion…", pt: "A ligar…" }),
        dot: "bg-base-300",
      };
  });

  // Every slide switch remounts this editor, and its room takes a moment to
  // sync, so the honest first state is "Connecting...". Shown at once it is a
  // two-frame flicker in the deck's header, and a wider word than "Live", so
  // it shoves the buttons beside it. The dot therefore stays BLANK until the
  // room syncs or the wait becomes worth reporting; the header holds its
  // width meanwhile.
  const [waitedForCollab, setWaitedForCollab] = createSignal(false);
  onMount(() => {
    const timer = setTimeout(() => setWaitedForCollab(true), 600);
    onCleanup(() => clearTimeout(timer));
  });
  const statusShown = () => collabReady() || needsSave() || waitedForCollab();

  const statusJsx = () => (
    <Show when={statusShown()}>
      <div
        class="ui-text-caption flex items-center gap-1.5 whitespace-nowrap"
        data-tour="slide-save-status"
      >
        <div
          class="h-1.5 w-1.5 flex-none rounded-full"
          classList={{ [saveIndicator().dot]: true }}
        />
        <span>{saveIndicator().text}</span>
      </div>
    </Show>
  );

  return (
    <EditorWrapper>
      <div class="flex h-full w-full flex-col">
        <Show
          when={p.toolbarHost}
          fallback={<div data-cursor-zone="header">{toolbarJsx()}</div>}
        >
          {(host) => <Portal mount={host()}>{toolbarJsx()}</Portal>}
        </Show>
        <Show when={p.statusHost}>
          {(host) => <Portal mount={host()}>{statusJsx()}</Portal>}
        </Show>
        {
          /* Room checkpoint health, for a slide editor with nowhere to put the
            dot: edits relay live between peers, but the server can't persist
            them right now. */
        }
        <Show
          when={!p.statusHost &&
            collabReady() &&
            collabSocketOpen() &&
            docSaveFailing("slide", p.slideId)}
        >
          <div class="ui-text-caption border-b flex items-center gap-1.5 px-3 py-1">
            <div class="bg-danger h-1.5 w-1.5 flex-none rounded-full" />
            <span>
              {t3({
                en: "Not saving — retrying…",
                fr: "Non enregistré — nouvel essai…",
                pt: "Não está a guardar — a tentar novamente…",
              })}
            </span>
          </div>
        </Show>
        <div class="min-h-0 flex-1">
          <div
            class="bg-base-200 h-full w-full overflow-auto"
            data-cursor-zone="canvas-area"
            data-tour="slide-canvas"
          >
            <Show when={pageInputs().status === "loading"}>
              <div class="flex h-full items-center justify-center">
                <div class="text-base-content-muted">
                  {t3({
                    en: "Rendering slide...",
                    fr: "Rendu de la diapositive...",
                    pt: "A renderizar diapositivo...",
                  })}
                </div>
              </div>
            </Show>
            <Show when={pageInputs().status === "error"}>
              <div class="flex h-full items-center justify-center">
                <div class="text-danger">
                  Error: {(pageInputs() as any).err}
                </div>
              </div>
            </Show>
            {
              /* Mounted while there is no page to show too: a holder given
                none ends the edit of its text, where one unmounted would leave
                it to start again, and take the focus, when the page is back. */
            }
            <div
              class="ui-pad-lg bg-base-200 h-full w-full overflow-auto"
              classList={{ hidden: readyPageInputs() === undefined }}
              onPointerDown={handleGreyPress}
            >
              <EditablePageHolder
                pageInputs={readyPageInputs()}
                canvasElementId="SLIDE_EDITOR_CANVAS"
                pageWidthDu={PAGE_WIDTH_DU}
                pageHeightDu={PAGE_HEIGHT_DU}
                fitWithin={true}
                showLayoutBoundaries={true}
                readOnly={!canEdit()}
                isEditable={isEditableTarget}
                selected={selectedTargets()}
                onSelectedChange={(targets) => setSelected(targets.at(-1))}
                editing={editing()}
                onEditingChange={setEditing}
                bindText={bindText}
                onTextEditor={setTextEditor}
                peers={peers()}
                onEdit={handleEdit}
                onContextMenu={handleCanvasContextMenu}
              />
            </div>
            {/* Figma-style live cursors. */}
            <SlideEditorCursors
              slideId={p.slideId}
              awareness={() => session()?.awareness}
              enabled={slideCursorsEnabled}
              covered={() => subEditorOpen() > 0}
            />
          </div>
        </div>
      </div>
    </EditorWrapper>
  );
}
