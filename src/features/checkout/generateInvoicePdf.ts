import { jsPDF } from "jspdf";
import type { InvoiceData } from "./invoiceData";
import { formatInvoiceNumber, formatOrderNumber } from "./orderNumber";
import type { PdfLogo } from "./loadStoreLogo";
import { pdfText } from "./pdfText";
import { statusLabel } from "./statusLabel";
import { translate, type TKey } from "../../i18n/useT";
import type { Locale } from "../../stores/localeStore";

function formatCents(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

function formatDateTime(ms: number, locale: Locale): string {
  return new Date(ms).toLocaleString(locale === "km" ? "km-KH" : undefined, {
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
  locale: Locale,
  logo?: PdfLogo | null,
  receiptFooter?: string | null,
  showTaxRate = true,
): jsPDF {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const t = (key: TKey, vars?: Record<string, string | number>) => translate(locale, key, vars);
  const storeName = t("sidebar.appName");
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
  pdfText(doc, storeName, textX, 15);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  pdfText(doc, t("checkout.invoice.pointOfSaleReceipt"), textX, 21);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  pdfText(doc, t("checkout.invoice.invoiceLabel"), RIGHT, 13, "right");
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  pdfText(doc, invoiceNumber, RIGHT, 19, "right");
  pdfText(doc, formatDateTime(data.createdAtMillis, locale), RIGHT, 24, "right");

  // Billed to / details
  let y = 44;
  doc.setTextColor(148, 163, 184);
  doc.setFontSize(8);
  pdfText(doc, t("checkout.invoice.billedTo"), MARGIN, y);
  pdfText(doc, t("checkout.invoice.details"), MARGIN + 95, y);

  y += 6;
  doc.setTextColor(15, 23, 42);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  pdfText(doc, data.customerName, MARGIN, y);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  const details: [string, string][] = [
    [`${t("checkout.invoice.order")}:`, orderNumber],
    [`${t("checkout.invoice.channel")}:`, t("checkout.invoice.inStorePos")],
    [`${t("checkout.invoice.servedBy")}:`, data.cashierName],
    [`${t("checkout.invoice.status")}:`, statusLabel(data.status, t)],
  ];
  let dy = y - 1;
  for (const [label, value] of details) {
    doc.setTextColor(71, 85, 105);
    pdfText(doc, label, MARGIN + 95, dy);
    doc.setTextColor(15, 23, 42);
    pdfText(doc, value, MARGIN + 118, dy);
    dy += 5;
  }

  // Item table. Without the tax column, Qty and Rate shift right to close the gap.
  const qtyX = MARGIN + (showTaxRate ? 112 : 130);
  const rateX = MARGIN + (showTaxRate ? 135 : 155);
  y = 78;
  doc.setDrawColor(226, 232, 240);
  doc.line(MARGIN, y, RIGHT, y);
  y += 5;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  pdfText(doc, "#", MARGIN, y);
  pdfText(doc, t("checkout.invoice.colItem"), MARGIN + 8, y);
  pdfText(doc, t("checkout.invoice.colQty"), qtyX, y, "right");
  pdfText(doc, t("checkout.invoice.colRate"), rateX, y, "right");
  if (showTaxRate) pdfText(doc, t("checkout.invoice.colTaxPct"), MARGIN + 155, y, "right");
  pdfText(doc, t("checkout.invoice.colAmount"), RIGHT, y, "right");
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
    pdfText(doc, String(i + 1), MARGIN, y);
    doc.setTextColor(15, 23, 42);
    pdfText(doc, line.productName, MARGIN + 8, y);
    pdfText(doc, String(line.qty), qtyX, y, "right");
    pdfText(doc, formatCents(line.unitPriceCents), rateX, y, "right");
    if (showTaxRate) {
      doc.setTextColor(148, 163, 184);
      pdfText(doc, taxPct !== null && taxPct > 0 ? `${taxPct.toFixed(0)}%` : "—", MARGIN + 155, y, "right");
    }
    doc.setTextColor(15, 23, 42);
    pdfText(doc, formatCents(line.lineTotalCents), RIGHT, y, "right");

    if (line.sku) {
      y += 4.5;
      doc.setFontSize(7.5);
      doc.setTextColor(148, 163, 184);
      pdfText(doc, line.sku, MARGIN + 8, y);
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
  pdfText(doc, t("checkout.invoice.payment"), MARGIN, y);
  y += 6;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(51, 65, 85);
  for (const p of data.payments) {
    pdfText(doc, `${t(p.method === "cash" ? "checkout.panel.cash" : "checkout.panel.card")} — ${formatCents(p.amountCents)}`, MARGIN, y);
    y += 5;
  }
  if (data.changeDueCents > 0) {
    doc.setTextColor(100, 116, 139);
    pdfText(doc, t("checkout.invoice.changeDue", { amount: formatCents(data.changeDueCents) }), MARGIN, y);
  }

  let ty = paymentStartY + 6;
  const totalsRow = (label: string, value: string, bold = false) => {
    doc.setFont("helvetica", bold ? "bold" : "normal");
    doc.setFontSize(bold ? 12 : 9.5);
    doc.setTextColor(bold ? 15 : 100, bold ? 23 : 116, bold ? 42 : 139);
    pdfText(doc, label, MARGIN + 120, ty);
    doc.setTextColor(bold ? 37 : 15, bold ? 99 : 23, bold ? 235 : 42);
    pdfText(doc, value, RIGHT, ty, "right");
    ty += bold ? 8 : 5.5;
  };
  totalsRow(t("checkout.invoice.subtotal"), formatCents(data.subtotalCents));
  if (data.discountCents > 0) {
    totalsRow(t("checkout.invoice.discount"), `-${formatCents(data.discountCents)}`);
  }
  totalsRow(t("checkout.invoice.tax"), formatCents(data.taxCents));
  doc.setDrawColor(226, 232, 240);
  doc.line(MARGIN + 120, ty - 4, RIGHT, ty - 4);
  totalsRow(t("checkout.invoice.grandTotal"), formatCents(data.totalCents), true);

  const footerY = Math.max(y, ty) + 15;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(148, 163, 184);
  pdfText(doc, receiptFooter || t("checkout.invoice.thankYou", { store: storeName }), PAGE_WIDTH / 2, footerY, "center");

  return doc;
}
