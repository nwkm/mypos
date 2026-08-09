import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { convertFileSrc } from "@tauri-apps/api/core";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { FormField, inputClassName, textareaClassName } from "../../components/ui/FormField";
import { useSuppliers } from "../suppliers/hooks";
import { useCategories, useCreateProduct, useProductEditDetail, useTaxRates, useUpdateProduct } from "./hooks";
import { catalogApi } from "./api";
import { useT, type TKey } from "../../i18n/useT";

/** Display-only reference rate for the KHR toggle next to Cost/Price —
 * amounts are always stored and submitted in USD cents. */
const USD_TO_KHR_RATE = 4100;

type Currency = "USD" | "KHR";

function formatKhr(dollars: number): string {
  return `៛${Math.round(dollars * USD_TO_KHR_RATE).toLocaleString()}`;
}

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

export function ProductForm({ storeId, productId }: { storeId: string; productId?: string }) {
  const t = useT();
  const navigate = useNavigate();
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
    formState: { errors, isSubmitting },
  } = useForm<ProductFormInput, unknown, ProductFormValues>({
    resolver: zodResolver(productFormSchema),
    defaultValues: { name: "", sku: "", priceDollars: 0, costDollars: 0, stockQty: 0, lowStockThreshold: 0 },
  });

  const costDollars = useWatch({ control, name: "costDollars" });
  const priceDollars = useWatch({ control, name: "priceDollars" });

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

  if (isEdit && editDetailQuery.isLoading) {
    return <p className="text-sm text-slate-400">{t("catalog.form.loadingProduct")}</p>;
  }

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      className="flex max-h-[calc(100vh-160px)] flex-col gap-4 overflow-y-auto"
    >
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
            </FormField>

            <FormField label={t("catalog.form.barcode")}>
              <input {...register("barcode")} className={inputClassName} />
            </FormField>
          </div>

          <FormField label={t("catalog.form.description")}>
            <textarea {...register("description")} rows={2} className={textareaClassName} />
          </FormField>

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

            <FormField label={t("catalog.form.currency")}>
              <CurrencyToggle value={currency} onChange={setCurrency} />
            </FormField>

            <FormField label={t("catalog.form.costPrice")}>
              <input type="number" step="0.01" min="0" {...register("costDollars")} className={inputClassName} />
              {currency === "KHR" && (
                <span className="text-xs text-slate-400">≈ {formatKhr(Number(costDollars) || 0)}</span>
              )}
            </FormField>

            <FormField label={t("catalog.form.price")}>
              <input type="number" step="0.01" min="0" {...register("priceDollars")} className={inputClassName} />
              {errors.priceDollars && (
                <span className="text-xs text-red-600">{t(errors.priceDollars.message as TKey)}</span>
              )}
              {currency === "KHR" && (
                <span className="text-xs text-slate-400">≈ {formatKhr(Number(priceDollars) || 0)}</span>
              )}
            </FormField>

            <FormField label={t("catalog.form.stockQty")}>
              <input type="number" min="0" {...register("stockQty")} className={inputClassName} />
            </FormField>

            <FormField label={t("catalog.form.lowStockThreshold")}>
              <input type="number" min="0" {...register("lowStockThreshold")} className={inputClassName} />
            </FormField>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={isSubmitting}
          className="rounded-lg bg-blue-600 px-5 py-2.5 font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
        >
          {isSubmitting ? t("common.saving") : isEdit ? t("catalog.form.saveChanges") : t("catalog.form.saveProduct")}
        </button>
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
  );
}
