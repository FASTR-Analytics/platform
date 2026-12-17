import { MergeView } from "@codemirror/merge";
import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import {
  composeHfaIndicatorLabel,
  getHfaIndicatorMeasure,
  type HfaIndicator,
  type HfaIndicatorReviewBefore,
  type HfaTaxonomyInput,
  t3,
  type TranslatableString,
} from "lib";
import { type AlertComponentProps, ModalContainer } from "panther";
import { onCleanup, onMount } from "solid-js";

type IndicatorFields = Omit<HfaIndicator, "indicatorId" | "sortOrder">;

type CodeRow = { timePoint: string; code: string; filterCode?: string };

type VariantCodeRow = { timePoint: string; itemId: string; code: string };

// One side of the view: an indicator with its main and variant code.
type IndicatorLaidOut = {
  fields: IndicatorFields;
  code: CodeRow[];
  variantCode: VariantCodeRow[];
};

type Props = {
  indicatorId: string;
  before: HfaIndicatorReviewBefore;
  current: IndicatorLaidOut;
  timePoints: string[];
  taxonomy: HfaTaxonomyInput;
};

// The indicator before the AI's first edit since a person last verified it,
// against the indicator as stored, in a read-only merge view that highlights
// what changed and folds what did not. An indicator the AI created has an
// empty left side.
export function HfaIndicatorChangesModal(
  p: AlertComponentProps<Props, undefined>,
) {
  let parent!: HTMLDivElement;
  let merge: MergeView | undefined;

  onMount(() => {
    const layout = (side: IndicatorLaidOut) =>
      indicatorLayout(p.indicatorId, side, p.timePoints, p.taxonomy);
    const before = p.before;
    const base = [
      EditorView.editable.of(false),
      EditorState.readOnly.of(true),
      EditorView.lineWrapping,
      EditorView.theme({
        ".cm-content": { padding: "8px 12px", fontFamily: "monospace" },
        ".cm-changeGutter": { width: "6px", paddingLeft: "0" },
        ".cm-gutters": { border: "none" },
      }),
    ];
    merge = new MergeView({
      a: {
        doc: before.kind === "created" ? "" : layout({
          fields: before.indicator,
          code: before.code,
          variantCode: before.variantCode,
        }),
        extensions: base,
      },
      b: {
        doc: layout(p.current),
        extensions: [
          ...base,
          EditorView.theme({
            "&": { borderLeft: "1px solid var(--color-base-300)" },
          }),
        ],
      },
      parent,
      gutter: true,
      highlightChanges: true,
      collapseUnchanged: {},
    });
  });

  onCleanup(() => merge?.destroy());

  return (
    <ModalContainer
      title={composeHfaIndicatorLabel(p.current.fields, "compact")}
      subtitle={t3({
        en: "Left: before the AI's edits. Right: as saved now.",
        fr:
          "À gauche : avant les modifications de l'IA. À droite : tel qu'enregistré maintenant.",
        pt:
          "À esquerda: antes das alterações da IA. À direita: como está guardado agora.",
      })}
      width="4xl"
      onClose={{ kind: "close", onClick: () => p.close(undefined) }}
    >
      <div class="border-base-300 overflow-hidden rounded border text-xs">
        <div ref={parent} />
      </div>
    </ModalContainer>
  );
}

// One indicator as text: a header, its fields, then per time point the main
// code, the filter and each item's variant code. The two sides are diffed
// line by line, so every line names what it holds. A time point the dataset
// no longer has, which a snapshot taken before a rename may hold, follows the
// dataset's own.
function indicatorLayout(
  indicatorId: string,
  { fields, code, variantCode }: IndicatorLaidOut,
  timePoints: string[],
  taxonomy: HfaTaxonomyInput,
): string {
  const none = t3({ en: "none", fr: "aucun", pt: "nenhum" });
  const field = (label: TranslatableString, value: string) =>
    `  ${t3(label)}: ${value || none}`;
  const labelOf = (items: { id: string; label: string }[], id: string) =>
    items.find((i) => i.id === id)?.label ?? id;
  const lines = [
    `${indicatorId}: ${composeHfaIndicatorLabel(fields, "full")}`,
    field(
      { en: "Short label", fr: "Libellé court", pt: "Etiqueta curta" },
      fields.shortLabel,
    ),
    field(
      { en: "Long label", fr: "Libellé long", pt: "Etiqueta longa" },
      fields.definition,
    ),
    field(
      { en: "Measure", fr: "Mesure", pt: "Medida" },
      `${
        t3(getHfaIndicatorMeasure(fields.type, fields.aggregation).label)
      } (${fields.type}, ${fields.aggregation})`,
    ),
    field(
      { en: "Categories", fr: "Catégories", pt: "Categorias" },
      [
        fields.categoryId === null
          ? none
          : labelOf(taxonomy.categories, fields.categoryId),
        fields.subCategoryId === null
          ? none
          : labelOf(taxonomy.subCategories, fields.subCategoryId),
        fields.serviceCategoryIds
          .map((id) => labelOf(taxonomy.serviceCategories, id))
          .join(", ") || none,
      ].join(" / "),
    ),
    field(
      {
        en: "Variant group",
        fr: "Groupe de variantes",
        pt: "Grupo de variantes",
      },
      fields.variantGroupId === null
        ? ""
        : labelOf(taxonomy.variantGroups, fields.variantGroupId),
    ),
  ];
  const rounds = [
    ...timePoints,
    ...new Set(
      [...code, ...variantCode]
        .map((c) => c.timePoint)
        .filter((tp) => !timePoints.includes(tp)),
    ),
  ];
  for (const tp of rounds) {
    const main = code.find((c) => c.timePoint === tp);
    const variants = variantCode.filter((v) => v.timePoint === tp);
    if (!main?.code.trim() && !main?.filterCode?.trim() && !variants.length) {
      continue;
    }
    lines.push(`  ${tp}: ${main?.code.trim() ?? ""}`);
    if (main?.filterCode?.trim()) {
      lines.push(
        `    ${
          t3({ en: "filter", fr: "filtre", pt: "filtro" })
        }: ${main.filterCode.trim()}`,
      );
    }
    for (const v of variants) {
      lines.push(
        `    ${labelOf(taxonomy.variantItems, v.itemId)}: ${v.code.trim()}`,
      );
    }
  }
  return lines.join("\n");
}
