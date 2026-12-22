import { Op, type Transaction } from 'sequelize';
import {
  Contract,
  ContractOccupant,
  MaintenanceComment,
  MaintenanceImage,
  MaintenanceRequest,
  Room,
  type MaintenancePriority,
  type MaintenanceRequestAttributes,
  type MaintenanceStatus,
} from '../models';
import * as repository from '../repositories/maintenance.repository';
import { appError } from '../utils/AppError';
import { formatMoney, toMoney } from '../utils/money';
import { withTransactionRetry } from '../utils/transaction';
import { recordActivity } from './activityLog.service';
import { createAdhocBill } from './bill.service';
import { attachMedia } from './media/mediaAttachment.service';
import { resolveMediaUrls } from './media/media.service';
import { notify, notifyHouseMembers } from './notification.service';
import type { RequestContext } from './session.service';
import type {
  AssignMaintenanceRequestInput,
  ChargeMaintenanceToTenantInput,
  CreateMaintenanceCommentInput,
  CreateMaintenanceRequestInput,
  ListHouseMaintenanceRequestsQuery,
  ListMyMaintenanceRequestsQuery,
  UpdateMaintenanceStatusInput,
} from '../validators/maintenance.validator';

export interface MaintenanceRequestView {
  id: number;
  roomId: number;
  contractId: number | null;
  tenantId: number;
  title: string;
  description: string | null;
  priority: MaintenancePriority;
  status: MaintenanceStatus;
  assignedTo: number | null;
  rejectReason: string | null;
  estimatedCost: string | null;
  actualCost: string | null;
  costBearer: 'landlord' | 'tenant' | 'none';
  chargeBillId: number | null;
  resolvedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  roomNumber: string;
  houseId: number;
  houseName: string;
  tenantName: string;
  tenantPhone: string | null;
  assigneeName: string | null;
  imageCount: number;
  commentCount: number;
}

export interface MaintenanceImageItem {
  id: number;
  mediaId: number;
  url: string | null;
  createdAt: Date;
}

export interface MaintenanceCommentItem {
  id: number;
  userId: number;
  message: string;
  createdAt: Date;
  author: {
    id: number;
    fullName: string;
  };
}

export interface MaintenanceRequestDetail extends MaintenanceRequestView {
  images: MaintenanceImageItem[];
  comments: MaintenanceCommentItem[];
}

export interface MaintenanceListResult {
  items: MaintenanceRequestView[];
  page: number;
  limit: number;
  total: number;
}

const mapCost = (value: string | null): string | null =>
  value === null ? null : formatMoney(value);

const mapView = (row: repository.MaintenanceRequestRow): MaintenanceRequestView => ({
  id: row.id,
  roomId: row.roomId,
  contractId: row.contractId,
  tenantId: row.tenantId,
  title: row.title,
  description: row.description,
  priority: row.priority,
  status: row.status,
  assignedTo: row.assignedTo,
  rejectReason: row.rejectReason,
  estimatedCost: mapCost(row.estimatedCost),
  actualCost: mapCost(row.actualCost),
  costBearer: row.costBearer,
  chargeBillId: row.chargeBillId,
  resolvedAt: row.resolvedAt,
  createdAt: row.createdAt,
  updatedAt: row.updatedAt,
  roomNumber: row.roomNumber,
  houseId: row.houseId,
  houseName: row.houseName,
  tenantName: row.tenantName,
  tenantPhone: row.tenantPhone,
  assigneeName: row.assigneeName,
  imageCount: Number(row.imageCount),
  commentCount: Number(row.commentCount),
});

const attachImages = async (
  transaction: Transaction,
  requestId: number,
  actorId: number,
  mediaIds: readonly number[],
): Promise<void> => {
  const uniqueIds = [...new Set(mediaIds)];

  for (const mediaId of uniqueIds) {
    const existing = await MaintenanceImage.findOne({
      where: { requestId, mediaId },
      attributes: ['id'],
      transaction,
    });

    if (existing !== null) {
      continue;
    }

    await attachMedia({
      mediaId,
      actorId,
      purpose: 'maintenance',
      transaction,
      attach: async () => {
        await MaintenanceImage.create({ requestId, mediaId }, { transaction });
      },
    });
  }
};

