import type { LandlordSubscription } from "@repo/types";
import { useLandlordSubscriptions } from "./use-landlord-subscriptions";

export interface UseHouseWritableResult {
  subscription: LandlordSubscription | undefined;
  locked: boolean;
  warning: boolean;
  isLoading: boolean;
  isError: boolean;
}

export function useHouseWritable(
  houseId: number | null,
): UseHouseWritableResult {
  const { subscriptions, isLoading, isError } = useLandlordSubscriptions({
    enabled: houseId !== null,
  });

  const subscription =
    houseId === null
      ? undefined
      : subscriptions.find((item) => item.houseId === houseId);

  return {
    subscription,
    locked: subscription?.status === "locked",
    warning: subscription?.status === "warning",
    isLoading,
    isError,
  };
}
