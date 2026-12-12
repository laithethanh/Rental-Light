"use client";

import { RouteError } from "@/components/feedback/route-error";

export default function PortalError({
  error,
  retry,
  reset,
}: {
  error: unknown;
  retry: () => void;
  reset: () => void;
}) {
  return (
    <RouteError
      error={error}
      retry={retry}
      reset={reset}
      title="Không tải được trang tài khoản"
      description="Đã xảy ra lỗi khi tải dữ liệu tài khoản. Vui lòng thử lại. Nếu lỗi tiếp diễn, hãy liên hệ hỗ trợ."
    />
  );
}