export const getMaintenanceRequest = async (
  requestId: number,
): Promise<MaintenanceRequestDetail> => {
  const row = await repository.findRequestRow(requestId);

  if (row === null) {
    throw appError('MAINTENANCE_NOT_FOUND');
  }

  const [imageRows, commentRows] = await Promise.all([
    repository.listImages(requestId),
    repository.listComments(requestId),
  ]);
  const urls = await resolveMediaUrls(imageRows.map((image) => image.mediaId));

  return {
    ...mapView(row),
    images: imageRows.map((image) => ({
      id: image.id,
      mediaId: image.mediaId,
      url: urls.get(image.mediaId) ?? null,
      createdAt: image.createdAt,
    })),
    comments: commentRows.map((comment) => ({
      id: comment.id,
      userId: comment.userId,
      message: comment.message,
      createdAt: comment.createdAt,
      author: { id: comment.userId, fullName: comment.authorName },
    })),
  };
};

export const createMaintenanceRequest = async (
  actorId: number,
  input: CreateMaintenanceRequestInput,
  context: RequestContext,
): Promise<MaintenanceRequestDetail> => {
  const requestId = await withTransactionRetry(async (transaction) => {
    const contract = (await Contract.findByPk(input.contractId, {
      attributes: ['id', 'roomId', 'landlordId', 'tenantId', 'status'],
      transaction,
      lock: transaction.LOCK.UPDATE,
    })) as unknown as {
      id: number;
      roomId: number;
      landlordId: number;
      tenantId: number;
      status: string;
    } | null;

    if (contract === null) {
      throw appError('CONTRACT_NOT_FOUND');
    }

    if (contract.status !== 'active') {
      throw appError('MAINTENANCE_NO_ACTIVE_CONTRACT');
    }

    if (contract.tenantId !== actorId) {
      const occupant = await ContractOccupant.findOne({
        where: {
          contractId: contract.id,
          userId: actorId,
          moveOutDate: { [Op.is]: null },
        },
        attributes: ['id'],
        transaction,
      });

      if (occupant === null) {
        throw appError('FORBIDDEN');
      }
    }

    const room = (await Room.findByPk(contract.roomId, {
      attributes: ['id', 'houseId', 'roomNumber'],
      transaction,
    })) as unknown as {
      id: number;
      houseId: number;
      roomNumber: string;
    } | null;

    if (room === null) {
      throw appError('ROOM_NOT_FOUND');
    }

    const created = (await MaintenanceRequest.create(
      {
        roomId: room.id,
        contractId: contract.id,
        tenantId: actorId,
        title: input.title,
        description: input.description ?? null,
        priority: input.priority,
        status: 'open',
        assignedTo: null,
        rejectReason: null,
        estimatedCost: null,
        actualCost: null,
        costBearer: 'none',
        chargeBillId: null,
        resolvedAt: null,
      },
      { transaction },
    )) as unknown as MaintenanceRequestAttributes;

    if (input.imageMediaIds !== undefined && input.imageMediaIds.length > 0) {
      await attachImages(transaction, created.id, actorId, input.imageMediaIds);
    }

    await notifyHouseMembers(
      {
        houseId: room.houseId,
        type: 'maintenance',
        title: 'Yêu cầu bảo trì mới',
        message: `${input.title} - phòng ${room.roomNumber} (ưu tiên: ${input.priority}).`,
        relatedType: 'maintenance_request',
        relatedId: created.id,
      },
      { transaction },
    );

    await recordActivity(
      {
        userId: actorId,
        actionType: 'maintenance.request.create',
        entityType: 'maintenance_request',
        entityId: created.id,
        description: `Tạo yêu cầu bảo trì cho phòng ${room.roomNumber}.`,
        newData: {
          title: input.title,
          priority: input.priority,
          contractId: contract.id,
        },
        context,
      },
      { transaction },
    );

    return created.id;
  });

  return getMaintenanceRequest(requestId);
};

