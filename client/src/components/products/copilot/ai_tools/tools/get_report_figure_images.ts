import {
  AIToolFailure,
  AIToolOutput,
  createAITool,
  CustomFigureStyle,
  type FigureInputs,
  getFigureAsCanvas,
  loadFontsWithTimeout,
  type MeasuredFigure,
  plural,
} from "panther";
import { copilotToolContract, describeFigureForAI, t3 } from "lib";
import { copilotViews } from "~/components/instance/copilot/mod.ts";
import {
  describeToolImage,
  encodeToolImage,
  type ToolImage,
} from "../../_shared/mod.ts";
import { asImagesLabel, visualizationsLabel } from "./tool_labels.ts";
import {
  liveBundleOrRefuse,
  reportFigureDrawFailure,
  reportFigureIdOf,
  reportFigureLookOrRefuse,
} from "./report_editor.ts";

export function createGetReportFigureImagesTool() {
  return createAITool({
    viewRegistry: copilotViews,
    ...copilotToolContract("get_report_figure_images"),
    handler: async (input, view) => {
      const ctx = view.context;
      const figureIds = [
        ...new Set(
          input.figureIds.map((id) =>
            reportFigureIdOf(view.params.reportId, id)
          ),
        ),
      ];
      const bundles = figureIds.map((figureId) =>
        liveBundleOrRefuse(ctx, figureId, "read")
      );
      const drawn: {
        inputs: FigureInputs;
        image: ToolImage<MeasuredFigure>;
      }[] = [];
      for (const [i, figureId] of figureIds.entries()) {
        const look = await reportFigureLookOrRefuse(ctx, figureId, bundles[i]);
        if (!look.draw.ok) {
          throw new AIToolFailure(
            `Figure "${figureId}" cannot be drawn: ${
              reportFigureDrawFailure(look.draw)
            }`,
          );
        }
        const inputs = look.draw.inputs;
        await loadFontsWithTimeout(
          new CustomFigureStyle(inputs.style).getFontsToRegister(),
        );
        drawn.push({
          inputs,
          image: encodeToolImage(
            (widthPx) => getFigureAsCanvas(inputs, widthPx),
            look.ground,
          ),
        });
      }
      return new AIToolOutput({
        text: [
          `Images of figures, in this order: ${
            figureIds.map((id, i) => describeToolImage(id, drawn[i].image))
              .join(", ")
          }`,
          ...figureIds.map((id, i) =>
            `Figure ${id}: ${
              describeFigureForAI(drawn[i].inputs, drawn[i].image.measured)
            }`
          ),
        ].join("\n"),
        images: drawn.map((d) => d.image.image),
      });
    },
    inProgressLabel: (input) => {
      const n = new Set(input.figureIds).size;
      const visualizations = visualizationsLabel(n);
      const asImages = asImagesLabel(n);
      return t3({
        en: `Getting ${visualizations} ${asImages}...`,
        fr: `Récupération de ${visualizations} ${asImages}...`,
        pt: `A obter ${visualizations} ${asImages}...`,
      });
    },
    successMessage: (input) => {
      const n = new Set(input.figureIds).size;
      const visualizations = visualizationsLabel(n);
      const asImages = asImagesLabel(n);
      return t3({
        en: `Retrieved ${visualizations} ${asImages}`,
        fr: `${visualizations} ${
          plural(n, { one: "récupérée", other: "récupérées" })
        } ${asImages}`,
        pt: `${visualizations} ${
          plural(n, { one: "obtida", other: "obtidas" })
        } ${asImages}`,
      });
    },
  });
}
