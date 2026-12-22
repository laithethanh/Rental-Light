export const queryKeys = {
  houses: () => ["landlord", "houses"] as const,
  houseList: (params?: Record<string, unknown>) =>
    params === undefined
      ? (["landlord", "houses", "list"] as const)
      : (["landlord", "houses", "list", params] as const),
  house: (houseId: number) => ["landlord", "house", houseId] as const,
  houseRoomList: (houseId: number, params?: Record<string, unknown>) =>
    params === undefined
      ? (["landlord", "house", houseId, "rooms", "list"] as const)
      : (["landlord", "house", houseId, "rooms", "list", params] as const),
  houseServiceList: (houseId: number, params?: Record<string, unknown>) =>
    params === undefined
      ? (["landlord", "house", houseId, "services", "list"] as const)
      : (["landlord", "house", houseId, "services", "list", params] as const),
  houseAmenities: (houseId: number) =>
    ["landlord", "house", houseId, "amenities"] as const,
  room: (roomId: number) => ["landlord", "room", roomId] as const,
  roomAssets: (roomId: number) =>
    ["landlord", "room", roomId, "assets"] as const,
  roomServices: (roomId: number) =>
    ["landlord", "room", roomId, "services"] as const,
  service: (serviceId: number) =>
    ["landlord", "service", serviceId] as const,
  servicePriceHistory: (serviceId: number) =>
    ["landlord", "service", serviceId, "price-history"] as const,
  amenityCatalog: () => ["public", "amenities"] as const,
  regionCatalog: () => ["public", "regions"] as const,
  houseSubscription: (houseId: number) =>
    ["landlord", "subscription", houseId] as const,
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
  houseMeterReadings: (houseId: number, params?: Record<string, unknown>) =>
    params === undefined
      ? (["landlord", "house", houseId, "meter-readings"] as const)
      : (["landlord", "house", houseId, "meter-readings", params] as const),
  houseBills: (houseId: number, params?: Record<string, unknown>) =>
    params === undefined
      ? (["landlord", "house", houseId, "bills"] as const)
      : (["landlord", "house", houseId, "bills", params] as const),
  bill: (billId: number) => ["landlord", "bill", billId] as const,
  billPayments: (billId: number, params?: Record<string, unknown>) =>
    params === undefined
      ? (["landlord", "bill", billId, "payments"] as const)
      : (["landlord", "bill", billId, "payments", params] as const),
  houseReceivables: (houseId: number, params?: Record<string, unknown>) =>
    params === undefined
      ? (["landlord", "house", houseId, "receivables"] as const)
      : (["landlord", "house", houseId, "receivables", params] as const),
  housePayments: (houseId: number, params?: Record<string, unknown>) =>
    params === undefined
      ? (["landlord", "house", houseId, "payments"] as const)
      : (["landlord", "house", houseId, "payments", params] as const),
  contractOpenBills: (houseId: number, contractId: number) =>
    ["landlord", "house", houseId, "contract", contractId, "open-bills"] as const,
  payment: (paymentId: number) =>
    ["landlord", "payment", paymentId] as const,
  paymentReceipt: (paymentId: number) =>
    ["landlord", "payment", paymentId, "receipt"] as const,
  houseRentalRequests: (houseId: number, params?: Record<string, unknown>) =>
    params === undefined
      ? (["landlord", "house", houseId, "rental-requests"] as const)
      : (["landlord", "house", houseId, "rental-requests", params] as const),
  houseRentalRequestCounts: (
    houseId: number,
    params?: Record<string, unknown>,
  ) =>
    params === undefined
      ? (["landlord", "house", houseId, "rental-requests", "counts"] as const)
      : ([
          "landlord",
          "house",
          houseId,
          "rental-requests",
          "counts",
          params,
        ] as const),
  houseDeposits: (houseId: number, params?: Record<string, unknown>) =>
    params === undefined
      ? (["landlord", "house", houseId, "deposits"] as const)
      : (["landlord", "house", houseId, "deposits", params] as const),
  houseDepositCounts: (houseId: number) =>
    ["landlord", "house", houseId, "deposits", "counts"] as const,
  deposit: (depositId: number) =>
    ["landlord", "deposit", depositId] as const,
  contracts: () => ["landlord", "contracts"] as const,
  contractList: (params?: Record<string, unknown>) =>
    params === undefined
      ? (["landlord", "contracts", "list"] as const)
      : (["landlord", "contracts", "list", params] as const),
  contract: (contractId: number) =>
    ["landlord", "contract", contractId] as const,
  contractOccupants: (contractId: number) =>
    ["landlord", "contract", contractId, "occupants"] as const,
  contractRentChanges: (contractId: number) =>
    ["landlord", "contract", contractId, "rent-changes"] as const,
  contractHandovers: (contractId: number) =>
    ["landlord", "contract", contractId, "handovers"] as const,
  contractMoveOuts: (contractId: number) =>
    ["landlord", "contract", contractId, "move-outs"] as const,
  contractSettlement: (contractId: number) =>
    ["landlord", "contract", contractId, "settlement"] as const,
  contractBills: (houseId: number, contractId: number) =>
    ["landlord", "house", houseId, "contract", contractId, "bills"] as const,
  houseMaintenance: (houseId: number, params?: Record<string, unknown>) =>
    ["landlord", "house", houseId, "maintenance", "list", params ?? {}] as const,
  maintenance: (requestId: number) =>
    ["landlord", "maintenance", requestId] as const,
  houseMoveOutAggregate: (houseId: number) =>
    ["landlord", "house", houseId, "move-out-aggregate"] as const,
  houseSettlementAggregate: (houseId: number) =>
    ["landlord", "house", houseId, "settlement-aggregate"] as const,
  signedFile: (mediaId: number) =>
    ["landlord", "file", "signed", mediaId] as const,
  subscriptions: () => ["landlord", "subscriptions"] as const,
  subscriptionPricing: () =>
    ["landlord", "subscription", "pricing"] as const,
  subscription: (houseId: number) => ["landlord", "subscription", houseId] as const,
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
  listings: () => ["landlord", "listings"] as const,
  listingList: (params?: Record<string, unknown>) =>
    params === undefined
      ? (["landlord", "listings", "list"] as const)
      : (["landlord", "listings", "list", params] as const),
  listing: (listingId: number) =>
    ["landlord", "listing", listingId] as const,
  listingSources: () => ["landlord", "listings", "sources"] as const,
  listingPackages: (category?: string) =>
    category === undefined
      ? (["landlord", "listing-packages", "all"] as const)
      : (["landlord", "listing-packages", category] as const),
  houseReviews: (houseId: number, params?: Record<string, unknown>) =>
    ["landlord", "house", houseId, "reviews", params ?? {}] as const,
  myPayouts: (params?: Record<string, unknown>) =>
    ["landlord", "me", "payouts", params ?? {}] as const,
  myPayout: (payoutId: number) =>
    ["landlord", "me", "payout", payoutId] as const,
  myPayoutRecoveries: (params?: Record<string, unknown>) =>
    ["landlord", "me", "payout-recoveries", params ?? {}] as const,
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
  (queryKey[1] === "houses" ||
    queryKey[1] === "house" ||
    queryKey[1] === "room" ||
    queryKey[1] === "service");
