import { Star } from "lucide-react";
import { ModulePlaceholder } from "../components/module-placeholder";

export function ReviewsPage() {
  return (
    <ModulePlaceholder
      title="Đánh giá"
      description="Kiểm duyệt đánh giá của người thuê."
      icon={Star}
    />
  );
}
