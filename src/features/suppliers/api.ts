import { commands } from "../../lib/ipc/bindings";
import { unwrap } from "../../lib/ipc/unwrap";

export const suppliersApi = {
  list: (storeId: string) => unwrap(commands.listSuppliers(storeId)),

  create: (input: {
    storeId: string;
    name: string;
    contactName: string | null;
    phone: string | null;
    email: string | null;
    address: string | null;
  }) =>
    unwrap(
      commands.createSupplier(input.storeId, input.name, input.contactName, input.phone, input.email, input.address),
    ),

  delete: (supplierId: string) => unwrap(commands.deleteSupplier(supplierId)),

  update: (input: {
    supplierId: string;
    name: string;
    contactName: string | null;
    phone: string | null;
    email: string | null;
    address: string | null;
  }) =>
    unwrap(
      commands.updateSupplier(
        input.supplierId,
        input.name,
        input.contactName,
        input.phone,
        input.email,
        input.address,
      ),
    ),
};
