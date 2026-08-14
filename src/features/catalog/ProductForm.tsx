import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { convertFileSrc } from "@tauri-apps/api/core";
import { zodResolver } from "@hookform/resolvers/zod";
import { useController, useForm, useWatch, type Control } from "react-hook-form";
import { z } from "zod";
import { FormField, inputClassName, textareaClassName } from "../../components/ui/FormField";
import { useBarcodeScanner } from "../../hooks/useBarcodeScanner";
import { ScanToast, useScanToast } from "../../components/ui/ScanToast";
import { Ean13Barcode } from "./Ean13Barcode";
import { generateBarcodePdf } from "./generateBarcodePdf";
import { isValidEan13 } from "../../lib/ean13";
import { printPdf } from "../../lib/printPdf";
import { useSuppliers } from "../suppliers/hooks";
import { useCategories, useCreateProduct, useProductEditDetail, useTaxRates, useUpdateProduct } from "./hooks";
import { catalogApi } from "./api";
import { useCostLots } from "../inventory/hooks";
import { formatDate, formatMoney } from "../../lib/format";
import { useAuthStore } from "../../stores/authStore";
import { useStoreConfig } from "../settings/hooks";
import { useT, type TKey } from "../../i18n/useT";

/** Display-only reference rate for the KHR toggle next to Cost/Price —
 * amounts are always stored and submitted in USD cents. */
const USD_TO_KHR_RATE = 4100;

type Currency = "USD" | "KHR";

/** KHR is quoted in whole thousands (e.g. 5 000, 25 000, 350 000). */
function khrThousandsFromDollars(dollars: number): number {
  return Math.round((dollars * USD_TO_KHR_RATE) / 1000) * 1000;
}

