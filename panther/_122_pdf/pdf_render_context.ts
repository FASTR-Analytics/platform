// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type {
  AreaStyle,
  jsPDF,
  LineStyle,
  PathSegment,
  PathStyle,
  PointStyle,
  RectStyle,
} from "./deps.ts";
import {
  type Affine,
  affineRect,
  type AlignH,
  type AlignV,
  CanvasRenderContext,
  cleanFontFamilyForJsPdf,
  Color,
  composeAffines,
  Coordinates,
  type CoordinatesOptions,
  getAdjustedColor,
  getColor,
  getRectAlignmentCoords,
  IDENTITY_AFFINE,
  isGfxCanvasImage,
  type MeasuredText,
  RectCoordsDims,
  type RectCoordsDimsOptions,
  type RenderContext,
  type TextInfoUnkeyed,
} from "./deps.ts";
import { getDrawnLineSpan } from "./inject_kerning.ts";

// jsPDF ships the GState constructor (fill/stroke/text opacity) at runtime,
// but its published types don't expose it on the document.
type JsPdfGStateOpacity = { opacity?: number; "stroke-opacity"?: number };
type JsPdfUntyped = {
  GState: new (parameters: JsPdfGStateOpacity) => unknown;
};

// jsPDF picks its image decoder by SNIFFING the bytes; the format arg is only a
// fallback used when sniffing fails. Derive it from the data-URL MIME so a JPEG
// data URL never falls back to the PNG decoder ("wrong PNG signature").
function imageFormatFromDataUrl(dataUrl: string): "PNG" | "JPEG" | "WEBP" {
  const m = /^data:image\/(\w+)/i.exec(dataUrl);
  const fmt = m?.[1]?.toLowerCase();
  if (fmt === "jpeg" || fmt === "jpg") return "JPEG";
  if (fmt === "webp") return "WEBP";
  return "PNG";
}

export class PdfRenderContext implements RenderContext {
  _jsPdf: jsPDF;
  _crc: CanvasRenderContext;
  // deno-lint-ignore no-explicit-any -- cross-env canvas factory (skia Canvas or DOM HTMLCanvasElement)
  _createCanvas: (width: number, height: number) => any;
  // The ambient alpha of withOpacity: every GState opacity written below is
  // the op's own alpha times this, so nested scopes compose.
  private _alpha = 1;
  // The open withTransform scopes composed. The content stream needs only each
  // scope's own cm, which the PDF composes; this is for what jsPDF places or
  // sizes outside it: a link's annotation and a raster's pixels.
  private _affine: Affine = IDENTITY_AFFINE;

  constructor(
    pdf: jsPDF,
    ctx: CanvasRenderingContext2D,
    // deno-lint-ignore no-explicit-any -- cross-env canvas factory (skia Canvas or DOM HTMLCanvasElement)
    createCanvas: (width: number, height: number) => any,
  ) {
    this._jsPdf = pdf;
    this._crc = new CanvasRenderContext(ctx, createCanvas);
    this._createCanvas = createCanvas;
  }

  private get _ext(): JsPdfUntyped {
    return this._jsPdf as unknown as JsPdfUntyped;
  }

  private setGStateOpacity(opts: JsPdfGStateOpacity): void {
    this._jsPdf.setGState(new this._ext.GState(opts));
  }

  // Fill colour + matching alpha via GState (hex → opaque, rgba → its alpha).
  private applyFill(color: string): void {
    if (color.at(0) === "#") {
      this.setGStateOpacity({ opacity: this._alpha });
      this._jsPdf.setFillColor(color);
    } else {
      const rgba = new Color(color).rgba();
      this.setGStateOpacity({ opacity: rgba.a * this._alpha });
      this._jsPdf.setFillColor(rgba.r, rgba.g, rgba.b);
    }
  }

  // Stroke colour + matching alpha via the GState stroke-opacity channel.
  private applyStroke(color: string): void {
    if (color.at(0) === "#") {
      this.setGStateOpacity({ "stroke-opacity": this._alpha });
      this._jsPdf.setDrawColor(color);
    } else {
      const rgba = new Color(color).rgba();
      this.setGStateOpacity({ "stroke-opacity": rgba.a * this._alpha });
      this._jsPdf.setDrawColor(rgba.r, rgba.g, rgba.b);
    }
  }

