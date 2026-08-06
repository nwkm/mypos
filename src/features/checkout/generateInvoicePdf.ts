import { jsPDF } from "jspdf";
import type { SaleReceipt } from "../../lib/ipc/bindings";
import type { CartLineItem } from "../../stores/cartStore";
import { formatInvoiceNumber, formatOrderNumber } from "./orderNumber";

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
  receipt: SaleReceipt,
  lines: CartLineItem[],
  storeName: string | undefined,
  cashierName: string,
): jsPDF {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const orderNumber = formatOrderNumber(receipt.sale.created_at);
  const invoiceNumber = formatInvoiceNumber(receipt.sale.created_at);
  const lineNameByVariant = new Map(lines.map((l) => [l.variantId, l]));

  // Header band
  doc.setFillColor(37, 99, 235);
  doc.rect(0, 0, PAGE_WIDTH, 32, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text(storeName ?? "POS System", MARGIN, 15);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.text("Point of sale receipt", MARGIN, 21);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text("INVOICE", RIGHT, 13, { align: "right" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.text(invoiceNumber, RIGHT, 19, { align: "right" });
  doc.text(formatDateTime(receipt.sale.created_at), RIGHT, 24, { align: "right" });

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
  doc.text("Walk-in Customer", MARGIN, y);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  const details: [string, string][] = [
    ["Order:", orderNumber],
    ["Channel:", "In-store (POS)"],
    ["Served by:", cashierName],
    ["Status:", "Completed"],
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
  receipt.lines.forEach((line, i) => {
    if (y > 265) {
      doc.addPage();
      y = 20;
    }
    const meta = lineNameByVariant.get(line.variant_id);
    const taxableBase = line.unit_price_cents * line.qty - line.discount_cents;
    const taxPct = taxableBase > 0 ? (line.tax_cents / taxableBase) * 100 : 0;

    doc.setTextColor(148, 163, 184);
    doc.text(String(i + 1), MARGIN, y);
    doc.setTextColor(15, 23, 42);
    doc.text(meta?.productName ?? "Item", MARGIN + 8, y);
    doc.text(String(line.qty), MARGIN + 120, y, { align: "right" });
    doc.text(formatCents(line.unit_price_cents), MARGIN + 145, y, { align: "right" });
    doc.setTextColor(148, 163, 184);
    doc.text(taxPct > 0 ? `${taxPct.toFixed(0)}%` : "—", MARGIN + 165, y, { align: "right" });
    doc.setTextColor(15, 23, 42);
    doc.text(formatCents(line.line_total_cents), RIGHT, y, { align: "right" });

    if (meta?.sku) {
      y += 4.5;
      doc.setFontSize(7.5);
      doc.setTextColor(148, 163, 184);
      doc.text(meta.sku, MARGIN + 8, y);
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
  for (const p of receipt.payments) {
    doc.text(`${p.method === "cash" ? "Cash" : "Card"} — ${formatCents(p.amount_cents)}`, MARGIN, y);
    y += 5;
  }
  if (receipt.change_due_cents > 0) {
    doc.setTextColor(100, 116, 139);
    doc.text(`Change due ${formatCents(receipt.change_due_cents)}`, MARGIN, y);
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
  totalsRow("Subtotal", formatCents(receipt.sale.subtotal_cents));
  if (receipt.sale.discount_cents > 0) {
    totalsRow("Discount", `-${formatCents(receipt.sale.discount_cents)}`);
  }
  totalsRow("Tax", formatCents(receipt.sale.tax_cents));
  doc.setDrawColor(226, 232, 240);
  doc.line(MARGIN + 120, ty - 4, RIGHT, ty - 4);
  totalsRow("Grand Total", formatCents(receipt.sale.total_cents), true);

  const footerY = Math.max(y, ty) + 15;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(148, 163, 184);
  doc.text(`Thank you for shopping with ${storeName ?? "us"}!`, PAGE_WIDTH / 2, footerY, {
    align: "center",
  });

  return doc;
}
