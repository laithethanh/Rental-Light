"use client";

import { useState } from "react";
import Link from "next/link";
import type { PublicReview, ReportTargetType, ReviewSummary } from "@repo/types";
import { Button, ReportDialog, ReviewCard } from "@repo/ui";
import { Flag, Star } from "lucide-react";
import { cn } from "@repo/ui";
import { useCreateReport } from "./mutations";

export interface PublicReviewsSectionProps {
  slug: string;
  listingId: number;
  listingTitle: string;
  items: PublicReview[];
  summary: ReviewSummary;
  page: number;
  totalPages: number;
}

function pageHref(slug: string, page: number): string {
  return `/tin/${slug}?page=${page}#danh-gia`;
}

export function PublicReviewsSection({
  slug,
  listingId,
  listingTitle,
  items,
  summary,
  page,
  totalPages,
}: PublicReviewsSectionProps) {
  const reportMutation = useCreateReport();
  const [reportTarget, setReportTarget] = useState<{
    type: ReportTargetType;
    id: number;
    label: string;
  } | null>(null);

  return (
    <section
      id="danh-gia"
      aria-labelledby="public-reviews-title"
      className="mt-8 scroll-mt-24"
    >
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="public-reviews-title" className="text-lg font-bold text-foreground">
            Đánh giá chỗ ở
          </h2>
          {summary.reviewCount > 0 ? (
            <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
              <Star
                className="size-4 fill-[var(--accent-price)] text-[var(--accent-price)]"
                aria-hidden
              />
              <span className="font-semibold text-foreground">
                {summary.averageRating.toFixed(1)}/5
              </span>
              <span>· {summary.reviewCount} đánh giá</span>
            </p>
          ) : (
            <p className="mt-1 text-sm text-muted-foreground">
              Chưa có đánh giá cho chỗ ở này.
            </p>
          )}
        </div>
        <Button
          variant="ghost"
          size="sm"
          onClick={() =>
            setReportTarget({
              type: "listing",
              id: listingId,
              label: listingTitle,
            })
          }
        >
          <Flag className="size-3.5" aria-hidden />
          Báo cáo tin đăng
        </Button>
      </div>

      {items.length > 0 ? (
        <>
          <ul className="mt-4 space-y-3">
            {items.map((review) => (
              <li key={review.id}>
                <ReviewCard
                  authorName={review.user?.fullName ?? "Người thuê ẩn danh"}
                  rating={review.rating}
                  comment={review.comment}
                  createdAt={review.createdAt}
                  landlordReply={review.landlordReply}
                  repliedAt={review.repliedAt}
                  actions={
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        setReportTarget({
                          type: "review",
                          id: review.id,
                          label: review.user?.fullName ?? "đánh giá này",
                        })
                      }
                    >
                      <Flag className="size-3.5" aria-hidden />
                      Báo cáo
                    </Button>
                  }
                />
              </li>
            ))}
          </ul>

          {totalPages > 1 ? (
            <nav
              aria-label="Phân trang đánh giá"
              className="mt-6 flex flex-wrap items-center justify-center gap-2"
            >
              <Link
                aria-disabled={page <= 1}
                href={pageHref(slug, Math.max(1, page - 1))}
                className={cn(
                  "rounded-lg border border-border px-3 py-2 text-sm",
                  page <= 1
                    ? "pointer-events-none opacity-40"
                    : "hover:border-primary/40",
                )}
              >
                Trước
              </Link>
              <span className="px-2 text-sm text-muted-foreground">
                Trang {page}/{totalPages}
              </span>
              <Link
                aria-disabled={page >= totalPages}
                href={pageHref(slug, Math.min(totalPages, page + 1))}
                className={cn(
                  "rounded-lg border border-border px-3 py-2 text-sm",
                  page >= totalPages
                    ? "pointer-events-none opacity-40"
                    : "hover:border-primary/40",
                )}
              >
                Sau
              </Link>
            </nav>
          ) : null}
        </>
      ) : null}

      <ReportDialog
        open={reportTarget !== null}
        onOpenChange={(open) => {
          if (!open) setReportTarget(null);
        }}
        targetType={reportTarget?.type ?? "listing"}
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