  // Text colour + matching alpha via GState opacity.
  private applyTextColor(color: string): void {
    if (color.at(0) === "#") {
      this.setGStateOpacity({ opacity: this._alpha });
      this._jsPdf.setTextColor(color);
    } else {
      const rgba = new Color(color).rgba();
      this.setGStateOpacity({ opacity: rgba.a * this._alpha });
      this._jsPdf.setTextColor(rgba.r, rgba.g, rgba.b);
    }
  }

  mText(
    text: string | null | undefined,
    ti: TextInfoUnkeyed,
    maxWidth: number,
    opts?: {
      rotation?: "horizontal" | "anticlockwise" | "clockwise";
      preserveWhitespace?: boolean;
    },
  ): MeasuredText {
    return this._crc.mText(text, ti, maxWidth, opts);
  }

  rText(
    mText: MeasuredText,
    coordsOrBounds: CoordinatesOptions | RectCoordsDimsOptions,
    alignH: AlignH,
    alignV?: AlignV,
    link?: string,
  ): void {
    try {
      // Check if it's a RectCoordsDims
      let coords: CoordinatesOptions;
      if (
        coordsOrBounds instanceof RectCoordsDims ||
        (typeof coordsOrBounds === "object" &&
          !Array.isArray(coordsOrBounds) &&
          "w" in coordsOrBounds &&
          "h" in coordsOrBounds)
      ) {
        coords = getRectAlignmentCoords(
          coordsOrBounds as RectCoordsDimsOptions,
          alignH,
          alignV ?? "top",
        );
      } else {
        coords = coordsOrBounds as CoordinatesOptions;
      }

      // Check for vertical text
      if (
        mText.rotation === "anticlockwise" ||
        mText.rotation === "clockwise"
      ) {
        this.rVerticalText(mText, coords, alignH, alignV);
        return;
      }

      // Continue with existing horizontal text implementation
      const c = new Coordinates(coords);
      // Clean font family name for jsPDF compatibility
      const fontFamily = cleanFontFamilyForJsPdf(mText.ti.font.fontFamily);
      const fontStyle = mText.ti.font.italic ? "italic" : "normal";
      const fontWeight = String(mText.ti.font.weight);

      // jsPDF expects setFont(fontFamily, fontStyle, fontWeight)
      this._jsPdf.setFont(fontFamily, fontStyle, fontWeight);

      // The "internal.scaleFactor" const is the scaling between POINT and PIXEL units
      // This is needed to convert the font size to POINTs
      // Should always equal 1.33333 but using the internal const just in case
      const fontSizeInPoints = mText.ti.fontSize *
        this._jsPdf.internal.scaleFactor;
      this._jsPdf.setFontSize(fontSizeInPoints);

      // Only set color if it's not "none" (matching Canvas behavior)
      if (mText.ti.color !== "none") {
        this.applyTextColor(mText.ti.color);
      }

      // Handle letter spacing - only "0px" and "-0.02em" are supported values
      let charSpace = undefined;
      if (mText.ti.letterSpacing.includes("em")) {
        const multiplier = Number(mText.ti.letterSpacing.replaceAll("em", ""));
        if (!isNaN(multiplier)) {
          // Character spacing in jsPDF is of the PIXEL size, not the POINT size
          charSpace = mText.ti.fontSize * multiplier;
        }
      }
      // Note: "0px" results in undefined charSpace, which is correct (default spacing)

      let y = c.y();
      if (alignV === "middle") {
        y -= mText.dims.h() / 2;
      }
      if (alignV === "bottom") {
        y -= mText.dims.h();
      }

      for (const line of mText.lines) {
        this._jsPdf.text(line.text, c.x(), y + line.y, {
          maxWidth: 0,
          charSpace,
          align: alignH,
          baseline: "alphabetic",
          lineHeightFactor: mText.ti.lineHeight,
        });
        if (link) {
          this.linkLine(
            line.text,
            c.x(),
            y + line.y,
            alignH,
            charSpace ?? 0,
            link,
          );
        }
      }
    } catch (e) {
      throw e;
    }
  }

