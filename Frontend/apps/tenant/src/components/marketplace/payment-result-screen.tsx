"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock3,
  Loader2,
  XCircle,
} from "lucide-react";
import { getApiErrorMessage } from "@repo/api-client";
import type { ListingPaymentResult } from "@repo/api-client";
import { listingApi } from "@/lib/api-domains";

type Props = {
  vnpayQuery: Record<string, string>;
};

export function PaymentResultScreen({ vnpayQuery }: Props) {
  const [result, setResult] = useState<ListingPaymentResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  const hasQuery = Object.keys(vnpayQuery).length > 0;
  const responseCode = vnpayQuery.vnp_ResponseCode;
  const [loading, setLoading] = useState(hasQuery);

  useEffect(() => {
    if (!hasQuery) return;

    let cancelled = false;

    listingApi
      .verifyVnpayReturn(vnpayQuery)
      .then((value) => {
        if (!cancelled) setResult(value);
      })
      .catch((requestError) => {
        if (!cancelled) {
          setError(
            getApiErrorMessage(
              requestError,
              "Không kiểm tra được kết quả thanh toán. Vui lòng thử lại.",
            ),
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [vnpayQuery, hasQuery, attempt]);

  const retry = () => {
    setError(null);
    setResult(null);
    setLoading(true);
    setAttempt((value) => value + 1);
  };

  const tone =
    result === null || !result.valid
      ? "failed"
      : result.success
        ? "success"
        : responseCode !== undefined && responseCode !== "00"
          ? "failed"
          : result.status === "pending"
            ? "pending"
            : "failed";

  const meta = {
    success: {
      icon: CheckCircle2,
      iconClass: "bg-status-green-bg text-status-green-fg",
      title: "Thanh toán thành công",
      description:
        "Tin của bạn đã được thanh toán. Tin VIP sẽ hiển thị ngay, tin thường chờ kiểm duyệt trước khi hiển thị.",
    },
    pending: {
      icon: Clock3,
      iconClass: "bg-amber-100 text-amber-700",
      title: "Đang xử lý thanh toán",
      description:
        "Giao dịch đã được ghi nhận nhưng chưa hoàn tất xác nhận. Nếu bạn đã bị trừ tiền, vui lòng chờ ít phút rồi kiểm tra lại.",
    },
    failed: {
      icon: XCircle,
      iconClass: "bg-destructive/10 text-destructive",
      title: "Thanh toán không thành công",
      description:
        responseCode !== undefined && responseCode !== "00"
          ? `Giao dịch đã bị hủy hoặc thất bại (mã ${responseCode}). Bạn có thể thử thanh toán lại từ trang Tin của tôi.`
          : "Không tìm thấy giao dịch hợp lệ. Bạn có thể thử thanh toán lại từ trang Tin của tôi.",
    },
  }[tone];

  return (
    <div className="mx-auto flex min-h-[60vh] w-full max-w-xl items-center px-4 py-12 sm:px-6">
      <div className="w-full rounded-2xl border border-border bg-surface-raised p-7 text-center shadow-card">
        {loading && (
          <div className="flex flex-col items-center gap-3 py-6 text-sm text-muted-foreground">
            <Loader2 className="size-8 animate-spin" aria-hidden />
            Đang xác minh kết quả thanh toán…
          </div>
        )}

        {!loading && error !== null && (
          <div className="flex flex-col items-center gap-3 py-4">
            <span className="inline-flex size-12 items-center justify-center rounded-full bg-destructive/10 text-destructive">
              <AlertTriangle className="size-6" aria-hidden />
            </span>
            <h1 className="text-lg font-bold text-foreground">
              Không kiểm tra được giao dịch
            </h1>
            <p className="text-sm text-muted-foreground">{error}</p>
            <button
              type="button"
              onClick={retry}
              className="mt-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary-hover"
            >
              Thử lại
            </button>
          </div>
        )}

        {!loading && error === null && (
          <>
            <span
              className={`mx-auto inline-flex size-14 items-center justify-center rounded-full ${meta.iconClass}`}
            >
              <meta.icon className="size-7" aria-hidden />
            </span>
            <h1 className="mt-4 text-xl font-extrabold text-foreground">
              {meta.title}
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              {meta.description}
            </p>

            {result?.orderCode !== null && result?.orderCode !== undefined && (
              <p className="mt-4 text-xs text-muted-foreground">
                Mã đơn: <span className="font-medium text-foreground">{result.orderCode}</span>
              </p>
            )}

            <div className="mt-6 flex flex-wrap justify-center gap-3">
              {tone === "pending" && (
                <button
                  type="button"
                  onClick={retry}
                  className="rounded-lg border border-border px-4 py-2 text-sm font-medium text-foreground hover:border-primary/40"
                >
                  Kiểm tra lại
                </button>
              )}
              <Link
                href="/tai-khoan/tin-dang"
                className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary-hover"
              >
                Tin của tôi
              </Link>
              <Link
                href="/"
                className="rounded-lg border border-border px-4 py-2 text-sm font-medium text-foreground hover:border-primary/40"
              >
                Về trang chủ
              </Link>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
