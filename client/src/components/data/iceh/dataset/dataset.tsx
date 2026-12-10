import { icehDataCsvTable, type IcehDataDetail, t3, TC } from "lib";
import {
  Button,
  createButtonAction,
  Csv,
  downloadCsv,
  FrameRight,
  FrameTop,
  getEditorWrapper,
  HeadingBar,
} from "panther";
import { createEffect, createSignal, Show } from "solid-js";
import { serverActions } from "~/server_actions";
import { instanceState } from "~/state/instance/t1_store";
import { getDatasetIcehDisplayInfoFromCacheOrFetch } from "~/state/instance/t2_datasets";
import { DatasetItemsHolder } from "./dataset_items_holder";
import { DeleteData } from "./delete_data";
import { DatasetIcehImports } from "../imports/mod.ts";
import { can } from "~/state/instance/permissions";

type Props = {
  close: (v: undefined) => void;
};

export function InstanceDatasetIceh(p: Props) {
  const { openEditor, EditorWrapper } = getEditorWrapper();

  const [detail, setDetail] = createSignal<IcehDataDetail | undefined>(
    undefined,
  );

  async function fetchDetail() {
    try {
      const result = await serverActions.getDatasetIcehDetail({});
      if (result.success) {
        setDetail(result.data);
      }
    } catch {
      // Silent fail
    }
  }

  // The cache hash flips on every import/delete (SSE-pushed), so tracking it
  // keeps the sidebar's data facts fresh with no polling.
  createEffect(() => {
    void instanceState.icehCacheHash;
    void fetchDetail();
  });

  async function openImports() {
    await openEditor({ element: DatasetIcehImports, props: {} });
    await fetchDetail();
  }

  const downloadData = createButtonAction(
    () =>
      getDatasetIcehDisplayInfoFromCacheOrFetch(instanceState.icehCacheHash),
    (data) =>
      downloadCsv(new Csv(icehDataCsvTable(data.dataRows)), "iceh_data.csv"),
  );

  async function deleteData() {
    await openEditor({
      element: DeleteData,
      props: {
        silentFetch: fetchDetail,
      },
    });
  }

  return (
    <EditorWrapper>
      <FrameTop
        panelChildren={
          <HeadingBar
            tonal
            onBack={() => p.close(undefined)}
            heading={t3({
              en: "DATASET",
              fr: "JEU DE DONNÉES",
              pt: "CONJUNTO DE DADOS",
            })}
            subheading={t3({
              en: "ICEH Equity Data",
              fr: "Données d'équité ICEH",
              pt: "Dados de equidade ICEH",
            })}
          >
            <Show when={(detail()?.dataRows ?? 0) > 0}>
              <Button
                iconName="download"
                state={downloadData.state()}
                onClick={downloadData.click}
              >
                {t3(TC.download)}
              </Button>
            </Show>
          </HeadingBar>
        }
      >
        <FrameRight
          panelChildren={
            <Show when={can("can_configure_data")}>
              <div class="ui-pad ui-spy flex h-full max-w-64 flex-col overflow-auto">
                <div class="">
                  <Button
                    onClick={openImports}
                    iconName="databaseImport"
                    fullWidth
                  >
                    {t3({
                      en: "Imports",
                      fr: "Importations",
                      pt: "Importações",
                    })}
                  </Button>
                </div>
                <Show when={detail() && detail()!.dataRows > 0}>
                  <div class="">
                    <Button
                      onClick={deleteData}
                      intent="danger"
                      iconName="trash"
                      outline
                      fullWidth
                    >
                      {t3({
                        en: "Delete data",
                        fr: "Supprimer les données",
                        pt: "Eliminar os dados",
                      })}
                    </Button>
                  </div>
                </Show>
              </div>
            </Show>
          }
        >
          <div class="h-full w-full">
            <Show
              when={detail() && detail()!.dataRows > 0}
              fallback={
                <div class="ui-pad">
                  {t3({ en: "No data", fr: "Aucune donnée", pt: "Sem dados" })}
                </div>
              }
            >
              <DatasetItemsHolder />
            </Show>
          </div>
        </FrameRight>
      </FrameTop>
    </EditorWrapper>
  );
}
