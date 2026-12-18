"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { Check, X } from "lucide-react";
import { cn } from "@/lib/utils";

export type ToastVariant = "success" | "error";

type ToastItem = {
  id: string;
  message: string;
  variant: ToastVariant;
};

type ToastContextValue = {
  showToast: (message: string, variant?: ToastVariant) => void;
  success: (message: string) => void;
  error: (message: string) => void;
};

const ToastContext = createContext<ToastContextValue | null>(null);

const TOAST_DURATION_MS = 5000;

const variantStyles: Record<
  ToastVariant,
  { container: string; iconBg: string; text: string }
> = {
  // Colores del tema: cambian solos entre claro y oscuro.
  success: {
    container: "border-fn-ok-line bg-fn-ok-canvas",
    iconBg: "bg-fn-ok-solid text-fn-ok-solid-ink",
    text: "text-fn-ok",
  },
  error: {
    container: "border-fn-danger-line bg-fn-danger-canvas",
    iconBg: "bg-fn-danger-solid text-fn-danger-solid-ink",
    text: "text-fn-danger",
  },
};

function ToastViewport({
  toasts,
  onDismiss,
}: {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}) {
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed top-6 right-4 z-[100] flex flex-col items-end gap-2 sm:right-6"
    >
      {toasts.map((toast) => {
        const styles = variantStyles[toast.variant];

        return (
          // El fondo de color es translúcido en oscuro: va sobre uno sólido para que no se transparente.
          <div
            key={toast.id}
            className="pointer-events-auto w-auto max-w-[min(747px,calc(100vw-2rem))] rounded-[10px] bg-canvas-overlay shadow-overlay sm:max-w-[747px]"
          >
            <div
              role="status"
              className={cn(
                "flex items-center gap-3 rounded-[10px] border px-4 py-3",
                styles.container,
              )}
            >
              <div
                className={cn(
                  "flex size-5 shrink-0 items-center justify-center rounded-full",
                  styles.iconBg,
                )}
              >
                {toast.variant === "success" ? (
                  <Check className="size-3" aria-hidden />
                ) : (
                  <X className="size-3" aria-hidden />
                )}
              </div>
              <p
                className={cn("text-[14px] font-normal leading-5", styles.text)}
              >
                {toast.message}
              </p>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismissToast = useCallback((id: string) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const showToast = useCallback(
    (message: string, variant: ToastVariant = "success") => {
      const id = crypto.randomUUID();
      setToasts((current) => [...current, { id, message, variant }]);

      window.setTimeout(() => {
        dismissToast(id);
      }, TOAST_DURATION_MS);
    },
    [dismissToast],
  );

  const value = useMemo<ToastContextValue>(
    () => ({
      showToast,
      success: (message: string) => showToast(message, "success"),
      error: (message: string) => showToast(message, "error"),
    }),
    [showToast],
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      <ToastViewport toasts={toasts} onDismiss={dismissToast} />
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error("useToast debe usarse dentro de ToastProvider.");
  }
  return context;
}
