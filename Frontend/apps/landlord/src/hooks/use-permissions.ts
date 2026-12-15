import { useQuery } from "@tanstack/react-query";
import { useSession } from "@repo/ui/vite";
import { api } from "../lib/api";
import {
  fetchMyPermissions,
  type EffectivePermission,
} from "../lib/landlord-api";
import {
  hasAllPermissionCodes,
  hasAnyPermissionCode,
  hasPermissionCode,
} from "../lib/permissions";
import { queryKeys } from "../lib/query-keys";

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
    queryKey: queryKeys.permissions(userId),
    queryFn: () => fetchMyPermissions(api),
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
