import { Building2 } from "lucide-react";
import { ModulePlaceholder } from "../components/module-placeholder";

export function HouseDetailPage() {
  return (
    <ModulePlaceholder
      title="Chi tiết nhà"
      description="Thông tin nhà, phòng, dịch vụ và trạng thái duyệt."
      icon={Building2}
    />
  );
}
