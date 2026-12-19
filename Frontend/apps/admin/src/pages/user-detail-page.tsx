import { UserRound } from "lucide-react";
import { ModulePlaceholder } from "../components/module-placeholder";

export function UserDetailPage() {
  return (
    <ModulePlaceholder
      title="Chi tiết người dùng"
      description="Thông tin tài khoản, vai trò và phiên đăng nhập."
      icon={UserRound}
    />
  );
}
