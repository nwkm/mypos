import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { CartLine, CheckoutRequest, PaymentInput } from "../../lib/ipc/bindings";
import type { CartLineItem } from "../../stores/cartStore";
import { checkoutApi } from "./api";

export function toCartLines(items: CartLineItem[]): CartLine[] {
  return items.map((item) => ({
    variant_id: item.variantId,
    qty: item.qty,
    unit_price_cents: item.unitPriceCents,
    discount: item.discount,
  }));
}

export function useCartQuote(lines: CartLineItem[]) {
  const wireLines = toCartLines(lines);
  return useQuery({
    queryKey: ["cartQuote", wireLines],
    queryFn: () => checkoutApi.quoteCart(wireLines),
    enabled: wireLines.length > 0,
  });
}

export function useCheckout() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (request: CheckoutRequest) => checkoutApi.checkoutSale(request),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["cartQuote"] });
      queryClient.invalidateQueries({ queryKey: ["openShift"] });
    },
  });
}

export type { PaymentInput };
