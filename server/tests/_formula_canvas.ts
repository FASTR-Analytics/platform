import { CanvasRenderContext } from "@timroberton/panther";

// A canvas whose text metrics are a formula (a character is 0.6 of its font
// size wide), so panther measures a page or a figure with no font loaded.
export function formulaRenderContext(): CanvasRenderContext {
  let fontPx = 16;
  const ctx = {
    set font(value: string) {
      fontPx = Number(value.match(/(\d+(?:\.\d+)?)px/)?.[1] ?? fontPx);
    },
    get font(): string {
      return `${fontPx}px mock`;
    },
    measureText: (text: string) => ({
      width: text.length * 0.6 * fontPx,
      fontBoundingBoxAscent: 0.8 * fontPx,
      fontBoundingBoxDescent: 0.2 * fontPx,
    }),
  };
  return new CanvasRenderContext(
    ctx as unknown as CanvasRenderingContext2D,
    () => {
      throw new Error("The mock canvas has no layers");
    },
  );
}
