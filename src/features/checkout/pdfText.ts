import type { jsPDF } from "jspdf";

// jsPDF's built-in fonts only cover Latin text, and it has no shaping engine, so
// embedding a Khmer font would still misplace subscripts and vowels. Text outside
// Latin is drawn by the webview (which shapes it correctly) and added as an image.
const NEEDS_CANVAS = /[^\u0020-\u00ff\u2013\u2014\u2018\u2019\u201c\u201d\u2022\u2026\u20ac]/;
const FONT_STACK = '"Khmer OS", "Khmer Sangam MN", "Leelawadee UI", Helvetica, sans-serif';
const PX_PER_PT = 8;
const MM_PER_PT = 25.4 / 72;
// Canvas height around the baseline, in font sizes: Khmer stacks marks above and below.
const ASCENT = 1.5;
const DESCENT = 0.9;

/** `doc.text` that also renders Khmer, using the doc's current size, weight and color. */
export function pdfText(doc: jsPDF, text: string, x: number, y: number, align: "left" | "center" | "right" = "left") {
  if (!NEEDS_CANVAS.test(text)) {
    doc.text(text, x, y, { align });
    return;
  }

  const sizePt = doc.getFontSize();
  const fontPx = sizePt * PX_PER_PT;
  const font = `${doc.getFont().fontStyle === "bold" ? "bold " : ""}${fontPx}px ${FONT_STACK}`;
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas is unavailable");

  ctx.font = font;
  canvas.width = Math.ceil(ctx.measureText(text).width) + PX_PER_PT * 2;
  canvas.height = Math.ceil(fontPx * (ASCENT + DESCENT));
  // Resizing a canvas resets its state, so the font has to be set again.
  ctx.font = font;
  ctx.fillStyle = doc.getTextColor();
  ctx.fillText(text, 0, fontPx * ASCENT);

  const mmPerPx = MM_PER_PT / PX_PER_PT;
  const width = canvas.width * mmPerPx;
  const left = align === "right" ? x - width : align === "center" ? x - width / 2 : x;
  const top = y - fontPx * ASCENT * mmPerPx;
  doc.addImage(canvas.toDataURL("image/png"), "PNG", left, top, width, canvas.height * mmPerPx, undefined, "FAST");
}
