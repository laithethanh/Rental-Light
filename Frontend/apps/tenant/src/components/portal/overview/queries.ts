"use client";

import type {
  Bill,
  ContractSummary,
  Deposit,
  MaintenanceRequest,
  NotificationItem,
  Payment,
  RentalRequest,
} from "@repo/types";
import { useApiQuery } from "@/hooks/use-api-query";
import {
  billingApi,
  contractApi,
  depositApi,
  maintenanceApi,
  notificationApi,
  paymentApi,
  rentalRequestApi,
} from "@/lib/api-domains";

const OPEN_MAINTENANCE = new Set(["open", "assigned", "processing"]);
const ACTIVE_RENTAL_REQUEST = new Set(["pending", "confirmed"]);
const ACTIVE_DEPOSIT = new Set(["pending", "held"]);

export function useActiveContract() {
  return useApiQuery<ContractSummary | null>(
    ["overview", "active-contract"],
    async () => {
      const page = await contractApi.listMine({
        status: "active",
        as: "tenant",
        limit: 5,
      });

      return page.data.find((item) => item.status === "active") ?? null;
    },
    { staleTime: 60_000 },
  );
}

export function useMyBills(limit = 20) {
  return useApiQuery<Bill[]>(["overview", "bills", limit], async () => {
    const page = await billingApi.listMyBills({ page: 1, limit });

    return page.data;
  });
}

export function useOpenMaintenance() {
  return useApiQuery<MaintenanceRequest[]>(["overview", "maintenance"], async () => {
    const page = await maintenanceApi.listMine({ page: 1, limit: 20 });

    return page.data.filter((item) => OPEN_MAINTENANCE.has(item.status));
  });
}

export function useActiveRentalRequests() {
  return useApiQuery<RentalRequest[]>(["overview", "rental-requests"], async () => {
    const page = await rentalRequestApi.listMine({ limit: 20 });

    return page.items.filter((item) => ACTIVE_RENTAL_REQUEST.has(item.status));
  });
}

export function useActiveDeposits() {
  return useApiQuery<Deposit[]>(["overview", "deposits"], async () => {
    const page = await depositApi.listMine({ limit: 20 });

    return page.items.filter((item) => ACTIVE_DEPOSIT.has(item.status));
  });
}

export function useRecentNotifications(limit = 5) {
  return useApiQuery<NotificationItem[]>(
    ["notifications", "list", limit],
    async () => {
      const page = await notificationApi.list({ limit });

      return page.items;
    },
  );
}

export function useUnreadCount() {
  return useApiQuery<{ unreadCount: number }>(
    ["notifications", "unread-count"],
    () => notificationApi.unreadCount(),
    { refetchInterval: 60_000 },
  );
}

export function useAwaitingPayments() {
  return useApiQuery<Payment[]>(["overview", "payments", "awaiting"], async () => {
    const page = await paymentApi.listMine({
      status: "awaiting_confirmation",
      limit: 10,
    });

    return page.items;
  });
}
