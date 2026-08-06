import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { FormField, inputClassName, textareaClassName } from "../../components/ui/FormField";
import { useSuppliers } from "../suppliers/hooks";
import { useCategories, useCreateProduct, useProductEditDetail, useTaxRates, useUpdateProduct } from "./hooks";
import { catalogApi } from "./api";

const productFormSchema = z.object({
  name: z.string().min(1, "Name is required"),
  sku: z.string().min(1, "SKU is required"),
  barcode: z.string().optional(),
  categoryId: z.string().optional(),
  supplierId: z.string().optional(),
  description: z.string().optional(),
  costDollars: z.coerce.number().nonnegative().default(0),
  priceDollars: z.coerce.number().nonnegative("Price must be 0 or more"),
  taxRateId: z.string().optional(),
  stockQty: z.coerce.number().int().nonnegative().default(0),
  lowStockThreshold: z.coerce.number().int().nonnegative().default(0),
});

type ProductFormInput = z.input<typeof productFormSchema>;
type ProductFormValues = z.output<typeof productFormSchema>;

export function ProductForm({ storeId, productId }: { storeId: string; productId?: string }) {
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

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ProductFormInput, unknown, ProductFormValues>({
    resolver: zodResolver(productFormSchema),
    defaultValues: { name: "", sku: "", priceDollars: 0, costDollars: 0, stockQty: 0, lowStockThreshold: 0 },
  });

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
    return <p className="text-sm text-slate-400">Loading product…</p>;
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="grid grid-cols-1 gap-4 md:grid-cols-2">
      <FormField label="Name">
        <input {...register("name")} className={inputClassName} />
        {errors.name && <span className="text-xs text-red-600">{errors.name.message}</span>}
      </FormField>

      <FormField label="SKU">
        <input {...register("sku")} className={inputClassName} />
        {errors.sku && <span className="text-xs text-red-600">{errors.sku.message}</span>}
      </FormField>

      <FormField label="Barcode">
        <input {...register("barcode")} className={inputClassName} />
      </FormField>

      <FormField label="Category">
        <select {...register("categoryId")} className={inputClassName}>
          <option value="">----------</option>
          {(categoriesQuery.data ?? []).map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </FormField>

      <FormField label="Supplier">
        <select {...register("supplierId")} className={inputClassName}>
          <option value="">----------</option>
          {(suppliersQuery.data ?? []).map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </FormField>

      <FormField label="Description">
        <textarea {...register("description")} rows={3} className={textareaClassName} />
      </FormField>

      <FormField label="Image">
        <input
          type="file"
          accept="image/png,image/jpeg,image/webp"
          onChange={(e) => setImageFile(e.target.files?.[0] ?? null)}
          className="text-sm text-slate-600 file:mr-3 file:rounded-lg file:border file:border-slate-300 file:bg-slate-50 file:px-3 file:py-1.5 file:text-sm"
        />
        {imageError && <span className="text-xs text-red-600">{imageError}</span>}
      </FormField>

      <FormField label="Cost price">
        <input type="number" step="0.01" min="0" {...register("costDollars")} className={inputClassName} />
      </FormField>

      <FormField label="Price">
        <input type="number" step="0.01" min="0" {...register("priceDollars")} className={inputClassName} />
        {errors.priceDollars && <span className="text-xs text-red-600">{errors.priceDollars.message}</span>}
      </FormField>

      <FormField label="Tax rate">
        <select {...register("taxRateId")} className={inputClassName}>
          <option value="">None</option>
          {(taxRatesQuery.data ?? []).map((t) => (
            <option key={t.id} value={t.id}>
              {t.name} ({(t.rate_bps / 100).toFixed(2)}%)
            </option>
          ))}
        </select>
      </FormField>

      <FormField label="Stock quantity">
        <input type="number" min="0" {...register("stockQty")} className={inputClassName} />
      </FormField>

      <FormField label="Low stock threshold">
        <input type="number" min="0" {...register("lowStockThreshold")} className={inputClassName} />
      </FormField>

      <div className="col-span-1 md:col-span-2">
        <button
          type="submit"
          disabled={isSubmitting}
          className="rounded-lg bg-blue-600 px-5 py-2.5 font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
        >
          {isSubmitting ? "Saving…" : isEdit ? "Save changes" : "Save product"}
        </button>
        {mutation.isError && <p className="mt-2 text-sm text-red-600">{(mutation.error as Error).message}</p>}
      </div>
    </form>
  );
}
