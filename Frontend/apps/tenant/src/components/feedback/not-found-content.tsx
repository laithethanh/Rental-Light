import { Compass } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/data/empty-state";
import { BackButton } from "@/components/feedback/back-button";
import { Button } from "@/components/ui/button";

interface NotFoundContentProps {
  title?: string;
  description?: string;
}

export function NotFoundContent({
  title = "Không tìm thấy trang",
  description = "Đường dẫn có thể đã thay đổi hoặc tin đăng không còn tồn tại. Hãy quay về trang chủ hoặc tiếp tục tìm phòng.",
}: NotFoundContentProps) {
  return (
    <>
      <h1 className="sr-only">{title}</h1>
      <EmptyState
        icon={<Compass className="size-6" aria-hidden />}
        title={title}
        description={description}
        action={
          <div className="flex flex-wrap items-center justify-center gap-2">
            <BackButton />
            <Button
              variant="outline"
              nativeButton={false}
              render={<Link href="/" />}
            >
              Về trang chủ
            </Button>
            <Button
              variant="ghost"
              nativeButton={false}
              render={<Link href="/tim-phong" />}
            >
              Tìm phòng
            </Button>
          </div>
        }
      />
    </>
  );
}
