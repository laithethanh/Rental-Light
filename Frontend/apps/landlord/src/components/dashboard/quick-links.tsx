import {
  ChevronRight,
  CreditCard,
  FileSignature,
  Inbox,
  ReceiptText,
  Wallet,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { Link } from "react-router-dom";
import { usePermissions } from "../../hooks/use-permissions";
import { PERMISSION_CODES } from "../../lib/permissions";
import { cn } from "../../lib/cn";

interface QuickLink {
  label: string;
  section: string;
  icon: LucideIcon;
  permission?: string;
  accent: string;
}

const LINKS: readonly QuickLink[] = [
  {
    label: "Yêu cầu thuê",
    section: "requests",
    icon: Inbox,
    permission: PERMISSION_CODES.REQUEST_VIEW,
    accent: "bg-status-indigo-bg text-status-indigo-fg",
  },
  {
    label: "Hợp đồng",
    section: "contracts",
    icon: FileSignature,
    permission: PERMISSION_CODES.CONTRACT_VIEW,
    accent: "bg-status-indigo-bg text-status-indigo-fg",
  },
  {
    label: "Hóa đơn",
    section: "bills",
    icon: ReceiptText,
    permission: PERMISSION_CODES.BILL_VIEW,
    accent: "bg-status-yellow-bg text-status-yellow-fg",
  },
  {
    label: "Công nợ",
    section: "receivables",
    icon: Wallet,
    permission: PERMISSION_CODES.BILL_VIEW,
    accent: "bg-status-yellow-bg text-status-yellow-fg",
  },
  {
    label: "Thanh toán",
    section: "payments",
    icon: CreditCard,
    permission: PERMISSION_CODES.PAYMENT_VIEW,
    accent: "bg-status-green-bg text-status-green-fg",
  },
  {
    label: "Sửa chữa",
    section: "maintenance",
    icon: Wrench,
    permission: PERMISSION_CODES.MAINTENANCE_VIEW,
    accent: "bg-status-red-bg text-status-red-fg",
  },
];

export interface QuickLinksProps {
  selectedHouseId: number | null;
}

export function QuickLinks({ selectedHouseId }: QuickLinksProps) {
  const { has, isLoading, isError } = usePermissions();

  const visibleLinks = LINKS.filter((link) => {
    if (link.permission === undefined) return true;
    if (isLoading || isError) return true;
    return has(link.permission);
  });

  return (
    <section className="surface-panel overflow-hidden">
      <div className="border-b border-border px-4 py-4">
        <h2 className="text-base font-semibold text-foreground">Đi nhanh</h2>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {selectedHouseId === null
            ? "Chọn nhà để mở thẳng từng khu vực"
            : "Truy cập nhanh các khu vực của nhà đang chọn"}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-1.5 p-2.5">
        {visibleLinks.map((link) => {
          const Icon = link.icon;
          const to =
            selectedHouseId === null
              ? "/houses"
              : `/houses/${selectedHouseId}/${link.section}`;

          return (
            <Link
              key={link.section}
              to={to}
              className="group flex items-center gap-2.5 rounded-xl px-2.5 py-2.5 transition-colors outline-none hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span
                className={cn(
                  "grid size-8 shrink-0 place-items-center rounded-lg [&_svg]:size-4",
                  link.accent,
                )}
                aria-hidden
              >
                <Icon strokeWidth={1.9} />
              </span>
              <span className="min-w-0 flex-1 truncate text-xs font-medium text-foreground">
                {link.label}
              </span>
              <ChevronRight
                className="size-3.5 shrink-0 text-muted-foreground/50 transition-transform group-hover:translate-x-0.5 group-hover:text-foreground"
                strokeWidth={1.9}
                aria-hidden
              />
            </Link>
          );
        })}
      </div>
    </section>
  );
}
