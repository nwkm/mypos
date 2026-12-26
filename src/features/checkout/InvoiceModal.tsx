import { useState } from "react";
import { assetUrl } from "../../lib/assetUrl";
import type { InvoiceData } from "./invoiceData";
import { formatInvoiceNumber, formatOrderNumber } from "./orderNumber";
import { generateInvoicePdf } from "./generateInvoicePdf";
import { loadStoreLogoForPdf } from "./loadStoreLogo";
import { printPdf } from "../../lib/printPdf";
import { saveFile } from "../../lib/saveFile";
import { useT } from "../../i18n/useT";
import { useLocaleStore } from "../../stores/localeStore";
import { statusLabel } from "./statusLabel";
import { useStoreConfig } from "../settings/hooks";
import type { Store } from "../../lib/ipc/bindings";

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

function DownloadIcon() {
  return (
    <svg viewBox="0 0 20 20" fill="none" className="h-4 w-4">
      <path
        d="M10 3v9m0 0 3.5-3.5M10 12l-3.5-3.5M4 14.5v1a1.5 1.5 0 0 0 1.5 1.5h9a1.5 1.5 0 0 0 1.5-1.5v-1"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function PrintIcon() {
  return (
    <svg viewBox="0 0 20 20" fill="none" className="h-4 w-4">
      <path
        d="M6 7V3.5A.5.5 0 0 1 6.5 3h7a.5.5 0 0 1 .5.5V7M6 15.5h8a.5.5 0 0 0 .5-.5v-3.5H5.5V15a.5.5 0 0 0 .5.5ZM4 7h12a1.5 1.5 0 0 1 1.5 1.5v3a1 1 0 0 1-1 1h-1.5M4 7a1.5 1.5 0 0 0-1.5 1.5v3a1 1 0 0 0 1 1H5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ShareIcon() {
  return (
    <svg viewBox="0 0 20 20" fill="none" className="h-4 w-4">
      <path
        d="M14.5 6.5a2 2 0 1 0-1.94-2.5m1.94 6.5a2 2 0 1 0-1.94 2.5m1.94-6.5a2 2 0 0 1-1.94 2.5m0 0L7.44 8.75m3.56-2.25L7.44 8.75m0 0a2 2 0 1 1 0 2.5m0-2.5a2 2 0 0 0 0 2.5m0 0 5.06 2.75m-5.06-2.75a2 2 0 1 0 0-2.5m5.06 5.25a2 2 0 1 0 1.94 2.5 2 2 0 0 0-1.94-2.5Z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function EditIcon() {
  return (
    <svg viewBox="0 0 20 20" fill="none" className="h-4 w-4">
      <path
        d="M14.2 3.8a1.5 1.5 0 0 1 2.12 2.12L7.5 14.7l-3 .8.8-3 8.9-8.7Z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ToolbarButton({
  icon,
  label,
  onClick,
  disabled,
  title,
}: {
  icon: React.ReactNode;
  label: string;
  onClick?: () => void;
  disabled?: boolean;
  title?: string;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      title={title}
      className="flex items-center gap-1.5 rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 shadow-sm hover:border-blue-300 hover:text-blue-600 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-slate-200 disabled:hover:text-slate-600"
    >
      {icon}
      {label}
    </button>
  );
}

export function InvoiceModal({
  data,
  store,
  onClose,
}: {
  data: InvoiceData;
  store: Store | undefined;
  onClose: () => void;
}) {
  const t = useT();
  const { invoiceShowTaxRate } = useStoreConfig();
  const locale = useLocaleStore((s) => s.locale);
  const storeName = t("sidebar.appName");
  const [shareMessage, setShareMessage] = useState<string | null>(null);
  const orderNumber = formatOrderNumber(data.createdAtMillis);
  const invoiceNumber = formatInvoiceNumber(data.createdAtMillis);

  async function buildPdf() {
    const logo = store?.logo_path ? await loadStoreLogoForPdf(store.logo_path) : null;
    return generateInvoicePdf(data, locale, logo, store?.receipt_footer, invoiceShowTaxRate);
  }

  async function handleDownload() {
    const doc = await buildPdf();
    await saveFile(`Invoice-${invoiceNumber}.pdf`, doc.output("arraybuffer"));
  }

  async function handlePrint() {
    try {
      const doc = await buildPdf();
      await printPdf(doc, `Invoice-${invoiceNumber}.pdf`);
    } catch {
      setShareMessage(t("checkout.invoice.unableToPrint"));
      setTimeout(() => setShareMessage(null), 2500);
    }
  }

  async function handleShare() {
    const summary = `${storeName} — Invoice ${invoiceNumber}\nTotal: ${formatCents(
      data.totalCents,
    )}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: `Invoice ${invoiceNumber}`, text: summary });
      } catch {
        // user cancelled the share sheet — nothing to do
      }
      return;
    }
    try {
      await navigator.clipboard.writeText(summary);
      setShareMessage(t("checkout.invoice.copiedSummary"));
    } catch {
      setShareMessage(t("checkout.invoice.unableToShare"));
    }
    setTimeout(() => setShareMessage(null), 2500);
  }

  return (
    <div className="fixed inset-0 z-10 flex items-center justify-center bg-black/60 p-4">
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-lg bg-white shadow-lg">
        <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-4 py-2">
          <div className="flex items-center gap-2">
            <ToolbarButton icon={<DownloadIcon />} label={t("checkout.invoice.download")} onClick={handleDownload} />
            <ToolbarButton icon={<PrintIcon />} label={t("checkout.invoice.print")} onClick={handlePrint} />
            <ToolbarButton icon={<ShareIcon />} label={t("checkout.invoice.share")} onClick={handleShare} />
            <ToolbarButton
              icon={<EditIcon />}
              label={t("checkout.invoice.edit")}
              disabled
              title={t("checkout.invoice.cantEdit")}
            />
          </div>
          <button
            onClick={onClose}
            className="rounded px-2 py-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            ✕
          </button>
        </div>

        {shareMessage && (
          <p className="border-b border-slate-100 bg-blue-50 px-4 py-1.5 text-xs text-blue-700">
            {shareMessage}
          </p>
        )}

        <div className="overflow-y-auto">
          <div className="flex items-center justify-between bg-blue-600 px-8 py-6 text-white">
            <div className="flex items-center gap-3">
              {store?.logo_path && (
                <img
                  src={assetUrl(store.logo_path)}
                  alt=""
                  className="h-10 w-10 rounded bg-white/10 object-contain"
                />
              )}
              <div>
                <h2 className="text-xl font-bold">{storeName}</h2>
                <p className="mt-1 text-sm text-blue-100">{t("checkout.invoice.pointOfSaleReceipt")}</p>
              </div>
            </div>
            <div className="text-right">
              <p className="text-2xl font-bold tracking-wide">{t("checkout.invoice.invoiceLabel")}</p>
              <p className="mt-1 text-sm text-blue-100">{invoiceNumber}</p>
              <p className="text-sm text-blue-100">{formatDateTime(data.createdAtMillis)}</p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-6 px-8 py-6">
            <div>
              <p className="text-xs font-semibold tracking-wide text-slate-400">{t("checkout.invoice.billedTo")}</p>
              <p className="mt-1 font-bold text-slate-900">{data.customerName}</p>
            </div>
            <div>
              <p className="text-xs font-semibold tracking-wide text-slate-400">{t("checkout.invoice.details")}</p>
              <p className="mt-1 text-sm text-slate-700">
                {t("checkout.invoice.order")}: <span className="font-semibold">{orderNumber}</span>
              </p>
              <p className="text-sm text-slate-700">
                {t("checkout.invoice.channel")}: <span className="font-semibold">{t("checkout.invoice.inStorePos")}</span>
              </p>
              <p className="text-sm text-slate-700">
                {t("checkout.invoice.servedBy")}: <span className="font-semibold">{data.cashierName}</span>
              </p>
              <p className="text-sm text-slate-700">
                {t("checkout.invoice.status")}:{" "}
                <span className={`font-semibold ${data.status === "voided" ? "text-red-600" : "text-emerald-600"}`}>
                  {statusLabel(data.status, t)}
                </span>
              </p>
            </div>
          </div>

          <div className="px-8">
            <table className="w-full text-left text-sm">
              <thead className="border-y border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2 pr-2 font-semibold">{t("checkout.invoice.colNumber")}</th>
                  <th className="py-2 pr-2 font-semibold">{t("checkout.invoice.colItem")}</th>
                  <th className="py-2 pr-2 text-right font-semibold">{t("checkout.invoice.colQty")}</th>
                  <th className="py-2 pr-2 text-right font-semibold">{t("checkout.invoice.colRate")}</th>
                  {invoiceShowTaxRate && (
                    <th className="py-2 pr-2 text-right font-semibold">{t("checkout.invoice.colTaxPct")}</th>
                  )}
                  <th className="py-2 text-right font-semibold">{t("checkout.invoice.colAmount")}</th>
                </tr>
              </thead>
              <tbody>
                {data.lines.map((line, i) => {
                  const taxableBase = line.unitPriceCents * line.qty;
                  const taxPct =
                    line.taxCents !== null && taxableBase > 0 ? (line.taxCents / taxableBase) * 100 : null;
                  return (
                    <tr key={line.id} className="border-b border-slate-100 text-slate-700">
                      <td className="py-2 pr-2 text-slate-400">{i + 1}</td>
                      <td className="py-2 pr-2">
                        <p className="font-medium text-slate-900">{line.productName}</p>
                        {line.sku && <p className="text-xs text-slate-400">{line.sku}</p>}
                      </td>
                      <td className="py-2 pr-2 text-right">{line.qty}</td>
                      <td className="py-2 pr-2 text-right">{formatCents(line.unitPriceCents)}</td>
                      {invoiceShowTaxRate && (
                        <td className="py-2 pr-2 text-right text-slate-400">
                          {taxPct !== null && taxPct > 0 ? `${taxPct.toFixed(0)}%` : "—"}
                        </td>
                      )}
                      <td className="py-2 text-right font-medium">{formatCents(line.lineTotalCents)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-2 gap-6 px-8 py-6">
            <div>
              <p className="text-xs font-semibold tracking-wide text-slate-400">{t("checkout.invoice.payment")}</p>
              {data.payments.map((p) => (
                <p key={p.id} className="mt-1 text-sm text-slate-700">
                  {p.method === "cash" ? t("checkout.panel.cash") : t("checkout.panel.card")} —{" "}
                  {formatCents(p.amountCents)}
                </p>
              ))}
              {data.changeDueCents > 0 && (
                <p className="mt-1 text-sm text-slate-500">
                  {t("checkout.invoice.changeDue", { amount: formatCents(data.changeDueCents) })}
                </p>
              )}
            </div>
            <div className="text-sm text-slate-700">
              <div className="flex justify-between">
                <span className="text-slate-400">{t("checkout.invoice.subtotal")}</span>
                <span>{formatCents(data.subtotalCents)}</span>
              </div>
              {data.discountCents > 0 && (
                <div className="mt-1 flex justify-between">
                  <span className="text-slate-400">{t("checkout.invoice.discount")}</span>
                  <span>-{formatCents(data.discountCents)}</span>
                </div>
              )}
              <div className="mt-1 flex justify-between">
                <span className="text-slate-400">{t("checkout.invoice.tax")}</span>
                <span>{formatCents(data.taxCents)}</span>
              </div>
              <div className="mt-3 flex justify-between border-t border-slate-200 pt-3 text-base font-bold text-slate-900">
                <span>{t("checkout.invoice.grandTotal")}</span>
                <span className="text-blue-600">{formatCents(data.totalCents)}</span>
              </div>
            </div>
          </div>

          <p className="border-t border-slate-100 px-8 py-4 text-center text-xs text-slate-400">
            {store?.receipt_footer || t("checkout.invoice.thankYou", { store: storeName })}
          </p>
        </div>
      </div>
    </div>
  );
}
