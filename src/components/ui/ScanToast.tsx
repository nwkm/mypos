import { useState, useCallback, useRef } from "react";

export type ScanToastTone = "success" | "info" | "error";

interface Toast {
  message: string;
  tone: ScanToastTone;
}

export function useScanToast() {
  const [toast, setToast] = useState<Toast | null>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const show = useCallback((message: string, tone: ScanToastTone = "info") => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    setToast({ message, tone });
    timeoutRef.current = setTimeout(() => setToast(null), 2500);
  }, []);

  return { toast, show };
}

export function ScanToast({ toast }: { toast: Toast | null }) {
  if (!toast) return null;

  const bgColor = toast.tone === "success" ? "bg-green-600" : toast.tone === "error" ? "bg-red-600" : "bg-blue-600";

  return (
    <div className={`fixed bottom-6 right-6 rounded-lg ${bgColor} px-4 py-2 text-sm font-medium text-white shadow-lg animate-in fade-in slide-in-from-right-4 duration-200`}>
      {toast.message}
    </div>
  );
}
