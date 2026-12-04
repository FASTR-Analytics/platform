// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  type Canvas,
  type FigureInputs,
  FigureRenderer,
  getExportDevicePxPerDu,
  type MeasuredFigure,
  REFERENCE_WIDTH_DU,
} from "./deps.ts";
import { measureFigureInFrameDeno } from "./measure_figure.ts";
import { createCanvasRenderContext, writeCanvas } from "./utils.ts";

// Export sizing: a file always renders the canonical REFERENCE_WIDTH_DU frame.
// `outputWidthPx` is the file's pixel width (the supersample); the layout is
// independent of it. `outputHeightPx` is optional — otherwise the figure's
// ideal height (in the reference frame) is used.
export type ExportSizeOptions = {
  outputWidthPx: number;
  outputHeightPx?: number;
};

export async function writeFigure(
  filePath: string,
  inputs: FigureInputs,
  opts: ExportSizeOptions,
): Promise<MeasuredFigure> {
  if (!inputs) {
    throw new Error("Figure inputs are required");
  }

  const { canvas, measured } = await getFigureAsCanvas(
    inputs,
    opts.outputWidthPx,
    opts.outputHeightPx,
  );
  writeCanvas(filePath, canvas);
  return measured;
}

export async function writeFigures(
  dirPath: string,
  inputs: FigureInputs[],
  opts: ExportSizeOptions,
): Promise<MeasuredFigure[]> {
  if (!inputs) {
    throw new Error("Figure inputs are required");
  }

  const padLength = inputs.length > 99 ? 3 : 2;

  const measured: MeasuredFigure[] = [];
  for (let i = 0; i < inputs.length; i++) {
    const figureNumber = String(i + 1).padStart(padLength, "0");
    measured.push(
      await writeFigure(
        `${dirPath}/figure_${figureNumber}.png`,
        inputs[i],
        opts,
      ),
    );
  }
  return measured;
}

export async function getFigureAsCanvas(
  inputs: FigureInputs,
  outputWidthPx: number,
  outputHeightPx?: number,
): Promise<{ canvas: Canvas; measured: MeasuredFigure }> {
  const devicePxPerDu = getExportDevicePxPerDu(outputWidthPx);
  const measured = await measureFigureInFrameDeno(inputs, "light", {
    frameWidthDu: REFERENCE_WIDTH_DU,
    frameHeightDu: outputHeightPx === undefined
      ? undefined
      : outputHeightPx / devicePxPerDu,
  });
  const { canvas, rc } = createCanvasRenderContext(
    REFERENCE_WIDTH_DU,
    measured.bounds.h(),
    devicePxPerDu,
  );
  FigureRenderer.render(rc, measured);
  return { canvas, measured };
}

export async function getFigureAsDataUrl(
  inputs: FigureInputs,
  outputWidthPx: number,
  outputHeightPx?: number,
): Promise<
  { dataUrl: string; width: number; height: number; measured: MeasuredFigure }
> {
  const { canvas, measured } = await getFigureAsCanvas(
    inputs,
    outputWidthPx,
    outputHeightPx,
  );
  return {
    dataUrl: canvas.toDataURL("png"),
    width: canvas.width,
    height: canvas.height,
    measured,
  };
}