  // jsPDF's textWithLink, but for two things it cannot do: its rect is as wide
  // as the line is drawn, letter spacing and kerning counted, and is mapped
  // through the open transforms, since a link is an annotation on the page,
  // outside the content stream, where no cm reaches it.
  private linkLine(
    text: string,
    x: number,
    baselineY: number,
    alignH: AlignH,
    charSpace: number,
    url: string,
  ): void {
    const span = getDrawnLineSpan(this._jsPdf, text, x, alignH, charSpace);
    const h = this._jsPdf.getLineHeight() / this._jsPdf.internal.scaleFactor;
    const rect = affineRect(
      this._affine,
      new RectCoordsDims([span.x, baselineY + h * 0.2 - h, span.w, h]),
    );
    this._jsPdf.link(rect.x(), rect.y(), rect.w(), rect.h(), { url });
  }

  private rVerticalText(
    mText: MeasuredText,
    coords: CoordinatesOptions,
    alignH: AlignH,
    alignV?: AlignV,
  ): void {
    const c = new Coordinates(coords);
    const rotation = mText.rotation;

    // Set up font and colors (same as horizontal text)
    // Clean font family name for jsPDF compatibility
    const fontFamily = cleanFontFamilyForJsPdf(mText.ti.font.fontFamily);
    const fontStyle = mText.ti.font.italic ? "italic" : "normal";
    const fontWeight = String(mText.ti.font.weight);

    // jsPDF expects setFont(fontFamily, fontStyle, fontWeight)
    this._jsPdf.setFont(fontFamily, fontStyle, fontWeight);

    const fontSizeInPoints = mText.ti.fontSize *
      this._jsPdf.internal.scaleFactor;
    this._jsPdf.setFontSize(fontSizeInPoints);

    // Only set color if it's not "none" (matching Canvas behavior)
    if (mText.ti.color !== "none") {
      this.applyTextColor(mText.ti.color);
    }

    // Handle letter spacing - only "0px" and "-0.02em" are supported values
    let charSpace = undefined;
    if (mText.ti.letterSpacing.includes("em")) {
      const multiplier = Number(mText.ti.letterSpacing.replaceAll("em", ""));
      if (!isNaN(multiplier)) {
        // Character spacing in jsPDF is of the PIXEL size, not the POINT size
        charSpace = mText.ti.fontSize * multiplier;
      }
    }
    // Note: "0px" results in undefined charSpace, which is correct (default spacing)

    // jsPDF applies align offsets in the UNROTATED frame, but Canvas applies
    // textAlign in the ROTATED frame. So we use align:"left" in jsPDF and
    // manually compute screen positions from the Canvas rotation math.
    //
    // Canvas: translate(x,y) → rotate(angle) → fillText(text, rx, ry)
    //   where rx depends on Canvas textAlign, ry = y2 + line.y
    //
    // Anticlockwise rotate(-π/2): rotated (rx, ry) → screen (x + ry, y - rx)
    // Clockwise    rotate(+π/2): rotated (rx, ry) → screen (x - ry, y + rx)

    const canvasAlign = rotation === "anticlockwise"
      ? alignV === "top" ? "right" : alignV === "bottom" ? "left" : "center"
      : alignV === "top"
      ? "left"
      : alignV === "bottom"
      ? "right"
      : "center";

    const y2 = rotation === "anticlockwise"
      ? alignH === "left"
        ? 0
        : alignH === "center"
        ? (0 - mText.dims.w()) / 2
        : 0 - mText.dims.w()
      : alignH === "left"
      ? 0 - mText.dims.w()
      : alignH === "center"
      ? (0 - mText.dims.w()) / 2
      : 0;

    const angleInDegrees = rotation === "anticlockwise" ? 90 : -90;

    this._jsPdf.saveGraphicsState();

    for (const line of mText.lines) {
      const ry = y2 + line.y;
      const rx = canvasAlign === "right"
        ? -line.w
        : canvasAlign === "center"
        ? -line.w / 2
        : 0;

      let finalX: number, finalY: number;
      if (rotation === "anticlockwise") {
        finalX = c.x() + ry;
        finalY = c.y() - rx;
      } else {
        finalX = c.x() - ry;
        finalY = c.y() + rx;
      }

      this._jsPdf.text(line.text, finalX, finalY, {
        maxWidth: 0,
        charSpace,
        align: "left",
        baseline: "alphabetic",
        lineHeightFactor: mText.ti.lineHeight,
        angle: angleInDegrees,
      });
    }

    this._jsPdf.restoreGraphicsState();
  }

