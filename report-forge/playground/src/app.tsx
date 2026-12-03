// ⚠️  SYNCED FROM report-forge (github.com/NicholasWillmott/report-forge)
// ⚠️  DO NOT EDIT HERE - changes are overwritten on the next sync.
//     Edit the report-forge repo, then run its ./sync.

// The whole of a host: a document in three signals, an in-memory image
// store, and the editor. Nothing here comes from any application.
import { createSignal } from "solid-js";
import {
  createReportPaginator,
  FASTR_PAGE_TEMPLATES,
  fastrPagedFooter,
  type FastrPagedResult,
  fastrPageMapText,
  type ReportDocument,
  ReportForge,
  type ReportForgeApi,
  type ReportForgeFigureHost,
  type ReportForgeSettings,
  type ReportPaginationSource,
} from "report-forge";
import kitchenSink from "../../tests/fixtures/kitchen_sink.md?raw";
import manySections from "../../tests/fixtures/many_sections.md?raw";
import figureConventions from "../../tests/fixtures/figure_conventions.md?raw";
import pageFurniture from "../../tests/fixtures/page_furniture.md?raw";
import bulletinCover from "../../tests/fixtures/bulletin_cover.md?raw";

const START = `# Quarterly review

A short report to try the editor on. Type anywhere on the page.

:::callout{kind=info title="What this is"}
The playground host: a body string, a settings object and an image record,
each held in a signal.
:::

## Findings

Write here.
`;

export function App() {
  const params = new URLSearchParams(location.search);
  // ?doc picks a fixture (the harness uses them), `templates` every page
  // template's example, or, with `new`, a document
  // nobody has chosen a look for; ?reader mounts read-only; ?lang=fr|pt
  // sets the interface language; ?look= a document look as JSON
  // ({"fonts":"office","corners":"sharp"}, engine/report_fastr_looks.ts).
  const doc = params.get("doc");
  const [body, setBody] = createSignal(
    doc === "sink"
      ? kitchenSink
      : doc === "sections"
      ? manySections
      : doc === "conventions"
      ? figureConventions
      : doc === "furniture"
      ? pageFurniture
      : doc === "bulletin"
      ? bulletinCover
      : doc === "new"
      ? "# Quarterly review\n"
      : doc === "templates"
      ? `# Page templates\n\nEvery layout, one page each.\n\n${
        FASTR_PAGE_TEMPLATES.map((t) => t.example).join("\n\n")
      }\n`
      : START,
  );
  const [settings, setSettings] = createSignal<ReportForgeSettings>({
    theme: (params.get("theme") as ReportForgeSettings["theme"]) ?? "default",
    ...(doc === "new" ? { themeChosen: false } : {}),
    ...(params.get("look") ? { look: JSON.parse(params.get("look")!) } : {}),
  });
  const [images, setImages] = createSignal<
    Record<string, { type: "image"; imgFile: string }>
  >({});
  // An image "store": object URLs, kept for the page's lifetime.
  const [library, setLibrary] = createSignal<string[]>([]);

  // For the harness: the editor's handle and the live body.
  const w = window as unknown as Record<string, unknown>;
  w.__body = body;
  w.__setBody = setBody;
  w.__setSettings = setSettings;
  w.__setImages = setImages;

  // ?figs: a stand-in figure host, so a body with `figure:<id>` tokens lays
  // out. Every figure is a plain box at the size the harness gives it
  // (window.__figSizes: id -> [width, height] of its raster), 1920 x 1043
  // when it gives none. No chart is drawn: page layout needs the box alone.
  const figSizes = () =>
    (w.__figSizes ?? {}) as Record<string, [number, number] | undefined>;
  const figSize = (id: string) => {
    const [width, height] = figSizes()[id] ?? [1920, 1043];
    return { width, height };
  };
  const figureIds = () => [
    ...new Set(
      [...body().matchAll(/\(figure:([^)\s]+)\)/g)].map((m) => m[1]),
    ),
  ];
  const figures: ReportForgeFigureHost | undefined = params.has("figs")
    ? {
      ids: figureIds,
      size: figSize,
      View: (fp) => {
        const s = figSize(fp.id);
        queueMicrotask(() => fp.onMeasured());
        return (
          <div
            style={{
              width: "100%",
              "aspect-ratio": `${s.width} / ${s.height}`,
              background: "#dfe6e4",
            }}
          />
        );
      },
    }
    : undefined;

  // The page check a host's assistant runs (the page map of a body), with
  // whose breaks it carries. `body` absent: the document as it stands, laid
  // out to the editor's own pages when `useLayout`. `rules`: who breaks the
  // pages when no editor layout stands.
  w.__pageCheck = (
    opts: { body?: string; useLayout?: boolean; rules?: "print" | "editor" },
  ) =>
    new Promise<
      {
        source: ReportPaginationSource | undefined;
        map: string;
        result: FastrPagedResult | undefined;
      }
    >((resolve) => {
      const text = opts.body ?? body();
      const doc: ReportDocument = {
        title: "Quarterly review",
        body: text,
        theme: settings().theme,
        colors: settings().colors,
        look: settings().look,
        images: images(),
        figureIds: figures === undefined ? [] : [
          ...new Set(
            [...text.matchAll(/\(figure:([^)\s]+)\)/g)].map((m) => m[1]),
          ),
        ],
      };
      const paginator = createReportPaginator({
        document: () => doc,
        footer: () => fastrPagedFooter(doc.title),
        figureSize: (id) => figures === undefined ? undefined : figSize(id),
        imageSize: () => undefined,
        layout: opts.useLayout
          ? () => (w.__forge as ReportForgeApi | undefined)?.getPageLayout()
          : undefined,
        rules: opts.rules,
        onResult: (result, _body, source) => {
          paginator.dispose();
          resolve({
            source,
            result,
            map: result === undefined
              ? ""
              : fastrPageMapText(result, text, settings().theme),
          });
        },
      });
      paginator.requestNow();
    });

  return (
    <div
      style={{ height: "100vh", display: "flex", "flex-direction": "column" }}
    >
      <div
        style={{
          padding: "10px 16px",
          "font-family": "system-ui, sans-serif",
          "font-weight": "600",
          "border-bottom": "1px solid #cacaca",
        }}
      >
        Report Forge playground
      </div>
      <div style={{ flex: "1", "min-height": "0" }}>
        <ReportForge
          title="Quarterly review"
          canEdit={!params.has("reader")}
          language={(params.get("lang") as "en" | "fr" | "pt" | null) ?? "en"}
          body={body()}
          onBodyChange={setBody}
          settings={settings()}
          onSettingsChange={setSettings}
          images={images()}
          onImagesChange={setImages}
          figures={figures}
          imageHost={{
            assetUrl: (ref) => ref,
            upload: (file) => {
              const url = URL.createObjectURL(file);
              setLibrary((l) => [...l, url]);
              return Promise.resolve(url);
            },
            library,
          }}
          palettes={params.has("palettes")
            ? {
              // A demo saved style, to see the picker's own section.
              list: () =>
                Promise.resolve([{
                  id: "demo",
                  label: "Bulletin mensuel",
                  description: "A district monthly bulletin",
                  colors: {
                    page: "#ffffff",
                    ink: "#1a1a1a",
                    accent: "#1f4e79",
                  },
                }]),
              edit: () => Promise.resolve(),
              words: {
                badge: "backbone",
                newLabel: "New report backbone",
                section: "Report backbones",
              },
            }
            : undefined}
          ref={(api: ReportForgeApi) => (w.__forge = api)}
        />
      </div>
    </div>
  );
}
