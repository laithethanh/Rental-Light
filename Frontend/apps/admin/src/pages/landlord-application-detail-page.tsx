import { ClipboardCheck } from "lucide-react";
import { ModulePlaceholder } from "../components/module-placeholder";

export function LandlordApplicationDetailPage() {
  return (
    <ModulePlaceholder
      title="Chi tiết hồ sơ chủ trọ"
      description="Thông tin định danh, giấy tờ và lịch sử xét duyệt."
      icon={ClipboardCheck}
    />
  );
}
