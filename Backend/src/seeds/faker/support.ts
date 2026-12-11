import { QueryTypes } from 'sequelize';
import {
  ActivityLog,
  Conversation,
  MaintenanceComment,
  MaintenanceImage,
  MaintenanceRequest,
  Message,
  Notification,
  Report,
  Review,
  sequelize,
} from '../../models';
import type { AuthSeedResult } from './auth';
import type { BillRef } from './context';
import type { PropertySeedResult } from './property';
import type { TenancySeedResult } from './tenancy';
import { chance, dateAgo, faker, insertRows, pick } from './context';

export interface SupportSeedResult {
  maintenanceRequests: number;
  conversations: number;
  reviews: number;
  reports: number;
  notifications: number;
  activityLogs: number;
}

const seedMaintenance = async (
  auth: AuthSeedResult,
  tenancy: TenancySeedResult,
  bills: BillRef[],
): Promise<number> => {
  const statuses = ['open', 'assigned', 'processing', 'fixed', 'rejected', 'canceled'] as const;
  const priorities = ['low', 'medium', 'high', 'urgent'] as const;
  const costBearers = ['landlord', 'tenant', 'none'] as const;
  const titles = [
    'Máy lạnh không mát',
    'Vòi nước bị rò rỉ',
    'Bóng đèn hỏng',
    'Cửa phòng khó đóng',
    'Mất điện đột ngột',
    'Nhà vệ sinh bị tắc',
  ];
  const billByContract = new Map<number, number>();
  for (const bill of bills) {
    if (!billByContract.has(bill.contractId)) {
      billByContract.set(bill.contractId, bill.id);
    }
  }
  const active = tenancy.activeContracts;
  const rows: Array<Record<string, unknown>> = [];

  for (let index = 0; index < 220; index += 1) {
    const contract = active[index % Math.max(1, active.length)];
    if (contract === undefined) {
      continue;
    }
    const status = statuses[index % statuses.length] ?? 'open';
    const assigned = status === 'assigned' || status === 'processing' || status === 'fixed';
    const staff = pick(auth.staff);
    const createdAt = dateAgo(faker.number.int({ min: 1, max: 180 }));
    rows.push({
      roomId: contract.roomId,
      contractId: contract.id,
      tenantId: contract.tenantId,
      title: pick(titles),
      description: faker.lorem.paragraph(),
      priority: priorities[index % priorities.length],
      status,
      assignedTo: assigned ? staff.id : null,
      rejectReason: status === 'rejected' ? 'Không thuộc phạm vi bảo trì' : null,
      estimatedCost: status === 'fixed' ? '250000.00' : null,
      actualCost: status === 'fixed' ? '230000.00' : null,
      costBearer: costBearers[index % costBearers.length],
      chargeBillId: status === 'fixed' && index % 3 === 0 ? billByContract.get(contract.id) ?? null : null,
      resolvedAt: status === 'fixed' ? dateAgo(faker.number.int({ min: 1, max: 50 })) : null,
      createdAt,
      updatedAt: dateAgo(faker.number.int({ min: 0, max: 10 })),
    });
  }

  await insertRows(MaintenanceRequest, rows);
  const dbRows = await sequelize.query<{ id: number; tenantId: number }>(
    'SELECT id, tenantId FROM maintenance_requests ORDER BY id ASC',
    { type: QueryTypes.SELECT },
  );

  const imageRows: Array<Record<string, unknown>> = [];
  const commentRows: Array<Record<string, unknown>> = [];
  dbRows.forEach((request, index) => {
    const mediaId = auth.media.maintenance[index % Math.max(1, auth.media.maintenance.length)];
    if (mediaId !== undefined) {
      imageRows.push({ requestId: Number(request.id), mediaId, createdAt: dateAgo(5) });
    }
    const commenter = index % 2 === 0 ? Number(request.tenantId) : pick(auth.staff).id;
    commentRows.push({
      requestId: Number(request.id),
      userId: commenter,
      message: pick(['Tôi đã kiểm tra và xử lý.', 'Cần thêm linh kiện thay thế.', 'Đã hoàn tất sửa chữa.']),
      createdAt: dateAgo(faker.number.int({ min: 1, max: 20 })),
    });
  });

  await insertRows(MaintenanceImage, imageRows);
  await insertRows(MaintenanceComment, commentRows);

  return dbRows.length;
};

