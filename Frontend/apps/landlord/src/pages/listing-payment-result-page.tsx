import { Button } from "@repo/ui";
import { getApiErrorMessage } from "@repo/api-client";
import type { ListingPaymentResult } from "@repo/api-client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  CheckCircle2,
  Clock3,
  Loader2,
  RefreshCw,
  XCircle,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { listingApi } from "../lib/listing-api";

type ResultTone = "success" | "pending" | "failed";

const MAX_POLL_ATTEMPTS = 10;
const POLL_INTERVAL_MS = 3000;

const RESULT_META: Record<
  ResultTone,
  {
    icon: typeof CheckCircle2;
    iconClass: string;
    title: string;
    description: string;
  }
> = {
  success: {
    icon: CheckCircle2,
    iconClass: "bg-status-green-bg text-status-green-fg",
    title: "Thanh toán thành công",
    description:
      "Tin của bạn đã được thanh toán. Tin VIP sẽ hiển thị ngay, tin thường chờ kiểm duyệt trước khi hiển thị.",
  },
  pending: {
    icon: Clock3,
    iconClass: "bg-status-yellow-bg text-status-yellow-fg",
    title: "Đang xác nhận thanh toán",
    description:
      "Cổng thanh toán chưa xác nhận giao dịch hoặc hệ thống đang cập nhật. Trang sẽ tự động kiểm tra lại. Nếu đã bị trừ tiền, vui lòng không thanh toán lại.",
  },
  failed: {
    icon: XCircle,
    iconClass: "bg-status-red-bg text-status-red-fg",
    title: "Thanh toán không thành công",
    description:
      "Giao dịch chưa hoàn tất hoặc đã bị hủy. Bạn có thể thử thanh toán lại từ trang tin đăng.",
  },
};

const isPendingStatus = (status: string | null | undefined): boolean =>
  status === "pending";

const hasFinalFailedStatus = (status: string | null | undefined): boolean =>
  status === "failed" || status === "canceled" || status === "expired";

