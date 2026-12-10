import { type FigureBundle, type ScopeId, t3, TC } from "lib";
import {
  type AlertComponentProps,
  createFormAction,
  Input,
  ModalContainer,
  Select,
} from "panther";
import { createMemo, createSignal } from "solid-js";
import { serverActions } from "~/server_actions";
import { instanceState } from "~/state/instance/t1_store";
import { folderPathOptions, GENERAL_ID, generalLabel } from "./_shared/mod.ts";

type Props = {
  title: string;
  // What the name starts as, and what a blank name falls back to: the label
  // of the figure's metric.
  defaultLabel: string;
  runId: string;
  scopeId: ScopeId;
  bundle: FigureBundle;
};

type ReturnType = { productId: string } | undefined;

// The last step of a new visualization: its name and its folder (General
// first), as a deck or a report takes them in CreateProductModal. The create
// happens here, so a refusal shows in the dialog and the figure the user
// just configured is still in hand to try again.
export function NameVisualizationModal(
  p: AlertComponentProps<Props, ReturnType>,
) {
  const [label, setLabel] = createSignal(p.defaultLabel);
  const [folderId, setFolderId] = createSignal(GENERAL_ID);
  const folderOptions = createMemo(() => [
    { value: GENERAL_ID, label: generalLabel() },
    ...folderPathOptions(instanceState.folders, {}),
  ]);

  const save = createFormAction(
    async (e: MouseEvent) => {
      e.preventDefault();
      return await serverActions.createVisualization({
        folderId: folderId() === GENERAL_ID ? null : folderId(),
        runId: p.runId,
        scopeId: p.scopeId,
        label: label().trim() || p.defaultLabel,
        bundle: p.bundle,
      });
    },
    (data) => {
      p.close({ productId: data.productId });
    },
  );

  return (
    <ModalContainer
      title={p.title}
      form
      onCancel={() => p.close(undefined)}
      actions={[{
        label: t3({ en: "Create", fr: "Créer", pt: "Criar" }),
        onClick: save.click,
        state: save.state(),
      }]}
    >
      <div class="ui-spy-sm">
        <Input
          label={t3({ en: "Name", fr: "Nom", pt: "Nome" })}
          value={label()}
          onChange={setLabel}
          placeholder={p.defaultLabel}
          autoFocus
          fullWidth
        />
        <Select
          label={t3(TC.folder)}
          options={folderOptions()}
          value={folderId()}
          onChange={setFolderId}
          fullWidth
        />
      </div>
    </ModalContainer>
  );
}
