"use client";

import { RouteError } from "@/components/feedback/route-error";

export default function AuthError({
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
      title="Không tải được biểu mẫu"
      description="Đã xảy ra lỗi khi tải biểu mẫu. Vui lòng thử lại. Nếu lỗi tiếp diễn, hãy liên hệ hỗ trợ."
    />
  );
}
