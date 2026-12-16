import type {
  Bill,
  House,
  HouseDeposit,
  HouseMaintenanceRequest,
  HouseReceivables,
  HouseRentalRequest,
  LandlordSubscription,
  Payment,
  Room,
} from "@repo/types";
import dayjs from "dayjs";
import Decimal from "decimal.js";
import { landlordConsoleApi } from "./landlord-console-api";
import {
  formatDateValue,
  formatDateTimeValue,
  formatRelative,
} from "./format";

export const DASHBOARD_HOUSE_LIMIT = 12;
export const DEPOSIT_EXPIRY_WINDOW_HOURS = 48;

export interface ResourceResult<T> {
  data: T | null;
  error: unknown | null;
}

export interface RoomSnapshot {
  items: Room[];
  total: number;
}

export interface BillCollection {
  items: Bill[];
  total: number;
}

export interface HouseSnapshot {
  house: House;
  rooms: ResourceResult<RoomSnapshot>;
  receivables: ResourceResult<HouseReceivables>;
  rentalRequests: ResourceResult<HouseRentalRequest[]>;
  payments: ResourceResult<Payment[]>;
  maintenance: ResourceResult<HouseMaintenanceRequest[]>;
  billsPaid: ResourceResult<BillCollection>;
  billsOverdue: ResourceResult<Bill[]>;
  deposits: ResourceResult<HouseDeposit[]>;
}

const settle = async <T>(
  promise: Promise<T>,
): Promise<ResourceResult<T>> => {
  try {
    return { data: await promise, error: null };
  } catch (error) {
    return { data: null, error };
  }
};

const mapCursorResult = <T>(
  result: ResourceResult<{ items: T[] }>,
): ResourceResult<T[]> =>
  result.data === null
    ? { data: null, error: result.error }
    : { data: result.data.items, error: null };

const mapPaginatedResult = <T>(
  result: ResourceResult<{ data: T[] }>,
): ResourceResult<T[]> =>
  result.data === null
    ? { data: null, error: result.error }
    : { data: result.data.data, error: null };

export const fetchHouseSnapshot = async (
  house: House,
): Promise<HouseSnapshot> => {
  const [
    rooms,
    receivables,
    rentalRequests,
    payments,
    maintenance,
    billsPaid,
    billsOverdue,
    deposits,
  ] = await Promise.all([
    settle(
      landlordConsoleApi
        .listHouseRooms(house.id, { page: 1, limit: 100 })
        .then((result) => ({
          items: result.data,
          total: result.pagination?.total ?? result.data.length,
        })),
    ),
    settle(
      landlordConsoleApi.listHouseReceivables(house.id, { page: 1, limit: 1 }),
    ),
    settle(
      landlordConsoleApi.listHouseRentalRequests(house.id, {
        status: "pending",
        limit: 50,
      }),
    ),
    settle(
      landlordConsoleApi.listHousePayments(house.id, {
        status: "awaiting_confirmation",
        limit: 50,
      }),
    ),
    settle(
      landlordConsoleApi.listHouseMaintenanceRequests(house.id, {
        page: 1,
        limit: 100,
      }),
    ),
    settle(
      landlordConsoleApi
        .listHouseBills(house.id, { page: 1, limit: 100, status: "paid" })
        .then((result) => ({
          items: result.data,
          total: result.pagination?.total ?? result.data.length,
        })),
    ),
    settle(
      landlordConsoleApi
        .listHouseBills(house.id, { page: 1, limit: 50, status: "overdue" })
        .then((result) => result.data),
    ),
    settle(
      landlordConsoleApi.listHouseDeposits(house.id, {
        status: "pending",
        limit: 50,
      }),
    ),
  ]);

  return {
    house,
    rooms,
    receivables,
    rentalRequests: mapCursorResult(rentalRequests),
    payments: mapCursorResult(payments),
    maintenance: mapPaginatedResult(maintenance),
    billsPaid,
    billsOverdue,
    deposits: mapCursorResult(deposits),
  };
};

export type DashboardTaskKind =
  | "rental_request"
  | "payment"
  | "maintenance"
  | "bill"
  | "deposit"
  | "subscription";