export const listMyMaintenanceRequests = async (
  userId: number,
  query: ListMyMaintenanceRequestsQuery,
): Promise<MaintenanceListResult> => {
  const { rows, total } = await repository.listForTenant(userId, {
    page: query.page,
    limit: query.limit,
    status: query.status,
    priority: query.priority,
  });

  return {
    items: rows.map(mapView),
    page: query.page,
    limit: query.limit,
    total,
  };
};

export const listHouseMaintenanceRequests = async (
  houseId: number,
  query: ListHouseMaintenanceRequestsQuery,
): Promise<MaintenanceListResult> => {
  const { rows, total } = await repository.listForHouse(houseId, {
    page: query.page,
    limit: query.limit,
    status: query.status,
    priority: query.priority,
  });

  return {
    items: rows.map(mapView),
    page: query.page,
    limit: query.limit,
    total,
  };
};

const loadRequestForUpdate = async (
  requestId: number,
  transaction: Transaction,
): Promise<MaintenanceRequestAttributes> => {
  const request = (await MaintenanceRequest.findByPk(requestId, {
    transaction,
    lock: transaction.LOCK.UPDATE,
  })) as unknown as MaintenanceRequestAttributes | null;

  if (request === null) {
    throw appError('MAINTENANCE_NOT_FOUND');
  }

  return request;
};

const houseIdOfRoom = async (
  roomId: number,
  transaction: Transaction,
): Promise<number> => {
  const room = (await Room.findByPk(roomId, {
    attributes: ['id', 'houseId'],
    transaction,
  })) as unknown as { id: number; houseId: number } | null;

  if (room === null) {
    throw appError('ROOM_NOT_FOUND');
  }

  return room.houseId;
};

export const listAdminMaintenanceRequests = async (query: {
  page: number;
  limit: number;
  status?: MaintenanceStatus;
  priority?: MaintenancePriority;
  houseId?: number;
}): Promise<MaintenanceListResult> => {
  const { rows, total } = await repository.listForAdmin({
    page: query.page,
    limit: query.limit,
    status: query.status,
    priority: query.priority,
    houseId: query.houseId,
  });

  return {
    items: rows.map(mapView),
    page: query.page,
    limit: query.limit,
    total,
  };
};

export const assignMaintenanceRequest = async (
  actorId: number,
  requestId: number,
  input: AssignMaintenanceRequestInput,
  context: RequestContext,
): Promise<MaintenanceRequestDetail> => {
  await withTransactionRetry(async (transaction) => {
    const request = await loadRequestForUpdate(requestId, transaction);

    if (request.status !== 'open') {
      throw appError('MAINTENANCE_INVALID_STATE');
    }

    const houseId = await houseIdOfRoom(request.roomId, transaction);
    const eligible = await repository.hasActiveMaintenanceAssignee(
      input.assignedTo,
      houseId,
      transaction,
    );

    if (!eligible) {
      throw appError('MAINTENANCE_ASSIGNEE_INVALID');
    }

    const [updated] = await MaintenanceRequest.update(
      { status: 'assigned', assignedTo: input.assignedTo },
      { where: { id: requestId, status: 'open' }, transaction },
    );

    if (updated !== 1) {
      throw appError('MAINTENANCE_INVALID_STATE');
    }

    const room = (await Room.findByPk(request.roomId, {
      attributes: ['id', 'houseId', 'roomNumber'],
      transaction,
    })) as unknown as { id: number; houseId: number; roomNumber: string } | null;

    await notify(
      input.assignedTo,
      'maintenance',
      'Bạn được giao việc bảo trì',
      `Yêu cầu "${request.title}"${room === null ? '' : ` - phòng ${room.roomNumber}`} đã được giao cho bạn.`,
      'maintenance_request',
      requestId,
      ['in_app'],
      { transaction },
    );

    await notify(
      request.tenantId,
      'maintenance',
      'Yêu cầu bảo trì đã được phân công',
      `Yêu cầu "${request.title}" đã được giao cho nhân viên xử lý.`,
      'maintenance_request',
      requestId,
      ['in_app'],
      { transaction },
    );

    await recordActivity(
      {
        userId: actorId,
        actionType: 'maintenance.request.assign',
        entityType: 'maintenance_request',
        entityId: requestId,
        description: 'Giao việc xử lý yêu cầu bảo trì.',
        oldData: { status: request.status, assignedTo: request.assignedTo },
        newData: { status: 'assigned', assignedTo: input.assignedTo },
        context,
      },
      { transaction },
    );
  });

  return getMaintenanceRequest(requestId);
};

