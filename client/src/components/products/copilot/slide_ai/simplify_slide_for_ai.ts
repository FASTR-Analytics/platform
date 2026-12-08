import type {
  ContentBlock,
  ContentSlide,
  CoverSlide,
  MetricWithStatus,
  SectionSlide,
  Slide,
  SlideDeckConfig,
} from "lib";
import {
  formatFigureConfigForAI,
  readFigureMetricForAI,
} from "../_shared/mod.ts";
import {
  extractBlocksFromLayout,
  layoutNodeToStructure,
  type LayoutStructure,
} from "./layout_structure.ts";
import { describeSlide, measureSlide } from "./measure_slide.ts";
import type { ClientAIToolEnv } from "~/components/instance/copilot/mod.ts";

// A slide's own settings as stored; a content slide's layout is replaced by
// each block's settings and the blocks' arrangement in spans. `page` comes
// first: what the slide's page shows, every block's text and every figure's
// values among it, and how it fits the page, which no other field restates.
export type SimplifiedSlide =
  | { page: string } & CoverSlide
  | { page: string } & SectionSlide
  | { page: string } & Omit<ContentSlide, "layout"> & {
    blocks: Array<{ id: string; summary: string }>;
    _layout: { description: string; structure: LayoutStructure | null };
  };

async function summarizeBlock(
  env: ClientAIToolEnv,
  metrics: MetricWithStatus[],
  block: ContentBlock,
): Promise<string> {
  if (block.type === "text") {
    const background = block.style?.textBackground;
    return background ? `Text (textBackground: ${background})` : "Text";
  }
  if (block.type === "image") {
    return `Image: ${
      JSON.stringify({ imgFile: block.imgFile, style: block.style })
    }`;
  }
  if (!block.bundle) return "Figure (no data)";
  const bundle = block.bundle;
  const { lines, metric, config } = readFigureMetricForAI(metrics, bundle);
  let cfg: string;
  try {
    cfg = await formatFigureConfigForAI(
      env,
      metric,
      config,
      bundle.dateRange,
    );
  } catch (err) {
    cfg = `Figure (metric: ${
      metric?.id ?? bundle.metricId
    }, type: ${config.d.type}) — config unavailable: ${err}`;
  }
  return ["Figure", ...lines, cfg].join("\n");
}

export async function simplifySlideForAI(
  env: ClientAIToolEnv,
  slideId: string,
  slide: Slide,
  metrics: MetricWithStatus[],
  deckConfig: SlideDeckConfig,
): Promise<SimplifiedSlide> {
  if (slide.type === "cover" || slide.type === "section") {
    const page = await measureSlide(slide, deckConfig);
    return { page: describeSlide(slideId, page), ...slide };
  }

  const { layout, ...settings } = slide;
  const [blocks, page] = await Promise.all([
    Promise.all(
      extractBlocksFromLayout(layout).map(async ({ id, block }) => ({
        id,
        summary: await summarizeBlock(env, metrics, block),
      })),
    ),
    measureSlide(slide, deckConfig),
  ]);

  return {
    page: describeSlide(slideId, page),
    ...settings,
    blocks,
    _layout: layoutNodeToStructure(layout),
  };
}
