import { PERMISSION_CODES } from "@repo/types";
import {
  Banknote,
  Building2,
  ClipboardCheck,
  FileCheck2,
  FileText,
  Flag,
  HandCoins,
  LayoutDashboard,
  LayoutList,
  Package,
  Receipt,
  RotateCcw,
  ScrollText,
  Settings,
  ShieldCheck,
  Star,
  Undo2,
  Users,
  Wallet,
  Wrench,
  type LucideIcon,
} from "lucide-react";

export interface AdminNavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  permission: string;
}

export interface AdminNavGroup {
  label: string;
  items: readonly AdminNavItem[];
}

export const ADMIN_BASE_LABEL = "Tổng quan";

export const ADMIN_NAV_GROUPS: readonly AdminNavGroup[] = [
  {
    label: "Tổng quan",
    items: [
      {
        to: "/",
        label: "Tổng quan",
        icon: LayoutDashboard,
        permission: PERMISSION_CODES.SYSTEM_REPORT_VIEW,
      },
    ],
  },
  {
    label: "Kiểm duyệt",
    items: [
      {
        to: "/houses",
        label: "Nhà",
        icon: Building2,
        permission: PERMISSION_CODES.HOUSE_REVIEW,
      },
      {
        to: "/listings",
        label: "Tin đăng",
        icon: LayoutList,
        permission: PERMISSION_CODES.LISTING_MODERATE,
      },
      {
        to: "/landlord-applications",
        label: "Hồ sơ chủ trọ",
        icon: ClipboardCheck,
        permission: PERMISSION_CODES.ACCOUNTS_KYC_APPROVE,
      },
    ],
  },
  {
    label: "Kinh doanh",
    items: [
      {
        to: "/orders",
        label: "Đơn đăng tin",
        icon: Receipt,
        permission: PERMISSION_CODES.LISTING_MODERATE,
      },
      {
        to: "/packages",
        label: "Gói & giá",
        icon: Package,
        permission: PERMISSION_CODES.LISTING_PRICE_MANAGE,
      },
      {
        to: "/subscriptions",
        label: "Phí quản lý",
        icon: Wallet,
        permission: PERMISSION_CODES.SUBSCRIPTION_MANAGE,
      },
      {
        to: "/subscription-invoices",
        label: "Hóa đơn phí",
        icon: FileText,
        permission: PERMISSION_CODES.SUBSCRIPTION_MANAGE,
      },
    ],
  },
  {
    label: "Tài chính",
    items: [
      {
        to: "/payment-refunds",
        label: "Hoàn tiền",
        icon: RotateCcw,
        permission: PERMISSION_CODES.PAYMENT_REFUND,
      },
      {
        to: "/payouts",
        label: "Chi trả chủ trọ",
        icon: Banknote,
        permission: PERMISSION_CODES.PAYOUT_VIEW,
      },
      {
        to: "/payout-recoveries",
        label: "Thu hồi",
        icon: Undo2,
        permission: PERMISSION_CODES.PAYOUT_VIEW,
      },
    ],
  },
  {
    label: "Vận hành",
    items: [
      {
        to: "/payments",
        label: "Giao dịch thanh toán",
        icon: HandCoins,
        permission: PERMISSION_CODES.PAYMENT_VIEW,
      },
      {
        to: "/contracts",
        label: "Hợp đồng",
        icon: FileCheck2,
        permission: PERMISSION_CODES.CONTRACT_VIEW,
      },
      {
        to: "/deposits",
        label: "Tiền cọc",
        icon: Banknote,
        permission: PERMISSION_CODES.DEPOSIT_VIEW,
      },
      {
        to: "/settlements",
        label: "Quyết toán",
        icon: ClipboardCheck,
        permission: PERMISSION_CODES.CONTRACT_VIEW,
      },
      {
        to: "/maintenance",
        label: "Bảo trì",
        icon: Wrench,
        permission: PERMISSION_CODES.MAINTENANCE_VIEW,
      },
      {
        to: "/bills",
        label: "Hóa đơn",
        icon: Receipt,
        permission: PERMISSION_CODES.BILL_VIEW,
      },
    ],
  },
  {
    label: "Cộng đồng",
    items: [
      {
        to: "/reports",
        label: "Báo cáo",
        icon: Flag,
        permission: PERMISSION_CODES.REPORT_MODERATE,
      },
      {
        to: "/reviews",
        label: "Đánh giá",
        icon: Star,
        permission: PERMISSION_CODES.REVIEW_MODERATE,
      },
    ],
  },
  {
    label: "Hệ thống",
    items: [
      {
        to: "/users",
        label: "Người dùng",
        icon: Users,
        permission: PERMISSION_CODES.ACCOUNTS_VIEW,
      },
      {
        to: "/roles",
        label: "Vai trò",
        icon: ShieldCheck,
        permission: PERMISSION_CODES.ROLE_VIEW,
      },
      {
        to: "/activity-logs",
        label: "Nhật ký",
        icon: ScrollText,
        permission: PERMISSION_CODES.SYSTEM_LOG_VIEW,
      },
      {
        to: "/settings",
        label: "Cấu hình",
        icon: Settings,
        permission: PERMISSION_CODES.SYSTEM_SETTINGS,
      },
    ],
  },
];

export function filterNavGroups(
  has: (code: string) => boolean,
): Array<{ label: string; items: AdminNavItem[] }> {
  return ADMIN_NAV_GROUPS.map((group) => ({
    label: group.label,
    items: group.items.filter((item) => has(item.permission)),
  })).filter((group) => group.items.length > 0);
}

export function firstAllowedPath(
  has: (code: string) => boolean,
): string | null {
  for (const group of ADMIN_NAV_GROUPS) {
    for (const item of group.items) {
      if (has(item.permission)) return item.to;
    }
  }

  return null;
}

export function isNavItemActive(pathname: string, to: string): boolean {
  if (to === "/") return pathname === "/";

  return pathname === to || pathname.startsWith(`${to}/`);
}

export function findNavMatch(
  pathname: string,
): { group: AdminNavGroup; item: AdminNavItem } | null {
  let best: { group: AdminNavGroup; item: AdminNavItem } | null = null;

  for (const group of ADMIN_NAV_GROUPS) {
    for (const item of group.items) {
      if (!isNavItemActive(pathname, item.to)) continue;

      if (best === null || item.to.length > best.item.to.length) {
        best = { group, item };
      }
    }
  }

  return best;
}

export function findActiveNavItem(
  pathname: string,
): AdminNavItem | null {
  return findNavMatch(pathname)?.item ?? null;
}

export function resolveActiveNavPath(pathname: string): string | null {
  const match = findNavMatch(pathname);

  return match === null ? null : match.item.to;
}
