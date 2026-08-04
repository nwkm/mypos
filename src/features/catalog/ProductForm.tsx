import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import type { Category, TaxRate } from "../../lib/ipc/bindings";
import { useCreateProduct } from "./hooks";

const productFormSchema = z.object({
  name: z.string().min(1, "Name is required"),
  sku: z.string().min(1, "SKU is required"),
  priceDollars: z.coerce.number().nonnegative("Price must be 0 or more"),
  barcode: z.string().optional(),
  categoryId: z.string().optional(),
  taxRateId: z.string().optional(),
});

type ProductFormInput = z.input<typeof productFormSchema>;
type ProductFormValues = z.output<typeof productFormSchema>;

export function ProductForm({
  storeId,
  categories,
  taxRates,
  onCreated,
}: {
  storeId: string;
  categories: Category[];
  taxRates: TaxRate[];
  onCreated?: () => void;
}) {
  const createProduct = useCreateProduct(storeId);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ProductFormInput, unknown, ProductFormValues>({
    resolver: zodResolver(productFormSchema),
    defaultValues: { name: "", sku: "", priceDollars: 0, barcode: "" },
  });

  async function onSubmit(values: ProductFormValues) {
    await createProduct.mutateAsync({
      name: values.name,
      sku: values.sku,
      priceCents: Math.round(values.priceDollars * 100),
      barcode: values.barcode ? values.barcode : null,
      categoryId: values.categoryId ? values.categoryId : null,
      taxRateId: values.taxRateId ? values.taxRateId : null,
    });
    reset();
    onCreated?.();
  }

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      className="grid grid-cols-2 gap-3 rounded-lg border border-slate-200 bg-white p-4 shadow-sm"
    >
      <div className="col-span-2">
        <h2 className="text-lg font-semibold text-slate-900">Add product</h2>
      </div>

      <label className="flex flex-col gap-1 text-sm">
        Name
        <input
          {...register("name")}
          className="rounded border border-slate-300 bg-white px-2 py-1"
        />
        {errors.name && <span className="text-red-600">{errors.name.message}</span>}
      </label>

      <label className="flex flex-col gap-1 text-sm">
        SKU
        <input
          {...register("sku")}
          className="rounded border border-slate-300 bg-white px-2 py-1"
        />
        {errors.sku && <span className="text-red-600">{errors.sku.message}</span>}
      </label>

      <label className="flex flex-col gap-1 text-sm">
        Price ($)
        <input
          type="number"
          step="0.01"
          min="0"
          {...register("priceDollars")}
          className="rounded border border-slate-300 bg-white px-2 py-1"
        />
        {errors.priceDollars && (
          <span className="text-red-600">{errors.priceDollars.message}</span>
        )}
      </label>

      <label className="flex flex-col gap-1 text-sm">
        Barcode (optional)
        <input
          {...register("barcode")}
          className="rounded border border-slate-300 bg-white px-2 py-1"
        />
      </label>

      <label className="flex flex-col gap-1 text-sm">
        Category (optional)
        <select
          {...register("categoryId")}
          className="rounded border border-slate-300 bg-white px-2 py-1"
        >
          <option value="">None</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </label>

      <label className="flex flex-col gap-1 text-sm">
        Tax rate (optional)
        <select
          {...register("taxRateId")}
          className="rounded border border-slate-300 bg-white px-2 py-1"
        >
          <option value="">None</option>
          {taxRates.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name} ({(t.rate_bps / 100).toFixed(2)}%)
            </option>
          ))}
        </select>
      </label>

      <div className="col-span-2">
        <button
          type="submit"
          disabled={isSubmitting}
          className="rounded bg-blue-600 px-4 py-2 font-medium text-white hover:bg-blue-500 disabled:opacity-50"
        >
          {isSubmitting ? "Saving…" : "Add product"}
        </button>
        {createProduct.isError && (
          <p className="mt-2 text-sm text-red-600">
            {(createProduct.error as Error).message}
          </p>
        )}
      </div>
    </form>
  );
}
