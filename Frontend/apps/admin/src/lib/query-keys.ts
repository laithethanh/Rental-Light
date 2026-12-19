export const adminKeys = {
  dashboard: (params: Record<string, unknown>) =>
    ["admin", "dashboard", params] as const,
  users: (params: Record<string, unknown>) =>
    ["admin", "users", params] as const,
  user: (id: number) => ["admin", "user", id] as const,
  roles: () => ["admin", "roles"] as const,
  landlordApplications: (params: Record<string, unknown>) =>
    ["admin", "landlord-applications", params] as const,
  landlordApplication: (id: number) =>
    ["admin", "landlord-application", id] as const,
  houses: (params: Record<string, unknown>) =>
    ["admin", "houses", params] as const,
  house: (id: number) => ["admin", "house", id] as const,
  listings: (params: Record<string, unknown>) =>
    ["admin", "listings", params] as const,
  listing: (id: number) => ["admin", "listing", id] as const,
  orders: (params: Record<string, unknown>) =>
    ["admin", "orders", params] as const,
  packages: () => ["admin", "packages"] as const,
  boostPrices: () => ["admin", "boost-prices"] as const,
  subscriptions: (params: Record<string, unknown>) =>
    ["admin", "subscriptions", params] as const,
  subscription: (id: number) => ["admin", "subscription", id] as const,
  subscriptionInvoices: (params: Record<string, unknown>) =>
    ["admin", "subscription-invoices", params] as const,
  reports: (params: Record<string, unknown>) =>
    ["admin", "reports", params] as const,
  report: (id: number) => ["admin", "report", id] as const,
  reviews: (params: Record<string, unknown>) =>
    ["admin", "reviews", params] as const,
  activityLogs: (params: Record<string, unknown>) =>
    ["admin", "activity-logs", params] as const,
  settings: () => ["admin", "settings"] as const,
  permissions: (userId: number | null) =>
    ["me", "permissions", userId] as const,
};
