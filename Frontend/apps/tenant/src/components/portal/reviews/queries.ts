"use client";

import { useQuery } from "@tanstack/react-query";
import { supportApi } from "@/lib/api-domains";

export const reviewQueryKeys = {
  mine: (page: number, limit: number) =>
    ["reviews", "mine", { page, limit }] as const,
  mineLookup: () => ["reviews", "mine", "lookup"] as const,
};

export function useMyReviews(page = 1, limit = 10) {
  return useQuery({
    queryKey: reviewQueryKeys.mine(page, limit),
    queryFn: () => supportApi.listMyReviews({ page, limit }),
    placeholderData: (previous) => previous,
    staleTime: 15_000,
  });
}

export function useMyReviewsLookup(enabled = true) {
  return useQuery({
    queryKey: reviewQueryKeys.mineLookup(),
    queryFn: () => supportApi.listMyReviews({ page: 1, limit: 100 }),
    enabled,
    staleTime: 15_000,
  });
}
