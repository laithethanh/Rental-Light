import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { LandlordSubscription } from "@repo/types";
import { usePermissions } from "./use-permissions";
import { PERMISSION_CODES } from "../lib/permissions";
import { queryKeys } from "../lib/query-keys";
import { subscriptionApi } from "../lib/subscription-api";

export interface UseHouseSubscriptionResult {
  subscription: LandlordSubscription | undefined;
  locked: boolean;
  isLoading: boolean;
  isError: boolean;
}

export function useHouseSubscription(
  houseId: number | null,
  enabled = true,
): UseHouseSubscriptionResult {
  const permissions = usePermissions();
  const queryClient = useQueryClient();
  const canView = permissions.has(PERMISSION_CODES.SUBSCRIPTION_VIEW);

  const query = useQuery({
    queryKey:
      houseId === null
        ? queryKeys.houseSubscription(0)
        : queryKeys.houseSubscription(houseId),
    queryFn: () => subscriptionApi.getMine(houseId as number),
    enabled: enabled && houseId !== null && canView,
    staleTime: 60_000,
    retry: false,
    refetchOnWindowFocus: true,
    placeholderData: () => {
      if (houseId === null) return undefined;
      const list = queryClient.getQueryData<LandlordSubscription[]>(
        queryKeys.subscriptions(),
      );
      return list?.find((item) => item.houseId === houseId);
    },
  });

  return {
    subscription: query.data,
    locked: query.data?.status === "locked",
    isLoading: canView && query.isLoading,
    isError: query.isError,
  };
}
