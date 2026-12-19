import { LayoutList } from "lucide-react";
import { ModulePlaceholder } from "../components/module-placeholder";

export function ListingDetailPage() {
  return (
    <ModulePlaceholder
      title="Chi tiết tin đăng"
      description="Thông tin tin đăng và lịch sử kiểm duyệt."
      icon={LayoutList}
    />
  );
}
