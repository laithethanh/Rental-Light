"use client";

import { useState } from "react";
import Link from "next/link";
import type { OwnReview } from "@repo/types";
import {
  Button,
  Modal,
  Pagination,
  ReviewCard,
} from "@repo/ui";
import { getApiErrorMessage } from "@repo/api-client";
import { RefreshCw, Star } from "lucide-react";
import { EmptyState } from "@/components/data/empty-state";
import { SkeletonCard } from "@/components/data/skeleton-card";
import { Alert } from "@/components/feedback/alert";
import { PageHeader } from "@/components/layout/page-header";
import { Button as TenantButton } from "@/components/ui/button";
import { ReviewForm } from "./review-form";
import { useUpdateReview } from "./mutations";
import { useMyReviews } from "./queries";

const PAGE_SIZE = 10;
const EDIT_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

const canEditReview = (review: OwnReview): boolean =>
  Date.now() - new Date(review.createdAt).getTime() <= EDIT_WINDOW_MS;

export function ReviewsPage() {
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<OwnReview | null>(null);
  const query = useMyReviews(page, PAGE_SIZE);
  const updateMutation = useUpdateReview();

  const items = query.data?.data ?? [];
  const pagination = query.data?.pagination ?? null;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Đánh giá của tôi"
        description="Xem lại các đánh giá bạn đã gửi cho chỗ ở. Bạn có thể chỉnh sửa trong vòng 7 ngày kể từ khi gửi."
      />

      {query.isPending ? (
        <div className="space-y-3" aria-hidden>
          {Array.from({ length: 3 }).map((_, index) => (
            <SkeletonCard key={index} variant="row" />
          ))}
        </div>
      ) : query.isError ? (
        <Alert variant="destructive" title="Không tải được đánh giá">
          <p>{getApiErrorMessage(query.error)}</p>
          <TenantButton
            variant="outline"
            size="sm"
            className="mt-3"
            onClick={() => {
              void query.refetch();
            }}
          >
            <RefreshCw className="size-3.5" aria-hidden />
            Thử lại
          </TenantButton>
        </Alert>
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Star className="size-6" aria-hidden />}
          title="Bạn chưa có đánh giá nào"
          description="Sau khi hợp đồng kết thúc, bạn có thể đánh giá chỗ ở tại trang chi tiết hợp đồng."
          action={
            <TenantButton
              nativeButton={false}
              render={<Link href="/tai-khoan/hop-dong" />}
            >
              Xem hợp đồng của tôi
            </TenantButton>
          }
        />
      ) : (
        <>
          <ul className="space-y-3">
            {items.map((review) => (
              <li key={review.id}>
                <ReviewCard
                  authorName="Bạn"
                  rating={review.rating}
                  comment={review.comment}
                  createdAt={review.createdAt}
                  landlordReply={review.landlordReply}
                  repliedAt={review.repliedAt}
                  status={review.status}
                  actions={
                    <>
                      {review.house !== null ? (
                        <TenantButton
                          variant="outline"
                          size="sm"
                          nativeButton={false}
                          render={
                            <Link
                              href={`/tai-khoan/hop-dong?houseId=${review.house.id}`}
                            />
                          }
                        >
                          {review.house.name}
                        </TenantButton>
                      ) : null}
                      {canEditReview(review) ? (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setEditing(review)}
                        >
                          Chỉnh sửa
                        </Button>
                      ) : (
                        <span className="text-xs text-muted-foreground">
                          Đã quá hạn chỉnh sửa 7 ngày
                        </span>
                      )}
                    </>
                  }
                />
              </li>
            ))}
          </ul>

          {pagination !== null ? (
            <Pagination
              page={page}
              limit={PAGE_SIZE}
              total={pagination.total}
              totalPages={pagination.totalPages}
              onPageChange={setPage}
              itemLabel="đánh giá"
            />
          ) : null}
        </>
      )}

      <Modal
        open={editing !== null}
        onOpenChange={(open) => {
          if (!open) setEditing(null);
        }}
        title="Chỉnh sửa đánh giá"
        description={
          editing?.house !== null && editing?.house !== undefined
            ? editing.house.name
            : undefined
        }
        size="md"
      >
        {editing !== null ? (
          <ReviewForm
            initialRating={editing.rating}
            initialComment={editing.comment}
            submitLabel="Lưu thay đổi"
            pending={updateMutation.isPending}
            onCancel={() => setEditing(null)}
            onSubmit={(input) => {
              updateMutation.mutate(
                { reviewId: editing.id, input },
                { onSuccess: () => setEditing(null) },
              );
            }}
          />
        ) : null}
      </Modal>
    </div>
  );
}
