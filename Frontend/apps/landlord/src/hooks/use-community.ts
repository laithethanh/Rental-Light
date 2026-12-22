import type { CreateReportInput, ReportTargetType } from "@repo/types";
import { toast } from "@repo/ui";
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { landlordSupportApi } from "../lib/community-api";
import { getErrorMessage } from "../lib/errors";
import { queryKeys } from "../lib/query-keys";

const PAGE_SIZE = 10;

export function useHouseReviews(houseId: number | null, page: number) {
  return useQuery({
    queryKey: queryKeys.houseReviews(houseId ?? 0, {
      page,
      limit: PAGE_SIZE,
    }),
    queryFn: () =>
      landlordSupportApi.listHouseReviews(houseId as number, {
        page,
        limit: PAGE_SIZE,
      }),
    enabled: houseId !== null && houseId > 0,
    placeholderData: keepPreviousData,
    staleTime: 15_000,
  });
}

export function useReplyReview(houseId: number | null) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      reviewId,
      message,
    }: {
      reviewId: number;
      message: string;
    }) => landlordSupportApi.replyReview(reviewId, message),
    onSuccess: async () => {
      toast.success("Đã gửi phản hồi đánh giá.");
      await queryClient.invalidateQueries({
        queryKey: ["landlord", "house", houseId ?? 0, "reviews"],
      });
    },
    onError: (error) => {
      toast.error(
        getErrorMessage(error, "Không thể gửi phản hồi. Vui lòng thử lại."),
      );
    },
  });
}

export function useCreateReport() {
  return useMutation({
    mutationFn: (input: CreateReportInput) =>
      landlordSupportApi.createReport(input),
    onSuccess: () => {
      toast.success("Đã gửi báo cáo. Chúng tôi sẽ xem xét sớm nhất.");
    },
    onError: (error) => {
      toast.error(
        getErrorMessage(error, "Không thể gửi báo cáo. Vui lòng thử lại."),
      );
    },
  });
}

export type LandlordReportTarget = {
  type: ReportTargetType;
  id: number;
  label: string;
};
