import { commands } from "../../lib/ipc/bindings";
import { unwrap } from "../../lib/ipc/unwrap";

export const authApi = {
  ensureDefaultAdmin: (storeId: string) => unwrap(commands.ensureDefaultAdmin(storeId)),
  listLoginCandidates: (storeId: string) => unwrap(commands.listLoginCandidates(storeId)),
  login: (userId: string, pin: string) => unwrap(commands.login(userId, pin)),
  logout: () => unwrap(commands.logout()),
};
