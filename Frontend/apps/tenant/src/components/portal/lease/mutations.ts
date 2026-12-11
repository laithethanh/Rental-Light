"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { CreatePaymentInput, CreateRentalRequestInput } from "@repo/api-client";
import { depositApi, paymentApi, rentalRequestApi } from "@/lib/api-domains";
import { leaseQueryKeys } from "./queries";

const invalidateRentalRequests = (queryClient: ReturnType<typeof useQueryClient>) =>
  queryClient.invalidateQueries({ queryKey: ["rental-requests"] });

const invalidateDeposits = (queryClient: ReturnType<typeof useQueryClient>) =>
  queryClient.invalidateQueries({ queryKey: ["deposits"] });

export function useCreateRentalRequest() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      roomId,
      input,
    }: {
      roomId: number;
      input: CreateRentalRequestInput;
    }) => rentalRequestApi.create(roomId, input),
    onSuccess: () => invalidateRentalRequests(queryClient),
  });
}

export function useCancelRentalRequest() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (requestId: number) => rentalRequestApi.cancel(requestId),
    onSuccess: () => invalidateRentalRequests(queryClient),
  });
}

export function useCreateDeposit() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      roomId,
      rentalRequestId,
    }: {
      roomId: number;
      rentalRequestId?: number;
    }) =>
      depositApi.createForRoom(
        roomId,
        rentalRequestId === undefined ? {} : { rentalRequestId },
      ),
    onSuccess: () => {
      void invalidateDeposits(queryClient);
      void invalidateRentalRequests(queryClient);
    },
  });
}

export function useCancelDeposit() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (depositId: number) => depositApi.cancel(depositId),
    onSuccess: (deposit) => {
      queryClient.setQueryData(leaseQueryKeys.deposit(deposit.id), deposit);
      void invalidateDeposits(queryClient);
    },
  });
}

export function useCreateDepositPayment() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      input,
      idempotencyKey,
    }: {
      input: CreatePaymentInput;
      idempotencyKey: string;
    }) => paymentApi.create(input, idempotencyKey),
    onSuccess: () => invalidateDeposits(queryClient),
  });
}

export function useCancelPayment() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (paymentId: number) => paymentApi.cancel(paymentId),
    onSuccess: () => invalidateDeposits(queryClient),
  });
}