export interface DashboardTask {
  id: string;
  kind: DashboardTaskKind;
  title: string;
  description: string;
  meta: string;
  houseId: number | null;
  houseName: string | null;
  amount: string | null;
  to: string;
  sortAt: string;
  priority: number;
}

export interface RoomBreakdown {
  known: boolean;
  total: number;
  occupied: number;
  available: number;
  reserved: number;
  maintenance: number;
  failedHouses: number;
}

export interface MoneyAggregate {
  total: string;
  knownHouses: number;
  failedHouses: number;
}

export interface PaymentsAggregate extends MoneyAggregate {
  count: number;
}

export interface OverdueAggregate {
  count: number;
  total: string;
  firstHouseId: number | null;
  knownHouses: number;
  failedHouses: number;
}

export interface ExpiringDepositsAggregate {
  count: number;
  firstHouseId: number | null;
  knownHouses: number;
  failedHouses: number;
}

export interface RevenuePoint {
  key: string;
  label: string;
  fullLabel: string;
  amount: string;
  billCount: number;
}

export interface DashboardAggregate {
  trackedHouses: number;
  failedSnapshots: number;
  rooms: RoomBreakdown;
  receivables: MoneyAggregate;
  overdueReceivables: MoneyAggregate;
  payments: PaymentsAggregate;
  overdueBills: OverdueAggregate;
  expiringDeposits: ExpiringDepositsAggregate;
  tasks: DashboardTask[];
  taskFailedHouses: number;
  revenue: RevenuePoint[];
  revenueFailedHouses: number;
  revenueIncompleteHouses: number;
}

const MAINTENANCE_PRIORITY_LABELS = {
  low: "Ưu tiên thấp",
  medium: "Ưu tiên trung bình",
  high: "Ưu tiên cao",
  urgent: "Khẩn cấp",
} as const;

const ACTIVE_MAINTENANCE_STATUSES = new Set([
  "open",
  "assigned",
  "processing",
]);

const toMoney = (value: string | null | undefined): Decimal =>
  new Decimal(value ?? 0);

const remainingOfBill = (bill: Bill): Decimal => {
  const remaining = toMoney(bill.totalAmount).minus(toMoney(bill.paidAmount));
  return remaining.isNegative() ? new Decimal(0) : remaining;
};

const buildRevenuePoints = (): {
  points: RevenuePoint[];
  accumulator: Map<string, { amount: Decimal; billCount: number }>;
} => {
  const start = dayjs().startOf("month");
  const points: RevenuePoint[] = Array.from({ length: 6 }, (_, index) => {
    const month = start.subtract(5 - index, "month");
    const key = month.format("YYYY-MM");

    return {
      key,
      label: month.format("[Thg] M"),
      fullLabel: month.format("[Tháng] M, YYYY"),
      amount: "0.00",
      billCount: 0,
    };
  });

  const accumulator = new Map(
    points.map((point) => [
      point.key,
      { amount: new Decimal(0), billCount: 0 },
    ]),
  );

  return { points, accumulator };
};

const taskPriorityForMaintenance = (
  request: HouseMaintenanceRequest,
): number => {
  if (request.priority === "urgent") return 15;
  if (request.priority === "high") return 25;
  if (request.priority === "medium") return 45;
  return 55;
};

