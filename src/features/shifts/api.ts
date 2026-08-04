import { commands } from "../../lib/ipc/bindings";
import { unwrap } from "../../lib/ipc/unwrap";

export const shiftsApi = {
  getOpenShift: () => unwrap(commands.getOpenShift()),
  openShift: (openingFloatCents: number) => unwrap(commands.openShift(openingFloatCents)),
  closeShift: (shiftId: string, countedCashCents: number) =>
    unwrap(commands.closeShift(shiftId, countedCashCents)),
  payIn: (shiftId: string, amountCents: number, reason: string | null) =>
    unwrap(commands.payIn(shiftId, amountCents, reason)),
  payOut: (shiftId: string, amountCents: number, reason: string | null) =>
    unwrap(commands.payOut(shiftId, amountCents, reason)),
};
