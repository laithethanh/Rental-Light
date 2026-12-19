import { ApiError } from "@repo/api-client";
import { PERMISSION_CODES, type AdminReview } from "@repo/types";
import {
  Button,
  DataTable,
  DateTimeText,
  EmptyState,
  ErrorState,
  FilterBar,
  ForbiddenState,
  IconButton,
  PageHeader,
  Pagination,
  SearchInput,
  Select,
  StatusBadge,
  Tabs,
  TextField,
  cn,
  type DataTableColumn,
  type TabItem,
} from "@repo/ui";
import { usePermissions } from "@repo/ui/vite";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import {
  ChevronDown,
  ChevronRight,
  Eye,
  EyeOff,
  MessageSquareQuote,
  Star,
} from "lucide-react";
import {
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
} from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ReviewModerationDialog } from "../components/reviews/review-moderation-dialog";
import { adminKeys } from "../lib/query-keys";
import {
  DEFAULT_REVIEW_TAB,
  REVIEW_EMPTY_COPY,
  REVIEW_NO_MATCH_COPY,
  REVIEW_PAGE_SIZE,
  REVIEW_RATING_OPTIONS,
  REVIEW_SEARCH_MAX_LENGTH,
  REVIEW_TABS,
  parseReviewRating,
  parseReviewTab,
  type ReviewTab,
} from "../lib/review-labels";
import type { ReviewModerationStatus } from "../lib/review-mutations";
import { supportApi } from "../lib/support-api";

const DESTRUCTIVE_OUTLINE_CLASS =
  "border-destructive/40 text-destructive hover:border-destructive/60 hover:bg-destructive/10 hover:text-destructive focus-visible:ring-destructive/30";

const HOUSE_ID_PATTERN = /^[1-9]\d*$/;

const parsePage = (value: string | null): number => {
  if (value === null) return 1;

  const parsed = Number.parseInt(value, 10);

  return Number.isFinite(parsed) && parsed >= 1 ? parsed : 1;
};

const parsePositiveInt = (value: string | null): number | undefined => {
  if (value === null || !HOUSE_ID_PATTERN.test(value)) return undefined;

  const parsed = Number(value);

  return Number.isSafeInteger(parsed) ? parsed : undefined;
};

const parseIdInput = (
  raw: string,
): { value: number | undefined; error: string | null } => {
  const trimmed = raw.trim();

  if (trimmed === "") return { value: undefined, error: null };
  if (!HOUSE_ID_PATTERN.test(trimmed)) {
    return { value: undefined, error: "ID phải là số nguyên dương." };
  }

  const parsed = Number(trimmed);

  return Number.isSafeInteger(parsed)
    ? { value: parsed, error: null }
    : { value: undefined, error: "ID phải là số nguyên dương." };
};

const stopRowActivation = (event: ReactMouseEvent<HTMLElement>) => {
  event.stopPropagation();
};

const stopRowActivationOnKey = (event: ReactKeyboardEvent<HTMLElement>) => {
  if (event.key === "Enter" || event.key === " ") {
    event.stopPropagation();
  }
};

interface ReviewHouseIdFilterProps {
  value: number | undefined;
  onCommit: (value: number | undefined) => void;
}

function ReviewHouseIdFilter({ value, onCommit }: ReviewHouseIdFilterProps) {
  const [draft, setDraft] = useState(value === undefined ? "" : String(value));
  const [error, setError] = useState<string | null>(null);

  const commit = () => {
    const parsed = parseIdInput(draft);

    if (parsed.error !== null) {
      setError(parsed.error);
      return;
    }

    setError(null);
    onCommit(parsed.value);
  };

  return (
    <div className="w-full sm:w-40">
      <TextField
        id="review-filter-house-id"
        type="number"
        min={1}
        step={1}
        inputMode="numeric"
        aria-label="Lọc theo ID nhà"
        placeholder="ID nhà"
        value={draft}
        error={error ?? undefined}
        onChange={(event) => {
          setDraft(event.target.value);
          if (error !== null) setError(null);
        }}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            event.currentTarget.blur();
          }
        }}
        className="h-9 w-full text-sm"
      />
      {error !== null ? (
        <p
          id="review-filter-house-id-error"
          role="alert"
          className="mt-1 text-xs font-medium text-destructive"
        >
          {error}
        </p>
      ) : null}
    </div>
  );
}

