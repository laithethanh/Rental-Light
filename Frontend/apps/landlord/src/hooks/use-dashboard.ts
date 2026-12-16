import {
  useQueries,
  useQuery,
  useQueryClient,
  type UseQueryResult,
} from "@tanstack/react-query";
import { useSession } from "@repo/ui/vite";
import type { House, LandlordSubscription } from "@repo/types";
import { useCallback, useMemo } from "react";
import {
  buildDashboardAggregate,
  DASHBOARD_HOUSE_LIMIT,
  fetchHouseSnapshot,
  type DashboardAggregate,
  type HouseSnapshot,
} from "../lib/dashboard";
import { useHouseContext } from "../lib/house-context";
import {
  isHouseScopedKey,
  queryKeys,
} from "../lib/query-keys";
import { subscriptionApi } from "../lib/subscription-api";
import { useUnreadNotificationCount } from "./use-notifications";

const DASHBOARD_STAGGER_MS = 90;

const staggerDelay = (index: number): Promise<void> =>
  index === 0
    ? Promise.resolve()
    : new Promise((resolve) =>
        window.setTimeout(resolve, index * DASHBOARD_STAGGER_MS),
      );

export interface UseDashboardResult {
  houses: House[];
  trackedHouses: House[];
  selectedHouse: House | null;
  selectedHouseId: number | null;
  snapshots: HouseSnapshot[];
  snapshotQueries: UseQueryResult<HouseSnapshot>[];
  aggregate: DashboardAggregate;
  subscriptions: LandlordSubscription[];
  subscriptionsError: unknown;
  housesError: unknown;
  unreadCount: number;
  isInitialLoading: boolean;
  snapshotsLoading: boolean;
  subscriptionsLoading: boolean;
  isFetching: boolean;
  refetchAll: () => void;
}

export function useDashboardData() {
  const session = useSession();
  const enabled = session.status === "authenticated" && session.user !== null;
  const userId = session.user?.id ?? null;
  const queryClient = useQueryClient();

  const {
    houses,
    selectedHouse,
    selectedHouseId,
    isLoading: housesLoading,
    isFetching: housesFetching,
    isError: housesIsError,
    error: housesQueryError,
  } = useHouseContext();

  const trackedHouses = useMemo(() => {
    const limited = houses.slice(0, DASHBOARD_HOUSE_LIMIT);
    if (
      selectedHouseId === null ||
      limited.some((house) => house.id === selectedHouseId)
    ) {
      return limited;
    }

    const selected = houses.find((house) => house.id === selectedHouseId);
    return selected === undefined
      ? limited
      : [selected, ...houses.slice(0, DASHBOARD_HOUSE_LIMIT - 1)];
  }, [houses, selectedHouseId]);

  const snapshotQueries: UseQueryResult<HouseSnapshot>[] = useQueries({
    queries: trackedHouses.map((house, index) => ({
      queryKey: queryKeys.houseDashboard(house.id),
      queryFn: async () => {
        await staggerDelay(index);
        return fetchHouseSnapshot(house);
      },
      staleTime: 60_000,
      enabled,
    })),
  });

  const subscriptionsQuery = useQuery({
    queryKey: queryKeys.subscriptions(),
    queryFn: () => subscriptionApi.listMine(),
    enabled,
    staleTime: 60_000,
  });

  const {
    unreadCount,
    refetch: refetchUnreadNotifications,
  } = useUnreadNotificationCount();

  const snapshots = useMemo(
    () =>
      snapshotQueries
        .map((query) => query.data)
        .filter((snapshot): snapshot is HouseSnapshot => snapshot !== undefined),
    [snapshotQueries],
  );

  const subscriptions = useMemo(
    () => subscriptionsQuery.data ?? [],
    [subscriptionsQuery.data],
  );

  const aggregate = useMemo(
    () => buildDashboardAggregate(snapshots, subscriptions, houses),
    [snapshots, subscriptions, houses],
  );

  const snapshotsLoading =
    enabled &&
    trackedHouses.length > 0 &&
    snapshotQueries.some((query) => query.isPending);

  const isInitialLoading = housesLoading;

  const isFetching =
    housesFetching ||
    subscriptionsQuery.isFetching ||
    snapshotQueries.some((query) => query.isFetching);

  const refetchAll = useCallback(() => {
    void queryClient.invalidateQueries({
      predicate: (query) => isHouseScopedKey(query.queryKey),
    });
    void queryClient.invalidateQueries({
      queryKey: queryKeys.subscriptions(),
    });
    void queryClient.invalidateQueries({
      queryKey: queryKeys.notifications(userId),
    });
    refetchUnreadNotifications();
  }, [queryClient, refetchUnreadNotifications, userId]);

  return {
    houses,
    trackedHouses,
    selectedHouse,
    selectedHouseId,
    snapshots,
    snapshotQueries,
    aggregate,
    subscriptions,
    subscriptionsError: subscriptionsQuery.error,
    housesError: housesIsError ? housesQueryError : null,
    unreadCount,
    isInitialLoading,
    snapshotsLoading,
    subscriptionsLoading: subscriptionsQuery.isPending,
    isFetching,
    refetchAll,
  } satisfies UseDashboardResult;
}
