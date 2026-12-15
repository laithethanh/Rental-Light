export const queryKeys = {
  houses: () => ["landlord", "houses"] as const,
  house: (houseId: number) => ["landlord", "house", houseId] as const,
  houseResource: (houseId: number, resource: string) =>
    ["landlord", "house", houseId, resource] as const,
  houseResourceList: (
    houseId: number,
    resource: string,
    params?: Record<string, unknown>,
  ) =>
    params === undefined
      ? (["landlord", "house", houseId, resource, "list"] as const)
      : (["landlord", "house", houseId, resource, "list", params] as const),
  houseResourceDetail: (
    houseId: number,
    resource: string,
    id: number | string,
  ) => ["landlord", "house", houseId, resource, "detail", id] as const,
  houseRooms: (houseId: number) =>
    ["landlord", "house", houseId, "rooms"] as const,
  permissions: (userId: number | null) =>
    ["landlord", "me", "permissions", userId] as const,
  profile: (userId: number | null) =>
    ["landlord", "profile", userId] as const,
  identity: (userId: number | null) =>
    ["landlord", "me", "identity", userId] as const,
  bankAccounts: (userId: number | null) =>
    ["landlord", "me", "bank-accounts", userId] as const,
  sessions: (userId: number | null) =>
    ["landlord", "me", "sessions", userId] as const,
  notifications: (userId: number | null) =>
    ["landlord", "notifications", userId] as const,
};

const housePrefixes: readonly (readonly string[])[] = [
  ["landlord", "houses"],
  ["landlord", "house"],
];

export const houseQueryPrefixes = housePrefixes;

export const isHouseScopedKey = (queryKey: readonly unknown[]): boolean =>
  queryKey[0] === "landlord" &&
  (queryKey[1] === "houses" || queryKey[1] === "house");
