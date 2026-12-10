import { type IcehIndicator, icehIndicatorsCsvTable, t3, TC } from "lib";
import { Button, Csv, downloadCsv, Table, type TableColumn } from "panther";

type DisplayRow = IcehIndicator & { _key: string };

export function IndicatorsTab(p: { indicators: IcehIndicator[] }) {
  const rows: DisplayRow[] = p.indicators.map((r) => ({
    ...r,
    _key: r.indicatorCode,
  }));

  const columns: TableColumn<DisplayRow>[] = [
    {
      key: "indicatorCode",
      header: t3({ en: "Code", fr: "Code", pt: "Código" }),
      sortable: true,
      render: (item) => <span class="font-mono">{item.indicatorCode}</span>,
    },
    {
      key: "indicatorName",
      header: t3({ en: "Name", fr: "Nom", pt: "Nome" }),
      sortable: true,
    },
    {
      key: "category",
      header: t3({ en: "Category", fr: "Catégorie", pt: "Categoria" }),
      sortable: true,
    },
    {
      key: "numerator",
      header: t3({ en: "Numerator", fr: "Numérateur", pt: "Numerador" }),
      sortable: false,
      render: (item) => <span>{item.numerator}</span>,
    },
    {
      key: "denominator",
      header: t3({ en: "Denominator", fr: "Dénominateur", pt: "Denominador" }),
      sortable: false,
      render: (item) => <span>{item.denominator}</span>,
    },
  ];

  return (
    <div class="ui-pad h-full w-full">
      <Table
        data={rows}
        columns={columns}
        keyField="_key"
        noRowsMessage={t3({
          en: "No indicators found",
          fr: "Aucun indicateur trouvé",
          pt: "Nenhum indicador encontrado",
        })}
        itemLabel={{
          one: t3({ en: "indicator", fr: "indicateur", pt: "indicador" }),
          other: t3({ en: "indicators", fr: "indicateurs", pt: "indicadores" }),
        }}
        toolbar={{
          children: (
            <Button
              iconName="download"
              onClick={() =>
                downloadCsv(
                  new Csv(icehIndicatorsCsvTable(p.indicators)),
                  "iceh_indicators.csv",
                )}
            >
              {t3(TC.download)}
            </Button>
          ),
        }}
        paddingY="compact"
      />
    </div>
  );
}
