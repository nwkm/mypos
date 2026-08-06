import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { usePageHeader } from "../../stores/pageHeaderStore";
import { PageCard } from "../../components/ui/PageCard";
import { FormField, inputClassName } from "../../components/ui/FormField";
import { formatKhPhoneInput, isValidKhPhone } from "../../lib/phone";
import { useCreateEmployee, useEmployees, useRoles } from "./employeesApi";

export function NewEmployeePage() {
  const navigate = useNavigate();
  usePageHeader("Create account");

  const rolesQuery = useRoles();
  const employeesQuery = useEmployees();
  const createEmployee = useCreateEmployee();

  const [displayName, setDisplayName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [pin, setPin] = useState("");
  const [roleId, setRoleId] = useState("");
  const [managerId, setManagerId] = useState("");
  const [employeeCode, setEmployeeCode] = useState("");
  const [hireDate, setHireDate] = useState("");
  const [active, setActive] = useState(true);

  async function handleSubmit() {
    if (!displayName.trim() || !pin.trim() || !roleId) return;
    if (phone.trim() && !isValidKhPhone(phone.trim())) {
      setPhoneError("Enter a valid Cambodian number: 0XX XXX XXX or 0XX XXX XXXX");
      return;
    }
    setPhoneError(null);
    await createEmployee.mutateAsync({
      displayName: displayName.trim(),
      pin: pin.trim(),
      roleId,
      email: email.trim() || null,
      phone: phone.trim() || null,
      username: username.trim() || null,
      employeeCode: employeeCode.trim() || null,
      hireDate: hireDate ? new Date(hireDate).getTime() : null,
      managerId: managerId || null,
    });
    navigate({ to: "/employees" });
  }

  return (
    <div className="p-6">
      <PageCard className="max-w-3xl">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSubmit();
          }}
          className="grid grid-cols-1 gap-4 sm:grid-cols-2"
        >
          <FormField label="Full name">
            <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} className={inputClassName} />
          </FormField>
          <FormField label="Username">
            <input value={username} onChange={(e) => setUsername(e.target.value)} className={inputClassName} />
          </FormField>
          <FormField label="Email">
            <input value={email} onChange={(e) => setEmail(e.target.value)} className={inputClassName} />
          </FormField>
          <FormField label="Phone">
            <input
              value={phone}
              onChange={(e) => setPhone(formatKhPhoneInput(e.target.value))}
              placeholder="0XX XXX XXX"
              className={inputClassName}
            />
            {phoneError && <span className="text-xs text-red-600">{phoneError}</span>}
          </FormField>
          <FormField label="Role">
            <select value={roleId} onChange={(e) => setRoleId(e.target.value)} className={inputClassName}>
              <option value="">Select a role…</option>
              {(rolesQuery.data ?? []).map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="PIN">
            <input value={pin} onChange={(e) => setPin(e.target.value)} inputMode="numeric" className={inputClassName} />
          </FormField>
          <FormField label="Reports to (Manager)">
            <select value={managerId} onChange={(e) => setManagerId(e.target.value)} className={inputClassName}>
              <option value="">----------</option>
              {(employeesQuery.data ?? []).map((u) => (
                <option key={u.id} value={u.id}>
                  {u.display_name}
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="Employee code">
            <input value={employeeCode} onChange={(e) => setEmployeeCode(e.target.value)} className={inputClassName} />
          </FormField>
          <FormField label="Hire date">
            <input type="date" value={hireDate} onChange={(e) => setHireDate(e.target.value)} className={inputClassName} />
          </FormField>
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />
            Active
          </label>

          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={createEmployee.isPending}
              className="rounded-lg bg-blue-600 px-5 py-2.5 font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
            >
              {createEmployee.isPending ? "Creating…" : "Create account"}
            </button>
            {createEmployee.isError && (
              <p className="mt-2 text-sm text-red-600">{(createEmployee.error as Error).message}</p>
            )}
          </div>
        </form>
      </PageCard>
    </div>
  );
}
