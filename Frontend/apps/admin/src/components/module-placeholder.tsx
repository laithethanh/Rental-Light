import { EmptyState, PageHeader } from "@repo/ui";
import { Construction, type LucideIcon } from "lucide-react";

export interface ModulePlaceholderProps {
  title: string;
  description?: string;
  icon?: LucideIcon;
}

export function ModulePlaceholder({
  title,
  description,
  icon: Icon = Construction,
}: ModulePlaceholderProps) {
  return (
    <>
      <PageHeader title={title} description={description} />
      <EmptyState
        icon={<Icon className="size-5" strokeWidth={1.8} />}
        title="Màn hình đang được hoàn thiện"
        description="Chức năng này sẽ được triển khai trong giai đoạn tiếp theo."
      />
    </>
  );
}
