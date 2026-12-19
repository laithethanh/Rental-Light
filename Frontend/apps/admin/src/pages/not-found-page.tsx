import { Button, NotFoundState } from "@repo/ui";
import { usePermissions } from "@repo/ui/vite";
import { useNavigate } from "react-router-dom";
import { firstAllowedPath } from "../lib/navigation";

export function NotFoundPage() {
  const permissions = usePermissions();
  const navigate = useNavigate();
  const fallback = firstAllowedPath(permissions.has) ?? "/";

  return (
    <div className="py-6">
      <NotFoundState
        title="Không tìm thấy trang"
        message="Đường dẫn bạn truy cập không tồn tại hoặc đã được thay đổi."
        action={
          <Button onClick={() => navigate(fallback, { replace: true })}>
            Về trang mặc định
          </Button>
        }
      />
    </div>
  );
}