export const buildDashboardAggregate = (
  snapshots: readonly HouseSnapshot[],
  subscriptions: readonly LandlordSubscription[],
  houses: readonly House[],
): DashboardAggregate => {
  const houseById = new Map(houses.map((house) => [house.id, house]));
  const tasks: DashboardTask[] = [];
  const { points, accumulator } = buildRevenuePoints();
  const revenueWindowStart = dayjs().startOf("month").subtract(5, "month");

  let occupied = 0;
  let available = 0;
  let reserved = 0;
  let maintenanceRooms = 0;
  let totalRooms = 0;
  let roomsKnown = 0;
  let roomsFailed = 0;

  let receivablesTotal = new Decimal(0);
  let receivablesOverdue = new Decimal(0);
  let receivablesKnown = 0;
  let receivablesFailed = 0;

  let paymentCount = 0;
  let paymentTotal = new Decimal(0);
  let paymentsKnown = 0;
  let paymentsFailed = 0;

  let overdueBillCount = 0;
  let overdueBillTotal = new Decimal(0);
  let overdueBillFirstHouseId: number | null = null;
  let overdueBillsKnown = 0;
  let overdueBillsFailed = 0;

  let expiringDepositCount = 0;
  let expiringDepositFirstHouseId: number | null = null;
  let depositsKnown = 0;
  let depositsFailed = 0;

  let revenueFailed = 0;
  let revenueIncomplete = 0;
  let taskFailedHouses = 0;
  let failedSnapshots = 0;

  for (const snapshot of snapshots) {
    const house = snapshot.house;
    const houseName = house.name;
    let snapshotFailed = false;
    let taskSourceFailed = false;

    if (snapshot.rooms.data === null) {
      roomsFailed += 1;
      snapshotFailed = true;
    } else {
      roomsKnown += 1;
      totalRooms += snapshot.rooms.data.total;

      for (const room of snapshot.rooms.data.items) {
        if (room.status === "full" || room.status === "partially_rented") {
          occupied += 1;
        } else if (room.status === "maintenance") {
          maintenanceRooms += 1;
        } else if (room.status === "reserved") {
          reserved += 1;
        } else {
          available += 1;
        }
      }
    }

    if (snapshot.receivables.data === null) {
      receivablesFailed += 1;
      snapshotFailed = true;
    } else {
      receivablesKnown += 1;
      receivablesTotal = receivablesTotal.plus(
        toMoney(snapshot.receivables.data.totalDue),
      );
      receivablesOverdue = receivablesOverdue.plus(
        toMoney(snapshot.receivables.data.overdueDue),
      );
    }

    if (snapshot.payments.data === null) {
      paymentsFailed += 1;
      snapshotFailed = true;
      taskSourceFailed = true;
    } else {
      paymentsKnown += 1;
      paymentCount += snapshot.payments.data.length;

      for (const payment of snapshot.payments.data) {
        paymentTotal = paymentTotal.plus(toMoney(payment.amount));
        tasks.push({
          id: `payment-${payment.id}`,
          kind: "payment",
          title: "Xác nhận thanh toán",
          description: `${payment.paymentCode} · ${payment.payer.fullName}`,
          meta: `Chờ từ ${formatRelative(payment.createdAt)}`,
          houseId: house.id,
          houseName,
          amount: payment.amount,
          to: `/houses/${house.id}/payments`,
          sortAt: payment.createdAt,
          priority: 30,
        });
      }
    }

    if (snapshot.billsOverdue.data === null) {
      overdueBillsFailed += 1;
      snapshotFailed = true;
      taskSourceFailed = true;
    } else {
      overdueBillsKnown += 1;

      for (const bill of snapshot.billsOverdue.data) {
        const remaining = remainingOfBill(bill);
        const remainingText = remaining.toFixed(2);

        overdueBillCount += 1;
        overdueBillTotal = overdueBillTotal.plus(remaining);
        if (overdueBillFirstHouseId === null) {
          overdueBillFirstHouseId = house.id;
        }

        tasks.push({
          id: `bill-${bill.id}`,
          kind: "bill",
          title: "Hóa đơn quá hạn",
          description: `${bill.billCode} · Phòng ${bill.roomNumber} · ${bill.tenantFullName}`,
          meta: `Quá hạn từ ${formatDateValue(bill.dueDate)}`,
          houseId: house.id,
          houseName,
          amount: remainingText,
          to: `/houses/${house.id}/bills`,
          sortAt: bill.dueDate,
          priority: 10,
        });
      }
    }

    if (snapshot.rentalRequests.data === null) {
      snapshotFailed = true;
      taskSourceFailed = true;
    } else {
      for (const request of snapshot.rentalRequests.data) {
        const tenantName = request.tenant.fullName ?? "Khách thuê";
        const hoursToAppointment = dayjs(request.appointmentDate).diff(
          dayjs(),
          "hour",
        );

        tasks.push({
          id: `rental-request-${request.id}`,
          kind: "rental_request",
          title: "Lịch xem phòng chờ duyệt",
          description: `Phòng ${request.room.roomNumber} · ${tenantName}`,
          meta: `Hẹn ${formatDateTimeValue(request.appointmentDate)}`,
          houseId: house.id,
          houseName,
          amount: null,
          to: `/houses/${house.id}/requests`,
          sortAt: request.appointmentDate,
          priority: hoursToAppointment >= 0 && hoursToAppointment <= 24 ? 20 : 40,
        });
      }
    }

    if (snapshot.maintenance.data === null) {
      snapshotFailed = true;
      taskSourceFailed = true;
    } else {
      for (const request of snapshot.maintenance.data) {
        if (!ACTIVE_MAINTENANCE_STATUSES.has(request.status)) continue;

        tasks.push({
          id: `maintenance-${request.id}`,
          kind: "maintenance",
          title: request.title,
          description: `Phòng ${request.roomNumber} · ${MAINTENANCE_PRIORITY_LABELS[request.priority]}`,
          meta: `Mở ${formatRelative(request.createdAt)}`,
          houseId: house.id,
          houseName,
          amount: null,
          to: `/houses/${house.id}/maintenance`,
          sortAt: request.createdAt,
          priority: taskPriorityForMaintenance(request),
        });
      }
    }

    if (snapshot.deposits.data === null) {
      depositsFailed += 1;
      snapshotFailed = true;
      taskSourceFailed = true;
    } else {
      depositsKnown += 1;

      for (const deposit of snapshot.deposits.data) {
        const hoursToExpiry = dayjs(deposit.expiredAt).diff(dayjs(), "hour");
        const isExpiring =
          hoursToExpiry >= 0 &&
          hoursToExpiry <= DEPOSIT_EXPIRY_WINDOW_HOURS;

        if (!isExpiring) continue;

        expiringDepositCount += 1;
        if (expiringDepositFirstHouseId === null) {
          expiringDepositFirstHouseId = house.id;
        }

        tasks.push({
          id: `deposit-${deposit.id}`,
          kind: "deposit",
          title: "Cọc sắp hết hạn",
          description: `${deposit.depositCode} · Phòng ${deposit.room.roomNumber}`,
          meta: `Hết hạn ${formatDateValue(deposit.expiredAt)}`,
          houseId: house.id,
          houseName,
          amount: deposit.amount,
          to: `/houses/${house.id}/deposits`,
          sortAt: deposit.expiredAt,
          priority: hoursToExpiry <= 24 ? 15 : 20,
        });
      }
    }

    if (snapshot.billsPaid.data === null) {
      revenueFailed += 1;
      snapshotFailed = true;
    } else {
      let oldestPaidAt: dayjs.Dayjs | null = null;
      const { items: paidBills, total: paidBillTotal } = snapshot.billsPaid.data;

      for (const bill of paidBills) {
        const paidAt =
          bill.paidAt !== null
            ? dayjs(bill.paidAt)
            : dayjs(
                `${bill.year}-${String(bill.month).padStart(2, "0")}-01`,
              );

        if (!paidAt.isValid()) continue;

        if (oldestPaidAt === null || paidAt.isBefore(oldestPaidAt)) {
          oldestPaidAt = paidAt;
        }

        const bucket = accumulator.get(paidAt.format("YYYY-MM"));
        if (bucket === undefined) continue;

        const amount = toMoney(bill.paidAmount);
        bucket.amount = bucket.amount.plus(
          amount.isZero() ? toMoney(bill.totalAmount) : amount,
        );
        bucket.billCount += 1;
      }

      if (
        paidBillTotal > paidBills.length &&
        (oldestPaidAt === null ||
          !oldestPaidAt.isBefore(revenueWindowStart))
      ) {
        revenueIncomplete += 1;
      }
    }

    if (snapshotFailed) {
      failedSnapshots += 1;
    }

    if (taskSourceFailed) {
      taskFailedHouses += 1;
    }
  }

  for (const subscription of subscriptions) {
    if (subscription.status !== "locked" && subscription.status !== "warning") {
      continue;
    }

    const house = houseById.get(subscription.houseId);
    const locked = subscription.status === "locked";

    tasks.push({
      id: `subscription-${subscription.id}`,
      kind: "subscription",
      title: locked
        ? "Gói quản lý đã bị tạm khóa"
        : "Gói quản lý sắp đến hạn",
      description: house?.name ?? `Nhà #${subscription.houseId}`,
      meta: `Đến hạn ${formatDateValue(subscription.nextDueDate)}`,
      houseId: subscription.houseId,
      houseName: house?.name ?? `Nhà #${subscription.houseId}`,
      amount: subscription.monthlyAmount,
      to: "/subscription",
      sortAt: subscription.nextDueDate,
      priority: locked ? 5 : 25,
    });
  }

  tasks.sort((left, right) => {
    if (left.priority !== right.priority) {
      return left.priority - right.priority;
    }

    const leftTime = Date.parse(left.sortAt);
    const rightTime = Date.parse(right.sortAt);

    if (Number.isNaN(leftTime) || Number.isNaN(rightTime)) {
      return 0;
    }

    return leftTime - rightTime;
  });

  const revenue = points.map((point) => {
    const bucket = accumulator.get(point.key);
    if (bucket === undefined) return point;

    return {
      ...point,
      amount: bucket.amount.toFixed(2),
      billCount: bucket.billCount,
    };
  });

  return {
    trackedHouses: snapshots.length,
    failedSnapshots,
    rooms: {
      known: roomsKnown > 0,
      total: totalRooms,
      occupied,
      available,
      reserved,
      maintenance: maintenanceRooms,
      failedHouses: roomsFailed,
    },
    receivables: {
      total: receivablesTotal.toFixed(2),
      knownHouses: receivablesKnown,
      failedHouses: receivablesFailed,
    },
    overdueReceivables: {
      total: receivablesOverdue.toFixed(2),
      knownHouses: receivablesKnown,
      failedHouses: receivablesFailed,
    },
    payments: {
      count: paymentCount,
      total: paymentTotal.toFixed(2),
      knownHouses: paymentsKnown,
      failedHouses: paymentsFailed,
    },
    overdueBills: {
      count: overdueBillCount,
      total: overdueBillTotal.toFixed(2),
      firstHouseId: overdueBillFirstHouseId,
      knownHouses: overdueBillsKnown,
      failedHouses: overdueBillsFailed,
    },
    expiringDeposits: {
      count: expiringDepositCount,
      firstHouseId: expiringDepositFirstHouseId,
      knownHouses: depositsKnown,
      failedHouses: depositsFailed,
    },
    tasks,
    taskFailedHouses,
    revenue,
    revenueFailedHouses: revenueFailed,
    revenueIncompleteHouses: revenueIncomplete,
  };
};

