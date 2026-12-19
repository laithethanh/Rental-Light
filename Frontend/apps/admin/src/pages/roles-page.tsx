import { ShieldCheck } from "lucide-react";
import { ModulePlaceholder } from "../components/module-placeholder";

export function RolesPage() {
  return (
    <ModulePlaceholder
      title="Vai trò"
      description="Danh sách vai trò và quyền đi kèm."
      icon={ShieldCheck}
    />
  );
}
