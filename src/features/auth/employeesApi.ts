import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { commands } from "../../lib/ipc/bindings";
import { unwrap } from "../../lib/ipc/unwrap";

export function useRoles() {
  return useQuery({ queryKey: ["roles"], queryFn: () => unwrap(commands.listRoles()) });
}

export function useEmployees() {
  return useQuery({ queryKey: ["employees"], queryFn: () => unwrap(commands.listUsers()) });
}

export interface NewEmployeeInput {
  displayName: string;
  pin: string;
  roleId: string;
  email: string | null;
  phone: string | null;
  username: string | null;
  employeeCode: string | null;
  hireDate: number | null;
  managerId: string | null;
}

export function useCreateEmployee() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: NewEmployeeInput) =>
      unwrap(
        commands.createUser(
          input.displayName,
          input.pin,
          input.roleId,
          input.email,
          input.phone,
          input.username,
          input.employeeCode,
          input.hireDate,
          input.managerId,
        ),
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["employees"] }),
  });
}

export interface UpdateEmployeeInput {
  userId: string;
  displayName: string;
  roleId: string;
  email: string | null;
  phone: string | null;
  username: string | null;
  employeeCode: string | null;
  hireDate: number | null;
  managerId: string | null;
}

export function useUpdateEmployee() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateEmployeeInput) =>
      unwrap(
        commands.updateUser(
          input.userId,
          input.displayName,
          input.roleId,
          input.email,
          input.phone,
          input.username,
          input.employeeCode,
          input.hireDate,
          input.managerId,
        ),
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["employees"] }),
  });
}

export function useSetEmployeeActive() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, active }: { userId: string; active: boolean }) =>
      unwrap(commands.setUserActive(userId, active)),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["employees"] }),
  });
}
