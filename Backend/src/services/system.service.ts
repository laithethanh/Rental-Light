import { Op, QueryTypes } from 'sequelize';
import { sequelize } from '../config/database';
import { ActivityLog, User } from '../models';
import { formatMoney } from '../utils/money';
import type { ListActivityLogsQuery, SystemReportQuery } from '../validators/support.validator';

const USER_SUMMARY_ATTRIBUTES = ['id', 'fullName', 'phone', 'email'] as const;

interface UserSummary {
  id: number;
  fullName: string;
  phone: string;
  email: string | null;
}

interface ActivityLogRow {
  id: number;
  userId: number | null;
  actionType: string;
  entityType: string | null;
  entityId: number | null;
  description: string | null;
  oldData: unknown | null;
  newData: unknown | null;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: Date;
  user?: UserSummary | null;
}

const toPlain = (value: unknown): Record<string, unknown> => {
  const candidate = value as { toJSON?: () => Record<string, unknown> };
  return typeof candidate.toJSON === 'function'
    ? candidate.toJSON()
    : (value as Record<string, unknown>);
};

const serializeLog = (row: unknown) => {
  const plain = toPlain(row) as unknown as ActivityLogRow;
  return {
    id: plain.id,
    userId: plain.userId,
    actionType: plain.actionType,
    entityType: plain.entityType,
    entityId: plain.entityId,
    description: plain.description,
    oldData: plain.oldData,
    newData: plain.newData,
    ipAddress: plain.ipAddress,
    userAgent: plain.userAgent,
    createdAt: plain.createdAt,
    user: plain.user ?? null,
  };
};

export const listActivityLogs = async (query: ListActivityLogsQuery) => {
  const search = query.search?.trim();
  const rows = await ActivityLog.findAndCountAll({
    where: {
      ...(query.userId === undefined ? {} : { userId: query.userId }),
      ...(query.actionType === undefined || query.actionType === ''
        ? {}
        : { actionType: query.actionType }),
      ...(query.entityType === undefined || query.entityType === ''
        ? {}
        : { entityType: query.entityType }),
      ...(query.entityId === undefined ? {} : { entityId: query.entityId }),
      ...(search === undefined || search === ''
        ? {}
        : { description: { [Op.like]: `%${search}%` } }),
      ...(query.from === undefined && query.to === undefined
        ? {}
        : {
            createdAt: {
              ...(query.from === undefined ? {} : { [Op.gte]: query.from }),
              ...(query.to === undefined ? {} : { [Op.lte]: query.to }),
            },
          }),
    },
    include: [
      { model: User, as: 'user', attributes: [...USER_SUMMARY_ATTRIBUTES], required: false },
    ],
    order: [['createdAt', 'DESC'], ['id', 'DESC']],
    limit: query.limit,
    offset: (query.page - 1) * query.limit,
  });

  return {
    items: rows.rows.map(serializeLog),
    total: rows.count,
  };
};

interface OverviewCounts {
  totalUsers: number | string;
  activeUsers: number | string;
  lockedUsers: number | string;
  pendingLandlordApplications: number | string;
  approvedLandlords: number | string;
  suspendedLandlords: number | string;
  totalHouses: number | string;
  publishedHouses: number | string;
  pendingHouses: number | string;
  publishedListings: number | string;
  pendingListings: number | string;
  activeContracts: number | string;
  outstandingBills: number | string;
  outstandingAmount: string | number;
  overdueBills: number | string;
  pendingReports: number | string;
  visibleReviews: number | string;
  outstandingSubscriptionInvoices: number | string;
  outstandingSubscriptionAmount: string | number;
}

interface PeriodTotals {
  paymentCount: number | string;
  paymentAmount: string | number;
  subscriptionPaymentCount: number | string;
  subscriptionPaymentAmount: string | number;
  newUsers: number | string;
}

const asNumber = (value: number | string): number => Number(value ?? 0);

const pad = (value: number): string => String(value).padStart(2, '0');

const toUtcSqlDate = (date: Date): string =>
  `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())} ` +
  `${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}:${pad(date.getUTCSeconds())}`;

