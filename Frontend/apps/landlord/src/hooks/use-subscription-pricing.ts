import { useQuery } from "@tanstack/react-query";
import type { SubscriptionPricing } from "@repo/types";
import { usePermissions } from "./use-permissions";
import { PERMISSION_CODES } from "../lib/permissions";
import { queryKeys } from "../lib/query-keys";
import { subscriptionApi } from "../lib/subscription-api";

export interface UseSubscriptionPricingResult {
  pricing: SubscriptionPricing | undefined;
  isLoading: boolean;
  isError: boolean;
}

export function useSubscriptionPricing(
  enabled = true,
): UseSubscriptionPricingResult {
  const permissions = usePermissions();
  const canView = permissions.has(PERMISSION_CODES.SUBSCRIPTION_VIEW);

  const query = useQuery({
    queryKey: queryKeys.subscriptionPricing(),
    queryFn: () => subscriptionApi.getPricing(),
    enabled: enabled && canView,
    staleTime: 5 * 60_000,
    retry: false,
  });

  return {
    pricing: query.data,
    isLoading: canView && query.isLoading,
    isError: query.isError,
  };
}