  rLine(coordArray: CoordinatesOptions[], s: LineStyle): void {
    try {
      if (s.show === false) {
        return;
      }
      if (coordArray.length < 2) {
        return;
      }
      if (s.strokeWidth <= 0) {
        return;
      }
      const f = getColor(s.strokeColor);
      this.applyStroke(f);
      this._jsPdf.setLineWidth(s.strokeWidth);
      this._jsPdf.setLineJoin("round");
      if (s.lineDash === "dashed") {
        this._jsPdf.setLineDashPattern(
          [s.strokeWidth * 5, s.strokeWidth * 4],
          0,
        );
      } else {
        this._jsPdf.setLineDashPattern([], 0);
      }
      if (coordArray.length === 2) {
        const co1 = coordArray.at(0);
        const co2 = coordArray.at(1);
        if (co1 === undefined || co2 === undefined) {
          return;
        }
        const c1 = new Coordinates(co1);
        const c2 = new Coordinates(co2);
        this._jsPdf.line(c1.x(), c1.y(), c2.x(), c2.y(), "S");
      } else {
        const arr = coordArray.map((co, i_co) => {
          const c = new Coordinates(co);
          return { op: i_co === 0 ? "m" : "l", c: [c.x(), c.y()] };
        });
        this._jsPdf.path(arr);
        this._jsPdf.stroke();
      }

      // Later strokes draw with the PDF defaults: a solid line, mitred joins.
      // A q/Q pair would not do: jsPDF keeps the join it was last given and
      // writes it again at the top of every new page.
      this._jsPdf.setLineDashPattern([], 0);
      this._jsPdf.setLineJoin("miter");
    } catch (e) {
      throw e;
    }
  }

  rArea(coordArray: CoordinatesOptions[], s: AreaStyle): void {
    try {
      if (s.show === false) {
        return;
      }
      const f = getAdjustedColor(s.fillColor, s.fillColorAdjustmentStrategy);
      this.applyFill(f);
      if (coordArray.length < 3) {
        // A fillable area needs at least 3 coordinates (same threshold as the
        // canvas render context).
        return;
      } else {
        const arr = coordArray.map((co, i_co) => {
          const c = new Coordinates(co);
          return { op: i_co === 0 ? "m" : "l", c: [c.x(), c.y()] };
        });
        this._jsPdf.path(arr);
        this._jsPdf.fill();
      }
    } catch (e) {
      throw e;
    }
  }

  rRect(rcd: RectCoordsDimsOptions, s: RectStyle): void {
    try {
      if (s.show === false) {
        return;
      }
      const r = new RectCoordsDims(rcd);
      const f = getColor(s.fillColor);

      // Determine if we have fill and/or stroke
      const hasFill = f !== "transparent" && f !== "none";
      const hasStroke = s.strokeColor &&
        s.strokeColor !== "none" &&
        s.strokeWidth &&
        s.strokeWidth > 0;

      if (!hasFill && !hasStroke) {
        return;
      }

      // Set up fill color
      if (hasFill) {
        this.applyFill(f);
      }

      // Set up stroke color and width
      if (hasStroke) {
        this.applyStroke(getColor(s.strokeColor!));
        this._jsPdf.setLineWidth(s.strokeWidth!);
      }

      // Draw the rect with appropriate mode
      const rad = s.rectRadius ?? 0;
      const mode = hasFill && hasStroke ? "FD" : hasFill ? "F" : "S";
      if (rad > 0) {
        this._jsPdf.roundedRect(r.x(), r.y(), r.w(), r.h(), rad, rad, mode);
      } else {
        this._jsPdf.rect(r.x(), r.y(), r.w(), r.h(), mode);
      }
    } catch (e) {
      throw e;
    }
  }

