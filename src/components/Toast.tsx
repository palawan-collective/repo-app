"use client";

import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { cn } from "@/lib/format";

type ToastKind = "success" | "error" | "info";
interface ToastItem {
  id: number;
  message: string;
  kind: ToastKind;
}

const ToastContext = createContext<{ notify: (message: string, kind?: ToastKind) => void }>({
  notify: () => undefined,
});

export function useToast() {
  return useContext(ToastContext);
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const notify = useCallback((message: string, kind: ToastKind = "success") => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev.slice(-3), { id, message, kind }]);
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 4200);
  }, []);

  return (
    <ToastContext.Provider value={{ notify }}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-5 z-[90] flex flex-col items-center gap-2 px-4">
        {toasts.map((t) => (
          <div
            key={t.id}
            role="status"
            className={cn(
              "pointer-events-auto flex max-w-md items-start gap-2.5 rounded-xl border px-4 py-3 text-[13px] font-semibold shadow-[var(--shadow-lift)] animate-fade-up",
              t.kind === "success" && "border-crimson/30 bg-surface text-ink",
              t.kind === "error" && "border-red-800/40 bg-[#2a1416] text-[#ffd9dc] dark:bg-[#3a161b]",
              t.kind === "info" && "border-line-strong bg-surface text-ink",
            )}
          >
            <span
              className={cn(
                "mt-0.5 inline-block h-2 w-2 shrink-0 rounded-full",
                t.kind === "success" && "bg-crimson",
                t.kind === "error" && "bg-red-400",
                t.kind === "info" && "bg-ochre",
              )}
            />
            <span className="leading-snug">{t.message}</span>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
