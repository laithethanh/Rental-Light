import {
  PERMISSION_CODES,
  type HouseReview,
} from "@repo/types";
import {
  Button,
  EmptyState,
  Modal,
  Pagination,
  RatingStars,
  ReportDialog,
  ReviewCard,
  Textarea,
  toast,
} from "@repo/ui";
import { usePermissions } from "@repo/ui/vite";
import { ShieldAlert, Star } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useParams } from "react-router-dom";
import { PageHeader } from "../components/ui/page-header";
import { ErrorBlock, LoadingBlock } from "../components/ui/states";
import {
  useCreateReport,
  useHouseReviews,
  useReplyReview,
} from "../hooks/use-community";
import { useHouseContext } from "../lib/house-context";

const PAGE_SIZE = 10;

export function ReviewsPage() {
  const params = useParams();
  const { houses, selectedHouseId, selectedHouse } = useHouseContext();
  const permissions = usePermissions();

  const routeHouseId = Number(params.houseId);
  const isHouseScoped = Number.isInteger(routeHouseId) && routeHouseId > 0;
  const houseId = isHouseScoped ? routeHouseId : selectedHouseId;

  if (!permissions.isLoading && !permissions.has(PERMISSION_CODES.REVIEW_REPLY)) {
    return (
      <div className="space-y-5">
        <PageHeader
          title="Đánh giá"
          breadcrumbs={[
            { label: "Nhà trọ", to: "/houses" },
            { label: "Đánh giá" },
          ]}
        />
        <EmptyState
          icon={<ShieldAlert className="size-5" strokeWidth={1.8} aria-hidden />}
          title="Không có quyền truy cập"
          description="Tài khoản của bạn không có quyền xem đánh giá."
        />
      </div>
    );
  }

  if (houseId === null) {
    return (
      <div className="space-y-5">
        <PageHeader title="Đánh giá" />
        <EmptyState
          icon={<Star className="size-5" strokeWidth={1.8} aria-hidden />}
          title="Chưa chọn nhà"
          description="Chọn một nhà trọ để xem đánh giá của người thuê."
        />
      </div>
    );
  }

  const houseName =
    selectedHouse !== null && selectedHouse.id === houseId
      ? selectedHouse.name
      : houses.find((house) => house.id === houseId)?.name ?? "Nhà trọ";

  return <ReviewsContent houseId={houseId} houseName={houseName} />;
}

function ReviewsContent({
  houseId,
  houseName,
}: {
  houseId: number;
  houseName: string;
}) {
  const [page, setPage] = useState(1);
  const [replyTarget, setReplyTarget] = useState<HouseReview | null>(null);
  const [replyMessage, setReplyMessage] = useState("");
  const [reportTarget, setReportTarget] = useState<HouseReview | null>(null);

  const query = useHouseReviews(houseId, page);
  const replyMutation = useReplyReview(houseId);
  const reportMutation = useCreateReport();

  const rows = query.data?.data ?? [];
  const summary = query.data?.summary ?? { averageRating: 0, reviewCount: 0 };
  const pagination = query.data?.pagination ?? null;

  const openReply = (review: HouseReview) => {
    setReplyTarget(review);
    setReplyMessage("");
  };

  const handleReply = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (replyTarget === null) return;
    const message = replyMessage.trim();
    if (message === "") {
      toast.error("Vui lòng nhập nội dung phản hồi.");
      return;
    }
    replyMutation.mutate(
      { reviewId: replyTarget.id, message },
      { onSuccess: () => setReplyTarget(null) },
    );
  };

  return (
    <div className="space-y-5">
      <PageHeader
        breadcrumbs={[
          { label: "Nhà trọ", to: "/houses" },
          { label: houseName, to: `/houses/${houseId}` },
          { label: "Đánh giá" },
        ]}
        title="Đánh giá"
        description={`Đánh giá của người thuê dành cho ${houseName}. Phản hồi công khai để xây dựng uy tín.`}
      />

      <div className="flex flex-wrap items-center gap-4 rounded-xl border border-border bg-card p-4">
        <div className="flex items-baseline gap-2">
          <span className="text-3xl font-bold text-foreground tabular-nums">
            {summary.averageRating.toFixed(1)}
          </span>
          <span className="text-sm text-muted-foreground">/ 5</span>
        </div>
        <div className="space-y-1">
          <RatingStars value={summary.averageRating} size="md" />
          <p className="text-xs text-muted-foreground">
            {summary.reviewCount} đánh giá công khai
          </p>
        </div>
      </div>

      {query.isError ? (
        <ErrorBlock
          error={query.error}
          title="Không tải được danh sách đánh giá"
          onRetry={() => void query.refetch()}
          retrying={query.isFetching}
        />
      ) : query.isLoading ? (
        <LoadingBlock variant="list" rows={4} />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={<Star className="size-5" strokeWidth={1.8} aria-hidden />}
          title="Chưa có đánh giá"
          description="Đánh giá của người thuê sau khi kết thúc hợp đồng sẽ xuất hiện tại đây."
        />
      ) : (
        <>
          <div className="space-y-3">
            {rows.map((review) => (
              <ReviewCard
                key={review.id}
                authorName={review.user?.fullName ?? null}
                rating={review.rating}
                comment={review.comment}
                createdAt={review.createdAt}
                landlordReply={review.landlordReply}
                repliedAt={review.repliedAt}
                status={review.status}
                actions={
                  <>
                    {review.landlordReply === null ? (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => openReply(review)}
                      >
                        Phản hồi
                      </Button>
                    ) : null}
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setReportTarget(review)}
                    >
                      Báo cáo
                    </Button>
                  </>
                }
              />
            ))}
          </div>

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
        open={replyTarget !== null}
        onOpenChange={(open) => {
          if (!open) setReplyTarget(null);
        }}
        title="Phản hồi đánh giá"
        description="Phản hồi của bạn sẽ hiển thị công khai cùng đánh giá."
        size="md"
      >
        <form onSubmit={handleReply} className="space-y-4">
          <Textarea
            label="Nội dung phản hồi"
            value={replyMessage}
            onChange={(event) => setReplyMessage(event.target.value)}
            placeholder="Cảm ơn bạn đã chia sẻ trải nghiệm..."
            maxLength={1000}
            required
            hint={`${replyMessage.length}/1000 ký tự`}
          />
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button
              variant="outline"
              onClick={() => setReplyTarget(null)}
              disabled={replyMutation.isPending}
            >
              Hủy
            </Button>
            <Button type="submit" loading={replyMutation.isPending}>
              Gửi phản hồi
            </Button>
          </div>
        </form>
      </Modal>

      <ReportDialog
        open={reportTarget !== null}
        onOpenChange={(open) => {
          if (!open) setReportTarget(null);
        }}
        targetType="review"
        targetId={reportTarget?.id ?? 0}
        targetLabel={
          reportTarget !== null
            ? `Đánh giá của ${reportTarget.user?.fullName ?? "người thuê"}`
            : undefined
        }
        pending={reportMutation.isPending}
        onSubmit={(input) => {
          reportMutation.mutate(input, {
            onSuccess: () => setReportTarget(null),
          });
        }}
      />
    </div>
  );
}