  rPoint(coords: CoordinatesOptions, s: PointStyle): void {
    try {
      if (s.show === false) {
        return;
      }
      const c = new Coordinates(coords);
      const fillColor = getAdjustedColor(s.color, s.innerColorStrategy);
      const strokeColor = getColor(s.color);

      // Set up fill color
      this.applyFill(fillColor);

      // Constants for shape calculations (matching Canvas implementation)
      const COSINE_45 = 0.7071067811865476;
      const SINE_60 = 0.8660254037844386;
      const COSINE_60 = 0.5;

      switch (s.pointStyle) {
        case "circle":
          this._jsPdf.circle(c.x(), c.y(), s.radius, "F");
          break;

        case "cross":
          // Cross doesn't have fill, only stroke
          break;

        case "rect": {
          const side = s.radius * COSINE_45;
          this._jsPdf.rect(c.x() - side, c.y() - side, side * 2, side * 2, "F");
          break;
        }

        case "crossRot":
          // CrossRot doesn't have fill, only stroke
          break;

        case "rectRot": {
          const arr = [
            { op: "m", c: [c.x(), c.y() - s.radius] },
            { op: "l", c: [c.x() + s.radius, c.y()] },
            { op: "l", c: [c.x(), c.y() + s.radius] },
            { op: "l", c: [c.x() - s.radius, c.y()] },
            { op: "l", c: [c.x(), c.y() - s.radius] },
          ];
          this._jsPdf.path(arr);
          this._jsPdf.fill();
          break;
        }

        case "triangle": {
          const arr = [
            { op: "m", c: [c.x(), c.y() - s.radius] },
            {
              op: "l",
              c: [c.x() + s.radius * SINE_60, c.y() + s.radius * COSINE_60],
            },
            {
              op: "l",
              c: [c.x() - s.radius * SINE_60, c.y() + s.radius * COSINE_60],
            },
            { op: "l", c: [c.x(), c.y() - s.radius] },
          ];
          this._jsPdf.path(arr);
          this._jsPdf.fill();
          break;
        }
      }

      // Set up stroke color
      this.applyStroke(strokeColor);
      this._jsPdf.setLineWidth(s.strokeWidth);

      // Draw stroke
      switch (s.pointStyle) {
        case "circle":
          this._jsPdf.circle(c.x(), c.y(), s.radius, "D");
          break;

        case "cross":
          this._jsPdf.line(
            c.x(),
            c.y() - s.radius,
            c.x(),
            c.y() + s.radius,
            "S",
          );
          this._jsPdf.line(
            c.x() - s.radius,
            c.y(),
            c.x() + s.radius,
            c.y(),
            "S",
          );
          break;

        case "rect": {
          const side = s.radius * COSINE_45;
          this._jsPdf.rect(c.x() - side, c.y() - side, side * 2, side * 2, "D");
          break;
        }

        case "crossRot": {
          const side = s.radius * COSINE_45;
          this._jsPdf.line(
            c.x() - side,
            c.y() - side,
            c.x() + side,
            c.y() + side,
            "S",
          );
          this._jsPdf.line(
            c.x() + side,
            c.y() - side,
            c.x() - side,
            c.y() + side,
            "S",
          );
          break;
        }

        case "rectRot": {
          const arr = [
            { op: "m", c: [c.x(), c.y() - s.radius] },
            { op: "l", c: [c.x() + s.radius, c.y()] },
            { op: "l", c: [c.x(), c.y() + s.radius] },
            { op: "l", c: [c.x() - s.radius, c.y()] },
            { op: "l", c: [c.x(), c.y() - s.radius] },
          ];
          this._jsPdf.path(arr);
          this._jsPdf.stroke();
          break;
        }

        case "triangle": {
          const arr = [
            { op: "m", c: [c.x(), c.y() - s.radius] },
            {
              op: "l",
              c: [c.x() + s.radius * SINE_60, c.y() + s.radius * COSINE_60],
            },
            {
              op: "l",
              c: [c.x() - s.radius * SINE_60, c.y() + s.radius * COSINE_60],
            },
            { op: "l", c: [c.x(), c.y() - s.radius] },
          ];
          this._jsPdf.path(arr);
          this._jsPdf.stroke();
          break;
        }
      }
    } catch (e) {
      throw e;
    }
  }