export const getRoomBreakdown = (
  snapshot: HouseSnapshot | undefined,
): RoomBreakdown | null => {
  if (snapshot === undefined || snapshot.rooms.data === null) {
    return null;
  }

  let occupied = 0;
  let available = 0;
  let reserved = 0;
  let maintenance = 0;

  for (const room of snapshot.rooms.data.items) {
    if (room.status === "full" || room.status === "partially_rented") {
      occupied += 1;
    } else if (room.status === "maintenance") {
      maintenance += 1;
    } else if (room.status === "reserved") {
      reserved += 1;
    } else {
      available += 1;
    }
  }

  return {
    known: true,
    total: snapshot.rooms.data.total,
    occupied,
    available,
    reserved,
    maintenance,
    failedHouses: 0,
  };
};

export const countHouseTasks = (
  tasks: readonly DashboardTask[],
  houseId: number,
): number => tasks.filter((task) => task.houseId === houseId).length;

export const houseOutstanding = (
  snapshot: HouseSnapshot | undefined,
): string | null => {
  if (snapshot === undefined || snapshot.receivables.data === null) {
    return null;
  }

  return snapshot.receivables.data.totalDue;
};

export const sumMoney = (values: readonly string[]): string =>
  values
    .reduce((total, value) => total.plus(toMoney(value)), new Decimal(0))
    .toFixed(2);
