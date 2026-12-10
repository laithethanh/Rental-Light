"use client";

import { useInfiniteQuery } from "@tanstack/react-query";
import { publicApi } from "@/lib/api-domains";
import {
  searchQueryKey,
  toApiQuery,
  type SearchFilters,
} from "@/lib/search-filters";

export function useHouseSearch(filters: SearchFilters) {
  return useInfiniteQuery({
    queryKey: searchQueryKey(filters),
    queryFn: ({ pageParam }) => {
      const query = toApiQuery(filters);

      if (pageParam !== null) {
        query.cursor = pageParam;
      }

      return publicApi.searchHouses(query);
    },
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => lastPage.nextCursor,
  });
}