const allowedFromStatuses = (target: 'processing' | 'fixed' | 'rejected'): MaintenanceStatus[] => {
  if (target === 'processing') {
    return ['assigned'];
  }

  if (target === 'fixed') {
    return ['processing'];
  }

  return ['open', 'assigned'];
};

export const updateMaintenanceStatus = async (
  actorId: number,
  requestId: number,
  input: UpdateMaintenanceStatusInput,
  context: RequestContext,
): Promise<MaintenanceRequestDetail> => {
  await withTransactionRetry(async (transaction) => {
    const request = await loadRequestForUpdate(requestId, transaction);
    const allowedFrom = allowedFromStatuses(input.status);

    if (!allowedFrom.includes(request.status)) {
      throw appError('MAINTENANCE_INVALID_STATE');
    }

    const changes: Partial<MaintenanceRequestAttributes> = {
      status: input.status,
    };

    if (input.estimatedCost !== undefined) {
      changes.estimatedCost = input.estimatedCost;
    }

    if (input.actualCost !== undefined) {
      changes.actualCost = input.actualCost;
    }

    if (input.costBearer !== undefined) {
      changes.costBearer = input.costBearer;
    }

    if (input.status === 'rejected') {
      changes.rejectReason = input.rejectReason ?? null;
    }

    if (input.status === 'fixed') {
      changes.resolvedAt = new Date();
    }

    const [updated] = await MaintenanceRequest.update(changes, {
      where: { id: requestId, status: request.status },
      transaction,
    });

    if (updated !== 1) {
      throw appError('MAINTENANCE_INVALID_STATE');
    }

    const titleByStatus: Record<typeof input.status, string> = {
      processing: 'Yêu cầu bảo trì đang được xử lý',
      fixed: 'Yêu cầu bảo trì đã hoàn tất',
      rejected: 'Yêu cầu bảo trì bị từ chối',
    };
    const messageByStatus: Record<typeof input.status, string> = {
      processing: `Yêu cầu "${request.title}" đang được xử lý.`,
      fixed: `Yêu cầu "${request.title}" đã được sửa xong.`,
      rejected: `Yêu cầu "${request.title}" bị từ chối. Lý do: ${input.rejectReason ?? ''}`,
    };

    await notify(
      request.tenantId,
      'maintenance',
      titleByStatus[input.status],
      messageByStatus[input.status],
      'maintenance_request',
      requestId,
      ['in_app'],
      { transaction },
    );

    await recordActivity(
      {
        userId: actorId,
        actionType: 'maintenance.request.status',
        entityType: 'maintenance_request',
        entityId: requestId,
        description: `Cập nhật trạng thái yêu cầu bảo trì sang ${input.status}.`,
        oldData: {
          status: request.status,
          estimatedCost: request.estimatedCost,
          actualCost: request.actualCost,
          costBearer: request.costBearer,
        },
        newData: {
          status: input.status,
          estimatedCost:
            input.estimatedCost === undefined
              ? request.estimatedCost
              : input.estimatedCost,
          actualCost:
            input.actualCost === undefined ? request.actualCost : input.actualCost,
          costBearer:
            input.costBearer === undefined ? request.costBearer : input.costBearer,
          rejectReason: changes.rejectReason ?? null,
        },
        context,
      },
      { transaction },
    );
  });

  return getMaintenanceRequest(requestId);
};

