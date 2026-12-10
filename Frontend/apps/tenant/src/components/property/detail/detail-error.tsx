import { Container } from "@/components/layout/container";
import { Alert } from "@/components/feedback/alert";
import { RetryButton } from "@/components/home/retry-button";

export function DetailError({
  title = "Không tải được thông tin",
}: {
  title?: string;
}) {
  return (
    <Container className="py-16">
      <Alert variant="warning" title={title}>
        <div className="flex flex-wrap items-center gap-3">
          <span>
            Kết nối đang gián đoạn. Vui lòng thử lại hoặc quay lại danh sách
            phòng.
          </span>
          <RetryButton />
        </div>
      </Alert>
    </Container>
  );
}
