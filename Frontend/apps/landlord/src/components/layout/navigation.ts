import {
  Banknote,
  Bell,
  Building2,
  CreditCard,
  DoorOpen,
  FileSignature,
  Gauge,
  HandCoins,
  Inbox,
  Landmark,
  LayoutDashboard,
  Megaphone,
  Package,
  ReceiptText,
  Scale,
  Settings,
  Star,
  UserRound,
  Wallet,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { PERMISSION_CODES } from "@repo/types";

export type NavGroupId = "overview" | "business" | "assets" | "marketing" | "account";

export interface NavItem {
  label: string;
  path: string;
  icon: LucideIcon;
  group: NavGroupId;
  permission?: string;
}

export interface NavGroup {
  id: NavGroupId;
  label: string | null;
  items: readonly NavItem[];
}

export const NAV_GROUPS: readonly NavGroup[] = [
  {
    id: "overview",
    label: null,
    items: [
      { label: "Tổng quan", path: "dashboard", icon: LayoutDashboard, group: "overview" },
    ],
  },
  {
    id: "business",
    label: "Kinh doanh",
    items: [
      {
        label: "Yêu cầu thuê",
        path: "requests",
        icon: Inbox,
        group: "business",
        permission: PERMISSION_CODES.REQUEST_VIEW,
      },
      {
        label: "Tiền cọc",
        path: "deposits",
        icon: HandCoins,
        group: "business",
        permission: PERMISSION_CODES.DEPOSIT_VIEW,
      },
      {
        label: "Hợp đồng",
        path: "contracts",
        icon: FileSignature,
        group: "business",
        permission: PERMISSION_CODES.CONTRACT_VIEW,
      },
      {
        label: "Hóa đơn",
        path: "bills",
        icon: ReceiptText,
        group: "business",
        permission: PERMISSION_CODES.BILL_VIEW,
      },
      {
        label: "Chỉ số",
        path: "meter-readings",
        icon: Gauge,
        group: "business",
        permission: PERMISSION_CODES.METER_RECORD,
      },
      {
        label: "Công nợ",
        path: "receivables",
        icon: Wallet,
        group: "business",
        permission: PERMISSION_CODES.BILL_VIEW,
      },
      {
        label: "Thanh toán",
        path: "payments",
        icon: CreditCard,
        group: "business",
        permission: PERMISSION_CODES.PAYMENT_VIEW,
      },
      {
        label: "Sự cố & bảo trì",
        path: "maintenance",
        icon: Wrench,
        group: "business",
        permission: PERMISSION_CODES.MAINTENANCE_VIEW,
      },
      {
        label: "Yêu cầu trả phòng",
        path: "move-outs",
        icon: DoorOpen,
        group: "business",
        permission: PERMISSION_CODES.MOVE_OUT_HANDLE,
      },
      {
        label: "Quyết toán",
        path: "settlements",
        icon: Scale,
        group: "business",
        permission: PERMISSION_CODES.SETTLEMENT_MANAGE,
      },
      {
        label: "Đánh giá",
        path: "reviews",
        icon: Star,
        group: "business",
        permission: PERMISSION_CODES.REVIEW_REPLY,
      },
    ],
  },
  {
    id: "assets",
    label: "Tài sản",
    items: [
      {
        label: "Nhà trọ",
        path: "houses",
        icon: Building2,
        group: "assets",
        permission: PERMISSION_CODES.HOUSE_VIEW,
      },
    ],
  },
  {
    id: "marketing",
    label: "Tiếp thị",
    items: [
      {
        label: "Tin đăng",
        path: "listings",
        icon: Megaphone,
        group: "marketing",
        permission: PERMISSION_CODES.LISTING_VIEW,
      },
      {
        label: "Gói đăng tin",
        path: "listing-packages",
        icon: Package,
        group: "marketing",
        permission: PERMISSION_CODES.LISTING_VIEW,
      },
    ],
  },
  {
    id: "account",
    label: "Tài khoản",
    items: [
      {
        label: "Gói quản lý",
        path: "subscription",
        icon: ReceiptText,
        group: "account",
        permission: PERMISSION_CODES.SUBSCRIPTION_VIEW,
      },
      {
        label: "Chi trả & thu hồi",
        path: "payouts",
        icon: Banknote,
        group: "account",
        permission: PERMISSION_CODES.PAYOUT_VIEW,
      },
      {
        label: "Thông báo",
        path: "notifications",
        icon: Bell,
        group: "account",
      },
      {
        label: "Hồ sơ",
        path: "profile",
        icon: UserRound,
        group: "account",
        permission: PERMISSION_CODES.ACCOUNTS_VIEW,
      },
      {
        label: "Tài khoản ngân hàng",
        path: "bank-accounts",
        icon: Landmark,
        group: "account",
        permission: PERMISSION_CODES.ACCOUNTS_VIEW,
      },
      {
        label: "Cài đặt",
        path: "settings",
        icon: Settings,
        group: "account",
      },
    ],
  },
];

export const HOUSE_SECTION_PATHS: readonly string[] = NAV_GROUPS.find(
  (group) => group.id === "business",
)?.items.map((item) => item.path) ?? [];

export const resolveNavHref = (
  item: NavItem,
  selectedHouseId: number | null,
): string => {
  if (item.group === "business") {
    return selectedHouseId === null
      ? "/houses"
      : `/houses/${selectedHouseId}/${item.path}`;
  }
  if (item.group === "assets") {
    return selectedHouseId === null ? "/houses" : `/houses/${selectedHouseId}`;
  }
  return `/${item.path}`;
};

export const isNavItemActive = (
  item: NavItem,
  pathname: string,
  selectedHouseId: number | null,
): boolean => {
  if (item.group === "assets" && pathname === "/houses") return true;

  const href = resolveNavHref(item, selectedHouseId);
  if (pathname === href) return true;

  if (item.group === "business" && selectedHouseId !== null) {
    return pathname.startsWith(`${href}/`);
  }

  if (item.group === "marketing" || item.group === "account") {
    return pathname.startsWith(`${href}/`);
  }

  return false;
};

const HOUSE_SECTION_LABELS: Readonly<Record<string, string>> = Object.fromEntries(
  NAV_GROUPS.flatMap((group) =>
    group.items
      .filter((item) => item.group === "business")
      .map((item) => [item.path, item.label]),
  ),
);

const EXTRA_HOUSE_SECTION_LABELS: Readonly<Record<string, string>> = {
  rooms: "Phòng",
  "meter-readings": "Chỉ số",
};

const ALL_NAV_ITEMS = NAV_GROUPS.flatMap((group) => group.items);

export const getPageTitle = (pathname: string): string => {
  const houseMatch = /^\/houses\/(?:(\d+))?(?:\/([^/]+))?/.exec(pathname);
  if (houseMatch !== null) {
    const section = houseMatch[2];
    if (section !== undefined) {
      const label =
        HOUSE_SECTION_LABELS[section] ?? EXTRA_HOUSE_SECTION_LABELS[section];
      if (label !== undefined) return label;
    }
    return "Nhà trọ";
  }

  const cleanPath = pathname.replace(/^\/+/, "").split("/")[0] ?? "";
  const item = ALL_NAV_ITEMS.find((navItem) => navItem.path === cleanPath);
  return item?.label ?? "Rental Light";
};
