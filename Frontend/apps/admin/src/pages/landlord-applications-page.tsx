import { ClipboardCheck } from "lucide-react";
import { ModulePlaceholder } from "../components/module-placeholder";

export function LandlordApplicationsPage() {
  return (
    <ModulePlaceholder
      title="Hồ sơ chủ trọ"
      description="Duyệt hồ sơ xác minh danh tính chủ trọ."
      icon={ClipboardCheck}
    />
  );
}
