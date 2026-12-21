import { useQuery } from "@tanstack/react-query";
import { useSession } from "@repo/ui/vite";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { api } from "./api";
import { fetchLandlordHouses, type House } from "./landlord-api";
import { queryKeys } from "./query-keys";

export const HOUSE_STORAGE_KEY = "landlord-house-id";

const HOUSE_ROUTE_PATTERN = /^\/houses\/(\d+)(\/.*)?$/;

export const parseHouseIdFromPath = (pathname: string): number | null => {
  const match = HOUSE_ROUTE_PATTERN.exec(pathname);
  if (match === null) return null;
  const id = Number(match[1]);
  return Number.isInteger(id) && id > 0 ? id : null;
};

const readStoredHouseId = (): number | null => {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(HOUSE_STORAGE_KEY);
    if (raw === null) return null;
    const value = Number(raw);
    return Number.isInteger(value) && value > 0 ? value : null;
  } catch {
    return null;
  }
};

const writeStoredHouseId = (houseId: number | null): void => {
  if (typeof window === "undefined") return;
  try {
    if (houseId === null) {
      window.localStorage.removeItem(HOUSE_STORAGE_KEY);
    } else {
      window.localStorage.setItem(HOUSE_STORAGE_KEY, String(houseId));
    }
  } catch {
    // Storage can be blocked (private mode); selection still works in memory.
  }
};

export interface HouseContextValue {
  houses: House[];
  selectedHouseId: number | null;
  selectedHouse: House | null;
  selectHouse: (houseId: number) => void;
  isLoading: boolean;
  isFetching: boolean;
  isError: boolean;
  error: unknown;
  refetch: () => void;
}

const HouseContext = createContext<HouseContextValue | null>(null);

export function HouseProvider({ children }: { children: ReactNode }) {
  const session = useSession();
  const location = useLocation();
  const navigate = useNavigate();
  const [selectedHouseId, setSelectedHouseId] = useState<number | null>(null);

  const enabled = session.status === "authenticated" && session.user !== null;

  const query = useQuery({
    queryKey: queryKeys.houses(),
    queryFn: () => fetchLandlordHouses(api),
    enabled,
    staleTime: 60_000,
    gcTime: 0,
  });

  const houses = useMemo(() => query.data ?? [], [query.data]);
  const routeHouseId = parseHouseIdFromPath(location.pathname);

  useEffect(() => {
    if (!enabled || query.isLoading || query.isError) return;

    const validIds = new Set(houses.map((house) => house.id));
    const storedId = readStoredHouseId();

    const candidates: Array<number | null> = [
      routeHouseId,
      selectedHouseId,
      storedId,
      houses.length === 1 && houses[0] !== undefined ? houses[0].id : null,
    ];

    const resolved =
      candidates.find((candidate): candidate is number => {
        return candidate !== null && validIds.has(candidate);
      }) ?? null;

    if (resolved !== selectedHouseId) {
      setSelectedHouseId(resolved);
    }

    if (resolved !== storedId) {
      writeStoredHouseId(resolved);
    }
    // selectedHouseId intentionally omitted: the effect should react to
    // route/query changes and converge selection, not re-run on every set.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, houses, query.isLoading, query.isError, routeHouseId]);

  const selectHouse = useCallback(
    (houseId: number) => {
      if (!houses.some((house) => house.id === houseId)) return;

      setSelectedHouseId(houseId);
      writeStoredHouseId(houseId);

      const match = HOUSE_ROUTE_PATTERN.exec(location.pathname);
      if (match !== null) {
        const rest = match[2] ?? "";
        navigate(`/houses/${houseId}${rest}`, { replace: true });
      } else if (location.pathname === "/dashboard") {
        navigate(`/houses/${houseId}`);
      }
    },
    [houses, location.pathname, navigate],
  );

  const selectedHouse =
    houses.find((house) => house.id === selectedHouseId) ?? null;

  const { refetch: refetchHouses } = query;
  const refetch = useCallback(() => {
    void refetchHouses();
  }, [refetchHouses]);

  const value = useMemo<HouseContextValue>(
    () => ({
      houses,
      selectedHouseId,
      selectedHouse,
      selectHouse,
      isLoading: query.isLoading,
      isFetching: query.isFetching,
      isError: query.isError,
      error: query.error,
      refetch,
    }),
    [
      houses,
      selectedHouseId,
      selectedHouse,
      selectHouse,
      query.isLoading,
      query.isFetching,
      query.isError,
      query.error,
      refetch,
    ],
  );

  return <HouseContext.Provider value={value}>{children}</HouseContext.Provider>;
}

export function useHouseContext(): HouseContextValue {
  const context = useContext(HouseContext);
  if (context === null) {
    throw new Error("useHouseContext must be used within HouseProvider");
  }
  return context;
}

export function useOptionalHouseContext(): HouseContextValue | null {
  return useContext(HouseContext);
}

