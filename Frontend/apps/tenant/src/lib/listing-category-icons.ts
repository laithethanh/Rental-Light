import {
  Building,
  Building2,
  DoorOpen,
  Hotel,
  House,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { ListingCategory } from "@repo/types";

export const CATEGORY_ICONS: Record<ListingCategory, LucideIcon> = {
  phong_tro: DoorOpen,
  o_ghep: Users,
  nha_nguyen_can: House,
  can_ho_chung_cu: Building2,
  can_ho_mini: Building,
  can_ho_dich_vu: Hotel,
};

export const getCategoryIcon = (category: ListingCategory): LucideIcon =>
  CATEGORY_ICONS[category];
