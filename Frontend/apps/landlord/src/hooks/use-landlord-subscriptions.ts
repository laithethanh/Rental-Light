import { useQuery } from "@tanstack/react-query";
import type { LandlordSubscription } from "@repo/types";
import { usePermissions } from "./use-permissions";
import { PERMISSION_CODES } from "../lib/permissions";
import { queryKeys } from "../lib/query-keys";
import { subscriptionApi } from "../lib/subscription-api";

export interface UseLandlordSubscriptionsOptions {
  enabled?: boolean;
}

export interface UseLandlordSubscriptionsResult {
  subscriptions: LandlordSubscription[];
  lockedSubscriptions: LandlordSubscription[];
  warningSubscriptions: LandlordSubscription[];
  canView: boolean;
  isPermissionLoading: boolean;
  isLoading: boolean;
  isFetching: boolean;
  isError: boolean;
  error: unknown;
  refetch: () => void;
}

export function useLandlordSubscriptions(
  options: UseLandlordSubscriptionsOptions = {},
): UseLandlordSubscriptionsResult {
  const permissions = usePermissions();
  const canView = permissions.has(PERMISSION_CODES.SUBSCRIPTION_VIEW);
  const enabled = (options.enabled ?? true) && canView;

  const query = useQuery({
    queryKey: queryKeys.subscriptions(),
    queryFn: () => subscriptionApi.listMine(),
    enabled,
    staleTime: 60_000,
    refetchOnWindowFocus: true,
  });

  const subscriptions = query.data ?? [];
  const lockedSubscriptions = subscriptions.filter(
    (subscription) => subscription.status === "locked",
  );
  const warningSubscriptions = subscriptions.filter(
    (subscription) => subscription.status === "warning",
  );

  return {
    subscriptions,
    lockedSubscriptions,
    warningSubscriptions,
    canView,
    isPermissionLoading: permissions.isLoading,
    isLoading: enabled && query.isLoading,
    isFetching: query.isFetching,
    isError: query.isError,
    error: query.error,
    refetch: () => {
      void query.refetch();
    },
  };
}
