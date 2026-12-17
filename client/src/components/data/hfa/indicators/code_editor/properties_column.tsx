import {
  type HfaIndicatorCategory,
  type HfaIndicatorEditorDraft,
  type HfaIndicatorEditorPatch,
  type HfaIndicatorServiceCategory,
  type HfaIndicatorSubCategory,
  type HfaIndicatorVariantGroup,
  t3,
} from "lib";
import { Input, MultiSelect, RadioGroup, Select, TextArea } from "panther";
import type { JSX } from "solid-js";

export function PropertiesColumn(p: {
  verification: JSX.Element;
  draft: Omit<HfaIndicatorEditorDraft, "code" | "variantCode">;
  categories: HfaIndicatorCategory[];
  subCategories: HfaIndicatorSubCategory[];
  serviceCategories: HfaIndicatorServiceCategory[];
  variantGroups: HfaIndicatorVariantGroup[];
  onChange: (patch: HfaIndicatorEditorPatch) => void;
  onVariantGroupChange: (groupId: string | null) => void;
}) {
  return (
    <div class="ui-pad ui-spy">
      {p.verification}
      <Input
        label={t3({
          en: "Short label",
          fr: "Libellé court",
          pt: "Etiqueta curta",
        })}
        value={p.draft.shortLabel}
        onChange={(v) => p.onChange({ shortLabel: v })}
        fullWidth
      />
      <TextArea
        label={t3({
          en: "Long label",
          fr: "Libellé long",
          pt: "Etiqueta longa",
        })}
        value={p.draft.definition}
        onChange={(v) => p.onChange({ definition: v })}
        rows={3}
        fullWidth
      />
      <Select
        label={t3({ en: "Category", fr: "Catégorie", pt: "Categoria" })}
        value={p.draft.categoryId ?? ""}
        onChange={(v) => p.onChange({ categoryId: v || null })}
        options={[
          {
            value: "",
            label: t3({
              en: "— None —",
              fr: "— Aucune —",
              pt: "— Nenhuma —",
            }),
          },
          ...p.categories.map((c) => ({ value: c.id, label: c.label })),
        ]}
        fullWidth
      />
      <Select
        label={t3({
          en: "Sub-category",
          fr: "Sous-catégorie",
          pt: "Subcategoria",
        })}
        value={p.draft.subCategoryId ?? ""}
        onChange={(v) => p.onChange({ subCategoryId: v || null })}
        options={p.draft.categoryId
          ? [
            {
              value: "",
              label: t3({
                en: "— None —",
                fr: "— Aucune —",
                pt: "— Nenhuma —",
              }),
            },
            ...p.subCategories
              .filter((sc) => sc.categoryId === p.draft.categoryId)
              .map((sc) => ({ value: sc.id, label: sc.label })),
          ]
          : [{
            value: "",
            label: t3({
              en: "— Select category first —",
              fr: "— Sélectionnez d'abord une catégorie —",
              pt: "— Selecione primeiro uma categoria —",
            }),
          }]}
        fullWidth
      />
      <MultiSelect
        label={t3({
          en: "Service categories",
          fr: "Catégories de service",
          pt: "Categorias de serviço",
        })}
        values={p.draft.serviceCategoryIds}
        onChange={(v) => p.onChange({ serviceCategoryIds: v })}
        options={p.serviceCategories.map((sc) => ({
          value: sc.id,
          label: sc.label,
        }))}
      />
      <Select
        label={t3({
          en: "Variant group",
          fr: "Groupe de variantes",
          pt: "Grupo de variantes",
        })}
        value={p.draft.variantGroupId ?? ""}
        onChange={(v) => p.onVariantGroupChange(v || null)}
        options={[
          {
            value: "",
            label: t3({
              en: "— None —",
              fr: "— Aucun —",
              pt: "— Nenhum —",
            }),
          },
          ...p.variantGroups.map((g) => ({ value: g.id, label: g.label })),
        ]}
        fullWidth
      />
      <RadioGroup
        label={t3({ en: "Type", fr: "Type", pt: "Tipo" })}
        value={p.draft.type}
        onChange={(v) => p.onChange({ type: v })}
        options={[
          {
            value: "binary",
            label: t3({ en: "Boolean", fr: "Booléen", pt: "Booleano" }),
          },
          {
            value: "numeric",
            label: t3({ en: "Numeric", fr: "Numérique", pt: "Numérico" }),
          },
        ]}
        horizontal
      />
      <RadioGroup
        label={t3({
          en: "Aggregation",
          fr: "Agrégation",
          pt: "Agregação",
        })}
        value={p.draft.aggregation}
        onChange={(v) => p.onChange({ aggregation: v })}
        options={[
          {
            value: "sum",
            label: t3({ en: "Sum", fr: "Somme", pt: "Soma" }),
          },
          {
            value: "avg",
            label: t3({ en: "Average", fr: "Moyenne", pt: "Média" }),
          },
        ]}
        horizontal
      />
    </div>
  );
}
