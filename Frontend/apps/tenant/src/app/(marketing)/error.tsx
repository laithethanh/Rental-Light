"use client";

import { RouteError } from "@/components/feedback/route-error";
import { Container } from "@/components/layout/container";

export default function MarketingError({
  error,
  retry,
  reset,
}: {
  error: unknown;
  retry: () => void;
  reset: () => void;
}) {
  return (
    <Container className="py-16 lg:py-24">
      <RouteError
        error={error}
        retry={retry}
        reset={reset}
        title="Không tải được trang"
        description="Đã xảy ra lỗi khi tải nội dung. Vui lòng thử lại. Nếu lỗi tiếp diễn, hãy liên hệ hỗ trợ."
      />
    </Container>
  );
}
