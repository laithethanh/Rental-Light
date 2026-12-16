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
  houseDashboard: (houseId: number) =>
    ["landlord", "house", houseId, "dashboard"] as const,
  subscriptions: () => ["landlord-subscriptions"] as const,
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
  notificationsUnread: (userId: number | null) =>
    ["landlord", "notifications", userId, "unread"] as const,
  notificationsRecent: (userId: number | null, limit: number) =>
    ["landlord", "notifications", userId, "recent", limit] as const,
  notificationsFeed: (
    userId: number | null,
    params: Record<string, unknown>,
  ) => ["landlord", "notifications", userId, "feed", params] as const,
};

const housePrefixes: readonly (readonly string[])[] = [
  ["landlord", "houses"],
  ["landlord", "house"],
];

export const houseQueryPrefixes = housePrefixes;

export const isHouseScopedKey = (queryKey: readonly unknown[]): boolean =>
  queryKey[0] === "landlord" &&
  (queryKey[1] === "houses" || queryKey[1] === "house");
