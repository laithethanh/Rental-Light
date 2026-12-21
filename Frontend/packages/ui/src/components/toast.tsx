import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Info,
  X,
} from "lucide-react";
import {
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { cn } from "../lib/cn";

export type ToastVariant = "success" | "error" | "warning" | "info";

export interface ToastOptions {
  title?: string;
  description?: string;
  durationMs?: number;
}

export interface ToastItem {
  id: string;
  variant: ToastVariant;
  title?: string;
  description: string;
  durationMs: number;
}

type Listener = () => void;

let toasts: ToastItem[] = [];
const listeners = new Set<Listener>();
let counter = 0;

const notify = () => {
  for (const listener of listeners) listener();
};

const subscribe = (listener: Listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

const getSnapshot = () => toasts;

export const dismissToast = (id: string) => {
  const next = toasts.filter((item) => item.id !== id);
  if (next.length === toasts.length) return;
  toasts = next;
  notify();
};

const pushToast = (
  variant: ToastVariant,
  description: string,
  options: ToastOptions = {},
) => {
  const duplicate = toasts.find(
    (item) =>
      item.variant === variant &&
      item.description === description &&
      item.title === options.title,
  );
  if (duplicate !== undefined) return duplicate.id;

  counter += 1;
  const id = `toast-${Date.now()}-${counter}`;
  const durationMs = options.durationMs ?? 4500;
  const item: ToastItem = {
    id,
    variant,
    title: options.title,
    description,
    durationMs,
  };
  toasts = [...toasts.slice(-4), item];
  notify();

  if (durationMs > 0) {
    window.setTimeout(() => dismissToast(id), durationMs);
  }

  return id;
};

export const toast = {
  success: (description: string, options?: ToastOptions) =>
    pushToast("success", description, options),
  error: (description: string, options?: ToastOptions) =>
    pushToast("error", description, options),
  warning: (description: string, options?: ToastOptions) =>
    pushToast("warning", description, options),
  info: (description: string, options?: ToastOptions) =>
    pushToast("info", description, options),
  dismiss: dismissToast,
};

const VARIANT_STYLE: Record<
  ToastVariant,
  { icon: ReactNode; accent: string }
> = {
  success: {
    icon: <CheckCircle2 className="size-[18px]" strokeWidth={2} aria-hidden />,
    accent: "text-finance-received",
  },
  error: {
    icon: <AlertCircle className="size-[18px]" strokeWidth={2} aria-hidden />,
    accent: "text-destructive",
  },
  warning: {
    icon: <AlertTriangle className="size-[18px]" strokeWidth={2} aria-hidden />,
    accent: "text-finance-outstanding",
  },
  info: {
    icon: <Info className="size-[18px]" strokeWidth={2} aria-hidden />,
    accent: "text-primary",
  },
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const items = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);

  return (
    <>
      {children}
      {typeof document !== "undefined"
        ? createPortal(
            <div
              aria-live="polite"
              aria-atomic="false"
              className="pointer-events-none fixed right-3 bottom-3 z-[200] flex w-[min(360px,calc(100vw-1.5rem))] flex-col gap-2 sm:right-5 sm:bottom-5"
            >
              {items.map((item) => {
                const style = VARIANT_STYLE[item.variant];
                return (
                  <div
                    key={item.id}
                    role={item.variant === "error" ? "alert" : "status"}
                    className="pointer-events-auto flex animate-console-toast-in items-start gap-2.5 rounded-xl border border-border bg-card px-3.5 py-3 text-card-foreground shadow-pop"
                  >
                    <span className={cn("mt-0.5 shrink-0", style.accent)}>
                      {style.icon}
                    </span>
                    <div className="min-w-0 flex-1">
                      {item.title !== undefined ? (
                        <p className="text-sm font-semibold text-foreground">
                          {item.title}
                        </p>
                      ) : null}
                      <p
                        className={cn(
                          "text-sm leading-relaxed text-muted-foreground",
                          item.title === undefined && "text-foreground",
                        )}
                      >
                        {item.description}
                      </p>
                    </div>
                    <button
                      type="button"
                      aria-label="Đóng thông báo"
                      onClick={() => dismissToast(item.id)}
                      className="-mt-1 -mr-1 inline-flex size-7 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <X className="size-4" strokeWidth={1.9} aria-hidden />
                    </button>
                  </div>
                );
              })}
            </div>,
            document.body,
          )
        : null}
    </>
  );
}

export function useToast(): { toast: typeof toast } {
  return { toast };
}
