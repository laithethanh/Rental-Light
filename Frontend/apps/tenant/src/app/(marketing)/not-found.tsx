import type { Metadata } from "next";
import { Compass } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/data/empty-state";
import { Container } from "@/components/layout/container";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "Không tìm thấy trang | NhàTrọ",
  robots: { index: false, follow: false },
};

export default function MarketingNotFound() {
  return (
    <Container className="py-16 lg:py-24">
      <EmptyState
        icon={<Compass className="size-6" aria-hidden />}
        title="Không tìm thấy trang"
        description="Đường dẫn có thể đã thay đổi hoặc tin đăng không còn tồn tại. Hãy quay về trang chủ hoặc tiếp tục tìm phòng."
        action={
          <div className="flex flex-wrap items-center justify-center gap-2">
            <Button nativeButton={false} render={<Link href="/" />}>
              Về trang chủ
            </Button>
            <Button
              variant="outline"
              nativeButton={false}
              render={<Link href="/tim-phong" />}
            >
              Tìm phòng
            </Button>
          </div>
        }
      />
    </Container>
  );
}