export const getSystemReport = async (query: SystemReportQuery) => {
  const overviewRows = await sequelize.query<OverviewCounts>(
    `SELECT
      (SELECT COUNT(*) FROM users WHERE deletedAt IS NULL) AS totalUsers,
      (SELECT COUNT(*) FROM users WHERE deletedAt IS NULL AND status = 'active') AS activeUsers,
      (SELECT COUNT(*) FROM users WHERE deletedAt IS NULL AND status = 'locked') AS lockedUsers,
      (SELECT COUNT(*) FROM landlord_profiles WHERE kycStatus = 'pending') AS pendingLandlordApplications,
      (SELECT COUNT(*) FROM landlord_profiles WHERE kycStatus = 'approved') AS approvedLandlords,
      (SELECT COUNT(*) FROM landlord_profiles WHERE kycStatus = 'suspended') AS suspendedLandlords,
      (SELECT COUNT(*) FROM houses WHERE deletedAt IS NULL) AS totalHouses,
      (SELECT COUNT(*) FROM houses WHERE deletedAt IS NULL AND listingStatus = 'published') AS publishedHouses,
      (SELECT COUNT(*) FROM houses WHERE deletedAt IS NULL AND listingStatus = 'pending_review') AS pendingHouses,
      (SELECT COUNT(*) FROM listings WHERE status = 'published') AS publishedListings,
      (SELECT COUNT(*) FROM listings WHERE status = 'pending_review') AS pendingListings,
      (SELECT COUNT(*) FROM contracts WHERE status = 'active') AS activeContracts,
      (SELECT COUNT(*) FROM bills WHERE status IN ('unpaid', 'partial', 'overdue')) AS outstandingBills,
      (SELECT COALESCE(SUM(GREATEST(totalAmount - paidAmount, 0)), 0) FROM bills
        WHERE status IN ('unpaid', 'partial', 'overdue')) AS outstandingAmount,
      (SELECT COUNT(*) FROM bills WHERE status = 'overdue') AS overdueBills,
      (SELECT COUNT(*) FROM reports WHERE status IN ('open', 'reviewing')) AS pendingReports,
      (SELECT COUNT(*) FROM reviews WHERE status = 'visible') AS visibleReviews,
      (SELECT COUNT(*) FROM subscription_invoices WHERE status IN ('pending', 'overdue')) AS outstandingSubscriptionInvoices,
      (SELECT COALESCE(SUM(totalAmount), 0) FROM subscription_invoices
        WHERE status IN ('pending', 'overdue')) AS outstandingSubscriptionAmount`,
    { type: QueryTypes.SELECT },
  );

  const overview = overviewRows[0];
  if (overview === undefined) throw new Error('Unable to load system overview.');

  const periodFilters: string[] = [];
  const replacements: unknown[] = [];

  if (query.from !== undefined) {
    periodFilters.push('createdAt >= ?');
    replacements.push(toUtcSqlDate(query.from));
  }
  if (query.to !== undefined) {
    periodFilters.push('createdAt <= ?');
    replacements.push(toUtcSqlDate(query.to));
  }
  const periodWhere = periodFilters.length === 0 ? '1 = 1' : periodFilters.join(' AND ');

  const paymentRows = await sequelize.query<{
    paymentCount: number | string;
    paymentAmount: string | number;
  }>(
    `SELECT COUNT(*) AS paymentCount, COALESCE(SUM(amount), 0) AS paymentAmount
      FROM payments WHERE status = 'success' AND ${periodWhere}`,
    { replacements, type: QueryTypes.SELECT },
  );

  const subscriptionPaymentRows = await sequelize.query<{
    subscriptionPaymentCount: number | string;
    subscriptionPaymentAmount: string | number;
  }>(
    `SELECT COUNT(*) AS subscriptionPaymentCount,
        COALESCE(SUM(amount), 0) AS subscriptionPaymentAmount
      FROM subscription_payments WHERE status = 'success' AND ${periodWhere}`,
    { replacements, type: QueryTypes.SELECT },
  );

  const newUserRows = await sequelize.query<{ newUsers: number | string }>(
    `SELECT COUNT(*) AS newUsers FROM users
      WHERE deletedAt IS NULL AND ${periodWhere}`,
    { replacements, type: QueryTypes.SELECT },
  );

  const period: PeriodTotals = {
    paymentCount: paymentRows[0]?.paymentCount ?? 0,
    paymentAmount: paymentRows[0]?.paymentAmount ?? '0',
    subscriptionPaymentCount: subscriptionPaymentRows[0]?.subscriptionPaymentCount ?? 0,
    subscriptionPaymentAmount: subscriptionPaymentRows[0]?.subscriptionPaymentAmount ?? '0',
    newUsers: newUserRows[0]?.newUsers ?? 0,
  };

  return {
    generatedAt: new Date(),
    range: {
      from: query.from ?? null,
      to: query.to ?? null,
    },
    overview: {
      users: {
        total: asNumber(overview.totalUsers),
        active: asNumber(overview.activeUsers),
        locked: asNumber(overview.lockedUsers),
      },
      landlords: {
        pendingApplications: asNumber(overview.pendingLandlordApplications),
        approved: asNumber(overview.approvedLandlords),
        suspended: asNumber(overview.suspendedLandlords),
      },
      houses: {
        total: asNumber(overview.totalHouses),
        published: asNumber(overview.publishedHouses),
        pendingReview: asNumber(overview.pendingHouses),
      },
      listings: {
        published: asNumber(overview.publishedListings),
        pendingReview: asNumber(overview.pendingListings),
      },
      contracts: {
        active: asNumber(overview.activeContracts),
      },
      bills: {
        outstanding: asNumber(overview.outstandingBills),
        overdue: asNumber(overview.overdueBills),
        outstandingAmount: formatMoney(overview.outstandingAmount ?? 0),
      },
      reports: {
        pending: asNumber(overview.pendingReports),
      },
      reviews: {
        visible: asNumber(overview.visibleReviews),
      },
      subscriptionInvoices: {
        outstanding: asNumber(overview.outstandingSubscriptionInvoices),
        outstandingAmount: formatMoney(overview.outstandingSubscriptionAmount ?? 0),
      },
    },
    period: {
      paymentCount: asNumber(period.paymentCount),
      paymentAmount: formatMoney(period.paymentAmount),
      subscriptionPaymentCount: asNumber(period.subscriptionPaymentCount),
      subscriptionPaymentAmount: formatMoney(period.subscriptionPaymentAmount),
      newUsers: asNumber(period.newUsers),
    },
  };
};
