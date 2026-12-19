import type { ReactNode } from "react";
import { usePermissions } from "./use-permissions";

export interface CanProps {
  code?: string;
  codes?: readonly string[];
  anyOf?: readonly string[];
  allOf?: readonly string[];
  mode?: "all" | "any";
  fallback?: ReactNode;
  loadingFallback?: ReactNode;
  children: ReactNode;
}

export function Can({
  code,
  codes,
  anyOf,
  allOf,
  mode = "all",
  fallback = null,
  loadingFallback = null,
  children,
}: CanProps) {
  const { has, hasAny, hasAll, isLoading } = usePermissions();
  const checks: boolean[] = [];

  if (code !== undefined) checks.push(has(code));
  if (codes !== undefined && codes.length > 0) {
    checks.push(mode === "any" ? hasAny(codes) : hasAll(codes));
  }
  if (anyOf !== undefined && anyOf.length > 0) checks.push(hasAny(anyOf));
  if (allOf !== undefined && allOf.length > 0) checks.push(hasAll(allOf));

  if (checks.length === 0) return <>{children}</>;
  if (isLoading) return <>{loadingFallback}</>;

  return <>{checks.every(Boolean) ? children : fallback}</>;
}
