import { Users } from "lucide-react";
import { ModulePlaceholder } from "../components/module-placeholder";

export function UsersPage() {
  return (
    <ModulePlaceholder
      title="Người dùng"
      description="Quản lý tài khoản và vai trò người dùng."
      icon={Users}
    />
  );
}
