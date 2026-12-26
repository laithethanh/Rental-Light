"use client";

import { useState } from "react";
import type { ContractStatus, ReportTargetType } from "@repo/types";
import { Button, ReportDialog, ReviewCard } from "@repo/ui";
import { Star } from "lucide-react";
import { useCreateReport, useCreateReview, useUpdateReview } from "./mutations";
import { useMyReviewsLookup } from "./queries";
import { ReviewForm } from "./review-form";

const REVIEWABLE_STATUSES: readonly ContractStatus[] = [
  "finished",
  "liquidated",
  "terminated",
];

const EDIT_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

const isWithinEditWindow = (createdAt: string): boolean =>
  Date.now() - new Date(createdAt).getTime() <= EDIT_WINDOW_MS;

export interface ContractReviewSectionProps {
  contractId: number;
  contractStatus: ContractStatus;
  houseId: number;
  houseName: string;
  landlordId: number;
  landlordName: string;
}

export function ContractReviewSection({
  contractId,
  contractStatus,
  houseId,
  houseName,
  landlordId,
  landlordName,
}: ContractReviewSectionProps) {
  const eligible = REVIEWABLE_STATUSES.includes(contractStatus);
  const query = useMyReviewsLookup(eligible);
  const createMutation = useCreateReview();
  const updateMutation = useUpdateReview();
  const reportMutation = useCreateReport();

  const [editing, setEditing] = useState(false);
  const [reportTarget, setReportTarget] = useState<{
    type: ReportTargetType;
    id: number;
    label: string;
  } | null>(null);

  const review = query.data?.data.find(
    (item) => item.contractId === contractId,
  );

  if (!eligible && review === undefined) return null;

  if (query.isLoading && review === undefined) {
    return (
      <section className="rounded-2xl border border-border bg-surface-raised p-4 shadow-card sm:p-5">
        <p className="text-sm text-muted-foreground">Đang tải đánh giá…</p>
      </section>
    );
  }

  const canEdit =
    review !== undefined && isWithinEditWindow(review.createdAt);

  return (
    <section
      aria-labelledby="contract-review-title"
      className="overflow-hidden rounded-2xl border border-border bg-surface-raised shadow-card"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 px-4 py-3.5 sm:px-5">
        <h2
          id="contract-review-title"
          className="text-h3 flex items-center gap-2 font-bold text-foreground"
        >
          <Star className="size-4 text-[var(--accent-price)]" aria-hidden />
          Đánh giá chỗ ở
        </h2>
        {review !== undefined && canEdit && !editing ? (
          <Button
            variant="outline"
            size="sm"
            onClick={() => setEditing(true)}
          >
            Chỉnh sửa
          </Button>
        ) : null}
      </div>

      <div className="space-y-4 px-4 py-4 sm:px-5">
        {review === undefined ? (
          <>
            <p className="text-sm text-muted-foreground">
              Hợp đồng đã kết thúc. Hãy chia sẻ trải nghiệm của bạn về chỗ ở này
              để giúp những người thuê sau.
            </p>
            <ReviewForm
              submitLabel="Gửi đánh giá"
              pending={createMutation.isPending}
              onSubmit={(input) => {
                createMutation.mutate({
                  contractId,
                  rating: input.rating,
                  comment: input.comment,
                });
              }}
            />
          </>
        ) : editing ? (
          <ReviewForm
            initialRating={review.rating}
            initialComment={review.comment}
            submitLabel="Lưu thay đổi"
            pending={updateMutation.isPending}
            onCancel={() => setEditing(false)}
            onSubmit={(input) => {
              updateMutation.mutate(
                { reviewId: review.id, input },
                { onSuccess: () => setEditing(false) },
              );
            }}
          />
        ) : (
          <>
            <ReviewCard
              authorName="Bạn"
              rating={review.rating}
              comment={review.comment}
              createdAt={review.createdAt}
              landlordReply={review.landlordReply}
              repliedAt={review.repliedAt}
            />
            {!canEdit ? (
              <p className="text-xs text-muted-foreground">
                Đã quá thời hạn 7 ngày kể từ khi gửi đánh giá nên không thể chỉnh
                sửa.
              </p>
            ) : null}
          </>
        )}

        <div className="flex flex-wrap items-center gap-2 border-t border-border/70 pt-3">
          <span className="text-xs text-muted-foreground">
            Bạn gặp vấn đề với chỗ ở hoặc chủ trọ?
          </span>
          <Button
            variant="ghost"
            size="sm"
            onClick={() =>
              setReportTarget({
                type: "house",
                id: houseId,
                label: houseName,
              })
            }
          >
            Báo cáo nhà trọ
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() =>
              setReportTarget({
                type: "user",
                id: landlordId,
                label: landlordName,
              })
            }
          >
            Báo cáo chủ trọ
          </Button>
        </div>
      </div>

      <ReportDialog
        open={reportTarget !== null}
        onOpenChange={(open) => {
          if (!open) setReportTarget(null);
        }}
        targetType={reportTarget?.type ?? "house"}
        targetId={reportTarget?.id ?? 0}
        targetLabel={reportTarget?.label}
        pending={reportMutation.isPending}
        onSubmit={(input) => {
          reportMutation.mutate(input, {
            onSuccess: () => setReportTarget(null),
          });
        }}
      />
    </section>
  );
}
