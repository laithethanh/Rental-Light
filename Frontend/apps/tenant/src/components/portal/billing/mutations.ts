"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { CreatePaymentInput } from "@repo/api-client";
import { paymentApi } from "@/lib/api-domains";

const invalidateBilling = (
  queryClient: ReturnType<typeof useQueryClient>,
): void => {
  void queryClient.invalidateQueries({ queryKey: ["bills"] });
  void queryClient.invalidateQueries({ queryKey: ["payments"] });
  void queryClient.invalidateQueries({ queryKey: ["deposits"] });
};

export function useCreatePayment() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      input,
      idempotencyKey,
    }: {
      input: CreatePaymentInput;
      idempotencyKey: string;
    }) => paymentApi.create(input, idempotencyKey),
    onSuccess: () => invalidateBilling(queryClient),
  });
}

export function useCancelPayment() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (paymentId: number) => paymentApi.cancel(paymentId),
    onSuccess: () => invalidateBilling(queryClient),
  });
}