interface ModerationDialogState {
  reviewId: number;
  targetStatus: ReviewModerationStatus;
}

function ReviewStars({ rating }: { rating: number }) {
  const normalized = Math.min(5, Math.max(0, Math.round(rating)));

  return (
    <span className="inline-flex items-center gap-1.5">
      <span
        role="img"
        aria-label={`${normalized} trên 5`}
        className="inline-flex items-center gap-0.5"
      >
        {Array.from({ length: 5 }).map((_, index) => (
          <Star
            key={index}
            aria-hidden
            strokeWidth={1.8}
            className={cn(
              "size-3.5",
              index < normalized
                ? "fill-amber-400 text-amber-400"
                : "fill-transparent text-muted-foreground/40",
            )}
          />
        ))}
      </span>
      <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
        {normalized}/5
      </span>
    </span>
  );
}

export function AdminReviewsPage() {
  const permissions = usePermissions();
  const [searchParams, setSearchParams] = useSearchParams();
  const [expandedIds, setExpandedIds] = useState<ReadonlySet<number>>(
    () => new Set(),
  );
  const [dialogState, setDialogState] =
    useState<ModerationDialogState | null>(null);
  const [moderationForbidden, setModerationForbidden] = useState(false);

  const q = searchParams.get("q") ?? "";
  const status = parseReviewTab(searchParams.get("status"));
  const houseId = parsePositiveInt(searchParams.get("houseId"));
  const rating = parseReviewRating(searchParams.get("rating"));
  const page = parsePage(searchParams.get("page"));
  const searchTerm = q.trim().slice(0, REVIEW_SEARCH_MAX_LENGTH);

  const canViewUsers = permissions.has(PERMISSION_CODES.ACCOUNTS_VIEW);
  const canReviewHouses = permissions.has(PERMISSION_CODES.HOUSE_REVIEW);

  const writeParams = (next: {
    q: string;
    status: ReviewTab;
    houseId: number | undefined;
    rating: number | undefined;
    page: number;
  }) => {
    const params = new URLSearchParams();
    const nextQ = next.q.trim().slice(0, REVIEW_SEARCH_MAX_LENGTH);

    if (next.status !== DEFAULT_REVIEW_TAB) params.set("status", next.status);
    if (next.houseId !== undefined) {
      params.set("houseId", String(next.houseId));
    }
    if (next.rating !== undefined) params.set("rating", String(next.rating));
    if (nextQ !== "") params.set("q", nextQ);
    if (next.page > 1) params.set("page", String(next.page));

    setSearchParams(params, { replace: true });
  };

  const currentParams = { q, status, houseId, rating };

  const queryParams = {
    page,
    limit: REVIEW_PAGE_SIZE,
    status: status === "all" ? undefined : status,
    houseId,
    rating,
    search: searchTerm === "" ? undefined : searchTerm,
  };

  const query = useQuery({
    queryKey: adminKeys.reviews(queryParams),
    queryFn: () => supportApi.listReviews(queryParams),
    placeholderData: keepPreviousData,
  });

  const items = query.data?.data ?? [];
  const pagination = query.data?.pagination ?? null;

  const hasFilterCriteria =
    searchTerm !== "" || houseId !== undefined || rating !== undefined;
  const hasActiveFilters =
    hasFilterCriteria || status !== DEFAULT_REVIEW_TAB;

  const clearFilters = () => {
    writeParams({
      q: "",
      status: DEFAULT_REVIEW_TAB,
      houseId: undefined,
      rating: undefined,
      page: 1,
    });
  };

  const handleSearchChange = (value: string) => {
    if (value.trim().slice(0, REVIEW_SEARCH_MAX_LENGTH) === searchTerm) return;

    writeParams({
      ...currentParams,
      q: value.slice(0, REVIEW_SEARCH_MAX_LENGTH),
      page: 1,
    });
  };

  const handleHouseIdCommit = (nextHouseId: number | undefined) => {
    if (nextHouseId === houseId) return;

    writeParams({ ...currentParams, houseId: nextHouseId, page: 1 });
  };

  const handleRatingChange = (value: string) => {
    const nextRating = parseReviewRating(value === "" ? null : value);

    if (nextRating === rating) return;

    writeParams({ ...currentParams, rating: nextRating, page: 1 });
  };

  const handleStatusChange = (value: string) => {
    const nextStatus = parseReviewTab(value);

    if (nextStatus === status) return;

    writeParams({ ...currentParams, status: nextStatus, page: 1 });
  };

  const handlePageChange = (nextPage: number) => {
    writeParams({ ...currentParams, page: Math.max(1, nextPage) });
  };

  const toggleExpanded = (reviewId: number) => {
    setExpandedIds((current) => {
      const next = new Set(current);

      if (next.has(reviewId)) {
        next.delete(reviewId);
      } else {
        next.add(reviewId);
      }

      return next;
    });
  };

  const columns: DataTableColumn<AdminReview>[] = [
    {
      key: "id",
      header: "ID",
      width: "76px",
      cell: (review) => (
        <span className="font-mono text-xs font-medium text-foreground">
          #{review.id}
        </span>
      ),
    },
    {
      key: "reviewer",
      header: "Người đánh giá",
      width: "184px",
      cell: (review) => {
        const fullName = review.user?.fullName.trim() ?? "";
        const userId = review.user?.id ?? review.userId;
        const hasName = fullName !== "";
        const label = hasName ? fullName : `#${userId}`;

        return (
          <div className="min-w-0 max-w-[180px] space-y-0.5">
            {canViewUsers ? (
              <Link
                to={`/users/${userId}`}
                aria-label={`Xem người dùng ${label}`}
                title={label}
                onClick={stopRowActivation}
                onKeyDown={stopRowActivationOnKey}
                className="block truncate rounded-sm font-medium text-foreground hover:text-primary hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                {label}
              </Link>
            ) : (
              <p
                className="truncate font-medium text-foreground"
                title={label}
              >
                {label}
              </p>
            )}
            {hasName ? (
              <p className="font-mono text-[11px] text-muted-foreground">
                #{userId}
              </p>
            ) : null}
          </div>
        );
      },
    },
    {
      key: "house",
      header: "Nhà",
      width: "204px",
      cell: (review) => {
        const houseName = review.house?.name.trim() ?? "";
        const houseIdValue = review.house?.id ?? review.houseId;
        const hasName = houseName !== "";
        const label = hasName ? houseName : `#${houseIdValue}`;

        return (
          <div className="min-w-0 max-w-[200px] space-y-0.5">
            {canReviewHouses ? (
              <Link
                to={`/houses/${houseIdValue}`}
                aria-label={`Xem nhà ${label}`}
                title={label}
                onClick={stopRowActivation}
                onKeyDown={stopRowActivationOnKey}
                className="block truncate rounded-sm font-medium text-foreground hover:text-primary hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                {label}
              </Link>
            ) : (
              <p
                className="truncate font-medium text-foreground"
                title={label}
              >
                {label}
              </p>
            )}
            {hasName ? (
              <p className="font-mono text-[11px] text-muted-foreground">
                #{houseIdValue}
              </p>
            ) : null}
          </div>
        );
      },
    },
    {
      key: "rating",
      header: "Sao",
      width: "136px",
      cell: (review) => <ReviewStars rating={review.rating} />,
    },
    {
      key: "comment",
      header: "Nội dung",
      cell: (review) => {
        const comment = review.comment?.trim() ?? "";

        if (comment === "") {
          return <span className="text-xs text-muted-foreground">—</span>;
        }

        return (
          <p
            className="line-clamp-2 max-w-[360px] text-sm leading-relaxed break-words whitespace-pre-line text-foreground"
            title={comment}
          >
            {comment}
          </p>
        );
      },
    },
    {
      key: "status",
      header: "Trạng thái",
      width: "128px",
      cell: (review) => (
        <StatusBadge domain="review" status={review.status} />
      ),
    },
    {
      key: "createdAt",
      header: "Tạo lúc",
      width: "112px",
      cell: (review) => (
        <DateTimeText
          value={review.createdAt}
          mode="date"
          className="text-xs text-muted-foreground"
        />
      ),
    },
    {
      key: "expand",
      header: <span className="sr-only">Mở rộng</span>,
      width: "48px",
      align: "right",
      cell: (review) => {
        const expanded = expandedIds.has(review.id);

        return (
          <IconButton
            size="sm"
            variant="ghost"
            label={
              expanded
                ? `Thu gọn đánh giá #${review.id}`
                : `Mở rộng đánh giá #${review.id}`
            }
            aria-expanded={expanded}
            icon={
              expanded ? (
                <ChevronDown aria-hidden />
              ) : (
                <ChevronRight aria-hidden />
              )
            }
            onClick={(event) => {
              event.stopPropagation();
              toggleExpanded(review.id);
            }}
            onKeyDown={stopRowActivationOnKey}
            className="ml-auto"
          />
        );
      },
    },
  ];

  const renderExpandedRow = (review: AdminReview) => {
    const comment = review.comment?.trim() ?? "";
    const reply = review.landlordReply?.trim() ?? "";
    const isVisible = review.status === "visible";

    return (
      <div className="space-y-4">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-muted-foreground">
            Nội dung đánh giá
          </p>
          {comment !== "" ? (
            <p className="max-w-3xl text-sm leading-relaxed break-words whitespace-pre-line text-foreground">
              {comment}
            </p>
          ) : (
            <p className="text-sm text-muted-foreground">
              Người thuê không để lại nội dung.
            </p>
          )}
        </div>

        {reply !== "" ? (
          <blockquote className="max-w-3xl rounded-r-lg border-l-2 border-admin-accent bg-card/80 px-3.5 py-2.5">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                <MessageSquareQuote
                  className="size-3.5 text-admin-accent-strong"
                  strokeWidth={1.9}
                  aria-hidden
                />
                Phản hồi của chủ trọ
              </span>
              {review.repliedAt !== null ? (
                <span className="inline-flex items-center gap-1">
                  <span aria-hidden>·</span>
                  <DateTimeText value={review.repliedAt} />
                </span>
              ) : null}
            </div>
            <p className="mt-1.5 text-sm leading-relaxed break-words whitespace-pre-line text-foreground">
              {reply}
            </p>
          </blockquote>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/70 pt-3">
          <dl className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-muted-foreground">
            <div className="flex items-center gap-1.5">
              <dt>Hợp đồng</dt>
              <dd className="font-mono text-foreground">
                {review.contractId !== null ? `#${review.contractId}` : "—"}
              </dd>
            </div>
            <div className="flex items-center gap-1.5">
              <dt>Cập nhật lúc</dt>
              <dd className="text-foreground">
                <DateTimeText value={review.updatedAt} />
              </dd>
            </div>
          </dl>
          <Button
            variant={isVisible ? "outline" : "primary"}
            size="sm"
            className={isVisible ? DESTRUCTIVE_OUTLINE_CLASS : undefined}
            leftIcon={isVisible ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
            onClick={(event) => {
              event.stopPropagation();
              setDialogState({
                reviewId: review.id,
                targetStatus: isVisible ? "hidden" : "visible",
              });
            }}
            onKeyDown={stopRowActivationOnKey}
          >
            {isVisible ? "Ẩn đánh giá" : "Hiện lại"}
          </Button>
        </div>
      </div>
    );
  };

  const tabs: TabItem[] = REVIEW_TABS.map((tab) => ({
    value: tab.value,
    label: tab.label,
    count:
      tab.value === status && pagination !== null && !query.isError
        ? pagination.total
        : undefined,
  }));

  const emptyCopy = hasFilterCriteria
    ? REVIEW_NO_MATCH_COPY
    : REVIEW_EMPTY_COPY[status];

  const isForbiddenError =
    query.isError &&
    query.error instanceof ApiError &&
    query.error.status === 403;
  const isForbidden = isForbiddenError || moderationForbidden;

  return (
    <div>
      <PageHeader
        title="Đánh giá"
        description="Kiểm duyệt đánh giá của người thuê."
      />

      {isForbidden ? (
        <ForbiddenState permission={PERMISSION_CODES.REVIEW_MODERATE} />
      ) : (
        <>
          <Tabs
            variant="underline"
            ariaLabel="Lọc đánh giá theo trạng thái"
            items={tabs}
            value={status}
            onValueChange={handleStatusChange}
            className="mb-3"
          />

          <FilterBar
            onReset={hasActiveFilters ? clearFilters : undefined}
            resetLabel="Xoá bộ lọc"
          >
            <SearchInput
              value={q}
              onChange={handleSearchChange}
              placeholder="Nội dung hoặc phản hồi…"
              ariaLabel="Tìm đánh giá theo nội dung hoặc phản hồi"
              debounceMs={300}
              className="sm:ml-auto"
            />
            <ReviewHouseIdFilter
              key={houseId === undefined ? "house:" : `house:${houseId}`}
              value={houseId}
              onCommit={handleHouseIdCommit}
            />
            <Select
              aria-label="Lọc theo số sao"
              value={rating === undefined ? "" : String(rating)}
              onChange={(event) => handleRatingChange(event.target.value)}
              className="h-9 w-full shrink-0 text-sm sm:w-36"
            >
              <option value="">Tất cả mức sao</option>
              {REVIEW_RATING_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          </FilterBar>

          {query.isError ? (
            <ErrorState
              error={query.error}
              onRetry={() => void query.refetch()}
            />
          ) : (
            <>
              <DataTable
                columns={columns}
                rows={items}
                rowKey={(review) => review.id}
                loading={query.isPending}
                skeletonRows={8}
                onRowClick={(review) => toggleExpanded(review.id)}
                isRowExpanded={(review) => expandedIds.has(review.id)}
                renderExpandedRow={renderExpandedRow}
                ariaLabel="Danh sách đánh giá"
                empty={
                  <EmptyState
                    icon={<Star className="size-5" strokeWidth={1.8} />}
                    title={emptyCopy.title}
                    description={emptyCopy.description}
                    action={
                      hasFilterCriteria ? (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={clearFilters}
                        >
                          Xoá bộ lọc
                        </Button>
                      ) : status !== DEFAULT_REVIEW_TAB ? (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            writeParams({
                              ...currentParams,
                              status: DEFAULT_REVIEW_TAB,
                              page: 1,
                            })
                          }
                        >
                          Xem tất cả
                        </Button>
                      ) : undefined
                    }
                  />
                }
              />

              {pagination !== null && pagination.total > 0 ? (
                <Pagination
                  className="mt-4"
                  page={pagination.page}
                  limit={pagination.limit}
                  total={pagination.total}
                  totalPages={pagination.totalPages}
                  onPageChange={handlePageChange}
                  itemLabel="đánh giá"
                />
              ) : null}
            </>
          )}

          {dialogState !== null ? (
            <ReviewModerationDialog
              open
              onOpenChange={(open) => {
                if (!open) setDialogState(null);
              }}
              reviewId={dialogState.reviewId}
              targetStatus={dialogState.targetStatus}
              onForbidden={() => {
                setDialogState(null);
                setModerationForbidden(true);
              }}
            />
          ) : null}
        </>
      )}
    </div>
  );
}
