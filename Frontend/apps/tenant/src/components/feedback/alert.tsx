import { AlertCircle, CheckCircle2, Info, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

type AlertVariant = "info" | "success" | "warning" | "destructive";

const VARIANT_CLASS: Record<AlertVariant, string> = {
  info: "border-status-indigo-fg/20 bg-status-indigo-bg text-status-indigo-fg",
  success: "border-status-green-fg/20 bg-status-green-bg text-status-green-fg",
  warning: "border-status-yellow-fg/20 bg-status-yellow-bg text-status-yellow-fg",
  destructive: "border-status-red-fg/20 bg-status-red-bg text-status-red-fg",
};

const VARIANT_ICON = {
  info: Info,
  success: CheckCircle2,
  warning: TriangleAlert,
  destructive: AlertCircle,
} as const;

interface AlertProps {
  variant?: AlertVariant;
  title?: string;
  children?: ReactNode;
  className?: string;
}

export function Alert({
  variant = "info",
  title,
  children,
  className,
}: AlertProps) {
  const Icon = VARIANT_ICON[variant];

  return (
    <div
      role={variant === "destructive" ? "alert" : "status"}
      className={cn(
        "flex gap-3 rounded-xl border p-3.5 text-sm",
        VARIANT_CLASS[variant],
        className,
      )}
    >
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <div className="min-w-0 space-y-0.5">
        {title !== undefined && <p className="font-semibold">{title}</p>}
        {children !== undefined && <div className="opacity-90">{children}</div>}
      </div>
    </div>
  );
}
