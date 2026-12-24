import { Button } from "@repo/ui";
import { getApiErrorMessage } from "@repo/api-client";
import type {
  SubscriptionPaymentReturnResult,
  SubscriptionPaymentStatus,
} from "@repo/types";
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
import { invalidateSubscriptionQueries } from "../lib/subscription";
import { subscriptionApi } from "../lib/subscription-api";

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
      "Hóa đơn phí quản lý đã được thanh toán và gói quản lý đã được kích hoạt trở lại.",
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
      "Giao dịch chưa hoàn tất hoặc đã bị hủy. Bạn có thể thử thanh toán lại trong mục Gói quản lý.",
  },
};

const isPendingStatus = (
  status: SubscriptionPaymentStatus | null,
): boolean => status === "pending";

const hasFinalStatus = (
  status: SubscriptionPaymentStatus | null,
): boolean => status === "failed" || status === "canceled";

export function SubscriptionPaymentResultPage() {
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
    "subscription",
    "vnpay-return",
    ...Object.entries(vnpayQuery)
      .sort(([left], [right]) => left.localeCompare(right))
      .flat(),
  ];

  const resultQuery = useQuery<SubscriptionPaymentReturnResult>({
    queryKey,
    queryFn: () => subscriptionApi.verifyVnpayReturn(vnpayQuery),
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
    if (success) {
      invalidateSubscriptionQueries(queryClient);
    }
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
    } else if (!hasFinalStatus(result.status) && responseCode === "00") {
      tone = "pending";
    } else {
      tone = "failed";
    }
  }

  const loading = hasQuery && resultQuery.isPending && result === undefined;
  const failedToLoad = resultQuery.isError && result === undefined;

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
              lại trạng thái hóa đơn trong mục Gói quản lý.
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
                to="/subscription"
                className="inline-flex h-10 items-center justify-center rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover"
              >
                Về Gói quản lý
              </Link>
            </div>
          </>
        ) : (
          <SettlementResult
            tone={tone}
            result={result}
            responseCode={responseCode}
            retrying={resultQuery.isFetching}
            onRetry={handleRetry}
          />
        )}
      </section>
    </main>
  );
}

function SettlementResult({
  tone,
  result,
  responseCode,
  retrying,
  onRetry,
}: {
  tone: ResultTone;
  result: SubscriptionPaymentReturnResult | undefined;
  responseCode: string | undefined;
  retrying: boolean;
  onRetry: () => void;
}) {
  const valid = result?.valid === true;
  const meta = valid
    ? RESULT_META[tone]
    : {
        icon: AlertTriangle,
        iconClass: "bg-destructive/10 text-destructive",
        title: "Không thể xác minh giao dịch",
        description:
          "Chữ ký thanh toán không hợp lệ hoặc đã bị thay đổi. Vui lòng kiểm tra lại trạng thái hóa đơn trong mục Gói quản lý.",
      };
  const paymentNotFound =
    valid && result.status === null && !result.success;
  const Icon = meta.icon;

  return (
    <>
      <span
        className={`mx-auto inline-flex size-14 items-center justify-center rounded-full ${meta.iconClass}`}
      >
        <Icon className="size-7" aria-hidden />
      </span>
      <h1 className="mt-4 text-xl font-extrabold text-foreground">
        {paymentNotFound ? "Không tìm thấy giao dịch" : meta.title}
      </h1>
      <p className="mt-2 text-sm text-muted-foreground">
        {paymentNotFound
          ? "Hệ thống không tìm thấy giao dịch thanh toán tương ứng. Vui lòng kiểm tra lại hóa đơn trong mục Gói quản lý."
          : meta.description}
      </p>

      {valid && !paymentNotFound && tone === "failed" && responseCode !== undefined ? (
        <p className="mt-2 text-xs text-muted-foreground">
          Mã phản hồi VNPay: <span className="font-medium text-foreground">{responseCode}</span>
        </p>
      ) : null}

      {result?.paymentCode !== null && result?.paymentCode !== undefined ? (
        <p className="mt-4 text-xs text-muted-foreground">
          Mã giao dịch:{" "}
          <span className="font-medium text-foreground">{result.paymentCode}</span>
        </p>
      ) : null}

      {tone === "pending" && valid ? (
        <p className="mt-3 text-xs text-muted-foreground" role="status">
          Hệ thống đang tự động kiểm tra lại kết quả thanh toán…
        </p>
      ) : null}

      <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
        {valid && (tone === "pending" || paymentNotFound) ? (
          <Button
            variant="outline"
            size="md"
            loading={retrying}
            onClick={onRetry}
            leftIcon={
              retrying ? undefined : (
                <RefreshCw className="size-4" strokeWidth={1.9} aria-hidden />
              )
            }
          >
            Kiểm tra lại
          </Button>
        ) : null}
        <Link
          to="/subscription"
          className="inline-flex h-10 items-center justify-center rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover"
        >
          Về Gói quản lý
        </Link>
        <Link
          to="/dashboard"
          className="inline-flex h-10 items-center justify-center rounded-lg border border-border px-4 text-sm font-medium text-foreground transition-colors hover:border-primary/40"
        >
          Về trang tổng quan
        </Link>
      </div>
    </>
  );
}

function ResultActions() {
  return (
    <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
      <Link
        to="/subscription"
        className="inline-flex h-10 items-center justify-center rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover"
      >
        Về Gói quản lý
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
