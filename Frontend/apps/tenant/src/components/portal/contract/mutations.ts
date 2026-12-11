"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { handoverApi } from "@/lib/api-domains";
import { contractQueryKeys } from "./queries";

export function useSignHandover(contractId: number) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (handoverId: number) => handoverApi.sign(handoverId),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: contractQueryKeys.detail(contractId),
      });
      void queryClient.invalidateQueries({ queryKey: ["overview"] });
    },
  });
}
