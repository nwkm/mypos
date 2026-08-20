import { useEffect, useRef } from "react";

export interface UseBarcodeScannerOptions {
  enabled: boolean;
  onScan: (code: string) => void;
  idleMs?: number;
}

export function useBarcodeScanner({ enabled, onScan, idleMs = 300 }: UseBarcodeScannerOptions): void {
  const onScanRef = useRef(onScan);

  useEffect(() => {
    onScanRef.current = onScan;
  }, [onScan]);

  useEffect(() => {
    if (!enabled) return;

    let buffer = "";
    let idleTimer: ReturnType<typeof setTimeout> | null = null;

    function resetBuffer() {
      buffer = "";
      if (idleTimer) clearTimeout(idleTimer);
      idleTimer = null;
    }

    function handleKeydown(e: KeyboardEvent) {
      const target = e.target as HTMLElement;
      if (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable) {
        return;
      }

      if (e.key === "Enter" || e.key === "Tab") {
        if (buffer.trim()) {
          e.preventDefault();
          onScanRef.current(buffer);
        }
        resetBuffer();
        return;
      }

      if (e.key.length === 1) {
        buffer += e.key;
        if (idleTimer) clearTimeout(idleTimer);
        idleTimer = setTimeout(resetBuffer, idleMs);
      }
    }

    window.addEventListener("keydown", handleKeydown);
    return () => {
      window.removeEventListener("keydown", handleKeydown);
      if (idleTimer) clearTimeout(idleTimer);
    };
  }, [enabled, idleMs]);
}
