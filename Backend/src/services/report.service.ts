import { Op, type Transaction } from 'sequelize';
import { Report, User } from '../models';
import type { ReportAttributes, ReportStatus } from '../models';
import { appError } from '../utils/AppError';
import { withTransactionRetry } from '../utils/transaction';
import { recordActivity } from './activityLog.service';
import type { RequestContext } from './session.service';
import type { ListAdminReportsQuery, UpdateReportStatusInput } from '../validators/support.validator';

const REPORT_TRANSITIONS: Record<ReportStatus, ReportStatus[]> = {
  open: ['reviewing'],
  reviewing: ['resolved', 'dismissed'],
  resolved: [],
  dismissed: [],
};

const USER_SUMMARY_ATTRIBUTES = ['id', 'fullName', 'phone', 'email'] as const;

interface UserSummary {
  id: number;
  fullName: string;
  phone: string;
  email: string | null;
}

interface ReportRow extends ReportAttributes {
  reporter?: UserSummary | null;
  handler?: UserSummary | null;
}

const toPlain = (value: unknown): Record<string, unknown> => {
  const candidate = value as { toJSON?: () => Record<string, unknown> };
  return typeof candidate.toJSON === 'function'
    ? candidate.toJSON()
    : (value as Record<string, unknown>);
};

const serializeReport = (row: unknown) => {
  const plain = toPlain(row) as unknown as ReportRow;
  return {
    id: plain.id,
    reporterId: plain.reporterId,
    targetType: plain.targetType,
    targetId: plain.targetId,
    reason: plain.reason,
    description: plain.description,
    status: plain.status,
    handledBy: plain.handledBy,
    handledAt: plain.handledAt,
    createdAt: plain.createdAt,
    reporter: plain.reporter ?? null,
    handler: plain.handler ?? null,
  };
};

const findReportWithUsers = async (reportId: number) => {
  const row = await Report.findByPk(reportId, {
    include: [
      { model: User, as: 'reporter', attributes: [...USER_SUMMARY_ATTRIBUTES], required: false },
      { model: User, as: 'handler', attributes: [...USER_SUMMARY_ATTRIBUTES], required: false },
    ],
  });
  if (row === null) throw appError('REPORT_NOT_FOUND');
  return row;
};

export const getReport = async (reportId: number) => {
  const row = await findReportWithUsers(reportId);
  return serializeReport(row);
};

export const listReports = async (query: ListAdminReportsQuery) => {
  const search = query.search?.trim();
  const rows = await Report.findAndCountAll({
    where: {
      ...(query.status === undefined ? {} : { status: query.status }),
      ...(query.targetType === undefined ? {} : { targetType: query.targetType }),
      ...(query.reason === undefined ? {} : { reason: query.reason }),
      ...(search === undefined || search === ''
        ? {}
        : { description: { [Op.like]: `%${search}%` } }),
    },
    include: [
      { model: User, as: 'reporter', attributes: [...USER_SUMMARY_ATTRIBUTES], required: false },
      { model: User, as: 'handler', attributes: [...USER_SUMMARY_ATTRIBUTES], required: false },
    ],
    order: [['createdAt', 'DESC'], ['id', 'DESC']],
    limit: query.limit,
    offset: (query.page - 1) * query.limit,
  });

  return {
    items: rows.rows.map(serializeReport),
    total: rows.count,
  };
};

export const updateReportStatus = async (
  adminId: number,
  reportId: number,
  input: UpdateReportStatusInput,
  context?: RequestContext,
) => {
  const outcome = await withTransactionRetry(async (transaction: Transaction) => {
    const report = await Report.findByPk(reportId, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    if (report === null) throw appError('REPORT_NOT_FOUND');

    const current = report.getDataValue('status') as ReportStatus;
    const allowed = REPORT_TRANSITIONS[current];
    if (!allowed.includes(input.status)) throw appError('STATE_CONFLICT');

    const now = new Date();
    await report.update(
      {
        status: input.status,
        handledBy: adminId,
        handledAt: now,
      },
      { transaction },
    );

    const actionType =
      input.status === 'reviewing'
        ? 'report.reviewing'
        : input.status === 'resolved'
          ? 'report.resolve'
          : 'report.dismiss';

    const statusLabel =
      input.status === 'reviewing'
        ? 'đang xử lý'
        : input.status === 'resolved'
          ? 'đã giải quyết'
          : 'đã bỏ qua';
    const note = input.note?.trim() ?? '';
    const description =
      note === ''
        ? `Cập nhật báo cáo #${reportId} sang trạng thái ${statusLabel}.`
        : `Cập nhật báo cáo #${reportId} sang trạng thái ${statusLabel}. Ghi chú: ${note}`;

    await recordActivity(
      {
        userId: adminId,
        actionType,
        entityType: 'report',
        entityId: reportId,
        description,
        oldData: { status: current },
        newData: note === '' ? { status: input.status } : { status: input.status, note },
        context,
      },
      { transaction },
    );

    return { changed: true };
  });

  void outcome;
  return serializeReport(await findReportWithUsers(reportId));
};
