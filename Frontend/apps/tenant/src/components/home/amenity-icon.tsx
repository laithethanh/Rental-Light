import {
  AirVent,
  ArrowUpDown,
  Car,
  Clock,
  CookingPot,
  Layers,
  PawPrint,
  Refrigerator,
  ShieldCheck,
  ShowerHead,
  Sofa,
  Sparkles,
  UserCheck,
  WashingMachine,
  Wifi,
  Wind,
  type LucideIcon,
} from "lucide-react";
import type { AmenityListItem } from "@repo/types";

const ICONS: Record<string, LucideIcon> = {
  wifi: Wifi,
  internet: Wifi,
  "may lanh": AirVent,
  "dieu hoa": AirVent,
  "air conditioner": AirVent,
  air: AirVent,
  "cho dau xe": Car,
  "do xe": Car,
  "bai xe": Car,
  parking: Car,
  "giat phoi": WashingMachine,
  "giat ui": WashingMachine,
  "may giat": WashingMachine,
  laundry: WashingMachine,
  "washing machine": WashingMachine,
  bep: CookingPot,
  kitchen: CookingPot,
  "an ninh": ShieldCheck,
  security: ShieldCheck,
  camera: ShieldCheck,
  "nong lanh": ShowerHead,
  "nuoc nong": ShowerHead,
  "may nuoc nong": ShowerHead,
  "water heater": ShowerHead,
  "thang may": ArrowUpDown,
  elevator: ArrowUpDown,
  lift: ArrowUpDown,
  "tu lanh": Refrigerator,
  fridge: Refrigerator,
  refrigerator: Refrigerator,
  "ban cong": Wind,
  balcony: Wind,
  "noi that": Sofa,
  "day du noi that": Sofa,
  furniture: Sofa,
  "co gac": Layers,
  loft: Layers,
  "khong chung chu": UserCheck,
  "user check": UserCheck,
  "user-check": UserCheck,
  "gio giac tu do": Clock,
  clock: Clock,
  "thu cung": PawPrint,
  pet: PawPrint,
  pets: PawPrint,
};

function normalize(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "d")
    .replace(/[_-]+/g, " ")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export function getAmenityIcon(amenity: AmenityListItem): LucideIcon {
  const byName = ICONS[normalize(amenity.name)];

  if (byName !== undefined) {
    return byName;
  }

  if (amenity.icon !== null) {
    const byIcon = ICONS[normalize(amenity.icon)];

    if (byIcon !== undefined) {
      return byIcon;
    }
  }

  return Sparkles;
}
