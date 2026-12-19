import { Flag } from "lucide-react";
import { ModulePlaceholder } from "../components/module-placeholder";

export function ReportsPage() {
  return (
    <ModulePlaceholder
      title="Báo cáo"
      description="Tiếp nhận và xử lý báo cáo vi phạm."
      icon={Flag}
    />
  );
}
