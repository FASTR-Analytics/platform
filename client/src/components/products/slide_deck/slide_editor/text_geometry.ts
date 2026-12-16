// Caret geometry for text edited ON the slide canvas, measured on a canvas in
// the document. A text block's geometry is lib's buildSlideTextGeometry over
// the block's measured node. Title fields are plain MeasuredText primitives,
// placed the way CanvasRenderContext.rText writes them.
//
// Everything here is in page DU (the same space as the measured page and the
// hit regions); the overlay converts to screen pixels.

import {
  buildSlideTextGeometry,
  finalizeTextGeometry,
  type TextGeometry,
} from "lib";
import {
  CanvasRenderContext,
  createCanvasBrowser,
  MarkdownRenderer,
  quotedFontFamilyForCanvas,
} from "panther";
import type {
  MeasuredLayoutNode,
  MeasuredPage,
  MeasuredText,
  TextInfoUnkeyed,
} from "panther";

let measureCtx: CanvasRenderingContext2D | undefined;
// Measuring happens on a canvas that is IN the document, because a detached
// one measures some glyphs differently from the on-screen canvas panther
// draws on: at a shrunk-to-fit size a space came out 5px there and 4px on
// screen, so every space pushed the caret a pixel further along the line.
// Off-screen and zero-sized, never display:none (that measures detached too).
function ctx2d(): CanvasRenderingContext2D {
  if (!measureCtx) {
    const c = document.createElement("canvas");
    c.setAttribute("aria-hidden", "true");
    c.style.cssText =
      "position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0;pointer-events:none";
    document.body.appendChild(c);
    measureCtx = c.getContext("2d")!;
  }
  return measureCtx;
}

function setFont(ctx: CanvasRenderingContext2D, ti: TextInfoUnkeyed) {
  const family = quotedFontFamilyForCanvas(ti.font.fontFamily);
  ctx.font = `${
    ti.font.italic ? "italic " : ""
  }${ti.font.weight} ${ti.fontSize}px ${family}`;
  try {
    (ctx as CanvasRenderingContext2D & { letterSpacing?: string })
      .letterSpacing = ti.letterSpacing;
  } catch {
    // Older lib.dom without letterSpacing: measured without it, as panther.
  }
}

// ── Markdown blocks ─────────────────────────────────────────────────────────

function findItemNode<U>(
  root: MeasuredLayoutNode<U>,
  id: string,
): Extract<MeasuredLayoutNode<U>, { type: "item" }> | undefined {
  if (root.type === "item") return root.id === id ? root : undefined;
  for (const c of root.children) {
    const hit = findItemNode(c, id);
    if (hit) return hit;
  }
  return undefined;
}

/** Geometry of a text layout block, or undefined when the block is not a text
 *  item on this measured page. */
export function buildBlockGeometry(
  mPage: MeasuredPage,
  blockId: string,
): TextGeometry | undefined {
  if (mPage.type !== "freeform") return undefined;
  const node = findItemNode(mPage.mLayout, blockId);
  if (!node || !MarkdownRenderer.isType(node.data)) return undefined;
  return buildSlideTextGeometry(
    new CanvasRenderContext(ctx2d(), createCanvasBrowser),
    node.contentRcd,
    node.data,
  );
}

// ── Title fields ────────────────────────────────────────────────────────────

type TextPrimitive = {
  type: "text";
  id: string;
  mText: MeasuredText;
  x: number;
  y: number;
  alignH: "left" | "center" | "right";
  alignV?: "top" | "middle" | "bottom";
  maxWidth?: number;
};

/** Geometry of a title/header text primitive over its plain-text field. */
export function buildTitleGeometry(
  mPage: MeasuredPage,
  primitiveId: string,
  source: string,
): TextGeometry | undefined {
  const prim = mPage.primitives.find(
    (p) => p.type === "text" && (p as TextPrimitive).id === primitiveId,
  ) as TextPrimitive | undefined;
  if (!prim) return undefined;
  const m = prim.mText;
  const h = m.dims.h();
  const top0 = prim.alignV === "middle"
    ? prim.y - h / 2
    : prim.alignV === "bottom"
    ? prim.y - h
    : prim.y;
  const ctx = ctx2d();
  setFont(ctx, m.ti);
  const hitW = prim.maxWidth ?? m.dims.w();
  const hitX = prim.alignH === "center"
    ? prim.x - hitW / 2
    : prim.alignH === "right"
    ? prim.x - hitW
    : prim.x;

  const words = (t: string) => t.split(/\s+/).filter(Boolean).join(" ");
  const g: TextGeometry = {
    kind: "plain",
    source,
    inSync: words(m.lines.map((l) => l.text).join(" ")) === words(source),
    editable: true,
    bounds: { x: hitX, y: top0, w: hitW, h },
    lines: [],
    stops: [],
    boxes: [],
    emptyLine: {
      x: prim.x,
      top: top0,
      caretTop: top0,
      caretBottom: top0 + m.ti.fontSize,
      height: m.ti.fontSize * 1.2,
      spaceW: ctx.measureText(" ").width,
    },
  };

  // measureText collapses whitespace and splits words on " ": walk the source
  // alongside each drawn line.
  let j = 0;
  let mapped = 0;
  let total = 0;
  m.lines.forEach((line, li) => {
    const w = line.w;
    const lx = prim.alignH === "center"
      ? prim.x - w / 2
      : prim.alignH === "right"
      ? prim.x - w
      : prim.x;
    const metrics = ctx.measureText(line.text || "X");
    const asc = metrics.fontBoundingBoxAscent ?? m.ti.fontSize * 0.95;
    const desc = metrics.fontBoundingBoxDescent ?? m.ti.fontSize * 0.3;
    const baseline = top0 + line.y;
    const spaceW = ctx.measureText(" ").width;
    g.lines.push({
      top: baseline - asc,
      bottom: baseline + desc,
      caretTop: baseline - asc,
      caretBottom: baseline + desc,
      spaceW,
    });
    if (li === 0) {
      g.emptyLine = {
        x: lx,
        top: baseline - asc,
        caretTop: baseline - asc,
        caretBottom: baseline + desc,
        height: asc + desc,
        spaceW,
      };
    }
    const xs: number[] = [0];
    for (let k = 1; k <= line.text.length; k++) {
      xs.push(
        k === line.text.length
          ? w
          : ctx.measureText(line.text.slice(0, k)).width,
      );
    }
    for (let k = 0; k < line.text.length; k++) {
      const c = line.text[k];
      total++;
      let s = -1;
      let end = -1;
      if (c === " ") {
        while (j < source.length && source[j] !== " " && /\s/.test(source[j])) {
          j++;
        }
        if (source[j] === " " || (j < source.length && /\s/.test(source[j]))) {
          s = j;
          while (
            j < source.length && source[j] !== "\n" && /\s/.test(source[j])
          ) j++;
          end = j;
        }
      } else {
        let q = j;
        while (q < source.length && source[q] !== c && /\s/.test(source[q])) {
          q++;
        }
        if (source[q] === c) {
          s = q;
          end = q + 1;
          j = q + 1;
        }
      }
      if (s < 0) continue;
      mapped++;
      g.stops.push({ src: s, x: lx + xs[k], line: li });
      g.stops.push({ src: end, x: lx + xs[k + 1], line: li });
      g.boxes.push({
        from: s,
        to: end,
        x0: lx + xs[k],
        x1: lx + xs[k + 1],
        line: li,
      });
    }
  });
  // A field rendered through a transform we can't follow is not editable
  // on the canvas (the side panel still is).
  if (total > 0 && mapped < total) g.editable = false;
  return finalizeTextGeometry(g);
}
