// ⚠️  SYNCED FROM report-forge (github.com/NicholasWillmott/report-forge)
// ⚠️  DO NOT EDIT HERE - changes are overwritten on the next sync.
//     Edit the report-forge repo, then run its ./sync.

import { createSignal, For, onMount, Show } from "solid-js";
import type { FastrReportTheme } from "../../engine/report_fastr_themes.ts";
import {
  FASTR_FONT_PAIRS,
  type FastrLook,
} from "../../engine/report_fastr_looks.ts";
import { t3 } from "../../engine/i18n.ts";
import { Button, FormError, Icon, Modal, type ModalProps } from "../kit/mod.ts";

import { fastrThemeCaption, fastrThemeLabel } from "./fastr_theme_labels.ts";
import {
  FastrCustomThemeMock,
  FastrLookMock,
  FastrThemeMock,
  FastrThemeMockStyles,
} from "./fastr_theme_mock.tsx";
import type { ReportPalette } from "./types.ts";

// The document's look, chosen from inside the document. The editor opens it
// unprompted the first time a new document is opened (settings.themeChosen
// === false) and from the Page menu after that.
//
// The body carries no CSS, so re-theming can never invalidate it.
//
// Tiles are the real stylesheets (FastrThemeMock), so a preview is exactly
// what the document becomes. A saved palette repaints the default theme.

export type ThemeChoice = {
  theme: FastrReportTheme;
  palette?: ReportPalette;
  // Keep the document's own look (the custom look tile): anything else the
  // picker applies replaces it.
  keepLook?: boolean;
};

export type ThemeModalResult =
  // The look was applied (by `apply`, which the modal has already awaited).
  | { applied: true }
  // Open the host's palette editor. The caller runs it and re-opens this
  // modal after, so a host's own dialog never has to stack on this one.
  | { editPalette: ReportPalette | undefined };

type Sel =
  | { kind: "look" }
  | { kind: "theme"; value: FastrReportTheme }
  | { kind: "custom"; style: ReportPalette };

type Props = ModalProps<
  {
    documentTitle: string;
    // The themes on offer, in order.
    themes: readonly FastrReportTheme[];
    // The document's current look, so the modal opens on what it already is.
    theme: FastrReportTheme;
    // The document's own look over that theme, when it has one: shown as a
    // tile of its own, selected on open.
    look?: FastrLook;
    paletteId?: string;
    // The host's saved palettes, and whether it can edit one (and so make
    // one: the picker's own "new" tile).
    listPalettes?: () => Promise<ReportPalette[]>;
    canEditPalettes: boolean;
    // What the host calls them (ReportForgeProps.palettes.words).
    paletteWords?: {
      badge: string;
      newLabel: string;
      newHint?: string;
      section?: string;
    };
    // Applies the choice (the host stores it). Rejects with the reason when
    // it could not, which the modal shows.
    apply: (choice: ThemeChoice) => Promise<void>;
  },
  ThemeModalResult
>;

