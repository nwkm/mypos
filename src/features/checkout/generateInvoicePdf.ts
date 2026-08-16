import { jsPDF } from "jspdf";
import type { InvoiceData } from "./invoiceData";
import { formatInvoiceNumber, formatOrderNumber } from "./orderNumber";
import type { PdfLogo } from "./loadStoreLogo";

function formatCents(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

function formatDateTime(ms: number): string {
  return new Date(ms).toLocaleString(undefined, {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

const PAGE_WIDTH = 210;
const MARGIN = 15;
const RIGHT = PAGE_WIDTH - MARGIN;

export function generateInvoicePdf(
  data: InvoiceData,
  storeName: string | undefined,
  logo?: PdfLogo | null,
  receiptFooter?: string | null,
): jsPDF {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const orderNumber = formatOrderNumber(data.createdAtMillis);
  const invoiceNumber = formatInvoiceNumber(data.createdAtMillis);

  // Header band
  doc.setFillColor(37, 99, 235);
  doc.rect(0, 0, PAGE_WIDTH, 32, "F");
  const textX = logo ? MARGIN + logo.width + 4 : MARGIN;
  if (logo) {
    doc.addImage(logo.dataUrl, logo.format, MARGIN, 16 - logo.height / 2, logo.width, logo.height);
  }
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text(storeName ?? "POS System", textX, 15);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.text("Point of sale receipt", textX, 21);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text("INVOICE", RIGHT, 13, { align: "right" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.text(invoiceNumber, RIGHT, 19, { align: "right" });
  doc.text(formatDateTime(data.createdAtMillis), RIGHT, 24, { align: "right" });

  // Billed to / details
  let y = 44;
  doc.setTextColor(148, 163, 184);
  doc.setFontSize(8);
  doc.text("BILLED TO", MARGIN, y);
  doc.text("DETAILS", MARGIN + 95, y);

  y += 6;
  doc.setTextColor(15, 23, 42);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text(data.customerName, MARGIN, y);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  const details: [string, string][] = [
    ["Order:", orderNumber],
    ["Channel:", "In-store (POS)"],
    ["Served by:", data.cashierName],
    ["Status:", data.status.charAt(0).toUpperCase() + data.status.slice(1)],
  ];
  let dy = y - 1;
  for (const [label, value] of details) {
    doc.setTextColor(71, 85, 105);
    doc.text(label, MARGIN + 95, dy);
    doc.setTextColor(15, 23, 42);
    doc.text(value, MARGIN + 118, dy);
    dy += 5;
  }

  // Item table
  y = 78;
  doc.setDrawColor(226, 232, 240);
  doc.line(MARGIN, y, RIGHT, y);
  y += 5;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text("#", MARGIN, y);
  doc.text("Item", MARGIN + 8, y);
  doc.text("Qty", MARGIN + 120, y, { align: "right" });
  doc.text("Rate", MARGIN + 145, y, { align: "right" });
  doc.text("Tax %", MARGIN + 165, y, { align: "right" });
  doc.text("Amount", RIGHT, y, { align: "right" });
  y += 2;
  doc.line(MARGIN, y, RIGHT, y);
  y += 6;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  data.lines.forEach((line, i) => {
    if (y > 265) {
      doc.addPage();
      y = 20;
    }
    const taxableBase = line.unitPriceCents * line.qty;
    const taxPct = line.taxCents !== null && taxableBase > 0 ? (line.taxCents / taxableBase) * 100 : null;

    doc.setTextColor(148, 163, 184);
    doc.text(String(i + 1), MARGIN, y);
    doc.setTextColor(15, 23, 42);
    doc.text(line.productName, MARGIN + 8, y);
    doc.text(String(line.qty), MARGIN + 120, y, { align: "right" });
    doc.text(formatCents(line.unitPriceCents), MARGIN + 145, y, { align: "right" });
    doc.setTextColor(148, 163, 184);
    doc.text(taxPct !== null && taxPct > 0 ? `${taxPct.toFixed(0)}%` : "—", MARGIN + 165, y, { align: "right" });
    doc.setTextColor(15, 23, 42);
    doc.text(formatCents(line.lineTotalCents), RIGHT, y, { align: "right" });

    if (line.sku) {
      y += 4.5;
      doc.setFontSize(7.5);
      doc.setTextColor(148, 163, 184);
      doc.text(line.sku, MARGIN + 8, y);
      doc.setFontSize(9.5);
    }
    y += 7;
  });

  // Payment / totals
  y += 4;
  doc.setDrawColor(226, 232, 240);
  doc.line(MARGIN, y, RIGHT, y);
  y += 7;

  const paymentStartY = y;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.setTextColor(148, 163, 184);
  doc.text("PAYMENT", MARGIN, y);
  y += 6;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(51, 65, 85);
  for (const p of data.payments) {
    doc.text(`${p.method === "cash" ? "Cash" : "Card"} — ${formatCents(p.amountCents)}`, MARGIN, y);
    y += 5;
  }
  if (data.changeDueCents > 0) {
    doc.setTextColor(100, 116, 139);
    doc.text(`Change due ${formatCents(data.changeDueCents)}`, MARGIN, y);
  }

  let ty = paymentStartY + 6;
  const totalsRow = (label: string, value: string, bold = false) => {
    doc.setFont("helvetica", bold ? "bold" : "normal");
    doc.setFontSize(bold ? 12 : 9.5);
    doc.setTextColor(bold ? 15 : 100, bold ? 23 : 116, bold ? 42 : 139);
    doc.text(label, MARGIN + 120, ty);
    doc.setTextColor(bold ? 37 : 15, bold ? 99 : 23, bold ? 235 : 42);
    doc.text(value, RIGHT, ty, { align: "right" });
    ty += bold ? 8 : 5.5;
  };
  totalsRow("Subtotal", formatCents(data.subtotalCents));
  if (data.discountCents > 0) {
    totalsRow("Discount", `-${formatCents(data.discountCents)}`);
  }
  totalsRow("Tax", formatCents(data.taxCents));
  doc.setDrawColor(226, 232, 240);
  doc.line(MARGIN + 120, ty - 4, RIGHT, ty - 4);
  totalsRow("Grand Total", formatCents(data.totalCents), true);

  const footerY = Math.max(y, ty) + 15;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(148, 163, 184);
  doc.text(receiptFooter || `Thank you for shopping with ${storeName ?? "us"}!`, PAGE_WIDTH / 2, footerY, {
    align: "center",
  });

  return doc;
}
