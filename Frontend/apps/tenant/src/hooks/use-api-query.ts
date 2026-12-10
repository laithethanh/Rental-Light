"use client";

import {
  useMutation,
  useQuery,
  type QueryKey,
  type UseMutationOptions,
  type UseQueryOptions,
} from "@tanstack/react-query";

export type ApiQueryOptions<TData> = Omit<
  UseQueryOptions<TData, Error, TData, QueryKey>,
  "queryKey" | "queryFn"
>;

export function useApiQuery<TData>(
  key: QueryKey,
  fn: () => Promise<TData>,
  options?: ApiQueryOptions<TData>,
) {
  return useQuery<TData, Error, TData, QueryKey>({
    queryKey: key,
    queryFn: fn,
    ...options,
  });
}

export type ApiMutationOptions<TData, TVariables> = Omit<
  UseMutationOptions<TData, Error, TVariables>,
  "mutationFn"
>;

export function useApiMutation<TData, TVariables = void>(
  fn: (variables: TVariables) => Promise<TData>,
  options?: ApiMutationOptions<TData, TVariables>,
) {
  return useMutation<TData, Error, TVariables>({
    mutationFn: fn,
    ...options,
  });
}
