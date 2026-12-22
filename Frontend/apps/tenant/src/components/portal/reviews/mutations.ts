"use client";

import type {
  CreateReportInput,
  CreateReviewInput,
  UpdateReviewInput,
} from "@repo/types";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/components/providers/toast-provider";
import { getApiErrorMessage } from "@/lib/errors";
import { supportApi } from "@/lib/api-domains";

const invalidateReviews = async (
  queryClient: ReturnType<typeof useQueryClient>,
) => {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: ["reviews"] }),
    queryClient.invalidateQueries({ queryKey: ["contracts"] }),
    queryClient.invalidateQueries({ queryKey: ["public", "reviews"] }),
  ]);
};

export function useCreateReview() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: (input: CreateReviewInput) => supportApi.createReview(input),
    onSuccess: async () => {
      toast({ title: "Đã gửi đánh giá.", variant: "success" });
      await invalidateReviews(queryClient);
    },
    onError: (error) => {
      toast({
        title: "Không thể gửi đánh giá",
        description: getApiErrorMessage(error),
        variant: "error",
      });
    },
  });
}

export function useUpdateReview() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: ({
      reviewId,
      input,
    }: {
      reviewId: number;
      input: UpdateReviewInput;
    }) => supportApi.updateReview(reviewId, input),
    onSuccess: async () => {
      toast({ title: "Đã cập nhật đánh giá.", variant: "success" });
      await invalidateReviews(queryClient);
    },
    onError: (error) => {
      toast({
        title: "Không thể cập nhật đánh giá",
        description: getApiErrorMessage(error),
        variant: "error",
      });
    },
  });
}

export function useCreateReport() {
  const { toast } = useToast();

  return useMutation({
    mutationFn: (input: CreateReportInput) => supportApi.createReport(input),
    onSuccess: () => {
      toast({
        title: "Đã gửi báo cáo. Chúng tôi sẽ xem xét sớm nhất.",
        variant: "success",
      });
    },
    onError: (error) => {
      toast({
        title: "Không thể gửi báo cáo",
        description: getApiErrorMessage(error),
        variant: "error",
      });
    },
  });
}
