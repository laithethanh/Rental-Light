import { useQuery } from "@tanstack/react-query";
import { useSession } from "@repo/ui/vite";
import { api } from "../lib/api";
import {
  fetchLandlordProfile,
  type LandlordProfileResponse,
} from "../lib/landlord-api";
import { queryKeys } from "../lib/query-keys";

export function useLandlordProfile() {
  const session = useSession();
  const userId = session.user?.id ?? null;
  const enabled = session.status === "authenticated" && userId !== null;

  const query = useQuery<LandlordProfileResponse>({
    queryKey: queryKeys.profile(userId),
    queryFn: () => fetchLandlordProfile(api),
    enabled,
    staleTime: 60_000,
  });

  return {
    ...query,
    profile: query.data?.profile ?? null,
    kycStatus: query.data?.profile?.kycStatus ?? null,
  };
}
