import { Flag } from "lucide-react";
import { ModulePlaceholder } from "../components/module-placeholder";

export function ReportDetailPage() {
  return (
    <ModulePlaceholder
      title="Chi tiết báo cáo"
      description="Nội dung báo cáo và lịch sử xử lý."
      icon={Flag}
    />
  );
}
