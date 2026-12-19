import { fetchMyPermissions } from "@repo/api-client";
import {
  hasAllPermissionCodes,
  hasAnyPermissionCode,
  hasPermissionCode,
  type EffectivePermission,
} from "@repo/types";
import { useQuery } from "@tanstack/react-query";
import { useSession } from "./session-provider";

export interface UsePermissionsResult {
  permissions: EffectivePermission[];
  has: (code: string) => boolean;
  hasAny: (codes: readonly string[]) => boolean;
  hasAll: (codes: readonly string[]) => boolean;
  isLoading: boolean;
  isError: boolean;
  error: unknown;
  refetch: () => void;
}

export function usePermissions(): UsePermissionsResult {
  const session = useSession();
  const userId = session.user?.id ?? null;
  const canLoad = session.status === "authenticated" && userId !== null;

  const query = useQuery({
    queryKey: ["me", "permissions", userId],
    queryFn: () => fetchMyPermissions(session.api),
    enabled: canLoad,
    staleTime: 5 * 60_000,
  });

  const permissions = query.data ?? [];

  return {
    permissions,
    has: (code) => hasPermissionCode(permissions, code),
    hasAny: (codes) => hasAnyPermissionCode(permissions, codes),
    hasAll: (codes) => hasAllPermissionCodes(permissions, codes),
    isLoading: canLoad && query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: () => {
      void query.refetch();
    },
  };
}
