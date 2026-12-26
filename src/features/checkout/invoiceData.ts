import type { CartLineItem } from "../../stores/cartStore";
import type { OrderDetail, Payment, SaleReceipt } from "../../lib/ipc/bindings";

export interface InvoiceLine {
  id: string;
  productName: string;
  sku: string | null;
  qty: number;
  unitPriceCents: number;
  lineTotalCents: number;
  /** Only known when the line's tax/discount breakdown is available (e.g.
   * fresh off checkout) — omitted for historical orders, which only store
   * the sale-level tax total. */
  taxCents: number | null;
}

export interface InvoicePayment {
  id: string;
  method: string;
  amountCents: number;
}

export interface InvoiceData {
  createdAtMillis: number;
  status: string;
  customerName: string;
  cashierName: string;
  lines: InvoiceLine[];
  subtotalCents: number;
  discountCents: number;
  taxCents: number;
  totalCents: number;
  payments: InvoicePayment[];
  changeDueCents: number;
}

/** Builds invoice data from a fresh checkout result, where per-line
 * tax/discount breakdowns are still available. */
export function invoiceDataFromReceipt(
  receipt: SaleReceipt,
  cartLines: CartLineItem[],
  customerName: string,
  cashierName: string,
): InvoiceData {
  const lineByVariant = new Map(cartLines.map((l) => [l.variantId, l]));
  return {
    createdAtMillis: receipt.sale.created_at,
    status: receipt.sale.status,
    customerName,
    cashierName,
    lines: receipt.lines.map((line) => {
      const meta = lineByVariant.get(line.variant_id);
      return {
        id: line.id,
        productName: meta?.productName ?? "Item",
        sku: meta?.sku ?? null,
        qty: line.qty,
        unitPriceCents: line.unit_price_cents,
        lineTotalCents: line.line_total_cents,
        taxCents: line.tax_cents,
      };
    }),
    subtotalCents: receipt.sale.subtotal_cents,
    discountCents: receipt.sale.discount_cents,
    taxCents: receipt.sale.tax_cents,
    totalCents: receipt.sale.total_cents,
    payments: receipt.payments.map((p) => ({ id: p.id, method: p.method, amountCents: p.amount_cents })),
    changeDueCents: receipt.change_due_cents,
  };
}

/** Builds invoice data from a historical order lookup — line-level tax isn't
 * stored denormalized there, only the sale-level total. */
export function invoiceDataFromOrderDetail(detail: OrderDetail, payments: Payment[], walkInLabel: string): InvoiceData {
  return {
    createdAtMillis: detail.sale.created_at,
    status: detail.sale.status,
    customerName: detail.customer_name ?? walkInLabel,
    cashierName: detail.cashier_name,
    lines: detail.lines.map((line, i) => ({
      id: `${detail.sale.id}-${i}`,
      productName: line.product_name,
      sku: line.sku,
      qty: line.qty,
      unitPriceCents: line.unit_price_cents,
      lineTotalCents: line.line_total_cents,
      taxCents: null,
    })),
    subtotalCents: detail.sale.subtotal_cents,
    discountCents: detail.sale.discount_cents,
    taxCents: detail.sale.tax_cents,
    totalCents: detail.sale.total_cents,
    payments: payments.map((p) => ({ id: p.id, method: p.method, amountCents: p.amount_cents })),
    changeDueCents: 0,
  };
}