  rImage(
    image: HTMLImageElement | HTMLCanvasElement | string,
    ...args: number[]
  ): void {
    try {
      // Always written: the GState persists from the previous op, so an
      // opaque image after a translucent fill would inherit its alpha.
      this.setGStateOpacity({ opacity: this._alpha });
      if (args.length === 4) {
        // 5-parameter version: drawImage(image, dx, dy, dw, dh)
        const [dx, dy, dw, dh] = args;

        // Handle data URL strings — pass the real format, not a guessed "PNG"
        // (a JPEG data URL fed to the PNG decoder throws "wrong PNG signature").
        if (typeof image === "string") {
          this._jsPdf.addImage(
            image,
            imageFormatFromDataUrl(image),
            dx,
            dy,
            dw,
            dh,
          );
          return;
        }

        // Handle our custom image wrapper from @gfx/canvas
        if (isGfxCanvasImage(image)) {
          // This is our wrapped @gfx/canvas Image - use the src data URL if available
          const wrapper = image;
          if (wrapper.src && typeof wrapper.src === "string") {
            // Use the pre-computed data URL directly
            this._jsPdf.addImage(
              wrapper.src,
              imageFormatFromDataUrl(wrapper.src),
              dx,
              dy,
              dw,
              dh,
            );
          } else {
            // Fallback to canvas-based approach
            const gfxImage = wrapper._gfxCanvasImage;
            this.addRaster(
              (ctx, w, h) => ctx.drawImage(gfxImage, 0, 0, w, h),
              dx,
              dy,
              dw,
              dh,
            );
          }
        } else if (
          typeof HTMLImageElement !== "undefined" &&
          image instanceof HTMLImageElement
        ) {
          // jsPDF re-reads a non-data <img> src (our images are blob: URLs) with
          // an unreliable synchronous XHR; on failure it applies the "PNG" hint
          // to non-PNG bytes → fast-png "wrong PNG signature". Rasterize the
          // already-decoded element to deterministic PNG bytes at native size.
          const sw = image.naturalWidth || image.width;
          const sh = image.naturalHeight || image.height;
          const tempCanvas = this._createCanvas(
            Math.max(1, sw),
            Math.max(1, sh),
          );
          const tempCtx = tempCanvas.getContext("2d");
          if (!tempCtx) {
            throw new Error("Failed to create temporary canvas context");
          }
          tempCtx.drawImage(image, 0, 0, sw, sh);
          this._jsPdf.addImage(
            tempCanvas.toDataURL("png"),
            "PNG",
            dx,
            dy,
            dw,
            dh,
          );
        } else {
          // HTMLCanvasElement — jsPDF reads it via toDataURL; format honored.
          this._jsPdf.addImage(image, "PNG", dx, dy, dw, dh);
        }
      } else if (args.length === 8) {
        // 9-parameter version: drawImage(image, sx, sy, sw, sh, dx, dy, dw, dh)
        const [sx, sy, sw, sh, dx, dy, dw, dh] = args;

        // Data URL strings not supported for cropped images
        if (typeof image === "string") {
          throw new Error("Data URL strings not supported for cropped rImage");
        }

        const actualImage = isGfxCanvasImage(image)
          ? image._gfxCanvasImage
          : image;
        this.addRaster(
          (ctx, w, h) => ctx.drawImage(actualImage, sx, sy, sw, sh, 0, 0, w, h),
          dx,
          dy,
          dw,
          dh,
        );
      } else {
        throw new Error(
          `Invalid number of arguments for rImage: ${args.length + 1}`,
        );
      }
    } catch (e) {
      throw e;
    }
  }

