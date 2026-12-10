"use client";

import React, { createContext, useCallback, useContext, useState } from "react";
import { X } from "lucide-react";

export type ToastType = "success" | "error" | "warning" | "info";

interface ToastItem {
  id: string;
  type: ToastType;
  title: string;
  description?: string;
}

interface ToastContextValue {
  pushToast: (toast: Omit<ToastItem, "id">) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const BAR_COLORS: Record<ToastType, string> = {
  success: "border-l-[var(--accent)]",
  error: "border-l-[var(--danger)]",
  warning: "border-l-[var(--warning)]",
  info: "border-l-[var(--info)]",
};

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (toast: Omit<ToastItem, "id">) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev, { ...toast, id }]);
      setTimeout(() => {
        dismiss(id);
      }, 5000);
    },
    [dismiss]
  );

  return (
    <ToastContext.Provider value={{ pushToast }}>
      {children}
      <div
        aria-live="polite"
        aria-atomic="true"
        className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 w-[calc(100vw-32px)] max-w-[380px] pointer-events-none"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            role="status"
            className={`pointer-events-auto bg-[var(--surface)] border border-[var(--border)] border-l-4 ${BAR_COLORS[t.type]} rounded-[var(--radius-sm)] p-4 flex items-start justify-between gap-3`}
          >
            <div className="min-w-0">
              <p className="font-bold text-[14px] text-[var(--text)]">{t.title}</p>
              {t.description && (
                <p className="text-[12px] text-[var(--muted)] mt-1">{t.description}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismiss(t.id)}
              aria-label="Dismiss notification"
              className="text-[var(--muted)] hover:text-[var(--text)] p-1 shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error("useToast must be used within ToastProvider");
  }
  return ctx;
}