export function ListingPaymentResultPage() {
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();
  const vnpayQuery = (() => {
    const query: Record<string, string> = {};
    searchParams.forEach((value, key) => {
      if (key.startsWith("vnp_") && value !== "") {
        query[key] = value;
      }
    });
    return query;
  })();

  const hasQuery = Object.keys(vnpayQuery).length > 0;
  const [pollAttempt, setPollAttempt] = useState(0);
  const queryKey = [
    "landlord",
    "listing",
    "vnpay-return",
    ...Object.entries(vnpayQuery)
      .sort(([left], [right]) => left.localeCompare(right))
      .flat(),
  ];

  const resultQuery = useQuery<ListingPaymentResult>({
    queryKey,
    queryFn: () => listingApi.verifyVnpayReturn(vnpayQuery),
    enabled: hasQuery,
    staleTime: 0,
    retry: 1,
    refetchOnWindowFocus: false,
  });

  const result = resultQuery.data;
  const { refetch: refetchResult } = resultQuery;
  const success = result?.valid === true && result.success === true;
  const responseCode = vnpayQuery.vnp_ResponseCode;
  const gatewayReportedFailure =
    responseCode !== undefined && responseCode !== "00";
  const canPoll =
    hasQuery &&
    result?.valid === true &&
    isPendingStatus(result.status) &&
    !gatewayReportedFailure &&
    pollAttempt < MAX_POLL_ATTEMPTS;

  useEffect(() => {
    if (!success) return;

    void queryClient.invalidateQueries({
      queryKey: ["landlord", "listings"],
    });
    void queryClient.invalidateQueries({
      queryKey: ["landlord", "listing"],
    });
    void queryClient.invalidateQueries({
      queryKey: ["landlord", "listing-packages"],
    });
  }, [queryClient, success]);

  useEffect(() => {
    if (!canPoll) return;

    const timer = window.setTimeout(() => {
      setPollAttempt((attempt) => attempt + 1);
      void refetchResult();
    }, POLL_INTERVAL_MS);

    return () => window.clearTimeout(timer);
  }, [canPoll, pollAttempt, refetchResult]);

  const handleRetry = () => {
    setPollAttempt(0);
    void refetchResult();
  };

  let tone: ResultTone = "failed";
  if (result?.valid === true) {
    if (result.success) {
      tone = "success";
    } else if (gatewayReportedFailure) {
      tone = "failed";
    } else if (isPendingStatus(result.status)) {
      tone = "pending";
    } else if (!hasFinalFailedStatus(result.status) && responseCode === "00") {
      tone = "pending";
    } else {
      tone = "failed";
    }
  }

  const loading = hasQuery && resultQuery.isPending && result === undefined;
  const failedToLoad = resultQuery.isError && result === undefined;
  const meta = RESULT_META[tone];
  const Icon = meta.icon;

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4 py-12 sm:px-6">
      <section className="w-full max-w-xl rounded-2xl border border-border bg-surface-raised p-7 text-center shadow-card">
        {!hasQuery ? (
          <>
            <span className="mx-auto inline-flex size-14 items-center justify-center rounded-full bg-destructive/10 text-destructive">
              <AlertTriangle className="size-7" aria-hidden />
            </span>
            <h1 className="mt-4 text-xl font-extrabold text-foreground">
              Không tìm thấy giao dịch
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Đường dẫn không chứa thông tin thanh toán VNPay. Vui lòng kiểm tra
              lại trạng thái tin đăng trong mục Tin đăng.
            </p>
            <ResultActions />
          </>
        ) : loading ? (
          <div className="flex flex-col items-center gap-3 py-6 text-sm text-muted-foreground">
            <Loader2 className="size-8 animate-spin" aria-hidden />
            Đang xác minh kết quả thanh toán…
          </div>
        ) : failedToLoad ? (
          <>
            <span className="mx-auto inline-flex size-14 items-center justify-center rounded-full bg-destructive/10 text-destructive">
              <AlertTriangle className="size-7" aria-hidden />
            </span>
            <h1 className="mt-4 text-xl font-extrabold text-foreground">
              Không thể kiểm tra giao dịch
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              {getApiErrorMessage(
                resultQuery.error,
                "Không thể xác minh kết quả thanh toán. Vui lòng thử lại.",
              )}
            </p>
            <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
              <Button
                variant="outline"
                size="md"
                loading={resultQuery.isFetching}
                onClick={handleRetry}
                leftIcon={
                  resultQuery.isFetching ? undefined : (
                    <RefreshCw
                      className="size-4"
                      strokeWidth={1.9}
                      aria-hidden
                    />
                  )
                }
              >
                Thử lại
              </Button>
              <Link
                to="/listings"
                className="inline-flex h-10 items-center justify-center rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover"
              >
                Về Tin đăng
              </Link>
            </div>
          </>
        ) : result?.valid !== true ? (
          <>
            <span className="mx-auto inline-flex size-14 items-center justify-center rounded-full bg-destructive/10 text-destructive">
              <AlertTriangle className="size-7" aria-hidden />
            </span>
            <h1 className="mt-4 text-xl font-extrabold text-foreground">
              Không thể xác minh giao dịch
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Chữ ký thanh toán không hợp lệ hoặc đã bị thay đổi. Vui lòng kiểm
              tra lại trạng thái tin đăng trong mục Tin đăng.
            </p>
            <ResultActions />
          </>
        ) : (
          <>
            <span
              className={`mx-auto inline-flex size-14 items-center justify-center rounded-full ${meta.iconClass}`}
            >
              <Icon className="size-7" aria-hidden />
            </span>
            <h1 className="mt-4 text-xl font-extrabold text-foreground">
              {result.orderCode === null && !result.success
                ? "Không tìm thấy giao dịch"
                : meta.title}
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              {result.orderCode === null && !result.success
                ? "Hệ thống không tìm thấy đơn thanh toán tương ứng. Vui lòng kiểm tra lại trong mục Tin đăng."
                : meta.description}
            </p>

            {tone === "failed" && responseCode !== undefined ? (
              <p className="mt-2 text-xs text-muted-foreground">
                Mã phản hồi VNPay:{" "}
                <span className="font-medium text-foreground">
                  {responseCode}
                </span>
              </p>
            ) : null}

            {result.orderCode !== null ? (
              <p className="mt-4 text-xs text-muted-foreground">
                Mã đơn:{" "}
                <span className="font-medium text-foreground">
                  {result.orderCode}
                </span>
              </p>
            ) : null}

            {tone === "pending" ? (
              <p className="mt-3 text-xs text-muted-foreground" role="status">
                Hệ thống đang tự động kiểm tra lại kết quả thanh toán…
              </p>
            ) : null}

            <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
              {tone === "pending" || result.orderCode === null ? (
                <Button
                  variant="outline"
                  size="md"
                  loading={resultQuery.isFetching}
                  onClick={handleRetry}
                  leftIcon={
                    resultQuery.isFetching ? undefined : (
                      <RefreshCw
                        className="size-4"
                        strokeWidth={1.9}
                        aria-hidden
                      />
                    )
                  }
                >
                  Kiểm tra lại
                </Button>
              ) : null}
              <Link
                to="/listings"
                className="inline-flex h-10 items-center justify-center rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover"
              >
                Về Tin đăng
              </Link>
              <Link
                to="/dashboard"
                className="inline-flex h-10 items-center justify-center rounded-lg border border-border px-4 text-sm font-medium text-foreground transition-colors hover:border-primary/40"
              >
                Về trang tổng quan
              </Link>
            </div>
          </>
        )}
      </section>
    </main>
  );
}

function ResultActions() {
  return (
    <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
      <Link
        to="/listings"
        className="inline-flex h-10 items-center justify-center rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover"
      >
        Về Tin đăng
      </Link>
      <Link
        to="/dashboard"
        className="inline-flex h-10 items-center justify-center rounded-lg border border-border px-4 text-sm font-medium text-foreground transition-colors hover:border-primary/40"
      >
        Về trang tổng quan
      </Link>
    </div>
  );
}
