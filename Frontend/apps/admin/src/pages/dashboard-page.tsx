import { LayoutDashboard } from "lucide-react";
import { ModulePlaceholder } from "../components/module-placeholder";

export function DashboardPage() {
  return (
    <ModulePlaceholder
      title="Tổng quan"
      description="Bảng điều khiển vận hành nền tảng."
      icon={LayoutDashboard}
    />
  );
}
