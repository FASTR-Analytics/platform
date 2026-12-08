// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type { RectCoordsDims, RenderContext } from "./deps.ts";

// A canvas for the picture of `frame`, a DU rect, drawn at `devicePxPerDu`
// device pixels per DU: the canvas is `round(frame.w() × devicePxPerDu)` by
// `round(frame.h() × devicePxPerDu)` pixels, and its context carries that
// scale and maps the frame's top-left to the canvas's.
export type CreateCanvasRenderContext = (
  frame: RectCoordsDims,
  devicePxPerDu: number,
) => {
  canvas: { toDataURL(format: "png" | "jpeg" | "webp"): string };
  rc: RenderContext;
};

export type PptxGenJSInstance = {
  readonly version: string;
  layout: string;
  author: string;
  title: string;
  subject: string;
  addSlide: () => PptxSlide;
  defineLayout: (
    props: { name: string; width: number; height: number },
  ) => void;
  write: (props?: { outputType?: string }) => Promise<unknown>;
  stream: (props?: { outputType?: string }) => Promise<unknown>;
};

// Inches, or a share of the slide written as a percentage.
export type PptxCoord = number | `${number}%`;

export type PptxImageOptions =
  & ({ data: string } | { path: string })
  & {
    x: PptxCoord;
    y: PptxCoord;
    w: PptxCoord;
    h: PptxCoord;
    altText?: string;
  };

export type PptxSlide = {
  addText: (
    text: string | unknown[],
    options?: Record<string, unknown>,
  ) => void;
  addShape: (type: string, options?: Record<string, unknown>) => void;
  addImage: (options: PptxImageOptions) => void;
};