export const cancelMaintenanceRequest = async (
  actorId: number,
  requestId: number,
  context: RequestContext,
): Promise<MaintenanceRequestDetail> => {
  await withTransactionRetry(async (transaction) => {
    const request = await loadRequestForUpdate(requestId, transaction);
    let canCancel = request.tenantId === actorId;

    if (!canCancel && request.contractId !== null) {
      const contract = (await Contract.findByPk(request.contractId, {
        attributes: ['id', 'tenantId', 'status'],
        transaction,
      })) as unknown as {
        id: number;
        tenantId: number;
        status: string;
      } | null;

      if (contract !== null && contract.status === 'active') {
        if (contract.tenantId === actorId) {
          canCancel = true;
        } else {
          const occupant = await ContractOccupant.findOne({
            where: {
              contractId: contract.id,
              userId: actorId,
              moveOutDate: { [Op.is]: null },
            },
            attributes: ['id'],
            transaction,
          });
          canCancel = occupant !== null;
        }
      }
    }

    if (!canCancel) {
      throw appError('FORBIDDEN');
    }

    if (request.status !== 'open' && request.status !== 'assigned') {
      throw appError('MAINTENANCE_INVALID_STATE');
    }

    const [updated] = await MaintenanceRequest.update(
      { status: 'canceled' },
      { where: { id: requestId, status: request.status }, transaction },
    );

    if (updated !== 1) {
      throw appError('MAINTENANCE_INVALID_STATE');
    }

    const houseId = await houseIdOfRoom(request.roomId, transaction);

    await notifyHouseMembers(
      {
        houseId,
        type: 'maintenance',
        title: 'Yêu cầu bảo trì đã hủy',
        message: `Người thuê đã hủy yêu cầu "${request.title}".`,
        relatedType: 'maintenance_request',
        relatedId: requestId,
      },
      { transaction },
    );

    await recordActivity(
      {
        userId: actorId,
        actionType: 'maintenance.request.cancel',
        entityType: 'maintenance_request',
        entityId: requestId,
        description: 'Người thuê hủy yêu cầu bảo trì.',
        oldData: { status: request.status },
        newData: { status: 'canceled' },
        context,
      },
      { transaction },
    );
  });

  return getMaintenanceRequest(requestId);
};

export const addMaintenanceComment = async (
  actorId: number,
  requestId: number,
  input: CreateMaintenanceCommentInput,
  context: RequestContext,
): Promise<MaintenanceCommentItem> => {
  const commentId = await withTransactionRetry(async (transaction) => {
    const request = (await MaintenanceRequest.findByPk(requestId, {
      attributes: ['id', 'roomId', 'tenantId', 'title'],
      transaction,
    })) as unknown as MaintenanceRequestAttributes | null;

    if (request === null) {
      throw appError('MAINTENANCE_NOT_FOUND');
    }

    const created = (await MaintenanceComment.create(
      { requestId, userId: actorId, message: input.message },
      { transaction },
    )) as unknown as { id: number };

    if (request.tenantId === actorId) {
      const houseId = await houseIdOfRoom(request.roomId, transaction);
      await notifyHouseMembers(
        {
          houseId,
          type: 'maintenance',
          title: 'Bình luận mới về yêu cầu bảo trì',
          message: `Người thuê bình luận về "${request.title}": ${input.message.slice(0, 200)}`,
          relatedType: 'maintenance_request',
          relatedId: requestId,
        },
        { transaction },
      );
    } else {
      await notify(
        request.tenantId,
        'maintenance',
        'Bình luận mới về yêu cầu bảo trì',
        `Có bình luận mới về "${request.title}": ${input.message.slice(0, 200)}`,
        'maintenance_request',
        requestId,
        ['in_app'],
        { transaction },
      );
    }

    await recordActivity(
      {
        userId: actorId,
        actionType: 'maintenance.request.comment',
        entityType: 'maintenance_request',
        entityId: requestId,
        description: 'Bình luận yêu cầu bảo trì.',
        context,
      },
      { transaction },
    );

    return created.id;
  });

  const comment = await repository.findCommentRow(commentId);

  if (comment === null) {
    throw appError('MAINTENANCE_NOT_FOUND');
  }

  return {
    id: comment.id,
    userId: comment.userId,
    message: comment.message,
    createdAt: comment.createdAt,
    author: { id: comment.userId, fullName: comment.authorName },
  };
};

