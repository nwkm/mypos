import { commands } from "../../lib/ipc/bindings";
import { unwrap } from "../../lib/ipc/unwrap";

export const customersApi = {
  list: (storeId: string, query: string | null = null) =>
    unwrap(commands.listCustomers(storeId, query)),

  get: (customerId: string) => unwrap(commands.getCustomer(customerId)),

  create: (input: {
    storeId: string;
    name: string;
    phone: string | null;
    email: string | null;
    notes: string | null;
  }) => unwrap(commands.createCustomer(input.storeId, input.name, input.phone, input.email, input.notes)),

  update: (input: { customerId: string; name: string; phone: string | null; email: string | null; notes: string | null }) =>
    unwrap(commands.updateCustomer(input.customerId, input.name, input.phone, input.email, input.notes)),

  delete: (customerId: string) => unwrap(commands.deleteCustomer(customerId)),
};
