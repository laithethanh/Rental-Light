"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { CreateMoveOutRequestInput } from "@repo/api-client";
import { moveOutApi } from "@/lib/api-domains";
import { moveOutQueryKeys } from "./queries";

export function useCreateMoveOutRequest(contractId: number) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateMoveOutRequestInput) =>
      moveOutApi.create(contractId, input),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: moveOutQueryKeys.requests(contractId),
      });
      void queryClient.invalidateQueries({
        queryKey: moveOutQueryKeys.settlement(contractId),
      });
      void queryClient.invalidateQueries({ queryKey: ["overview"] });
    },
  });
}

export function useCancelMoveOutRequest(contractId: number) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (requestId: number) => moveOutApi.cancel(requestId),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: moveOutQueryKeys.requests(contractId),
      });
      void queryClient.invalidateQueries({ queryKey: ["overview"] });
    },
  });
}