const seedConversations = async (
  auth: AuthSeedResult,
  tenancy: TenancySeedResult,
  property: PropertySeedResult,
): Promise<{ conversations: number; messages: number }> => {
  const roomById = new Map(property.rooms.map((room) => [room.id, room]));
  const rows: Array<Record<string, unknown>> = [];
  const seen = new Set<string>();

  for (const contract of tenancy.activeContracts) {
    const room = roomById.get(contract.roomId);
    if (room === undefined) {
      continue;
    }
    const key = `${room.houseId}:${contract.tenantId}:${contract.landlordId}`;
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    rows.push({
      houseId: room.houseId,
      roomId: contract.roomId,
      tenantId: contract.tenantId,
      landlordId: contract.landlordId,
      lastMessageAt: dateAgo(faker.number.int({ min: 0, max: 15 })),
      createdAt: dateAgo(faker.number.int({ min: 1, max: 120 })),
    });
  }

  await insertRows(Conversation, rows);
  const dbRows = await sequelize.query<{
    id: number;
    tenantId: number;
    landlordId: number;
  }>('SELECT id, tenantId, landlordId FROM conversations ORDER BY id ASC', {
    type: QueryTypes.SELECT,
  });
  const messageRows: Array<Record<string, unknown>> = [];

  for (const conversation of dbRows) {
    const count = faker.number.int({ min: 3, max: 6 });
    for (let index = 0; index < count; index += 1) {
      const fromTenant = index % 2 === 0;
      const body = fromTenant
        ? pick(['Phòng còn trống không ạ?', 'Anh cho em hỏi giờ mở cửa.', 'Em muốn hẹn xem phòng.'])
        : pick(['Phòng vẫn còn, em qua xem nhé.', 'Bên anh mở cửa 8h-20h.', 'Giá thuê đã bao gồm internet.']);
      const hasAttachment = chance(0.15);
      messageRows.push({
        conversationId: Number(conversation.id),
        senderId: fromTenant ? Number(conversation.tenantId) : Number(conversation.landlordId),
        body,
        attachmentMediaId: hasAttachment
          ? auth.media.chatAttachment[
              index % Math.max(1, auth.media.chatAttachment.length)
            ] ?? null
          : null,
        readAt: index < count - 1 ? dateAgo(faker.number.int({ min: 0, max: 5 })) : null,
        createdAt: dateAgo(faker.number.int({ min: 0, max: 20 })),
      });
    }
  }

  await insertRows(Message, messageRows);
  return { conversations: dbRows.length, messages: messageRows.length };
};

const seedReviews = async (
  tenancy: TenancySeedResult,
  property: PropertySeedResult,
): Promise<{ reviews: number; reviewIds: number[] }> => {
  const roomById = new Map(property.rooms.map((room) => [room.id, room]));
  const closed = tenancy.contracts.filter(
    (contract) =>
      contract.status === 'finished' ||
      contract.status === 'terminated' ||
      contract.status === 'liquidated',
  );
  const rows: Array<Record<string, unknown>> = [];

  for (const [index, contract] of closed.entries()) {
    const room = roomById.get(contract.roomId);
    if (room === undefined) {
      continue;
    }
    const replied = index % 2 === 0;
    rows.push({
      houseId: room.houseId,
      userId: contract.tenantId,
      contractId: contract.id,
      rating: (index % 5) + 1,
      comment: chance(0.8) ? faker.lorem.paragraph() : null,
      status: index % 7 === 0 ? 'hidden' : 'visible',
      landlordReply: replied ? 'Cảm ơn bạn đã đánh giá.' : null,
      repliedAt: replied ? dateAgo(faker.number.int({ min: 1, max: 30 })) : null,
      createdAt: dateAgo(faker.number.int({ min: 1, max: 180 })),
      updatedAt: dateAgo(1),
    });
  }

  await insertRows(Review, rows);
  const dbRows = await sequelize.query<{ id: number }>('SELECT id FROM reviews ORDER BY id ASC', {
    type: QueryTypes.SELECT,
  });
  return { reviews: dbRows.length, reviewIds: dbRows.map((row) => Number(row.id)) };
};

