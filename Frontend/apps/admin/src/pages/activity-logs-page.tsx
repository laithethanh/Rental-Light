import { ScrollText } from "lucide-react";
import { ModulePlaceholder } from "../components/module-placeholder";

export function ActivityLogsPage() {
  return (
    <ModulePlaceholder
      title="Nhật ký hoạt động"
      description="Tra cứu lịch sử thao tác của quản trị viên."
      icon={ScrollText}
    />
  );
}