  // An image drawn on a canvas of the pixels it is placed at, the open
  // transforms' scale applied, since jsPDF draws a raster at its placed size.
  private addRaster(
    draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
    dx: number,
    dy: number,
    dw: number,
    dh: number,
  ): void {
    const w = dw * this._affine.sf;
    const h = dh * this._affine.sf;
    const canvas = this._createCanvas(Math.ceil(w), Math.ceil(h));
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Failed to create temporary canvas context");
    }
    draw(ctx, w, h);
    this._jsPdf.addImage(canvas.toDataURL("png"), "PNG", dx, dy, dw, dh);
  }

  rPath(segments: PathSegment[], style: PathStyle): void {
    if (!style.fill && !style.stroke) {
      return;
    }

    const arr = segments.map((seg) => {
      switch (seg.type) {
        case "moveTo":
          return { op: "m", c: [seg.x, seg.y] };
        case "lineTo":
          return { op: "l", c: [seg.x, seg.y] };
        case "bezierCurveTo":
          return {
            op: "c",
            c: [seg.cp1x, seg.cp1y, seg.cp2x, seg.cp2y, seg.x, seg.y],
          };
      }
    });

    this._jsPdf.path(arr);

    const hasFill = style.fill && getColor(style.fill.color) !== "none";
    const hasStroke = style.stroke && getColor(style.stroke.color) !== "none";

    if (hasFill && style.fill) {
      this.applyFill(getColor(style.fill.color));
    }

    if (hasStroke && style.stroke) {
      this.applyStroke(getColor(style.stroke.color));
      this._jsPdf.setLineWidth(style.stroke.width);
      if (style.stroke.lineDash === "dashed") {
        this._jsPdf.setLineDashPattern(
          [style.stroke.width * 5, style.stroke.width * 4],
          0,
        );
      } else {
        this._jsPdf.setLineDashPattern([], 0);
      }
    }

    if (hasFill && hasStroke) {
      if (style.fill!.fillRule === "evenodd") {
        this._jsPdf.fillStrokeEvenOdd();
      } else {
        this._jsPdf.fillStroke();
      }
    } else if (hasFill) {
      if (style.fill!.fillRule === "evenodd") {
        this._jsPdf.fillEvenOdd();
      } else {
        this._jsPdf.fill();
      }
    } else if (hasStroke) {
      this._jsPdf.stroke();
    }

    // Safety measure
    this._jsPdf.setLineDashPattern([], 0);
  }

  withClip(bounds: RectCoordsDimsOptions, fn: () => void): void {
    const r = new RectCoordsDims(bounds);
    this._jsPdf.saveGraphicsState();
    // Pass null style: without it jsPDF strokes the rect (and ends the path)
    // BEFORE clip() runs, so no clip path is set and a stray outline is drawn.
    this._jsPdf.rect(r.x(), r.y(), r.w(), r.h(), null);
    this._jsPdf.clip();
    this._jsPdf.discardPath();
    try {
      fn();
    } finally {
      this._jsPdf.restoreGraphicsState();
    }
  }

  withOpacity(alpha: number, fn: () => void): void {
    const previous = this._alpha;
    this._alpha = previous * alpha;
    try {
      fn();
    } finally {
      this._alpha = previous;
    }
  }

  // jsPDF writes a point (x, y) of the page at (k × x, k × (H − y)), k its unit
  // scale and H the page's height, so the cm is the affine as that mapping
  // sees it.
  withTransform(affine: Affine, fn: () => void): void {
    const { sf, origin } = affine;
    const k = this._jsPdf.internal.scaleFactor;
    const pageHeight = this._jsPdf.internal.pageSize.getHeight();
    const outer = this._affine;
    this._affine = composeAffines(outer, affine);
    this._jsPdf.saveGraphicsState();
    this._jsPdf.setCurrentTransformationMatrix(
      this._jsPdf.Matrix(
        sf,
        0,
        0,
        sf,
        k * origin.x,
        k * (pageHeight * (1 - sf) - origin.y),
      ),
    );
    try {
      fn();
    } finally {
      this._jsPdf.restoreGraphicsState();
      this._affine = outer;
    }
  }
}
