import { commands } from "../../lib/ipc/bindings";
import type { CartLine, CheckoutRequest, PaymentInput } from "../../lib/ipc/bindings";
import { unwrap } from "../../lib/ipc/unwrap";

export const checkoutApi = {
  quoteCart: (lines: CartLine[]) => unwrap(commands.quoteCart(lines)),

  checkoutSale: (request: CheckoutRequest) => unwrap(commands.checkoutSale(request)),
};

export const voiceApi = {
  transcribe: (samples: number[], lang: string) => unwrap(commands.transcribeVoice(samples, lang)),
};

export type { CartLine, PaymentInput };