export const addMaintenanceImages = async (
  actorId: number,
  requestId: number,
  mediaIds: readonly number[],
): Promise<MaintenanceRequestDetail> => {
  await withTransactionRetry(async (transaction) => {
    const request = (await MaintenanceRequest.findByPk(requestId, {
      attributes: ['id', 'roomId'],
      transaction,
    })) as unknown as MaintenanceRequestAttributes | null;

    if (request === null) {
      throw appError('MAINTENANCE_NOT_FOUND');
    }

    await attachImages(transaction, requestId, actorId, mediaIds);
  });

  return getMaintenanceRequest(requestId);
};

export const chargeMaintenanceToTenant = async (
  actorId: number,
  requestId: number,
  input: ChargeMaintenanceToTenantInput,
  context: RequestContext,
): Promise<{ billId: number; created: boolean }> => {
  return withTransactionRetry(async (transaction) => {
    const request = await loadRequestForUpdate(requestId, transaction);

    if (request.chargeBillId !== null) {
      return { billId: request.chargeBillId, created: false };
    }

    if (request.status !== 'fixed') {
      throw appError('MAINTENANCE_INVALID_STATE');
    }

    if (request.costBearer !== 'tenant') {
      throw appError('MAINTENANCE_COST_INVALID');
    }

    if (request.contractId === null) {
      throw appError('MAINTENANCE_COST_INVALID');
    }

    const existingActualCost =
      request.actualCost !== null && toMoney(request.actualCost).greaterThan(0)
        ? request.actualCost
        : null;
    const rawAmount = input.amount ?? existingActualCost ?? request.estimatedCost;

    if (rawAmount === null || !toMoney(rawAmount).greaterThan(0)) {
      throw appError('MAINTENANCE_COST_INVALID');
    }

    const amount = formatMoney(rawAmount);

    const billId = await createAdhocBill(
      actorId,
      request.contractId,
      {
        items: [
          {
            itemType: 'other',
            description: `Sửa chữa: ${request.title} (Yêu cầu bảo trì #${request.id})`,
            quantity: '1',
            unitPrice: amount,
          },
        ],
        issue: true,
        note: input.note ?? `Chi phí bảo trì #${request.id}`,
      },
      context,
      transaction,
    );

    const [updated] = await MaintenanceRequest.update(
      {
        chargeBillId: billId,
        actualCost: input.amount ?? existingActualCost ?? amount,
      },
      { where: { id: requestId, chargeBillId: null }, transaction },
    );

    if (updated !== 1) {
      throw appError('MAINTENANCE_ALREADY_CHARGED');
    }

    await recordActivity(
      {
        userId: actorId,
        actionType: 'maintenance.request.charge',
        entityType: 'maintenance_request',
        entityId: requestId,
        description: 'Lập hóa đơn chi phí bảo trì cho người thuê.',
        oldData: { chargeBillId: null },
        newData: { chargeBillId: billId, amount },
        context,
      },
      { transaction },
    );

    return { billId, created: true };
  });
};

