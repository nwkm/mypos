import { useState } from "react";
import type { SaleReceipt } from "../../lib/ipc/bindings";
import type { CartLineItem } from "../../stores/cartStore";
import { formatInvoiceNumber, formatOrderNumber } from "./orderNumber";
import { generateInvoicePdf } from "./generateInvoicePdf";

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
  receipt,
  lines,
  storeName,
  cashierName,
  onClose,
}: {
  receipt: SaleReceipt;
  lines: CartLineItem[];
  storeName: string | undefined;
  cashierName: string;
  onClose: () => void;
}) {
  const [shareMessage, setShareMessage] = useState<string | null>(null);
  const orderNumber = formatOrderNumber(receipt.sale.created_at);
  const invoiceNumber = formatInvoiceNumber(receipt.sale.created_at);
  const lineNameByVariant = new Map(lines.map((l) => [l.variantId, l]));

  function handleDownload() {
    const doc = generateInvoicePdf(receipt, lines, storeName, cashierName);
    doc.save(`Invoice-${invoiceNumber}.pdf`);
  }

  async function handleShare() {
    const summary = `${storeName ?? "POS System"} — Invoice ${invoiceNumber}\nTotal: ${formatCents(
      receipt.sale.total_cents,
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
      setShareMessage("Copied invoice summary to clipboard");
    } catch {
      setShareMessage("Unable to share on this device");
    }
    setTimeout(() => setShareMessage(null), 2500);
  }

  return (
    <div className="fixed inset-0 z-10 flex items-center justify-center bg-black/60 p-4">
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-lg bg-white shadow-lg">
        <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-4 py-2">
          <div className="flex items-center gap-2">
            <ToolbarButton icon={<DownloadIcon />} label="Download" onClick={handleDownload} />
            <ToolbarButton icon={<PrintIcon />} label="Print" onClick={() => window.print()} />
            <ToolbarButton icon={<ShareIcon />} label="Share" onClick={handleShare} />
            <ToolbarButton
              icon={<EditIcon />}
              label="Edit"
              disabled
              title="Completed sales can't be edited"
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

        <div className="invoice-printable overflow-y-auto">
          <div className="flex items-center justify-between bg-blue-600 px-8 py-6 text-white">
            <div>
              <h2 className="text-xl font-bold">{storeName ?? "POS System"}</h2>
              <p className="mt-1 text-sm text-blue-100">Point of sale receipt</p>
            </div>
            <div className="text-right">
              <p className="text-2xl font-bold tracking-wide">INVOICE</p>
              <p className="mt-1 text-sm text-blue-100">{invoiceNumber}</p>
              <p className="text-sm text-blue-100">{formatDateTime(receipt.sale.created_at)}</p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-6 px-8 py-6">
            <div>
              <p className="text-xs font-semibold tracking-wide text-slate-400">BILLED TO</p>
              <p className="mt-1 font-bold text-slate-900">Walk-in Customer</p>
            </div>
            <div>
              <p className="text-xs font-semibold tracking-wide text-slate-400">DETAILS</p>
              <p className="mt-1 text-sm text-slate-700">
                Order: <span className="font-semibold">{orderNumber}</span>
              </p>
              <p className="text-sm text-slate-700">
                Channel: <span className="font-semibold">In-store (POS)</span>
              </p>
              <p className="text-sm text-slate-700">
                Served by: <span className="font-semibold">{cashierName}</span>
              </p>
              <p className="text-sm text-slate-700">
                Status: <span className="font-semibold text-emerald-600">Completed</span>
              </p>
            </div>
          </div>

          <div className="px-8">
            <table className="w-full text-left text-sm">
              <thead className="border-y border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2 pr-2 font-semibold">#</th>
                  <th className="py-2 pr-2 font-semibold">Item</th>
                  <th className="py-2 pr-2 text-right font-semibold">Qty</th>
                  <th className="py-2 pr-2 text-right font-semibold">Rate</th>
                  <th className="py-2 pr-2 text-right font-semibold">Tax %</th>
                  <th className="py-2 text-right font-semibold">Amount</th>
                </tr>
              </thead>
              <tbody>
                {receipt.lines.map((line, i) => {
                  const meta = lineNameByVariant.get(line.variant_id);
                  const taxableBase = line.unit_price_cents * line.qty - line.discount_cents;
                  const taxPct = taxableBase > 0 ? (line.tax_cents / taxableBase) * 100 : 0;
                  return (
                    <tr key={line.id} className="border-b border-slate-100 text-slate-700">
                      <td className="py-2 pr-2 text-slate-400">{i + 1}</td>
                      <td className="py-2 pr-2">
                        <p className="font-medium text-slate-900">
                          {meta?.productName ?? "Item"}
                        </p>
                        {meta?.sku && <p className="text-xs text-slate-400">{meta.sku}</p>}
                      </td>
                      <td className="py-2 pr-2 text-right">{line.qty}</td>
                      <td className="py-2 pr-2 text-right">{formatCents(line.unit_price_cents)}</td>
                      <td className="py-2 pr-2 text-right text-slate-400">
                        {taxPct > 0 ? `${taxPct.toFixed(0)}%` : "—"}
                      </td>
                      <td className="py-2 text-right font-medium">
                        {formatCents(line.line_total_cents)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-2 gap-6 px-8 py-6">
            <div>
              <p className="text-xs font-semibold tracking-wide text-slate-400">PAYMENT</p>
              {receipt.payments.map((p) => (
                <p key={p.id} className="mt-1 text-sm text-slate-700">
                  {p.method === "cash" ? "Cash" : "Card"} — {formatCents(p.amount_cents)}
                </p>
              ))}
              {receipt.change_due_cents > 0 && (
                <p className="mt-1 text-sm text-slate-500">
                  Change due {formatCents(receipt.change_due_cents)}
                </p>
              )}
            </div>
            <div className="text-sm text-slate-700">
              <div className="flex justify-between">
                <span className="text-slate-400">Subtotal</span>
                <span>{formatCents(receipt.sale.subtotal_cents)}</span>
              </div>
              {receipt.sale.discount_cents > 0 && (
                <div className="mt-1 flex justify-between">
                  <span className="text-slate-400">Discount</span>
                  <span>-{formatCents(receipt.sale.discount_cents)}</span>
                </div>
              )}
              <div className="mt-1 flex justify-between">
                <span className="text-slate-400">Tax</span>
                <span>{formatCents(receipt.sale.tax_cents)}</span>
              </div>
              <div className="mt-3 flex justify-between border-t border-slate-200 pt-3 text-base font-bold text-slate-900">
                <span>Grand Total</span>
                <span className="text-blue-600">{formatCents(receipt.sale.total_cents)}</span>
              </div>
            </div>
          </div>

          <p className="border-t border-slate-100 px-8 py-4 text-center text-xs text-slate-400">
            Thank you for shopping with {storeName ?? "us"}!
          </p>
        </div>
      </div>
    </div>
  );
}
