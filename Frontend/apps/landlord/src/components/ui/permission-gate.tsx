import type { ReactNode } from "react";
import { usePermissions } from "../../hooks/use-permissions";

export interface PermissionGateProps {
  code?: string;
  codes?: readonly string[];
  mode?: "all" | "any";
  fallback?: ReactNode;
  loadingFallback?: ReactNode;
  children: ReactNode;
}

export function PermissionGate({
  code,
  codes,
  mode = "all",
  fallback = null,
  loadingFallback = null,
  children,
}: PermissionGateProps) {
  const { hasAny, hasAll, isLoading } = usePermissions();
  const required = codes ?? (code === undefined ? [] : [code]);

  if (required.length === 0) return <>{children}</>;
  if (isLoading) return <>{loadingFallback}</>;

  const allowed = mode === "any" ? hasAny(required) : hasAll(required);
  return <>{allowed ? children : fallback}</>;
}

export const Can = PermissionGate;