function formatThousandsSpace(n: number): string {
  return Math.round(n)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

function formatKhr(dollars: number): string {
  return `៛${formatThousandsSpace(khrThousandsFromDollars(dollars))}`;
}

function formatUsd(dollars: number): string {
  return `$${dollars.toFixed(2)}`;
}

function PrinterIcon() {
  return (
    <svg viewBox="0 0 20 20" fill="none" className="h-3.5 w-3.5">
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

function roundCents(dollars: number): number {
  return Math.round(dollars * 100) / 100;
}

const GAIN_OPTIONS = [0.1, 0.2, 0.3];

function ImagePlaceholderIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="h-10 w-10">
      <rect x="3" y="4" width="18" height="16" rx="2" stroke="currentColor" strokeWidth="1.5" />
      <circle cx="9" cy="10" r="1.75" stroke="currentColor" strokeWidth="1.5" />
      <path
        d="m5 17 5-5 3.5 3.5L17 12l3 3"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function CurrencyToggle({ value, onChange }: { value: Currency; onChange: (currency: Currency) => void }) {
  const isKhr = value === "KHR";
  return (
    <button
      type="button"
      onClick={() => onChange(isKhr ? "USD" : "KHR")}
      className={`relative inline-flex h-8 w-32 items-center rounded-full px-1 transition-colors ${
        isKhr ? "bg-amber-500" : "bg-blue-600"
      }`}
      aria-pressed={isKhr}
    >
      <span
        className={`absolute inset-y-1 w-[60px] rounded-full bg-white shadow transition-transform ${
          isKhr ? "translate-x-[64px]" : "translate-x-0"
        }`}
      />
      <span className={`z-10 flex-1 text-center text-xs font-semibold ${isKhr ? "text-white/80" : "text-blue-700"}`}>
        USD
      </span>
      <span className={`z-10 flex-1 text-center text-xs font-semibold ${isKhr ? "text-amber-700" : "text-white/80"}`}>
        KHR
      </span>
    </button>
  );
}

const productFormSchema = z.object({
  name: z.string().min(1, "catalog.form.nameRequired"),
  sku: z.string().min(1, "catalog.form.skuRequired"),
  barcode: z.string().optional(),
  categoryId: z.string().optional(),
  supplierId: z.string().optional(),
  description: z.string().optional(),
  costDollars: z.coerce.number().nonnegative().default(0),
  priceDollars: z.coerce.number().nonnegative("catalog.form.priceMustBePositive"),
  taxRateId: z.string().optional(),
  stockQty: z.coerce.number().int().nonnegative().default(0),
  lowStockThreshold: z.coerce.number().int().nonnegative().default(0),
});

type ProductFormInput = z.input<typeof productFormSchema>;
type ProductFormValues = z.output<typeof productFormSchema>;

/** Cost/price input whose entry unit follows the KHR/USD toggle: dollars are
 * always the value stored in the form, but while KHR is selected the field
 * is edited and displayed as whole KHR thousands, converting back to dollars
 * on change. Switching currency reformats the displayed text from the
 * current dollar value. */
function AmountField({
  control,
  name,
  currency,
  label,
  error,
  onLinkedChange,
}: {
  control: Control<ProductFormInput>;
  name: "costDollars" | "priceDollars";
  currency: Currency;
  label: string;
  error?: string;
  /** Called with the new dollar amount whenever the user edits this field,
   * so the caller can recompute a field derived from it (e.g. gain-linked
   * cost/price). Not called for programmatic (setValue) updates. */
  onLinkedChange?: (dollars: number) => void;
}) {
  const { field } = useController({ control, name });
  const dollars = Number(field.value) || 0;
  const [khrText, setKhrText] = useState(() => formatThousandsSpace(khrThousandsFromDollars(dollars)));
  const editingRef = useRef(false);

  useEffect(() => {
    if (editingRef.current) return;
    setKhrText(formatThousandsSpace(khrThousandsFromDollars(dollars)));
  }, [currency, dollars]);

  if (currency === "KHR") {
    return (
      <FormField label={label}>
        <input
          type="text"
          inputMode="numeric"
          value={khrText}
          onFocus={() => {
            editingRef.current = true;
          }}
          onChange={(e) => {
            const raw = e.target.value;
            setKhrText(raw);
            const digits = raw.replace(/[^\d]/g, "");
            const newDollars = digits ? Number(digits) / USD_TO_KHR_RATE : 0;
            field.onChange(newDollars);
            onLinkedChange?.(newDollars);
          }}
          onBlur={() => {
            editingRef.current = false;
            field.onBlur();
            setKhrText(formatThousandsSpace(khrThousandsFromDollars(Number(field.value) || 0)));
          }}
          className={inputClassName}
        />
        {error && <span className="text-xs text-red-600">{error}</span>}
        <span className="text-xs text-slate-400">≈ {formatUsd(dollars)}</span>
      </FormField>
    );
  }

  return (
    <FormField label={label}>
      <input
        type="number"
        step="0.01"
        min="0"
        value={(field.value as number | string | undefined) ?? ""}
        onFocus={() => {
          editingRef.current = true;
        }}
        onChange={(e) => {
          field.onChange(e);
          onLinkedChange?.(Number(e.target.value) || 0);
        }}
        onBlur={() => {
          editingRef.current = false;
          field.onBlur();
        }}
        className={inputClassName}
      />
      {error && <span className="text-xs text-red-600">{error}</span>}
      <span className="text-xs text-slate-400">≈ {formatKhr(dollars)}</span>
    </FormField>
  );
}

/** Remaining FIFO cost layers for a variant, oldest first — the receipts
 * still costing sales before the manual `cost_cents` fallback kicks in. */
function CostLotsPanel({ variantId }: { variantId: string }) {
  const t = useT();
  const { data: lots } = useCostLots(variantId);

  if (!lots || lots.length === 0) {
    return <p className="text-xs text-slate-400">{t("catalog.form.noCostLots")}</p>;
  }

  return (
    <div className="flex flex-col gap-2">
      <span className="text-sm font-medium text-slate-700">{t("catalog.form.costLots")}</span>
      <table className="w-full border-separate border-spacing-0 text-left text-sm">
        <thead className="bg-slate-100 text-slate-500">
          <tr>
            <th className="rounded-l-lg px-3 py-2 font-medium">{t("catalog.form.costLotsReceived")}</th>
            <th className="px-3 py-2 text-right font-medium">{t("catalog.form.costLotsQty")}</th>
            <th className="rounded-r-lg px-3 py-2 text-right font-medium">{t("catalog.form.costLotsUnitCost")}</th>
          </tr>
        </thead>
        <tbody>
          {lots.map((lot) => (
            <tr key={lot.id} className="border-t border-slate-100">
              <td className="px-3 py-2 text-slate-600">{formatDate(lot.received_at)}</td>
              <td className="px-3 py-2 text-right text-slate-600">
                {lot.qty_remaining} / {lot.qty_received}
              </td>
              <td className="px-3 py-2 text-right font-medium text-slate-900">
                {formatMoney(lot.unit_cost_cents)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function ProductForm({ storeId, productId, initialBarcode }: { storeId: string; productId?: string; initialBarcode?: string }) {
  const t = useT();
  const navigate = useNavigate();
  const session = useAuthStore((s) => s.session);
  const config = useStoreConfig();
  const canManage = session?.role.permissions.includes("catalog.manage") ?? false;
  const isEdit = !!productId;
  const categoriesQuery = useCategories(storeId);
  const taxRatesQuery = useTaxRates(storeId);
  const suppliersQuery = useSuppliers(storeId);
  const createProduct = useCreateProduct(storeId);
  const updateProduct = useUpdateProduct(storeId);
  const editDetailQuery = useProductEditDetail(storeId, productId);
  const editDetail = editDetailQuery.data;
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imageError, setImageError] = useState<string | null>(null);
  const [currency, setCurrency] = useState<Currency>("USD");
  const [gain, setGain] = useState(GAIN_OPTIONS[0]);
  const { toast, show: showToast } = useScanToast();

  const existingImagePath = editDetail?.image_path ?? null;
  const imagePreviewUrl = useMemo(() => {
    if (imageFile) return URL.createObjectURL(imageFile);
    if (existingImagePath) return convertFileSrc(existingImagePath);
    return null;
  }, [imageFile, existingImagePath]);

  useEffect(() => {
    if (!imageFile) return;
    const url = imagePreviewUrl;
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [imageFile, imagePreviewUrl]);

  const {
    register,
    handleSubmit,
    reset,
    control,
    setValue,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<ProductFormInput, unknown, ProductFormValues>({
    resolver: zodResolver(productFormSchema),
    defaultValues: { name: "", sku: "", barcode: initialBarcode, priceDollars: 0, costDollars: 0, stockQty: 0, lowStockThreshold: 0 },
  });

  const barcodeValue = useWatch({ control, name: "barcode" }) ?? "";

  useEffect(() => {
    if (!editDetail) return;
    reset({
      name: editDetail.name,
      sku: editDetail.sku,
      barcode: editDetail.barcode ?? "",
      categoryId: editDetail.category_id ?? "",
      supplierId: editDetail.supplier_id ?? "",
      description: editDetail.description ?? "",
      costDollars: editDetail.cost_cents / 100,
      priceDollars: editDetail.price_cents / 100,
      taxRateId: editDetail.tax_rate_id ?? "",
      stockQty: editDetail.qty_on_hand,
      lowStockThreshold: editDetail.low_stock_threshold,
    });
  }, [editDetail, reset]);

  async function onSubmit(values: ProductFormValues) {
    setImageError(null);
    let imagePath: string | null = isEdit ? (editDetail?.image_path ?? null) : null;

    if (imageFile) {
      try {
        const bytes = Array.from(new Uint8Array(await imageFile.arrayBuffer()));
        imagePath = await catalogApi.saveProductImage(imageFile.name, bytes);
      } catch (e) {
        setImageError((e as Error).message);
        return;
      }
    }

    if (isEdit && editDetail) {
      await updateProduct.mutateAsync({
        productId: editDetail.product_id,
        variantId: editDetail.variant_id,
        name: values.name,
        description: values.description || null,
        categoryId: values.categoryId || null,
        taxRateId: values.taxRateId || null,
        supplierId: values.supplierId || null,
        imagePath,
        sku: values.sku,
        priceCents: Math.round(values.priceDollars * 100),
        costCents: Math.round(values.costDollars * 100),
        lowStockThreshold: values.lowStockThreshold,
        barcode: values.barcode || null,
        stockDelta: values.stockQty - editDetail.qty_on_hand,
      });
    } else {
      await createProduct.mutateAsync({
        name: values.name,
        description: values.description || null,
        categoryId: values.categoryId || null,
        taxRateId: values.taxRateId || null,
        supplierId: values.supplierId || null,
        imagePath,
        sku: values.sku,
        priceCents: Math.round(values.priceDollars * 100),
        costCents: Math.round(values.costDollars * 100),
        lowStockThreshold: values.lowStockThreshold,
        stockQty: values.stockQty,
        barcode: values.barcode || null,
      });
    }
    navigate({ to: "/products" });
  }

  const mutation = isEdit ? updateProduct : createProduct;

  useBarcodeScanner({
    enabled: true,
    onScan: (code) => {
      setValue("barcode", code, { shouldValidate: true });
      showToast(t("catalog.form.barcodeScanned"), "success");
    },
  });

  if (isEdit && editDetailQuery.isLoading) {
    return <p className="text-sm text-slate-400">{t("catalog.form.loadingProduct")}</p>;
  }

  return (
    <>
      <ScanToast toast={toast} />
      <form
        onSubmit={handleSubmit(onSubmit)}
        className="flex max-h-[calc(100vh-160px)] flex-col gap-4 overflow-y-auto"
      >
      <fieldset disabled={!canManage} className="contents">
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-[200px_1fr]">
        <div className="flex flex-col items-center gap-2">
          {imagePreviewUrl ? (
            <img
              src={imagePreviewUrl}
              alt={t("catalog.form.previewAlt")}
              className="h-[200px] w-[200px] rounded-lg border border-slate-200 object-cover"
            />
          ) : (
            <div className="flex h-[200px] w-[200px] flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-slate-300 text-slate-400">
              <ImagePlaceholderIcon />
              <span className="text-xs">{t("catalog.form.noImage")}</span>
            </div>
          )}
          <label className="cursor-pointer rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-100">
            {t("catalog.form.chooseFile")}
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={(e) => setImageFile(e.target.files?.[0] ?? null)}
              className="hidden"
            />
          </label>
          {imageFile && (
            <div className="flex items-center gap-1.5">
              <span className="max-w-[160px] truncate text-xs italic text-slate-500">{imageFile.name}</span>
              <button
                type="button"
                onClick={() => setImageFile(null)}
                title={t("catalog.form.removeImage")}
                className="text-sm font-bold text-red-500 hover:text-red-700"
              >
                ✕
              </button>
            </div>
          )}
          {imageError && <span className="text-xs text-red-600">{imageError}</span>}
        </div>

        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-[2fr_0.5fr_1fr]">
            <FormField label={t("catalog.form.name")}>
              <input {...register("name")} className={inputClassName} />
              {errors.name && <span className="text-xs text-red-600">{t(errors.name.message as TKey)}</span>}
            </FormField>

            <FormField label={t("catalog.form.sku")}>
              <input {...register("sku")} className={inputClassName} />
              {errors.sku && <span className="text-xs text-red-600">{t(errors.sku.message as TKey)}</span>}
              <button
                type="button"
                onClick={async () => {
                  if (!isValidEan13(barcodeValue)) {
                    showToast(t("catalog.form.printBarcodeDisabled"), "error");
                    return;
                  }
                  try {
                    const doc = generateBarcodePdf(barcodeValue, getValues("name") || barcodeValue);
                    await printPdf(doc, `barcode-${barcodeValue}.pdf`);
                  } catch {
                    showToast(t("catalog.form.printBarcodeFailed"), "error");
                  }
                }}
                className="flex items-center gap-1 self-start text-xs font-medium text-blue-600 hover:text-blue-700"
              >
                <PrinterIcon />
                {t("catalog.form.printBarcode")}
              </button>
            </FormField>

            <FormField label={t("catalog.form.barcode")}>
              <input {...register("barcode")} className={inputClassName} />
              <div className="flex justify-end">
                <Ean13Barcode value={barcodeValue} />
              </div>
            </FormField>
          </div>

          {config.productShowDescription && (
            <FormField label={t("catalog.form.description")}>
              <textarea {...register("description")} rows={2} className={textareaClassName} />
            </FormField>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <FormField label={t("catalog.form.category")}>
              <select {...register("categoryId")} className={inputClassName}>
                <option value="">{t("catalog.form.none")}</option>
                {(categoriesQuery.data ?? []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField label={t("catalog.form.supplier")}>
              <select {...register("supplierId")} className={inputClassName}>
                <option value="">{t("catalog.form.none")}</option>
                {(suppliersQuery.data ?? []).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </FormField>

            {config.productShowTaxRate && (
              <FormField label={t("catalog.form.taxRate")}>
                <select {...register("taxRateId")} className={inputClassName}>
                  <option value="">{t("catalog.form.noTax")}</option>
                  {(taxRatesQuery.data ?? []).map((rate) => (
                    <option key={rate.id} value={rate.id}>
                      {rate.name} ({(rate.rate_bps / 100).toFixed(2)}%)
                    </option>
                  ))}
                </select>
              </FormField>
            )}

            <FormField label={t("catalog.form.currency")}>
              <CurrencyToggle value={currency} onChange={setCurrency} />
            </FormField>

            <FormField label={t("catalog.form.stockQty")}>
              <input type="number" min="0" {...register("stockQty")} className={inputClassName} />
            </FormField>

            <FormField label={t("catalog.form.lowStockThreshold")}>
              <input type="number" min="0" {...register("lowStockThreshold")} className={inputClassName} />
            </FormField>

            <FormField label={t("catalog.form.profit")}>
              <select
                value={gain}
                onChange={(e) => {
                  const newGain = Number(e.target.value);
                  setGain(newGain);
                  const cost = Number(getValues("costDollars")) || 0;
                  setValue("priceDollars", roundCents(cost * (1 + newGain)), { shouldValidate: true });
                }}
                className={inputClassName}
              >
                {GAIN_OPTIONS.map((option) => (
                  <option key={option} value={option}>
                    {Math.round(option * 100)}%
                  </option>
                ))}
              </select>
            </FormField>

            <AmountField
              control={control}
              name="costDollars"
              currency={currency}
              label={t("catalog.form.costPrice")}
              onLinkedChange={(cost) => setValue("priceDollars", roundCents(cost * (1 + gain)), { shouldValidate: true })}
            />

            <AmountField
              control={control}
              name="priceDollars"
              currency={currency}
              label={t("catalog.form.price")}
              error={errors.priceDollars ? t(errors.priceDollars.message as TKey) : undefined}
              onLinkedChange={(price) => setValue("costDollars", roundCents(price / (1 + gain)))}
            />
          </div>

          {isEdit && editDetail && <CostLotsPanel variantId={editDetail.variant_id} />}
        </div>
      </div>
      </fieldset>

      <div className="flex items-center gap-3">
        {canManage && (
          <button
            type="submit"
            disabled={isSubmitting}
            className="rounded-lg bg-blue-600 px-5 py-2.5 font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
          >
            {isSubmitting ? t("common.saving") : isEdit ? t("catalog.form.saveChanges") : t("catalog.form.saveProduct")}
          </button>
        )}
        <button
          type="button"
          onClick={() => window.history.back()}
          className="rounded-lg border border-slate-300 px-5 py-2.5 font-semibold text-slate-600 hover:bg-slate-50"
        >
          {t("common.cancel")}
        </button>
        {mutation.isError && <p className="text-sm text-red-600">{(mutation.error as Error).message}</p>}
      </div>
    </form>
    </>
  );
}