export function ThemeModal(p: Props) {
  const [selected, setSelected] = createSignal<Sel | undefined>(
    p.look !== undefined
      ? { kind: "look" }
      : p.paletteId === undefined
      ? { kind: "theme", value: p.theme }
      : undefined,
  );
  const [customStyles, setCustomStyles] = createSignal<ReportPalette[]>([]);
  const [saving, setSaving] = createSignal(false);
  const [saveError, setSaveError] = createSignal<string>();

  onMount(() => {
    void (async () => {
      const list = await p.listPalettes?.().catch(() => []) ?? [];
      setCustomStyles(list);
      // A palette is only selectable once its row has loaded.
      const current = list.find((s) => s.id === p.paletteId);
      if (current && p.look === undefined) {
        setSelected({ kind: "custom", style: current });
      }
    })();
  });

  function isSelected(sel: Sel): boolean {
    const cur = selected();
    if (!cur) return false;
    if (cur.kind === "look" && sel.kind === "look") return true;
    if (cur.kind === "theme" && sel.kind === "theme") {
      return cur.value === sel.value;
    }
    if (cur.kind === "custom" && sel.kind === "custom") {
      return cur.style.id === sel.style.id;
    }
    return false;
  }

  async function apply(sel: Sel | undefined) {
    if (!sel || saving()) return;
    setSaving(true);
    setSaveError(undefined);
    try {
      // A palette rides the default stylesheet and repaints it with its own
      // colours, exactly as its tile shows it.
      await p.apply(
        sel.kind === "look"
          ? { theme: p.theme, keepLook: true }
          : sel.kind === "theme"
          ? { theme: sel.value }
          : { theme: "default", palette: sel.style },
      );
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : String(e));
      setSaving(false);
      return;
    }
    setSaving(false);
    p.close({ applied: true });
  }

  return (
    <Modal
      width="2xl"
      title={t3({
        en: `Choose a theme for “${p.documentTitle}”`,
        fr: `Choisissez un thème pour « ${p.documentTitle} »`,
        pt: `Escolha um tema para “${p.documentTitle}”`,
      })}
      onCancel={() => p.close(undefined)}
      actions={[{
        label: t3({
          en: "Apply theme",
          fr: "Appliquer le thème",
          pt: "Aplicar tema",
        }),
        onClick: () => void apply(selected()),
        loading: saving(),
        disabled: selected() === undefined,
        iconName: "check" as const,
        intent: "success" as const,
      }]}
    >
      <FastrThemeMockStyles
        customStyles={customStyles()}
        look={p.look === undefined ? undefined : { theme: p.theme, look: p.look }}
      />
      <div class="rf:ui-spy-sm">
        <div class="rf:text-base-content-muted rf:text-sm">
          {t3({
            en:
              "The theme is the report's real stylesheet, so these previews are exactly what you get. You can change it again at any time from the Page menu.",
            fr:
              "Le thème est la feuille de style réelle du rapport : ces aperçus sont exactement ce que vous obtiendrez. Vous pouvez en changer à tout moment depuis le menu Page.",
            pt:
              "O tema é a folha de estilos real do relatório, por isso estas pré-visualizações são exatamente o que vai obter. Pode alterá-lo a qualquer momento no menu Página.",
          })}
        </div>
        <div class="rf:grid rf:grid-cols-2 rf:gap-3 rf:md:grid-cols-3 rf:xl:grid-cols-4">
          {/* The document's own look first: picking anything else drops it. */}
          <Show when={p.look}>
            {(look) => (
              <button
                type="button"
                class="rf:ui-focusable rf:group rf:p-1.5 rf:text-left"
                classList={{
                  "rf:ring-primary rf:ring-2": isSelected({ kind: "look" }),
                  "rf:hover:bg-base-200": !isSelected({ kind: "look" }),
                }}
                onClick={() => setSelected({ kind: "look" })}
                onDblClick={() => void apply({ kind: "look" })}
              >
                <FastrLookMock />
                <div class="rf:text-base-content rf:font-700 rf:mt-1.5">
                  {t3({
                    en: "This report's look",
                    fr: "Le style de ce rapport",
                    pt: "O estilo deste relatório",
                  })}
                </div>
                <div class="rf:text-base-content-muted rf:text-xs rf:leading-snug">
                  {lookCaption(p.theme, look())}
                </div>
              </button>
            )}
          </Show>
          <For each={p.themes}>
            {(theme) => {
              const sel: Sel = { kind: "theme", value: theme };
              return (
                <button
                  type="button"
                  class="rf:ui-focusable rf:group rf:p-1.5 rf:text-left"
                  classList={{
                    "rf:ring-primary rf:ring-2": isSelected(sel),
                    "rf:hover:bg-base-200": !isSelected(sel),
                  }}
                  onClick={() => setSelected(sel)}
                  onDblClick={() => void apply(sel)}
                >
                  <FastrThemeMock theme={theme} />
                  <div class="rf:text-base-content rf:font-700 rf:mt-1.5">
                    {fastrThemeLabel(theme)}
                  </div>
                  <div class="rf:text-base-content-muted rf:text-xs rf:leading-snug">
                    {fastrThemeCaption(theme)}
                  </div>
                </button>
              );
            }}
          </For>
        </div>
        {/* The host's own styles, ruled off from the built-in themes. */}
        <Show when={customStyles().length > 0 || p.canEditPalettes}>
          <div class="rf:flex rf:items-center rf:gap-3 rf:pt-2">
            <span class="rf:text-base-content-muted rf:text-xs rf:font-700">
              {p.paletteWords?.section ??
                t3({
                  en: "Saved styles",
                  fr: "Styles enregistrés",
                  pt: "Estilos guardados",
                })}
            </span>
            <div class="rf:border-base-300 rf:flex-1 rf:border-t" />
          </div>
        </Show>
        <div class="rf:grid rf:grid-cols-2 rf:gap-3 rf:md:grid-cols-3 rf:xl:grid-cols-4">
          <For each={customStyles()}>
            {(style) => {
              const sel: Sel = { kind: "custom", style };
              return (
                <button
                  type="button"
                  class="rf:ui-focusable rf:group rf:relative rf:p-1.5 rf:text-left"
                  classList={{
                    "rf:ring-primary rf:ring-2": isSelected(sel),
                    "rf:hover:bg-base-200": !isSelected(sel),
                  }}
                  onClick={() => setSelected(sel)}
                  onDblClick={() => void apply(sel)}
                >
                  <FastrCustomThemeMock style={style} />
                  <div class="rf:text-base-content rf:font-700 rf:mt-1.5 rf:flex rf:items-center rf:gap-1.5">
                    <span class="rf:min-w-0 rf:truncate">{style.label}</span>
                    <span class="rf:bg-base-300 rf:text-base-content rf:rounded rf:px-1 rf:text-xs">
                      {p.paletteWords?.badge ??
                        t3({ en: "custom", fr: "perso", pt: "próprio" })}
                    </span>
                  </div>
                  <div class="rf:text-base-content-muted rf:text-xs rf:leading-snug">
                    {style.description}
                  </div>
                  {/* Only when the host can edit a palette. */}
                  <Show when={p.canEditPalettes}>
                    <span
                      role="button"
                      tabIndex={0}
                      class="rf:bg-base-100 rf:hover:bg-base-200 rf:absolute rf:top-3 rf:right-3 rf:rounded rf:border rf:p-1"
                      title={t3({
                        en: "Edit style",
                        fr: "Modifier le style",
                        pt: "Editar estilo",
                      })}
                      onClick={(e) => {
                        e.stopPropagation();
                        p.close({ editPalette: style });
                      }}
                    >
                      <Icon name="pencil" class="rf:h-3.5 rf:w-3.5" />
                    </span>
                  </Show>
                </button>
              );
            }}
          </For>
          {/* A new one, in the host's own editor. */}
          <Show when={p.canEditPalettes}>
            <button
              type="button"
              class="rf:ui-focusable rf:hover:bg-base-200 rf:flex rf:min-h-32 rf:flex-col rf:items-center rf:justify-center rf:gap-1.5 rf:rounded rf:border rf:border-dashed rf:p-3 rf:text-center"
              onClick={() => p.close({ editPalette: undefined })}
            >
              <Icon name="plus" class="rf:h-5 rf:w-5" />
              <span class="rf:text-base-content rf:font-700">
                {p.paletteWords?.newLabel ??
                  t3({
                    en: "New style",
                    fr: "Nouveau style",
                    pt: "Novo estilo",
                  })}
              </span>
              <Show when={p.paletteWords?.newHint}>
                {(hint) => (
                  <span class="rf:text-base-content-muted rf:text-xs rf:leading-snug">
                    {hint()}
                  </span>
                )}
              </Show>
            </button>
          </Show>
        </div>
        <FormError error={saveError()} />
      </div>
    </Modal>
  );
}

// One line on what a look is made of: its base theme and its typefaces.
function lookCaption(theme: FastrReportTheme, look: FastrLook): string {
  const parts = [
    t3({
      en: `Based on ${fastrThemeLabel(theme)}`,
      fr: `D'après ${fastrThemeLabel(theme)}`,
      pt: `Com base em ${fastrThemeLabel(theme)}`,
    }),
  ];
  if (look.fonts !== undefined) parts.push(t3(FASTR_FONT_PAIRS[look.fonts].label));
  if (look.palette !== undefined) {
    parts.push(t3({ en: "own colours", fr: "couleurs propres", pt: "cores próprias" }));
  }
  return parts.join(" · ");
}
