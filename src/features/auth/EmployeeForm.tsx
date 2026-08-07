import { useEffect } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useForm } from "react-hook-form";
import { PageCard } from "../../components/ui/PageCard";
import { FormField, inputClassName } from "../../components/ui/FormField";
import { formatKhPhoneInput, isValidKhPhone } from "../../lib/phone";
import { useCreateEmployee, useEmployees, useRoles, useUpdateEmployee } from "./employeesApi";

interface EmployeeFormValues {
  displayName: string;
  username: string;
  email: string;
  phone: string;
  pin: string;
  roleId: string;
  managerId: string;
  employeeCode: string;
  hireDate: string;
}

const EMPTY_VALUES: EmployeeFormValues = {
  displayName: "",
  username: "",
  email: "",
  phone: "",
  pin: "",
  roleId: "",
  managerId: "",
  employeeCode: "",
  hireDate: "",
};

export function EmployeeForm({ userId }: { userId?: string }) {
  const navigate = useNavigate();
  const isEdit = !!userId;

  const rolesQuery = useRoles();
  const employeesQuery = useEmployees();
  const createEmployee = useCreateEmployee();
  const updateEmployee = useUpdateEmployee();
  const existing = isEdit ? employeesQuery.data?.find((u) => u.id === userId) : undefined;

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<EmployeeFormValues>({ defaultValues: EMPTY_VALUES });

  useEffect(() => {
    if (!existing) return;
    reset({
      displayName: existing.display_name,
      username: existing.username ?? "",
      email: existing.email ?? "",
      phone: existing.phone ?? "",
      pin: "",
      roleId: existing.role_id,
      managerId: existing.manager_id ?? "",
      employeeCode: existing.employee_code ?? "",
      hireDate: existing.hire_date ? new Date(existing.hire_date).toISOString().slice(0, 10) : "",
    });
  }, [existing, reset]);

  const mutation = isEdit ? updateEmployee : createEmployee;

  async function onSubmit(values: EmployeeFormValues) {
    if (!isEdit && !values.pin.trim()) {
      setError("pin", { message: "PIN is required" });
      return;
    }
    if (values.phone.trim() && !isValidKhPhone(values.phone.trim())) {
      setError("phone", { message: "Enter a valid Cambodian number: 0XX XXX XXX or 0XX XXX XXXX" });
      return;
    }

    if (isEdit && userId) {
      await updateEmployee.mutateAsync({
        userId,
        displayName: values.displayName.trim(),
        roleId: values.roleId,
        email: values.email.trim() || null,
        phone: values.phone.trim() || null,
        username: values.username.trim() || null,
        employeeCode: values.employeeCode.trim() || null,
        hireDate: values.hireDate ? new Date(values.hireDate).getTime() : null,
        managerId: values.managerId || null,
      });
    } else {
      await createEmployee.mutateAsync({
        displayName: values.displayName.trim(),
        pin: values.pin.trim(),
        roleId: values.roleId,
        email: values.email.trim() || null,
        phone: values.phone.trim() || null,
        username: values.username.trim() || null,
        employeeCode: values.employeeCode.trim() || null,
        hireDate: values.hireDate ? new Date(values.hireDate).getTime() : null,
        managerId: values.managerId || null,
      });
    }
    navigate({ to: "/employees" });
  }

  if (isEdit && employeesQuery.isLoading) {
    return (
      <div className="p-6">
        <PageCard className="max-w-3xl">
          <p className="text-sm text-slate-400">Loading employee…</p>
        </PageCard>
      </div>
    );
  }

  return (
    <div className="p-6">
      <PageCard className="max-w-3xl">
        <form onSubmit={handleSubmit(onSubmit)} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField label="Full name">
            <input {...register("displayName")} className={inputClassName} />
          </FormField>
          <FormField label="Username">
            <input {...register("username")} className={inputClassName} />
          </FormField>
          <FormField label="Email">
            <input {...register("email")} className={inputClassName} />
          </FormField>
          <FormField label="Phone">
            <input
              {...register("phone")}
              onChange={(e) => setValue("phone", formatKhPhoneInput(e.target.value))}
              placeholder="0XX XXX XXX"
              className={inputClassName}
            />
            {errors.phone && <span className="text-xs text-red-600">{errors.phone.message}</span>}
          </FormField>
          <FormField label="Role">
            <select {...register("roleId")} className={inputClassName}>
              <option value="">Select a role…</option>
              {(rolesQuery.data ?? []).map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </FormField>
          {!isEdit && (
            <FormField label="PIN">
              <input {...register("pin")} inputMode="numeric" className={inputClassName} />
              {errors.pin && <span className="text-xs text-red-600">{errors.pin.message}</span>}
            </FormField>
          )}
          <FormField label="Reports to (Manager)">
            <select {...register("managerId")} className={inputClassName}>
              <option value="">----------</option>
              {(employeesQuery.data ?? [])
                .filter((u) => u.id !== userId)
                .map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.display_name}
                  </option>
                ))}
            </select>
          </FormField>
          <FormField label="Employee code">
            <input {...register("employeeCode")} className={inputClassName} />
          </FormField>
          <FormField label="Hire date">
            <input type="date" {...register("hireDate")} className={inputClassName} />
          </FormField>

          <div className="flex items-center gap-3 sm:col-span-2">
            <button
              type="submit"
              disabled={isSubmitting}
              className="rounded-lg bg-blue-600 px-5 py-2.5 font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
            >
              {isSubmitting ? "Saving…" : isEdit ? "Save changes" : "Create account"}
            </button>
            <button
              type="button"
              onClick={() => window.history.back()}
              className="rounded-lg border border-slate-300 px-5 py-2.5 font-semibold text-slate-600 hover:bg-slate-50"
            >
              Cancel
            </button>
            {mutation.isError && <p className="text-sm text-red-600">{(mutation.error as Error).message}</p>}
          </div>
        </form>
      </PageCard>
    </div>
  );
}
