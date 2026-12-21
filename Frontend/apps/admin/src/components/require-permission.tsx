import { Button, ErrorState, ForbiddenState, Skeleton } from "@repo/ui";
import {
  LogoutConfirmDialog,
  usePermissions,
  useSession,
} from "@repo/ui/vite";
import { LogOut } from "lucide-react";
import { useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { firstAllowedPath } from "../lib/navigation";

export interface RequirePermissionProps {
  code: string;
  children: ReactNode;
}

function PageSkeleton() {
  return (
    <div
      role="status"
      aria-label="Đang kiểm tra quyền truy cập"
      className="space-y-4"
    >
      <div className="space-y-2">
        <Skeleton className="h-7 w-52" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>
      <Skeleton className="h-14 w-full" rounded="lg" />
      <Skeleton className="h-72 w-full" rounded="lg" />
    </div>
  );
}

export function RequirePermission({
  code,
  children,
}: RequirePermissionProps) {
  const permissions = usePermissions();
  const session = useSession();
  const navigate = useNavigate();
  const [confirmLogout, setConfirmLogout] = useState(false);

  if (permissions.isLoading) {
    return <PageSkeleton />;
  }

  if (permissions.isError) {
    return (
      <ErrorState
        title="Không thể tải quyền truy cập"
        error={permissions.error}
        onRetry={permissions.refetch}
      />
    );
  }

  if (!permissions.has(code)) {
    const fallback = firstAllowedPath(permissions.has);
    const isBlocked =
      !session.hasPlatformAccess || session.status !== "authenticated";

    return (
      <>
        <ForbiddenState
          permission={code}
          action={
            fallback !== null && !isBlocked ? (
              <Button onClick={() => navigate(fallback)}>
                Về trang mặc định
              </Button>
            ) : (
              <Button
                variant="outline"
                onClick={() => setConfirmLogout(true)}
                leftIcon={<LogOut aria-hidden />}
              >
                Đăng xuất
              </Button>
            )
          }
        />
        <LogoutConfirmDialog
          open={confirmLogout}
          onOpenChange={setConfirmLogout}
        />
      </>
    );
  }

  return <>{children}</>;
}
