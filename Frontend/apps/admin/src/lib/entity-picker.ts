import type { AdminLandlordListItem } from "@repo/types";
import { adminApi } from "./admin-api";
import { adminPropertyApi } from "./admin-property-api";

export interface EntityPickerOption {
  id: number;
  label: string;
  hint?: string;
}

const joinHints = (...parts: Array<string | null | undefined>): string | undefined => {
  const hint = parts
    .map((part) => part?.trim() ?? "")
    .filter((part) => part !== "")
    .join(" · ");

  return hint === "" ? undefined : hint;
};

export const searchAdminUsers = async (
  search: string,
): Promise<EntityPickerOption[]> => {
  const result = await adminApi.listUsers({
    page: 1,
    limit: 20,
    search: search === "" ? undefined : search,
  });

  return result.data.map((user) => ({
    id: user.id,
    label: user.fullName,
    hint: joinHints(user.phone, user.email),
  }));
};

export const searchAdminLandlords = async (
  search: string,
): Promise<EntityPickerOption[]> => {
  const result = await adminApi.listLandlordApplications({
    page: 1,
    limit: 20,
    search: search === "" ? undefined : search,
  });

  return result.data.map((landlord: AdminLandlordListItem) => ({
    id: landlord.userId,
    label: landlord.fullName,
    hint: joinHints(landlord.phone, landlord.email),
  }));
};

export const searchAdminHouses = async (
  search: string,
): Promise<EntityPickerOption[]> => {
  const result = await adminPropertyApi.listHouses({
    page: 1,
    limit: 20,
    search: search === "" ? undefined : search,
  });

  return result.data.map((house) => ({
    id: house.id,
    label: house.name,
    hint:
      joinHints(house.wardName, house.districtName, house.provinceName) ??
      house.address,
  }));
};

export const getAdminUserOption = async (
  userId: number,
): Promise<EntityPickerOption> => {
  const { user } = await adminApi.getUser(userId);

  return {
    id: user.id,
    label: user.fullName,
    hint: joinHints(user.phone, user.email),
  };
};

export const getAdminLandlordOption = async (
  userId: number,
): Promise<EntityPickerOption> => {
  const { user } = await adminApi.getLandlordApplication(userId);

  return {
    id: user.id,
    label: user.fullName,
    hint: joinHints(user.phone, user.email),
  };
};

export const getAdminHouseOption = async (
  houseId: number,
): Promise<EntityPickerOption> => {
  const { house } = await adminPropertyApi.getHouse(houseId);

  return {
    id: house.id,
    label: house.name,
    hint:
      joinHints(house.wardName, house.districtName, house.provinceName) ??
      house.address,
  };
};
