import { Tabs, type TabItem } from "@repo/ui";

export interface StatusTab extends TabItem {
  value: string;
  label: string;
}

export interface StatusTabsProps {
  tabs: readonly StatusTab[];
  value: string;
  onValueChange: (value: string) => void;
  ariaLabel?: string;
  className?: string;
}

export function StatusTabs({
  tabs,
  value,
  onValueChange,
  ariaLabel = "Lọc theo trạng thái",
  className,
}: StatusTabsProps) {
  return (
    <Tabs
      items={tabs}
      value={value}
      onValueChange={onValueChange}
      variant="underline"
      ariaLabel={ariaLabel}
      className={className}
    />
  );
}