const seedReports = async (
  auth: AuthSeedResult,
  property: PropertySeedResult,
  reviewIds: number[],
): Promise<number> => {
  const targetTypes = ['house', 'room', 'review', 'user'] as const;
  const reasons = ['fraud', 'wrong_info', 'inappropriate', 'spam', 'other'] as const;
  const statuses = ['open', 'reviewing', 'resolved', 'dismissed'] as const;
  const rows: Array<Record<string, unknown>> = [];
  const seen = new Set<string>();

  for (let index = 0; index < 80; index += 1) {
    const targetType = targetTypes[index % targetTypes.length] ?? 'house';
    let targetId: number | undefined;
    if (targetType === 'house') {
      targetId = pick(property.houses).id;
    } else if (targetType === 'room') {
      targetId = pick(property.rooms).id;
    } else if (targetType === 'review') {
      targetId = reviewIds.length > 0 ? pick(reviewIds) : undefined;
    } else {
      targetId = pick(auth.users).id;
    }
    if (targetId === undefined) {
      continue;
    }

    const key = `${targetType}:${targetId}:${index}`;
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    const status = statuses[index % statuses.length] ?? 'open';
    const handled = status === 'resolved' || status === 'dismissed';
    rows.push({
      reporterId: pick(auth.tenants).id,
      targetType,
      targetId,
      reason: reasons[index % reasons.length],
      description: faker.lorem.sentence(),
      status,
      handledBy: handled ? auth.admins[0]?.id ?? null : null,
      handledAt: handled ? dateAgo(faker.number.int({ min: 1, max: 20 })) : null,
      createdAt: dateAgo(faker.number.int({ min: 1, max: 60 })),
    });
  }

  await insertRows(Report, rows);
  return rows.length;
};

const seedNotifications = async (auth: AuthSeedResult): Promise<number> => {
  const types = [
    'bill',
    'payment',
    'contract',
    'deposit',
    'request',
    'maintenance',
    'payout',
    'system',
  ] as const;
  const channels = [
    ['in_app'],
    ['in_app', 'push'],
    ['email'],
    ['sms'],
    ['in_app', 'email'],
  ] as const;
  const rows: Array<Record<string, unknown>> = [];

  for (let index = 0; index < 140; index += 1) {
    const type = types[index % types.length] ?? 'system';
    const channel = channels[index % channels.length] ?? ['in_app'];
    const read = chance(0.55);
    rows.push({
      userId: pick(auth.users).id,
      title: pick([
        'Hóa đơn mới',
        'Thanh toán thành công',
        'Hợp đồng sắp hết hạn',
        'Yêu cầu bảo trì được cập nhật',
        'Có tin nhắn mới',
      ]),
      message: faker.lorem.sentence(),
      type,
      relatedType: type,
      relatedId: null,
      channels: [...channel],
      isRead: read,
      readAt: read ? dateAgo(faker.number.int({ min: 0, max: 10 })) : null,
      createdAt: dateAgo(faker.number.int({ min: 0, max: 40 })),
    });
  }

  await insertRows(Notification, rows);
  return rows.length;
};

const seedActivityLogs = async (auth: AuthSeedResult): Promise<number> => {
  const actions = [
    'user.login',
    'user.logout',
    'house.approve',
    'house.reject',
    'contract.create',
    'contract.terminate',
    'payment.confirm',
    'payment.refund',
    'maintenance.assign',
    'maintenance.fixed',
    'role.update',
    'kyc.approve',
  ];
  const rows: Array<Record<string, unknown>> = [];

  for (let index = 0; index < 120; index += 1) {
    rows.push({
      userId: chance(0.9) ? pick(auth.users).id : null,
      actionType: actions[index % actions.length],
      entityType: pick(['user', 'house', 'contract', 'payment', 'maintenance_request', 'role']),
      entityId: faker.number.int({ min: 1, max: 500 }),
      description: faker.lorem.sentence(),
      oldData: chance(0.5) ? { status: 'old' } : null,
      newData: chance(0.8) ? { status: 'new' } : null,
      ipAddress: faker.internet.ip(),
      userAgent: faker.internet.userAgent(),
      createdAt: dateAgo(faker.number.int({ min: 0, max: 60 })),
    });
  }

  await insertRows(ActivityLog, rows);
  return rows.length;
};

export const seedSupport = async (
  auth: AuthSeedResult,
  property: PropertySeedResult,
  tenancy: TenancySeedResult,
  bills: BillRef[],
): Promise<SupportSeedResult> => {
  const maintenanceRequests = await seedMaintenance(auth, tenancy, bills);
  const conversationResult = await seedConversations(auth, tenancy, property);
  const reviewResult = await seedReviews(tenancy, property);
  const reports = await seedReports(auth, property, reviewResult.reviewIds);
  const notifications = await seedNotifications(auth);
  const activityLogs = await seedActivityLogs(auth);

  return {
    maintenanceRequests,
    conversations: conversationResult.conversations,
    reviews: reviewResult.reviews,
    reports,
    notifications,
    activityLogs,
  };
};
