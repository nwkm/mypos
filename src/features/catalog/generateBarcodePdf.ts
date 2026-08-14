import { jsPDF } from "jspdf";
import { ean13ToBars } from "../../lib/ean13";

const MODULE_WIDTH_MM = 0.33;
const BAR_HEIGHT_MM = 20;

/** A small barcode label: product name, then the EAN-13 bars and digits. */
export function generateBarcodePdf(code: string, productName: string): jsPDF {
  const bits = ean13ToBars(code);
  const barsWidth = bits.length * MODULE_WIDTH_MM;
  const pageWidth = barsWidth + 20;
  const pageHeight = BAR_HEIGHT_MM + 30;

  const doc = new jsPDF({ unit: "mm", format: [pageWidth, pageHeight] });
  const startX = (pageWidth - barsWidth) / 2;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text(productName, pageWidth / 2, 10, { align: "center", maxWidth: pageWidth - 10 });

  const barsTop = 14;
  doc.setFillColor(0, 0, 0);
  bits.split("").forEach((bit, i) => {
    if (bit === "1") {
      doc.rect(startX + i * MODULE_WIDTH_MM, barsTop, MODULE_WIDTH_MM, BAR_HEIGHT_MM, "F");
    }
  });

  doc.setFont("courier", "normal");
  doc.setFontSize(10);
  doc.text(code, pageWidth / 2, barsTop + BAR_HEIGHT_MM + 6, { align: "center", charSpace: 0.5 });

  return doc;
}
