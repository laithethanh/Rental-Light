import type { MeterReading, Room, Service } from "@repo/types";
import { useQueries, useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { landlordBillsApi } from "../lib/billing-api";
import { contractApi } from "../lib/lease-api";
import { landlordPropertyApi } from "../lib/landlord-property-api";
import { queryKeys } from "../lib/query-keys";

const PAGE_SIZE = 100;

export function useHouseRooms(houseId: number | null) {
  return useQuery({
    queryKey: queryKeys.houseRoomList(houseId ?? 0, {
      page: 1,
      limit: PAGE_SIZE,
    }),
    queryFn: () =>
      landlordPropertyApi.listRooms(houseId as number, {
        page: 1,
        limit: PAGE_SIZE,
      }),
    enabled: houseId !== null && houseId > 0,
    staleTime: 30_000,
  });
}

export function useAvailableHouseRooms(houseId: number | null) {
  const queryKey = queryKeys.houseRoomList(houseId ?? 0, {
    page: 1,
    limit: PAGE_SIZE,
    status: "available",
  });

  return useQuery({
    queryKey,
    queryFn: async (): Promise<Room[]> => {
      const rooms: Room[] = [];
      let page = 1;
      while (true) {
        const response = await landlordPropertyApi.listRooms(houseId as number, {
          page,
          limit: PAGE_SIZE,
          status: "available",
        });
        rooms.push(
          ...response.data.filter((room) => room.status === "available"),
        );
        const totalPages = response.pagination?.totalPages ?? 1;
        if (page >= totalPages || response.data.length === 0) {
          break;
        }
        page += 1;
      }
      return rooms;
    },
    enabled: houseId !== null && houseId > 0,
    staleTime: 30_000,
  });
}

export function useHouseServices(houseId: number | null) {
  return useQuery({
    queryKey: queryKeys.houseServiceList(houseId ?? 0, {
      page: 1,
      limit: PAGE_SIZE,
    }),
    queryFn: () =>
      landlordPropertyApi.listServices(houseId as number, {
        page: 1,
        limit: PAGE_SIZE,
      }),
    enabled: houseId !== null && houseId > 0,
    staleTime: 30_000,
  });
}

export interface MeterReadingRowState {
  roomNumber: string;
  roomId: number;
  reading: MeterReading | null;
}

export function useHouseReadings(
  houseId: number | null,
  month: number,
  year: number,
  enabled = true,
) {
  return useQuery({
    queryKey: queryKeys.houseMeterReadings(houseId ?? 0, { month, year }),
    queryFn: () =>
      landlordBillsApi.listHouseReadings(houseId as number, { month, year }),
    enabled: enabled && houseId !== null && houseId > 0,
    staleTime: 15_000,
  });
}

export function useRoomServiceAssignments(roomIds: readonly number[]) {
  const queries = useQueries({
    queries: roomIds.map((roomId) => ({
      queryKey: queryKeys.roomServices(roomId),
      queryFn: () => landlordPropertyApi.listRoomServices(roomId),
      staleTime: 60_000,
    })),
  });

  return useMemo(() => {
    const map = new Map<number, Set<number>>();

    roomIds.forEach((roomId, index) => {
      const services = queries[index]?.data ?? [];
      map.set(roomId, new Set(services.map((assignment) => assignment.serviceId)));
    });

    const errorQuery = queries.find((query) => query.isError);

    return {
      map,
      isLoading: queries.some((query) => query.isLoading),
      isError: errorQuery !== undefined,
      isFetching: queries.some((query) => query.isFetching),
      error: errorQuery?.error ?? null,
      refetch: () => {
        for (const query of queries) {
          if (query.isError) void query.refetch();
        }
      },
    };
  }, [roomIds, queries]);
}

export function useHouseMeterServices(houseId: number | null) {
  const servicesQuery = useHouseServices(houseId);

  const meterServices = useMemo<Service[]>(
    () =>
      (servicesQuery.data?.data ?? []).filter(
        (service) => service.calcType === "meter",
      ),
    [servicesQuery.data],
  );

  return { ...servicesQuery, meterServices };
}

export function useHouseBillingContracts(houseId: number | null) {
  return useQuery({
    queryKey: queryKeys.contractList({ houseId: houseId ?? 0, billing: true }),
    queryFn: () =>
      contractApi.listMine({
        houseId: houseId as number,
        page: 1,
        limit: PAGE_SIZE,
      }),
    enabled: houseId !== null && houseId > 0,
    staleTime: 30_000,
  });
}
